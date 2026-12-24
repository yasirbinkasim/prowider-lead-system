import { db } from "@/lib/db";
import { json, fail } from "@/lib/http";
export const dynamic = "force-dynamic";
const SIZE = 5;

export async function GET(req: Request) {
  const s = new URL(req.url).searchParams;
  const q = s.get("q")?.trim(), serviceId = Number(s.get("service")) || undefined;
  const lead = {
    serviceId,
    ...(q && { OR: ["customerName", "mobileNumber", "city"].map((f) => ({ [f]: { contains: q, mode: "insensitive" as const } })) }),
  };
  try {
    const providers = await db.provider.findMany({ orderBy: { id: "asc" }, include: { services: true, _count: { select: { assignments: true } } } });
    return json(await Promise.all(providers.map(async (p) => {
      const where = { providerId: p.id, lead };
      const matches = await db.leadAssignment.count({ where });
      const pages = Math.max(1, Math.ceil(matches / SIZE));
      const page = Math.min(pages, Math.max(1, Number(s.get(`p${p.id}`)) || 1));
      const leads = await db.leadAssignment.findMany({ where, include: { lead: { include: { service: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * SIZE, take: SIZE });
      return { ...p, total: p._count.assignments, page, pages, leads };
    })));
  } catch (e) { return fail(e); }
}
