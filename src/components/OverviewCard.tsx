import type { ReactNode } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { getEnergyOverview, getHybridEnergy } from '../services/api';
import { DeviceKindIcon, KIND_TONE, type DeviceKind } from './ui/DeviceKindIcon';

// Thẻ tổng quan đầu trang Thiết bị (giống app): sơ đồ năng lượng hôm nay của
// từng loại máy, lõi giữa là số máy đang chạy. Số liệu lấy từ API thật:
// hoà lưới = /energy-overview, hybrid = tổng /hybrids/:id/energy của các máy.

type Tone = 'battery' | 'grid' | 'home' | 'solar';
const TONE: Record<Tone, { soft: string; fg: string; line: string }> = {
  battery: { soft: 'bg-energy-battery-soft', fg: 'text-energy-battery', line: '#12B07C' },
  grid: { soft: 'bg-energy-grid-soft', fg: 'text-energy-grid', line: '#5F6BE0' },
  home: { soft: 'bg-energy-home-soft', fg: 'text-energy-home', line: '#EC7A4F' },
  solar: { soft: 'bg-energy-solar-soft', fg: 'text-energy-solar', line: '#E8A317' },
};

const GLYPH: Record<Tone, ReactNode> = {
  battery: (
    <>
      <rect x="2" y="7" width="17" height="10" rx="2.5" />
      <path d="M21.5 10.5v3M6 10v4M9.5 10v4M13 10v4" />
    </>
  ),
  grid: <path d="M8 21 12 3l4 18M9.5 14h5M10.5 9h3M6 7h12" />,
  home: (
    <>
      <path d="M3 11 12 4l9 7" />
      <path d="M5 10v10h14V10" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  solar: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
};

/** Ô vị trí: trái (L), phải trên (R1), phải dưới (R2), lõi (HUB). */
type Slot = 'L' | 'R1' | 'R2' | 'HUB';
interface Node {
  slot: Exclude<Slot, 'HUB'>;
  tone: Tone;
  label: string;
  value: string;
}
/** Đường nối kèm hướng điện (from → to). Số cả ngày nên chỉ vẽ tĩnh, không chạy chấm. */
interface Link {
  from: Slot;
  to: Slot;
  tone: Tone;
  active: boolean;
  /** false = điện chạy cả hai chiều trong ngày: không vẽ mũi tên. */
  arrow?: boolean;
}

const kwh = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const vnd = (v: number) => `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tr đ`;

function nowGmt7() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

function NodeView({ n }: { n: Node }) {
  const t = TONE[n.tone];
  return (
    <div className="flex w-20 flex-col items-center gap-1 text-center">
      <span className={`flex h-12 w-12 items-center justify-center rounded-full ${t.soft} ${t.fg}`}>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-6 w-6"
          aria-hidden="true"
        >
          {GLYPH[n.tone]}
        </svg>
      </span>
      <span className="text-sm font-bold text-gray-900">{n.value}</span>
      <span className="text-xs text-gray-500">{n.label}</span>
    </div>
  );
}

// Bố cục cố định 320 px (vừa màn điện thoại): cột nút rộng 80, lõi 96 ở giữa.
const W = 320;
const H = 240;
const NODE_ICON = 48; // đường kính biểu tượng nút
const NODE_H = 92; // biểu tượng + giá trị + nhãn
const HUB_R = 48;

const CX: Record<Slot, number> = { L: 40, R1: W - 40, R2: W - 40, HUB: W / 2 };
const CY: Record<Slot, number> = {
  L: (H - NODE_H) / 2 + NODE_ICON / 2,
  R1: NODE_ICON / 2,
  R2: H - NODE_H + NODE_ICON / 2,
  HUB: H / 2,
};
const rad = (s: Slot) => (s === 'HUB' ? HUB_R : NODE_ICON / 2);

/** Đường từ mép ô a tới mép ô b, có mũi tên ở đầu b cho biết hướng điện. */
function pathOf(a: Slot, b: Slot) {
  if (Math.abs(CX[a] - CX[b]) < 1) {
    const down = CY[b] > CY[a];
    const y1 = CY[a] + (down ? NODE_H - NODE_ICON / 2 + 2 : -rad(a));
    const y2 = CY[b] + (down ? -rad(b) - 4 : NODE_H - NODE_ICON / 2 + 6);
    return `M${CX[a]} ${y1} L${CX[b]} ${y2}`;
  }
  const sx = CX[b] > CX[a] ? 1 : -1;
  const x1 = CX[a] + sx * rad(a);
  const x2 = CX[b] - sx * (rad(b) + 4);
  const mx = (x1 + x2) / 2;
  return `M${x1} ${CY[a]} C ${mx} ${CY[a]}, ${mx} ${CY[b]}, ${x2} ${CY[b]}`;
}

function Links({ links }: { links: Link[] }) {
  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      className="pointer-events-none absolute inset-0"
      aria-hidden="true"
    >
      <defs>
        {(Object.keys(TONE) as Tone[]).map((t) => (
          <marker
            key={t}
            id={`ov-arrow-${t}`}
            viewBox="0 0 10 10"
            refX="5"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M0 0 L10 5 L0 10 z" fill={TONE[t].line} />
          </marker>
        ))}
      </defs>
      {links.map((l, i) => (
        <path
          key={i}
          d={pathOf(l.from, l.to)}
          fill="none"
          stroke={l.active ? TONE[l.tone].line : '#D5DAE1'}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeDasharray="2 8"
          markerEnd={l.active && l.arrow !== false ? `url(#ov-arrow-${l.tone})` : undefined}
        />
      ))}
    </svg>
  );
}

function Flow({ nodes, links, online, total }: { nodes: Node[]; links: Link[]; online: number; total: number }) {
  const live = online > 0;
  const at = (slot: Slot) => nodes.find((n) => n.slot === slot);
  const L = at('L');
  const R1 = at('R1');
  const R2 = at('R2');
  return (
    <div
      className="relative mx-auto flex items-center justify-between"
      style={{ width: W, height: nodes.length ? H : 144 }}
    >
      {nodes.length > 0 && <Links links={links} />}
      <div className="relative z-10 flex h-full w-20 flex-col justify-center">{L && <NodeView n={L} />}</div>
      <div
        className={`relative z-10 flex h-24 w-24 flex-col items-center justify-center rounded-full text-white ${live ? 'hub-pulse' : ''}`}
        style={{
          background: 'radial-gradient(circle at 35% 30%, #5AADFF, #1D8DFD 55%, #0B84D8)',
          boxShadow: '0 0 0 8px rgba(29,141,253,.14)',
        }}
      >
        <span className="text-xl font-bold leading-none">
          {online}/{total}
        </span>
        <span className="mt-1 text-[11px] opacity-90">máy chạy</span>
      </div>
      <div className="relative z-10 flex h-full w-20 flex-col justify-between">
        {R1 && <NodeView n={R1} />}
        {R2 && <NodeView n={R2} />}
      </div>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-gray-100 px-3 py-2.5">
      <p className="truncate text-xs text-gray-600">{label}</p>
      <p className="mt-0.5 truncate text-lg font-bold text-gray-900">
        {value} {unit && <span className="text-xs font-medium text-gray-500">{unit}</span>}
      </p>
    </div>
  );
}

export function OverviewCard({ kind, deviceIds, online }: { kind: DeviceKind; deviceIds: string[]; online: number }) {
  const total = deviceIds.length;
  const now = nowGmt7();

  const inv = useQuery({
    queryKey: ['energy-overview', now.year, now.month, 'tiered'],
    queryFn: () => getEnergyOverview(now.year, now.month, 'tiered'),
    enabled: kind === 'inverter' && total > 0,
    refetchInterval: 60_000,
  });
  const hyb = useQueries({
    queries: (kind === 'hybrid' ? deviceIds : []).map((id) => ({
      queryKey: ['hybrid-energy-today', id],
      queryFn: () => getHybridEnergy(id),
      refetchInterval: 60_000,
    })),
  });

  let nodes: Node[] = [];
  let links: Link[] = [];
  let stats: { label: string; value: string; unit?: string }[] = [];
  let link: { to: string; label: string } | null = null;

  if (kind === 'inverter') {
    const o = inv.data;
    // Hoà lưới: Pin → Biến tần → Nhà, Lưới → Nhà (máy không sạc pin, số cả ngày).
    nodes = [
      { slot: 'L', tone: 'battery', label: 'Xả hôm nay', value: o ? `${kwh(o.today.generatedKwh)} kWh` : '—' },
      { slot: 'R1', tone: 'home', label: 'Tiêu thụ', value: o ? `${kwh(o.today.consumptionKwh)} kWh` : '—' },
      { slot: 'R2', tone: 'grid', label: 'Lấy lưới', value: o ? `${kwh(o.today.gridKwh)} kWh` : '—' },
    ];
    const gen = (o?.today.generatedKwh ?? 0) > 0;
    links = [
      { from: 'L', to: 'HUB', tone: 'battery', active: gen },
      { from: 'HUB', to: 'R1', tone: 'home', active: gen },
      { from: 'R2', to: 'R1', tone: 'grid', active: (o?.today.gridKwh ?? 0) > 0 },
    ];
    stats = [
      { label: 'Xả tháng này', value: o ? kwh(o.month.generatedKwh) : '—', unit: 'kWh' },
      { label: 'Tự cung cấp', value: o ? `${Math.round(o.today.selfSufficiency)}%` : '—' },
      { label: 'Tiết kiệm tháng', value: o ? vnd(o.month.savings) : '—' },
    ];
    link = { to: '/overview', label: 'Xem sản lượng' };
  } else if (kind === 'hybrid') {
    const sum = { edis: 0, echg: 0, eimp: 0, eexp: 0 };
    let ok = false;
    for (const q of hyb) {
      if (!q.data) continue;
      ok = true;
      sum.edis += q.data.today.edis;
      sum.echg += q.data.today.echg;
      sum.eimp += q.data.today.eimp;
      sum.eexp += q.data.today.eexp;
    }
    const v = (wh: number) => (ok ? `${kwh(wh / 1000)} kWh` : '—');
    // Hybrid: Pin ↔ Biến tần ↔ Lưới, Biến tần → Tải. Trong ngày pin vừa xả vừa sạc,
    // lưới vừa lấy vừa đẩy, nên mỗi nút ghi cả hai chiều và đường nối không có mũi tên.
    // Tải ≈ xả + lấy lưới − sạc − đẩy lưới (bỏ qua hao hụt).
    const load = Math.max(0, sum.edis + sum.eimp - sum.echg - sum.eexp);
    nodes = [
      { slot: 'L', tone: 'battery', label: ok ? `Xả · sạc ${kwh(sum.echg / 1000)}` : 'Pin', value: v(sum.edis) },
      { slot: 'R1', tone: 'grid', label: ok ? `Lấy · đẩy ${kwh(sum.eexp / 1000)}` : 'Lưới', value: v(sum.eimp) },
      { slot: 'R2', tone: 'home', label: 'Tải (ước tính)', value: v(load) },
    ];
    links = [
      { from: 'L', to: 'HUB', tone: 'battery', active: sum.edis + sum.echg > 0, arrow: false },
      { from: 'R1', to: 'HUB', tone: 'grid', active: sum.eimp + sum.eexp > 0, arrow: false },
      { from: 'HUB', to: 'R2', tone: 'home', active: load > 0 },
    ];
  } else {
    stats = [
      { label: 'Trực tuyến', value: String(online), unit: `/ ${total} máy` },
      { label: 'Mất kết nối', value: String(Math.max(0, total - online)), unit: 'máy' },
    ];
  }

  const t = KIND_TONE[kind];
  return (
    <section
      aria-label={`Tổng quan ${t.label}`}
      className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"
      style={{ backgroundImage: 'radial-gradient(circle at 0% 0%, rgba(29,141,253,0.08), transparent 45%)' }}
    >
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${t.bg} ${t.fg}`}>
          <DeviceKindIcon kind={kind} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-gray-900">{t.label} · hôm nay</h2>
          <p className="flex items-center gap-1.5 text-xs font-semibold">
            <span className={`h-1.5 w-1.5 rounded-full ${online > 0 ? 'bg-green-500' : 'bg-gray-400'}`} />
            <span className={online > 0 ? 'text-green-700' : 'text-gray-500'}>
              {online > 0 ? 'Trực tiếp' : 'Chưa có máy trực tuyến'}
            </span>
          </p>
        </div>
        {link && (
          <Link
            to={link.to}
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-blue-700 hover:text-blue-800"
          >
            {link.label}
            <ChevronRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {kind !== 'charger' ? (
        <div className="mt-4">
          <Flow nodes={nodes} links={links} online={online} total={total} />
        </div>
      ) : (
        <div className="mt-4 flex justify-center">
          <Flow nodes={[]} links={[]} online={online} total={total} />
        </div>
      )}

      {stats.length > 0 && (
        <div className={`mt-4 grid gap-2 ${stats.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {stats.map((s) => (
            <Stat key={s.label} {...s} />
          ))}
        </div>
      )}
    </section>
  );
}
