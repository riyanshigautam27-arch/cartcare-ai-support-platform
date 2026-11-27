import { useState } from "react";
import { useFetch } from "../../hooks";
import type { Escalation } from "../../lib/types";
import { Card, EmptyState, ErrorState, PageHeader, Spinner } from "../../components/ui";
import EscalationCard from "../../components/EscalationCard";

const TABS = [["pending", "Pending"], ["needs_info", "Awaiting customer"], ["decided", "Decided"]] as const;
export function Escalations() {
  const [tab, setTab] = useState<string>("pending");
  const { data, loading, error, retry, reload } = useFetch<Escalation[]>("/api/escalations", { status: tab });
  return (
    <>
      <PageHeader title="Refund reviews" subtitle="Refunds above ₹5,000 and other cases the assistant handed to a person." />
      <div role="tablist" className="mb-4 flex gap-1 rounded-lg bg-white p-1 shadow-card sm:inline-flex">
        {TABS.map(([v, l]) => <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={`flex-1 rounded-md px-4 py-2 text-sm font-semibold ${tab === v ? "bg-brand-600 text-white" : "text-ink-soft hover:bg-brand-50"}`}>{l}</button>)}
      </div>
      {loading ? <Spinner /> : error ? <ErrorState message={error} onRetry={retry} /> : data?.length ? <div className="space-y-4">{data.map((e) => <EscalationCard key={e.id} esc={e} showTicketLink onDone={reload} />)}</div>
        : <Card><EmptyState title="Nothing here" hint="Escalations in this state will appear in this list." /></Card>}
    </>
  );
}
