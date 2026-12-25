// HINVLF: nhãn hiển thị (trạng thái, chế độ, lỗi, NAK, lệnh).
import type { HybridCommand, HybridMode } from '../../types';
import { versionAtLeast } from '../../utils/version';

export const ST_LABEL: Record<string, string> = {
  RUN: 'Đang chạy',
  IDLE: 'Đang chờ',
  OFF: 'Chế độ tắt',
  STOP: 'Đã dừng từ app',
  FLT: 'Đang lỗi',
};

export interface ModeDef {
  id: HybridMode;
  label: string;
  desc: string;
  /** Firmware STM32 tối thiểu (không có = mọi bản). */
  minFw?: string;
  needsCt?: boolean;
  /** Ẩn hẳn khi máy chưa chắc chạy được (khác: chỉ làm mờ). */
  hideOld?: boolean;
}

export const MODES: ModeDef[] = [
  {
    id: 'LOAD',
    label: 'Bám tải',
    desc: 'Hòa lưới, phát đủ cho tải trong nhà',
    needsCt: true,
  },
  {
    id: 'LOADACC',
    label: 'Bám tải + sạc dư',
    desc: 'Bám tải; khi inverter PV khác trong nhà phát dư ra lưới thì sạc pin phần dư',
    minFw: '5.4.10',
    needsCt: true,
  },
  {
    id: 'LOADHOLD',
    label: 'Bám tải + sạc bù khi pin yếu',
    desc: 'Bám tải; pin xuống dưới mức đặt thì lấy điện lưới sạc bù (tối đa 500 W) thay vì nghỉ',
    minFw: '5.4.43',
    needsCt: true,
    hideOld: true,
  },
  {
    id: 'EXPORT',
    label: 'Đẩy lưới',
    desc: 'Hòa lưới, đẩy công suất cố định lên lưới',
  },
  {
    id: 'ACCOUPLE',
    label: 'Sạc điện dư',
    desc: 'Không xả pin; chỉ sạc phần điện dư đang đẩy ra lưới từ inverter PV khác',
    minFw: '5.4.5',
    needsCt: true,
  },
  { id: 'CHG', label: 'Sạc từ lưới', desc: 'Lấy điện lưới sạc pin' },
  {
    id: 'OFFGRID',
    label: 'Độc lập',
    desc: 'Không hòa lưới, tự phát điện từ pin',
  },
  { id: 'OFF', label: 'Tắt', desc: 'Không phát, không sạc' },
];

/** Nhóm trong bảng chọn chế độ. */
export const MODE_GROUPS: { title: string; ids: HybridMode[] }[] = [
  { title: 'Hòa lưới', ids: ['LOAD', 'LOADHOLD', 'LOADACC', 'EXPORT'] },
  { title: 'Sạc pin', ids: ['CHG', 'ACCOUPLE'] },
  { title: 'Khác', ids: ['OFFGRID', 'OFF'] },
];

export const MODE_LABEL: Record<string, string> = Object.fromEntries(MODES.map((m) => [m.id, m.label]));

/** Lý do máy (firmware fw) không chạy được chế độ này; undefined = được. */
export function modeUnsupported(m: ModeDef, fw?: string | null): string | undefined {
  if (!m.minFw || !fw) return undefined;
  return versionAtLeast(fw, m.minFw) ? undefined : `Cần firmware máy từ ${m.minFw} (đang ${fw})`;
}

/**
 * Chế độ có hiện trong bảng chọn không: LOADHOLD chỉ hiện khi biết chắc máy từ
 * 5.4.43 (máy cũ trả NAK VALUE), hoặc khi đang được chọn.
 */
export const modeShown = (m: ModeDef, fw?: string | null, selected?: string) =>
  !m.hideOld || m.id === selected || (!!fw && !modeUnsupported(m, fw));

/**
 * LOADHOLD (STM32 5.4.43+): pin dưới mức đặt thì máy hòa lưới và sạc bù, PINV âm
 * là bình thường. null = không ở tình huống này. 20 W: bỏ qua dao động quanh 0.
 */
export function holdChargeText(t: Record<string, string | undefined>): string | null {
  const pinv = Number.parseFloat(t.PINV ?? '');
  return (t.MODE ?? '').trim() === 'LOADHOLD' && (t.IST ?? '').trim() === 'GRID' && pinv <= -20
    ? 'Pin yếu, đang lấy điện lưới sạc bù'
    : null;
}

export const CMD_LABEL: Record<HybridCommand, string> = {
  FAULT_RST: 'Xóa lỗi',
  STOP: 'Dừng máy',
  RUN: 'Chạy máy',
  SAVE: 'Lưu vào máy',
  LFMEAS: 'Đo điện cảm rò',
  POWERON: 'Bật máy',
};

/**
 * STM32 >= 5.4.29: máy bị tắt bằng nút nguồn trên màn hình (giữ ENTER 5 s). Khoá
 * này không nằm trong MODE: $TLM báo ST=OFF trong khi MODE vẫn là chế độ đã đặt.
 * Bật lại từ xa bằng POWERON (gửi lại chế độ), không phải RUN.
 */
export const isPowerOff = (t: Record<string, string | undefined>) => {
  const mode = (t.MODE ?? '').trim();
  return t.ST === 'OFF' && mode !== '' && mode !== 'OFF';
};

export const IST_LABEL: Record<string, string> = {
  STANDBY: 'Chờ',
  POLTEST: 'Kiểm tra cực tính',
  OFFGRID: 'Đang phát độc lập',
  SYNC: 'Đang đồng bộ lưới',
  CLOSING: 'Đang đóng lưới',
  GRID: 'Đã hòa lưới',
  FAULT: 'Lỗi',
  LFMEAS: 'Đang đo điện cảm rò',
  HWTEST: 'Đang kiểm thử phần cứng',
  BYPASS: 'Nghỉ, tải dùng điện lưới',
};

/**
 * STM32 >= 5.4.31: IST=BYPASS (ST=IDLE) = máy không phát nhưng giữ relay lưới
 * đóng, tải ở cổng LOAD ăn thẳng điện lưới (từ 5.4.33 chỉ khi pin yếu). Không
 * phải mất điện tải. Thoát bypass để chạy lại thì tải mất điện 1–3 s (bình thường).
 */
export const isBypass = (ist?: string | null) => (ist ?? '').trim() === 'BYPASS';
export const BYPASS_TEXT = 'Máy đang nghỉ, tải đang dùng điện lưới trực tiếp';
export const BYPASS_HINT = 'Pin yếu nên máy tạm nghỉ, tải ở cổng LOAD vẫn có điện lưới. Khi pin hồi máy tự chạy lại.';

/**
 * Câu giải thích IST=BYPASS. STM32 5.4.38+: ở Bám tải (LOAD) pin dưới Mức giữ
 * áp pin (VEXP, đang áp dụng, kể cả mức của lịch) là máy nghỉ dù pin còn trên
 * Pin chạy lại, và chạy lại khi pin vượt VEXP × 1,01 liên tục 10 s (5.4.39 bỏ
 * sàn VRES + 1 V). Chạy lại không nhả relay (trừ lần đầu sau khi cấp nguồn).
 */
export function bypassHint(tlm?: Record<string, string>, cfg?: Record<string, string>): string {
  const mode = (cfg?.MODE ?? tlm?.MODE ?? '').trim();
  const vexp = Number.parseFloat(cfg?.VEXP ?? '');
  if (mode === 'LOAD' && Number.isFinite(vexp)) {
    return `Pin đã xuống mức dừng xả (${vexp.toFixed(1)} V) nên máy nghỉ, tải ở cổng LOAD đang dùng điện lưới. Máy tự chạy lại khi pin lên khoảng ${(vexp * 1.01).toFixed(1)} V.`;
  }
  return BYPASS_HINT;
}

/** Pin xuống dưới Mức giữ áp pin thì máy làm gì (STM32 5.4.38+: Bám tải thì nghỉ, không sạc). */
export function vexpBelowText(mode?: string | null): string {
  return (mode ?? '').trim() === 'LOAD'
    ? 'Pin dưới mức này máy sẽ thôi xả và nghỉ, tải dùng điện lưới (không sạc từ lưới)'
    : 'Pin dưới mức này máy sẽ lấy điện lưới sạc bù (tối đa 500 W, không quá Công suất sạc tối đa)';
}

/**
 * STM32 >= 5.4.30: máy đang tự test phần cứng (bật từ phím trên máy, tự dừng
 * trong ~150 s). Chỉ xem: ẩn mọi ô nhập, không gửi $SET / $SETADV / $CMD và
 * không coi là lỗi.
 */
export const isHwTest = (ist?: string | null) => (ist ?? '').trim() === 'HWTEST';
export const HWTEST_TEXT = 'Đang kiểm thử phần cứng';
export const HWTEST_HINT =
  'Cổng LOAD đang có áp kiểm thử. Máy tự dừng kiểm thử trong tối đa 2 phút; trong lúc này chỉ xem, không gửi lệnh hay cài đặt xuống máy.';

export const FLT_LABEL: Record<string, string> = {
  '1': 'F1 – Quá dòng phần cứng phía pin',
  '2': 'F2 – Quá dòng sơ cấp',
  '3': 'F3 – Pin quá áp',
  '4': 'F4 – Pin yếu (dưới ngưỡng ngắt xả)',
  '5': 'F5 – Bão hòa biến áp',
  '6': 'F6 – Kiểm tra cực tính thất bại',
  '7': 'F7 – Lỗi CT lưới (thiếu / hở / ngược; bám tải, sạc dư)',
  '8': 'Quá nhiệt (> 85 °C)',
  '9': 'Hở mạch cảm biến nhiệt',
  '10': 'Lỗi cảm biến / bộ đo (tắt bật lại máy)',
  '11': 'Máy bị khóa từ xa',
  '12': 'Firmware sai loại điện áp',
  '13': 'Firmware sai loại sản phẩm hoặc sai loại mạch',
  // 5.4.35: LCD hiện "F8 HO MACH LUOI" nhưng mã giao thức là 14 — hiện chữ, không hiện số.
  '14': 'Hở mạch lưới',
};

/**
 * Dòng "Lịch theo giờ" ở thẻ Trạng thái máy (§14): khung đang chạy theo
 * $SCHED của ESP32. null = lịch tắt (không hiện dòng).
 */
export function scheduleLine(
  hourly: { en: boolean; ver: number; slots: { from: string; to: string }[] } | null | undefined,
  sched: Record<string, string | undefined> | undefined,
  src: string | null | undefined
): { text: string; tone: 'ok' | 'warn' | 'err' } | null {
  if (!hourly?.en) return null;
  if (src === 'LOCAL') return { text: 'Tạm dừng (Cai dat tu = MAY)', tone: 'warn' };
  if (!sched || Number(sched.VER) !== hourly.ver) return { text: 'Đang gửi lịch xuống thiết bị', tone: 'warn' };
  const slot = Number.parseInt(sched.SLOT ?? '', 10);
  const k = slot >= 0 ? hourly.slots[slot] : undefined;
  const where = k ? `Khung ${slot + 1} (${k.from}–${k.to})` : slot >= 0 ? `Khung ${slot + 1}` : 'Ngoài khung';
  const vexp = Number.parseFloat(sched.VEXP ?? '');
  const values = `${sched.PMAX ?? '—'} W / ${
    Number.isFinite(vexp) ? vexp.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) : '—'
  } V`;
  switch (sched.ST) {
    case 'OK':
      return { text: `${where} · ${values}`, tone: 'ok' };
    case 'NOTIME':
      return { text: 'Chờ đồng bộ giờ', tone: 'warn' };
    case 'OFFLINE':
      return { text: 'Tạm chờ (bộ điều khiển mất kết nối máy)', tone: 'warn' };
    case 'BUSY':
      return { text: `${where} · đang chờ áp lại (có người thao tác trên máy)`, tone: 'warn' };
    case 'LOCAL':
      return { text: 'Tạm dừng (Cai dat tu = MAY)', tone: 'warn' };
    case 'ERR':
      return {
        text: `Máy không nhận ${k || slot >= 0 ? `khung ${slot + 1}` : 'mức ngoài khung'}, sửa ở tab Lịch`,
        tone: 'err',
      };
    default:
      return { text: 'Đang bật', tone: 'ok' };
  }
}

/** Lỗi làm máy nhả relay lưới (5.4.33): tải ở cổng LOAD mất điện. */
const LOAD_OFF_FLT = new Set(['1', '2', '3', '5', '6', '7', '14']);

/**
 * Các dòng giải thích dưới tên lỗi (PROTOCOL_HINVLF_V1.md 5.4.33 – 5.4.35):
 * tải còn điện hay không, việc khách cần làm.
 */
export function faultNotes(flt: string, t: Record<string, string | undefined>): string[] {
  const locked = t.LOCK === '1';
  const bypass = isBypass(t.IST);
  const out: string[] = [];
  if (flt === '1' && locked) {
    out.push(
      'Máy quá dòng lặp lại nhiều lần nên đã khóa để bảo vệ. Rút bớt tải ở cổng LOAD rồi bấm "Xóa lỗi" (hoặc đặt chế độ Tắt rồi chạy lại); còn lặp thì gọi kỹ thuật.'
    );
  }
  if (flt === '14') {
    out.push('Kiểm tra cầu chì AC, tiếp điểm relay và các cọc bắt dây phía AC IN.');
    out.push('An toàn: rút hết thiết bị ở cổng LOAD trước khi cho máy chạy lại.');
  }
  if (bypass) {
    out.push(flt === '4' ? 'Tải đang ăn điện lưới, chờ pin hồi.' : 'Tải ở cổng LOAD vẫn có điện lưới.');
  } else if (LOAD_OFF_FLT.has(flt)) {
    out.push(
      locked
        ? 'Tải ở cổng LOAD đang mất điện cho đến khi có người xử lý.'
        : 'Tải ở cổng LOAD mất điện cho đến khi máy chạy lại.'
    );
  }
  return out;
}

/**
 * Máy đời cũ (trước 5.4.35) không báo được hở mạch lưới: relay đã đóng
 * (IST=GRID / BYPASS) mà áp ra lệch áp lưới > 15 % là dấu hiệu sớm.
 */
export function gridOpenSuspect(t: Record<string, string | undefined>): boolean {
  const ist = (t.IST ?? '').trim();
  if ((ist !== 'GRID' && ist !== 'BYPASS') || (t.FLT ?? '0').trim() === '14') return false;
  const vout = Number.parseFloat(t.VOUT ?? '');
  const vgrid = Number.parseFloat(t.VGRID ?? '');
  if (!Number.isFinite(vout) || !Number.isFinite(vgrid) || vgrid < 100) return false;
  return Math.abs(vout - vgrid) > vgrid * 0.15;
}
export const GRID_OPEN_TEXT =
  'Áp ra lệch nhiều so với áp lưới: có thể hở mạch phía AC IN (cầu chì AC, tiếp điểm relay, cọc bắt dây). Rút thiết bị ở cổng LOAD và gọi kỹ thuật.';

/** Lần thử chạy lại nhanh sau quá dòng F1 (STM32 5.4.21+, RFAST 1–3; vắng mặt = 0). */
export const rfastOf = (t: Record<string, string | undefined>) => Number.parseInt(t.RFAST ?? '', 10) || 0;

/** F1 kèm RFAST ≥ 1: máy đang tự chạy lại sau 0,3 s, không phải lỗi cần báo động. */
export const isRetrying = (t: Record<string, string | undefined>) => (t.FLT ?? '').trim() === '1' && rfastOf(t) > 0;

export const NAK_LABEL: Record<string, string> = {
  CRC: 'Lỗi truyền tin, thiết bị sẽ gửi lại.',
  FORMAT: 'Sai cú pháp lệnh (lỗi firmware ESP32).',
  UNSUP: 'Máy không hỗ trợ lệnh này.',
  KEY: 'Tham số không hợp lệ hoặc chỉ đọc.',
  VALUE: 'Máy không đọc được giá trị.',
  RANGE: 'Giá trị ngoài dải hoặc sai thứ tự ngưỡng.',
  LOCAL: 'Máy đang chỉnh tại chỗ: vào menu máy chọn "Cai dat tu = APP".',
  BUSY: 'Có người đang thao tác menu trên máy, thiết bị sẽ thử lại.',
  FLASH: 'Ghi bộ nhớ máy thất bại, thiết bị sẽ thử lại.',
  PW: 'Sai mật khẩu.',
  PWLOCK: 'Sai mật khẩu quá nhiều lần. Thử lại sau 5 phút.',
  RUNNING: 'Phải tắt máy (chế độ Tắt) trước khi làm việc này.',
  MODE: 'Máy chưa ở chế độ Tắt.',
  NOSIGNAL: 'Tín hiệu đo quá nhỏ.',
  LOCKED: 'Máy đang bị khóa hoặc lỗi, không chỉnh được.',
  HWTEST: 'Máy đang kiểm thử phần cứng, thử lại khi kiểm thử xong.',
};
