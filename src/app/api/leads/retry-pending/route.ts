import { json, fail, denyTest } from "@/lib/http";
import { retryPending } from "@/services/allocationService";
import { notifyLead } from "@/services/notificationService";

export async function POST(req: Request) {
  const denied = denyTest(req);
  if (denied) return denied;
  try {
    const result = await retryPending();
    const force = req.headers.get("x-force-notification-failure") === "true";
    for (const id of result.allocated) await notifyLead(id, force);
    return json(result);
  } catch (e) { return fail(e); }
}
