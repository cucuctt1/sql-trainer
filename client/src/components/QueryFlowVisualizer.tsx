import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Layers,
  AlertTriangle,
  CornerDownRight,
  Maximize2,
} from 'lucide-react';
import { TraceNode, VisualizeResponse } from '../types';

interface Props {
  trace: VisualizeResponse | null;
  loading: boolean;
  onTriggerTrace: () => void;
  onOpenCanvas?: () => void;
}

const STAGE_STYLE: Record<string, string> = {
  CTE: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35',
  DERIVED: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35',
  SUBQUERY: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  EXISTS: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  'NOT EXISTS': 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/35',
  FROM: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35',
  WHERE: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
  'GROUP BY': 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/35',
  HAVING: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/35',
  SELECT: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  BEFORE: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/35',
  UPDATE: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  DELETE: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
  AFTER: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
};

function stageClass(stage: string) {
  if (STAGE_STYLE[stage]) return STAGE_STYLE[stage];
  if (stage.includes('JOIN')) {
    return 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/35';
  }
  return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
}

export const QueryFlowVisualizer: React.FC<Props> = ({
  trace,
  loading,
  onTriggerTrace,
  onOpenCanvas,
}) => {
  const nodes = trace?.nodes || [];
  const branchNodes = useMemo(() => nodes.filter((n) => n.lane === 'branch'), [nodes]);
  const mainNodes = useMemo(() => nodes.filter((n) => n.lane === 'main'), [nodes]);
  const orderedIds = useMemo(() => nodes.map((n) => n.id), [nodes]);

  // Group branch nodes by branchGroup so each CTE/Subquery renders as its own sequential mini-pipeline
  const branchGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        groupId: string;
        title: string;
        targetNodeId?: string;
        hasCorrelated: boolean;
        nodes: TraceNode[];
      }
    >();
    branchNodes.forEach((n) => {
      const gid = n.branchGroup || n.id;
      if (!map.has(gid)) {
        map.set(gid, {
          groupId: gid,
          title: n.branchTitle || n.title,
          targetNodeId: n.targetNodeId,
          hasCorrelated: Boolean(n.isCorrelated),
          nodes: [],
        });
      }
      const entry = map.get(gid)!;
      if (n.isCorrelated) entry.hasCorrelated = true;
      entry.nodes.push(n);
    });
    return Array.from(map.values());
  }, [branchNodes]);

  const branchCountByTarget = useMemo(() => {
    const counts: Record<string, number> = {};
    branchGroups.forEach((g) => {
      if (g.targetNodeId) {
        counts[g.targetNodeId] = (counts[g.targetNodeId] || 0) + 1;
      }
    });
    return counts;
  }, [branchGroups]);

  const [selectedId, setSelectedId] = useState<string>('');
  const [autoPlay, setAutoPlay] = useState(false);

  // Follow the trace in evaluation order, including nested branches.
  useEffect(() => {
    setAutoPlay(false);
    setSelectedId(nodes[0]?.id || '');
  }, [trace]);

  // Auto-step animation
  useEffect(() => {
    if (!autoPlay || orderedIds.length <= 1) return;
    const timer = setInterval(() => {
      setSelectedId((prev) => {
        const idx = orderedIds.indexOf(prev);
        if (idx < 0 || idx >= orderedIds.length - 1) {
          setAutoPlay(false);
          return orderedIds[orderedIds.length - 1];
        }
        return orderedIds[idx + 1];
      });
    }, 1150);
    return () => clearInterval(timer);
  }, [autoPlay, orderedIds]);

  if (loading) {
    return (
      <div className="p-4 space-y-3">
        <div className="flex gap-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-16 w-40 rounded-lg bg-slate-200/80 dark:bg-slate-800/70 animate-pulse"
            />
          ))}
        </div>
        <div className="h-24 rounded-lg bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
      </div>
    );
  }

  if (!trace) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-2.5 font-sans">
        <GitBranch className="w-7 h-7 text-indigo-400/70" />
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
          Xem sơ đồ thực thi tuần tự (FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT) cùng các nhánh CTE / Subquery và dữ liệu đang giữ ở từng bước.
        </p>
        <button
          onClick={onTriggerTrace}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
        >
          <GitBranch className="w-3.5 h-3.5" />
          Phân tích luồng ngay
        </button>
      </div>
    );
  }

  if (!trace.ok) {
    return (
      <div className="p-3.5">
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-start gap-2 text-xs font-mono">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
          <div className="whitespace-pre-wrap">{trace.error || 'Không thể phân tích luồng câu lệnh này.'}</div>
        </div>
      </div>
    );
  }

  const selectedNode: TraceNode | undefined =
    nodes.find((n) => n.id === selectedId) || mainNodes[0] || nodes[0];
  const curOrdIdx = selectedNode ? orderedIds.indexOf(selectedNode.id) : 0;

  return (
    <div className="flex flex-col h-full overflow-hidden font-sans">
      {/* Stepper Controls Bar */}
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-slate-100/70 dark:bg-[#0E121B]/70 border-b border-slate-200 dark:border-slate-800/80 text-xs shrink-0 gap-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              setAutoPlay(false);
              if (curOrdIdx > 0) setSelectedId(orderedIds[curOrdIdx - 1]);
            }}
            disabled={curOrdIdx <= 0}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 transition"
            title="Bước trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            Bước {curOrdIdx + 1}/{orderedIds.length}
          </span>
          <button
            onClick={() => {
              setAutoPlay(false);
              if (curOrdIdx < orderedIds.length - 1) setSelectedId(orderedIds[curOrdIdx + 1]);
            }}
            disabled={curOrdIdx >= orderedIds.length - 1}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 transition"
            title="Bước tiếp"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              if (!autoPlay && curOrdIdx >= orderedIds.length - 1) {
                setSelectedId(orderedIds[0]);
              }
              setAutoPlay((v) => !v);
            }}
            className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300 text-[11px] font-semibold transition"
          >
            {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
            {autoPlay ? 'Dừng' : 'Chạy từng bước'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-400 hidden lg:inline">
            Nhấn vào từng nút để xem dữ liệu đang giữ
          </span>
          {onOpenCanvas && (
            <button
              onClick={onOpenCanvas}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/15 hover:bg-violet-500/25 text-violet-700 dark:text-violet-300 border border-violet-500/30 text-[11px] font-semibold transition"
            >
              <Maximize2 className="w-3 h-3" />
              Mở không gian kéo thả
            </button>
          )}
        </div>
      </div>

      {/* Graph + Holding Data */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Action Branches Lane (CTEs & Subqueries with their own sequential steps) */}
        {branchGroups.length > 0 && (
          <div className="space-y-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <GitBranch className="w-3 h-3 text-violet-400" />
              Nhánh dữ liệu phụ (Action Branches: Subquery / EXISTS / CTE)
            </div>
            <div className="space-y-2">
              {branchGroups.map((group) => {
                const targetNode = nodes.find((m) => m.id === group.targetNodeId);
                const isGroupActive =
                  selectedNode?.branchGroup === group.groupId ||
                  (targetNode && selectedNode?.id === targetNode.id);

                return (
                  <div
                    key={group.groupId}
                    className={`rounded-lg border p-2 transition ${
                      isGroupActive
                        ? 'bg-violet-500/5 border-violet-500/40 dark:bg-violet-500/8'
                        : 'bg-slate-50/70 dark:bg-[#0D111A]/80 border-slate-200/80 dark:border-slate-800/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 px-0.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        <GitBranch className="w-3.5 h-3.5 text-violet-500 dark:text-violet-400" />
                        <span>{group.title}</span>
                        {group.hasCorrelated && (
                          <span className="px-1.5 py-0.5 text-[9px] font-mono rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            Tương quan (Correlated)
                          </span>
                        )}
                      </div>
                      {targetNode && (
                        <button
                          onClick={() => {
                            setAutoPlay(false);
                            setSelectedId(targetNode.id);
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-violet-600 dark:text-violet-300 hover:underline"
                        >
                          <CornerDownRight className="w-3 h-3" />
                          Nạp vào {targetNode.lane === 'branch'
                            ? `${targetNode.branchTitle} · B${targetNode.branchStepNumber}`
                            : `Bước ${targetNode.stepNumber}`} ({targetNode.stage})
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {group.nodes.map((node, idx) => {
                        const isSelected = selectedNode?.id === node.id;
                        return (
                          <React.Fragment key={node.id}>
                            <button
                              onClick={() => {
                                setAutoPlay(false);
                                setSelectedId(node.id);
                              }}
                              className={`text-left shrink-0 w-48 p-2 rounded-lg border transition ${
                                isSelected
                                  ? 'bg-indigo-600/12 dark:bg-indigo-500/15 border-indigo-500 ring-1 ring-indigo-500/40'
                                  : 'bg-white dark:bg-[#111622] border-slate-200 dark:border-slate-800 hover:border-violet-400/60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${stageClass(
                                    node.stage
                                  )}`}
                                >
                                  {group.nodes.length > 1 && node.branchStepNumber
                                    ? `B${node.branchStepNumber}. ${node.stage}`
                                    : node.stage}
                                </span>
                                <div className="flex items-center gap-1 font-mono text-[11px] tabular-nums">
                                  <span className="font-bold text-slate-800 dark:text-slate-100">
                                    {node.rowCount}
                                  </span>
                                  {node.delta !== null && node.delta !== 0 && (
                                    <span
                                      className={`text-[10px] font-semibold ${
                                        node.delta > 0
                                          ? 'text-sky-600 dark:text-sky-400'
                                          : 'text-rose-600 dark:text-rose-400'
                                      }`}
                                    >
                                      ({node.delta > 0 ? `+${node.delta}` : node.delta})
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {node.title}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                                {node.clause}
                              </div>
                            </button>
                            {idx < group.nodes.length - 1 && (
                              <ArrowRight className="w-3.5 h-3.5 text-violet-400/70 shrink-0" />
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Sequential Pipeline Lane */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Layers className="w-3 h-3 text-sky-400" />
            Luồng thực thi tuần tự chính (Sequential Pipeline)
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {mainNodes.map((node, idx) => {
              const isSelected = selectedNode?.id === node.id;
              const incomingCount = branchCountByTarget[node.id] || 0;
              return (
                <React.Fragment key={node.id}>
                  <button
                    onClick={() => {
                      setAutoPlay(false);
                      setSelectedId(node.id);
                    }}
                    className={`text-left shrink-0 w-48 p-2.5 rounded-lg border transition ${
                      isSelected
                        ? 'bg-indigo-600/12 dark:bg-indigo-500/15 border-indigo-500 ring-1 ring-indigo-500/40'
                        : 'bg-white dark:bg-[#111622] border-slate-200 dark:border-slate-800 hover:border-indigo-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${stageClass(
                          node.stage
                        )}`}
                      >
                        {node.stepNumber}. {node.stage}
                      </span>
                      <div className="flex items-center gap-1 font-mono text-[11px] tabular-nums">
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          {node.rowCount}
                        </span>
                        {node.delta !== null && node.delta !== 0 && (
                          <span
                            className={`text-[10px] font-semibold ${
                              node.delta > 0
                                ? 'text-sky-600 dark:text-sky-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            ({node.delta > 0 ? `+${node.delta}` : node.delta})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {node.title}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                      {node.clause}
                    </div>
                    {incomingCount > 0 && (
                      <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-500/12 text-violet-600 dark:text-violet-300 text-[9px] font-semibold">
                        <GitBranch className="w-2.5 h-2.5" />
                        Nhận {incomingCount} nhánh con
                      </div>
                    )}
                  </button>
                  {idx < mainNodes.length - 1 && (
                    <ArrowRight className="w-4 h-4 text-slate-400 dark:text-slate-600 shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Selected Node Holding Data Table */}
        {selectedNode && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${stageClass(
                    selectedNode.stage
                  )}`}
                >
                  {selectedNode.stepNumber ? `Bước ${selectedNode.stepNumber}` : 'Nhánh'} •{' '}
                  {selectedNode.stage}
                </span>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  {selectedNode.clause}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                Đang giữ: <strong>{selectedNode.rowCount}</strong> dòng
                {selectedNode.truncated ? ' (hiển thị 50 dòng đầu)' : ''}
              </span>
            </div>

            <div className="overflow-x-auto max-h-56">
              {selectedNode.columns.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  Không có dữ liệu dạng bảng ở bước này.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="bg-slate-100/80 dark:bg-[#141925] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      {selectedNode.columns.map((c, idx) => (
                        <th key={idx} className="px-2.5 py-1.5 whitespace-nowrap font-semibold">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                    {selectedNode.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={selectedNode.columns.length}
                          className="px-3 py-4 text-center text-slate-400 font-sans"
                        >
                          (0 dòng đang giữ ở bước này)
                        </td>
                      </tr>
                    ) : (
                      selectedNode.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="hover:bg-slate-50 dark:hover:bg-[#161C2C]/80 transition-colors"
                        >
                          {row.map((cell, cIdx) => {
                            const strVal = cell === null ? null : String(cell);
                            const isTrueBadge = strVal?.startsWith('TRUE (');
                            const isFalseBadge = strVal?.startsWith('FALSE (');
                            return (
                              <td
                                key={cIdx}
                                className="px-2.5 py-1 whitespace-nowrap text-slate-800 dark:text-slate-200"
                              >
                                {strVal === null ? (
                                  <span className="italic text-slate-400">NULL</span>
                                ) : isTrueBadge ? (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                    {strVal}
                                  </span>
                                ) : isFalseBadge ? (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25">
                                    {strVal}
                                  </span>
                                ) : (
                                  strVal
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
