import { useEffect } from 'react';
import { X } from 'lucide-react';

export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((x) => x[0] ?? '').join('').toUpperCase() || 'PT';

export const formatDate = (iso) =>
  iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export function Avatar({ name, size = 32 }) {
  return (
    <div style={{ width: size, height: size, fontSize: size > 40 ? 15 : 10 }}
      className="grid shrink-0 place-items-center rounded-full bg-lavender-3 font-bold text-primary">{initials(name)}</div>
  );
}

export function StatusPill({ status }) {
  const follow = status === 'Follow-up';
  const inactive = status === 'Inactive';
  return (
    <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${follow ? 'bg-[#fff4df] text-[#9a6815]' : inactive ? 'bg-[#eee] text-[#666]' : 'bg-lavender-2 text-primary'}`}>
      {status}
    </span>
  );
}

export const Card = ({ className = '', children }) => (
  <div className={`min-w-0 rounded-[13px] border border-line bg-white p-[18px] shadow-card max-sm:p-3.5 ${className}`}>{children}</div>
);

export const CardTitle = ({ children, right }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="m-0 text-base font-bold">{children}</h2>{right}</div>
);

const btn = 'inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-xs font-semibold disabled:opacity-60';
export const Button = ({ variant = 'primary', className = '', ...p }) => (
  <button {...p} className={`${btn} ${variant === 'primary' ? 'border-0 bg-primary text-white hover:bg-primary-container' : 'border border-line bg-white text-primary hover:bg-lavender'} ${className}`} />
);

export const PageHead = ({ title, subtitle, right }) => (
  <section className="mb-6 flex items-start justify-between gap-5 max-sm:mb-4 max-sm:flex-col max-sm:gap-3">
    <div><h1 className="m-0 text-[25px] font-bold tracking-tight max-sm:text-[21px]">{title}</h1>{subtitle && <p className="mt-2 text-muted max-sm:mt-1 max-sm:text-[13px]">{subtitle}</p>}</div>
    {right}
  </section>
);

export function Modal({ title, subtitle, icon: Icon, onClose, footer, width = 720, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#1b1840]/55 p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} style={{ width: `min(${width}px, 100%)` }}
        className="modal-card flex max-h-[94vh] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_70px_#1b184055]">
        <div className="flex items-center gap-3.5 border-b border-line bg-gradient-to-r from-lavender to-white px-6 py-[18px]">
          {Icon && <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-white shadow-[0_6px_14px_#2a14b440]"><Icon size={21} /></div>}
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-lg font-bold tracking-tight">{title}</h2>
            {subtitle && <p className="m-0 mt-0.5 truncate text-xs text-muted">{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-line bg-white text-muted hover:bg-lavender-2 hover:text-ink"><X size={17} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex items-center justify-between gap-3 border-t border-line bg-[#faf8ff] px-6 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export const Empty = ({ title, children }) => (
  <div className="px-5 py-10 text-center text-muted"><strong className="my-2 block text-ink">{title}</strong>{children}</div>
);

export function ConfirmDialog({ title, children, confirmLabel = 'Delete', busy, error, onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel}>
      <div className="text-[13px] leading-relaxed text-ink">{children}</div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      <div className="mt-[18px] flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <button type="button" onClick={onConfirm} disabled={busy}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-red-700 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60">
          {busy ? 'Deleting…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
