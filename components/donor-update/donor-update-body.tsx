// Renders donor-update text: "## " section, "### " project, "- " bullet, other lines as paragraphs.
// Used by the draft/review screen now and the print/export page in Task 11.
export function DonorUpdateBody({ body }: { body: string }) {
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = (key: string) => {
    if (bullets.length) {
      blocks.push(
        <ul key={key} className="ml-5 list-disc space-y-1">
          {bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };

  body.split("\n").forEach((raw, i) => {
    const line = raw.trimEnd();
    if (line.startsWith("- ")) return void bullets.push(line.slice(2));
    flush(`ul-${i}`);
    if (line.startsWith("### ")) blocks.push(<h3 key={i} className="pt-2 font-semibold">{line.slice(4)}</h3>);
    else if (line.startsWith("## ")) blocks.push(<h2 key={i} className="pt-4 text-lg font-semibold first:pt-0">{line.slice(3)}</h2>);
    else if (line.trim()) blocks.push(<p key={i}>{line}</p>);
  });
  flush("ul-end");

  return <div className="space-y-2 text-sm leading-relaxed break-words">{blocks}</div>;
}