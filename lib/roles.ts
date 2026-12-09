// Role names and where each role lands. No database code here, so client components can import it.
import type { Role } from "@/generated/prisma/enums";

export const ROLE_LABELS: Record<Role, string> = {
  OPERATIONS_MANAGER: "Operations Manager",
  PARTNERSHIPS: "Partnerships",
  VIEWER: "Leadership (view only)",
};

export const ROLE_HOME: Record<Role, string> = {
  OPERATIONS_MANAGER: "/ops",
  PARTNERSHIPS: "/status", // W4: Partnerships starts on the status view
  VIEWER: "/dashboard", // 19d: Leadership lands on the dashboard (P2: read-only audience)
};

export const ROLE_ORDER: Role[] = ["OPERATIONS_MANAGER", "PARTNERSHIPS", "VIEWER"];
