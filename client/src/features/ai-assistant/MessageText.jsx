// Minimal, safe formatting for answers: **bold**, bullet lists and [p. 40] page badges. No raw HTML.
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*|\[pp?\.\s*[\d,\s\-–]+\])/gi).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (/^\[pp?\./i.test(part)) return <span key={i} className="mx-0.5 rounded bg-lavender-2 px-1 py-px text-[11px] font-semibold text-primary">{part.slice(1, -1)}</span>;
    return part;
  });
}

export default function MessageText({ text }) {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, bi) => {
    const lines = block.split('\n');
    if (lines.every((l) => /^\s*([-•*]|\d+[.)])\s+/.test(l))) {
      return <ul key={bi} className="my-1 list-disc space-y-1 pl-4">{lines.map((l, i) => <li key={i}>{inline(l.replace(/^\s*([-•*]|\d+[.)])\s+/, ''))}</li>)}</ul>;
    }
    return <p key={bi} className="my-1 whitespace-pre-wrap first:mt-0 last:mb-0">{inline(block)}</p>;
  });
}
