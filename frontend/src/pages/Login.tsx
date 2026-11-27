import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { MessagesSquare, ShieldCheck, Zap } from "lucide-react";
import { useAuth } from "../context/Auth";
import { errorMessage, fieldErrors } from "../lib/api";
import { Button, Field } from "../components/ui";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="hidden flex-col justify-between bg-brand-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-500"><span className="h-4 w-4 rounded-full border-[3px] border-marigold-500" /></span>
          <span className="font-display text-xl font-bold">CartCare</span>
        </div>
        <div>
          <h2 className="max-w-md text-4xl font-bold leading-tight">Got a problem with an order? Let's sort it out.</h2>
          <ul className="mt-8 space-y-4 text-brand-100">
            <li className="flex gap-3"><MessagesSquare className="mt-0.5 shrink-0 text-marigold-500" size={20} />Chat about a delivery, return or refund and get a reply in seconds.</li>
            <li className="flex gap-3"><Zap className="mt-0.5 shrink-0 text-marigold-500" size={20} />Qualifying refunds up to ₹5,000 are approved instantly.</li>
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 shrink-0 text-marigold-500" size={20} />Bigger refunds are checked by a real person on our team.</li>
          </ul>
        </div>
        <p className="text-sm text-brand-100/70">Demo environment · simulated payments only</p>
      </div>
      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md"><h1 className="text-3xl font-bold">{title}</h1><p className="mb-6 mt-1 text-ink-soft">{subtitle}</p>{children}</div>
      </div>
    </div>
  );
}

const DEMO = [
  { label: "Customer", email: "kabir.malhotra@mailbox-demo.com", pw: "Customer@123" },
  { label: "Support agent", email: "vikram.singh@cartcare-demo.com", pw: "Admin@12345" },
  { label: "Admin", email: "ananya.rao@cartcare-demo.com", pw: "Admin@12345" },
];

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [err, setErr] = useState(""); const [fe, setFe] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={from ?? (user.role === "customer" ? "/app" : "/staff")} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setFe({});
    if (!email.trim() || !pw) { setFe({ email: email.trim() ? "" : "Enter your email", password: pw ? "" : "Enter your password" }); return; }
    setBusy(true);
    try { const u = await login(email.trim(), pw); nav(from ?? (u.role === "customer" ? "/app" : "/staff"), { replace: true }); }
    catch (x) { setErr(errorMessage(x, "Couldn't sign you in.")); setFe(fieldErrors(x)); }
    finally { setBusy(false); }
  };
  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Pick up where you left off.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err && <div role="alert" className="rounded-lg bg-brick-50 px-3 py-2.5 text-sm text-brick-700">{err}</div>}
        <Field label="Email" error={fe.email}><input className={`input ${fe.email ? "input-error" : ""}`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password" error={fe.password}><input className={`input ${fe.password ? "input-error" : ""}`} type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Button type="submit" loading={busy} className="w-full">Sign in</Button>
      </form>
      <p className="mt-5 text-sm text-ink-soft">New here? <Link className="font-semibold text-brand-600 underline" to="/register">Create an account</Link></p>
      <div className="mt-8 rounded-lg border border-dashed border-line p-4">
        <p className="text-xs font-semibold text-ink-mute">Demo accounts (development only)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEMO.map((d) => <button key={d.label} type="button" onClick={() => { setEmail(d.email); setPw(d.pw); }} className="rounded-md border border-line bg-white px-3 py-1.5 text-xs font-semibold hover:bg-brand-50">{d.label}</button>)}
        </div>
      </div>
    </AuthShell>
  );
}
