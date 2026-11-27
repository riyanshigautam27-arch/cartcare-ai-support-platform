import { FormEvent, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/Auth";
import { errorMessage, fieldErrors } from "../lib/api";
import { Button, Field } from "../components/ui";
import { AuthShell } from "./Login";

export default function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [fe, setFe] = useState<Record<string, string>>({}); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/app" replace />;

  const validate = () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "Enter your full name";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Enter a valid email address";
    if (f.password.length < 8) e.password = "Use at least 8 characters";
    else if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = "Include both letters and numbers";
    return e;
  };
  const submit = async (ev: FormEvent) => {
    ev.preventDefault(); setErr("");
    const e = validate(); setFe(e); if (Object.keys(e).length) return;
    setBusy(true);
    try { await register(f.name.trim(), f.email.trim(), f.password); nav("/app", { replace: true }); }
    catch (x) { setErr(errorMessage(x)); setFe(fieldErrors(x)); }
    finally { setBusy(false); }
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <AuthShell title="Create your account" subtitle="Track orders and get help in one place.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err && <div role="alert" className="rounded-lg bg-brick-50 px-3 py-2.5 text-sm text-brick-700">{err}</div>}
        <Field label="Full name" error={fe.name}><input className={`input ${fe.name ? "input-error" : ""}`} autoComplete="name" value={f.name} onChange={set("name")} /></Field>
        <Field label="Email" error={fe.email}><input className={`input ${fe.email ? "input-error" : ""}`} type="email" autoComplete="email" value={f.email} onChange={set("email")} /></Field>
        <Field label="Password" error={fe.password} hint="At least 8 characters, with letters and numbers"><input className={`input ${fe.password ? "input-error" : ""}`} type="password" autoComplete="new-password" value={f.password} onChange={set("password")} /></Field>
        <Button type="submit" loading={busy} className="w-full">Create account</Button>
      </form>
      <p className="mt-5 text-sm text-ink-soft">Already registered? <Link className="font-semibold text-brand-600 underline" to="/login">Sign in</Link></p>
    </AuthShell>
  );
}
