// HINVLF: khung tin ($TLM / $CFG ...), số, điện năng, luồng năng lượng.
import type { HinvlfFrame } from '../../types';

export const num = (v?: string | number | null): number | undefined => {
  if (v === undefined || v === null || v === '') return undefined;
  const x = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(x) ? x : undefined;
};

/** Parse "$NAK,SET,ERR=RANGE*xx" -> { type, words, items }. */
export function parseHinvlf(raw: string): { type: string; words: string[]; items: HinvlfFrame } | null {
  const t = (raw ?? '').trim();
  if (t[0] !== '$') return null;
  const star = t.lastIndexOf('*');
  const [type, ...rest] = t.slice(1, star === -1 ? undefined : star).split(',');
  if (!type) return null;
  const words: string[] = [];
  const items: HinvlfFrame = {};
  for (const it of rest) {
    const eq = it.indexOf('=');
    if (eq > 0) items[it.slice(0, eq)] = it.slice(eq + 1);
    else if (it) words.push(it);
  }
  return { type, words, items };
}

export const kwh = (wh?: number) =>
  wh === undefined ? '--' : (wh / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 });

/** Dưới mức này (W) coi như không có dòng: "Nghỉ", mũi tên đứng yên. */
export const ACTIVE_W = 10;

/**
 * Áp lưới dưới mức này là không có điện lưới, số W đo được chỉ là nhiễu. Mốc
 * của app, giao thức không có. GRID=0 một mình chưa đủ để nói mất lưới: nó chỉ
 * là áp / tần số ngoài khoảng cho phép hoà.
 */
const LOST_V = 50;

/** Relay lưới đang mở, máy tự phát. */
const ISLAND_IST = ['OFFGRID', 'SYNC', 'CLOSING'];

export interface HybridFlow {
  pinv?: number; // + xả pin / − sạc pin
  pgrid?: number; // + lấy lưới / − đẩy lưới (0 khi không có lưới)
  load?: number; // tải trong nhà, ≥ 0
  gridOk: boolean;
  /** Điện lưới đang đi vào / ra biến tần. */
  gridActive: boolean;
  batteryState: string;
  gridState: string;
}

/**
 * Luồng năng lượng từ $TLM. Giao thức mục 11: Nhà = PINV + PGRID (chỉ đúng khi
 * CT lắp ngay sau công tơ); chạy độc lập thì Nhà = PINV. Cùng luật với app
 * (HybridFlow.fromTlm) và CMS (hybrid-flow.ts).
 */
export function hybridFlow(t: HinvlfFrame = {}): HybridFlow {
  const pinv = num(t.PINV);
  const raw = num(t.PGRID);
  const gridOk = t.GRID === '1';
  const lost = t.GRID === '0' && (num(t.VGRID) ?? 0) < LOST_V;
  const island = ISLAND_IST.includes((t.IST ?? '').trim());
  const pgrid = lost && raw !== undefined ? 0 : raw;
  const p = pgrid ?? 0;
  return {
    pinv,
    pgrid,
    gridOk,
    gridActive: !island && !lost && Math.abs(p) >= ACTIVE_W,
    load: pinv !== undefined ? Math.max(0, pinv + (island ? 0 : p)) : undefined,
    batteryState:
      pinv === undefined ? '' : pinv >= ACTIVE_W ? 'Đang xả' : pinv <= -ACTIVE_W ? 'Đang sạc' : 'Nghỉ',
    gridState:
      pgrid === undefined
        ? ''
        : lost
          ? 'Không có lưới'
          : island && !gridOk
            ? 'Ngoài ngưỡng'
            : p >= ACTIVE_W
              ? 'Đang lấy lưới'
              : p <= -ACTIVE_W
                ? 'Đang đẩy lưới'
                : 'Lưới chờ',
  };
}
