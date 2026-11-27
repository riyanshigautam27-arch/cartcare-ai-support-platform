import { ButtonHTMLAttributes, ReactNode, useEffect, useRef } from "react";
import { AlertTriangle, Inbox, Loader2, RefreshCw } from "lucide-react";
import { label } from "../lib/format";

const TONES: Record<string, string> = {
  open: "bg-river-50 text-river-600", in_progress: "bg-river-50 text-river-600", awaiting_customer: "bg-marigold-50 text-marigold-700",
  escalated: "bg-brick-50 text-brick-700", resolved: "bg-leaf-50 text-leaf-700", closed: "bg-slate-100 text-slate-600",
  processed: "bg-leaf-50 text-leaf-700", pending_review: "bg-marigold-50 text-marigold-700", rejected: "bg-brick-50 text-brick-700",
  pending: "bg-marigold-50 text-marigold-700", needs_info: "bg-marigold-50 text-marigold-700", decided: "bg-leaf-50 text-leaf-700",
  delivered: "bg-leaf-50 text-leaf-700", shipped: "bg-river-50 text-river-600", placed: "bg-slate-100 text-slate-600", cancelled: "bg-brick-50 text-brick-700",
  low: "bg-slate-100 text-slate-600", medium: "bg-river-50 text-river-600", high: "bg-marigold-50 text-marigold-700", urgent: "bg-brick-50 text-brick-700",
};
const TEXT: Record<string, string> = { pending_review: "Under review", processed: "Refunded", awaiting_customer: "Needs your reply" };

export function Badge({ value, staff = false }: { value: string; staff?: boolean }) {
  const text = staff && value === "awaiting_customer" ? "Awaiting customer" : TEXT[value] ?? label(value);
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[value] ?? "bg-slate-100 text-slate-600"}`}>{text}</span>;
}

type Variant = "primary" | "secondary" | "danger" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-600/50",
  secondary: "bg-white text-ink border border-line hover:bg-brand-50 disabled:text-ink-mute",
  danger: "bg-brick-600 text-white hover:bg-brick-700 disabled:bg-brick-600/50",
  ghost: "text-ink-soft hover:bg-brand-50",
};
export function Button({ variant = "primary", loading, children, className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button {...p} disabled={p.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}>
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}{children}
    </button>
  );
}

export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) =>
  <section className={`rounded-xl border border-line bg-white shadow-card ${className}`}>{children}</section>;

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl sm:text-3xl font-bold">{title}</h1>{subtitle && <p className="mt-1 text-ink-soft">{subtitle}</p>}</div>
      {action}
    </div>
  );
}

export const Spinner = ({ text = "Loading…" }: { text?: string }) =>
  <div className="flex items-center justify-center gap-2 py-16 text-ink-mute" role="status"><Loader2 className="animate-spin" size={20} />{text}</div>;

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <Inbox className="text-ink-mute" size={32} /><p className="font-display text-lg font-semibold">{title}</p>
      {hint && <p className="max-w-sm text-sm text-ink-soft">{hint}</p>}{action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-brick-600/30 bg-brick-50 px-6 py-10 text-center">
      <AlertTriangle className="text-brick-600" size={28} /><p className="max-w-md text-sm text-brick-700">{message}</p>
      {onRetry && <Button variant="secondary" onClick={onRetry}><RefreshCw size={16} />Try again</Button>}
    </div>
  );
}

export function Field({ label: l, error, children, hint }: { label: string; error?: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{l}</span>{children}
      {hint && !error && <span className="mt-1 block text-xs text-ink-mute">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-xs font-medium text-brick-600">{error}</span>}
    </label>
  );
}

export function ConfirmDialog({ open, title, body, confirmText, tone = "primary", loading, onConfirm, onCancel, children }:
  { open: boolean; title: string; body: ReactNode; confirmText: string; tone?: "primary" | "danger"; loading?: boolean; onConfirm: () => void; onCancel: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("textarea,button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-xl bg-white p-6 shadow-pop">
        <h2 className="text-xl font-bold">{title}</h2>
        <div className="mt-2 text-sm text-ink-soft">{body}</div>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>Cancel</Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={loading}>{confirmText}</Button>
        </div>
      </div>
    </div>
  );
}
