import { Link } from "react-router-dom";
import { ArrowRight, MessageSquarePlus } from "lucide-react";
import { useAuth } from "../../context/Auth";
import { useFetch } from "../../hooks";
import type { Order, Refund, Ticket } from "../../lib/types";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Spinner } from "../../components/ui";
import { fmtDate, inr } from "../../lib/format";

export default function Dashboard() {
  const { user } = useAuth();
  const orders = useFetch<Order[]>("/api/orders");
  const tickets = useFetch<Ticket[]>("/api/tickets", { limit: 50 });
  const refunds = useFetch<Refund[]>("/api/refunds");
  if (orders.loading || tickets.loading || refunds.loading) return <Spinner />;
  const err = orders.error || tickets.error || refunds.error;
  if (err) return <ErrorState message={err} onRetry={() => { orders.retry(); tickets.retry(); refunds.retry(); }} />;
  const open = (tickets.data ?? []).filter((t) => !["resolved", "closed"].includes(t.status));
  return (
    <>
      <PageHeader title={`Hello, ${user?.name.split(" ")[0]}`} subtitle="Here's what's happening with your orders and requests."
        action={<Link to="/app/tickets/new"><Button><MessageSquarePlus size={16} />Get help</Button></Link>} />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <div className="flex items-center justify-between border-b border-line px-5 py-4"><h2 className="text-lg font-bold">Recent orders</h2><Link to="/app/orders" className="flex items-center gap-1 text-sm font-semibold text-brand-600">All orders<ArrowRight size={14} /></Link></div>
          {orders.data?.length ? <ul className="divide-y divide-line">{orders.data.slice(0, 4).map((o) => (
            <li key={o.id}><Link to={`/app/orders/${o.order_number}`} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-brand-50/60">
              <div className="min-w-0"><p className="truncate font-semibold">{o.item_name}</p><p className="text-sm text-ink-mute">{o.order_number} · {inr(o.total_amount)}</p></div><Badge value={o.status} />
            </Link></li>))}</ul> : <EmptyState title="No orders yet" hint="Your orders will show up here once you place one." />}
        </Card>
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between border-b border-line px-5 py-4"><h2 className="text-lg font-bold">Open tickets</h2><span className="text-sm text-ink-mute">{open.length} open</span></div>
          {open.length ? <ul className="divide-y divide-line">{open.slice(0, 4).map((t) => (
            <li key={t.id}><Link to={`/app/tickets/${t.id}`} className="block px-5 py-3.5 hover:bg-brand-50/60"><div className="flex items-start justify-between gap-2"><p className="font-semibold leading-snug">{t.subject}</p><Badge value={t.status} /></div><p className="mt-0.5 text-xs text-ink-mute">Updated {fmtDate(t.updated_at)}</p></Link></li>))}</ul>
            : <EmptyState title="Nothing open" hint="Start a conversation whenever you need help with an order." />}
        </Card>
        <Card className="lg:col-span-5">
          <div className="border-b border-line px-5 py-4"><h2 className="text-lg font-bold">Refund status</h2></div>
          {refunds.data?.length ? (
            <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Order</th><th className="th">Amount</th><th className="th">Status</th><th className="th">Requested</th><th className="th" /></tr></thead>
              <tbody className="divide-y divide-line">{refunds.data.map((r) => (
                <tr key={r.id}><td className="td font-semibold">{r.order_number}</td><td className="td">{inr(r.amount)}</td><td className="td"><Badge value={r.status} /></td><td className="td text-ink-soft">{fmtDate(r.created_at)}</td>
                  <td className="td text-right">{r.ticket_id && <Link className="font-semibold text-brand-600" to={`/app/tickets/${r.ticket_id}`}>View</Link>}</td></tr>))}</tbody></table></div>
          ) : <EmptyState title="No refund requests" hint="If an order has a problem, ask for a refund and track it here." />}
        </Card>
      </div>
    </>
  );
}
