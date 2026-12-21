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

interface Node {
  tone: Tone;
  label: string;
  value: string;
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
const NODE_ICON = 48; // đường kính biểu tượng nút
const NODE_H = 92; // biểu tượng + giá trị + nhãn
const HUB_R = 48;

/** Đường cong nối từ mép biểu tượng nút tới mép lõi, chấm chạy khi có máy trực tuyến. */
function Links({ left, right, live, h }: { left: Node[]; right: Node[]; live: boolean; h: number }) {
  const iconY = (n: number) =>
    n === 1 ? [(h - NODE_H) / 2 + NODE_ICON / 2] : [NODE_ICON / 2, h - NODE_H + NODE_ICON / 2];
  const hubY = h / 2;
  const curve = (x1: number, y1: number, x2: number, y2: number) =>
    `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;
  const line = (key: string, d: string, tone: Tone) => (
    <path
      key={key}
      d={d}
      fill="none"
      stroke={live ? TONE[tone].line : '#D5DAE1'}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeDasharray="2 8"
      className={live ? 'flow-dots' : ''}
    />
  );
  return (
    <svg
      width={W}
      height={h}
      viewBox={`0 0 ${W} ${h}`}
      className="pointer-events-none absolute inset-0"
      aria-hidden="true"
    >
      {left.map((n, i) => line(`l${i}`, curve(40 + NODE_ICON / 2, iconY(left.length)[i], W / 2 - HUB_R, hubY), n.tone))}
      {right.map((n, i) =>
        line(`r${i}`, curve(W / 2 + HUB_R, hubY, W - 40 - NODE_ICON / 2, iconY(right.length)[i]), n.tone)
      )}
    </svg>
  );
}

function Flow({ left, right, online, total }: { left: Node[]; right: Node[]; online: number; total: number }) {
  const live = online > 0;
  const h = left.length > 1 || right.length > 1 ? 240 : 144;
  const col = (ns: Node[]) => (
    <div className={`relative z-10 flex h-full w-20 flex-col ${ns.length > 1 ? 'justify-between' : 'justify-center'}`}>
      {ns.map((n) => (
        <NodeView key={n.label} n={n} />
      ))}
    </div>
  );
  return (
    <div className="relative mx-auto flex items-center justify-between" style={{ width: W, height: h }}>
      <Links left={left} right={right} live={live} h={h} />
      {col(left)}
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
      {col(right)}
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

  let left: Node[] = [];
  let right: Node[] = [];
  let stats: { label: string; value: string; unit?: string }[] = [];
  let link: { to: string; label: string } | null = null;

  if (kind === 'inverter') {
    const o = inv.data;
    left = [{ tone: 'battery', label: 'Xả hôm nay', value: o ? `${kwh(o.today.generatedKwh)} kWh` : '—' }];
    right = [
      { tone: 'grid', label: 'Lấy lưới', value: o ? `${kwh(o.today.gridKwh)} kWh` : '—' },
      { tone: 'home', label: 'Tiêu thụ', value: o ? `${kwh(o.today.consumptionKwh)} kWh` : '—' },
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
    left = [
      { tone: 'battery', label: 'Xả pin', value: v(sum.edis) },
      { tone: 'solar', label: 'Sạc pin', value: v(sum.echg) },
    ];
    right = [
      { tone: 'grid', label: 'Lấy lưới', value: v(sum.eimp) },
      { tone: 'grid', label: 'Đẩy lưới', value: v(sum.eexp) },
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
          <Flow left={left} right={right} online={online} total={total} />
        </div>
      ) : (
        <div className="mt-4 flex justify-center">
          <Flow left={[]} right={[]} online={online} total={total} />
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
