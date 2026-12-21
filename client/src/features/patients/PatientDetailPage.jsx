import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { Avatar, Button, Card, CardTitle, Empty, formatDate, PageHead } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { getPatient } from './patientsApi.js';
import { listVisits } from './visitsApi.js';
import PatientFormModal from './PatientFormModal.jsx';
import DeletePatientDialog from './DeletePatientDialog.jsx';
import VisitFormModal from './VisitFormModal.jsx';

const Info = ({ label, value }) => (
  <div><label className="mb-1 block text-[10px] text-muted">{label}</label><b className="whitespace-pre-wrap break-words text-xs font-semibold">{value || 'Not provided'}</b></div>
);
const Box = ({ children }) => <div className="min-h-[75px] whitespace-pre-wrap break-words rounded-[10px] border border-line bg-lavender p-3.5 text-[13px] leading-relaxed">{children}</div>;
const medLine = (m) => [m.name, m.strength && `(${m.strength})`].filter(Boolean).join(' ');

export default function PatientDetailPage() {
  const { id } = useParams();
  const { isDoctor, user } = useAuth();
  const canEdit = user.role !== 'worker';                 // workers have read-only access
  const navigate = useNavigate();
  const [patient, setPatient] = useState(null);
  const [visits, setVisits] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [visitForm, setVisitForm] = useState(null);       // null | { visit?: existing }

  const loadVisits = useCallback(() => (isDoctor ? listVisits(id).then(setVisits).catch(() => {}) : Promise.resolve()), [id, isDoctor]);
  useEffect(() => {
    setPatient(null);
    getPatient(id).then(setPatient).catch((e) => setError(e.response?.status === 404 ? 'Patient not found.' : errorMessage(e)));
    loadVisits();
  }, [id, loadVisits]);

  if (error) return (<><PageHead title="Patient Details" /><Card><Empty title={error}><Button variant="secondary" className="mt-3" onClick={() => navigate('/patients')}>← Back to patients</Button></Empty></Card></>);
  if (!patient) return <Card><Empty title="Loading patient…" /></Card>;

  const last = visits[0];
  const th = 'px-2 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-[#98a49d] border-b border-line';
  const td = 'px-2 py-3 text-xs border-b border-[#f0f3f1] align-top';

  return (
    <>
      <section className="mb-[18px] flex items-start justify-between gap-4 max-sm:flex-col">
        <div className="flex items-center gap-3.5">
          <Avatar name={patient.fullName} size={54} />
          <div><h2 className="m-0 text-xl font-bold">{patient.fullName}</h2>
            <p className="mt-1 text-xs text-muted">{patient.patientCode} · {patient.status} · Added {formatDate(patient.registrationDate)}</p></div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="secondary" onClick={() => navigate('/patients')}><ArrowLeft size={14} /> Back</Button>
          {isDoctor && <Button variant="secondary" onClick={() => navigate(`/patients/${patient.id}/document`)}><FileText size={14} /> View Word document</Button>}
          {canEdit && <Button onClick={() => setEditing(true)}><Pencil size={14} /> Edit patient</Button>}
          {isDoctor && <button type="button" onClick={() => setDeleting(true)} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ffd4d0] bg-[#fff1f0] px-3.5 py-2.5 text-xs font-semibold text-red-700 hover:bg-[#ffe3e0]"><Trash2 size={14} /> Delete</button>}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
        <Card className={patient.reportedIssue === undefined ? 'col-span-2 max-md:col-span-1' : ''}>
          <CardTitle>Patient information</CardTitle>
          <div className="grid grid-cols-2 gap-4">
            <Info label="Patient ID" value={patient.patientCode} /><Info label="Phone" value={patient.phone} />
            <Info label="Age" value={patient.age?.toString()} /><Info label="Gender" value={patient.gender} />
            <Info label="Status" value={patient.status} /><Info label="Address" value={patient.address} />
            <Info label="Registered" value={formatDate(patient.registrationDate)} />
          </div>
        </Card>
        {patient.reportedIssue !== undefined && (
          <Card>
            <CardTitle right={<span className="rounded-full bg-lavender-2 px-2 py-1 text-[10px] font-semibold text-primary">Patient notes</span>}>Patient-reported issue</CardTitle>
            <Box>{patient.reportedIssue || 'No issue recorded.'}</Box>
            <p className="mb-0 mt-3 text-[10px] leading-relaxed text-[#8b9890]">This field records what the patient reports. It is not an AI diagnosis or a treatment recommendation.</p>
          </Card>
        )}

        {isDoctor && (
          <>
            <Card className="col-span-2 max-md:col-span-1">
              <CardTitle right={<Button onClick={() => setVisitForm({})}><Plus size={14} /> Add visit record</Button>}>
                <span>Visit &amp; medicine history<span className="mt-1 block text-[11px] font-normal text-muted">Review what was recorded during previous visits.</span></span>
              </CardTitle>
              {last && last.medicines.length > 0 && (
                <div className="mb-3.5 rounded-[10px] border border-[#d5d0ee] bg-lavender-2 p-3.5">
                  <b className="text-xs">Latest recorded medicine · {formatDate(last.visitDate)}</b>
                  <div className="mt-2 grid gap-1 text-xs">
                    {last.medicines.map((m, i) => <div key={i}><b>{medLine(m)}</b>{m.dosage && <> — {m.dosage}</>}{m.instructions && <span className="text-muted"> · {m.instructions}</span>}</div>)}
                  </div>
                </div>
              )}
              {!visits.length ? (
                <Empty title="Add a visit record to keep the history here.">No previous visit or medicine record has been entered for this patient.</Empty>
              ) : (
                <div className="overflow-auto">
                  <table className="w-full min-w-[640px] border-collapse">
                    <thead><tr><th className={th}>Visit date</th><th className={th}>Type</th><th className={th}>Medicine</th><th className={th}>Dosage / duration</th><th className={th}>Instructions</th><th className={th} /></tr></thead>
                    <tbody>{visits.map((v) => (
                      <tr key={v.id}>
                        <td className={td}>{formatDate(v.visitDate)}</td><td className={td}>{v.visitType}</td>
                        <td className={td}>{v.medicines.length ? v.medicines.map((m, i) => <div key={i}><b>{medLine(m)}</b></div>) : '—'}</td>
                        <td className={td}>{v.medicines.map((m) => [m.dosage, m.duration].filter(Boolean).join(' · ')).filter(Boolean).join('; ') || '—'}</td>
                        <td className={td}>{v.medicines.map((m) => m.instructions).filter(Boolean).join('; ') || '—'}</td>
                        <td className={`${td} text-right`}><button onClick={() => setVisitForm({ visit: v })} className="cursor-pointer border-0 bg-transparent text-[11px] font-bold text-primary">Edit</button></td>
                      </tr>))}</tbody>
                  </table>
                </div>
              )}
              <p className="mb-0 mt-3 text-[10px] leading-relaxed text-[#8b9890]">Medicine history is a record of doctor-entered prescriptions only. It does not generate a new prescription or recommend a medicine.</p>
            </Card>
            <Card className="col-span-2 max-md:col-span-1"><CardTitle>Additional notes</CardTitle><Box>{patient.notes || 'No additional notes.'}</Box></Card>
          </>
        )}
      </section>
      <div className="mt-4"><Button variant="secondary" onClick={() => navigate('/patients')}><ArrowLeft size={14} /> Back to patients</Button></div>

      {deleting && <DeletePatientDialog patient={patient} onCancel={() => setDeleting(false)} onDeleted={() => navigate('/patients')} />}
      {editing && <PatientFormModal patient={patient} onClose={() => setEditing(false)} onSaved={(p) => { setPatient(p); setEditing(false); }} />}
      {visitForm && <VisitFormModal patient={patient} visit={visitForm.visit} onClose={() => setVisitForm(null)} onSaved={() => { setVisitForm(null); loadVisits(); }} />}
    </>
  );
}
