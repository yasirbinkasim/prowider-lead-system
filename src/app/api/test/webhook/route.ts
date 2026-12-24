import { createHmac, randomUUID } from "crypto";
import { json, fail, denyTest } from "@/lib/http";
import { POST as webhook } from "@/app/api/webhook/payment-success/route";
export async function POST(req: Request) {
  const denied = denyTest(req);
  if (denied) return denied;
  try {
    const { paymentId, eventType, eventId = `evt_${randomUUID()}`, tamper } = await req.json();
    const body = JSON.stringify({ eventId, paymentId, eventType });
    const sig = createHmac("sha256", process.env.WEBHOOK_SECRET!).update(body).digest("hex");
    const res = await webhook(new Request(req.url, { method: "POST", body, headers: { "x-webhook-signature": tamper ? "0".repeat(64) : sig } }));
    return json({ sent: { eventId, paymentId, eventType }, status: res.status, response: await res.json() });
  } catch (e) { return fail(e); }
}
