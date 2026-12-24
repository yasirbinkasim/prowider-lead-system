import { db } from "@/lib/db";
import { json, fail, denyTest } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const denied = denyTest(req);
  if (denied) return denied;
  try {
    const [providers, rotation, pending, failedNotifications] = await Promise.all([
      db.provider.findMany({ orderBy: { id: "asc" } }),
      db.allocationState.findMany({ orderBy: { serviceId: "asc" } }),
      db.lead.findMany({ where: { status: "PENDING_ALLOCATION" }, orderBy: { createdAt: "asc" } }),
      db.leadAssignment.findMany({ where: { notificationStatus: "FAILED" } }),
    ]);
    return json({ providers, rotation, pending, failedNotifications });
  } catch (e) { return fail(e); }
}
