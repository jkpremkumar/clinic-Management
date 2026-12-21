import { readFile } from 'node:fs/promises';
import crypto from 'node:crypto';

export async function readPdf(file) {
  const buf = await readFile(file);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await getDocument({ data: new Uint8Array(buf), useSystemFonts: true, verbosity: 0 }).promise;
  const pages = [];
  const needsOcr = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    const text = content.items.map((x) => x.str).join(' ');
    if (text.replace(/\s/g, '').length < 30) needsOcr.push(i);
    pages.push({ page: i, text });
  }
  return { sha256, pageCount: pdf.numPages, pages, needsOcr };
}
