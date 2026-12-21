// Splits page text into overlapping chunks of ~600 tokens (about 2,400 characters),
// remembering which PDF pages each chunk spans so answers can cite them.
const TARGET_CHARS = 2400;
const OVERLAP_CHARS = 350;

export const normalize = (s) => s.replace(/\s+/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim();

const sentences = (text) => text.match(/[^.!?]+(?:[.!?]+["')\]]*|$)\s*/g) ?? [text];

export function chunkPages(pages) {
  // pages: [{ page, text }]
  const units = [];
  for (const { page, text } of pages) {
    const clean = normalize(text);
    if (clean.length < 30) continue;
    for (let s of sentences(clean)) {
      while (s.length > TARGET_CHARS) { units.push({ page, text: s.slice(0, TARGET_CHARS) }); s = s.slice(TARGET_CHARS); }
      if (s.trim()) units.push({ page, text: s.trim() });
    }
  }
  const chunks = [];
  let cur = [];
  let len = 0;
  const flush = () => {
    if (!cur.length) return;
    chunks.push({
      chunkIndex: chunks.length,
      // overlap carried over from the previous chunk must not decide which page we cite
      pageStart: (cur.find((u) => !u.carried) ?? cur[0]).page,
      pageEnd: cur[cur.length - 1].page,
      content: cur.map((u) => u.text).join(' '),
    });
  };
  for (const u of units) {
    if (len + u.text.length > TARGET_CHARS && cur.length) {
      flush();
      // carry the tail of the previous chunk forward as overlap
      const tail = [];
      let t = 0;
      for (let i = cur.length - 1; i >= 0 && t < OVERLAP_CHARS; i--) { tail.unshift({ ...cur[i], carried: true }); t += cur[i].text.length; }
      cur = tail; len = t;
    }
    cur.push(u); len += u.text.length + 1;
  }
  flush();
  return chunks;
}
