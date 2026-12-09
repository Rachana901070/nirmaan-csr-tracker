// Quick voice update (E3): find the project and milestone a note is about, without an LLM (V7).
// Deterministic: normalised tokens, IDF weights, conservative fuzzy matching, and a clear margin over the runner-up.
// Never guesses: anything unclear goes back to the person. Candidates are loaded for the signed-in user only
// (lib/voice/candidates.ts), so a project outside their assignment can never be returned.
import { checkNote, hasProgressSignal, GATE_MESSAGES, type GateReason, type Segment } from "./gate";
import { fuzzyEqual, tokens } from "./normalise";

export type MilestoneCandidate = { id: string; title: string; activities: string[]; completed: boolean; lastStatus: string | null };
export type ProjectCandidate = {
  id: string;
  name: string;
  location: string;
  programName: string | null;
  /** ACTIVE projects can be updated. Others are loaded only to explain why they can't ("on hold", "archived"). */
  state: "ACTIVE" | "ON_HOLD" | "COMPLETED" | "ARCHIVED";
  milestones: MilestoneCandidate[];
};

export type ProjectRef = { id: string; name: string; location: string };
export type MilestoneRef = { id: string; title: string; completed: boolean; lastStatus: string | null };

export type MatchOutcome =
  | { kind: "matched"; project: ProjectRef; milestone: MilestoneRef; onlyProject: boolean }
  | { kind: "ambiguous_project"; projects: ProjectRef[] }
  | { kind: "ambiguous_milestone"; project: ProjectRef; milestones: MilestoneRef[]; onlyProject: boolean }
  | { kind: "no_project" }
  | { kind: "no_milestone"; project: ProjectRef; onlyProject: boolean }
  | { kind: "ineligible_project"; project: ProjectRef; state: ProjectCandidate["state"] }
  | { kind: GateReason };

export const MATCH = {
  fuzzyWeight: 0.7,
  project: { min: 1.5, margin: 1.0, ratio: 1.5 },
  milestone: { min: 1.0, margin: 0.75, activityWeight: 0.5, numberWeight: 0.5, completedFactor: 0.8 },
};

const STATE_WORDS: Record<ProjectCandidate["state"], string> = { ACTIVE: "active", ON_HOLD: "on hold", COMPLETED: "completed", ARCHIVED: "archived" };

export function outcomeMessage(o: MatchOutcome): string {
  switch (o.kind) {
    case "matched":
      return "Check the project and milestone, then continue.";
    case "ambiguous_project":
      return "Which project did you mean?";
    case "ambiguous_milestone":
      return "Which milestone did you mean?";
    case "no_project":
      return "We couldn't tell which of your projects this is. Say the project name or place, or choose by hand.";
    case "no_milestone":
      return "We couldn't tell which milestone this is. Say the milestone, or choose by hand.";
    case "ineligible_project":
      return `${o.project.name} is ${STATE_WORDS[o.state]}, so progress can't be recorded on it here.`;
    default:
      return GATE_MESSAGES[o.kind];
  }
}

const ref = (p: ProjectCandidate): ProjectRef => ({ id: p.id, name: p.name, location: p.location });
const mref = (m: MilestoneCandidate): MilestoneRef => ({ id: m.id, title: m.title, completed: m.completed, lastStatus: m.lastStatus });

/** Weight of each token: 1 + ln(N / documents containing it). Rare tokens (a place name) count more than shared ones. */
function idf(docs: Set<string>[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const d of docs) for (const t of d) df.set(t, (df.get(t) ?? 0) + 1);
  const w = new Map<string, number>();
  for (const [t, n] of df) w.set(t, 1 + Math.log(docs.length / n));
  return w;
}

/** Sum of weights of the document's tokens found in the note: exact counts fully, a near-spelling 0.7. */
function score(note: string[], doc: Set<string>, weights: Map<string, number>, factor: (t: string) => number = () => 1): number {
  let s = 0;
  for (const t of doc) {
    const w = (weights.get(t) ?? 1) * factor(t);
    if (note.includes(t)) s += w;
    else if (note.some((n) => fuzzyEqual(n, t))) s += w * MATCH.fuzzyWeight;
  }
  return s;
}

/** Clear winner: above the minimum, and ahead of the runner-up by the margin and the ratio. */
function clearWinner(scores: number[], rule: { min: number; margin: number; ratio?: number }): number {
  const order = scores.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]);
  const [top, second] = [order[0]?.[0] ?? 0, order[1]?.[0] ?? 0];
  if (top < rule.min) return -1;
  if (top - second < rule.margin) return -1;
  if (rule.ratio && second > 0 && top / second < rule.ratio) return -1;
  return order[0][1];
}

const projectDoc = (p: ProjectCandidate) => new Set(tokens(`${p.name} ${p.location} ${p.programName ?? ""}`));

/**
 * Match a note to one of the user's projects and milestones. `segments` are Whisper's, for the gate;
 * leave empty for text the person edited.
 */
export function matchNote(text: string, candidates: ProjectCandidate[], segments: Segment[] = []): MatchOutcome {
  const gate = checkNote(text, segments);
  if (!gate.ok) return { kind: gate.reason };
  const note = tokens(gate.text);

  const active = candidates.filter((p) => p.state === "ACTIVE");
  if (candidates.length === 0 || active.length === 0) return { kind: "no_project" };

  // 1. Project.
  const docs = candidates.map(projectDoc);
  const weights = idf(docs);
  const scores = docs.map((d) => score(note, d, weights));
  const winner = clearWinner(scores, MATCH.project);
  let project: ProjectCandidate;
  let onlyProject = false;
  if (winner >= 0) {
    project = candidates[winner];
    if (project.state !== "ACTIVE") return { kind: "ineligible_project", project: ref(project), state: project.state };
    onlyProject = active.length === 1;
  } else if (active.length === 1) {
    // V8: one active project. Shown as "your only project" and still confirmed, unless the note clearly names another one.
    const named = candidates.findIndex((p, i) => p.state !== "ACTIVE" && scores[i] >= MATCH.project.min && scores[i] > scores[candidates.indexOf(active[0])]);
    if (named >= 0) return { kind: "ineligible_project", project: ref(candidates[named]), state: candidates[named].state };
    project = active[0];
    onlyProject = true;
  } else {
    const top = Math.max(...scores);
    if (top < MATCH.project.min) return { kind: "no_project" };
    const close = candidates
      .map((p, i) => ({ p, s: scores[i] }))
      .filter((x) => x.p.state === "ACTIVE" && x.s >= MATCH.project.min && top - x.s < MATCH.project.margin)
      .sort((a, b) => b.s - a.s)
      .slice(0, 3);
    if (close.length === 0) return { kind: "no_project" };
    // One choice left means an active project was close to one that can't be updated: still ask, never assume.
    return { kind: "ambiguous_project", projects: close.map((x) => ref(x.p)) };
  }

  // 2. Milestone, inside that project. Project words don't count ("Nashik" says nothing about which milestone).
  const pTokens = projectDoc(project);
  const ms = project.milestones;
  if (ms.length === 0) return { kind: "no_milestone", project: ref(project), onlyProject };
  const titleDocs = ms.map((m) => new Set(tokens(m.title).filter((t) => !pTokens.has(t))));
  const actDocs = ms.map((m, i) => new Set(tokens(m.activities.join(" ")).filter((t) => !pTokens.has(t) && !titleDocs[i].has(t))));
  const tw = idf(titleDocs.map((d, i) => new Set([...d, ...actDocs[i]])));
  const num = (t: string) => (/^\d+$/.test(t) ? MATCH.milestone.numberWeight : 1);
  const mScores = ms.map((m, i) => {
    const s = score(note, titleDocs[i], tw, num) + MATCH.milestone.activityWeight * score(note, actDocs[i], tw, num);
    return m.completed ? s * MATCH.milestone.completedFactor : s;
  });
  const mw = clearWinner(mScores, MATCH.milestone);
  if (mw < 0) {
    const top = Math.max(...mScores);
    if (top < MATCH.milestone.min) return { kind: "no_milestone", project: ref(project), onlyProject };
    const close = ms
      .map((m, i) => ({ m, s: mScores[i] }))
      .filter((x) => x.s >= MATCH.milestone.min && top - x.s < MATCH.milestone.margin)
      .sort((a, b) => b.s - a.s)
      .slice(0, 3);
    return { kind: "ambiguous_milestone", project: ref(project), milestones: close.map((x) => mref(x.m)), onlyProject };
  }
  const milestone = ms[mw];

  // 3. Progress must be said beyond naming the project and milestone: "Nashik toilet blocks in 5 schools" is not an
  // update (the 5 is the title's), but "the bulk order is delivered" is, so a title's progress words still count.
  const exclude = new Set([...pTokens, ...tokens(milestone.title).filter((t) => !hasProgressSignal(t) || /^\d+$/.test(t))]);
  if (!hasProgressSignal(gate.text, exclude)) return { kind: "no_progress" };

  return { kind: "matched", project: ref(project), milestone: mref(milestone), onlyProject };
}
