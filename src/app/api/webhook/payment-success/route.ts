import { createHmac } from "crypto";
import { Prisma } from "@prisma/client";
import { db, TX } from "@/lib/db";
import { json, fail, safeEqual } from "@/lib/http";

// Body: { eventId, paymentId, eventType: "payment.succeeded" | "payment.failed" }. Signature: hex HMAC of raw body.
export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) return json({ error: "Webhook not configured" }, 500);
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  if (!safeEqual(req.headers.get("x-webhook-signature") ?? "", expected)) {
    console.warn("[webhook] rejected: invalid or missing signature", new Date().toISOString());
    return json({ error: "Invalid signature" }, 401);
  }
  let e: any;
  try { e = JSON.parse(raw); } catch { return json({ error: "Invalid JSON" }, 400); }
  if (!e?.eventId || !e?.paymentId || !["payment.succeeded", "payment.failed"].includes(e.eventType))
    return json({ error: "Invalid event" }, 400);
  const eventId = String(e.eventId), paymentId = String(e.paymentId);
  try {
    if (await db.webhookEvent.findUnique({ where: { eventId } })) return json({ message: "Duplicate event ignored" });
    const payment = await db.payment.findUnique({ where: { id: paymentId } });
    if (!payment) return json({ error: "Payment not found" }, 404);
    const result = await db.$transaction(async (tx) => {
      await tx.webhookEvent.create({ data: { eventId, paymentId, eventType: e.eventType, payload: e, status: "PROCESSING" } });
      const ok = e.eventType === "payment.succeeded";
      // Only a PENDING payment can change, so one payment resets quota at most once.
      const changed = await tx.payment.updateMany({ where: { id: paymentId, status: "PENDING" }, data: { status: ok ? "SUCCESS" : "FAILED" } });
      if (changed.count && ok)
        await tx.provider.update({ where: { id: payment.providerId }, data: { subscriptionStatus: "ACTIVE", isActive: true, monthlyQuota: 10, leadsReceivedCount: 0 } });
      const status = changed.count ? "PROCESSED" : "IGNORED";
      await tx.webhookEvent.update({ where: { eventId }, data: { status } });
      return status;
    }, TX);
    return json({ message: `Event ${result.toLowerCase()}` });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return json({ message: "Duplicate event ignored" });
    return fail(err);
  }
}
