"use client";
import { useEffect, useState } from "react";
export default function Dashboard() {
  const [data, setData] = useState<any[] | null>(null), [error, setError] = useState("");
  const [q, setQ] = useState(""), [service, setService] = useState(""), [pages, setPages] = useState<Record<string, number>>({});
  useEffect(() => {
    let stop = false, timer: ReturnType<typeof setTimeout>;
    const params = new URLSearchParams({ q, service });
    Object.entries(pages).forEach(([id, p]) => params.set(`p${id}`, String(p)));
    async function poll() {
      try {
        const res = await fetch(`/api/providers?${params}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const next = await res.json();
        if (!stop) { setData(next); setError(""); }
      } catch { if (!stop) setError("Could not refresh. Retrying."); }
      if (!stop) timer = setTimeout(poll, 3000);
    }
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, [q, service, pages]);
  return (<div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <input aria-label="Search leads" placeholder="Search name, mobile or city" value={q} onChange={(e) => { setQ(e.target.value); setPages({}); }} className="field max-w-xs" />
      <select aria-label="Service filter" value={service} onChange={(e) => { setService(e.target.value); setPages({}); }} className="field max-w-40">
        <option value="">All services</option>{[1, 2, 3].map((i) => <option key={i} value={i}>Service {i}</option>)}
      </select>
    </div>
    <p role="status">{error || (!data && "Loading…")}</p>
    <div className="grid gap-4 md:grid-cols-2">{data?.map((p) => (
      <section key={p.id} className="rounded border border-slate-300 bg-white p-3">
        <h2 className="text-lg font-semibold">{p.name}</h2>
        <p>{p.isActive ? "Active" : "Inactive"}, subscription {p.subscriptionStatus}. Offers {p.services.map((s: any) => s.name).join(", ")}</p>
        <p className="my-1 font-medium">Quota {p.monthlyQuota}. Total received {p.total}. Remaining {p.monthlyQuota - p.leadsReceivedCount}.</p>
        {p.leads.length === 0 && <p className="text-slate-600">No matching leads.</p>}
        {p.leads.map(({ id, lead: l, notificationStatus, createdAt }: any) => (
          <article key={id} className="break-words border-t py-2 text-sm">
            <b>{l.customerName}</b>, {l.mobileNumber}, {l.city}<br />{l.service.name}: {l.description}<br />
            <span className="text-slate-600">{new Date(createdAt).toLocaleString()}. Notification {notificationStatus}</span>
          </article>))}
        <div className="flex items-center gap-2 text-sm">
          <button className="btn" disabled={p.page <= 1} onClick={() => setPages({ ...pages, [p.id]: p.page - 1 })}>Previous</button>
          Page {p.page} of {p.pages}
          <button className="btn" disabled={p.page >= p.pages} onClick={() => setPages({ ...pages, [p.id]: p.page + 1 })}>Next</button>
        </div>
      </section>))}</div>
  </div>);
}
