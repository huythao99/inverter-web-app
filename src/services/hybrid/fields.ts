// HINVLF: tham số cài đặt, dải hợp lệ, quy tắc kéo theo. Cùng quy tắc với
// BE (nestjs-app src/constants/hybrid.constants.ts) và app
// (lib/models/hybrid/hybrid_fields.dart).
import type { HinvlfFrame, HybridConfig, HybridMode, HybridNumberKey } from '../../types';
import { fmtNumber, fmtVolt, fmtWatt } from '../../utils/fmt';
import { num } from './frame';
import { versionAtLeast } from '../../utils/version';

export interface FieldDef {
  key: HybridNumberKey;
  label: string;
  unit: 'W' | 'V';
  step: number;
  hint: string;
  /** Chế độ dùng tham số này. */
  modes?: HybridMode[];
}

export const FIELDS: FieldDef[] = [
  {
    key: 'PEXP',
    label: 'Công suất đẩy lưới',
    unit: 'W',
    step: 10,
    hint: 'Công suất cố định đẩy lên lưới',
    modes: ['EXPORT'],
  },
  {
    key: 'VEXP',
    label: 'Mức giữ áp pin (hòa lưới)',
    unit: 'V',
    step: 0.1,
    hint: 'Bám tải: pin dưới mức này máy thôi xả và nghỉ, tải dùng điện lưới; pin vượt mức này 1 % thì chạy lại. Các chế độ hòa lưới khác (kể cả Bám tải + sạc bù): máy giữ pin quanh mức này, thấp hơn thì sạc bù từ lưới (tối đa 500 W, không quá Công suất sạc tối đa; đặt bằng Pin ngắt xả để tắt).',
    // STM32 5.4.32+: mọi chế độ nối lưới đều theo mức này (5.4.39: cả lúc khởi động).
    modes: ['LOAD', 'CHG', 'EXPORT', 'ACCOUPLE', 'LOADACC', 'LOADHOLD'],
  },
  {
    key: 'PIMP',
    label: 'Công suất nhận lưới',
    unit: 'W',
    step: 10,
    hint: 'Mức lấy từ lưới khi bám tải',
    modes: ['LOAD', 'LOADACC', 'LOADHOLD'],
  },
  {
    key: 'PCHG',
    label: 'Công suất sạc pin',
    unit: 'W',
    step: 10,
    hint: 'Sạc từ lưới; mức sạc tối đa từ điện dư (sạc dư nên đặt ≥ 100 W để máy kiểm được chiều CT)',
    modes: ['CHG', 'ACCOUPLE', 'LOADACC'],
  },
  {
    key: 'VCUT',
    label: 'Pin ngắt xả',
    unit: 'V',
    step: 0.1,
    hint: 'Khi chạy độc lập: pin xuống mức này thì ngừng xả',
    modes: ['OFFGRID'],
  },
  {
    key: 'VRES',
    label: 'Pin chạy lại',
    unit: 'V',
    step: 0.1,
    hint: 'Khi chạy độc lập: pin lên lại mức này thì chạy tiếp',
    modes: ['OFFGRID'],
  },
  {
    key: 'PMAX',
    label: 'Công suất tối đa',
    unit: 'W',
    step: 100,
    hint: '500 – 6000 W (pin 12/24/36 V: 1500/3000/4500 W)',
  },
  {
    // STM32 5.4.43+, chỉ khi $CFG có PMAXOG (xem limitKeys).
    key: 'PMAXOG',
    label: 'Công suất tối đa khi chạy độc lập',
    unit: 'W',
    step: 100,
    hint: 'Mất lưới mà tải vượt mức này thì điện áp ra sẽ sụt.',
  },
  {
    key: 'PCMAX',
    label: 'Công suất sạc tối đa',
    unit: 'W',
    step: 100,
    hint: '100 – 6000 W (pin 12/24/36 V: 1500/3000/4500 W)',
  },
];

export const FIELD: Record<HybridNumberKey, FieldDef> = Object.fromEntries(FIELDS.map((f) => [f.key, f])) as Record<
  HybridNumberKey,
  FieldDef
>;

/** Thang điện áp pin, hiển thị từ trên xuống. */
export const LADDER_KEYS: HybridNumberKey[] = ['VEXP', 'VRES', 'VCUT'];
/** Giới hạn công suất chung cho mọi chế độ. */
export const LIMIT_KEYS: HybridNumberKey[] = ['PMAX', 'PMAXOG', 'PCMAX'];

/**
 * STM32 5.4.43+ ($CFG có PMAXOG): PMAX chỉ còn là giới hạn khi hòa lưới, PMAXOG
 * là giới hạn khi chạy độc lập. Máy cũ: một ô PMAX chung, không gửi PMAXOG.
 */
export const hasPmaxog = (cfg?: { PMAXOG?: string } | null) => num(cfg?.PMAXOG) !== undefined;
export const limitKeys = (cfg?: HinvlfFrame | null) => LIMIT_KEYS.filter((k) => k !== 'PMAXOG' || hasPmaxog(cfg));

/** Tên ô theo máy và chế độ đang chọn. */
export function fieldLabel(key: HybridNumberKey, cfg?: HinvlfFrame | null, mode?: HybridMode): string {
  if (key === 'PMAX' && hasPmaxog(cfg)) return 'Công suất tối đa khi hòa lưới';
  if (key === 'VEXP' && mode === 'LOADHOLD') return 'Sạc bù khi pin dưới';
  return FIELD[key].label;
}

/** Dòng giải thích dưới tên ô (mức áp pin nói đúng chế độ đang chọn). */
export const fieldHint = (key: HybridNumberKey, mode?: HybridMode): string =>
  key === 'VEXP' && mode === 'LOADHOLD'
    ? 'Pin trên mức này: xả pin bám tải. Pin dưới mức này: lấy điện lưới sạc bù (tối đa 500 W, không quá Công suất sạc tối đa) để giữ pin ở đúng mức này.'
    : FIELD[key].hint;

/** Ô công suất riêng của chế độ (thang điện áp và giới hạn để riêng). */
export const modeFields = (mode?: HybridMode) =>
  FIELDS.filter((f) => f.unit === 'W' && !!mode && f.modes?.includes(mode));

/** Chế độ có dùng mức điện áp này không. */
export const modeUsesKey = (mode: HybridMode | undefined, key: HybridNumberKey) =>
  !!mode && !!FIELD[key].modes?.includes(mode);

export const READONLY: { key: string; label: string; unit?: string }[] = [
  { key: 'VCV', label: 'Áp sạc', unit: 'V' },
  { key: 'VOVP', label: 'Quá áp pin', unit: 'V' },
  { key: 'SYS', label: 'Hệ pin', unit: 'V' },
  { key: 'FHZ', label: 'Tần số', unit: 'Hz' },
  { key: 'VGMAX', label: 'Áp lưới tối đa', unit: 'V' },
  { key: 'VGMIN', label: 'Áp lưới tối thiểu', unit: 'V' },
  { key: 'VBMAX', label: 'Áp pin tối đa', unit: 'V' },
];

/** $CFG -> config (các tham số ghi được). */
export function configFromCfg(cfg?: HinvlfFrame | null): HybridConfig {
  const c: HybridConfig = {};
  if (!cfg) return c;
  if (cfg.MODE) c.MODE = cfg.MODE as HybridMode;
  for (const f of FIELDS) {
    const v = num(cfg[f.key]);
    if (v !== undefined) c[f.key] = v;
  }
  return c;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const minOf = (xs: (number | undefined)[]) => {
  const l = xs.filter((x): x is number => x !== undefined);
  return l.length ? Math.min(...l) : undefined;
};

/**
 * Mốc dưới của Mức giữ áp pin (VEXP): Pin ngắt xả từ STM32 5.4.19 (nâng Pin chạy lại
 * không còn kéo VEXP), Pin chạy lại với máy cũ. Chưa biết firmware:
 * theo máy mới (máy cũ trả NAK RANGE, trang hiện lỗi).
 */
export function vexpFloorKey(fw?: string | null): 'VCUT' | 'VRES' {
  return !fw || versionAtLeast(fw, '5.4.19') ? 'VCUT' : 'VRES';
}

/**
 * STM32 5.4.37: trần PMAX / PCMAX = 6000 × min(SYS/48, 1) (12 V → 1500,
 * 24 V → 3000, 36 V → 4500, 48/60 V → 6000). Chưa biết SYS: 6000 (máy trả NAK
 * RANGE nếu vượt trần thật).
 */
export function powerCap(sys?: number | string | null): number {
  const n = typeof sys === 'number' ? sys : Number.parseFloat(sys ?? '');
  if (!Number.isFinite(n) || n <= 0) return 6000;
  return Math.round(6000 * Math.min(n / 48, 1));
}

/** Dải hợp lệ của từng ô theo giá trị đang nhập (ràng buộc chéo). */
export function fieldRange(
  key: HybridNumberKey,
  c: HybridConfig,
  cfg?: HinvlfFrame | null,
  fw?: string | null,
  cap = 6000
): [number, number | undefined] {
  const vcv = num(cfg?.VCV);
  const vbmax = num(cfg?.VBMAX);
  switch (key) {
    case 'PMAX':
    case 'PMAXOG':
      return [500, cap];
    case 'PCMAX':
      return [100, cap];
    case 'PIMP':
      return [-500, 500];
    case 'PCHG':
      return [0, c.PCMAX ?? cap];
    case 'PEXP':
      return [0, c.PMAX ?? cap];
    case 'VCUT':
      return [5, minOf([vbmax, c.VRES !== undefined ? r1(c.VRES - 0.5) : undefined])];
    case 'VRES':
      return [
        c.VCUT !== undefined ? r1(c.VCUT + 0.5) : 5,
        minOf([vbmax, vcv !== undefined ? r1(vcv - 0.5) : undefined]),
      ];
    case 'VEXP':
      return [c[vexpFloorKey(fw)] ?? 5, vcv];
  }
}

export function validate(
  c: HybridConfig,
  cfg?: HinvlfFrame | null,
  fw?: string | null,
  cap = 6000
): Partial<Record<HybridNumberKey, string>> {
  const errors: Partial<Record<HybridNumberKey, string>> = {};
  for (const f of FIELDS) {
    const v = c[f.key];
    if (v === undefined) continue;
    if (!Number.isFinite(v)) {
      errors[f.key] = 'Nhập một số';
      continue;
    }
    const [lo, hi] = fieldRange(f.key, c, cfg, fw, cap);
    if (v < lo || (hi !== undefined && v > hi)) {
      errors[f.key] = `Trong khoảng ${fmtNumber(lo)} – ${hi === undefined ? '…' : fmtNumber(hi)} ${f.unit}`;
    }
  }
  return errors;
}

/**
 * Thang điện áp pin: các cặp (thấp, cao, khoảng cách tối thiểu). Pin ngắt xả
 * < Pin chạy lại (≥ 0,5 V). Mức giữ áp pin ≥ Pin ngắt xả (STM32 từ 5.4.19) hoặc
 * ≥ Pin chạy lại (máy cũ). Tất cả ≤ Áp sạc (chỉ đọc).
 */
export function ladderPairs(fw?: string | null): [HybridNumberKey, HybridNumberKey, number][] {
  return [
    ['VCUT', 'VRES', 0.5],
    [vexpFloorKey(fw), 'VEXP', 0],
  ];
}

/**
 * Quy tắc kéo theo cho các ô người dùng KHÔNG sửa: công suất theo giới hạn,
 * thang điện áp giữ đúng thứ tự (ô vừa sửa đứng yên, ô khác dịch theo:
 * nâng bậc dưới → bậc trên nâng theo, hạ bậc trên → bậc dưới hạ theo).
 * Máy nhận cả bộ trong một $SET (nguyên tử, giao thức §6).
 */
export function pullAlong(c: HybridConfig, edited: Set<string>, fw?: string | null): HybridConfig {
  const n = { ...c };
  if (!edited.has('PEXP') && n.PMAX !== undefined && n.PEXP !== undefined && n.PEXP > n.PMAX) n.PEXP = n.PMAX;
  if (!edited.has('PCHG') && n.PCMAX !== undefined && n.PCHG !== undefined && n.PCHG > n.PCMAX) n.PCHG = n.PCMAX;
  const pairs = ladderPairs(fw);
  const keys = [...new Set(pairs.flatMap(([lo, hi]) => [lo, hi]))];
  if (keys.every((k) => n[k] !== undefined && Number.isFinite(n[k]))) {
    const v = Object.fromEntries(keys.map((k) => [k, n[k] as number])) as Record<string, number>;
    for (const [lo, hi, gap] of pairs) {
      const min = r1(v[lo] + gap);
      if (v[hi] < min && !edited.has(hi)) v[hi] = min;
    }
    for (const [lo, hi, gap] of [...pairs].reverse()) {
      const max = r1(v[hi] - gap);
      if (v[lo] > max && !edited.has(lo)) v[lo] = max;
    }
    for (const k of keys) n[k] = v[k];
  }
  return n;
}

/** Dòng gợi ý dưới ô: dải hợp lệ và VÌ SAO (giới hạn bởi ô nào). */
export function rangeHint(
  key: HybridNumberKey,
  c: HybridConfig,
  cfg: HinvlfFrame | null | undefined,
  edited: Set<string>,
  fw?: string | null,
  cap = 6000
): string {
  const floorVcut = vexpFloorKey(fw) === 'VCUT';
  const n = (x?: number | string | null) => {
    const d = num(x ?? undefined);
    return d === undefined ? '…' : fmtNumber(d);
  };
  switch (key) {
    case 'PEXP':
      return `0 – ${n(c.PMAX)} W (tối đa = ${fieldLabel('PMAX', cfg)})`;
    case 'PCHG':
      return `0 – ${n(c.PCMAX)} W (tối đa = Công suất sạc tối đa)`;
    case 'PIMP':
      return '-500 – 500 W · âm = đẩy ra lưới';
    case 'PMAX':
    case 'PMAXOG':
      return `500 – ${fmtNumber(cap)} W${cap < 6000 ? ' (theo hệ pin)' : ''}`;
    case 'PCMAX':
      return `100 – ${fmtNumber(cap)} W${cap < 6000 ? ' (theo hệ pin)' : ''}`;
    case 'VEXP': {
      const fk = floorVcut ? 'VCUT' : 'VRES';
      const fl = floorVcut ? 'Pin ngắt xả' : 'Pin chạy lại';
      return edited.has(fk)
        ? `Từ ${fl} (${n(c[fk])} V) đến Áp sạc (${n(cfg?.VCV)} V)`
        : `Tối đa bằng Áp sạc (${n(cfg?.VCV)} V). Đặt thấp hơn ${fl} thì ${fl} tự hạ theo`;
    }
    case 'VRES':
      return `Tối đa ${n(fieldRange('VRES', c, cfg, fw)[1])} V (dưới Áp sạc 0,5 V). ${
        floorVcut ? 'Pin ngắt xả' : 'Mức giữ áp pin và Pin ngắt xả'
      } tự chỉnh theo`;
    case 'VCUT':
      return `Thấp hơn Pin chạy lại ít nhất 0,5 V. Đặt cao hơn thì Pin chạy lại${
        floorVcut ? ' và Mức giữ áp pin' : ''
      } tự nâng theo`;
  }
}

/**
 * Câu "máy sẽ làm gì" khi chuyển sang mode (hộp xác nhận). Theo
 * PROTOCOL_HINVLF_V1.md; chưa được bên STM32 xác nhận: OFF (tải có mất điện
 * không), Mức giữ áp pin ở chế độ bám tải.
 */
export function modeEffect(mode: HybridMode, c: HybridConfig): string {
  switch (mode) {
    case 'OFF':
      return 'Máy ngừng phát và ngừng sạc. Thiết bị đang lấy điện từ máy sẽ mất điện.';
    case 'OFFGRID':
      return `Máy tách khỏi lưới và phát từ pin. Pin xuống ${fmtVolt(c.VCUT)} (Pin ngắt xả) thì máy ngừng phát.`;
    case 'CHG':
      return `Máy lấy điện lưới để sạc pin, tối đa ${fmtWatt(c.PCHG)}.`;
    case 'EXPORT':
      return `Máy đẩy cố định ${fmtWatt(c.PEXP)} lên lưới, tới khi pin về ${fmtVolt(c.VEXP)}.`;
    case 'LOAD':
    case 'LOADACC':
      return `Máy hòa lưới và phát theo tải trong nhà (cần CT lưới lắp đúng), giữ pin trên ${fmtVolt(c.VEXP)}.`;
    case 'LOADHOLD':
      return `Máy hòa lưới và phát theo tải trong nhà (cần CT lưới lắp đúng). Pin dưới ${fmtVolt(c.VEXP)} thì máy lấy điện lưới sạc bù, tối đa 500 W.`;
    case 'ACCOUPLE':
      return 'Máy không xả pin, chỉ sạc phần điện dư từ inverter PV khác (cần CT lưới).';
  }
}

/** Giá trị hiển thị trong ô nhập. */
export const fieldText = (f: FieldDef, v?: number) =>
  v === undefined ? '' : f.unit === 'V' ? v.toFixed(1) : String(Math.round(v));
