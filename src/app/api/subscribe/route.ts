import { db } from "@/lib/db";
import { json, fail } from "@/lib/http";
export async function POST(req: Request) {
  const providerId = Number((await req.json().catch(() => null))?.providerId);
  if (!Number.isInteger(providerId)) return json({ error: "providerId is required" }, 400);
  try {
    if (!(await db.provider.findUnique({ where: { id: providerId } }))) return json({ error: "Provider not found" }, 404);
    const p = await db.payment.create({ data: { providerId, amount: 999 } });
    return json({ paymentId: p.id, status: p.status }, 201);
  } catch (e) { return fail(e); }
}
