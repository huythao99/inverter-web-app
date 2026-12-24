import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { getEnergyOverview, getHybridEnergy } from '../services/api';
import { DeviceKindIcon, KIND_TONE, type DeviceKind } from './ui/DeviceKindIcon';
import { EnergyFlow, StatTile, type FlowNode, type Glyph } from './ui/EnergyUi';

// Thẻ tổng quan đầu trang Thiết bị, cùng sơ đồ với app. Khác app: đây là điện
// năng cả ngày (kWh), không phải công suất tức thời, nên chấm không chạy.
// Hoà lưới = /energy-overview, hybrid = tổng /hybrids/:id/energy của các máy.

const kwh = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const vnd = (v: number) => `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tr đ`;

function nowGmt7() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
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

  const running = `${online}/${total}`;
  let left: FlowNode[] = [];
  let right: FlowNode[] = [];
  let hub: { glyph: Glyph; value: string; label: string } = { glyph: 'charger', value: running, label: 'máy chạy' };
  let stats: { label: string; value: string; unit?: string }[] = [];
  let link: { to: string; label: string } | null = null;

  if (kind === 'inverter') {
    const o = inv.data;
    const day = (v: number | undefined) => (v === undefined ? '—' : `${kwh(v)} kWh`);
    // Hoà lưới: pin xả vào đường điện nhà, lưới bù phần thiếu. Vòng giữa = nhà dùng.
    hub = {
      glyph: 'home',
      value: day(o?.today.consumptionKwh),
      label: `Nhà dùng\n${running} máy chạy`,
    };
    left = [
      {
        kind: 'battery',
        value: day(o?.today.generatedKwh),
        label: 'Xả hôm nay',
        active: (o?.today.generatedKwh ?? 0) > 0,
        toHub: true,
      },
    ];
    right = [
      {
        kind: 'grid',
        value: day(o?.today.gridKwh),
        label: 'Lấy lưới',
        active: (o?.today.gridKwh ?? 0) > 0,
        toHub: true,
      },
    ];
    stats = [
      { label: 'Xả tháng này', value: o ? kwh(o.month.generatedKwh) : '—', unit: 'kWh' },
      { label: 'Tự cung cấp', value: o ? `${Math.round(o.today.selfSufficiency)}%` : '—' },
      { label: 'Tiết kiệm tháng', value: o ? vnd(o.month.savings) : '—' },
    ];
    link = { to: '/overview', label: 'Sản lượng' };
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
    // Trong ngày pin vừa xả vừa sạc, lưới vừa lấy vừa đẩy: mỗi nút ghi cả hai.
    // Nhà ≈ xả + lấy lưới − sạc − đẩy lưới (bỏ qua hao hụt).
    const load = Math.max(0, sum.edis + sum.eimp - sum.echg - sum.eexp);
    // Vòng giữa = tổng nhà dùng, cùng nghĩa với thẻ hoà lưới.
    hub = { glyph: 'home', value: v(load), label: `Nhà · ước tính\n${running} máy chạy` };
    left = [
      {
        kind: 'battery',
        value: v(sum.edis),
        label: 'Pin xả',
        detail: `Sạc ${v(sum.echg)}`,
        active: sum.edis + sum.echg > 0,
        toHub: true,
      },
    ];
    right = [
      {
        kind: 'grid',
        value: v(sum.eimp),
        label: 'Lấy lưới',
        detail: `Đẩy ${v(sum.eexp)}`,
        active: sum.eimp + sum.eexp > 0,
        toHub: true,
      },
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
      className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${t.bg} ${t.fg}`}>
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

      <div className="mt-4">
        <EnergyFlow
          left={left}
          right={right}
          hubGlyph={hub.glyph}
          hubValue={hub.value}
          hubLabel={hub.label}
          live={false}
        />
      </div>

      {stats.length > 0 && (
        <div className={`mt-4 grid gap-2 ${stats.length === 3 ? 'grid-cols-[1.15fr_1fr_1.15fr]' : 'grid-cols-2'}`}>
          {stats.map((s) => (
            <StatTile key={s.label} {...s} />
          ))}
        </div>
      )}
    </section>
  );
}
