// Demo mode (P4): one flag decides whether this deployment is the public demo or the real portal.
// DEMO_MODE=true  -> one-tap demo logins and "Demo · fictional data" labels. Point it at the DEMO database.
// anything else   -> production: opens on sign-in, no demo logins, no seed resets.
// Server-only, and not NEXT_PUBLIC_, so nothing in the browser can switch it on.
import "server-only";

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}
