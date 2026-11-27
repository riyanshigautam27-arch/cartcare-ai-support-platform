import { FormEvent, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import axios from "axios";
import { api, errorMessage } from "../../lib/api";
import { useFetch } from "../../hooks";
import { useToast } from "../../context/Toast";
import type { Order, Refund } from "../../lib/types";
import { Card, ConfirmDialog, ErrorState, Field, PageHeader, Spinner, Button } from "../../components/ui";
import { inr } from "../../lib/format";

type Result = { kind: "ok"; refund: Refund } | { kind: "fail"; message: string; ticketId?: number };

export default function RefundRequest() {
  const [sp] = useSearchParams(); const toast = useToast();
  const orders = useFetch<Order[]>("/api/orders");
  const [order, setOrder] = useState(sp.get("order") ?? ""); const [amount, setAmount] = useState(""); const [reason, setReason] = useState("");
  const [fe, setFe] = useState<Record<string, string>>({}); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const key = useRef(crypto.randomUUID());   // one key per form session: double-clicks / retries can't create two refunds

  if (orders.loading) return <Spinner />;
  if (orders.error) return <ErrorState message={orders.error} onRetry={orders.retry} />;
  const eligible = (orders.data ?? []).filter((o) => o.status === "delivered");
  const sel = eligible.find((o) => o.order_number === order);

  const review = (e: FormEvent) => {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (!order) v.order = "Choose the order you want refunded";
    if (amount && (!(Number(amount) > 0) || (sel && Number(amount) > sel.total_amount))) v.amount = `Enter an amount up to ${sel ? inr(sel.total_amount) : "the order total"}`;
    if (reason.trim().length < 5) v.reason = "Tell us why (at least 5 characters)";
    setFe(v); if (!Object.keys(v).length) setConfirm(true);
  };
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post<Refund>("/api/refunds", { order_id: order, amount: amount ? Number(amount) : null, reason: reason.trim() }, { headers: { "Idempotency-Key": key.current } });
      setResult({ kind: "ok", refund: r.data });
    } catch (x) {
      const tid = axios.isAxiosError(x) ? x.response?.data?.error?.details?.ticket_id : undefined;
      setResult({ kind: "fail", message: errorMessage(x, "We couldn't process the refund request."), ticketId: tid });
      toast("error", "The refund request wasn't completed");
    } finally { setBusy(false); setConfirm(false); }
  };

  if (result?.kind === "ok") {
    const r = result.refund; const review_ = r.status === "pending_review";
    return (<><PageHeader title="Refund request" /><Card className="max-w-xl p-6 text-center">
      {review_ ? <Clock className="mx-auto text-marigold-500" size={40} /> : <CheckCircle2 className="mx-auto text-leaf-600" size={40} />}
      <h2 className="mt-3 text-xl font-bold">{review_ ? "Sent for review" : "Refund processed"}</h2>
      <p className="mt-2 text-ink-soft">{review_ ? `Refunds above ₹5,000 are checked by our support team. We've received your request for ${inr(r.amount)} and will update your ticket.`
        : `${inr(r.amount)} is on its way to your original payment method (ref ${r.transaction_ref}). It usually arrives in 5–7 business days.`}</p>
      <div className="mt-5 flex justify-center gap-3">{r.ticket_id && <Link to={`/app/tickets/${r.ticket_id}`}><Button>Track on ticket</Button></Link>}<Link to="/app"><Button variant="secondary">Back to overview</Button></Link></div></Card></>);
  }
  return (
    <>
      <PageHeader title="Request a refund" subtitle="We check your order and our return policy before anything is refunded." />
      <Card className="max-w-2xl p-5 sm:p-6">
        {result?.kind === "fail" && (
          <div role="alert" className="mb-5 flex gap-3 rounded-lg bg-brick-50 p-4 text-sm text-brick-700"><XCircle className="mt-0.5 shrink-0" size={18} />
            <div><p className="font-semibold">Refund not processed</p><p>{result.message}</p>{result.ticketId && <Link className="mt-1 inline-block font-semibold underline" to={`/app/tickets/${result.ticketId}`}>Talk to us about it</Link>}</div></div>)}
        {eligible.length === 0 ? <p className="text-ink-soft">None of your orders have been delivered yet, so there's nothing to refund.</p> : (
          <form onSubmit={review} className="space-y-5" noValidate>
            <Field label="Order" error={fe.order}><select className={`input ${fe.order ? "input-error" : ""}`} value={order} onChange={(e) => { setOrder(e.target.value); setResult(null); key.current = crypto.randomUUID(); }}>
              <option value="">Select an order</option>{eligible.map((o) => <option key={o.id} value={o.order_number}>{o.order_number} · {o.item_name} ({inr(o.total_amount)})</option>)}</select></Field>
            <Field label="Amount (optional)" error={fe.amount} hint="Leave blank to refund the full order total."><input className={`input ${fe.amount ? "input-error" : ""}`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder={sel ? String(sel.total_amount) : "Full amount"} /></Field>
            <Field label="Reason" error={fe.reason}><textarea className={`input min-h-24 ${fe.reason ? "input-error" : ""}`} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What's wrong with the item?" /></Field>
            <div className="flex justify-end"><Button type="submit">Review request</Button></div>
          </form>)}
      </Card>
      <ConfirmDialog open={confirm} title="Submit refund request?" confirmText="Submit request" loading={busy} onConfirm={submit} onCancel={() => setConfirm(false)}
        body={<>You're asking for a refund of <strong>{inr(amount ? Number(amount) : sel?.total_amount ?? 0)}</strong> on <strong>{sel?.item_name}</strong>. The result depends on our return policy for this item.</>} />
    </>
  );
}
