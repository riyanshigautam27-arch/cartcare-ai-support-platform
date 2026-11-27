import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus, SendHorizonal } from "lucide-react";
import { api, errorMessage, fieldErrors } from "../../lib/api";
import { useFetch } from "../../hooks";
import { useToast } from "../../context/Toast";
import type { Message, Order, Ticket, TicketDetail } from "../../lib/types";
import { Badge, Button, Card, EmptyState, ErrorState, Field, PageHeader, Spinner } from "../../components/ui";
import Conversation from "../../components/Conversation";
import { fmtDate, inr, label } from "../../lib/format";

export function Tickets() {
  const { data, loading, error, retry } = useFetch<Ticket[]>("/api/tickets", { limit: 100 });
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={retry} />;
  return (
    <>
      <PageHeader title="My tickets" subtitle="Every conversation is saved, so you can return to it any time."
        action={<Link to="/app/tickets/new"><Button><Plus size={16} />New ticket</Button></Link>} />
      <Card>
        {data?.length ? <ul className="divide-y divide-line">{data.map((t) => (
          <li key={t.id}><Link to={`/app/tickets/${t.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-brand-50/60">
            <div className="min-w-0"><p className="font-semibold">{t.subject}</p><p className="text-sm text-ink-mute">#{t.id} · {label(t.category)}{t.order_number ? ` · ${t.order_number}` : ""} · {fmtDate(t.updated_at)}</p></div><Badge value={t.status} />
          </Link></li>))}</ul>
          : <EmptyState title="No tickets yet" hint="Describe your problem and our assistant will start helping right away." action={<Link to="/app/tickets/new"><Button>Get help</Button></Link>} />}
      </Card>
    </>
  );
}

const CATEGORIES = [["refund", "Refund or return"], ["delivery", "Delivery"], ["product", "Product question"], ["payment", "Payment"], ["account", "Account"], ["other", "Something else"]];

export function NewTicket() {
  const nav = useNavigate(); const toast = useToast(); const [sp] = useSearchParams();
  const orders = useFetch<Order[]>("/api/orders");
  const [f, setF] = useState({ category: "refund", subject: "", description: "", order_id: sp.get("order") ?? "" });
  const [fe, setFe] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (f.subject.trim().length < 3) v.subject = "Give your ticket a short title (3+ characters)";
    if (f.description.trim().length < 10) v.description = "Tell us a bit more (at least 10 characters)";
    setFe(v); if (Object.keys(v).length) return;
    setBusy(true);
    try {
      const r = await api.post<TicketDetail>("/api/tickets", { ...f, order_id: f.order_id || null }, { timeout: 60000 });
      toast("success", "Ticket created"); nav(`/app/tickets/${r.data.id}`);
    } catch (x) { setFe(fieldErrors(x)); toast("error", errorMessage(x, "We couldn't create the ticket.")); }
    finally { setBusy(false); }
  };
  return (
    <>
      <Link to="/app/tickets" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600"><ArrowLeft size={14} />My tickets</Link>
      <PageHeader title="Get help" subtitle="Our assistant reads your message and starts working on it straight away." />
      <Card className="max-w-2xl p-5 sm:p-6">
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="What's this about?"><select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Order (optional)"><select className="input" value={f.order_id} onChange={(e) => setF({ ...f, order_id: e.target.value })} disabled={orders.loading}>
              <option value="">Not about a specific order</option>{orders.data?.map((o) => <option key={o.id} value={o.order_number}>{o.order_number} · {o.item_name} ({inr(o.total_amount)})</option>)}</select></Field>
          </div>
          <Field label="Title" error={fe.subject}><input className={`input ${fe.subject ? "input-error" : ""}`} maxLength={200} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="e.g. Headphones stopped working" /></Field>
          <Field label="What happened?" error={fe.description} hint={`${f.description.length}/4000`}><textarea className={`input min-h-32 ${fe.description ? "input-error" : ""}`} maxLength={4000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Include the order ID if you have it, and what you'd like us to do." /></Field>
          <div className="flex justify-end"><Button type="submit" loading={busy}>Start conversation</Button></div>
        </form>
      </Card>
    </>
  );
}

export function TicketChat() {
  const { id } = useParams(); const toast = useToast();
  const { data, loading, error, retry, reload } = useFetch<TicketDetail>(`/api/tickets/${id}`);
  const [msgs, setMsgs] = useState<Message[]>([]); const [text, setText] = useState(""); const [sending, setSending] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (data) setMsgs(data.messages); }, [data]);
  useEffect(() => { const t = setInterval(() => { if (!sending) reload(); }, 15000); return () => clearInterval(t); }, [sending, reload]);

  if (loading) return <Spinner />;
  if (error || !data) return <ErrorState message={error ?? "Ticket not found"} onRetry={retry} />;
  const closed = data.status === "closed";
  const escalated = data.status === "escalated";

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const content = text.trim(); if (!content || sending) return;
    const temp: Message = { id: -Date.now(), ticket_id: data.id, sender_type: "customer", content, meta: null, created_at: new Date().toISOString() };
    setMsgs((m) => [...m, temp]); setText(""); setSending(true);
    try {
      const r = await api.post<Message[]>(`/api/tickets/${data.id}/messages`, { content }, { timeout: 60000 });
      setMsgs((m) => [...m.filter((x) => x.id !== temp.id), ...r.data]); reload();
    } catch (x) {
      setMsgs((m) => m.filter((y) => y.id !== temp.id)); setText(content);   // restore draft; never imply it was delivered
      toast("error", errorMessage(x, "Your message couldn't be sent.")); reload();
    } finally { setSending(false); box.current?.focus(); }
  };
  return (
    <>
      <Link to="/app/tickets" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600"><ArrowLeft size={14} />My tickets</Link>
      <PageHeader title={data.subject} subtitle={`Ticket #${data.id} · ${label(data.category)} · opened ${fmtDate(data.created_at)}`} action={<Badge value={data.status} />} />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="flex min-h-[28rem] flex-col">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5"><Conversation messages={msgs} viewer="customer" pending={sending} /></div>
          {escalated && <p className="border-t border-line bg-marigold-50 px-5 py-2.5 text-sm text-marigold-700">A support specialist is handling this ticket. You can still add details below.</p>}
          {closed ? <p className="border-t border-line px-5 py-4 text-sm text-ink-soft">This ticket is closed. <Link className="font-semibold text-brand-600" to="/app/tickets/new">Open a new one</Link> if you still need help.</p> : (
            <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
              <label className="sr-only" htmlFor="msg">Message</label>
              <textarea id="msg" ref={box} className="input max-h-40 min-h-[2.75rem] flex-1 resize-none" rows={1} maxLength={2000} value={text} placeholder="Type your message…"
                onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
              <Button type="submit" disabled={!text.trim()} loading={sending} aria-label="Send message"><SendHorizonal size={16} /></Button>
            </form>)}
        </Card>
        <div className="space-y-4">
          {data.order && <Card className="p-4 text-sm"><h2 className="text-base font-bold">Order</h2><p className="mt-2 font-semibold">{data.order.item_name}</p>
            <p className="text-ink-soft">{data.order.order_number} · {inr(data.order.total_amount)}</p><div className="mt-2"><Badge value={data.order.status} /></div>
            <Link className="mt-3 inline-block font-semibold text-brand-600" to={`/app/orders/${data.order.order_number}`}>View order</Link></Card>}
          <Card className="p-4 text-sm"><h2 className="text-base font-bold">Refunds</h2>
            {data.refunds.length ? <ul className="mt-2 space-y-2">{data.refunds.map((r) => <li key={r.id} className="flex items-center justify-between"><span>{r.order_number} · {inr(r.amount)}</span><Badge value={r.status} /></li>)}</ul> : <p className="mt-2 text-ink-soft">No refund on this ticket.</p>}</Card>
        </div>
      </div>
    </>
  );
}
