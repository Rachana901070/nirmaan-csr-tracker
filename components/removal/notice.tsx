// Success message after a removal, shown on the page the user lands on (?done=<key>).
// Fixed messages only, so a link can't make the app display arbitrary text.
import { Notice } from "@/components/ui/notice";

const MESSAGES = {
  "project-deleted": "Project deleted. A copy of its details is kept in the audit log.",
  "project-archived": "Project archived. Find it under Status: Archived, where you can restore it.",
  "project-restored": "Project restored. It is Active again.",
  "draft-discarded": "Donor update discarded. A copy is kept in the audit log.",
} as const;

export type NoticeKey = keyof typeof MESSAGES;

export function DoneNotice({ done }: { done?: string | string[] }) {
  const key = typeof done === "string" && done in MESSAGES ? (done as NoticeKey) : null;
  if (!key) return null;
  return <Notice tone="success">{MESSAGES[key]}</Notice>;
}
