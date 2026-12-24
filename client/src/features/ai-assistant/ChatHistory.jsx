import { useEffect, useState } from 'react';
import { ArrowLeft, MessageSquare, Trash2 } from 'lucide-react';
import { errorMessage } from '../../services/api.js';
import { deleteSession, listSessions } from './aiApi.js';

// The doctor's earlier chats, newest first: open one to continue it, or delete it.
const DAY = 864e5;
function groupOf(iso) {
  const d = new Date(iso), today = new Date(); today.setHours(0, 0, 0, 0);
  if (d >= today) return 'Today';
  if (d >= today - DAY) return 'Yesterday';
  if (d >= today - 6 * DAY) return 'Previous 7 days';
  return 'Older';
}

export default function ChatHistory({ currentId, onOpen, onDeleted, onBack }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { listSessions().then(setItems).catch((e) => { setError(errorMessage(e)); setItems([]); }); }, []);

  const remove = async (s) => {
    if (!window.confirm(`Delete the chat "${s.title}"?`)) return;
    setError('');
    try { await deleteSession(s.id); setItems((list) => list.filter((x) => x.id !== s.id)); onDeleted(s.id); }
    catch (e) { setError(errorMessage(e)); }
  };

  const groups = [];
  for (const s of items ?? []) {
    const g = groupOf(s.updatedAt);
    if (!groups.length || groups[groups.length - 1].name !== g) groups.push({ name: g, list: [] });
    groups[groups.length - 1].list.push(s);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-white px-3.5 py-3.5">
      <button onClick={onBack} className="mb-3 inline-flex w-fit cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[13px] font-semibold text-primary"><ArrowLeft size={14} /> Back to chat</button>
      <h3 className="m-0 text-[16px] font-bold">Chat history</h3>
      <p className="mb-3 mt-1 text-[13px] leading-snug text-muted">Your earlier chats. Open one to read it or carry on asking.</p>
      {error && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      {items === null ? <p className="text-[13px] text-muted">Loading…</p>
        : !items.length ? <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-[13px] text-muted">No chats yet. Your conversations will appear here.</p>
        : groups.map((g) => (
          <section key={g.name} className="mb-3">
            <h4 className="m-0 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">{g.name}</h4>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {g.list.map((s) => (
                <li key={s.id} className={`group flex items-center gap-1 rounded-lg border ${s.id === currentId ? 'border-primary bg-lavender' : 'border-transparent hover:bg-lavender'}`}>
                  <button onClick={() => onOpen(s.id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 border-0 bg-transparent px-2.5 py-2 text-left">
                    <MessageSquare size={15} className="shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{s.title}</span>
                  </button>
                  <button onClick={() => remove(s)} aria-label={`Delete chat ${s.title}`} title="Delete chat"
                    className="mr-1.5 grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-[#a32121] opacity-60 hover:bg-[#fdf0f0] hover:opacity-100"><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
