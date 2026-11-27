import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "./lib/api";

/** GET helper with loading/error/refetch. `deps` re-fetches (e.g. when filters change). */
export function useFetch<T>(url: string | null, params?: Record<string, unknown>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(!!url);
  const [error, setError] = useState<string | null>(null);
  const key = url + JSON.stringify(params ?? {});
  const load = useCallback(async (silent = false) => {
    if (!url) return;
    if (!silent) setLoading(true);
    try { setData((await api.get<T>(url, { params })).data); setError(null); }
    catch (e) { setError(errorMessage(e, "We couldn't load this. Please try again.")); }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: () => load(true), retry: () => load() };
}
