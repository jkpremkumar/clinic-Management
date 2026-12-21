import { Flower2 } from 'lucide-react';

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen place-items-center bg-page px-4">
      <div className="w-full max-w-[400px] rounded-2xl border border-line bg-white p-8 shadow-card">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary-container text-white"><Flower2 size={24} /></div>
          <div><b className="block text-lg tracking-tight">ClinicCare</b><small className="text-muted">Homeopathy clinic</small></div>
        </div>
        <h1 className="m-0 text-xl font-bold">{title}</h1>
        {subtitle && <p className="mb-5 mt-1.5 text-[13px] text-muted">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}

export const inputCls = 'w-full rounded-lg border border-line bg-white px-3 py-2.5 text-[13px]';
export const btnCls = 'w-full cursor-pointer rounded-lg bg-primary px-4 py-2.5 text-[13px] font-bold text-white hover:bg-primary-container disabled:opacity-60';
export const Field = ({ label, error, children }) => (
  <label className="mb-3.5 block"><span className="mb-1.5 block text-[11px] font-semibold text-muted">{label}</span>{children}
    {error && <span className="mt-1 block text-[11px] text-red-700">{error}</span>}</label>
);
