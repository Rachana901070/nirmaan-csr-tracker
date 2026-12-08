// Small fetch helper for client forms: sends JSON, returns { ok, data } and never throws.
export async function sendJson(url: string, method: "POST" | "PATCH" | "DELETE", payload?: unknown) {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "No connection. Your entries are still here; try again." } };
  }
}
