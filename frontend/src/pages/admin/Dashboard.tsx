import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Inbox, Ticket, Wallet } from "lucide-react";
import { useFetch } from "../../hooks";
import type { Escalation, Stats } from "../../lib/types";
import { Card, EmptyState, ErrorState, PageHeader, Spinner } from "../../components/ui";
import EscalationCard from "../../components/EscalationCard";
import { inr } from "../../lib/format";

const Stat = ({ icon: Icon, label, value, tone, to }: { icon: typeof Ticket; label: string; value: string | number; tone: string; to: string }) => (
  <Link to={to}><Card className="flex items-center gap-4 p-4 transition-colors hover:border-brand-500"><span className={`grid h-11 w-11 place-items-center rounded-lg ${tone}`}><Icon size={20} /></span>
    <div><p className="font-display text-2xl font-bold leading-none">{value}</p><p className="mt-1 text-sm text-ink-soft">{label}</p></div></Card></Link>
);

export default function AdminDashboard() {
  const stats = useFetch<Stats>("/api/admin/stats");
  const esc = useFetch<Escalation[]>("/api/escalations", { status: "pending" });
  if (stats.loading || esc.loading) return <Spinner />;
  if (stats.error || esc.error) return <ErrorState message={(stats.error || esc.error)!} onRetry={() => { stats.retry(); esc.retry(); }} />;
  const s = stats.data!;
  return (
    <>
      <PageHeader title="Support overview" subtitle="Queue health and items that need a human decision." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Ticket} label="Total tickets" value={s.total_tickets} tone="bg-river-50 text-river-600" to="/staff/tickets" />
        <Stat icon={Inbox} label="Open tickets" value={s.open_tickets} tone="bg-marigold-50 text-marigold-700" to="/staff/tickets?status=open" />
        <Stat icon={CheckCircle2} label="Resolved tickets" value={s.resolved_tickets} tone="bg-leaf-50 text-leaf-700" to="/staff/tickets?status=resolved" />
        <Stat icon={AlertTriangle} label="Refunds pending review" value={s.pending_refunds} tone="bg-brick-50 text-brick-700" to="/staff/escalations" />
      </div>
      <Card className="mt-4 flex items-center gap-3 p-4 text-sm"><Wallet className="text-brand-600" size={18} />Total refunded (simulated): <strong>{inr(s.refunded_amount)}</strong><span className="text-ink-mute">· {s.escalated_tickets} escalated ticket{s.escalated_tickets === 1 ? "" : "s"}</span></Card>
      <h2 className="mb-3 mt-8 text-xl font-bold">Waiting for your decision</h2>
      {esc.data?.length ? <div className="space-y-4">{esc.data.slice(0, 5).map((e) => <EscalationCard key={e.id} esc={e} showTicketLink onDone={() => { esc.reload(); stats.reload(); }} />)}</div>
        : <Card><EmptyState title="All caught up" hint="No escalations are waiting for review." /></Card>}
    </>
  );
}
