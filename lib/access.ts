// THE one place for "who is this and what may they do" (A10).
// Demo only (D5): the user is picked on the role picker and kept in a cookie.
// Real sign-in later replaces getCurrentUser() and nothing else.
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { Role, User } from "@/generated/prisma/client";
import { ROLE_HOME } from "@/lib/roles";
import { ValidationError } from "@/lib/validation";
import { AccessError, ConflictError } from "@/lib/errors";

export { AccessError, ConflictError };

export const DEMO_USER_COOKIE = "nirmaan_demo_user";

export type CurrentUser = Pick<User, "id" | "name" | "role">;

/** The demo user from the cookie, or null if none is picked (or the seed was reset). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const id = (await cookies()).get(DEMO_USER_COOKIE)?.value;
  if (!id) return null;
  return db.user.findUnique({ where: { id }, select: { id: true, name: true, role: true } });
}

/** For API routes: the current user, who must have one of the given roles (any role if none given). */
export async function requireUser(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AccessError(401, "Pick a role first.");
  if (roles.length > 0 && !roles.includes(user.role)) {
    throw new AccessError(403, "Your role can't do this.");
  }
  return user;
}

/** Only the project's assigned Operations Manager may write its milestones and progress (Step 4). */
export async function requireProjectWriter(user: CurrentUser, projectId: string, opts: { allowArchived?: boolean } = {}): Promise<void> {
  if (user.role !== "OPERATIONS_MANAGER") throw new AccessError(403, "Only Operations Managers can do this.");
  const project = await db.project.findUnique({ where: { id: projectId }, select: { operationsManagerId: true, state: true } });
  if (!project) throw new AccessError(404, "Project not found.");
  if (project.operationsManagerId !== user.id) {
    throw new AccessError(403, "You are not the Operations Manager assigned to this project.");
  }
  // R1: an archived project is read-only until Partnerships restores it.
  if (project.state === "ARCHIVED" && !opts.allowArchived) throw new ConflictError("This project is archived. Ask Partnerships to restore it before making changes.");
}

/** Same check, starting from a milestone (used by the save-update API in Task 8). */
export async function requireMilestoneWriter(user: CurrentUser, milestoneId: string): Promise<{ projectId: string }> {
  const milestone = await db.milestone.findUnique({ where: { id: milestoneId }, select: { projectId: true } });
  if (!milestone) throw new AccessError(404, "Milestone not found.");
  await requireProjectWriter(user, milestone.projectId);
  return milestone;
}

/** Donor contact emails are for Partnerships only (Step 9 safeguard). */
export function canSeeDonorContact(user: CurrentUser): boolean {
  return user.role === "PARTNERSHIPS";
}

/** For pages: send people without the right role back to the role picker (or their own home). */
export async function requirePageUser(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  if (roles.length > 0 && !roles.includes(user.role)) redirect(ROLE_HOME[user.role]);
  return user;
}

/** For API routes: turn a ValidationError (400), ConflictError (409) or AccessError into JSON; anything else is a 500. */
export function apiError(error: unknown): Response {
  if (error instanceof ValidationError) {
    return Response.json(
      { ok: false, error: error.message, fieldErrors: error.fieldErrors, formErrors: error.formErrors },
      { status: 400 },
    );
  }
  if (error instanceof ConflictError) {
    return Response.json({ ok: false, error: error.message, conflict: true }, { status: 409 });
  }
  if (error instanceof AccessError) {
    return Response.json({ ok: false, error: error.message }, { status: error.status });
  }
  console.error(error);
  return Response.json({ ok: false, error: "Something went wrong. Please try again." }, { status: 500 });
}
