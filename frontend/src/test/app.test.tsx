import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AxiosError } from "axios";
import { errorMessage, fieldErrors } from "../lib/api";
import { inr, label } from "../lib/format";
import Conversation from "../components/Conversation";
import { Badge, ConfirmDialog } from "../components/ui";
import Login from "../pages/Login";
import { Protected } from "../App";
import { AuthProvider } from "../context/Auth";
import { ToastProvider } from "../context/Toast";
import type { Message } from "../lib/types";

const apiErr = (status: number, body: unknown) => new AxiosError("x", "ERR", undefined, {}, { status, data: body, statusText: "", headers: {}, config: {} as never });

describe("error handling", () => {
  it("shows the API's message, never raw internals", () => {
    expect(errorMessage(apiErr(422, { error: { message: "Order is outside the return window" } }))).toBe("Order is outside the return window");
  });
  it("explains network failures", () => {
    const e = new AxiosError("Network Error", "ERR_NETWORK", undefined, {}); // request without response
    expect(errorMessage(e)).toMatch(/can't reach the server/i);
  });
  it("maps validation details to fields", () => {
    expect(fieldErrors(apiErr(422, { error: { details: [{ field: "email", message: "bad" }] } }))).toEqual({ email: "bad" });
  });
});

describe("formatting", () => {
  it("formats rupees and labels", () => { expect(inr(64990)).toBe("₹64,990.00"); expect(label("pending_review")).toBe("Pending review"); });
  it("badge uses customer-friendly wording", () => { render(<Badge value="pending_review" />); expect(screen.getByText("Under review")).toBeInTheDocument(); });
});

const msg = (over: Partial<Message>): Message => ({ id: 1, ticket_id: 1, sender_type: "customer", content: "hi", meta: null, created_at: new Date().toISOString(), ...over });

describe("Conversation", () => {
  it("renders user content as text, not HTML (no injection)", () => {
    const { container } = render(<Conversation viewer="customer" messages={[msg({ content: '<img src=x onerror="alert(1)"><script>alert(2)</script>' })]} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/<img src=x/)).toBeInTheDocument();
  });
  it("shows which tools the agent used and any injection flag", () => {
    render(<Conversation viewer="customer" messages={[msg({ id: 2, sender_type: "ai_agent", content: "Done", meta: { tools: [{ name: "get_order_details", ok: true }, { name: "process_refund", ok: false }], injection_flagged: true } })]} />);
    expect(screen.getByText("Checked your order")).toBeInTheDocument();
    expect(screen.getByText("Requested refund")).toBeInTheDocument();
    expect(screen.getByText(/flagged/i)).toBeInTheDocument();
  });
});

describe("ConfirmDialog", () => {
  it("calls confirm/cancel and is closed when not open", async () => {
    const onConfirm = vi.fn(); const onCancel = vi.fn();
    const { rerender } = render(<ConfirmDialog open={false} title="T" body="b" confirmText="Do it" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(<ConfirmDialog open title="T" body="b" confirmText="Do it" onConfirm={onConfirm} onCancel={onCancel} />);
    await userEvent.click(screen.getByRole("button", { name: "Do it" })); expect(onConfirm).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" })); expect(onCancel).toHaveBeenCalled();
  });
});

describe("routing + forms", () => {
  it("redirects anonymous users to login", () => {
    render(<MemoryRouter initialEntries={["/app"]}><AuthProvider><Routes><Route element={<Protected staff={false} />}><Route path="/app" element={<p>secret</p>} /></Route><Route path="/login" element={<p>login page</p>} /></Routes></AuthProvider></MemoryRouter>);
    expect(screen.getByText("login page")).toBeInTheDocument(); expect(screen.queryByText("secret")).toBeNull();
  });
  it("login validates empty fields before calling the API", async () => {
    render(<MemoryRouter><ToastProvider><AuthProvider><Login /></AuthProvider></ToastProvider></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter your email")).toBeInTheDocument(); expect(screen.getByText("Enter your password")).toBeInTheDocument();
  });
});
