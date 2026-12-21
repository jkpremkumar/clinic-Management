import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Download, Plus, Search, UserCog, Users } from 'lucide-react';
import { Card, CardTitle, Empty, formatDate } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { downloadRegistrationsCsv, getMonthly, getRegistrations, getSummary } from './reportsApi.js';

const monthLabel = (key, opts = { month: 'long', year: 'numeric' }) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, opts);
};
const nowKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const STATUS_COLORS = { Active: '#4338ca', 'Follow-up': '#82f5c1', Inactive: '#c7c4d7' };

function Kpi({ label, value, hint, icon: Icon }) {
  return (
    <article className="rounded-[13px] border border-line bg-white p-[18px] shadow-card">
      <div className="flex items-center justify-between text-xs font-semibold text-muted">
        <span>{label}</span><span className="grid h-9 w-9 place-items-center rounded-[10px] bg-lavender-2 text-primary"><Icon size={17} /></span>
      </div>
      <div className="mt-3 text-[30px] font-bold leading-tight tracking-tight">{value ?? '—'}</div>
      <div className="mt-1 text-[11px] text-muted">{hint}</div>
    </article>
  );
}

export default function ReportsPage() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [monthly, setMonthly] = useState([]);
  const [month, setMonth] = useState(nowKey());
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [table, setTable] = useState({ loading: true, error: '', items: [], monthTotal: 0 });
  const [exporting, setExporting] = useState(false);
  const [topError, setTopError] = useState('');

  useEffect(() => {
    getSummary().then(setSummary).catch((e) => setTopError(errorMessage(e)));
    getMonthly(12).then(setMonthly).catch((e) => setTopError(errorMessage(e)));
  }, []);

  const params = useMemo(() => ({ month: month || undefined, status: status || undefined, search: search || undefined }), [month, status, search]);
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      getRegistrations(params)
        .then((d) => !cancelled && setTable({ loading: false, error: '', items: d.items, monthTotal: d.monthTotal }))
        .catch((e) => !cancelled && setTable({ loading: false, error: errorMessage(e), items: [], monthTotal: 0 }));
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [params]);

  const monthOptions = useMemo(() => {
    const keys = new Set([nowKey(), ...monthly.filter((m) => m.registrations > 0).map((m) => m.month)]);
    return [...keys].sort().reverse();
  }, [monthly]);

  const counts = summary?.statusCounts ?? { Active: 0, 'Follow-up': 0, Inactive: 0 };
  const statuses = counts.Inactive > 0 ? ['Active', 'Follow-up', 'Inactive'] : ['Active', 'Follow-up'];
  const total = summary?.totalPatients ?? 0;
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
  const donut = total ? (() => {
    let acc = 0;
    return `conic-gradient(${statuses.map((k) => { const from = acc; acc += (counts[k] / total) * 100; return `${STATUS_COLORS[k]} ${from}% ${acc}%`; }).join(', ')})`;
  })() : '#f0ecf8';

  const exportCsv = async () => {
    setExporting(true);
    try { await downloadRegistrationsCsv(params); } catch (e) { setTopError(errorMessage(e)); } finally { setExporting(false); }
  };

  const th = 'px-2 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-[#98a49d] border-b border-line';
  const td = 'px-2 py-3.5 text-xs border-b border-[#f0f3f1]';
  const select = 'rounded-lg border border-line bg-white px-3 py-2.5 text-xs';

  return (
    <>
      <section className="mb-[18px] flex flex-wrap items-start justify-between gap-3.5">
        <div><h1 className="m-0 mb-1.5 text-[25px] font-bold tracking-tight">Reports</h1><p className="m-0 text-muted">Clinic performance and patient activity reports.</p></div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-mint px-3 py-2 text-xs font-bold text-accent-mint-ink"><CheckCircle2 size={14} /> Doctor access only</span>
      </section>
      {topError && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{topError}</p>}

      <section aria-label="Clinic summary metrics" className="mb-[18px] grid grid-cols-3 gap-3.5 max-md:grid-cols-1">
        <Kpi label="Total patients" value={summary?.totalPatients} hint="Patients registered in this clinic" icon={Users} />
        <Kpi label="New patients this month" value={summary?.newThisMonth} hint="Based on registration dates" icon={Plus} />
        <Kpi label="Staff members" value={summary?.activeStaff} hint="Active receptionists and workers" icon={UserCog} />
      </section>

      <section aria-label="Patient analytics" className="mb-[18px] grid grid-cols-[minmax(0,2fr)_minmax(230px,1fr)] gap-3.5 max-md:grid-cols-1">
        <Card>
          <CardTitle right={<div className="flex gap-3.5 text-[10px] text-muted">{statuses.map((k) => <span key={k}><i className="mr-1.5 inline-block h-[9px] w-[9px] rounded-[3px]" style={{ background: STATUS_COLORS[k] }} />{k}</span>)}</div>}>
            <span>Patient status overview<span className="mt-1 block text-[11px] font-normal text-muted">Current patient records by status</span></span>
          </CardTitle>
          <div className="mt-5 grid gap-3.5">
            {statuses.map((k) => (
              <div key={k}>
                <div className="mb-1.5 flex justify-between text-[11px]"><span>{k} patients</span><b>{counts[k]}</b></div>
                <div className="h-[11px] overflow-hidden rounded-full bg-lavender-2"><div className="h-full rounded-full" style={{ width: `${pct(counts[k])}%`, background: STATUS_COLORS[k] }} /></div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="m-0 mb-1 text-base font-bold">Patient mix</h2><p className="m-0 text-[11px] text-muted">Based on current patient status</p>
          <div className="flex items-center justify-center gap-[18px] py-4">
            <div className="grid h-[112px] w-[112px] place-items-center rounded-full" style={{ background: donut }} role="img" aria-label={`${total} patients by status`}>
              <div className="grid h-[76px] w-[76px] place-items-center rounded-full bg-white text-center text-xl font-bold">{summary ? total : '—'}<small className="-mt-3 block text-[9px] font-medium text-muted">Patients</small></div>
            </div>
            <div className="grid gap-2 text-[11px]">
              {statuses.map((k) => <span key={k} className="flex items-center gap-1.5"><i className="inline-block h-[9px] w-[9px] rounded-[3px]" style={{ background: STATUS_COLORS[k] }} />{k} {pct(counts[k])}%</span>)}
            </div>
          </div>
        </Card>
      </section>

      <Card>
        <CardTitle right={
          <button onClick={exportCsv} disabled={exporting || !table.items.length}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-primary px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-primary-container disabled:opacity-60">
            <Download size={14} /> {exporting ? 'Exporting…' : 'Export patient list'}</button>}>
          <span>Patient report<span className="mt-1 block max-w-[560px] text-xs font-normal text-muted">Review registered patients and their basic registration information. Detailed medical information remains available only through authorized patient records.</span></span>
        </CardTitle>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-line py-3.5">
          <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-[11px] text-muted" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or ID..." aria-label="Search patients"
              className="w-[min(100%,300px)] rounded-lg border border-line bg-white py-2.5 pl-9 pr-3 text-xs max-sm:w-full" /></div>
          <label className="flex items-center gap-2 text-[11px] font-semibold text-muted">Registration month
            <select value={month} onChange={(e) => setMonth(e.target.value)} className={select} aria-label="Filter patients by registration month">
              <option value="">All months</option>
              {monthOptions.map((k) => <option key={k} value={k}>{monthLabel(k)}</option>)}
            </select></label>
          <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
            {[['', `All (${summary?.totalPatients ?? 0})`], ['Active', 'Active'], ['Follow-up', 'Follow-up'], ...(counts.Inactive > 0 ? [['Inactive', 'Inactive']] : [])].map(([v, l]) => (
              <button key={l} onClick={() => setStatus(v)} aria-pressed={status === v}
                className={`cursor-pointer rounded-full border-0 px-3 py-2 text-[11px] font-bold ${status === v ? 'bg-lavender-3 text-primary' : 'bg-[#f1f0f6] text-[#617168] hover:bg-lavender-2'}`}>{l}</button>))}
          </div>
        </div>

        {table.loading ? <Empty title="Loading report…" />
          : table.error ? <Empty title="Could not load the report">{table.error}</Empty>
          : !table.items.length ? <Empty title="No patients match your current search or filter." />
          : (
            <div className="overflow-auto">
              <table className="w-full min-w-[600px] border-collapse">
                <thead><tr><th className={th}>Patient ID</th><th className={th}>Patient</th><th className={th}>Registered</th><th className={th}>Status</th><th className={`${th} text-right`}>Record</th></tr></thead>
                <tbody>{table.items.map((p) => (
                  <tr key={p.id}>
                    <td className={td}><span className="font-mono text-[11px]">{p.patientCode}</span></td>
                    <td className={td}><b>{p.fullName}</b><div className="mt-0.5 text-[11px] text-muted">{p.age ?? '—'} yrs · {p.gender ?? '—'}</div></td>
                    <td className={td}>{formatDate(p.registrationDate)}</td>
                    <td className={td}><span className={`inline-block rounded-full px-2 py-1 text-[10px] font-bold ${p.status === 'Follow-up' ? 'bg-[#fff4df] text-[#94610b]' : p.status === 'Inactive' ? 'bg-[#eee] text-[#666]' : 'bg-lavender-2 text-primary'}`}>{p.status}</span></td>
                    <td className={`${td} text-right`}><button onClick={() => navigate(`/patients/${p.id}`)} className="cursor-pointer border-0 bg-transparent text-[11px] font-bold text-primary">View record →</button></td>
                  </tr>))}</tbody>
              </table>
            </div>
          )}

        <div className="mt-3.5 flex flex-wrap justify-between gap-2.5">
          <span className="text-[11px] text-muted">Showing {table.items.length} of {summary?.totalPatients ?? table.items.length} registered patients</span>
          <strong className="text-xs text-primary">{table.monthTotal} {table.monthTotal === 1 ? 'patient' : 'patients'} registered in {month ? monthLabel(month) : 'all months'}</strong>
          <span className="text-[11px] text-muted">Basic registration information only</span>
        </div>
        <p className="mb-0 mt-3.5 text-[10px] leading-relaxed text-[#8b9890]">Reports are visible to doctors only. Receptionists and workers cannot access this page.</p>
      </Card>
    </>
  );
}
