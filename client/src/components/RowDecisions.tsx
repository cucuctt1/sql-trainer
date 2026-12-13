import { useEffect, useState } from 'react';
import { ResultGrid } from './ResultGrid';
import { TraceNode } from '../types';

export type ActiveDecision = { nodeId: string; label: string; passed: boolean; index: number };
export function RowDecisions({ node, onFocus }: {
  node: TraceNode;
  onFocus: (row: ActiveDecision | null) => void;
}) {
  const rows = node.decisions || node.rows;
  const columns = node.decisions ? ['WHERE', ...node.columns] : node.columns;
  const [output, setOutput] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const subset = rows.filter(row => filter === 'ALL' || row[0] === filter);
  const current = subset[index];
  const passed = current?.[0] === 'TRUE';
  const counted = !node.decisions && columns[1] === '_SoDongKhop';
  const first = counted ? 2 : 1;
  useEffect(() => {
    if (!current || output) return;
    onFocus({ nodeId: node.id, label: String(current[first] ?? 'NULL').slice(0, 9), passed, index: rows.indexOf(current) });
    return () => onFocus(null);
  }, [current, first, output, passed, node.id, rows, onFocus]);
  const trueCount = rows.filter(row => row[0] === 'TRUE').length;
  useEffect(() => {
    if (!playing) return;
    if (index >= subset.length - 1) { setPlaying(false); return; }
    const timer = setTimeout(() => setIndex(i => i + 1), 1600);
    return () => clearTimeout(timer);
  }, [playing, index, subset.length]);

  if (output && node.decisions) return <div className="p-3 text-xs text-slate-700 dark:text-slate-200">
    <button className="mb-2 text-indigo-500" onClick={() => setOutput(false)}>← Xem từng dòng đầu vào</button>
    <ResultGrid result={node} />
  </div>;
  return <section className="text-xs text-slate-700 dark:text-slate-200">
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-slate-500/5">
      {node.decisions && <button className="font-semibold text-indigo-500" onClick={() => { setPlaying(false); setOutput(true); }}>Kết quả WHERE →</button>}
      <span>Đầu vào · {rows.length} dòng xem trước</span>
      {['ALL','TRUE','FALSE'].map(value =>
        <button key={value} aria-pressed={filter === value}
          className={'rounded-md px-2 py-1 font-semibold ' + (filter === value ? 'bg-indigo-600 text-white' : 'bg-slate-500/10')}
          onClick={() => { setFilter(value); setIndex(0); setPlaying(false); }}>
          {value === 'ALL' ? 'Tất cả' : value + ' · ' + (value === 'TRUE' ? trueCount : rows.length - trueCount)}
        </button>)}
      {current && <>
        <button className="ml-auto disabled:opacity-40" disabled={index === 0} onClick={() => { setIndex(index - 1); setPlaying(false); }}>← Trước</button>
        <span className="tabular-nums">{index + 1}/{subset.length}</span>
        <button disabled={index + 1 >= subset.length} className="disabled:opacity-40" onClick={() => { setIndex(index + 1); setPlaying(false); }}>Sau →</button>
        {subset.length > 1 && <button className="rounded-md bg-indigo-500/15 px-3 py-1" onClick={() => {
          if (!playing && index === subset.length - 1) setIndex(0);
          setPlaying(!playing);
        }}>{playing ? 'Tạm dừng' : 'Phát từng dòng'}</button>}
      </>}
    </div>
    {current ? <>
      <div key={filter + index} className="animate-verdict flex flex-wrap items-center gap-3 px-4 py-2">
        <code>{columns[first]} = {String(current[first] ?? 'NULL')}</code>
        {counted && <span>→ {current[1]} dòng khớp</span>}
        <strong className={passed ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300'}>
          → {node.stage} · {current[0]}
        </strong>
        {node.decisions ? (passed ? 'Giữ lại' : 'Loại vì điều kiện WHERE không đúng') :
          node.stage === 'NOT EXISTS' ? 'Đúng khi không có dòng khớp' : 'Đúng khi có dòng khớp'}
      </div>
      <pre className="mx-4 mb-2 whitespace-pre-wrap break-words text-[11px] text-slate-500 dark:text-slate-400">{node.clause}</pre>
      <table className="w-full text-left font-mono whitespace-nowrap">
        <thead><tr>{columns.map((name, i) => <th key={i} className="px-3 py-2">{name}</th>)}</tr></thead>
        <tbody>{subset.map((row, i) =>
          <tr key={i} onClick={() => { setIndex(i); setPlaying(false); }}
            className={'cursor-pointer border-t border-slate-500/10 ' + (row[0] === 'TRUE' ? 'bg-emerald-500/10' : 'bg-rose-500/10') +
              (i === index ? ' ring-1 ring-inset ring-indigo-500 font-bold' : '')}>
            {row.map((value,j) => <td className="px-3 py-2" key={j}>{String(value ?? 'NULL')}</td>)}
          </tr>)}</tbody>
      </table>
    </> : <p className="p-4">Không có dòng phù hợp.</p>}
  </section>;
}
