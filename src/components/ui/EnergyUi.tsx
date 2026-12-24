import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Thermometer } from 'lucide-react';

// Khối sơ đồ năng lượng + ô số liệu, cùng thiết kế với app (energy_ui.dart,
// OverviewFlow trong device_overview_card.dart).

export type EnergyKind = 'solar' | 'battery' | 'grid' | 'home';
export type Glyph = EnergyKind | 'hybrid' | 'charger';

const STYLE: Record<EnergyKind, { color: string; soft: string; border: string; line: string }> = {
  solar: { color: '#C98A00', soft: '#FFF5DC', border: '#F2DDA0', line: '#E8A317' },
  battery: { color: '#0E9F6E', soft: '#E7F6EF', border: '#BFE6D4', line: '#12B07C' },
  grid: { color: '#4F5BD5', soft: '#ECEEFC', border: '#C9CEF5', line: '#5F6BE0' },
  home: { color: '#E0663B', soft: '#FDEEE8', border: '#F5CDBD', line: '#EC7A4F' },
};

// Nét 24×24 giống DeviceKindIcon của app.
const GLYPH: Record<Glyph, ReactElement> = {
  battery: (
    <>
      <rect x="2" y="7" width="17" height="10" rx="2" />
      <path d="M22 11v2M6 10v4M10 10v4" />
    </>
  ),
  grid: <path d="M7 21 10 3h4l3 18M5 8h14M6 14h12" />,
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
      <path d="M12.5 11l-2 3h3l-2 3" />
    </>
  ),
  solar: <path d="M3 20h18M4 16 6 6h12l2 10zM9.5 6l-1 10M14.5 6l1 10M5 11h14" />,
  hybrid: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2.5" />
      <path d="M9.5 16.5v-9M7.3 9.7l2.2-2.2 2.2 2.2M14.5 7.5v9M12.3 14.3l2.2 2.2 2.2-2.2" />
    </>
  ),
  charger: (
    <>
      <rect x="2" y="7" width="17" height="10" rx="2" />
      <path d="M22 10.5v3M11.8 8.8l-3.2 3.6h3.6l-2.6 3" />
    </>
  ),
};

function GlyphIcon({ glyph, size }: { glyph: Glyph; size: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {GLYPH[glyph]}
    </svg>
  );
}

/** Cỡ chữ để [text] vừa bề ngang [max] px trên một dòng (như FittedBox của app). */
const fit = (text: string, size: number, max: number, em = 0.6) =>
  Math.max(9, Math.min(size, max / (text.length * em)));

export interface FlowNode {
  kind: EnergyKind;
  value: string;
  label: string;
  /** Dòng số liệu phụ dưới nhãn ("52,3 V · 10,2 A"). */
  detail?: string;
  /** Có dòng điện. */
  active: boolean;
  /** Điện chạy từ nút vào vòng giữa. */
  toHub: boolean;
}

const RING = 40;
const HUB = 84;
const VALUE_H = 20;
const LINE_H = 16;

/**
 * Sơ đồ ngang: 1–2 nút mỗi bên, vòng tổng ở giữa; chấm chạy dọc đường nối theo
 * chiều dòng điện. [live] = false: có màu nhưng chấm không chạy.
 */
export function EnergyFlow({
  left,
  right,
  hubValue,
  hubLabel,
  hubGlyph,
  live,
}: {
  left: FlowNode[];
  right: FlowNode[];
  hubValue: string;
  hubLabel: string;
  hubGlyph?: Glyph;
  live: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const detailed = [...left, ...right].some((n) => n.detail);
  const textH = VALUE_H + LINE_H * (detailed ? 2 : 1);
  const two = left.length > 1 || right.length > 1;
  const lower = 20 + RING / 2 + 6 + textH + 12 + RING / 2;
  const hubY = two ? (20 + lower) / 2 + 8 : 52;
  const height = two ? lower + RING / 2 + 6 + textH + 14 : 52 + HUB / 2 + 8 + LINE_H * 2;
  const cx = w / 2;
  const sideW = detailed ? Math.min(140, Math.max(84, (w - HUB - 12) / 2)) : 96;
  const hubLabelW = Math.min(220, Math.max(HUB, w - 2 * sideW - 8));

  const placed = [
    ...left.map((n, i) => ({ n, i, count: left.length, isLeft: true })),
    ...right.map((n, i) => ({ n, i, count: right.length, isLeft: false })),
  ].map(({ n, i, count, isLeft }) => {
    const y = count === 1 ? (two ? hubY - 16 : 40) : i === 0 ? 20 : lower;
    const x = isLeft ? RING / 2 + 12 : w - RING / 2 - 12;
    const ty = hubY + (y - hubY) * 0.3;
    const a = { x: isLeft ? x + RING / 2 + 2 : x - RING / 2 - 2, y };
    const b = { x: isLeft ? cx - HUB / 2 + 2 : cx + HUB / 2 - 2, y: ty };
    // Vẽ từ nguồn tới đích, nên chấm luôn chạy xuôi theo đường.
    const [from, to] = n.toHub ? [a, b] : [b, a];
    const dx = (to.x - from.x) * 0.45;
    const d = `M${from.x} ${from.y} C${from.x + dx} ${from.y} ${to.x - dx} ${to.y} ${to.x} ${to.y}`;
    return { n, x, y, d, isLeft };
  });

  return (
    <div ref={ref} className="relative mx-auto w-full max-w-md" style={{ height }}>
      {w > 0 && (
        <>
          <svg width={w} height={height} className="pointer-events-none absolute inset-0" aria-hidden="true">
            {placed.map(({ n, d }, i) => (
              <g key={i} fill="none" strokeLinecap="round">
                <path d={d} strokeWidth={4} stroke={n.active ? `${STYLE[n.kind].border}99` : '#E3E6EB'} />
                {live && n.active && <path d={d} strokeWidth={4.4} stroke={STYLE[n.kind].line} className="flow-dots" />}
              </g>
            ))}
          </svg>

          {placed.map(({ n, x, y, isLeft }, i) => (
            <div key={i}>
              <span
                className="absolute flex items-center justify-center rounded-full"
                style={{
                  left: x - RING / 2,
                  top: y - RING / 2,
                  width: RING,
                  height: RING,
                  color: STYLE[n.kind].color,
                  background: STYLE[n.kind].soft,
                  border: `1.5px solid ${STYLE[n.kind].border}`,
                  boxShadow: `0 0 0 6px ${STYLE[n.kind].border}6E`,
                }}
              >
                <GlyphIcon glyph={n.kind} size={19} />
              </span>
              <div
                className={`absolute whitespace-nowrap tabular-nums ${isLeft ? 'left-0 text-left' : 'right-0 text-right'}`}
                style={{ top: y + RING / 2 + 6, width: sideW }}
              >
                <p
                  className="font-bold text-gray-900"
                  style={{ fontSize: fit(n.value, 16, sideW), lineHeight: `${VALUE_H}px` }}
                >
                  {n.value}
                </p>
                <p
                  className="text-gray-600"
                  style={{ fontSize: fit(n.label, 12, sideW, 0.54), lineHeight: `${LINE_H}px` }}
                >
                  {n.label}
                </p>
                {n.detail && (
                  <p
                    className="font-medium text-blue-700"
                    style={{ fontSize: fit(n.detail, 12, sideW, 0.54), lineHeight: `${LINE_H}px` }}
                  >
                    {n.detail}
                  </p>
                )}
              </div>
            </div>
          ))}

          <div
            className={`absolute flex flex-col items-center justify-center rounded-full text-white ${live ? 'hub-pulse' : ''}`}
            style={{
              left: cx - HUB / 2,
              top: hubY - HUB / 2,
              width: HUB,
              height: HUB,
              background: 'radial-gradient(circle at 35% 30%, #5AADFF, #1D8DFD 55%, #0B84D8)',
            }}
          >
            {hubGlyph && <GlyphIcon glyph={hubGlyph} size={24} />}
            <span
              className="whitespace-nowrap font-bold tabular-nums"
              style={{ fontSize: fit(hubValue, 18, HUB - 14), lineHeight: '22px' }}
            >
              {hubValue}
            </span>
          </div>
          <p
            className="absolute whitespace-pre-line text-center text-xs font-medium text-gray-600"
            style={{ left: cx - hubLabelW / 2, top: hubY + HUB / 2 + 8, width: hubLabelW }}
          >
            {hubLabel}
          </p>
        </>
      )}
    </div>
  );
}

/** Ô số liệu nền trắng, viền mảnh: nhãn nhỏ, số to, đơn vị. */
export function StatTile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-gray-200 bg-white px-2.5 py-2.5 sm:px-3">
      <p className="text-xs font-medium leading-tight text-gray-600">{label}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-1 text-[15px] font-semibold tabular-nums text-gray-900 sm:text-lg">
        <span className="whitespace-nowrap">{value}</span>
        {unit && <span className="text-[11px] font-normal text-gray-600 sm:text-xs">{unit}</span>}
      </p>
    </div>
  );
}

/** Nhãn trạng thái của thẻ sơ đồ. Mất kết nối: nói rõ số đang hiện là số cũ. */
export function LivePill({ online, text = 'Trực tiếp' }: { online: boolean; text?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        online ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
      }`}
    >
      <span
        className={`h-[7px] w-[7px] shrink-0 rounded-full ${online ? 'animate-pulse bg-green-500' : 'bg-gray-500'}`}
      />
      {online ? text : 'Số liệu lần cuối'}
    </span>
  );
}

// Cùng mốc với app (MosfetTempTile): máy hoà lưới không gửi ngưỡng, chỉ để tô màu.
const WARM_AT = 60;
const HOT_AT = 75;

/** Nhiệt độ MOSFET: số to, thanh mức và màu theo mức nóng. */
export function MosfetTempTile({ temp }: { temp: number }) {
  const known = temp > 0; // chưa nhận khung nào thì là 0
  const s = !known
    ? { text: 'Chưa có số liệu', fg: '#4F5966', bar: '#6B7482', soft: '#F1F3F6' }
    : temp >= HOT_AT
      ? { text: 'Nóng', fg: '#C22F2F', bar: '#D93C3C', soft: '#FDECEC' }
      : temp >= WARM_AT
        ? { text: 'Hơi nóng', fg: '#6B4A00', bar: '#E8A317', soft: '#FFF7E6' }
        : { text: 'Bình thường', fg: '#12803F', bar: '#12A150', soft: '#E3F6EC' };
  return (
    <div className="rounded-lg border p-3" style={{ background: s.soft, borderColor: `${s.bar}46` }}>
      <div className="flex items-center gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white"
          style={{ color: s.bar }}
        >
          <Thermometer className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900">Nhiệt độ MOSFET</p>
          <p className="text-xs font-medium" style={{ color: s.fg }}>
            {s.text}
          </p>
        </div>
        <p className="shrink-0 whitespace-nowrap font-bold tabular-nums" style={{ color: s.fg }}>
          <span className="text-2xl">{known ? temp.toFixed(1).replace('.', ',') : '--'}</span>
          <span className="text-[13px] font-semibold"> °C</span>
        </p>
      </div>
      {/* Thang 0–100 °C */}
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white" aria-hidden="true">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.min(100, Math.max(0, temp))}%`, background: s.bar }}
        />
      </div>
    </div>
  );
}
