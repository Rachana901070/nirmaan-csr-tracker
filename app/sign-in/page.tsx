// Sign-in (Task 19b, E2; portal refinements, section 1). Same screen as the start page: email and password first; demo
// access below it only in demo mode. Accounts are created by an administrator (no public sign-up).
// Already signed in? Straight to your home.
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/access";
import { ROLE_HOME } from "@/lib/roles";
import { SignInScreen } from "@/components/auth/sign-in-screen";
import { demoPeople } from "@/lib/demo-people";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage() {
  const user = await getCurrentUser();
  if (user) redirect(ROLE_HOME[user.role]);
  const demo = await demoPeople();
  return <SignInScreen demo={demo} build={demo ? (process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local") : undefined} />;
}
