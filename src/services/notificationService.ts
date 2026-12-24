import { db } from "@/lib/db";

async function sendEmail(providerId: number, leadId: string, force: boolean) {
  if (force || Math.random() < Number(process.env.NOTIFICATION_FAILURE_RATE ?? 0)) throw new Error("Simulated email delivery failure");
  console.log(`[email] Provider ${providerId} notified of lead ${leadId}`);
}
async function deliver(where: { leadId?: string; id?: string }, isRetry: boolean, force = false) {
  const stale = new Date(Date.now() - 60_000);
  const due = isRetry
    ? { OR: [{ notificationStatus: "FAILED" as const }, { notificationStatus: "PENDING" as const, createdAt: { lt: stale } }] }
    : { notificationStatus: "PENDING" as const };
  const rows = await db.leadAssignment.findMany({ where: { ...where, ...due } });
  let sent = 0, failed = 0;
  for (const a of rows) {
    if (isRetry) {
      // Claim by retryCount so two concurrent retries cannot both send.
      const claim = await db.leadAssignment.updateMany({
        where: { id: a.id, retryCount: a.retryCount, notificationStatus: a.notificationStatus },
        data: { retryCount: { increment: 1 }, notificationStatus: "PENDING" },
      });
      if (!claim.count) continue;
    }
    try {
      await sendEmail(a.providerId, a.leadId, force);
      await db.leadAssignment.update({ where: { id: a.id }, data: { notificationStatus: "SENT", notificationError: null } });
      sent++;
    } catch (e) {
      await db.leadAssignment.update({ where: { id: a.id }, data: { notificationStatus: "FAILED", notificationError: String(e) } });
      failed++;
    }
  }
  return { sent, failed };
}
export const notifyLead = (leadId: string, force = false) => deliver({ leadId }, false, force);
export const retryFailed = () => deliver({}, true);
