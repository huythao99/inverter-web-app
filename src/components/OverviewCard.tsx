import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { getEnergyOverview, getHybridEnergy, getShareGroups } from '../services/api';
import { DeviceKindIcon, KIND_TONE, type DeviceKind } from './ui/DeviceKindIcon';
import { EnergyFlow, StatTile, type FlowNode, type Glyph } from './ui/EnergyUi';
import { gridLinesOf, useLiveTotals } from '../hooks/useLiveTotals';
import type { OnlineState } from '../hooks/useDevicesOnline';

// Thẻ tổng quan đầu trang Thiết bị, giống DeviceOverviewCard của app: sơ đồ là
// công suất tức thời cộng các máy đang trực tuyến cùng loại, các ô bên dưới là
// điện năng (hoà lưới = /energy-overview, hybrid = tổng /hybrids/:id/energy).

const kwh = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const vnd = (v: number) =>
  v >= 1e6
    ? { value: (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 }), unit: 'tr đ' }
    : { value: Math.round(v).toLocaleString('vi-VN'), unit: 'đ' };

/** "412 W", "1,9 kW" (fmtPower của app). */
function power(w: number): string {
  const a = Math.abs(w);
  return a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1).replace('.', ',')} kW` : `${Math.round(a)} W`;
}

/** Nhà = tổng hai số đang hiện, để cộng lại thấy khớp dù đã làm tròn. */
function sumShown(total: number, a: number, b: number): number {
  const s = Math.round(a) + Math.round(b);
  return s >= 0 && Math.abs(s - total) <= 2 ? s : total;
}

function nowGmt7() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

export function OverviewCard({
  kind,
  deviceIds,
  online,
}: {
  kind: DeviceKind;
  deviceIds: string[];
  online: Record<string, OnlineState>;
}) {
  const total = deviceIds.length;
  // Nhóm chia sẻ công suất = các máy chung một đường điện (chỉ hoà lưới).
  const groups = useQuery({ queryKey: ['share-groups'], queryFn: getShareGroups, enabled: kind === 'inverter' }).data;
  const lines = useMemo(() => gridLinesOf(kind === 'inverter' ? (groups ?? []) : []), [kind, groups]);
  const t = useLiveTotals(kind, deviceIds, online, lines);
  const live = t.online > 0;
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

  const running = `${t.online}/${total} máy chạy`;
  let left: FlowNode[];
  let right: FlowNode[];
  let hub: { glyph: Glyph; value: string; label: string };
  let stats: { label: string; value: string; unit?: string }[];

  if (kind === 'inverter') {
    // Hoà lưới: pin xả qua biến tần vào đường điện nhà; lưới nối với nhà (lấy:
    // lưới → nhà, đẩy: nhà → lưới). Vòng giữa là nhà dùng.
    const exporting = t.grid <= -30;
    hub = { glyph: 'home', value: power(t.home), label: `Nhà dùng\n${running}` };
    left = [
      {
        kind: 'battery',
        value: power(t.battery),
        label: t.battery >= 10 ? 'Pin xả' : 'Pin nghỉ',
        active: t.battery >= 10,
        toHub: true,
      },
    ];
    right = [
      {
        kind: 'grid',
        value: power(t.grid),
        label: exporting ? 'Đẩy lưới' : t.grid >= 30 ? 'Lấy lưới' : 'Lưới chờ',
        active: Math.abs(t.grid) >= 30,
        toHub: !exporting,
      },
    ];
    const o = inv.data;
    stats = [
      { label: 'Pin xả hôm nay', value: o ? kwh(o.today.generatedKwh) : '—', unit: 'kWh' },
      { label: 'Tháng này', value: o ? kwh(o.month.generatedKwh) : '—', unit: 'kWh' },
      { label: 'Tiết kiệm', ...(o ? vnd(o.month.savings) : { value: '—' }) },
    ];
  } else if (kind === 'hybrid') {
    // Hybrid: vòng giữa là tổng công suất qua biến tần, nhà ở bên phải.
    const exporting = t.grid < -10;
    hub = { glyph: 'hybrid', value: power(t.hub), label: running };
    left = [
      {
        kind: 'battery',
        value: power(t.battery),
        label: t.battery <= -10 ? 'Pin sạc' : t.battery >= 10 ? 'Pin xả' : 'Pin nghỉ',
        active: Math.abs(t.battery) >= 10,
        toHub: t.battery >= 0,
      },
      {
        kind: 'grid',
        value: power(t.grid),
        label: exporting ? 'Đẩy lưới' : t.grid >= 10 ? 'Lấy lưới' : 'Lưới chờ',
        active: Math.abs(t.grid) >= 10,
        toHub: !exporting,
      },
    ];
    right = [
      {
        kind: 'home',
        value: power(sumShown(t.home, t.battery, t.grid)),
        label: 'Nhà dùng',
        active: t.home >= 10,
        toHub: false,
      },
    ];
    const days = hyb.flatMap((q) => (q.data ? [q.data.today] : []));
    const day = (k: 'edis' | 'eimp' | 'eexp') => (days.length ? kwh(days.reduce((s, d) => s + d[k], 0) / 1000) : '—');
    stats = [
      { label: 'Pin xả hôm nay', value: day('edis'), unit: 'kWh' },
      { label: 'Lấy lưới hôm nay', value: day('eimp'), unit: 'kWh' },
      { label: 'Đẩy lưới hôm nay', value: day('eexp'), unit: 'kWh' },
    ];
  } else {
    const volt = t.volt === undefined ? '—' : t.volt.toFixed(1).replace('.', ',');
    hub = { glyph: 'charger', value: power(t.hub), label: `${t.online}/${total} máy sạc` };
    left = [{ kind: 'solar', value: power(t.solar), label: 'Tấm pin', active: t.solar >= 5, toHub: true }];
    right = [
      {
        kind: 'battery',
        value: t.volt === undefined ? power(t.hub) : `${volt} V`,
        label: 'Ắc quy',
        active: t.hub >= 5,
        toHub: false,
      },
    ];
    stats = [
      { label: 'Tấm pin', value: String(Math.round(t.solar)), unit: 'W' },
      { label: 'Sạc vào', value: String(Math.round(t.hub)), unit: 'W' },
      { label: 'Ắc quy', value: volt, unit: 'V' },
    ];
  }

  const tone = KIND_TONE[kind];
  return (
    <section
      aria-label={`Tổng quan ${tone.label}`}
      className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${tone.bg} ${tone.fg}`}>
          <DeviceKindIcon kind={kind} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-gray-900">{tone.label}</h2>
          <p className="flex items-center gap-1.5 text-xs font-semibold">
            <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-green-500' : 'bg-gray-400'}`} />
            <span className={live ? 'text-green-700' : 'text-gray-500'}>
              {live ? 'Trực tiếp' : 'Chưa có máy trực tuyến'}
            </span>
          </p>
        </div>
        {kind === 'inverter' && (
          <Link
            to="/overview"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-blue-700 hover:text-blue-800"
          >
            Sản lượng
            <ChevronRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      <div className="mt-4">
        <EnergyFlow
          left={left}
          right={right}
          hubGlyph={hub.glyph}
          hubValue={hub.value}
          hubLabel={hub.label}
          live={live}
        />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <StatTile key={s.label} {...s} />
        ))}
      </div>
    </section>
  );
}
