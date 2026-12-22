// The reference book prints the medicine name as a running header on every page ("DROSERA. 21", "AMBRA GRISEA. 61").
// Passages are labelled with the medicine whose headers are nearest to the passage's page.
const HEADER = /\b([A-Z][A-Z-]{3,}(?: [A-Z][A-Z-]{3,})?)\. ?\d{1,3}\b/g;
const NOT_A_MEDICINE = new Set(['PREFACE', 'PREAMBLE', 'MEDICAL', 'GRAND', 'CONTENTS', 'INTRODUCTION', 'DOCTRINE', 'NOTE', 'NOTES', 'INDEX',
  'APPENDIX', 'TABLE', 'VOLUME', 'PURE', 'MATERIA', 'CHAPTER', 'FRAGMENTA', 'EXAMPLES', 'EXAMPLE', 'TRANSLATOR', 'AUTHOR', 'EDITION', 'STREET', 'COMP']);
const WINDOW = 6;

const titleCase = (n) => n.toLowerCase().replace(/(^|[ -])([a-z])/g, (_, a, b) => a + b.toUpperCase());

/** rows: [{ page_start, content }] near the page. Returns e.g. "Drosera", or null if no medicine header is found. */
export function extractRemedy(rows, page) {
  const votes = new Map();   // first word -> { score, variants: Map(fullName -> score) }
  for (const r of rows) {
    const dist = Math.abs(r.page_start - page);
    if (dist > WINDOW) continue;
    const weight = (WINDOW + 1 - dist) * (r.page_start <= page ? 1.5 : 1);   // headers at/before the page count a little more
    for (const m of r.content.matchAll(HEADER)) {
      const name = m[1];
      const key = name.split(' ')[0];
      if (NOT_A_MEDICINE.has(key)) continue;
      const v = votes.get(key) ?? { score: 0, variants: new Map() };
      v.score += weight; v.variants.set(name, (v.variants.get(name) ?? 0) + weight);
      votes.set(key, v);
    }
  }
  const best = [...votes.entries()].sort((a, b) => b[1].score - a[1].score)[0];
  if (!best) return null;
  const [, v] = best;
  // Prefer the full name when it was seen at least once with a second word that is not OCR noise (e.g. "Ambra Grisea").
  const variant = [...v.variants.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return titleCase(variant);
}

export async function remedyName(db, clinicId, documentId, page) {
  const { rows } = await db.query(
    `SELECT page_start, content FROM document_chunks
      WHERE clinic_id=$1 AND document_id=$2 AND page_start BETWEEN $3 AND $4
        AND content ~ '[A-Z][A-Z-]{3,}( [A-Z][A-Z-]{3,})?\\. ?[0-9]{1,3}'`,
    [clinicId, documentId, page - WINDOW, page + WINDOW]);
  return extractRemedy(rows, page);
}
