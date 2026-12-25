import { forwardRef, useState } from 'react';
import { Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import Logo from '../../components/Logo.jsx';
import ClinicIllustration from './ClinicIllustration.jsx';

// Split-screen frame for every sign-in page: brand panel on the left (tablet and desktop), form card on the right.
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="relative grid min-h-screen bg-[#163a66] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* quiet texture across the whole page: a fine dot grid, no gradients */}
      <div aria-hidden className="absolute inset-0 opacity-[.13] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />
      <BrandPanel />
      <main className="relative flex min-h-screen flex-col px-5 py-8 sm:px-10 md:min-h-0">
        <div className="mb-8 flex items-center gap-2.5 md:hidden">
          <Logo size={36} /><b className="text-[20px] tracking-tight text-white">Clinq</b>
        </div>
        <div className="m-auto w-full max-w-[420px]">
          <div className="rounded-2xl border border-white/10 bg-white p-8 shadow-[0_2px_4px_#0a1f3a26,0_24px_48px_#0a1f3a59] max-sm:p-6">
            <h1 className="m-0 text-[24px] font-bold tracking-tight text-ink">{title}</h1>
            {subtitle && <p className="mb-6 mt-1.5 text-[14px] leading-relaxed text-muted">{subtitle}</p>}
            {children}
          </div>
          <p className="mt-6 text-center text-[12px] text-[#b3c8e6]">© {new Date().getFullYear()} Clinq · Patient data stays private to your clinic.</p>
        </div>
      </main>
    </div>
  );
}

function BrandPanel() {
  return (
    <aside className="relative hidden overflow-hidden text-white md:flex md:flex-col">
      <div className="relative flex items-center gap-3 px-8 pt-10 lg:px-12">
        <span className="rounded-[10px] ring-1 ring-white/25"><Logo size={40} /></span>
        <b className="text-[22px] tracking-tight">Clinq</b>
      </div>
      <div className="relative flex flex-1 items-center justify-center px-8 py-8 lg:px-12">
        <ClinicIllustration className="w-full max-w-[460px]" />
      </div>
      <div className="relative px-8 pb-10 lg:px-12 lg:pb-12">
        <h2 className="m-0 max-w-[460px] text-[22px] font-bold lg:text-[28px] leading-[1.2] tracking-tight">Every patient, visit and case note in one calm place.</h2>
        <p className="mb-0 mt-3 max-w-[440px] text-[15px] leading-relaxed text-[#c9d7ea]">Register patients, record visits, print case records and look things up in your own reference books.</p>
      </div>
    </aside>
  );
}

const fieldBase = 'h-11 w-full rounded-lg border bg-white px-3.5 text-[14px] text-ink transition-colors placeholder:text-[#a5a3b5] focus:!border-[#2a5a94] focus:!shadow-[0_0_0_3px_#2a5a9422] max-sm:text-[16px]';
export const inputCls = `${fieldBase} border-[#d9dce6]`;
const invalidCls = `${fieldBase} border-[#e5484d] bg-[#fffafa]`;

/** Label, input and its error message. Pass `id` so the label and the error are tied to the input. */
export const Field = ({ label, error, children, right, id }) => (
  <div className="mb-4">
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-[13px] font-semibold text-[#3d3b4d]">{label}</label>{right}
    </div>
    {children}
    {error && <p id={id && `${id}-error`} className="mb-0 mt-1.5 flex items-center gap-1 text-[12px] text-[#c62a2f]"><AlertCircle size={13} />{error}</p>}
  </div>
);

/** A text input that turns red when invalid. */
export const TextInput = forwardRef(({ id, invalid, ...p }, ref) => (
  <input ref={ref} id={id} aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : undefined}
    className={invalid ? invalidCls : inputCls} {...p} />
));

/** Password input with a show/hide button. */
export const PasswordInput = forwardRef(function PasswordInput({ id, invalid, ...p }, ref) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input ref={ref} id={id} type={show ? 'text' : 'password'} aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : undefined}
        className={`${invalid ? invalidCls : inputCls} pr-11`} {...p} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}
        className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-[#6b6880] hover:bg-[#f2f3f7] hover:text-ink">
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
});

export const btnCls = 'inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-0 bg-[#173d6c] px-4 text-[14px] font-semibold text-white shadow-[0_1px_2px_#163a6640] transition-colors hover:bg-[#0f2d52] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#173d6c] disabled:cursor-not-allowed disabled:opacity-70';

/** The main button: shows a spinner and `busyText` while working. */
export const SubmitButton = ({ busy, busyText, children }) => (
  <button type="submit" className={btnCls} disabled={busy} aria-busy={busy || undefined}>
    {busy ? <><Loader2 size={17} className="animate-spin motion-reduce:animate-none" />{busyText}</> : children}
  </button>
);

/** Error or notice box above a form. */
export const FormAlert = ({ tone = 'error', children }) => (
  <div role="alert" className={`mb-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed ${tone === 'error' ? 'border-[#f5c2c4] bg-[#fff5f5] text-[#a1262b]' : 'border-[#dcd7fb] bg-lavender text-ink'}`}>
    <AlertCircle size={16} className="mt-0.5 shrink-0" /><span>{children}</span>
  </div>
);
