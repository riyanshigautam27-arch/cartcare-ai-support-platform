import { FormEvent, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, NotebookPen, SendHorizonal } from "lucide-react";
import { api, errorMessage } from "../../lib/api";
import { useFetch } from "../../hooks";
import { useToast } from "../../context/Toast";
import type { TicketDetail } from "../../lib/types";
import { Badge, Button, Card, ErrorState, PageHeader, Spinner, ConfirmDialog } from "../../components/ui";
import Conversation from "../../components/Conversation";
import EscalationCard from "../../components/EscalationCard";
import { fmtDateTime, inr, label } from "../../lib/format";

const STATUSES = ["open", "in_progress", "awaiting_customer", "escalated", "resolved", "closed"];
const PRIORITIES = ["low", "medium", "high", "urgent"];

export default function AdminTicketDetail() {
  const { id } = useParams(); const toast = useToast();
  const { data, loading, error, retry, reload } = useFetch<TicketDetail>(`/api/tickets/${id}`);
  const [reply, setReply] = useState(""); const [note, setNote] = useState(""); const [busy, setBusy] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  if (loading) return <Spinner />;
  if (error || !data) return <ErrorState message={error ?? "Ticket not found"} onRetry={retry} />;

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); toast("success", ok); reload(); return true; } catch (x) { toast("error", errorMessage(x)); return false; } finally { setBusy(null); }
  };
  const sendReply = async (e: FormEvent) => { e.preventDefault(); if (reply.trim() && await act("reply", () => api.post(`/api/tickets/${data.id}/messages`, { content: reply.trim() }), "Reply sent")) setReply(""); };
  const addNote = async (e: FormEvent) => { e.preventDefault(); if (note.trim() && await act("note", () => api.post(`/api/tickets/${data.id}/notes`, { content: note.trim() }), "Note added")) setNote(""); };
  const patch = (body: object, ok: string) => act("patch", () => api.patch(`/api/tickets/${data.id}`, body), ok);

  return (
    <>
      <Link to="/staff/tickets" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600"><ArrowLeft size={14} />All tickets</Link>
      <PageHeader title={data.subject} subtitle={`Ticket #${data.id} · ${label(data.category)} · opened ${fmtDateTime(data.created_at)}`} action={<div className="flex gap-2"><Badge value={data.priority} /><Badge value={data.status} staff /></div>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          {data.escalations.length > 0 && <section aria-label="Escalations" className="space-y-3"><h2 className="text-lg font-bold">Escalation</h2>{data.escalations.map((e) => <EscalationCard key={e.id} esc={e} onDone={reload} />)}</section>}
          <Card className="flex flex-col">
            <div className="border-b border-line px-5 py-3"><h2 className="text-lg font-bold">Conversation</h2></div>
            <div className="max-h-[34rem] overflow-y-auto p-4 sm:p-5"><Conversation messages={data.messages} viewer="staff" /></div>
            <form onSubmit={sendReply} className="flex items-end gap-2 border-t border-line p-3">
              <textarea className="input min-h-[2.75rem] flex-1 resize-none" rows={2} maxLength={2000} placeholder="Reply to the customer…" value={reply} onChange={(e) => setReply(e.target.value)} aria-label="Reply to customer" />
              <Button type="submit" loading={busy === "reply"} disabled={!reply.trim()} aria-label="Send reply"><SendHorizonal size={16} /></Button>
            </form>
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="p-4 text-sm">
            <h2 className="text-base font-bold">Manage</h2>
            <label className="mt-3 block"><span className="mb-1 block font-semibold">Status</span>
              <select className="input" value={data.status} disabled={busy === "patch"} onChange={(e) => setPendingStatus(e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
            <label className="mt-3 block"><span className="mb-1 block font-semibold">Priority</span>
              <select className="input" value={data.priority} disabled={busy === "patch"} onChange={(e) => patch({ priority: e.target.value }, "Priority updated")}>{PRIORITIES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
          </Card>
          <Card className="p-4 text-sm"><h2 className="text-base font-bold">Customer</h2><p className="mt-2 font-semibold">{data.customer.name}</p><p className="text-ink-soft">{data.customer.email}</p></Card>
          <Card className="p-4 text-sm"><h2 className="text-base font-bold">Order</h2>
            {data.order ? <dl className="mt-2 space-y-1"><dt className="sr-only">Item</dt><dd className="font-semibold">{data.order.item_name}</dd><dd className="text-ink-soft">{data.order.order_number} · {label(data.order.category)}</dd>
              <dd>{inr(data.order.total_amount)} <Badge value={data.order.status} /></dd><dd className="text-ink-soft">Delivered: {data.order.delivery_date ? new Date(data.order.delivery_date).toLocaleDateString("en-IN") : "—"}</dd></dl> : <p className="mt-2 text-ink-soft">No order linked.</p>}
            {data.refunds.map((r) => <div key={r.id} className="mt-3 flex items-center justify-between rounded-lg bg-paper px-3 py-2"><span>Refund {inr(r.amount)}</span><Badge value={r.status} /></div>)}
          </Card>
          <Card className="p-4 text-sm">
            <h2 className="flex items-center gap-2 text-base font-bold"><NotebookPen size={16} />Internal notes</h2><p className="text-xs text-ink-mute">Never visible to the customer.</p>
            <ul className="mt-3 space-y-2">{data.notes?.map((n) => <li key={n.id} className="rounded-lg bg-marigold-50 px-3 py-2"><p>{n.content}</p><p className="mt-1 text-xs text-marigold-700">{n.author_name} · {fmtDateTime(n.created_at)}</p></li>)}{!data.notes?.length && <li className="text-ink-mute">No notes yet.</li>}</ul>
            <form onSubmit={addNote} className="mt-3 space-y-2"><textarea className="input min-h-20" maxLength={2000} placeholder="Add a note for your team" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Internal note" /><Button type="submit" variant="secondary" loading={busy === "note"} disabled={!note.trim()} className="w-full">Add note</Button></form>
          </Card>
        </div>
      </div>
      <ConfirmDialog open={!!pendingStatus} title="Change ticket status?" confirmText="Change status" onCancel={() => setPendingStatus(null)}
        loading={busy === "patch"} body={<>Set this ticket to <strong>{pendingStatus && label(pendingStatus)}</strong>. This is recorded in the audit trail.</>}
        onConfirm={async () => { if (pendingStatus) { await patch({ status: pendingStatus }, "Status updated"); setPendingStatus(null); } }} />
    </>
  );
}
