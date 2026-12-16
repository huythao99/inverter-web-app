import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { AlertTriangle, CheckCircle2, Info, Square, Wrench, XCircle } from 'lucide-react';
import { getHybridHwtest, setHybridHwtest } from '../../services/api';
import type { HybridHwtest } from '../../types';
import { LoadingSpinner } from '../LoadingSpinner';
import { BTN_DANGER, BTN_SECONDARY, CARD, INPUT } from './styles';
import { Row } from './ui';
import { useConfirm } from './useConfirm';

/** ESP32 chưa trả lời / máy chưa bắt đầu sau ngần này: thôi chờ. */
const START_WAIT_MS = 30_000;

const HWT_ST_LABEL: Record<string, string> = {
  RUN: 'Đang phát',
  DONE: 'Đã dừng',
  LOW: 'Áp ra thấp, máy tự cắt',
  FAULT: 'Máy cắt vì lỗi',
  VBAT: 'Pin tụt, đã dừng',
  REFUSED: 'Máy không nhận',
};

/** [key, nhãn, đơn vị] của $HWT (số thô của chu kỳ gần nhất, không lọc). */
const HWT_ROWS: [string, string, string][] = [
  ['VO', 'Áp ra đo được', 'V'],
  ['VX', 'Áp ra tính ra', 'V'],
  ['VB', 'Áp pin', 'V'],
  ['VG', 'Áp lưới (AC IN)', 'V'],
  ['II', 'Dòng CT inverter', 'A'],
  ['IG', 'Dòng CT lưới', 'A'],
  ['IH', 'Dòng Hall sơ cấp', 'A'],
  ['T1', 'Nhiệt tản nhiệt FET', '°C'],
  ['T2', 'Nhiệt biến áp', '°C'],
  ['FAN', 'Quạt', '%'],
];

const PIN_LABEL: Record<string, string> = {
  MVO: 'Áp ra',
  MVG: 'Áp lưới',
  MVB: 'Áp pin',
  MII: 'CT inverter',
  MIG: 'CT lưới',
  MIH: 'Hall',
  MT1: 'NTC1 (FET)',
  MT2: 'NTC2 (biến áp)',
};

const LEVEL_STYLE = {
  ok: { box: 'bg-green-50 border-green-200 text-green-800', icon: CheckCircle2 },
  warn: { box: 'bg-amber-50 border-amber-200 text-amber-800', icon: AlertTriangle },
  bad: { box: 'bg-red-50 border-red-200 text-red-700', icon: XCircle },
  info: { box: 'bg-gray-50 border-gray-200 text-gray-700', icon: Info },
} as const;

const ms = (s?: string | null) => (s ? new Date(s).getTime() : 0);

function errText(e: unknown): string {
  if (isAxiosError(e)) {
    const m = (e.response?.data as { message?: unknown } | undefined)?.message;
    if (typeof m === 'string') return m;
  }
  return 'Không gửi được lệnh, hãy thử lại.';
}

function Readings({ hwt }: { hwt: Record<string, string> }) {
  const [pins, setPins] = useState(false);
  const vo = Number(hwt.VO);
  const vx = Number(hwt.VX);
  const ratio = vx > 1 && Number.isFinite(vo) ? Math.round((vo / vx) * 100) : null;
  const pinKeys = Object.keys(PIN_LABEL).filter((k) => hwt[k] !== undefined);
  return (
    <div className="mt-3 rounded-xl border border-gray-200 px-3 py-1">
      {HWT_ROWS.filter(([k]) => hwt[k] !== undefined).map(([k, label, unit]) => (
        <Row key={k} label={label}>
          {hwt[k]} {unit}
        </Row>
      ))}
      {ratio !== null && <Row label="Tỉ lệ đo / tính">{ratio} %</Row>}
      {hwt.IH === undefined && <p className="pb-1.5 text-xs text-gray-400">Máy không lắp cảm biến Hall.</p>}
      {pinKeys.length > 0 && (
        <div className="border-t border-gray-100">
          <button
            type="button"
            onClick={() => setPins((p) => !p)}
            className="w-full py-2 text-left text-xs font-medium text-blue-600"
          >
            {pins ? 'Ẩn' : 'Xem'} mV tại chân ADC (cho kỹ thuật)
          </button>
          {pins && (
            <div className="pb-2">
              {pinKeys.map((k) => (
                <Row key={k} label={`${PIN_LABEL[k]} (${k})`}>
                  {hwt[k]} mV
                </Row>
              ))}
              <p className="mt-1 text-xs text-gray-500">
                Kênh AC (áp ra, áp lưới, CT inverter, CT lưới) phải quanh 1650 mV; dính ~0 hay ~3300 là hỏng mạch đo /
                op-amp. Hall ~0 khi không lắp là bình thường.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Test phần cứng từ xa (STM32 5.4.41): relay mở, cầu H phát sin hở vòng để
 * biết MOSFET / mạch lái còn tốt không. ESP32 tự dừng máy trước khi test và
 * cho chạy lại sau khi test xong. Nằm trong Cài đặt nâng cao (sau mật khẩu).
 */
export function HybridHwTestCard({ deviceId, embedded = false }: { deviceId: string; embedded?: boolean }) {
  const queryClient = useQueryClient();
  const { ask, dialog } = useConfirm();
  const [v, setV] = useState('100');
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ['hybrid-hwtest', deviceId],
    queryFn: () => getHybridHwtest(deviceId),
    refetchInterval: (query) => {
      const d = query.state.data as HybridHwtest | undefined;
      const waiting = sentAt !== null && Date.now() - sentAt < START_WAIT_MS;
      return d?.running || waiting ? 1000 : false;
    },
  });
  const d = q.data;

  // Hết thời gian chờ máy bắt đầu (ESP32 tự bỏ sau 20 s và báo lý do).
  useEffect(() => {
    if (sentAt === null) return;
    const t = setTimeout(() => setSentAt(null), START_WAIT_MS);
    return () => clearTimeout(t);
  }, [sentAt]);

  const mutation = useMutation({
    mutationFn: (volts: number) => setHybridHwtest(deviceId, volts),
    onSuccess: (r) => {
      setError(null);
      setSentAt(r.v === 0 ? null : Date.now());
      queryClient.invalidateQueries({ queryKey: ['hybrid-hwtest', deviceId] });
    },
    onError: (e) => setError(errText(e)),
  });

  if (!d || d.stmSupported === false) return null;

  const running = d.running;
  const reqAt = ms(d.requestAt);
  // Chờ máy bắt đầu: đã gửi lệnh, chưa có $HWT mới hơn và chưa bị từ chối.
  const waiting =
    !running && sentAt !== null && Date.now() - sentAt < START_WAIT_MS && !d.nak && ms(d.hwtAt) < reqAt + 1;
  const showHwt = d.hwt && d.hwt.ST !== 'NONE' ? d.hwt : null;
  const verdict = !running && !waiting ? d.verdict : null;
  const st = showHwt?.ST ?? '';

  const vNum = Math.round(Number(v));
  const vOk = Number.isFinite(vNum) && vNum >= 10 && vNum <= 180;
  const blocker = !d.espSupported
    ? `Cần cập nhật bộ điều khiển (ESP32) lên 1.3.14 trở lên ở tab Cập nhật${d.espFw ? ` (đang ${d.espFw})` : ''}.`
    : !d.online
      ? 'Thiết bị đang offline.'
      : d.src === 'LOCAL'
        ? 'Máy đang đặt "Cài đặt từ = MÁY": chọn APP trong menu máy để kiểm thử từ xa.'
        : null;

  const start = async () => {
    const ok = await ask({
      title: 'Kiểm thử phần cứng',
      text: `Máy sẽ dừng, mở relay rồi cho cầu H phát ${vNum} V ở cổng LOAD (tối đa 60 giây). Kiểm thử xong máy tự chạy lại.`,
      list: [
        'Ngắt CB tải ở cổng LOAD trước khi kiểm thử (còn tải thì kết quả sai).',
        'Trong lúc kiểm thử, tải ở cổng LOAD mất điện (cả điện lưới).',
        'Pin phải trên mức "Pin chạy lại".',
      ],
      ok: 'Đã ngắt tải, bắt đầu',
      danger: true,
    });
    if (ok) mutation.mutate(vNum);
  };

  const lv = verdict ? LEVEL_STYLE[verdict.level] : null;

  return (
    <div className={embedded ? 'rounded-xl border border-gray-200 p-3 sm:p-4' : `${CARD} p-4`}>
      {dialog}
      <div className="flex items-center gap-2">
        <Wrench className="w-5 h-5 text-gray-500" />
        <h3 className="flex-1 font-semibold text-gray-900">Kiểm thử phần cứng</h3>
        {running && <span className="text-xs font-medium text-blue-600 animate-pulse">Đang kiểm thử…</span>}
      </div>
      <p className="mt-1 text-xs text-gray-500">
        Cho cầu H phát điện áp kiểm thử (không ổn áp) để biết từ xa MOSFET và mạch lái còn tốt không. Cần firmware máy
        5.4.41 trở lên.
      </p>

      {(running || waiting) && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-200 p-3 text-sm text-blue-800">
          <LoadingSpinner size="sm" />
          <span className="flex-1">
            {running ? `${HWT_ST_LABEL.RUN} – máy tự dừng sau 60 giây.` : 'Đang dừng máy và bắt đầu kiểm thử…'}
          </span>
        </div>
      )}

      {d.nak && !running && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
          {d.nak.text}
        </p>
      )}

      {verdict && lv && (
        <div className={`mt-3 flex items-start gap-2 rounded-lg border p-3 text-sm ${lv.box}`}>
          <lv.icon className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">{HWT_ST_LABEL[st] ?? st}</p>
            <p>{verdict.text}</p>
            {d.hwtAt && <p className="mt-1 text-xs opacity-70">{new Date(d.hwtAt).toLocaleString('vi-VN')}</p>}
          </div>
        </div>
      )}

      {showHwt && (running || verdict) && <Readings hwt={showHwt} />}

      {verdict &&
        d.pins.some((p) => !p.ok) &&
        d.pins
          .filter((p) => !p.ok)
          .map((p) => (
            <p key={p.key} className="mt-2 text-xs text-amber-700">
              Mạch đo {p.label.toLowerCase()} lệch ({p.mv} mV, phải quanh 1650 mV): nghi hỏng mạch đo / op-amp.
            </p>
          ))}

      {running ? (
        <button
          type="button"
          onClick={() => mutation.mutate(0)}
          disabled={mutation.isPending}
          className={`${BTN_DANGER} mt-3 w-full`}
        >
          {mutation.isPending ? <LoadingSpinner size="sm" /> : <Square className="w-4 h-4" />}
          Dừng kiểm thử
        </button>
      ) : (
        !waiting && (
          <>
            {blocker ? (
              <p className="mt-3 text-xs text-amber-600">{blocker}</p>
            ) : (
              <div className="mt-3 flex items-center gap-2">
                <label className="text-sm text-gray-600 shrink-0" htmlFor="hwt-v">
                  Áp kiểm thử
                </label>
                <input
                  id="hwt-v"
                  type="number"
                  inputMode="numeric"
                  min={10}
                  max={180}
                  value={v}
                  onChange={(e) => setV(e.target.value)}
                  className={`${INPUT} w-20`}
                />
                <span className="text-sm text-gray-500">V</span>
                <button
                  type="button"
                  onClick={() => void start()}
                  disabled={!vOk || mutation.isPending}
                  className={`${BTN_SECONDARY} ml-auto`}
                >
                  {mutation.isPending ? <LoadingSpinner size="sm" /> : <Wrench className="w-4 h-4" />}
                  {verdict ? 'Kiểm thử lại' : 'Bắt đầu kiểm thử'}
                </button>
              </div>
            )}
            {!vOk && !blocker && (
              <p className="mt-1 text-xs text-red-600">Áp kiểm thử từ 10 đến 180 V (nên dùng 100 V).</p>
            )}
          </>
        )
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
