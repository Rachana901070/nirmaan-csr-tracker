// Success message after a removal, shown on the page the user lands on (?done=<key>).
// Fixed messages only, so a link can't make the app display arbitrary text.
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
  return (
    <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
      {MESSAGES[key]}
    </p>
  );
}
