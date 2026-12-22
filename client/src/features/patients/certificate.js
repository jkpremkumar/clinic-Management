// Shared helpers for the printed / downloaded patient certificate (print view and Word file use the same wording).

export const ddmmyyyy = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');

// "**Dr. A. Kumar**, B.H.M.S." -> [{ text: 'Dr. A. Kumar', bold: true }, { text: ', B.H.M.S.', bold: false }]
export function segments(line) {
  return String(line).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) => (
    /^\*\*[^*]+\*\*$/.test(part) ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false }));
}
export const letterheadLines = (letterhead) => String(letterhead ?? '').split('\n').map((l) => l.trim()).filter(Boolean);

export const salutation = (gender) => (gender === 'Male' ? 'Mr.' : gender === 'Female' ? 'Ms.' : '');

// Cell text for Morning / Noon / Night. Records saved before these fields existed only had a "Morning & Night" note.
export function dose(m, slot) {
  if (m[slot]) return m[slot];
  if (slot !== 'noon' && new RegExp(slot, 'i').test(m.dosage ?? '')) return '✓';
  return '–';
}

export function certificateText(patient, visit) {
  const details = [patient.age != null ? `${patient.age} years` : '', patient.gender].filter(Boolean).join(', ');
  const condition = (visit.symptoms ?? '').trim();
  return { sal: salutation(patient.gender), name: patient.fullName, details, condition };
}

export const clinicContact = (clinic) => [clinic.phone && `Phone: ${clinic.phone}`, clinic.email && `Email: ${clinic.email}`].filter(Boolean).join('  |  ');
