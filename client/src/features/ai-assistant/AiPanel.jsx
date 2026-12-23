import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Plus, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { errorMessage } from '../../services/api.js';
import { useAiPanel } from './AiPanelContext.jsx';
import { getAiStatus, getSessionMessages, sendChat } from './aiApi.js';
import MessageText from './MessageText.jsx';
import ReferenceBooks from './ReferenceBooks.jsx';

const GREETING = "Hello Doctor! I am your Homeopathy Reference Assistant. Ask me questions about the reference books your clinic has uploaded.";
const QUICK = [
  ['What does the document explain?', 'What does the reference document explain about homeopathy?'],
  ['Summarise main principles', 'Summarise the main principles in the reference document.'],
  ['Find a topic in the PDF', 'Where can I find information about Aconitum in the PDF?'],
];
function Bubble({ m }) {
  if (m.role === 'user') return <div className="ml-auto max-w-[88%] rounded-[11px_4px_11px_11px] bg-primary px-3 py-2.5 text-[14px] leading-relaxed text-white">{m.content}</div>;
  return (
    <div className="flex items-end gap-2">
      <div className="mb-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender-2 text-primary"><Sparkles size={12} /></div>
      <div className="max-w-[88%] rounded-[4px_11px_11px_11px] border border-[#e4e0f3] bg-lavender px-3 py-2.5 text-[14px] leading-relaxed">
        <MessageText text={m.content} />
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
  const [view, setView] = useState('chat');            // 'chat' | 'books'
  const refreshStatus = useCallback(() => getAiStatus().then(setStatus).catch(() => {}), []);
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
    finally { setSending(false); setTimeout(() => inputRef.current?.focus(), 0); }   // cursor stays in the box for the next question
  }, [input, sending, sessionId, storageKey]);

  const newChat = () => { sessionStorage.removeItem(storageKey); setSessionId(null); setMessages([]); setError(''); setInput(''); inputRef.current?.focus(); };

  return (
    <aside aria-label="AI Assistant" aria-hidden={!open} inert={!open ? '' : undefined}
      className={`fixed bottom-5 right-5 z-40 flex h-[min(620px,calc(100vh-110px))] w-[min(430px,calc(100vw-40px))] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_55px_#24145b33] transition-all duration-200 ${open ? 'translate-y-0 scale-100 opacity-100' : 'pointer-events-none translate-y-4 scale-95 opacity-0'}`}>
      <header className="flex min-h-[58px] items-center justify-between gap-2 border-b border-line px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-lavender-2 text-primary"><Sparkles size={16} /></div>
          <div className="min-w-0">
            <b className="block truncate text-[14px]">Homeopathy Reference Assistant</b>
            <small className="text-[11px] text-muted"><span className="mr-1 inline-block h-[7px] w-[7px] rounded-full bg-[#22a06b]" />Ready to help</small>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button onClick={() => setView(view === 'books' ? 'chat' : 'books')} aria-label="Reference books" title="Reference books" className={`grid h-[30px] w-[30px] cursor-pointer place-items-center rounded-lg border border-line text-primary hover:bg-lavender ${view === 'books' ? 'bg-lavender' : 'bg-white'}`}><BookOpen size={15} /></button>
          <button onClick={newChat} className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-white px-2 py-1.5 text-[12px] font-semibold text-primary hover:bg-lavender"><Plus size={11} /> New chat</button>
          <button onClick={close} aria-label="Close AI Assistant" className="grid h-[30px] w-[30px] cursor-pointer place-items-center rounded-lg border border-line bg-white text-ink hover:bg-lavender"><X size={16} /></button>
        </div>
      </header>

      {view === 'books' && <ReferenceBooks onBack={() => { setView('chat'); setTimeout(() => inputRef.current?.focus(), 0); }} onChanged={refreshStatus} />}
      <div hidden={view === 'books'} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-gradient-to-b from-[#fdfbff] to-white px-3 py-3.5" aria-live="polite">
        <div className="flex items-end gap-2">
          <div className="mb-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender-2 text-primary"><Sparkles size={12} /></div>
          <div className="max-w-[88%] rounded-[4px_11px_11px_11px] border border-[#e4e0f3] bg-lavender px-3 py-2.5 text-[14px] leading-relaxed">{GREETING}</div>
        </div>
        {status && !status.ready && (
          <div className="ml-[30px] max-w-[88%] rounded-[10px] border border-dashed border-[#d6d1ee] bg-white px-3 py-3 text-[13px] leading-snug">
            <b>No reference book yet.</b> Upload your first PDF to start asking questions.
            <button onClick={() => setView('books')} className="mt-2 flex cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-primary px-3 py-2 text-[13px] font-semibold text-white"><BookOpen size={13} /> Add reference book</button>
          </div>
        )}
        {!messages.length && (
          <div className="ml-[30px] flex flex-wrap gap-1.5">
            {QUICK.map(([label, q]) => <button key={label} onClick={() => send(q)} disabled={sending} className="cursor-pointer rounded-full border border-[#dcd8ee] bg-white px-2 py-1.5 text-[11px] text-[#4a3f9e] hover:bg-lavender">{label}</button>)}
          </div>
        )}
        {messages.map((m) => <Bubble key={m.id} m={m} />)}
        {sending && (
          <div className="flex items-end gap-2"><div className="mb-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lavender-2 text-primary"><Sparkles size={12} /></div>
            <div className="rounded-[4px_11px_11px_11px] border border-[#e4e0f3] bg-lavender px-3 py-2.5 text-[14px] text-muted">Searching your reference books…</div></div>
        )}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[14px] text-red-700">{error}</p>}
        <div ref={endRef} />
      </div>

      <footer hidden={view === 'books'} className="border-t border-line bg-white px-2.5 pb-2 pt-2.5">
        <div className="flex items-end gap-1.5 rounded-[10px] border border-line p-1.5">
          <textarea ref={inputRef} rows={1} value={input} maxLength={2000} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask a question about your reference books..." aria-label="Your question"
            className="max-h-[130px] min-h-[38px] flex-1 resize-none border-0 bg-transparent p-[7px] text-[14px] outline-none focus:!shadow-none" />
          <button onClick={() => send()} disabled={sending || !input.trim()} aria-label="Send message"
            className="grid h-[33px] w-[33px] cursor-pointer place-items-center rounded-lg border-0 bg-primary text-white hover:bg-primary-container disabled:opacity-50"><Send size={14} /></button>
        </div>
        <p className="mx-0.5 mb-0 mt-1.5 text-[11px] leading-snug text-[#8b8a99]">Enter to send · Shift + Enter for a new line. Reference only: not a diagnosis, prescription or dosage advice.</p>
      </footer>
    </aside>
  );
}
