// Milestone progress (Task 19a.2): a calculated figure, never typed in by anyone.
// A milestone counts as completed when its newest progress update says Completed (the same rule as the
// status view). Progress = completed milestones ÷ all milestones of the project, rounded to a whole number.
// No milestones means no percentage at all, so nothing is implied that wasn't recorded.
export function progressPercent(completed: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((Math.min(Math.max(completed, 0), total) / total) * 100);
}

export const PROGRESS_FORMULA = "Progress = milestones whose latest update is Completed ÷ all milestones of the project.";
