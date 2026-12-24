import { useEffect, useState } from 'react';
import { Check, Building2, Pencil, UserRound } from 'lucide-react';
import { letterheadLines, segments } from '../patients/certificate.js';
import { Button, Card, CardTitle, PageHead } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { getClinic, updateClinic, updateMyName } from './settingsApi.js';

const input = 'h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-[13px] placeholder:text-[#a5a3b5] disabled:bg-[#f3f1f8] disabled:text-muted';
const ROLE = { doctor: 'Doctor', receptionist: 'Receptionist', worker: 'Worker', super_admin: 'Super admin' };

function Field({ label, hint, children, className = '' }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label className="text-[13px] font-semibold text-ink">{label}{hint && <span className="ml-1.5 font-normal text-[#4a4662]">{hint}</span>}</label>
      {children}
    </div>
  );
}
const Note = ({ ok, children }) => children ? (
  <p role="status" className={`m-0 rounded-lg border px-3 py-2 text-xs ${ok ? 'border-[#bfe5d2] bg-[#effaf4] text-[#18794e]' : 'border-[#f1c3c3] bg-[#fdf0f0] text-[#a32121]'}`}>{children}</p>
) : null;
const Title = ({ icon: Icon, children }) => (
  <span className="inline-flex items-center gap-2.5">
    <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-lavender text-primary"><Icon size={16} /></span>
    <span className="text-[16px] font-bold text-ink">{children}</span>
  </span>
);

// One label/value line of a details list.
const Row = ({ label, children, empty }) => (
  <div className="grid grid-cols-[160px_1fr] items-start gap-4 border-b border-[#efedf7] py-3 last:border-b-0 max-sm:grid-cols-1 max-sm:gap-1">
    <dt className="text-[14px] font-semibold text-[#2a2640]">{label}</dt>
    <dd className={`m-0 text-[14px] ${empty ? 'italic text-[#6b6880]' : 'text-ink'}`}>{children}</dd>
  </div>
);

function ClinicCard({ canEdit, onRenamed }) {
  const [saved, setSaved] = useState(null);   // what is stored
  const [form, setForm] = useState(null);     // what is being edited
  const [editing, setEditing] = useState(false);
  const [clinicId, setClinicId] = useState(null);
  const [msg, setMsg] = useState({ ok: false, text: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const pick = (c) => ({ name: c.name ?? '', phone: c.phone ?? '', email: c.email ?? '', address: c.address ?? '', letterhead: c.letterhead ?? '' });

  useEffect(() => {
    getClinic().then((c) => { setClinicId(c.id); setSaved(pick(c)); })
      .catch((e) => setMsg({ ok: false, text: errorMessage(e) }));
  }, []);

  const startEdit = () => { setForm(saved); setMsg({ ok: false, text: '' }); setEditing(true); };

  const submit = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setMsg({ ok: false, text: 'Enter the clinic name (at least 2 letters).' });
    setBusy(true); setMsg({ ok: false, text: '' });
    try {
      const c = await updateClinic(clinicId, { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim(), address: form.address.trim(), letterhead: form.letterhead.trim() });
      setSaved(pick(c)); onRenamed(c.name); setEditing(false);
      setMsg({ ok: true, text: 'Clinic details saved.' });
    } catch (err) { setMsg({ ok: false, text: errorMessage(err) }); } finally { setBusy(false); }
  };

  return (
    <Card>
      <CardTitle right={canEdit && saved && !editing && <Button variant="secondary" onClick={startEdit}><Pencil size={13} /> Edit details</Button>}>
        <Title icon={Building2}>Clinic details</Title>
      </CardTitle>
      {!saved ? <p className="text-xs text-muted">{msg.text || 'Loading…'}</p> : !editing ? (
        <>
          <dl className="m-0">
            <Row label="Clinic name"><span className="font-semibold">{saved.name}</span></Row>
            <Row label="Phone" empty={!saved.phone}>{saved.phone || 'Not added'}</Row>
            <Row label="Email" empty={!saved.email}>{saved.email || 'Not added'}</Row>
            <Row label="Address" empty={!saved.address}><span className="whitespace-pre-wrap">{saved.address || 'Not added'}</span></Row>
            <Row label="Letterhead" empty={!saved.letterhead}>
              {saved.letterhead ? letterheadLines(saved.letterhead).map((l, i) => (
                <div key={i}>{segments(l).map((p, j) => (p.bold ? <b key={j}>{p.text}</b> : <span key={j}>{p.text}</span>))}</div>
              )) : 'Not added'}
            </Row>
          </dl>
          {msg.text && <div className="mt-3"><Note ok={msg.ok}>{msg.text}</Note></div>}
          {!canEdit && <p className="mb-0 mt-3 text-xs text-muted">Only the doctor can change clinic details.</p>}
        </>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Clinic name"><input className={input} value={form.name} onChange={set('name')} maxLength={120} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
            <Field label="Phone" hint="Optional"><input className={input} value={form.phone} onChange={set('phone')} maxLength={30} /></Field>
            <Field label="Email" hint="Optional"><input type="email" className={input} value={form.email} onChange={set('email')} maxLength={200} /></Field>
          </div>
          <Field label="Address" hint="Optional"><textarea rows={3} className={`${input} h-auto py-2.5`} value={form.address} onChange={set('address')} maxLength={300} /></Field>
          <Field label="Letterhead (printed under the clinic name)" hint="One line per row. **double stars** make text bold"><textarea rows={4} className={`${input} h-auto py-2.5`} value={form.letterhead} onChange={set('letterhead')} maxLength={1000} placeholder={'**Dr. NAME, B.S.M.S.**\nQualification line'} /></Field>
          <Note ok={msg.ok}>{msg.text}</Note>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}><Check size={14} /> {busy ? 'Saving…' : 'Save changes'}</Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function AccountCard({ user, onNameSaved }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.fullName);
  const [msg, setMsg] = useState({ ok: false, text: '' });
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return setMsg({ ok: false, text: 'Enter your name (at least 2 letters).' });
    setBusy(true); setMsg({ ok: false, text: '' });
    try {
      const p = await updateMyName(name.trim());
      onNameSaved(p.fullName); setName(p.fullName); setEditing(false); setMsg({ ok: true, text: 'Name updated.' });
    } catch (err) { setMsg({ ok: false, text: errorMessage(err) }); } finally { setBusy(false); }
  };

  return (
    <Card>
      <CardTitle right={!editing && <Button variant="secondary" onClick={() => { setName(user.fullName); setMsg({ ok: false, text: '' }); setEditing(true); }}><Pencil size={13} /> Edit name</Button>}>
        <Title icon={UserRound}>My account</Title>
      </CardTitle>
      <div className="mb-2 flex items-center gap-3.5 rounded-[10px] bg-[#f7f6fc] px-4 py-3.5">
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-[16px] font-bold uppercase text-white">{(user.fullName || '?').trim().charAt(0)}</span>
        <div className="min-w-0">
          <p className="m-0 truncate text-[15px] font-semibold text-ink">{user.fullName}</p>
          <p className="m-0 truncate text-[13px] text-[#3f3b57]">{user.email}</p>
        </div>
        <span className="ml-auto rounded-full border border-[#d6d1ee] bg-white px-3 py-1 text-[12px] font-semibold text-primary">{ROLE[user.role] ?? user.role}</span>
      </div>
      <dl className="m-0">
        <Row label="Name">{editing
          ? <form onSubmit={save} className="flex flex-wrap items-center gap-2">
              <input className={`${input} max-w-[320px]`} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus aria-label="Your name" />
              <Button type="submit" disabled={busy}><Check size={14} /> {busy ? 'Saving…' : 'Save'}</Button>
              <Button type="button" variant="secondary" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
            </form>
          : <span className="font-semibold">{user.fullName}</span>}</Row>
      </dl>
      {msg.text && <div className="mt-3"><Note ok={msg.ok}>{msg.text}</Note></div>}
    </Card>
  );
}

export default function SettingsPage() {
  const { user, isDoctor, setClinicName, setUserName } = useAuth();
  return (
    <>
      <PageHead title="Settings" subtitle="Your clinic details and account." />
      <div className="grid max-w-[820px] gap-5">
        <ClinicCard canEdit={isDoctor} onRenamed={setClinicName} />
        <AccountCard user={user} onNameSaved={setUserName} />
      </div>
    </>
  );
}
