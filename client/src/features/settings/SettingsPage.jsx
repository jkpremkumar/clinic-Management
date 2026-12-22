import { useEffect, useState } from 'react';
import { Check, Building2, Pencil } from 'lucide-react';
import { Button, Card, CardTitle, PageHead } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { getClinic, updateClinic, updateMyName } from './settingsApi.js';

const input = 'h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-[13px] placeholder:text-[#a5a3b5] disabled:bg-[#f3f1f8] disabled:text-muted';
const ROLE = { doctor: 'Doctor', receptionist: 'Receptionist', worker: 'Worker', super_admin: 'Super admin' };

function Field({ label, hint, children, className = '' }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label className="text-xs font-semibold text-[#3d3b4d]">{label}{hint && <span className="ml-1.5 font-normal text-muted">{hint}</span>}</label>
      {children}
    </div>
  );
}
const Note = ({ ok, children }) => children ? (
  <p role="status" className={`m-0 rounded-lg border px-3 py-2 text-xs ${ok ? 'border-[#bfe5d2] bg-[#effaf4] text-[#18794e]' : 'border-[#f1c3c3] bg-[#fdf0f0] text-[#a32121]'}`}>{children}</p>
) : null;
const Title = ({ icon: Icon, children }) => <span className="inline-flex items-center gap-2"><Icon size={17} className="text-primary" />{children}</span>;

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
          <dl className="m-0 grid grid-cols-[150px_1fr] gap-x-4 gap-y-2.5 text-[13px] max-sm:grid-cols-1">
            <dt className="text-muted">Clinic name</dt><dd className="m-0 font-semibold">{saved.name}</dd>
            <dt className="text-muted">Phone</dt><dd className="m-0">{saved.phone || '—'}</dd>
            <dt className="text-muted">Email</dt><dd className="m-0">{saved.email || '—'}</dd>
            <dt className="text-muted">Address</dt><dd className="m-0 whitespace-pre-wrap">{saved.address || '—'}</dd>
            <dt className="text-muted">Letterhead</dt><dd className="m-0 whitespace-pre-wrap">{saved.letterhead || '—'}</dd>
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
      <CardTitle right={!editing && <Button variant="secondary" onClick={() => { setName(user.fullName); setMsg({ ok: false, text: '' }); setEditing(true); }}><Pencil size={13} /> Edit name</Button>}>My account</CardTitle>
      <dl className="m-0 grid grid-cols-[150px_1fr] items-center gap-x-4 gap-y-2.5 text-[13px] max-sm:grid-cols-1">
        <dt className="text-muted">Name</dt>
        <dd className="m-0">{editing
          ? <form onSubmit={save} className="flex flex-wrap items-center gap-2">
              <input className={`${input} max-w-[320px]`} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus aria-label="Your name" />
              <Button type="submit" disabled={busy}><Check size={14} /> {busy ? 'Saving…' : 'Save'}</Button>
              <Button type="button" variant="secondary" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
            </form>
          : <span className="font-semibold">{user.fullName}</span>}</dd>
        <dt className="text-muted">Email</dt><dd className="m-0">{user.email}</dd>
        <dt className="text-muted">Role</dt><dd className="m-0">{ROLE[user.role] ?? user.role}</dd>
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
