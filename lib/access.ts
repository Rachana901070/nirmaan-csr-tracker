// THE one place for "who is this and what may they do" (A10).
// Task 19b: the user comes from a real Better Auth session (signed, httpOnly cookie checked against the
// database on every request). Demo logins create the same kind of session, so there is one path for both.
// Only getCurrentUser() changed; every role and project check below is as before.
import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import type { Role, User } from "@/generated/prisma/client";
import { ROLE_HOME } from "@/lib/roles";
import { ValidationError } from "@/lib/validation";
import { AccessError, ConflictError } from "@/lib/errors";

export { AccessError, ConflictError };

export type CurrentUser = Pick<User, "id" | "name" | "role">;

/** The signed-in person, or null. Role and name are read fresh from our User table, never from the cookie. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  return db.user.findUnique({ where: { id: session.user.id }, select: { id: true, name: true, role: true } });
});

/** For API routes: the current user, who must have one of the given roles (any role if none given). */
export async function requireUser(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AccessError(401, "Please sign in.");
  if (roles.length > 0 && !roles.includes(user.role)) {
    throw new AccessError(403, "Your role can't do this.");
  }
  return user;
}

/**
 * Recording progress (Step 4): only the project's assigned Operations Manager may save progress updates, use the
 * update assistant or add photos. Milestone management is a separate check (requireMilestoneManager, decision A14 change).
 */
export async function requireProgressRecorder(user: CurrentUser, projectId: string, opts: { allowArchived?: boolean } = {}): Promise<void> {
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
export async function requireMilestoneRecorder(user: CurrentUser, milestoneId: string): Promise<{ projectId: string }> {
  const milestone = await db.milestone.findUnique({ where: { id: milestoneId }, select: { projectId: true } });
  if (!milestone) throw new AccessError(404, "Milestone not found.");
  await requireProgressRecorder(user, milestone.projectId);
  return milestone;
}

/**
 * Managing milestones (decisions A14 change, ms-1, ms-2): Partnerships create, edit and delete milestones and their
 * planned activities, and import milestones. Operations Managers only record progress against them.
 */
export async function requireMilestoneManager(user: CurrentUser, projectId: string, opts: { allowArchived?: boolean } = {}): Promise<void> {
  if (user.role !== "PARTNERSHIPS") throw new AccessError(403, "Only Partnerships can add or change milestones.");
  const project = await db.project.findUnique({ where: { id: projectId }, select: { state: true } });
  if (!project) throw new AccessError(404, "Project not found.");
  if (project.state === "ARCHIVED" && !opts.allowArchived) throw new ConflictError("This project is archived. Restore it before changing its milestones.");
}

/** Same check, starting from a milestone. */
export async function requireMilestoneManagerFor(user: CurrentUser, milestoneId: string): Promise<{ projectId: string }> {
  if (user.role !== "PARTNERSHIPS") throw new AccessError(403, "Only Partnerships can add or change milestones.");
  const milestone = await db.milestone.findUnique({ where: { id: milestoneId }, select: { projectId: true } });
  if (!milestone) throw new AccessError(404, "Milestone not found.");
  await requireMilestoneManager(user, milestone.projectId);
  return milestone;
}

/** Donor contact emails are for Partnerships only (Step 9 safeguard). */
export function canSeeDonorContact(user: CurrentUser): boolean {
  return user.role === "PARTNERSHIPS";
}

/** For pages: send signed-out people to the start page (sign-in, or the demo picker) and others to their own home. */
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
