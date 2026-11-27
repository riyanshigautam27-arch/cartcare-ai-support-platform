import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { useFetch } from "../../hooks";
import type { Ticket } from "../../lib/types";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Spinner } from "../../components/ui";
import { fmtDate, label } from "../../lib/format";

const STATUSES = ["open", "in_progress", "awaiting_customer", "escalated", "resolved", "closed"];
const PRIORITIES = ["low", "medium", "high", "urgent"];
const CATS = ["refund", "delivery", "product", "payment", "account", "other"];

export default function AdminTickets() {
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [dq, setDq] = useState(q);
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const status = sp.get("status") ?? "", priority = sp.get("priority") ?? "", category = sp.get("category") ?? "";
  const sort = sp.get("sort") ?? "created_at", order = sp.get("order") ?? "desc";
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const { data, loading, error, retry } = useFetch<Ticket[]>("/api/tickets", { q: dq || undefined, status: status || undefined, priority: priority || undefined, category: category || undefined, sort, order, limit: 100 });
  const th = (key: string, text: string) => (
    <th className="th"><button className="inline-flex items-center gap-1 font-semibold" onClick={() => { const n = new URLSearchParams(sp); n.set("sort", key); n.set("order", sort === key && order === "desc" ? "asc" : "desc"); setSp(n, { replace: true }); }} aria-label={`Sort by ${text}`}>
      {text}{sort === key && (order === "desc" ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}</button></th>);
  const sel = (name: string, val: string, opts: string[]) => (
    <select aria-label={`Filter by ${name}`} className="input !w-auto" value={val} onChange={(e) => set(name, e.target.value)}><option value="">All {name === "category" ? "categories" : name === "status" ? "statuses" : "priorities"}</option>{opts.map((o) => <option key={o} value={o}>{label(o)}</option>)}</select>);
  return (
    <>
      <PageHeader title="Tickets" subtitle="Search, filter and open any customer conversation." />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <div className="relative min-w-[14rem] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" /><input className="input !pl-9" placeholder="Search subject, customer, or ticket #" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search tickets" /></div>
          {sel("status", status, STATUSES)}{sel("priority", priority, PRIORITIES)}{sel("category", category, CATS)}
        </div>
        {loading ? <Spinner /> : error ? <div className="p-4"><ErrorState message={error} onRetry={retry} /></div> : !data?.length ? <EmptyState title="No tickets match" hint="Try clearing a filter or searching for something else." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[44rem]"><thead className="border-b border-line bg-paper"><tr><th className="th">#</th><th className="th">Subject</th><th className="th">Customer</th>{th("priority", "Priority")}{th("status", "Status")}{th("created_at", "Created")}</tr></thead>
            <tbody className="divide-y divide-line">{data.map((t) => (
              <tr key={t.id} className="hover:bg-brand-50/60"><td className="td text-ink-mute">{t.id}</td>
                <td className="td"><Link className="font-semibold text-brand-600" to={`/staff/tickets/${t.id}`}>{t.subject}</Link><span className="block text-xs text-ink-mute">{label(t.category)}{t.order_number ? ` · ${t.order_number}` : ""}</span></td>
                <td className="td">{t.customer_name}</td><td className="td"><Badge value={t.priority} /></td><td className="td"><Badge value={t.status} staff /></td><td className="td whitespace-nowrap text-ink-soft">{fmtDate(t.created_at)}</td></tr>))}</tbody></table></div>)}
      </Card>
    </>
  );
}
