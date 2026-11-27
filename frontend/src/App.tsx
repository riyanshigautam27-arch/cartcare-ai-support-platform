import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./context/Auth";
import { Spinner } from "./components/ui";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/customer/Dashboard";
import { Orders, OrderDetail } from "./pages/customer/Orders";
import { Tickets, NewTicket, TicketChat } from "./pages/customer/Tickets";
import RefundRequest from "./pages/customer/RefundRequest";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminTickets from "./pages/admin/Tickets";
import AdminTicketDetail from "./pages/admin/TicketDetail";
import { Escalations } from "./pages/admin/Escalations";
import { Audit } from "./pages/admin/Audit";

/** UX-only route guard. The API enforces the real authorization on every request. */
export function Protected({ staff }: { staff: boolean }) {
  const { user, loading, isStaff } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (staff !== isStaff) return <Navigate to={isStaff ? "/staff" : "/app"} replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<Protected staff={false} />}><Route path="/app" element={<Layout />}>
        <Route index element={<Dashboard />} /><Route path="orders" element={<Orders />} /><Route path="orders/:ref" element={<OrderDetail />} />
        <Route path="tickets" element={<Tickets />} /><Route path="tickets/new" element={<NewTicket />} /><Route path="tickets/:id" element={<TicketChat />} />
        <Route path="refund" element={<RefundRequest />} />
      </Route></Route>
      <Route element={<Protected staff />}><Route path="/staff" element={<Layout />}>
        <Route index element={<AdminDashboard />} /><Route path="tickets" element={<AdminTickets />} /><Route path="tickets/:id" element={<AdminTicketDetail />} />
        <Route path="escalations" element={<Escalations />} /><Route path="audit" element={<Audit />} />
      </Route></Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
