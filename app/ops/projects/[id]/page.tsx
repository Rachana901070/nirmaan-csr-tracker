// Operations Managers no longer add or edit milestones (decision A14 change, ms-1): Partnerships manage them on
// /partnerships/projects/[id]. Old links and bookmarks to this page go back to My milestones.
import { redirect } from "next/navigation";

export default function OpsProjectMilestones() {
  redirect("/ops");
}
