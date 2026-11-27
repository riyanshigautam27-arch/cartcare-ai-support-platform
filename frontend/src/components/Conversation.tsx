import { useEffect, useRef } from "react";
import { Bot, Headset, User as UserIcon, Info, ShieldAlert, Check, X as XIcon } from "lucide-react";
import type { Message } from "../lib/types";
import { fmtDateTime, TOOL_LABELS } from "../lib/format";

/** Tool trace: what the agent actually did, shown as small chips under its message. */
function Trace({ tools }: { tools: NonNullable<Message["meta"]>["tools"] }) {
  if (!tools?.length) return null;
  return (
    <ol className="mt-2 flex flex-wrap gap-1.5" aria-label="Actions taken">
      {tools.map((t, i) => (
        <li key={i} className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${t.ok ? "border-brand-100 bg-brand-50 text-brand-700" : "border-brick-600/25 bg-brick-50 text-brick-700"}`}>
          {t.ok ? <Check size={12} /> : <XIcon size={12} />}{TOOL_LABELS[t.name] ?? t.name}
        </li>
      ))}
    </ol>
  );
}

// Message text is rendered as plain React text nodes (never as HTML), so customer content cannot inject markup.
const renderText = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>);

export default function Conversation({ messages, viewer, pending }: { messages: Message[]; viewer: "customer" | "staff"; pending?: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [messages.length, pending]);
  if (!messages.length) return <p className="py-10 text-center text-sm text-ink-mute">No messages yet.</p>;
  return (
    <div className="space-y-4" role="log" aria-live="polite" aria-label="Conversation">
      {messages.map((m) => {
        const mine = viewer === "customer" ? m.sender_type === "customer" : m.sender_type === "staff";
        if (m.sender_type === "system") return (
          <div key={m.id} className="mx-auto flex max-w-xl items-start gap-2 rounded-lg bg-marigold-50 px-3 py-2 text-sm text-marigold-700"><Info size={16} className="mt-0.5 shrink-0" /><span>{m.content}</span></div>
        );
        const Icon = m.sender_type === "ai_agent" ? Bot : m.sender_type === "staff" ? Headset : UserIcon;
        const who = m.sender_type === "ai_agent" ? "AI assistant" : m.sender_type === "staff" ? "Support team" : viewer === "customer" ? "You" : "Customer";
        return (
          <div key={m.id} className={`flex gap-2.5 ${mine ? "flex-row-reverse" : ""}`}>
            <span className={`mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full ${m.sender_type === "ai_agent" ? "bg-brand-600 text-white" : m.sender_type === "staff" ? "bg-marigold-500 text-white" : "bg-line text-ink-soft"}`}><Icon size={16} /></span>
            <div className={`max-w-[85%] sm:max-w-[75%] ${mine ? "items-end text-right" : ""}`}>
              <p className="mb-1 text-xs text-ink-mute">{who} · <time dateTime={m.created_at}>{fmtDateTime(m.created_at)}</time></p>
              <div className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-left text-[15px] leading-relaxed ${mine ? "rounded-tr-sm bg-brand-600 text-white" : "rounded-tl-sm border border-line bg-white"}`}>{renderText(m.content)}</div>
              {m.meta?.injection_flagged && <p className="mt-1 flex items-center gap-1 text-xs text-marigold-700"><ShieldAlert size={12} />Request flagged: policy overrides are ignored</p>}
              <Trace tools={m.meta?.tools} />
            </div>
          </div>
        );
      })}
      {pending && (
        <div className="flex items-center gap-2 text-sm text-ink-mute" role="status"><span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-white"><Bot size={16} /></span>The assistant is working on it…</div>
      )}
      <div ref={end} />
    </div>
  );
}
