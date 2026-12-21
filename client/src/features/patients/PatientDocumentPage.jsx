import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil } from 'lucide-react';
import VisitFormModal from './VisitFormModal.jsx';
import { todaysVisit } from './visitsApi.js';
import { Button, Card, Empty, formatDate, PageHead } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { getPatientDocument } from './patientsApi.js';

const H = ({ children }) => <h2 className="mb-2 mt-6 text-[17px] font-bold text-sidebar">{children}</h2>;
const Table = ({ rows, head }) => (
  <table className="my-2 mb-4 w-full border-collapse">
    {head && <thead><tr><th colSpan={2} className="border border-[#d8d5e5] bg-lavender-2 p-2 text-left">{head}</th></tr></thead>}
    <tbody>{rows.map(([k, v]) => (
      <tr key={k}><th className="w-[30%] border border-[#d8d5e5] bg-lavender-2 p-2 text-left align-top">{k}</th>
        <td className="whitespace-pre-wrap border border-[#d8d5e5] p-2 align-top">{v || 'Not recorded'}</td></tr>))}</tbody>
  </table>
);

// Word-style record rendered inside the app. Nothing is downloaded or opened in a new tab.
export default function PatientDocumentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const load = () => getPatientDocument(id).then(setDoc).catch((e) => setError(errorMessage(e)));

  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = <div className="flex gap-2.5">{doc && <Button onClick={() => setEditing(true)}><Pencil size={14} /> Edit</Button>}<Button variant="secondary" onClick={() => navigate(`/patients/${id}`)}><ArrowLeft size={14} /> Back to patient</Button></div>;
  if (error) return (<><PageHead title="Patient Word document" right={back} /><Card><Empty title={error} /></Card></>);
  if (!doc) return <Card><Empty title="Loading document…" /></Card>;
  const { clinic, patient: p, visits } = doc;
  const latest = visits.find((v) => v.medicines.length);

  return (
    <>
      <PageHead title="Patient Word document" right={back}
        subtitle="Document preview is displayed here. It will not download automatically. The left sidebar stays available." />
      <Card className="!p-5">
        <article className="mx-auto min-h-[900px] max-w-[850px] bg-white p-10 text-sm leading-normal text-[#222] shadow-[0_0_0_1px_#e4e0f3,0_6px_24px_#24145b14] max-sm:p-5" style={{ fontFamily: 'Arial, sans-serif' }}>
          <header className="border-b-2 border-primary pb-3">
            <h1 className="m-0 text-2xl font-bold text-primary">{clinic.name}</h1>
            <p className="my-1 text-xs text-muted">{[clinic.address, clinic.phone, clinic.email].filter(Boolean).join(' · ') || 'Clinic details not added yet'}</p>
            <p className="my-1 text-sm font-bold">Patient Record</p>
          </header>
          <p className="mt-3"><b>Patient ID:</b> {p.patientCode} &nbsp;&nbsp; <b>Generated:</b> {new Date(doc.generatedAt).toLocaleString()}</p>

          <H>Patient information</H>
          <Table rows={[['Name', p.fullName], ['Patient ID', p.patientCode], ['Age', p.age?.toString()], ['Gender', p.gender], ['Phone', p.phone],
            ['Address', p.address], ['Status', p.status], ['Registration date', formatDate(p.registrationDate)]]} />

          <H>Patient-reported issue</H><p className="whitespace-pre-wrap">{p.reportedIssue || 'Not recorded'}</p>
          <H>Additional notes</H><p className="whitespace-pre-wrap">{p.notes || 'None'}</p>

          <H>Visit &amp; medicine history</H>
          {visits.length === 0 ? <p>No previous visit or medicine history has been entered. Click <b>Edit</b> to record the tablet name.</p> : (
            <>
              {latest && <p className="mb-3 rounded border border-[#d8d5e5] bg-lavender p-2.5"><b>Latest recorded medicine:</b> {latest.medicines.map((m) => [m.name, m.strength].filter(Boolean).join(' ')).join(', ')} <span className="text-muted">({formatDate(latest.visitDate)})</span></p>}
              {visits.map((v) => (
                <Table key={v.id} head={`${formatDate(v.visitDate)} — ${v.visitType}`} rows={[
                  ['Reported symptoms', v.symptoms],
                  ...(v.medicines.length ? v.medicines.map((m, i) => [v.medicines.length > 1 ? `Medicine ${i + 1}` : 'Medicine recorded', [m.name, m.strength && `(${m.strength})`].filter(Boolean).join(' ')]) : [['Medicine recorded', '']]),
                  ['Dosage', v.medicines.map((m) => m.dosage).filter(Boolean).join('; ')],
                  ['Duration', v.medicines.map((m) => m.duration).filter(Boolean).join('; ')],
                  ['Doctor instructions', v.medicines.map((m) => m.instructions).filter(Boolean).join('; ')],
                  ['Clinical notes', v.clinicalNotes],
                  ['Follow-up date', v.followUpDate ? formatDate(v.followUpDate) : ''],
                ]} />
              ))}
            </>
          )}
          <p className="mt-6 text-[11px] text-[#666]">Medicine details are records of doctor-entered instructions, not automated recommendations or a diagnosis.</p>
        </article>
      </Card>
      {editing && <VisitFormModal quick patient={p} visit={todaysVisit(visits)} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
    </>
  );
}
