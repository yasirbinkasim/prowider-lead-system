import { Prisma } from "@prisma/client";
import { db, TX } from "@/lib/db";

const RULES: Record<number, { mandatory: number[]; pool: number[] }> = {
  1: { mandatory: [1], pool: [2, 3, 4] },
  2: { mandatory: [5], pool: [6, 7, 8] },
  3: { mandatory: [1, 4], pool: [2, 3, 5, 6, 7, 8] },
};
type Tx = Prisma.TransactionClient;

/** Must run inside a transaction. Lock order (state, then providers by id) prevents deadlocks. */
async function allocate(tx: Tx, leadId: string, serviceId: number) {
  const { mandatory, pool } = RULES[serviceId];
  const [state] = await tx.$queryRaw<{ cursor: number }[]>`
    SELECT "cursor" FROM "AllocationState" WHERE "serviceId" = ${serviceId} FOR UPDATE`;
  if (!state) throw new Error("Database is not seeded");
  const rows = await tx.$queryRaw<{ id: number; isActive: boolean; monthlyQuota: number; leadsReceivedCount: number }[]>`
    SELECT "id", "isActive", "monthlyQuota", "leadsReceivedCount" FROM "Provider"
    WHERE "id" IN (${Prisma.join([...mandatory, ...pool])}) ORDER BY "id" FOR UPDATE`;
  const byId = new Map(rows.map((p) => [p.id, p]));
  const problem = (id: number) => {
    const p = byId.get(id);
    if (!p || !p.isActive) return "is inactive";
    return p.leadsReceivedCount >= p.monthlyQuota ? "has exhausted monthly quota" : null;
  };
  const pend = async (reason: string) => {
    await tx.lead.update({ where: { id: leadId }, data: { status: "PENDING_ALLOCATION", pendingReason: reason } });
    return false;
  };
  for (const id of mandatory) {
    const why = problem(id);
    if (why) return pend(`Mandatory Provider ${id} ${why}`);
  }
  const chosen = [...mandatory];
  let cursor = state.cursor;
  for (let i = 0; i < pool.length && chosen.length < 3; i++) {
    const index = (state.cursor + i) % pool.length;
    if (problem(pool[index])) continue;
    chosen.push(pool[index]);
    cursor = (index + 1) % pool.length;
  }
  if (chosen.length < 3) return pend("Fewer than 3 eligible providers are available");

  await tx.leadAssignment.createMany({ data: chosen.map((providerId) => ({ leadId, providerId })) });
  await tx.provider.updateMany({ where: { id: { in: chosen } }, data: { leadsReceivedCount: { increment: 1 } } });
  await tx.allocationState.update({ where: { serviceId }, data: { cursor } });
  await tx.lead.update({ where: { id: leadId }, data: { status: "ALLOCATED", pendingReason: null } });
  return true;
}

export type LeadInput = { customerName: string; mobileNumber: string; city: string; serviceId: number; description: string };

export function createLead(data: LeadInput) {
  return db.$transaction(async (tx) => {
    const lead = await tx.lead.create({ data });
    await allocate(tx, lead.id, lead.serviceId);
    return tx.lead.findUniqueOrThrow({ where: { id: lead.id }, include: { assignments: true } });
  }, TX);
}

export async function retryPending() {
  const pending = await db.lead.findMany({ where: { status: "PENDING_ALLOCATION" }, orderBy: { createdAt: "asc" } });
  const allocated: string[] = [];
  for (const { id, serviceId } of pending) {
    const ok = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Lead" WHERE "id" = ${id} FOR UPDATE`;
      const lead = await tx.lead.findUniqueOrThrow({ where: { id } });
      return lead.status === "PENDING_ALLOCATION" && allocate(tx, id, serviceId);
    }, TX);
    if (ok) allocated.push(id);
  }
  return { checked: pending.length, allocated };
}
