import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronUp, ChevronDown, X } from 'lucide-react';

// One date box. Its calendar picks a range: first click = start, second click = end
// (one click alone = that single day); nothing changes until Apply. Dates are 'YYYY-MM-DD' strings.
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const nice = (s, year = true) => `${+s.slice(8)} ${SHORT[+s.slice(5, 7) - 1]}${year ? ` ${s.slice(0, 4)}` : ''}`;
// "23 Dec 2026", "22 Dec – 24 Dec 2026", "28 Dec 2025 – 3 Jan 2026"
const rangeText = (f, t) => (!t || f === t ? nice(f) : `${nice(f, f.slice(0, 4) !== t.slice(0, 4))} – ${nice(t)}`);
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const monthOf = (s) => ({ y: +s.slice(0, 4), m: +s.slice(5, 7) - 1 });

export default function DateRangePicker({ from, to, max, onChange }) {
  const today = isoOf(new Date());
  const [open, setOpen] = useState(false);
  const [a, setA] = useState('');           // picked start (not applied yet)
  const [b, setB] = useState('');           // picked end (not applied yet)
  const [hover, setHover] = useState('');
  const [view, setView] = useState(() => monthOf(from || max || today));
  const box = useRef(null);

  const close = () => { setHover(''); setOpen(false); };   // closing without Apply changes nothing
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  });

  const toggle = () => { if (open) return close(); setView(monthOf(from || max || today)); setA(from); setB(to); setOpen(true); };
  const pick = (d) => {
    if (!a || b) { setA(d); setB(''); return; }
    if (d < a) { setB(a); setA(d); } else setB(d);
    setHover('');
  };
  const apply = () => { onChange(a, a ? (b || a) : ''); close(); };
  const step = (n) => setView(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  const first = new Date(view.y, view.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => new Date(view.y, view.m, 1 - offset + i));
  const choosing = a && !b;
  const [lo, hi] = choosing ? [a, hover || a].sort() : [a, b];
  const nextDisabled = max && isoOf(new Date(view.y, view.m + 1, 1)) > max;


  return (
    <div ref={box} className="relative">
      <div className={`flex items-center rounded-lg border text-xs transition-colors ${from ? 'border-primary bg-lavender' : 'border-line bg-white hover:border-[#c9c4e8]'}`}>
        <button type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} aria-label="Choose a date or a date range"
          className="flex cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent py-2 pl-3 pr-3 text-xs">
          <CalendarDays size={15} className={from ? 'text-primary' : 'text-muted'} />
          <span className={`whitespace-nowrap ${from ? 'font-semibold text-primary' : 'text-muted'}`}>{from ? rangeText(from, to) : 'Select dates'}</span>
          <ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''} ${from ? 'text-primary' : 'text-muted'}`} />
        </button>
        {from && (
          <button type="button" aria-label="Clear dates" onClick={() => { onChange('', ''); close(); }}
            className="mr-1.5 grid h-5 w-5 cursor-pointer place-items-center rounded-full border-0 bg-white text-primary hover:bg-primary hover:text-white"><X size={11} strokeWidth={3} /></button>
        )}
      </div>
      {open && (
        <div role="dialog" aria-label="Date range" className="absolute right-0 top-full z-30 mt-1.5 w-[248px] rounded-xl border border-line bg-white p-3 text-xs shadow-card">
          <div className="mb-2 flex items-center justify-between">
            <b className="text-[12px] text-ink">{MONTHS[view.m]}, {view.y}</b>
            <span className="flex gap-1">
              <button type="button" aria-label="Previous month" onClick={() => step(-1)} className="grid h-6 w-6 cursor-pointer place-items-center rounded border-0 bg-transparent hover:bg-lavender"><ChevronUp size={15} /></button>
              <button type="button" aria-label="Next month" disabled={nextDisabled} onClick={() => step(1)} className="grid h-6 w-6 cursor-pointer place-items-center rounded border-0 bg-transparent hover:bg-lavender disabled:cursor-default disabled:opacity-30"><ChevronDown size={15} /></button>
            </span>
          </div>
          <div className="grid grid-cols-7 text-center">
            {DAYS.map((d) => <span key={d} className="py-1 text-[11px] font-semibold text-ink">{d}</span>)}
            {cells.map((c) => {
              const d = isoOf(c);
              const out = c.getMonth() !== view.m;
              const disabled = max && d > max;
              const edge = d === lo || d === hi;
              const inside = lo && hi && d > lo && d < hi;
              return (
                <button key={d} type="button" disabled={disabled} onClick={() => pick(d)} onMouseEnter={() => choosing && setHover(d)}
                  className={`h-7 cursor-pointer border-0 text-[12px] disabled:cursor-default disabled:text-[#c9c7d4]
                    ${edge ? 'rounded bg-primary font-semibold text-white' : inside ? 'bg-[#dcd7fb] font-medium text-ink' : `rounded bg-transparent hover:bg-lavender ${out ? 'text-[#a5a3b3]' : 'text-ink'}`}
                    ${d === today && !edge ? 'outline outline-1 outline-line' : ''}`}>
                  {c.getDate()}
                </button>
              );
            })}
          </div>
          <p className="m-0 mt-2 text-center text-[11px] text-muted">{!a ? 'Pick a start date' : choosing ? 'Now pick the end date, or Apply for one day' : rangeText(a, b)}</p>
          <div className="mt-2 flex items-center gap-1">
            <button type="button" onClick={() => { setA(''); setB(''); }} className="cursor-pointer border-0 bg-transparent px-1 py-1 text-[12px] text-primary hover:underline">Clear</button>
            <button type="button" onClick={() => { setA(today); setB(today); setView(monthOf(today)); }} className="cursor-pointer border-0 bg-transparent px-1 py-1 text-[12px] text-primary hover:underline">Today</button>
            <button type="button" onClick={apply} className="ml-auto cursor-pointer rounded-md border-0 bg-primary px-3.5 py-1.5 text-[12px] font-semibold text-white hover:opacity-90">Apply</button>
          </div>
        </div>
      )}
    </div>
  );
}
