// Builds a real .docx (opens in Word, Google Docs, LibreOffice) laid out like the clinic's medical certificate.
// Runs in the browser; nothing is uploaded. The library is loaded only when the doctor presses Download.
import { certificateText, clinicContact, ddmmyyyy, dose, letterheadLines, segments } from './certificate.js';

export async function downloadCertificateDocx({ clinic, patient, visit }) {
  const D = await import('docx');
  const { AlignmentType, BorderStyle, Document, Footer, Packer, PageBorderDisplay, PageBorderOffsetFrom, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, UnderlineType, VerticalAlign, WidthType } = D;

  const FONT = 'Arial', TEAL = '1F4E5F', RED = 'B01212';
  const run = (t, o = {}) => new TextRun({ text: String(t ?? ''), font: FONT, size: 24, ...o });
  const para = (children, o = {}) => new Paragraph({ children: [].concat(children), spacing: { after: 60 }, ...o });
  const line = { style: BorderStyle.SINGLE, size: 6, color: TEAL };
  const borders = { top: line, bottom: line, left: line, right: line };
  const cell = (t, o = {}) => new TableCell({
    borders, verticalAlign: VerticalAlign.CENTER, margins: { top: 70, bottom: 70, left: 100, right: 100 },
    width: { size: o.w, type: WidthType.PERCENTAGE },
    shading: o.head ? { type: ShadingType.CLEAR, fill: TEAL, color: 'auto' } : o.alt ? { type: ShadingType.CLEAR, fill: 'EEF3F6', color: 'auto' } : undefined,
    children: [para(run(t, { bold: !!o.head, color: o.head ? 'FFFFFF' : undefined, size: 24 }), { alignment: o.left ? AlignmentType.LEFT : AlignmentType.CENTER, spacing: { after: 0 } })],
  });

  const { sal, name, details, condition } = certificateText(patient, visit);
  const contact = clinicContact(clinic);
  const body = [
    para(run(clinic.name.toUpperCase(), { bold: true, size: 44, color: RED }), { alignment: AlignmentType.CENTER, spacing: { after: 40 } }),
    ...letterheadLines(clinic.letterhead).map((l) => para(segments(l).map((s) => run(s.text, { bold: s.bold, size: 24 })), { alignment: AlignmentType.CENTER, spacing: { after: 20 } })),
    ...(clinic.address ? [para(run(clinic.address, { color: RED, size: 24 }), { alignment: AlignmentType.CENTER, spacing: { before: 60, after: 20 } })] : []),
    ...(contact ? [para(run(contact, { size: 20, color: '555555' }), { alignment: AlignmentType.CENTER })] : []),
    para([], { border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: TEAL, space: 1 } }, spacing: { after: 80 } }),
    para(run(`Date: ${ddmmyyyy(visit.visitDate)}`, { bold: true }), { alignment: AlignmentType.RIGHT, spacing: { after: 480 } }),
    para(new TextRun({ text: 'TO WHOM IT MAY CONCERN', font: 'Times New Roman', bold: true, size: 28, color: TEAL, underline: { type: UnderlineType.SINGLE } }), { alignment: AlignmentType.CENTER, spacing: { after: 360 } }),
    para([
      run(`This is to certify that ${sal ? `${sal} ` : ''}`, { size: 26 }), run(name, { bold: true, size: 26 }),
      run(`${details ? ` ${details}` : ''}, is under my treatment${condition ? ` for ${condition}` : ''}. The following medicines have been advised:`, { size: 26 }),
    ], { indent: { firstLine: 560 }, spacing: { after: 300, line: 340 } }),
  ];

  if (visit.medicines.length) {
    body.push(new Table({
      width: { size: 94, type: WidthType.PERCENTAGE }, alignment: AlignmentType.CENTER,
      rows: [
        new TableRow({ tableHeader: true, children: [['No.', 8], ['Particulars', 32], ['Quantity', 15], ['Morning', 15], ['Noon', 15], ['Night', 15]].map(([h, w]) => cell(h, { head: true, w })) }),
        ...visit.medicines.map((m, i) => new TableRow({ children: [
          cell(String(i + 1), { w: 8, alt: i % 2 }), cell(m.name, { w: 32, left: true, alt: i % 2 }), cell(m.quantity || '–', { w: 15, alt: i % 2 }),
          cell(dose(m, 'morning'), { w: 15, alt: i % 2 }), cell(dose(m, 'noon'), { w: 15, alt: i % 2 }), cell(dose(m, 'night'), { w: 15, alt: i % 2 }),
        ] })),
      ],
    }));
  }

  const pageBorder = { style: BorderStyle.SINGLE, size: 6, color: TEAL, space: 18 };
  const doc = new Document({
    creator: clinic.name, title: `${patient.fullName} - ${patient.patientCode}`,
    sections: [{
      properties: {
        page: {
          margin: { top: 1100, bottom: 1100, left: 1200, right: 1200 },
          borders: { pageBorders: { display: PageBorderDisplay.ALL_PAGES, offsetFrom: PageBorderOffsetFrom.PAGE }, pageBorderTop: pageBorder, pageBorderBottom: pageBorder, pageBorderLeft: pageBorder, pageBorderRight: pageBorder },
        },
      },
      footers: { default: new Footer({ children: [para(new TextRun({ text: clinic.name.toUpperCase(), font: 'Times New Roman', size: 16, color: '777777' }), { alignment: AlignmentType.CENTER })] }) },
      children: body,
    }],
  });

  const blob = await Packer.toBlob(doc);
  const file = `${patient.patientCode}-${patient.fullName}-${visit.visitDate}`.replace(/[^A-Za-z0-9._-]+/g, '_');
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: `${file}.docx` });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
