import { useRef, useState } from 'react';
import { History, X } from 'lucide-react';

type Snapshot = { sql: string; time: number; action: string };
function readHistory(key: string): Snapshot[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(data) ? data.filter(item => typeof item?.sql === 'string') : [];
  } catch { return []; }
}

export function remember(key: string, sql: string, action: string) {
  if (!sql.trim()) return;
  const previous = readHistory(key).filter(item => item.sql !== sql);
  try {
    localStorage.setItem(key, JSON.stringify([{ sql, action, time: Date.now() }, ...previous].slice(0, 15)));
  } catch { /* Keep editing available when browser storage is full. */ }
}

export function PracticeHistory({ storageKey, sql, restore }: {
  storageKey: string; sql: string; restore: (value: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Snapshot[]>([]);
  return <>
    <button title="Lịch sử SQL" aria-label="Lịch sử SQL" className="p-1.5 rounded-md hover:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
      onClick={() => { setItems(readHistory(storageKey)); dialog.current?.showModal(); }}>
      <History size={16} />
    </button>
    <dialog ref={dialog} aria-label="Lịch sử SQL" className="w-[min(92vw,620px)] max-h-[75vh] rounded-xl bg-white dark:bg-[#111622] text-slate-800 dark:text-slate-100 backdrop:bg-black/60 shadow-xl">
      <header className="sticky top-0 bg-inherit flex items-center justify-between px-5 py-4 border-b border-slate-500/20">
        <div><h2 className="font-semibold text-sm">Lịch sử SQL của bài này</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Tối đa 15 phiên bản trên trình duyệt này. Khôi phục sẽ lưu bản hiện tại.</p></div>
        <button aria-label="Đóng" onClick={() => dialog.current?.close()}><X size={18}/></button>
      </header>
      {!items.length && <p className="p-5 text-sm">Chạy thử, xem luồng hoặc nộp bài để lưu phiên bản đầu tiên.</p>}
      {items.map(item => <article key={item.sql} className="p-4 border-b border-slate-500/20">
        <div className="flex justify-between items-center text-xs mb-2">
          <span>{item.action} · {new Date(item.time).toLocaleString('vi-VN')}</span>
          <button className="font-semibold text-indigo-600 dark:text-indigo-300 disabled:opacity-50" disabled={item.sql === sql}
            onClick={() => { remember(storageKey, sql, 'Trước khôi phục'); restore(item.sql); dialog.current?.close(); }}>
            {item.sql === sql ? 'Bản hiện tại' : 'Khôi phục'}
          </button>
        </div>
        <pre className="bg-slate-500/10 p-3 rounded-md whitespace-pre-wrap break-words max-h-40 overflow-auto text-xs">{item.sql}</pre>
      </article>)}
    </dialog>
  </>;
}
