// Better Auth's own endpoints (sign in, sign out, session). Sign-up is switched off in lib/auth.ts.
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler(auth);
