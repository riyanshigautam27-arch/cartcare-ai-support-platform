import { useFetch } from "../../hooks";
import type { AuditEntry } from "../../lib/types";
import { Card, EmptyState, ErrorState, PageHeader, Spinner } from "../../components/ui";
import { fmtDateTime, label } from "../../lib/format";

export function Audit() {
  const { data, loading, error, retry } = useFetch<AuditEntry[]>("/api/audit", { limit: 200 });
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={retry} />;
  return (
    <>
      <PageHeader title="Audit trail" subtitle="Refund requests, decisions, escalations and security events." />
      <Card>{data?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[40rem]"><thead className="border-b border-line bg-paper"><tr><th className="th">When</th><th className="th">Action</th><th className="th">Entity</th><th className="th">Actor</th><th className="th">Details</th></tr></thead>
        <tbody className="divide-y divide-line">{data.map((a) => <tr key={a.id}><td className="td whitespace-nowrap text-ink-soft">{fmtDateTime(a.created_at)}</td><td className="td font-semibold">{label(a.action)}</td><td className="td">{a.entity_type} {a.entity_id ?? ""}</td><td className="td">{label(a.actor_type)}{a.actor_id ? ` #${a.actor_id}` : ""}</td>
          <td className="td max-w-xs truncate text-xs text-ink-mute" title={a.details ? JSON.stringify(a.details) : ""}>{a.details ? JSON.stringify(a.details) : "—"}</td></tr>)}</tbody></table></div> : <EmptyState title="No audit events yet" />}</Card>
    </>
  );
}
