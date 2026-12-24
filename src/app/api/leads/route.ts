import { Prisma } from "@prisma/client";
import { json, fail, denyTest } from "@/lib/http";
import { createLead } from "@/services/allocationService";
import { notifyLead } from "@/services/notificationService";

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const data = {
    customerName: text(b?.customerName, 100), mobileNumber: text(b?.mobileNumber, 20),
    city: text(b?.city, 80), description: text(b?.description, 2000), serviceId: Number(b?.serviceId),
  };
  if (!data.customerName || !data.city || !data.description) return json({ error: "Name, city and description are required" }, 400);
  if (!/^\d{10}$/.test(data.mobileNumber)) return json({ error: "Mobile number must be 10 digits" }, 400);
  if (![1, 2, 3].includes(data.serviceId)) return json({ error: "Choose a service type" }, 400);
  try {
    const lead = await createLead(data);
    // Forced failure is honored only with a valid test key.
    const force = req.headers.get("x-force-notification-failure") === "true" && !denyTest(req);
    await notifyLead(lead.id, force).catch(console.error); // after commit: never rolls back the lead
    return json({ id: lead.id, status: lead.status, pendingReason: lead.pendingReason, providers: lead.assignments.map((a) => a.providerId) }, 201);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return json({ error: "This mobile number has already submitted an enquiry for this service" }, 409);
    return fail(e);
  }
}
