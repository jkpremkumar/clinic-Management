import { certificateText, clinicContact, ddmmyyyy, dose, letterheadLines, segments } from './certificate.js';

const TEAL = '#1f4e5f';
const th = { border: `1px solid ${TEAL}`, background: TEAL, color: '#fff', padding: '6px 8px', fontWeight: 700, textAlign: 'center' };
const td = { border: `1px solid ${TEAL}`, padding: '6px 8px', textAlign: 'center' };

// Only visible when printing (see index.css). Layout follows the clinic's medical-certificate sample.
export default function PrintCertificate({ clinic, patient, visit }) {
  const { sal, name, details, condition } = certificateText(patient, visit);
  const contact = clinicContact(clinic);
  return (
    <div className="hidden print:block" style={{ fontFamily: 'Arial, Helvetica, sans-serif', color: '#111', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>
      <div style={{ border: `1px solid ${TEAL}`, minHeight: '272mm', padding: '9mm 11mm', display: 'flex', flexDirection: 'column' }}>
        <h1 style={{ margin: 0, textAlign: 'center', fontSize: 30, fontWeight: 700, color: '#b01212', textTransform: 'uppercase' }}>{clinic.name}</h1>
        {letterheadLines(clinic.letterhead).map((line, i) => (
          <p key={i} style={{ margin: '3px 0 0', textAlign: 'center', fontSize: 15 }}>
            {segments(line).map((s, j) => <span key={j} style={{ fontWeight: s.bold ? 700 : 400 }}>{s.text}</span>)}
          </p>
        ))}
        {clinic.address && <p style={{ margin: '6px 0 0', textAlign: 'center', fontSize: 15, color: '#b01212' }}>{clinic.address}</p>}
        {contact && <p style={{ margin: '2px 0 0', textAlign: 'center', fontSize: 12, color: '#555' }}>{contact}</p>}
        <div style={{ borderTop: `2px solid ${TEAL}`, margin: '8px 0 4px' }} />
        <p style={{ margin: 0, textAlign: 'right', fontSize: 15, fontWeight: 700 }}>Date: {ddmmyyyy(visit.visitDate)}</p>

        <h2 style={{ margin: '34px 0 0', textAlign: 'center', fontFamily: '"Times New Roman", Times, serif', fontSize: 20, fontWeight: 700, textDecoration: 'underline', color: TEAL }}>TO WHOM IT MAY CONCERN</h2>
        <p style={{ margin: '30px 0 18px', fontSize: 17, lineHeight: 1.5, textIndent: 32 }}>
          This is to certify that {sal && `${sal} `}<b>{name}</b>{details && <> {details}</>}, is under my treatment{condition && <> for {condition}</>}. The following medicines have been advised:
        </p>

        {visit.medicines.length > 0 && (
          <table style={{ borderCollapse: 'collapse', width: '92%', margin: '0 auto', fontSize: 16 }}>
            <thead><tr>
              {['No.', 'Particulars', 'Quantity', 'Morning', 'Noon', 'Night'].map((h) => <th key={h} style={th}>{h}</th>)}
            </tr></thead>
            <tbody>
              {visit.medicines.map((m, i) => (
                <tr key={i} style={{ background: i % 2 ? '#eef3f6' : '#fff' }}>
                  <td style={{ ...td, width: 44 }}>{i + 1}</td>
                  <td style={{ ...td, textAlign: 'left' }}>{m.name}</td>
                  <td style={td}>{m.quantity || '–'}</td>
                  <td style={td}>{dose(m, 'morning')}</td>
                  <td style={td}>{dose(m, 'noon')}</td>
                  <td style={td}>{dose(m, 'night')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <p style={{ marginTop: 'auto', paddingTop: 16, textAlign: 'center', fontFamily: '"Times New Roman", Times, serif', fontSize: 11, color: '#777', textTransform: 'uppercase' }}>{clinic.name}</p>
      </div>
    </div>
  );
}
