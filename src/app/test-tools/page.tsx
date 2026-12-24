"use client";
import { useState } from "react";
export default function TestTools() {
  const [key, setKey] = useState(""), [open, setOpen] = useState(false), [pid, setPid] = useState(1);
  const [last, setLast] = useState<any>(null), [log, setLog] = useState(""), [busy, setBusy] = useState(false);
  const [force, setForce] = useState(false);
  async function call(url: string, body?: unknown) {
    const res = await fetch(url, { method: body ? "POST" : "GET", cache: "no-store", headers: { "x-test-key": key, "x-force-notification-failure": String(force) }, body: body ? JSON.stringify(body) : undefined });
    return { http: res.status, ...(await res.json()) };
  }
  const leads = (n: number) => Promise.all(Array.from({ length: n }, () => call("/api/leads", {
    customerName: "Test Customer", city: "Test City", description: "Load test enquiry",
    mobileNumber: String(Math.floor(6e9 + Math.random() * 4e9)), serviceId: 1 + Math.floor(Math.random() * 3),
  })));
  async function pay(eventType: string) {
    const sub = await call("/api/subscribe", { providerId: pid });
    const out = await call("/api/test/webhook", { paymentId: sub.paymentId, eventType });
    setLast(out.sent);
    return out;
  }
  const actions: [string, () => Promise<unknown>][] = [
    ["Generate 1 lead", () => leads(1)], ["Generate 10 at once", () => leads(10)], ["Generate 20 at once", () => leads(20)],
    ["Simulate Successful Payment", () => pay("payment.succeeded")], ["Simulate Failed Payment", () => pay("payment.failed")],
    ["Resend last event", async () => (last ? call("/api/test/webhook", last) : "Run a payment first")],
    ["Invalid signature", () => call("/api/test/webhook", { paymentId: "x", eventType: "payment.succeeded", tamper: true })],
    ["View quotas, rotation, pending", () => call("/api/test/state")],
    ["Retry Pending Allocations", () => call("/api/leads/retry-pending", {})],
    ["Retry Failed Notifications", () => call("/api/notifications/retry", {})],
  ];
  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(true);
    let out: unknown;
    try { out = await fn(); } catch (e) { out = String(e); }
    setLog((l) => `${new Date().toLocaleTimeString()} ${label}\n${JSON.stringify(out, null, 2)}\n\n${l}`);
    setBusy(false);
  }
  if (!open) return (<form className="max-w-xs space-y-2" onSubmit={async (e) => { e.preventDefault(); const r = await call("/api/test/state"); r.http === 200 ? setOpen(true) : setLog(r.error); }}>
    <label className="block">Test passcode<input type="password" value={key} onChange={(e) => setKey(e.target.value)} className="field" /></label>
    <button className="btn">Unlock</button><p role="alert">{log}</p>
  </form>);
  return (<div className="space-y-3">
    <label>Provider for payments <select value={pid} onChange={(e) => setPid(Number(e.target.value))} className="field max-w-40">
      {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <option key={i} value={i}>Provider {i}</option>)}</select></label>
    <label className="flex items-center gap-2"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />Force Notification Failure</label>
    <div className="flex flex-wrap gap-2">{actions.map(([label, fn]) => <button key={label} className="btn" disabled={busy} onClick={() => run(label, fn)}>{label}</button>)}</div>
    <pre className="max-h-[60vh] overflow-auto rounded bg-slate-900 p-3 text-xs text-slate-100">{log || "Results appear here."}</pre>
  </div>);
}
