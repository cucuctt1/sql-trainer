import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  GitBranch,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  GripHorizontal,
  Loader2,
  Table2,
  Move,
} from 'lucide-react';
import { TraceEdge, TraceNode, VisualizeResponse } from '../types';

import { RowDecisions, ActiveDecision } from './RowDecisions';

interface Props {
  open: boolean;
  onClose: () => void;
  sql: string;
  trace: VisualizeResponse | null;
  loading: boolean;
  onRetrace: () => void;
}

interface Pos {
  x: number;
  y: number;
}

const NODE_W = 248;
const NODE_H = 150;
const MAIN_GAP_X = 84;
const BRANCH_GAP_X = 96;
const BRANCH_ROW_GAP_Y = 212;

const STAGE_STYLE: Record<string, string> = {
  CTE: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/40',
  DERIVED: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/40',
  SUBQUERY: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
  EXISTS: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
  'NOT EXISTS': 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40',
  FROM: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40',
  WHERE: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
  'GROUP BY': 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/40',
  HAVING: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/40',
  SELECT: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
  BEFORE: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/40',
  UPDATE: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
  DELETE: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
  AFTER: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
};

function stageClass(stage: string) {
  if (STAGE_STYLE[stage]) return STAGE_STYLE[stage];
  if (stage.includes('JOIN')) {
    return 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40';
  }
  return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/35';
}

function computeInitialLayout(nodes: TraceNode[]): Record<string, Pos> {
  const positions: Record<string, Pos> = {};
  const mainNodes = nodes.filter((n) => n.lane === 'main');
  const branchNodes = nodes.filter((n) => n.lane === 'branch');

  // Group branches by branchGroup
  const groupOrder: string[] = [];
  const groups = new Map<string, TraceNode[]>();
  branchNodes.forEach((n) => {
    const gid = n.branchGroup || n.id;
    if (!groups.has(gid)) {
      groups.set(gid, []);
      groupOrder.push(gid);
    }
    groups.get(gid)!.push(n);
  });

  const mainY = groupOrder.length > 0 ? 80 + groupOrder.length * BRANCH_ROW_GAP_Y + 40 : 180;
  const startX = 90;

  mainNodes.forEach((n, idx) => {
    positions[n.id] = {
      x: startX + idx * (NODE_W + MAIN_GAP_X),
      y: mainY,
    };
  });

  // Place each branch group above its target node (stacked cleanly so no overlap)
  groupOrder.forEach((gid, gIdx) => {
    const gNodes = groups.get(gid)!;
    const targetId = gNodes[gNodes.length - 1]?.targetNodeId;
    const targetPos = targetId ? positions[targetId] : null;
    const rowY = mainY - (gIdx + 1) * BRANCH_ROW_GAP_Y - 24;

    // Align last node of branch right above its target main node
    const totalW = gNodes.length * NODE_W + (gNodes.length - 1) * BRANCH_GAP_X;
    const firstX = targetPos ? targetPos.x + NODE_W - totalW : startX;


    gNodes.forEach((n, idx) => {
      positions[n.id] = {
        x: firstX + idx * (NODE_W + BRANCH_GAP_X),
        y: rowY,
      };
    });
  });

  const shift = 60 - Math.min(60, ...Object.values(positions).map(p => p.x));
  Object.values(positions).forEach(p => { p.x += shift; });
  return positions;
}

export const QueryFlowCanvas: React.FC<Props> = ({
  open,
  onClose,
  sql,
  trace,
  loading,
  onRetrace,
}) => {
  const [decision, setDecision] = useState<ActiveDecision | null>(null);
  const [compact, setCompact] = useState(false);
  const { nodes, edges } = useMemo(() => {
    const all = trace?.nodes || [];
    const links = trace?.edges || [];
    if (!compact) return { nodes: all, edges: links };
    const last = new Map(all.filter(n => n.branchGroup).map(n => [n.branchGroup, n.id]));
    const destination = new Map(all.map(n => [n.id, last.get(n.branchGroup) || n.id]));
    return {
      nodes: all.filter(n => destination.get(n.id) === n.id).map(n => ({
        ...n, targetNodeId: n.targetNodeId && destination.get(n.targetNodeId)
      })),
      edges: links.map(e => ({ ...e, to: destination.get(e.to) || e.to }))
        .filter(e => destination.get(e.from) === e.from && e.from !== e.to)
    };
  }, [trace, compact]);

  const orderedIds = useMemo(() => nodes.map(n => n.id), [nodes]);

  const [positions, setPositions] = useState<Record<string, Pos>>({});
  const [pan, setPan] = useState<Pos>({ x: 40, y: 30 });
  const [scale, setScale] = useState<number>(1);
  const [selectedId, setSelectedId] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);

  // Dragging states
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ mx: number; my: number; px: number; py: number } | null>(null);

  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const nodeDragRef = useRef<{
    id: string;
    mx: number;
    my: number;
    nx: number;
    ny: number;
    moved: boolean;
  } | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);

  const fitView = useCallback(
    (posMap: Record<string, Pos>) => {
      const el = canvasRef.current;
      const keys = Object.keys(posMap);
      if (!el || keys.length === 0) {
        setPan({ x: 40, y: 40 });
        setScale(1);
        return;
      }
      const rect = el.getBoundingClientRect();
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      keys.forEach((k) => {
        const p = posMap[k];
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x + NODE_W);
        maxY = Math.max(maxY, p.y + NODE_H);
      });
      const contentW = Math.max(1, maxX - minX);
      const contentH = Math.max(1, maxY - minY);
      const pad = 72;
      const availW = Math.max(200, rect.width - pad * 2);
      const availH = Math.max(160, rect.height - pad * 2);
      const nextScale = Math.max(0.45, Math.min(1.15, Math.min(availW / contentW, availH / contentH)));
      const nextPanX = (rect.width - contentW * nextScale) / 2 - minX * nextScale;
      const nextPanY = (rect.height - contentH * nextScale) / 2 - minY * nextScale;
      setScale(nextScale);
      setPan({ x: nextPanX, y: nextPanY });
    },
    []
  );

  // Initialize layout when trace changes or canvas opens
  useEffect(() => {
    if (!open || !trace?.ok || nodes.length === 0) return;
    const layout = computeInitialLayout(nodes);
    setPositions(layout);
    setAutoPlay(false);
    setSelectedId(nodes[0].id);
    // Fit after frame so canvas dimensions are measured
    const raf = requestAnimationFrame(() => fitView(layout));
    return () => cancelAnimationFrame(raf);
  }, [open, trace, nodes, fitView]);

  // Smooth wheel zoom toward cursor (non-passive listener)
  useEffect(() => {
    if (!open) return;
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 0.91;

      setScale((prevScale) => {
        const nextScale = Math.max(0.35, Math.min(2.0, prevScale * factor));
        const ratio = nextScale / prevScale;
        setPan((prevPan) => ({
          x: mouseX - (mouseX - prevPan.x) * ratio,
          y: mouseY - (mouseY - prevPan.y) * ratio,
        }));
        return nextScale;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [open]);

  // Global mousemove / mouseup for panning and node dragging
  useEffect(() => {
    if (!isPanning && !draggingNodeId) return;

    const onMove = (e: MouseEvent) => {
      if (panStartRef.current) {
        const dx = e.clientX - panStartRef.current.mx;
        const dy = e.clientY - panStartRef.current.my;
        setPan({
          x: panStartRef.current.px + dx,
          y: panStartRef.current.py + dy,
        });
      } else if (nodeDragRef.current) {
        const dx = e.clientX - nodeDragRef.current.mx;
        const dy = e.clientY - nodeDragRef.current.my;
        if (Math.hypot(dx, dy) > 4) {
          nodeDragRef.current.moved = true;
        }
        const id = nodeDragRef.current.id;
        const nx = nodeDragRef.current.nx + dx / scale;
        const ny = nodeDragRef.current.ny + dy / scale;
        setPositions((prev) => ({
          ...prev,
          [id]: { x: nx, y: ny },
        }));
      }
    };

    const onUp = () => {
      if (nodeDragRef.current && !nodeDragRef.current.moved) {
        setSelectedId(nodeDragRef.current.id);
        setDrawerOpen(true);
        setAutoPlay(false);
      }
      panStartRef.current = null;
      nodeDragRef.current = null;
      setIsPanning(false);
      setDraggingNodeId(null);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isPanning, draggingNodeId, scale]);

  // Keyboard shortcuts (Esc to close, Left/Right to step)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setAutoPlay(false);
        setSelectedId((prev) => {
          const idx = orderedIds.indexOf(prev);
          return idx >= 0 && idx < orderedIds.length - 1 ? orderedIds[idx + 1] : prev;
        });
      } else if (e.key === 'ArrowLeft') {
        setAutoPlay(false);
        setSelectedId((prev) => {
          const idx = orderedIds.indexOf(prev);
          return idx > 0 ? orderedIds[idx - 1] : prev;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, orderedIds]);

  // Auto-play stepper
  useEffect(() => {
    if (!open || !autoPlay || orderedIds.length <= 1) return;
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
  }, [open, autoPlay, orderedIds]);

  if (!open) return null;

  const selectedNode = nodes.find((n) => n.id === selectedId) || nodes[0];
  const joinKeys = new Set(selectedNode?.stage.includes('JOIN')
    ? [...selectedNode.clause.matchAll(/\.(\w+)/g)].map(match => match[1].toLowerCase()) : []);
  const curOrdIdx = selectedNode ? orderedIds.indexOf(selectedNode.id) : 0;

  const nodeById = new Map<string, TraceNode>();
  nodes.forEach((n) => nodeById.set(n.id, n));

  const renderEdgePath = (edge: TraceEdge) => {
    const p1 = positions[edge.from];
    const p2 = positions[edge.to];
    if (!p1 || !p2) return null;

    const fromNode = nodeById.get(edge.from);
    const isBranchLink = fromNode?.lane === 'branch' && fromNode.targetNodeId === edge.to;

    let x1: number;
    let y1: number;
    let x2: number;
    let y2: number;
    let d: string;
    let midX: number;
    let midY: number;

    if (isBranchLink) {
      const branchAbove = p1.y + NODE_H / 2 <= p2.y + NODE_H / 2;
      x1 = p1.x + NODE_W / 2;
      y1 = branchAbove ? p1.y + NODE_H : p1.y;
      x2 = p2.x + NODE_W / 2;
      y2 = branchAbove ? p2.y : p2.y + NODE_H;
      const dy = Math.max(48, Math.abs(y2 - y1) * 0.55);
      const c1y = branchAbove ? y1 + dy : y1 - dy;
      const c2y = branchAbove ? y2 - dy : y2 + dy;
      d = `M ${x1} ${y1} C ${x1} ${c1y}, ${x2} ${c2y}, ${x2} ${y2}`;
      midX = (x1 + x2) / 2;
      midY = (y1 + y2) / 2;
    } else {
      const leftToRight = p1.x <= p2.x;
      x1 = leftToRight ? p1.x + NODE_W : p1.x;
      y1 = p1.y + NODE_H / 2;
      x2 = leftToRight ? p2.x : p2.x + NODE_W;
      y2 = p2.y + NODE_H / 2;
      const dx = Math.max(46, Math.abs(x2 - x1) * 0.45);
      const c1x = leftToRight ? x1 + dx : x1 - dx;
      const c2x = leftToRight ? x2 - dx : x2 + dx;
      d = `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
      midX = (x1 + x2) / 2;
      midY = (y1 + y2) / 2 - 12;
    }

    const isHighlighted = selectedNode && (edge.from === selectedNode.id || edge.to === selectedNode.id);
    const activeRow = decision?.nodeId === edge.from && selectedNode?.id === edge.from ? decision : null;
    const excluded = activeRow && fromNode?.decisions && !activeRow.passed;
    const strokeColor = activeRow ? (activeRow.passed ? '#10b981' : '#f43f5e') : isBranchLink
      ? isHighlighted
        ? '#a78bfa'
        : '#8b5cf6'
      : edge.isBranch
      ? isHighlighted
        ? '#fbbf24'
        : '#d97706'
      : isHighlighted
      ? '#38bdf8'
      : '#6366f1';

    const markerId = isBranchLink
      ? 'arrow-violet'
      : edge.isBranch
      ? 'arrow-amber'
      : isHighlighted
      ? 'arrow-sky'
      : 'arrow-indigo';

    return (
      <g key={`${edge.from}->${edge.to}`}>
        {/* Soft glow under highlighted strand */}
        {isHighlighted && (
          <path
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={6}
            strokeOpacity={0.22}
          />
        )}
        <path
          d={d}
          fill="none"
          stroke={strokeColor}
          strokeWidth={isHighlighted ? 2.6 : 2}
          strokeDasharray={isBranchLink ? '6 4' : undefined}
          markerEnd={`url(#${markerId})`}
          opacity={isHighlighted ? 1 : 0.78}
        />
        {isHighlighted && autoPlay && <circle r="4" fill={strokeColor}>
          <animateMotion dur="1s" path={d} repeatCount="indefinite" />
        </circle>}
        {activeRow && !excluded && <circle key={activeRow.index} r="5" fill={strokeColor}>
          <animateMotion dur="1.1s" path={d} fill="freeze" />
        </circle>}
        {/* Label pill on strand */}
        <g transform={`translate(${midX}, ${midY})`}>
          <rect
            x={-38}
            y={-10}
            width={76}
            height={20}
            rx={10}
            fill={isHighlighted ? '#1e1b4b' : '#0f172a'}
            stroke={strokeColor}
            strokeWidth={1}
            opacity={0.95}
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fill="#e2e8f0"
            fontSize={10}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontWeight={600}
          >
            {activeRow ? (excluded ? '× ' : activeRow.passed ? '✓ ' : '✗ ') + activeRow.label
              : isBranchLink ? `↳ ${edge.label}` : edge.label}
          </text>
        </g>
      </g>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-100 dark:bg-[#080B11] text-slate-900 dark:text-slate-100">
      {/* Top Workspace Header */}
      <header className="h-12 shrink-0 px-4 bg-white dark:bg-[#0E121B] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-violet-600/15 border border-violet-500/35 flex items-center justify-center text-violet-600 dark:text-violet-300 shrink-0">
            <GitBranch className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight flex items-center gap-2">
              <span>Không gian Luồng Thực Thi (Flow Canvas)</span>
              {trace?.durationMs !== undefined && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  {trace.durationMs} ms
                </span>
              )}
            </div>
          </div>
        </div>

        {trace?.nodes?.some(n => n.branchGroup) && (
          <button className="text-xs rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300 px-3 py-2"
            onClick={() => setCompact(v => !v)}>{compact ? 'Mở rộng nhánh' : 'Thu gọn nhánh'}</button>
        )}
        {/* Center Stepper */}
        {trace?.ok && orderedIds.length > 0 && (
          <div className="hidden md:flex items-center gap-1.5 bg-slate-100 dark:bg-[#141925] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
            <button
              onClick={() => {
                setAutoPlay(false);
                if (curOrdIdx > 0) setSelectedId(orderedIds[curOrdIdx - 1]);
              }}
              disabled={curOrdIdx <= 0}
              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 transition"
              title="Bước trước (←)"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] tabular-nums px-1">
              Bước {curOrdIdx + 1}/{orderedIds.length}
            </span>
            <button
              onClick={() => {
                setAutoPlay(false);
                if (curOrdIdx < orderedIds.length - 1) setSelectedId(orderedIds[curOrdIdx + 1]);
              }}
              disabled={curOrdIdx >= orderedIds.length - 1}
              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 transition"
              title="Bước tiếp (→)"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                if (!autoPlay && curOrdIdx >= orderedIds.length - 1) {
                  setSelectedId(orderedIds[0]);
                }
                setAutoPlay((v) => !v);
              }}
              className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition"
            >
              {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
              {autoPlay ? 'Dừng' : 'Chạy từng bước'}
            </button>
          </div>
        )}

        {/* Right Zoom + Layout + Close Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-[#141925] p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setScale((s) => Math.max(0.35, +(s - 0.15).toFixed(2)))}
              title="Thu nhỏ"
              className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-800 transition"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] w-11 text-center tabular-nums">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => setScale((s) => Math.min(2.0, +(s + 0.15).toFixed(2)))}
              title="Phóng to"
              className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-800 transition"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => fitView(positions)}
              title="Vừa khung nhìn (Fit View)"
              className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-800 transition"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                const layout = computeInitialLayout(nodes);
                setPositions(layout);
                fitView(layout);
              }}
              title="Sắp xếp lại tự động"
              className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-800 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={onRetrace}
            disabled={loading}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-violet-600/15 hover:bg-violet-600/25 text-violet-700 dark:text-violet-300 border border-violet-500/30 transition disabled:opacity-50"
          >
            {loading ? 'Đang chạy...' : 'Chạy lại'}
          </button>

          <button
            onClick={onClose}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition"
            title="Đóng (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            Đóng
          </button>
        </div>
      </header>

      {/* Main Interactive Drag/Pan/Zoom Canvas */}
      <div
        ref={canvasRef}
        onMouseDown={(e) => {
          if (e.button !== 0 && e.button !== 1) return;
          panStartRef.current = {
            mx: e.clientX,
            my: e.clientY,
            px: pan.x,
            py: pan.y,
          };
          setIsPanning(true);
        }}
        className={`relative flex-1 overflow-hidden select-none ${
          isPanning ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(148, 163, 184, 0.28) 1.2px, transparent 1.2px)',
          backgroundSize: `${24 * scale}px ${24 * scale}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      >
        {/* Floating Helper Hint + Query Pill */}
        <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5 pointer-events-none max-w-xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 dark:bg-[#0E121B]/85 backdrop-blur border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 shadow-sm w-fit">
            <Move className="w-3 h-3 text-indigo-500" />
            <span>Kéo nền để di chuyển • Cuộn chuột để zoom • Kéo từng khung để sắp xếp • Nhấn khung xem dữ liệu</span>
          </div>
          {sql.trim() && (
            <div className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-[#0E121B]/80 backdrop-blur border border-slate-200/70 dark:border-slate-800/80 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate shadow-sm">
              {sql.replace(/\s+/g, ' ').trim()}
            </div>
          )}
        </div>

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-100/70 dark:bg-[#080B11]/70 backdrop-blur-xs">
            <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800 shadow-lg text-sm font-semibold">
              <Loader2 className="w-4 h-4 animate-spin text-violet-500" />
              Đang phân tích luồng & dữ liệu từng bước...
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && trace && !trace.ok && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-6 pointer-events-auto">
            <div className="max-w-lg w-full p-4 rounded-xl bg-white dark:bg-[#111622] border border-rose-500/40 shadow-lg flex items-start gap-3 text-xs font-mono text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-500 mt-0.5" />
              <div className="whitespace-pre-wrap">{trace.error || 'Không thể phân tích luồng SQL.'}</div>
            </div>
          </div>
        )}

        {/* Transformed World Space (SVG Strands + Draggable Containers) */}
        {trace?.ok && (
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            }}
          >
            {/* SVG Connection Strands Layer */}
            <svg
              className="absolute top-0 left-0 pointer-events-none"
              style={{ overflow: 'visible', width: 1, height: 1 }}
            >
              <defs>
                <marker id="arrow-indigo" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#6366f1" />
                </marker>
                <marker id="arrow-sky" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#38bdf8" />
                </marker>
                <marker id="arrow-violet" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#a78bfa" />
                </marker>
                <marker id="arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#f59e0b" />
                </marker>
              </defs>
              {edges.map((edge) => renderEdgePath(edge))}
            </svg>

            {/* Draggable Node Containers */}
            {nodes.map((node) => {
              const pos = positions[node.id] || { x: 0, y: 0 };
              const isSelected = selectedNode?.id === node.id;
              const isBranch = node.lane === 'branch';
              const isDraggingThis = draggingNodeId === node.id;

              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (e.button !== 0) return;
                    nodeDragRef.current = {
                      id: node.id,
                      mx: e.clientX,
                      my: e.clientY,
                      nx: pos.x,
                      ny: pos.y,
                      moved: false,
                    };
                    setDraggingNodeId(node.id);
                  }}
                  style={{
                    transform: `translate(${pos.x}px, ${pos.y}px)`,
                    width: NODE_W,
                    minHeight: NODE_H,
                  }}
                  className={`absolute top-0 left-0 rounded-xl border p-3 transition-shadow ${
                    isDraggingThis ? 'cursor-grabbing z-30 shadow-2xl' : 'cursor-grab z-10 shadow-md hover:shadow-lg'
                  } ${
                    isSelected
                      ? 'bg-white dark:bg-[#131A2B] border-indigo-500 ring-2 ring-indigo-500/40 z-20'
                      : isBranch
                      ? 'bg-white/95 dark:bg-[#111622]/95 border-violet-500/35 hover:border-violet-400'
                      : 'bg-white/95 dark:bg-[#111622]/95 border-slate-200 dark:border-slate-700/80 hover:border-indigo-400'
                  }`}
                >
                  {/* Connection Ports */}
                  <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-indigo-500 border-2 border-white dark:border-[#0B0E14]" />
                  <span className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-indigo-500 border-2 border-white dark:border-[#0B0E14]" />
                  {isBranch && (
                    <span className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-violet-500 border-2 border-white dark:border-[#0B0E14]" />
                  )}
                  {!isBranch && (
                    <span className="absolute left-1/2 -top-1.5 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-sky-500/70 border-2 border-white dark:border-[#0B0E14]" />
                  )}

                  {/* Branch group label if branch */}
                  {isBranch && node.branchTitle && (
                    <div className="flex items-center justify-between gap-1 text-[9px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-300 mb-1">
                      <span className="truncate">{node.branchTitle}</span>
                      {node.isCorrelated && (
                        <span className="px-1 py-0.2 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">
                          Tương quan
                        </span>
                      )}
                    </div>
                  )}

                  {/* Header Row: Stage badge + rowCount + delta + drag grip */}
                  <div className="flex items-center justify-between gap-1.5 mb-1.5">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${stageClass(
                        node.stage
                      )}`}
                    >
                      {node.stepNumber
                        ? `${node.stepNumber}. ${node.stage}`
                        : node.branchStepNumber
                        ? `B${node.branchStepNumber}. ${node.stage}`
                        : node.stage}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100">
                        {node.rowCount}
                      </span>
                      {node.delta !== null && node.delta !== 0 && (
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            node.delta > 0
                              ? 'text-sky-600 dark:text-sky-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          ({node.delta > 0 ? `+${node.delta}` : node.delta})
                        </span>
                      )}
                      <GripHorizontal className="w-3.5 h-3.5 text-slate-400/70" />
                    </div>
                  </div>

                  {/* Title & Clause */}
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {node.title}
                  </div>
                  <div title={node.clause} className="text-[10px] font-mono text-slate-500 dark:text-slate-400 line-clamp-2 break-words mt-0.5">
                    {node.preview || node.clause}
                  </div>

                  {/* Click hint pill */}
                  <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Table2 className="w-3 h-3" />
                      {node.columns.length} cột
                    </span>
                    <span className={isSelected ? 'text-indigo-500 dark:text-indigo-400 font-semibold' : ''}>
                      {isSelected ? 'Đang xem dữ liệu' : 'Nhấn xem dữ liệu'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Holding Data Inspector Drawer */}
      {trace?.ok && selectedNode && (
        <div className="shrink-0 bg-white dark:bg-[#0E121B] border-t border-slate-200 dark:border-slate-800 shadow-2xl">
          <div
            onClick={() => setDrawerOpen((v) => !v)}
            className="px-4 py-2 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#131926] transition"
          >
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <span
                className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border shrink-0 ${stageClass(
                  selectedNode.stage
                )}`}
              >
                {selectedNode.stepNumber
                  ? `Bước ${selectedNode.stepNumber}`
                  : selectedNode.branchTitle || 'Nhánh'}{' '}
                • {selectedNode.stage}
              </span>
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                {selectedNode.clause}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0 text-xs">
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Kết quả: <strong className="text-slate-800 dark:text-slate-100">{selectedNode.rowCount}</strong> dòng
                {selectedNode.truncated ? ' (50 dòng đầu)' : ''}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                {drawerOpen ? (
                  <>
                    Thu gọn <ChevronDown className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Xem bảng dữ liệu <ChevronUp className="w-3.5 h-3.5" />
                  </>
                )}
              </span>
            </div>
          </div>

          {drawerOpen && (
            <div className="max-h-60 overflow-auto border-t border-slate-200 dark:border-slate-800">
              {selectedNode.decisions || ['EXISTS','NOT EXISTS'].includes(selectedNode.stage) ? (
                <RowDecisions key={selectedNode.id} node={selectedNode} onFocus={setDecision} />
              ) : selectedNode.columns.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-400">
                  Không có dữ liệu dạng bảng ở bước này.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-slate-100 dark:bg-[#141925] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      {selectedNode.columns.map((c, idx) => (
                        <th key={idx} className={'px-3 py-1.5 whitespace-nowrap font-semibold ' +
                          (joinKeys.has(c.toLowerCase()) ? 'bg-amber-500/25' : '')}>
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
                          className="px-3 py-5 text-center text-slate-400 font-sans"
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
                                className={'px-3 py-1.5 whitespace-nowrap text-slate-800 dark:text-slate-200 ' +
                                  (joinKeys.has(selectedNode.columns[cIdx].toLowerCase()) ? 'bg-amber-500/10' : '')}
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
          )}
        </div>
      )}
    </div>
  );
};
