import { useMemo, useState } from 'react';
import { Search, ArrowUpDown } from 'lucide-react';
import type { ResultSet } from '../types';

const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });
export function ResultGrid({ result }: { result: ResultSet }) {
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<{ index: number; direction: number } | null>(null);
  const rows = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const matches = result.rows.filter(row => !needle ||
      row.some(value => String(value).toLowerCase().includes(needle)));
    if (sort && sort.index < result.columns.length) {
      matches.sort((a,b) => {
        const x = a[sort.index], y = b[sort.index];
        if (x === y) return 0;
        const order = x === null ? -1 : y === null ? 1 :
          typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y));
        return order * sort.direction;
      });
    }
    return matches;
  }, [filter, result, sort]);

  return <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#111622] overflow-hidden">
    <div className="flex items-center gap-2 px-3 py-2 font-sans text-slate-500 dark:text-slate-400">
      <Search size={14}/>
      <input aria-label="Lọc kết quả" placeholder="Lọc kết quả…" type="search" value={filter}
        onChange={e => setFilter(e.target.value)} className="min-w-0 flex-1 bg-transparent text-slate-800 dark:text-slate-100"/>
      {(filter || sort) && <button className="text-indigo-600 dark:text-indigo-300" onClick={() => { setSort(null); setFilter(''); }}>Đặt lại</button>}
      <span>{rows.length}/{result.rows.length} dòng</span>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse tabular-nums">
        <thead>
          <tr className="bg-slate-100 dark:bg-[#0E121B] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
            {result.columns.map((c, cIdx) => (
              <th
                key={cIdx}
                className="px-3 py-2 font-semibold whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/70 last:border-r-0"
              >
                <button className="inline-flex items-center gap-2" onClick={() => setSort(sort?.index !== cIdx
                        ? { index: cIdx, direction: 1 } : sort.direction === 1 ? { index: cIdx, direction: -1 } : null)}>
                        {c} {sort?.index === cIdx ? (sort.direction === 1 ? '↑' : '↓') : <ArrowUpDown size={12}/>}
                      </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={result.columns.length}
                className="px-3 py-5 text-center text-slate-400 font-sans"
              >
                (0 dòng trả về)
              </td>
            </tr>
          ) : (
            rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="hover:bg-slate-50 dark:hover:bg-[#161C2C]/80 transition-colors"
              >
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className="px-3 py-1.5 whitespace-nowrap border-r border-slate-200/40 dark:border-slate-800/40 last:border-r-0 text-slate-800 dark:text-slate-200"
                  >
                    {cell === null ? (
                      <span className="italic text-slate-400 dark:text-slate-500">
                        NULL
                      </span>
                    ) : (
                      String(cell)
                    )}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  </section>;
}
