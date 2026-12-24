import { json, fail, denyTest } from "@/lib/http";
import { retryFailed } from "@/services/notificationService";
export async function POST(req: Request) {
  try { return denyTest(req) ?? json(await retryFailed()); } catch (e) { return fail(e); }
}
