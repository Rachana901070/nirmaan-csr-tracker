// Turns donor-update text into clean plain text for pasting into an email (A2): headings become
// plain lines, bullets become "• ". The donor never sees the "## " markers.
export function toPlainText(title: string, body: string): string {
  const lines = body.split("\n").map((l) => {
    if (l.startsWith("### ")) return l.slice(4);
    if (l.startsWith("## ")) return l.slice(3).toUpperCase();
    if (l.startsWith("- ")) return `• ${l.slice(2)}`;
    return l;
  });
  return `${title}\n\n${lines.join("\n")}`.replace(/\n{3,}/g, "\n\n").trim();
}
