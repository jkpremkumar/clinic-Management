import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { Avatar, Button, Card, CardTitle, Empty, PageHead, StatusPill } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { listPatients } from './patientsApi.js';
import { todayISO } from './visitsApi.js';
import PatientFormModal from './PatientFormModal.jsx';
import DateRangePicker from '../../components/DateRangePicker.jsx';
import DeletePatientDialog from './DeletePatientDialog.jsx';

export default function PatientsPage() {
  const { isDoctor, user } = useAuth();
  const canRegister = user.role !== "worker";            // workers have read-only access
  const showIssue = user.role !== "worker";               // and never see the patient-reported issue
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');   // '' = no start limit
  const [to, setTo] = useState('');       // '' = no end limit
  const date = from || to;                // any date filter on
  const isToday = from === todayISO() && to === todayISO();
  const setRange = (f, t) => { setFrom(f); setTo(t); };
  const [state, setState] = useState({ loading: true, error: '', items: [], total: 0 });
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      listPatients({ search: search || undefined, from: from || undefined, to: to || undefined, pageSize: 100 })
        .then((d) => !cancelled && setState({ loading: false, error: '', items: d.items, total: d.total }))
        .catch((e) => !cancelled && setState({ loading: false, error: errorMessage(e), items: [], total: 0 }));
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [search, from, to, refreshKey]);

  const th = 'px-2 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-[#98a49d] border-b border-line';
  const td = 'px-2 py-3.5 text-xs border-b border-[#f0f3f1]';

  return (
    <>
      <PageHead title="Patient Details" subtitle="Add patients, open their profiles and record the issue they report."
        right={canRegister && <Button onClick={() => setAdding(true)}><Plus size={14} /> Add patient</Button>} />
      <Card>
        <CardTitle right={<div className="flex flex-wrap items-center justify-end gap-2 max-sm:w-full max-sm:justify-start">
          <div className="inline-flex overflow-hidden rounded-lg border border-line bg-white text-xs font-semibold" role="group" aria-label="Filter by date">
            <button type="button" onClick={() => setRange('', '')} className={`cursor-pointer px-3 py-2.5 ${!date ? 'bg-primary text-white' : 'text-ink hover:bg-lavender'}`}>All dates</button>
            <button type="button" onClick={() => setRange(todayISO(), todayISO())} className={`cursor-pointer border-l border-line px-3 py-2.5 ${isToday ? 'bg-primary text-white' : 'text-ink hover:bg-lavender'}`}>Today</button>
          </div>
          <DateRangePicker from={from} to={to} max={todayISO()} onChange={setRange} />
          <input className="min-w-[220px] rounded-lg border border-line bg-white px-3 py-2.5 text-xs max-sm:w-full max-sm:min-w-0 max-sm:text-[13px]"
            placeholder={showIssue ? "Search name, ID, phone or issue..." : "Search name, ID or phone..."} aria-label="Search patients" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>}>
          All patients <span className="font-normal text-muted">({state.total})</span>
        </CardTitle>

        {state.loading ? <Empty title="Loading patients…" />
          : state.error ? <Empty title="Could not load patients">{state.error}</Empty>
          : !state.items.length ? <Empty title="No patients found">{date ? 'No patients were registered or had a document saved in these dates.' : search ? 'Try a different search.' : 'Add a patient to get started.'}</Empty>
          : (
            <>
            <ul className="m-0 flex list-none flex-col gap-2 p-0 sm:hidden">
              {state.items.map((p) => (
                <li key={p.id} onClick={() => navigate(`/patients/${p.id}`)} className="cursor-pointer rounded-xl border border-line bg-white p-3 active:bg-[#f8f6fd]">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={p.fullName} />
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[14px]">{p.fullName}</b>
                      <span className="block text-[11px] text-muted">{p.patientCode}{p.gender ? ` · ${p.gender}` : ''}{p.age != null ? ` · ${p.age} yrs` : ''}</span>
                    </div>
                    <StatusPill status={p.status} />
                  </div>
                  {(p.phone || (showIssue && p.reportedIssue)) && (
                    <div className="mt-2 grid gap-0.5 text-[12px] text-ink">
                      {p.phone && <span><span className="text-muted">Phone: </span>{p.phone}</span>}
                      {showIssue && p.reportedIssue && <span className="truncate"><span className="text-muted">Issue: </span>{p.reportedIssue}</span>}
                    </div>)}
                  {isDoctor && (
                    <div className="mt-2.5 flex items-center gap-2 border-t border-[#f0eef7] pt-2.5">
                      <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/patients/${p.id}/document`); }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-[12px] font-semibold text-blue-600"><b>W</b> Word record</button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); setDeleting(p); }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ffd4d0] bg-[#fff1f0] px-3 py-1.5 text-[12px] font-semibold text-red-700"><Trash2 size={13} /> Delete</button>
                      {p.documentSavedAt && <span className="ml-auto text-right text-[10px] leading-tight text-[#18794e]">Doc saved<br />{new Date(p.documentSavedAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
                    </div>)}
                </li>
              ))}
            </ul>
            <div className="overflow-auto max-sm:hidden">
              <table className="w-full min-w-[640px] border-collapse">
                <thead><tr><th className={th}>Patient</th><th className={th}>Patient ID</th><th className={th}>Phone</th>{showIssue && <th className={th}>Reported issue</th>}<th className={th}>Status</th>{isDoctor && <th className={th}>Documents</th>}</tr></thead>
                <tbody>
                  {state.items.map((p) => (
                    <tr key={p.id} onClick={() => navigate(`/patients/${p.id}`)} className="cursor-pointer hover:bg-[#f8f6fd]">
                      <td className={td}><div className="flex items-center gap-2.5"><Avatar name={p.fullName} />
                        <div><b>{p.fullName}</b><span className="mt-0.5 block text-[10px] text-[#96a19a]">{p.gender ?? ''} {p.age != null ? `· ${p.age} years` : ''}</span></div></div></td>
                      <td className={td}>{p.patientCode}</td>
                      <td className={td}>{p.phone || "—"}</td>
                      {showIssue && <td className={td}>{p.reportedIssue?.slice(0, 48)}{(p.reportedIssue ?? "").length > 48 ? "…" : ""}</td>}
                      <td className={td}><StatusPill status={p.status} /></td>
                      {isDoctor && <td className={td}>
                        <div className="flex items-center gap-2">
                          <button type="button" title="Open Word patient record" aria-label="Open Word patient record"
                            onClick={(e) => { e.stopPropagation(); navigate(`/patients/${p.id}/document`); }}
                            className="flex h-[42px] w-[42px] cursor-pointer flex-col items-center justify-center rounded-lg border border-line bg-white hover:bg-slate-50">
                            <b className="text-xs leading-[14px] text-blue-600">W</b><small className="text-[8px] leading-[10px] text-muted">Word</small>
                          </button>
                          <button type="button" title="Delete patient record" aria-label="Delete patient record"
                            onClick={(e) => { e.stopPropagation(); setDeleting(p); }}
                            className="flex h-[42px] w-[42px] cursor-pointer flex-col items-center justify-center rounded-lg border border-[#ffd4d0] bg-[#fff1f0] text-red-700 hover:bg-[#ffe3e0]">
                            <Trash2 size={14} /><small className="text-[8px] leading-[10px]">Delete</small>
                          </button>
                          {p.documentSavedAt && <span className="text-[10px] leading-tight text-[#18794e]">Doc saved<br />{new Date(p.documentSavedAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
                        </div></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        <p className="mb-0 mt-3 text-[10px] leading-relaxed text-[#8b9890]">
          <span className="max-sm:hidden">Click any patient row to view full details.</span><span className="sm:hidden">Tap a patient to view full details.</span>{isDoctor && <span className="max-sm:hidden"> Use the Word icon to open that patient's complete record on this page.</span>}
        </p>
      </Card>
      {deleting && <DeletePatientDialog patient={deleting} onCancel={() => setDeleting(null)} onDeleted={() => { setDeleting(null); setRefreshKey((k) => k + 1); }} />}
      {adding && <PatientFormModal onClose={() => setAdding(false)} onSaved={(p) => { setAdding(false); setRefreshKey((k) => k + 1); navigate(`/patients/${p.id}`); }} />}
    </>
  );
}
