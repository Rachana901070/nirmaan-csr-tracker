// Start page (portal refinements, section 1). The organisation's sign-in comes first: logo, portal name, welcome and the
// email form. In demo mode (DEMO_MODE=true) the demo people sit below in a folded "Explore demo workspace" section.
// Production (any other value): no demo section, and /api/demo-login answers 404, so demo sign-in can't be called directly.
// Already signed in? Straight to your home.
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/access";
import { ROLE_HOME } from "@/lib/roles";
import { SignInScreen } from "@/components/auth/sign-in-screen";
import { demoPeople } from "@/lib/demo-people";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect(ROLE_HOME[user.role]);
  const demo = await demoPeople();
  return <SignInScreen demo={demo} build={demo ? (process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local") : undefined} />;
}
