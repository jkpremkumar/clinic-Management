import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Download, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { Button, Card, Empty, formatDate } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { getPatientDocument } from './patientsApi.js';
import { createVisit, todayISO, updateVisit } from './visitsApi.js';
import { downloadCertificateDocx } from './wordExport.js';
import { dose } from './certificate.js';
import PrintCertificate from './PrintCertificate.jsx';

const input = 'h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-[15px] placeholder:text-[#a5a3b5]';
const area = 'w-full resize-y rounded-[10px] border border-line bg-white px-3.5 py-3 text-[15px] leading-relaxed placeholder:text-[#a5a3b5]';
const blankMed = (m = {}) => ({ name: '', quantity: '', days: '', morning: '', noon: '', night: '', strength: '', instructions: '', legacyDosage: '', ...m });
const daysText = (d) => { const t = d.trim(); return /^\d+$/.test(t) ? `${t} ${t === '1' ? 'day' : 'days'}` : t; };
// Saved visit medicine -> form row. Records from before the Morning/Noon/Night fields only had a "Morning & Night" note.
const fromSaved = (m) => {
  const old = m.dosage ?? '';
  const hasNew = m.morning || m.noon || m.night;
  const legacyTick = (slot) => (!hasNew && new RegExp(slot, 'i').test(old) ? '✓' : '');
  return blankMed({
    name: m.name, quantity: m.quantity ?? '', days: (m.duration ?? '').replace(/\s*days?$/i, ''),
    morning: m.morning ?? legacyTick('morning'), noon: m.noon ?? '', night: m.night ?? legacyTick('night'),
    strength: m.strength ?? '', instructions: m.instructions ?? '',
    legacyDosage: !hasNew && old && !/morning|night/i.test(old) ? old : '',
  });
};
const emptyForm = () => ({ visitDate: todayISO(), symptoms: '', medicines: [blankMed()] });

function Field({ label, required, children, className = '' }) {
  return (
    <div className={`grid content-start gap-1.5 ${className}`}>
      <label className="text-[13px] font-semibold text-[#3d3b4d]">{label}{required && <span className="ml-0.5 text-red-600">*</span>}</label>
      {children}
    </div>
  );
}

// One form for both adding a new case-history entry and correcting an old one.
function CaseForm({ initial, editing, busy, error, onSubmit, onCancel, onChange }) {
  const [f, setFState] = useState(initial);
  const setF = (fn) => { setFState(fn); onChange?.(); };   // any edit clears the previous error message
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setMed = (i, k, v) => setF((x) => ({ ...x, medicines: x.medicines.map((m, j) => (j === i ? { ...m, [k]: v } : m)) }));
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(f); }} className="grid gap-4">
      <div className="grid grid-cols-3 gap-4 max-sm:grid-cols-1">
        <Field label="Date" required><input type="date" className={input} max={todayISO()} value={f.visitDate} onChange={set('visitDate')} /></Field>
      </div>
      <Field label="Chief Complaints" required><textarea rows={2} className={area} value={f.symptoms} onChange={set('symptoms')} placeholder="e.g. Blood Pressure" maxLength={4000} /></Field>

      <div className="grid gap-3 rounded-[10px] border border-[#e4e0f3] bg-lavender p-3.5">
        <b className="text-[13px] text-primary">Medicines <span className="font-normal text-muted">(optional)</span></b>
        {f.medicines.map((m, i) => (
          <div key={i} className="grid gap-3 rounded-lg border border-[#e4e0f3] bg-white p-3">
            <div className="grid grid-cols-[2fr_1fr_0.7fr] gap-3 max-sm:grid-cols-1">
              <Field label="Particulars (medicine name)"><input className={input} value={m.name} onChange={(e) => setMed(i, 'name', e.target.value)} maxLength={200} /></Field>
              <Field label="Quantity"><input className={input} value={m.quantity} onChange={(e) => setMed(i, 'quantity', e.target.value)} placeholder="e.g. 30ml" maxLength={60} /></Field>
              <Field label="Days"><input className={input} inputMode="numeric" value={m.days} onChange={(e) => setMed(i, 'days', e.target.value)} placeholder="e.g. 5" maxLength={20} /></Field>
            </div>
            <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
              {[['morning', 'Morning'], ['noon', 'Noon'], ['night', 'Night']].map(([k, label]) => (
                <Field key={k} label={label}><input className={input} value={m[k]} onChange={(e) => setMed(i, k, e.target.value)} placeholder="e.g. 2 Drops" maxLength={60} /></Field>
              ))}
            </div>
            {f.medicines.length > 1 && <div><button type="button" onClick={() => setF((x) => ({ ...x, medicines: x.medicines.filter((_, j) => j !== i) }))}
              className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11px] font-semibold text-red-700"><Trash2 size={12} /> Remove this medicine</button></div>}
          </div>
        ))}
        <div><button type="button" onClick={() => setF((x) => ({ ...x, medicines: [...x.medicines, blankMed()] }))}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-primary bg-white px-3 py-2 text-[13px] font-semibold text-primary"><Plus size={13} /> Add another medicine</button></div>
      </div>

      {error && <p role="alert" className="m-0 rounded-lg border border-[#f1c3c3] bg-[#fdf0f0] px-3 py-2 text-[13px] text-[#a32121]">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}><Check size={14} /> {busy ? 'Saving…' : editing ? 'Update Case History' : 'Save Case History'}</Button>
        {editing && <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>}
      </div>
    </form>
  );
}

const Row = ({ k, v }) => (
  <tr><th className="w-[38%] border-b border-[#ebe8f5] px-3 py-3 text-left text-base font-bold text-[#1f3b2d]">{k}</th>
    <td className="border-b border-[#ebe8f5] px-3 py-3 text-base">{v || '—'}</td></tr>
);
const histTh = 'border border-[#e4e0f3] bg-lavender px-3 py-2.5 text-left text-base font-bold text-black';
const histTd = 'border border-[#e4e0f3] px-3 py-2';

// Patient Word document: personal information, a case-history form, and every earlier visit.
// Print / Download produce the clinic's medical certificate for one visit.
export default function PatientDocumentPage() {
  const { id } = useParams();
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [editing, setEditing] = useState(null);      // visit being corrected
  const [formKey, setFormKey] = useState(0);         // resets the "add" form after saving
  const [exporting, setExporting] = useState(false);
  const [printReq, setPrintReq] = useState(null);    // { visit, n }: visit whose certificate is being printed
  const formRef = useRef(null);

  const load = () => getPatientDocument(id).then(setDoc).catch((e) => setError(errorMessage(e)));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Render the certificate first, then open the print dialog; clear it afterwards.
  useEffect(() => {
    if (!printReq) return undefined;
    const done = () => setPrintReq(null);
    window.addEventListener('afterprint', done, { once: true });
    const t = setTimeout(() => window.print(), 150);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); };
  }, [printReq]);

  const printVisit = (visit) => setPrintReq({ visit, n: Date.now() });
  const download = async (visit) => {
    setExporting(true);
    try { await downloadCertificateDocx({ clinic: doc.clinic, patient: doc.patient, visit }); }
    catch (e) { setFormError(`Could not create the Word file: ${errorMessage(e)}`); } finally { setExporting(false); }
  };

  const submit = async (f, visit) => {
    if (!f.symptoms.trim()) return setFormError('Enter the chief complaints.');
    const named = f.medicines.filter((m) => m.name.trim());
    const missing = named.find((m) => !(m.morning.trim() || m.noon.trim() || m.night.trim() || m.legacyDosage));
    if (missing) return setFormError(`Enter the dose for Morning, Noon or Night for ${missing.name.trim()}.`);
    const medicines = named.map((m) => ({
      name: m.name.trim(), quantity: m.quantity.trim(), morning: m.morning.trim(), noon: m.noon.trim(), night: m.night.trim(),
      duration: daysText(m.days), strength: m.strength, instructions: m.instructions, dosage: m.legacyDosage,
    }));
    const body = { visitDate: f.visitDate, symptoms: f.symptoms.trim(), medicines };
    setBusy(true); setFormError('');
    try {
      if (visit) await updateVisit(id, visit.id, body); else await createVisit(id, { ...body, visitType: 'Consultation' });
      await load();
      setEditing(null); setFormKey((k) => k + 1); setSaved('Case History saved successfully!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setFormError(errorMessage(e)); } finally { setBusy(false); }
  };

  const wrap = (c) => <div className="mx-auto max-w-[860px]" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>{c}</div>;
  if (error) return wrap(<Card><Empty title={error} /></Card>);
  if (!doc) return wrap(<Card><Empty title="Loading document…" /></Card>);
  const { clinic, patient: p, visits } = doc;
  const count = visits.length;   // visits arrive newest first; the oldest is Visit 1
  const latest = visits[0];

  const startEdit = (v) => { setEditing(v); setFormError(''); setSaved(''); setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  const formFor = (v) => v && ({
    visitDate: v.visitDate, symptoms: v.symptoms ?? '',
    medicines: v.medicines.length ? v.medicines.map(fromSaved) : [blankMed()],
  });
  const smallBtn = 'inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11px] font-semibold text-primary hover:bg-lavender disabled:opacity-60';

  return (
    <>
      {wrap(
        <div className="print:hidden">
          <header className="mb-5 text-center">
            <h1 className="m-0 text-[26px] font-extrabold uppercase tracking-tight text-[#1f3b2d]">{clinic.name}</h1>
            <p className="m-0 mt-1 text-xl font-bold text-[#1f3b2d]">Patient Details</p>
            {[clinic.address, clinic.phone, clinic.email].filter(Boolean).length > 0 && <p className="m-0 mt-1 text-[13px] text-[#555]">{[clinic.address, clinic.phone, clinic.email].filter(Boolean).join('  |  ')}</p>}
            <Link to="/patients" className="mt-3 inline-block text-base font-medium text-[#1f3b2d] underline">← Back to Patient List</Link>
            <div className="mt-3 flex justify-center gap-2.5">
              <Button onClick={() => printVisit(latest)} disabled={!latest} title={latest ? 'Print the latest visit' : 'Save a case history first'}><Printer size={14} /> Print</Button>
              <Button variant="secondary" onClick={() => download(latest)} disabled={!latest || exporting} title={latest ? 'Download the latest visit as a Word file' : 'Save a case history first'}><Download size={14} /> {exporting ? 'Preparing…' : 'Download Word'}</Button>
            </div>
            {latest && <p className="m-0 mt-2 text-[12px] text-muted">Print and Download use the latest visit ({formatDate(latest.visitDate)}). Use the buttons on a visit below to choose another.</p>}
          </header>
          {saved && <p role="status" className="mb-4 text-center text-base font-medium text-[#18794e]">{saved}</p>}

          <Card className="mb-5 !p-6">
            <h3 className="m-0 mb-1 text-lg font-bold text-[#1f3b2d]">Personal Information</h3>
            <table className="w-full border-collapse"><tbody>
              <Row k="Patient Number" v={p.patientCode} />
              <Row k="Patient Name" v={p.fullName} />
              {p.dateOfBirth && <Row k="Date of Birth" v={formatDate(p.dateOfBirth)} />}
              <Row k="Age" v={p.age != null ? String(p.age) : ''} />
              <Row k="Gender" v={p.gender} />
              <Row k="Mobile Number" v={p.phone} />
              <Row k="Address" v={p.address} />
              <Row k="Registration Date" v={formatDate(p.registrationDate)} />
            </tbody></table>
          </Card>

          <Card className="mb-5 !p-6">
            <div ref={formRef} className="scroll-mt-24" />
            <h2 className="m-0 mb-4 text-[22px] font-bold text-[#1f3b2d]">{editing ? 'Edit Case History' : 'Case History'}</h2>
            <CaseForm key={editing ? `e-${editing.id}` : `n-${formKey}`} initial={editing ? formFor(editing) : emptyForm()} editing={!!editing}
              busy={busy} error={formError} onChange={() => setFormError('')} onSubmit={(f) => submit(f, editing)} onCancel={() => { setEditing(null); setFormError(''); }} />
          </Card>

          <Card className="!p-6">
            <h2 className="m-0 mb-4 text-[22px] font-bold text-[#1f3b2d]">Previous Case History</h2>
            {!count ? <p className="m-0 text-base text-muted">No case history has been recorded yet.</p> : visits.map((v, i) => (
              <article key={v.id} className={`py-4 ${i ? 'border-t border-[#ebe8f5]' : ''}`}>
                <div className="mb-2 flex items-center justify-between gap-3 max-sm:flex-wrap">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="m-0 text-lg font-bold text-[#1f3b2d]">Visit {count - i}</h3>
                    <span className="rounded-md border border-[#e4e0f3] bg-lavender px-2.5 py-1 text-base font-bold text-[#1f3b2d]">{formatDate(v.visitDate)}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => printVisit(v)} className={smallBtn}><Printer size={12} /> Print</button>
                    <button type="button" onClick={() => download(v)} disabled={exporting} className={smallBtn}><Download size={12} /> Word</button>
                    <button type="button" onClick={() => startEdit(v)} className={smallBtn}><Pencil size={12} /> Edit</button>
                  </div>
                </div>
                {v.symptoms && <p className="my-2 whitespace-pre-wrap text-base"><b className="text-[#5a6b61]">Chief Complaints:</b> {v.symptoms}</p>}
                {v.medicines.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="mt-3 w-full border-collapse text-base">
                      <thead><tr>
                        <th className={histTh}>Medicine</th><th className={histTh}>Quantity</th><th className={histTh}>Days</th>
                        <th className={histTh}>Morning</th><th className={histTh}>Noon</th><th className={histTh}>Night</th>
                      </tr></thead>
                      <tbody>{v.medicines.map((m, j) => (
                        <tr key={j}>
                          <td className={`${histTd} font-semibold`}>{m.name}</td>
                          <td className={histTd}>{m.quantity || '—'}</td>
                          <td className={histTd}>{m.duration || '—'}</td>
                          {['morning', 'noon', 'night'].map((s) => <td key={s} className={histTd}>{dose(m, s).replace('–', '—')}</td>)}
                        </tr>))}</tbody>
                    </table>
                  </div>
                )}
              </article>
            ))}
          </Card>
        </div>,
      )}
      {printReq && <PrintCertificate clinic={clinic} patient={p} visit={printReq.visit} />}
    </>
  );
}
