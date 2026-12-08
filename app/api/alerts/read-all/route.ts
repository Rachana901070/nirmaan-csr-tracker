// POST /api/alerts/read-all: mark all of your alerts read (form post from the alerts page).
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiError, requireUser } from "@/lib/access";

export async function POST(request: Request) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER", "PARTNERSHIPS");
    await db.alert.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return NextResponse.redirect(new URL("/alerts", request.url), 303);
  } catch (error) {
    return apiError(error);
  }
}
