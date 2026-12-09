// For check scripts that call the running app: sign in as a seeded person through the demo login
// (needs DEMO_MODE=true on the server) and return the session cookie to send with later requests.
export async function sessionCookie(base: string, userId: string): Promise<string> {
  const res = await fetch(`${base}/api/demo-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: base },
    body: JSON.stringify({ userId }),
  });
  if (!res.ok) throw new Error(`Demo login failed (${res.status}). Is DEMO_MODE=true on the server?`);
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}
