import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, Plus, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { errorMessage } from '../../services/api.js';
import { useAiPanel } from './AiPanelContext.jsx';
import { getAiStatus, getSessionMessages, sendChat } from './aiApi.js';
import MessageText from './MessageText.jsx';

const GREETING = "Hello Doctor! I am your Homeopathy Reference Assistant. Ask me questions about the clinic's approved reference document. I will show the document name and page references when relevant.";
const QUICK = [
  ['What does the document explain?', 'What does the reference document explain about homeopathy?'],
  ['Summarise main principles', 'Summarise the main principles in the reference document.'],
  ['Find a topic in the PDF', 'Where can I find information about Aconitum in the PDF?'],
];
const pages = (s) => (s.pageStart === s.pageEnd ? `p. ${s.pageStart}` : `pp. ${s.pageStart}–${s.pageEnd}`);

function Sources({ sources }) {
  const [openIdx, setOpenIdx] = useState(null);
  if (!sources?.length) return null;
  return (
    <div className="mt-2.5 border-t border-[#e0dcf0] pt-2">
      <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-muted">Sources</div>
      <div className="flex flex-wrap gap-1.5">
        {sources.map((s, i) => (
          <button key={i} type="button" onClick={() => setOpenIdx(openIdx === i ? null : i)} aria-expanded={openIdx === i}
            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-[#dcd8ee] bg-white px-2 py-1.5 text-[10px] text-[#4a3f9e] hover:bg-lavender">
            <FileText size={11} /><span className="truncate">{s.document} · {pages(s)}</span>
          </button>
        ))}
      </div>
      {openIdx !== null && <blockquote className="mx-0 mb-0 mt-2 border-l-2 border-primary-container bg-white px-2.5 py-2 text-[10px] italic leading-relaxed text-muted">{sources[openIdx].excerpt}</blockquote>}
    </div>
  );
}

function Bubble({ m }) {
  if (m.role === 'user') return <div className="ml-auto max-w-[88%] rounded-[11px_4px_11px_11px] bg-primary px-3 py-2.5 text-[11px] leading-relaxed text-white">{m.content}</div>;
  return (
    <div className="flex items-end gap-2">
      <div className="mb-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender-2 text-primary"><Sparkles size={12} /></div>
      <div className="max-w-[88%] rounded-[4px_11px_11px_11px] border border-[#e4e0f3] bg-lavender px-3 py-2.5 text-[11px] leading-relaxed">
        <MessageText text={m.content} /><Sources sources={m.sources} />
      </div>
    </div>
  );
}

export default function AiPanel() {
  const { user } = useAuth();
  const { open, close } = useAiPanel();
  const storageKey = `ai_session_${user.id}`;            // per-user: one doctor's chat is never shown to another
  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState(() => sessionStorage.getItem(storageKey));
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const loaded = useRef(false);

  // Load status + restore the current chat the first time the panel opens.
  useEffect(() => {
    if (!open || loaded.current) return;
    loaded.current = true;
    getAiStatus().then(setStatus).catch(() => {});
    if (sessionId) getSessionMessages(sessionId).then(setMessages).catch(() => { sessionStorage.removeItem(storageKey); setSessionId(null); });
  }, [open, sessionId, storageKey]);

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, sending]);
  useEffect(() => { if (!open) return undefined; const k = (e) => e.key === 'Escape' && close(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, close]);

  const send = useCallback(async (text) => {
    const message = (text ?? input).trim();
    if (!message || sending) return;
    setInput(''); setError(''); setSending(true);
    setMessages((m) => [...m, { id: `tmp-${Date.now()}`, role: 'user', content: message }]);
    try {
      const r = await sendChat({ message, sessionId: sessionId ?? undefined });
      if (!sessionId) { setSessionId(r.sessionId); sessionStorage.setItem(storageKey, r.sessionId); }
      setMessages((m) => [...m, r.message]);
    } catch (e) { setError(errorMessage(e)); }
    finally { setSending(false); }
  }, [input, sending, sessionId, storageKey]);

  const newChat = () => { sessionStorage.removeItem(storageKey); setSessionId(null); setMessages([]); setError(''); setInput(''); inputRef.current?.focus(); };

  return (
    <aside aria-label="AI Assistant" aria-hidden={!open} inert={!open ? '' : undefined}
      className={`fixed bottom-5 right-5 z-40 flex h-[min(580px,calc(100vh-110px))] w-[min(380px,calc(100vw-40px))] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_55px_#24145b33] transition-all duration-200 ${open ? 'translate-y-0 scale-100 opacity-100' : 'pointer-events-none translate-y-4 scale-95 opacity-0'}`}>
      <header className="flex min-h-[58px] items-center justify-between gap-2 border-b border-line px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-lavender-2 text-primary"><Sparkles size={16} /></div>
          <div className="min-w-0">
            <b className="block truncate text-xs">Homeopathy Reference Assistant</b>
            <small className="text-[9px] text-muted"><span className="mr-1 inline-block h-[7px] w-[7px] rounded-full bg-[#22a06b]" />Ready to help · Reference-based answers</small>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button onClick={newChat} className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-white px-2 py-1.5 text-[10px] font-semibold text-primary hover:bg-lavender"><Plus size={11} /> New chat</button>
          <button onClick={close} aria-label="Close AI Assistant" className="grid h-[30px] w-[30px] cursor-pointer place-items-center rounded-lg border border-line bg-white text-ink hover:bg-lavender"><X size={16} /></button>
        </div>
      </header>

      {status && (
        <div className="border-b border-line bg-lavender px-3.5 py-2 text-[10px] leading-relaxed text-muted">
          {status.ready
            ? <><b className="text-ink">Knowledge source:</b> {status.document.name} · {status.document.pages} pages</>
            : <>No reference document has been added for this clinic yet.</>}
          {status.ready && !status.aiConfigured && <div className="mt-0.5 text-[#9a6815]">AI answers are not switched on yet. Matching passages from the document are shown instead.</div>}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-gradient-to-b from-[#fdfbff] to-white px-3 py-3.5" aria-live="polite">
        <div className="flex items-end gap-2">
          <div className="mb-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender-2 text-primary"><Sparkles size={12} /></div>
          <div className="max-w-[88%] rounded-[4px_11px_11px_11px] border border-[#e4e0f3] bg-lavender px-3 py-2.5 text-[11px] leading-relaxed">{GREETING}</div>
        </div>
        {!messages.length && (
          <div className="ml-[30px] flex flex-wrap gap-1.5">
            {QUICK.map(([label, q]) => <button key={label} onClick={() => send(q)} disabled={sending} className="cursor-pointer rounded-full border border-[#dcd8ee] bg-white px-2 py-1.5 text-[9px] text-[#4a3f9e] hover:bg-lavender">{label}</button>)}
          </div>
        )}
        {messages.map((m) => <Bubble key={m.id} m={m} />)}
        {sending && (
          <div className="flex items-end gap-2"><div className="mb-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender-2 text-primary"><Sparkles size={12} /></div>
            <div className="rounded-[4px_11px_11px_11px] border border-[#e4e0f3] bg-lavender px-3 py-2.5 text-[11px] text-muted">Searching the reference document…</div></div>
        )}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{error}</p>}
        <div ref={endRef} />
      </div>

      <footer className="border-t border-line bg-white px-2.5 pb-2 pt-2.5">
        <div className="flex items-end gap-1.5 rounded-[10px] border border-line p-1.5">
          <textarea ref={inputRef} rows={1} value={input} maxLength={2000} onChange={(e) => setInput(e.target.value)} disabled={sending}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask a question about the reference document..." aria-label="Your question"
            className="max-h-[110px] min-h-[34px] flex-1 resize-none border-0 bg-transparent p-[7px] text-[11px] outline-none focus:!shadow-none" />
          <button onClick={() => send()} disabled={sending || !input.trim()} aria-label="Send message"
            className="grid h-[33px] w-[33px] cursor-pointer place-items-center rounded-lg border-0 bg-primary text-white hover:bg-primary-container disabled:opacity-50"><Send size={14} /></button>
        </div>
        <p className="mx-0.5 mb-0 mt-1.5 text-[9px] leading-snug text-[#8b8a99]">Enter to send · Shift + Enter for a new line. Reference only: not a diagnosis, prescription or dosage advice.</p>
      </footer>
    </aside>
  );
}
