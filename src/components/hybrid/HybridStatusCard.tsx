import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Lock, Play, Power, RefreshCw, RotateCcw, Square, Wrench } from 'lucide-react';
import type { HybridCommand, HybridLatest } from '../../types';
import {
  bypassHint,
  BYPASS_TEXT,
  CMD_LABEL,
  FLT_LABEL,
  GRID_OPEN_TEXT,
  HWTEST_HINT,
  HWTEST_TEXT,
  MODE_LABEL,
  ST_LABEL,
  faultNotes,
  gridOpenSuspect,
  holdChargeText,
  isBypass,
  isHwTest,
  isPowerOff,
  isRetrying,
  num,
  rfastOf,
  scheduleLine,
} from '../../services/hinvlf';
import { CARD } from './styles';
import { Row } from './ui';
import { NakNotice } from './NakNotice';
import { useConfirm } from './useConfirm';

/** RFAST bắt đầu ≥ 3 lần trong 5 phút: "sắp khóa" (STM32 5.4.34). */
const RFAST_WINDOW_MS = 5 * 60 * 1000;
const RFAST_WARN_COUNT = 3;

/** Đếm số đợt quá dòng chạy lại nhanh (RFAST từ 0 lên ≥ 1) trong 5 phút gần nhất. */
function useRfastBursts(rfast: number): number {
  const prev = useRef(0);
  const [times, setTimes] = useState<number[]>([]);
  useEffect(() => {
    if (rfast > 0 && prev.current === 0) {
      const now = Date.now();
      setTimes((xs) => [...xs.filter((x) => now - x < RFAST_WINDOW_MS), now]);
    }
    prev.current = rfast;
  }, [rfast]);
  const now = Date.now();
  return times.filter((x) => now - x < RFAST_WINDOW_MS).length;
}

/** Trạng thái máy + lỗi + lệnh Xóa lỗi / Dừng / Chạy. */
export function HybridStatusCard({
  latest,
  online,
  src,
  sending,
  sent,
  error,
  onCommand,
  readOnly = false,
}: {
  latest?: HybridLatest;
  online: boolean;
  src: string | null;
  sending?: HybridCommand;
  sent?: HybridCommand;
  error: boolean;
  onCommand: (cmd: HybridCommand) => void;
  /** Technician with the "view" level: no command buttons. */
  readOnly?: boolean;
}) {
  const { ask, dialog } = useConfirm();
  // Dừng máy làm cổng tải mất điện nên phải hỏi lại, tránh bấm nhầm.
  const send = async (cmd: HybridCommand) => {
    if (
      cmd === 'STOP' &&
      !(await ask({
        title: 'Dừng máy?',
        text: 'Máy ngừng phát điện, thiết bị dùng điện ở cổng tải (LOAD) của máy sẽ mất điện. Muốn chạy lại, bấm "Chạy máy".',
        ok: 'Dừng máy',
        danger: true,
      }))
    ) {
      return;
    }
    onCommand(cmd);
  };
  const t = latest?.tlm ?? {};
  const flt = (t.FLT ?? '0').trim();
  // F1 + RFAST: máy tự chạy lại sau 0,3 s (STM32 5.4.21+), không báo lỗi.
  const retrying = isRetrying(t);
  // 5.4.30: máy tự test phần cứng (IST=HWTEST): chỉ xem, không báo lỗi, không gửi lệnh.
  const hwTest = isHwTest(t.IST);
  const hasFault = flt !== '' && flt !== '0' && !retrying && !hwTest;
  const locked = t.LOCK === '1';
  // 5.4.31+: máy nghỉ nhưng tải vẫn ăn điện lưới qua relay (không phải mất điện).
  const bypass = isBypass(t.IST) && !hwTest;
  const rfastBursts = useRfastBursts(rfastOf(t));
  const nearLock = !locked && rfastBursts >= RFAST_WARN_COUNT;
  const holdCharge = hwTest ? null : holdChargeText(t);
  const gridOpen = !hwTest && gridOpenSuspect(t);
  const sched = scheduleLine(latest?.hourly, latest?.sched, src);
  const stopped = t.ST === 'STOP';
  // Tắt bằng nút nguồn trên máy (5.4.29+): ST=OFF, MODE vẫn là chế độ đặt.
  const powerOff = isPowerOff(t);
  const srcEsp = src === 'ESP';
  const cmdNak = latest?.lastNak?.of?.startsWith('CMD') ? latest.lastNak : null;

  const stCls = hwTest
    ? 'text-blue-700'
    : bypass && !hasFault
      ? 'text-amber-600'
      : retrying || powerOff
        ? 'text-amber-600'
        : t.ST === 'FLT'
          ? 'text-red-600'
          : t.ST === 'RUN'
            ? 'text-green-600'
            : 'text-gray-700';

  const btn = (cmd: HybridCommand, icon: React.ReactNode, cls: string, disabled = false) => (
    <button
      type="button"
      onClick={() => void send(cmd)}
      disabled={!online || !!sending || disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 ${cls}`}
    >
      {sending === cmd ? <RefreshCw className="w-4 h-4 animate-spin" /> : icon}
      {CMD_LABEL[cmd]}
    </button>
  );

  return (
    <div className={`${CARD} p-4 sm:p-5`}>
      <h4 className="text-base font-semibold text-gray-900 mb-2">Trạng thái máy</h4>
      <div className="divide-y divide-gray-100">
        <Row label="Hoạt động">
          <span className={stCls}>
            {hwTest
              ? HWTEST_TEXT
              : bypass && !hasFault
                ? BYPASS_TEXT
                : retrying
                  ? `Đang thử lại (${rfastOf(t)}/3)`
                  : powerOff
                    ? 'Đã tắt bằng nút trên máy'
                    : (ST_LABEL[t.ST ?? ''] ?? t.ST ?? '—')}
          </span>
        </Row>
        <Row label="Chế độ">{MODE_LABEL[t.MODE ?? ''] ?? t.MODE ?? '—'}</Row>
        <Row label="Pin">{t.VBAT ? `${num(t.VBAT)?.toFixed(2)} V` : '—'}</Row>
        <Row label="Áp ra / áp lưới">
          {t.VOUT ?? '—'} V / {t.VGRID ?? '—'} V
        </Row>
        {sched && (
          <Row label="Lịch theo giờ">
            <span
              className={
                sched.tone === 'ok' ? 'text-green-700' : sched.tone === 'err' ? 'text-red-600' : 'text-amber-600'
              }
            >
              {sched.text}
            </span>
          </Row>
        )}
        <Row label="Cài đặt từ">{src === 'ESP' ? 'Ứng dụng (APP)' : src === 'LOCAL' ? 'Trên máy (LOCAL)' : '—'}</Row>
        {(hasFault || Number(t.RTRY ?? 0) > 0) && <Row label="Tự chạy lại">{t.RTRY ?? 0}/5</Row>}
      </div>

      {bypass && !hasFault && <p className="mt-3 text-xs text-amber-700">{bypassHint(t, latest?.cfg)}</p>}
      {holdCharge && !hasFault && <p className="mt-3 text-xs text-blue-700">{holdCharge}</p>}
      {gridOpen && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{GRID_OPEN_TEXT}</p>
        </div>
      )}
      {nearLock && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>
            Máy đang bị quá dòng lặp lại ({rfastBursts} lần trong 5 phút), sắp khóa. Rút bớt tải ở cổng LOAD (máy sấy,
            đèn sấy…); còn lặp thì nhờ kỹ thuật tăng LF.
          </p>
        </div>
      )}
      {retrying && (
        <p className="mt-3 text-xs text-amber-700">
          Quá dòng lúc đang chạy (thường do tải chỉnh lưu như máy sấy) — máy tự chạy lại sau 0,3 s, lần {rfastOf(t)}/3.
        </p>
      )}
      {hasFault && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">{FLT_LABEL[flt] ?? `Lỗi ${flt}`}</p>
            {locked && flt !== '1' ? (
              <p className="mt-0.5 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" /> Máy đã khóa sau 5 lần tự chạy lại — bấm "Xóa lỗi" để chạy lại.
              </p>
            ) : !locked ? (
              <p className="mt-0.5">Máy sẽ tự chạy lại khi hết lỗi.</p>
            ) : null}
            {faultNotes(flt, t).map((n) => (
              <p key={n} className="mt-0.5">
                {n}
              </p>
            ))}
          </div>
        </div>
      )}

      {hwTest && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-800">
          <Wrench className="w-4 h-4 shrink-0" />
          {HWTEST_HINT}
        </p>
      )}
      {!hwTest && !readOnly && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(hasFault || locked) &&
            btn('FAULT_RST', <RotateCcw className="w-4 h-4" />, 'col-span-2 bg-red-600 text-white hover:bg-red-700')}
          {/* Dừng từ app (STOP) mở bằng RUN; tắt bằng nút nguồn trên máy chỉ mở bằng
            POWERON (RUN cố ý không bật được máy lúc đó). */}
          {stopped
            ? btn('RUN', <Play className="w-4 h-4" />, 'col-span-2 bg-green-600 text-white hover:bg-green-700', !srcEsp)
            : powerOff
              ? btn(
                  'POWERON',
                  <Power className="w-4 h-4" />,
                  'col-span-2 bg-green-600 text-white hover:bg-green-700',
                  !srcEsp
                )
              : btn(
                  'STOP',
                  <Square className="w-4 h-4" />,
                  'col-span-2 bg-gray-100 text-gray-700 hover:bg-gray-200',
                  !srcEsp
                )}
        </div>
      )}
      {powerOff && srcEsp && !hwTest && (
        <p className="mt-2 text-xs text-gray-500">
          Máy được tắt bằng nút nguồn trên màn hình. "Bật máy" sẽ chạy lại đúng chế độ đang đặt. Cần bộ điều khiển
          (ESP32) từ bản 1.3.9.
        </p>
      )}
      {!srcEsp && src && !hwTest && (
        <p className="mt-2 text-xs text-amber-600">
          {powerOff
            ? 'Máy đang tắt bằng nút trên máy và để "Cai dat tu = MAY": chỉ bật lại được bằng nút trên máy.'
            : 'Dừng / chạy từ xa cần chọn "Cai dat tu = APP" trong menu máy.'}
        </p>
      )}
      {sent && !sending && !error && <p className="mt-2 text-xs text-green-600">Đã gửi lệnh "{CMD_LABEL[sent]}".</p>}
      {error && <p className="mt-2 text-xs text-red-600">Không gửi được lệnh, hãy thử lại.</p>}
      {cmdNak && <NakNotice nak={cmdNak} />}
      {dialog}
    </div>
  );
}
