"use client";
import { FormEvent, useState } from "react";
export default function RequestService() {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/leads", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const data = await res.json();
      if (res.ok) { form.reset(); setMsg(data.status === "ALLOCATED" ? "Enquiry sent to 3 providers." : "Enquiry received. We will assign providers soon."); }
      else setMsg(data.error);
    } catch { setMsg("Could not send. Check your connection and try again."); }
    setBusy(false);
  }
  return (<form onSubmit={submit} className="mx-auto max-w-md space-y-3">
    <h1 className="text-2xl font-semibold">Request a service</h1>
    <label className="block">Customer name<input name="customerName" required className="field" /></label>
    <label className="block">Mobile number<input name="mobileNumber" required inputMode="numeric" pattern="[0-9]{10}" title="10 digits" className="field" /></label>
    <label className="block">City<input name="city" required className="field" /></label>
    <label className="block">Service type<select name="serviceId" required defaultValue="" className="field">
      <option value="" disabled>Choose a service</option>{[1, 2, 3].map((i) => <option key={i} value={i}>Service {i}</option>)}
    </select></label>
    <label className="block">Description of the requirement<textarea name="description" required rows={4} className="field" /></label>
    <button disabled={busy} className="btn">{busy ? "Sending…" : "Send enquiry"}</button>
    <p role="status">{msg}</p>
  </form>);
}
