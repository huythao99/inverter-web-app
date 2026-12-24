import type { HybridLatest } from '../../types';
import { ACTIVE_W, IST_LABEL, hybridFlow, num } from '../../services/hinvlf';
import { EnergyFlow, LivePill, StatTile } from '../ui/EnergyUi';
import { CARD } from './styles';

// "Luồng năng lượng" của hybrid, cùng sơ đồ với hoà lưới và app: pin + lưới bên
// trái, biến tần ở giữa, nhà bên phải.
// PINV: + xả pin, − sạc pin. PGRID (qua CT): + lấy lưới, − đẩy lưới.

const n = (raw: string | undefined, digits = 0) => num(raw)?.toFixed(digits).replace('.', ',') ?? '--';
const watt = (v: number | undefined) => (v === undefined ? '--' : `${Math.round(Math.abs(v))} W`);

export function HybridEnergyFlow({ latest, online }: { latest?: HybridLatest; online: boolean }) {
  const t = latest?.tlm ?? {};
  const flow = hybridFlow(t);
  const { pinv, pgrid, load } = flow;
  const vbat = num(t.VBAT);
  // Giao thức mục 6: dòng pin không đo trực tiếp, IBAT ≈ PINV / VBAT.
  const ibat = pinv !== undefined && vbat ? Math.abs(pinv) / vbat : undefined;

  return (
    <section className={`${CARD} p-4`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-base font-semibold text-gray-900">Luồng năng lượng</h4>
        {(!online || t.IST) && <LivePill online={online} text={IST_LABEL[t.IST ?? ''] ?? t.IST} />}
      </div>

      <div className={online ? '' : 'opacity-[0.78]'}>
        <EnergyFlow
          live={online}
          hubGlyph="hybrid"
          hubValue={watt(pinv)}
          hubLabel="Biến tần"
          left={[
            {
              kind: 'battery',
              value: watt(pinv),
              label: flow.batteryState ? `Pin · ${flow.batteryState}` : 'Pin',
              detail: `${n(t.VBAT, 1)} V${ibat === undefined ? '' : ` · ${ibat.toFixed(1).replace('.', ',')} A`}`,
              active: Math.abs(pinv ?? 0) >= ACTIVE_W,
              toHub: (pinv ?? 0) > -ACTIVE_W, // xả: pin → biến tần
            },
            {
              kind: 'grid',
              value: watt(pgrid),
              label: flow.gridState || 'Lưới',
              detail: `${n(t.VGRID)} V`,
              active: flow.gridActive,
              toHub: (pgrid ?? 0) > -ACTIVE_W, // lấy lưới: lưới → biến tần
            },
          ]}
          right={[
            {
              kind: 'home',
              value: watt(load),
              label: 'Nhà · ước tính',
              detail: `${n(t.VOUT)} V`,
              active: (load ?? 0) >= ACTIVE_W,
              toHub: false,
            },
          ]}
        />
        <div className="mt-3.5 grid grid-cols-[1.4fr_1fr_1fr] gap-2">
          <StatTile label="Nhiệt độ" value={`${n(t.T, 1)} / ${n(t.T2, 1)}`} unit="°C" />
          <StatTile label="Quạt" value={n(t.FAN)} unit="%" />
          <StatTile label="Tần số" value={n(t.F, 2)} unit="Hz" />
        </div>
      </div>
    </section>
  );
}
