import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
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
    <div className="print:hidden flex flex-wrap items-center gap-2 border-b border-[#dcd7fb] bg-lavender px-8 py-2.5 text-xs text-ink max-sm:px-4" role="status">
      <Sparkles size={14} className="text-primary" />
      <b className="text-primary">Free demo</b>
      <span className="text-muted">· {s.daysLeft} {s.daysLeft === 1 ? 'day' : 'days'} left</span>
      <span className="ml-1 flex flex-wrap gap-1.5">
        {chip('Patients', s.patients)}{chip('PDFs', s.books)}{chip('AI questions', s.aiQuestions)}
      </span>
      <button type="button" onClick={() => setBuying(true)} className="ml-auto cursor-pointer rounded-lg border-0 bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90">Buy Clinq</button>
      {buying && <BuyModal onClose={() => setBuying(false)} />}
    </div>
  );
}
