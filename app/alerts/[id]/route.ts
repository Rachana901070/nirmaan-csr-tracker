// GET /alerts/:id: mark one of your own alerts read, then go to what it is about.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiError, requireUser } from "@/lib/access";

export async function GET(request: Request, ctx: RouteContext<"/alerts/[id]">) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER", "PARTNERSHIPS");
    const { id } = await ctx.params;
    const alert = await db.alert.findFirst({ where: { id, userId: user.id } }); // someone else's alert -> not found
    if (!alert) return NextResponse.redirect(new URL("/alerts", request.url));
    if (!alert.readAt) await db.alert.update({ where: { id }, data: { readAt: new Date() } });
    return NextResponse.redirect(new URL(alert.href ?? "/alerts", request.url));
  } catch (error) {
    return apiError(error);
  }
}
