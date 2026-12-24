// A minimal text PDF for tests (the reader rebuilds the cross-reference table itself).
export function makePdf(pageTexts) {
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  const pagesId = objs.length + 1 + pageTexts.length * 2;
  for (const t of pageTexts) {
    const stream = `BT /F1 12 Tf 40 700 Td (${t.replace(/[()\\]/g, '')}) Tj ET`;
    const c = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Contents ${c} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`));
  }
  const pages = add(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`);
  const cat = add(`<< /Type /Catalog /Pages ${pages} 0 R >>`);
  let out = '%PDF-1.4\n';
  objs.forEach((o, i) => { out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  return Buffer.from(`${out}trailer\n<< /Root ${cat} 0 R /Size ${objs.length + 1} >>\n%%EOF`, 'latin1');
}
