import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, HelpCircle, X } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useToast } from "../context/Toast";
import type { Escalation } from "../lib/types";
import { Badge, Button, ConfirmDialog } from "./ui";
import { fmtDateTime, inr } from "../lib/format";

type Decision = "approve" | "reject" | "more_info";
const COPY: Record<Decision, { title: string; confirm: string; tone: "primary" | "danger"; hint: string; required: boolean }> = {
  approve: { title: "Approve this refund?", confirm: "Approve & refund", tone: "primary", hint: "Optional note for the audit trail", required: false },
  reject: { title: "Reject this refund?", confirm: "Reject refund", tone: "danger", hint: "Reason (shared with the customer)", required: true },
  more_info: { title: "Ask the customer for more information?", confirm: "Send request", tone: "primary", hint: "What do you need from the customer?", required: true },
};

export default function EscalationCard({ esc, onDone, showTicketLink }: { esc: Escalation; onDone: () => void; showTicketLink?: boolean }) {
  const toast = useToast();
  const [dec, setDec] = useState<Decision | null>(null); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const open = esc.status !== "decided";
  const submit = async () => {
    if (!dec) return;
    if (COPY[dec].required && note.trim().length < 3) { setErr("Please add a short note."); return; }
    setBusy(true);
    try {
      await api.post(`/api/escalations/${esc.id}/decision`, { decision: dec, note: note.trim() || null });
      toast("success", dec === "approve" ? "Refund approved" : dec === "reject" ? "Refund rejected" : "Request sent to customer");
      setDec(null); setNote(""); onDone();
    } catch (x) { toast("error", errorMessage(x)); } finally { setBusy(false); }
  };
  const r = esc.refund;
  return (
    <div className="rounded-xl border border-line bg-white p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><Badge value={esc.status} /><Badge value={esc.priority} /><span className="text-xs text-ink-mute">Escalation #{esc.id} · {fmtDateTime(esc.created_at)}</span></div>
        {showTicketLink && <Link className="text-sm font-semibold text-brand-600" to={`/staff/tickets/${esc.ticket_id}`}>Open ticket #{esc.ticket_id}</Link>}
      </div>
      <p className="mt-3 text-sm">{esc.summary}</p>
      {r && <dl className="mt-3 grid grid-cols-3 gap-3 rounded-lg bg-paper p-3 text-sm"><div><dt className="text-xs text-ink-mute">Order</dt><dd className="font-semibold">{r.order_number}</dd></div><div><dt className="text-xs text-ink-mute">Amount</dt><dd className="font-semibold">{inr(r.amount)}</dd></div><div><dt className="text-xs text-ink-mute">Refund</dt><dd><Badge value={r.status} /></dd></div></dl>}
      {esc.context && esc.context.length > 0 && (
        <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-ink-soft">Conversation context ({esc.context.length})</summary>
          <ul className="mt-2 space-y-1.5 border-l-2 border-line pl-3">{esc.context.map((c, i) => <li key={i}><span className="font-semibold">{c.sender === "ai_agent" ? "AI" : c.sender}:</span> <span className="text-ink-soft">{c.content}</span></li>)}</ul></details>)}
      {esc.internal_note && <p className="mt-3 rounded-lg bg-marigold-50 px-3 py-2 text-sm text-marigold-700"><strong>Decision note:</strong> {esc.internal_note}</p>}
      {open && (
        <div className="mt-4 flex flex-wrap gap-2">
          {r?.status === "pending_review" && <><Button onClick={() => { setDec("approve"); setErr(""); }}><Check size={16} />Approve</Button><Button variant="danger" onClick={() => { setDec("reject"); setErr(""); }}><X size={16} />Reject</Button></>}
          <Button variant="secondary" onClick={() => { setDec("more_info"); setErr(""); }}><HelpCircle size={16} />Request info</Button>
        </div>)}
      {dec && (
        <ConfirmDialog open title={COPY[dec].title} confirmText={COPY[dec].confirm} tone={COPY[dec].tone} loading={busy} onConfirm={submit} onCancel={() => setDec(null)}
          body={r && dec !== "more_info" ? <>Refund of <strong>{inr(r.amount)}</strong> for order <strong>{r.order_number}</strong>. This action is recorded in the audit trail.</> : "The customer will see your message on their ticket."}>
          <textarea className={`input min-h-24 ${err ? "input-error" : ""}`} placeholder={COPY[dec].hint} value={note} maxLength={1000} onChange={(e) => { setNote(e.target.value); setErr(""); }} aria-label="Note" />
          {err && <p role="alert" className="mt-1 text-xs font-medium text-brick-600">{err}</p>}
        </ConfirmDialog>)}
    </div>
  );
}
