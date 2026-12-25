import { useState } from 'react';
import { ShoppingBag, CheckCircle2 } from 'lucide-react';
import { Modal, Button } from '../../components/ui.jsx';
import { api, errorMessage } from '../../services/api.js';
import { useAuth } from '../auth/AuthContext.jsx';

const input = 'h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-[13px] placeholder:text-[#a5a3b5]';
const Field = ({ label, required, children, wide }) => (
  <label className={`flex flex-col gap-1.5 ${wide ? 'col-span-2 max-sm:col-span-1' : ''}`}>
    <span className="text-xs font-semibold text-ink">{label}{required && <span className="text-[#b42318]"> *</span>}</span>
    {children}
  </label>
);

// "Buy Clinq": the person leaves their contact details; we receive them by email and call back.
export default function BuyModal({ supportEmail, onClose }) {
  const { user } = useAuth();
  const [f, setF] = useState({ name: user?.fullName ?? '', phone: '', email: user?.email ?? '', clinicName: user?.clinicName ?? '', city: '', doctors: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api.post('/demo/buy', { ...f, doctors: f.doctors || undefined });
      setSent(true);
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  if (sent) return (
    <Modal title="Thank you!" icon={CheckCircle2} onClose={onClose} width={460}>
      <p className="m-0 text-[14px] leading-relaxed text-ink">Our team will contact you soon.</p>
      {supportEmail && <p className="m-0 mt-2 text-[13px] text-muted">For support, email <a href={`mailto:${supportEmail}`} className="font-semibold text-primary">{supportEmail}</a></p>}
      <div className="mt-5 flex justify-end"><Button onClick={onClose}>Close</Button></div>
    </Modal>
  );

  return (
    <Modal title="Buy Clinq" subtitle="Share your details and our team will contact you." icon={ShoppingBag} onClose={onClose} width={560}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <Field label="Your name" required><input className={input} value={f.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" /></Field>
        <Field label="Mobile number" required><input className={input} value={f.phone} onChange={set('phone')} required type="tel" placeholder="+91 98765 43210" maxLength={20} autoComplete="tel" /></Field>
        <Field label="Email" required wide><input className={input} value={f.email} onChange={set('email')} required type="email" maxLength={200} autoComplete="email" /></Field>
        <Field label="Clinic name"><input className={input} value={f.clinicName} onChange={set('clinicName')} maxLength={120} /></Field>
        <Field label="City"><input className={input} value={f.city} onChange={set('city')} maxLength={80} /></Field>
        <Field label="Number of doctors"><input className={input} value={f.doctors} onChange={set('doctors')} type="number" min={1} max={500} placeholder="1" /></Field>
        <Field label="Message" wide>
          <textarea className={`${input} h-24 resize-none py-2.5`} value={f.message} onChange={set('message')} maxLength={1000} placeholder="Anything you would like us to know" />
        </Field>
        {error && <p role="alert" className="col-span-2 m-0 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 max-sm:col-span-1">{error}</p>}
        <div className="col-span-2 flex justify-end gap-2 max-sm:col-span-1">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send'}</Button>
        </div>
      </form>
    </Modal>
  );
}
