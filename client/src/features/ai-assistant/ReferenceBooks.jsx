import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Loader2, Trash2, Upload } from 'lucide-react';
import { errorMessage } from '../../services/api.js';
import { deleteBook, listBooks, setBookActive, uploadBook } from './aiApi.js';

const size = (b) => (b == null ? '' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Badge({ book }) {
  if (book.status === 'processing') return <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#8a5a00]"><Loader2 size={12} className="animate-spin" /> Reading…</span>;
  if (book.status === 'failed') return <span className="text-[12px] font-semibold text-red-700">Failed</span>;
  return <span className={`text-[12px] font-semibold ${book.active ? 'text-[#18794e]' : 'text-muted'}`}>{book.active ? 'On' : 'Off'}</span>;
}

// The clinic's own reference books: upload a PDF, switch a book on/off, delete it.
export default function ReferenceBooks({ onBack, onChanged }) {
  const [books, setBooks] = useState(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null);   // 0-100 while a file is being sent
  const [agree, setAgree] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(() => listBooks().then((b) => { setBooks(b); return b; }).catch((e) => setError(errorMessage(e))), []);
  useEffect(() => { load(); }, [load]);
  // Keep checking while a book is being read; tell the chat when it becomes ready.
  const busy = books?.some((b) => b.status === 'processing');
  useEffect(() => {
    if (!busy) return undefined;
    const t = setInterval(() => load().then((b) => b && !b.some((x) => x.status === 'processing') && onChanged?.()), 2500);
    return () => clearInterval(t);
  }, [busy, load, onChanged]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return setError('Please choose a PDF file.');
    if (file.size > 100 * 1024 * 1024) return setError('This PDF is too large (limit 100 MB).');
    setProgress(0);
    try { await uploadBook(file, setProgress); await load(); onChanged?.(); } catch (err) { setError(errorMessage(err)); } finally { setProgress(null); }
  };
  const toggle = async (b) => { setError(''); try { await setBookActive(b.id, !b.active); await load(); onChanged?.(); } catch (e) { setError(errorMessage(e)); } };
  const remove = async (b) => {
    if (!window.confirm(`Delete "${b.name}"? The AI will no longer answer from it.`)) return;
    setError(''); try { await deleteBook(b.id); await load(); onChanged?.(); } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-white px-3.5 py-3.5">
      <button onClick={onBack} className="mb-3 inline-flex w-fit cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[13px] font-semibold text-primary"><ArrowLeft size={14} /> Back to chat</button>
      <h3 className="m-0 text-[16px] font-bold">Reference books</h3>
      <p className="mb-3 mt-1 text-[13px] leading-snug text-muted">Upload the PDF books you want the assistant to answer from. They stay private to your clinic.</p>

      <label className="mb-2 flex cursor-pointer items-start gap-2 text-[12px] leading-snug text-[#3d3b4d]">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
        I confirm I have the right to use the documents I upload.
      </label>
      <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={pick} />
      <button onClick={() => fileRef.current?.click()} disabled={!agree || progress !== null}
        className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border-0 bg-primary text-[14px] font-semibold text-white hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50">
        <Upload size={15} /> {progress === null ? 'Upload a PDF' : progress < 100 ? `Uploading… ${progress}%` : 'Starting…'}
      </button>
      <p className="mb-0 mt-1.5 text-[11px] text-[#8b8a99]">PDF only, up to 100 MB each, up to 5 books per clinic. Scanned pictures of pages cannot be read.</p>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}

      <div className="mt-4 grid gap-2">
        {books === null ? <p className="text-[13px] text-muted">Loading…</p> : !books.length ? (
          <div className="rounded-[10px] border border-dashed border-[#d6d1ee] bg-lavender px-3 py-5 text-center text-[13px] text-muted"><BookOpen className="mx-auto mb-1.5" size={22} />No books yet. Upload your first PDF above.</div>
        ) : books.map((b) => (
          <div key={b.id} className="rounded-[10px] border border-[#e4e0f3] bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <b className="block truncate text-[14px]" title={b.name}>{b.name}</b>
                <small className="text-[12px] text-muted">{[b.status === 'ready' ? `${b.pages} pages` : '', size(b.sizeBytes)].filter(Boolean).join(' · ')}</small>
              </div>
              <Badge book={b} />
            </div>
            {b.status === 'failed' && <p className="mb-0 mt-1.5 text-[12px] text-red-700">{b.error}</p>}
            {b.status === 'ready' && b.unreadablePages > 0 && <p className="mb-0 mt-1.5 text-[12px] text-[#8a5a00]">{b.unreadablePages} page(s) are pictures and cannot be searched.</p>}
            {b.status !== 'processing' && (
              <div className="mt-2 flex gap-2">
                {b.status === 'ready' && <button onClick={() => toggle(b)} className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] font-semibold text-primary hover:bg-lavender">{b.active ? 'Switch off' : 'Switch on'}</button>}
                <button onClick={() => remove(b)} className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] font-semibold text-red-700 hover:bg-red-50"><Trash2 size={12} /> Delete</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
