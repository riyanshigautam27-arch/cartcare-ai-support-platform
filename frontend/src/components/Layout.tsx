import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, Package, LifeBuoy, PlusCircle, ShieldAlert, ScrollText, LogOut, Menu, X, Ticket, Undo2 } from "lucide-react";
import { useAuth } from "../context/Auth";

const CUSTOMER = [
  { to: "/app", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/app/orders", label: "My orders", icon: Package },
  { to: "/app/tickets", label: "My tickets", icon: Ticket },
  { to: "/app/refund", label: "Refund request", icon: Undo2 },
  { to: "/app/tickets/new", label: "Contact support", icon: PlusCircle },
];
const STAFF = [
  { to: "/staff", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/staff/tickets", label: "Tickets", icon: LifeBuoy },
  { to: "/staff/escalations", label: "Refund approvals", icon: ShieldAlert },
  { to: "/staff/audit", label: "Activity log", icon: ScrollText },
];

export default function Layout() {
  const { user, isStaff, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const items = isStaff ? STAFF : CUSTOMER;
  const side = (
    <nav className="flex h-full flex-col" aria-label="Main">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500"><span className="h-3.5 w-3.5 rounded-full border-[3px] border-marigold-500" /></span>
        <div className="leading-tight"><p className="font-display text-lg font-bold text-white">CartCare</p><p className="text-xs text-brand-100">{isStaff ? "Agent desk" : "Customer care"}</p></div>
      </div>
      <ul className="flex-1 space-y-1 px-3">
        {items.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink to={to} end={end} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? "bg-white/15 text-white" : "text-brand-100 hover:bg-white/10"}`}>
              <Icon size={18} />{label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="border-t border-white/10 p-4">
        <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
        <p className="truncate text-xs text-brand-100">{user?.role === "admin" ? "Administrator" : user?.role === "agent" ? "Support agent" : user?.email}</p>
        <button onClick={() => { logout(); nav("/login"); }} className="mt-3 flex items-center gap-2 text-sm text-brand-100 hover:text-white"><LogOut size={16} />Sign out</button>
      </div>
    </nav>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 bg-brand-900 lg:block"><div className="sticky top-0 h-screen">{side}</div></aside>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-brand-900 px-4 py-3 text-white lg:hidden">
        <span className="font-display text-lg font-bold">CartCare</span>
        <button aria-label="Open menu" onClick={() => setOpen(true)}><Menu /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <div className="relative h-full w-72 bg-brand-900"><button aria-label="Close menu" className="absolute right-3 top-4 text-white" onClick={() => setOpen(false)}><X /></button>{side}</div>
        </div>
      )}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8"><div className="mx-auto max-w-6xl"><Outlet /></div></main>
    </div>
  );
}
