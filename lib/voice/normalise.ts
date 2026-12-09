// Voice notes (E3): text normalisation shared by the quality gate and the matcher. Pure functions, no I/O,
// so the check scripts can test them without a database or network.

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** Common spelling variants of Indian place names that Whisper (or people) write differently. Left side is folded to the right. */
export const PLACE_FOLDS: Record<string, string> = {
  nasik: "nashik", hubli: "hubballi", dharwar: "dharwad", bombay: "mumbai", bangalore: "bengaluru", bengalooru: "bengaluru",
  madras: "chennai", calcutta: "kolkata", poona: "pune", mysore: "mysuru", belgaum: "belagavi", gulbarga: "kalaburagi",
  shimoga: "shivamogga", tumkur: "tumakuru", mangalore: "mangaluru", trivandrum: "thiruvananthapuram", baroda: "vadodara",
  vizag: "visakhapatnam", vishakapatnam: "visakhapatnam", vishakhapatnam: "visakhapatnam", gurgaon: "gurugram",
  ahmednagar: "ahilyanagar", aurangabad: "chhatrapati sambhajinagar", osmanabad: "dharashiv", sholapur: "solapur",
  kolhapure: "kolhapur", warangal: "warangal", secunderabad: "secunderabad", trichy: "tiruchirappalli", tuticorin: "thoothukudi",
};

/** Words that carry no meaning for matching. Kept short on purpose: a word removed here can never help a match. */
export const STOPWORDS = new Set([
  "a", "an", "the", "of", "in", "at", "on", "for", "and", "or", "to", "is", "are", "was", "were", "be", "been", "being",
  "has", "have", "had", "it", "its", "this", "that", "these", "those", "with", "by", "from", "as", "so", "um", "uh",
  "we", "i", "our", "my", "me", "us", "you", "your", "they", "their", "there", "here", "also", "just", "very", "about",
  "project", "projects", "milestone", "milestones", "update", "regarding", "sir", "madam", "ji", "ok", "okay", "hello", "hi",
]);

/** Lowercase, "&" to "and", punctuation out (digits and % kept), number words to digits, place spellings folded. */
export function normalise(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/(\d),(\d)/g, "$1$2")
    .replace(/[^\p{L}\p{N}%\s-]/gu, " ")
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w in TENS) {
      const next = words[i + 1];
      if (next && next in UNITS && UNITS[next] > 0 && UNITS[next] < 10) {
        out.push(String(TENS[w] + UNITS[next]));
        i++;
      } else out.push(String(TENS[w]));
    } else if (w in UNITS) out.push(String(UNITS[w]));
    else if (w === "hundred" && /^\d+$/.test(out[out.length - 1] ?? "")) out.push(String(Number(out.pop()) * 100));
    else if (w === "percent" || w === "per" && words[i + 1] === "cent") {
      if (w === "per") i++;
      out.push("%");
    } else out.push(PLACE_FOLDS[w] ?? w);
  }
  return out.join(" ");
}

/** Plural folding so "blocks" meets "block" and "activities" meets "activity". Applied to both sides alike. */
export function stem(word: string): string {
  if (/^\d/.test(word) || word.length <= 3) return word;
  if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
  if (word.endsWith("ss") || word.endsWith("us") || word.endsWith("is")) return word;
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

/** Meaningful tokens: normalised, stopwords out, plurals folded. */
export function tokens(text: string): string[] {
  return normalise(text)
    .split(" ")
    .filter((w) => w && !STOPWORDS.has(w))
    .map(stem);
}

/** Optimal string alignment distance (Damerau-Levenshtein with adjacent swaps), stopping early past `max`. */
export function osaDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/**
 * Conservative fuzzy equality: never for words under 4 letters or numbers; the first letter must match;
 * at most 1 edit for 4 to 7 letters and 2 for 8 or more.
 */
export function fuzzyEqual(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4 || /\d/.test(a) || /\d/.test(b) || a[0] !== b[0]) return false;
  const allowed = Math.min(a.length, b.length) >= 8 ? 2 : 1;
  return osaDistance(a, b, allowed) <= allowed;
}
