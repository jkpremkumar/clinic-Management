import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Logo from '../../components/Logo.jsx';
import { api } from '../../services/api.js';
import BuyModal from './BuyModal.jsx';

// Shown at the top of every page for a free demo account: what is left, and how to buy Clinq.
export default function DemoBanner() {
  const { pathname } = useLocation();
  const [s, setS] = useState(null);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    const load = () => api.get('/demo/status').then(({ data }) => setS(data)).catch(() => {});
    load();
    window.addEventListener('demo:refresh', load);
    return () => window.removeEventListener('demo:refresh', load);
  }, [pathname]);

  if (s?.plan !== 'demo') return null;
  const chip = (label, { used, max }) => (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-1 font-semibold ${used >= max ? 'bg-[#fdecec] text-[#b42318]' : 'bg-white text-primary'}`}>
      {label} {used}/{max}
    </span>
  );
  return (
    <div className="print:hidden flex flex-wrap items-center gap-2 border-b border-[#dcd7fb] bg-lavender px-8 py-2.5 text-xs text-ink max-sm:gap-x-1.5 max-sm:px-3 max-sm:py-2" role="status">
      <Logo size={18} />
      <b className="text-primary">Free demo</b>
      <span className="text-muted">· {s.daysLeft} {s.daysLeft === 1 ? 'day' : 'days'} left</span>
      <span className="ml-1 flex flex-wrap gap-1.5 max-sm:order-last max-sm:ml-0 max-sm:w-full max-sm:gap-1 max-sm:[&>span]:px-2 max-sm:[&>span]:py-0.5 max-sm:[&>span]:text-[11px]">
        {chip('Patients', s.patients)}{chip('PDFs', s.books)}{chip('AI questions', s.aiQuestions)}
      </span>
      <button type="button" onClick={() => setBuying(true)} className="ml-auto cursor-pointer rounded-lg border-0 bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90">Buy Clinq</button>
      {buying && <BuyModal supportEmail={s.supportEmail} onClose={() => setBuying(false)} />}
    </div>
  );
}
