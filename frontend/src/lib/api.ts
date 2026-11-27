import axios, { AxiosError } from "axios";

const TOKEN_KEY = "cc_token";
export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t: string) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000", timeout: 30000 });

api.interceptors.request.use((cfg) => {
  const t = tokenStore.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };
api.interceptors.response.use((r) => r, (err: AxiosError) => {
  const url = err.config?.url ?? "";
  if (err.response?.status === 401 && !url.includes("/auth/login")) onUnauthorized();
  return Promise.reject(err);
});

export interface ApiFieldError { field: string; message: string }
/** Turns any failure into a message a customer can act on. Never shows stack traces or raw server text. */
export function errorMessage(e: unknown, fallback = "Something went wrong. Please try again."): string {
  const err = e as AxiosError<{ error?: { message?: string } }>;
  if (err?.response?.data?.error?.message) return err.response.data.error.message;
  if (err?.code === "ECONNABORTED") return "The request took too long. Please try again.";
  if (err?.request && !err.response) return "Can't reach the server. Check your connection and try again.";
  return fallback;
}
export function fieldErrors(e: unknown): Record<string, string> {
  const d = (e as AxiosError<{ error?: { details?: ApiFieldError[] } }>)?.response?.data?.error?.details;
  const out: Record<string, string> = {};
  if (Array.isArray(d)) d.forEach((x) => { if (x?.field) out[x.field] = x.message; });
  return out;
}
export function errorCode(e: unknown): string | undefined {
  return (e as AxiosError<{ error?: { code?: string } }>)?.response?.data?.error?.code;
}
