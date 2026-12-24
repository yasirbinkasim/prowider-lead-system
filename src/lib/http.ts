import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function denyTest(req: Request) {
  const key = process.env.TEST_TOOLS_KEY;
  return key && safeEqual(req.headers.get("x-test-key") ?? "", key) ? null : json({ error: "Invalid test key" }, 401);
}
export function fail(e: unknown) {
  console.error(e);
  return json({ error: "Internal server error" }, 500);
}
