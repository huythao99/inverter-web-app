import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { getHybridEnergyChart } from '../../services/api';
import type { HybridEnergyBar } from '../../types';
import { LoadingSpinner } from '../LoadingSpinner';
import { CARD } from './styles';

// Energy chart of a hybrid (GET /api/user/hybrids/:id/energy/chart): one
// column per day of a month, or per month of a year. Above the axis what fed
// the house (battery discharge + grid import), below it what went out
// (battery charge + grid export), so charge and discharge never stack.

// Categorical slots 1-4 of the dataviz reference palette (validated, light).
const C_DIS = '#257de0'; // Pin xả
const C_IMP = '#f47230'; // Lấy lưới
const C_CHG = '#00b894'; // Pin sạc
const C_EXP = '#f2a600'; // Đẩy lưới

const SERIES = [
  { k: 'edis', label: 'Pin xả', color: C_DIS, up: true },
  { k: 'eimp', label: 'Lấy lưới', color: C_IMP, up: true },
  { k: 'echg', label: 'Pin sạc', color: C_CHG, up: false },
  { k: 'eexp', label: 'Đẩy lưới', color: C_EXP, up: false },
] as const;
type SKey = (typeof SERIES)[number]['k'];

function nowVn() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}
const fmt = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const kw = (wh: number) => Math.max(0, wh) / 1000;

function niceScale(max: number) {
  if (max <= 0) return { top: 1, step: 0.5 };
  const raw = max / 2;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  return { top: Math.ceil(max / step) * step, step };
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

interface Row {
  key: string;
  label: string; // axis label: day number or month number
  title: string; // tooltip / table: 05/12/2026 or Tháng 12/2026
  v: Record<SKey, number>; // kWh
  has: boolean;
}

export function HybridEnergyChart({ deviceId }: { deviceId: string }) {
  const now = nowVn();
  const [mode, setMode] = useState<'day' | 'month'>('day');
  const [ym, setYm] = useState({ year: now.year, month: now.month });
  const [view, setView] = useState<'chart' | 'table'>('chart');

  const query = useQuery({
    queryKey: ['hybrid-energy-chart', deviceId, mode, ym.year, mode === 'day' ? ym.month : 0],
    queryFn: () => getHybridEnergyChart(deviceId, ym.year, mode === 'day' ? ym.month : undefined),
  });

  const rows: Row[] = useMemo(
    () =>
      (query.data?.bars ?? []).map((b: HybridEnergyBar) => {
        const v = { edis: kw(b.edis), eimp: kw(b.eimp), echg: kw(b.echg), eexp: kw(b.eexp) };
        const day = mode === 'day';
        return {
          key: b.key,
          label: day ? String(Number(b.key.slice(8, 10))) : String(Number(b.key.slice(5, 7))),
          title: day
            ? `${b.key.slice(8, 10)}/${b.key.slice(5, 7)}/${b.key.slice(0, 4)}`
            : `Tháng ${b.key.slice(5, 7)}/${b.key.slice(0, 4)}`,
          v,
          has: v.edis + v.eimp + v.echg + v.eexp > 0,
        };
      }),
    [query.data, mode]
  );
  const sum = (k: SKey) => rows.reduce((s, r) => s + r.v[k], 0);
  const isNow = mode === 'day' ? ym.year === now.year && ym.month === now.month : ym.year === now.year;

  const shift = (d: number) =>
    setYm(({ year, month }) => {
      if (mode === 'month') return { year: year + d, month };
      const m = month + d;
      if (m < 1) return { year: year - 1, month: 12 };
      if (m > 12) return { year: year + 1, month: 1 };
      return { year, month: m };
    });

  const seg = (active: boolean) =>
    `px-2.5 sm:px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${
      active ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
    }`;

  return (
    <div className={`${CARD} p-4 sm:p-5 space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => shift(-1)}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-600"
            aria-label="Trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="min-w-[96px] text-center text-sm font-semibold text-gray-900 whitespace-nowrap">
            {mode === 'day' ? `Tháng ${String(ym.month).padStart(2, '0')}/${ym.year}` : `Năm ${ym.year}`}
          </span>
          <button
            onClick={() => shift(1)}
            disabled={isNow}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 disabled:opacity-30 disabled:hover:bg-transparent"
            aria-label="Sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <div className="flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
            <button onClick={() => setMode('day')} className={seg(mode === 'day')}>
              Theo ngày
            </button>
            <button onClick={() => setMode('month')} className={seg(mode === 'month')}>
              Theo tháng
            </button>
          </div>
          <div className="flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
            <button onClick={() => setView('chart')} className={seg(view === 'chart')}>
              Biểu đồ
            </button>
            <button onClick={() => setView('table')} className={seg(view === 'table')}>
              Bảng
            </button>
          </div>
          <button
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 disabled:opacity-50"
            aria-label="Tải lại"
          >
            <RefreshCw className={`w-4 h-4 ${query.isFetching ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {SERIES.map((s) => (
          <div key={s.k} className="rounded-xl bg-white/70 border border-gray-100 px-3 py-2.5 min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} />
              <span className="truncate">{s.label}</span>
            </div>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-1 text-base font-bold text-gray-900 tabular-nums">
              <span>{fmt(sum(s.k))}</span>
              <span className="text-xs font-medium text-gray-500">kWh</span>
            </p>
          </div>
        ))}
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" />
        </div>
      ) : query.error ? (
        <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-center text-sm text-red-700">
          Không tải được dữ liệu biểu đồ.{' '}
          <button onClick={() => query.refetch()} className="underline font-medium">
            Thử lại
          </button>
        </div>
      ) : !rows.some((r) => r.has) ? (
        <div className="rounded-lg bg-gray-50 border border-gray-200 py-12 text-center text-sm text-gray-500">
          Chưa có dữ liệu trong{' '}
          {mode === 'day' ? `tháng ${String(ym.month).padStart(2, '0')}/${ym.year}` : `năm ${ym.year}`}.
        </div>
      ) : view === 'chart' ? (
        <Columns rows={rows} unit={mode === 'day' ? 'kWh / ngày' : 'kWh / tháng'} />
      ) : (
        <Table rows={rows} />
      )}
    </div>
  );
}

const PAD = { top: 10, right: 8, bottom: 22, left: 44 };
const HEIGHT = 280;

function Columns({ rows, unit }: { rows: Row[]; unit: string }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const upMax = Math.max(0, ...rows.map((r) => r.v.edis + r.v.eimp));
  const downMax = Math.max(0, ...rows.map((r) => r.v.echg + r.v.eexp));
  // One scale for both arms (a kWh up is as tall as a kWh down).
  const { top, step } = niceScale(Math.max(upMax, downMax));
  const upTop = upMax > 0 ? Math.ceil(upMax / step) * step : step;
  const downTop = downMax > 0 ? Math.ceil(downMax / step) * step : 0;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const span = upTop + downTop || top;
  const y = (v: number) => PAD.top + ((upTop - v) / span) * plotH; // v < 0 below the axis
  const slot = rows.length ? plotW / rows.length : 0;
  const barW = Math.max(2, Math.min(20, slot - 2));
  const ticks: number[] = [];
  for (let t = -downTop; t <= upTop + 1e-9; t += step) ticks.push(Math.round(t * 1000) / 1000);
  const labelEvery = slot >= 22 ? 1 : 5;
  const showLabel = (i: number) => labelEvery === 1 || i === 0 || i === rows.length - 1 || (i + 1) % labelEvery === 0;

  const h = hover != null ? rows[hover] : null;
  const colX = hover != null ? PAD.left + slot * hover : 0;
  const tipRight = hover != null && hover < rows.length / 2;

  const stack = (r: Row, x: number, keys: SKey[], dir: 1 | -1) => {
    let acc = 0;
    return keys.map((k, j) => {
      const v = r.v[k];
      if (v <= 0) return null;
      const y0 = y(dir * acc);
      acc += v;
      const y1 = y(dir * acc);
      const last = keys.slice(j + 1).every((kk) => r.v[kk] <= 0);
      const gap = j > 0 ? 2 : 0; // surface gap between segments
      const top = Math.min(y0, y1);
      const hgt = Math.abs(y1 - y0) - gap;
      if (hgt <= 0) return null;
      const s = SERIES.find((x) => x.k === k)!;
      return (
        <Bar
          key={k}
          x={x}
          y={dir === 1 ? top : top + gap}
          w={barW}
          h={hgt}
          color={s.color}
          round={last ? (dir === 1 ? 'top' : 'bottom') : 'none'}
        />
      );
    });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 mb-2">
        {SERIES.map((s) => (
          <span key={s.k} className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
        <span className="ml-auto text-gray-400">{unit}</span>
      </div>
      <p className="text-[11px] text-gray-400 mb-1">Trên trục: cấp cho nhà · Dưới trục: sạc pin và đẩy lưới</p>
      <div ref={ref} className="relative w-full select-none" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label="Biểu đồ điện năng hybrid">
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(t)}
                  y2={y(t)}
                  stroke={t === 0 ? '#b8b7b3' : '#ecebe8'}
                  strokeWidth={1}
                />
                <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="#6b6a66">
                  {fmt(Math.abs(t))}
                </text>
              </g>
            ))}
            {rows.map((r, i) => {
              const cx = PAD.left + slot * i + slot / 2;
              const x = cx - barW / 2;
              return (
                <g key={r.key} opacity={hover != null && hover !== i ? 0.45 : 1}>
                  {stack(r, x, ['edis', 'eimp'], 1)}
                  {stack(r, x, ['echg', 'eexp'], -1)}
                  {showLabel(i) && (
                    <text x={cx} y={HEIGHT - 6} textAnchor="middle" fontSize={11} fill="#6b6a66">
                      {r.label}
                    </text>
                  )}
                  <rect
                    x={PAD.left + slot * i}
                    y={PAD.top}
                    width={slot}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => setHover(hover === i ? null : i)}
                  />
                </g>
              );
            })}
          </svg>
        )}
        {h && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg bg-white shadow-lg border border-gray-200 px-3 py-2 text-xs"
            style={tipRight ? { top: 0, left: colX + slot + 6 } : { top: 0, right: width - colX + 6 }}
          >
            <p className="font-semibold text-gray-900 mb-1">{h.title}</p>
            {h.has ? (
              SERIES.map((s) => (
                <div key={s.k} className="flex items-center gap-2 min-w-[150px]">
                  <span className="inline-block w-2 h-2 rounded-sm" style={{ background: s.color }} />
                  <span className="text-gray-600">{s.label}</span>
                  <span className="ml-auto tabular-nums text-gray-900">{fmt(h.v[s.k])} kWh</span>
                </div>
              ))
            ) : (
              <p className="text-gray-500">Không có dữ liệu</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// 4px rounded data end (top above the axis, bottom below it); flat at the axis.
function Bar({
  x,
  y,
  w,
  h,
  color,
  round,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  round: 'top' | 'bottom' | 'none';
}) {
  if (h <= 0) return null;
  const r = round === 'none' ? 0 : Math.min(4, w / 2, h);
  const d =
    round === 'bottom'
      ? `M${x},${y} H${x + w} V${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} H${x + r} Q${x},${y + h} ${x},${y + h - r} Z`
      : `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  return <path d={d} fill={color} />;
}

function Table({ rows }: { rows: Row[] }) {
  const withData = rows.filter((r) => r.has);
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-600">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Thời gian</th>
            {SERIES.map((s) => (
              <th key={s.k} className="px-3 py-2 text-right font-medium whitespace-nowrap">
                {s.label} (kWh)
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 bg-white/60">
          {withData.map((r) => (
            <tr key={r.key}>
              <td className="px-3 py-2 text-gray-900 whitespace-nowrap">{r.title}</td>
              {SERIES.map((s) => (
                <td key={s.k} className="px-3 py-2 text-right tabular-nums">
                  {fmt(r.v[s.k])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
