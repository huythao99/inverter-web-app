import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { AlertTriangle, BatteryMedium, Bluetooth, Loader2, Search } from 'lucide-react';
import { getHybridBms, sendHybridBms } from '../../services/api';
import type { HybridBms, HybridBmsAction, HybridBmsState } from '../../types';
import { LoadingSpinner } from '../LoadingSpinner';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY } from './styles';
import { GlassCard, Row } from './ui';
import { useConfirm } from './useConfirm';

const PAUSE_MIN = 10;

const STATE: Record<HybridBmsState, { text: string; tone: 'ok' | 'wait' | 'bad' }> = {
  none: { text: 'Chưa thấy mạch đọc BMS', tone: 'wait' },
  device_offline: { text: 'Thiết bị đang offline', tone: 'bad' },
  board_lost: { text: 'Mạch đọc BMS không trả lời', tone: 'bad' },
  no_bms: { text: 'Chưa chọn BMS', tone: 'wait' },
  scanning: { text: 'Đang tìm BMS...', tone: 'wait' },
  connecting: { text: 'Đang kết nối BMS...', tone: 'wait' },
  waiting: { text: 'Đang chờ số liệu từ BMS...', tone: 'wait' },
  paused: { text: 'Đang tạm nhả BMS', tone: 'wait' },
  ok: { text: 'Đã kết nối', tone: 'ok' },
  offline: { text: 'Mất kết nối BMS', tone: 'bad' },
};
const TONE = { ok: 'text-green-600', wait: 'text-amber-600', bad: 'text-red-600' } as const;

const HELP: Partial<Record<HybridBmsState, string>> = {
  board_lost: 'Kiểm tra nguồn và 4 dây nối giữa mạch đọc BMS và bộ điều khiển.',
  no_bms: 'Bấm "Tìm BMS", rồi chọn đúng BMS của bạn trong danh sách.',
  connecting: 'Chờ lâu không được thì đưa mạch lại gần pin, và tắt app JK trên điện thoại: BMS chỉ nhận một kết nối.',
  waiting: 'Thường mất vài giây sau khi kết nối.',
  paused: 'Lúc này app JK trên điện thoại kết nối được với BMS. Hết giờ máy tự nối lại.',
  offline: 'Kiểm tra BMS đã bật và dây nối.',
};

const errText = (e: unknown) => {
  if (isAxiosError(e)) {
    const m = (e.response?.data as { message?: unknown } | undefined)?.message;
    if (typeof m === 'string') return m;
  }
  return 'Không gửi được lệnh, hãy thử lại.';
};

const n = (v: number, digits: number) =>
  v.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Số có số lẻ cố định (áp cell 3,181 V). */
const fixed = (v: number | null, digits: number, unit: string) => (v === null ? '--' : `${n(v, digits)} ${unit}`);

const signal = (rssi: number | null) =>
  rssi === null ? '' : rssi >= -68 ? 'Sóng mạnh' : rssi >= -78 ? 'Sóng vừa' : 'Sóng yếu';

function Values({ d }: { d: HybridBms }) {
  const v = d.values!;
  const soc = v.soc === null ? null : Math.max(0, Math.min(100, v.soc));
  const bar = soc === null ? 'bg-gray-300' : soc <= 10 ? 'bg-red-500' : soc <= 20 ? 'bg-amber-500' : 'bg-green-500';
  const flow = v.i === null || Math.abs(v.i) < 0.05 ? 'Đang nghỉ' : v.i > 0 ? 'Đang sạc' : 'Đang xả';
  const at = d.valuesAt ? new Date(d.valuesAt) : null;
  return (
    <GlassCard
      icon={<BatteryMedium className="w-5 h-5 text-green-600" />}
      title="Pin"
      trailing={v.model && <span className="text-xs text-gray-500">{v.model}</span>}
    >
      <div className={d.fresh ? '' : 'opacity-60'}>
        <div className="flex items-end justify-between gap-3">
          <p className="text-4xl font-bold text-gray-900 tabular-nums">
            {soc ?? '--'}
            <span className="text-xl font-semibold text-gray-500"> %</span>
          </p>
          <div className="text-right">
            <p className="text-sm text-gray-500">{flow}</p>
            <p className="text-lg font-semibold text-gray-900 tabular-nums">
              {v.w === null ? '--' : `${n(Math.abs(v.w), 0)} W`}
            </p>
          </div>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-gray-200">
          <div className={`h-full ${bar}`} style={{ width: `${soc ?? 0}%` }} />
        </div>
        {v.errors.length > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" /> BMS báo: {v.errors.join(', ')}
          </p>
        )}
        <div className="mt-3 divide-y divide-gray-100">
          <Row label="Điện áp">{fixed(v.v, 2, 'V')}</Row>
          <Row label="Dòng (+ sạc, − xả)">{fixed(v.i, 1, 'A')}</Row>
          <Row label="Dung lượng còn">
            {v.cap === null ? '--' : n(v.cap, 1)}
            {v.full === null ? '' : ` / ${n(v.full, 0)}`} Ah
          </Row>
          {v.cells !== null && (
            <>
              <Row label={`Cell thấp nhất (${v.cells} cell)`}>{fixed(v.vmin, 3, 'V')}</Row>
              <Row label="Cell cao nhất">{fixed(v.vmax, 3, 'V')}</Row>
              <Row label="Lệch giữa các cell">{fixed(v.deltaMv, 0, 'mV')}</Row>
            </>
          )}
          <Row label="Nhiệt độ pin">{fixed(v.t, 1, '°C')}</Row>
          {v.tmos !== null && <Row label="Nhiệt độ mạch BMS">{fixed(v.tmos, 1, '°C')}</Row>}
          {v.chargeOn !== null && (
            <Row label="Cho phép sạc / xả">
              {v.chargeOn ? 'Bật' : 'Tắt'} / {v.dischargeOn ? 'Bật' : 'Tắt'}
            </Row>
          )}
          {v.cycles !== null && <Row label="Số chu kỳ">{v.cycles}</Row>}
          {v.soh !== null && <Row label="Sức khoẻ pin (SOH)">{v.soh} %</Row>}
        </div>
        {at && <p className="mt-2 text-xs text-gray-400">Cập nhật lúc {at.toLocaleString('vi-VN')}</p>}
      </div>
    </GlassCard>
  );
}

/** Chưa từng thấy mạch đọc BMS: còn thiếu bước nào. */
function SetupSteps({ d }: { d: HybridBms }) {
  const steps: { ok: boolean; text: string }[] = [
    { ok: d.online, text: d.online ? 'Thiết bị đang online' : 'Thiết bị đang offline: cấp nguồn và kết nối WiFi' },
    {
      ok: d.espSupported,
      text: d.espSupported
        ? `Bộ điều khiển đã có firmware ${d.espFw}`
        : `Cập nhật bộ điều khiển lên ${d.minEspFw} trở lên ở tab Cập nhật${d.espFw ? ` (đang ${d.espFw})` : ''}`,
    },
    { ok: false, text: 'Gắn mạch đọc BMS qua Bluetooth vào bộ điều khiển (4 dây: TX, RX, 5V, GND)' },
  ];
  return (
    <div className="mt-2">
      <p className="text-sm text-gray-500">
        Máy cần thêm một mạch đọc BMS để xem số liệu pin và chọn BMS tại đây. Các bước:
      </p>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            <span
              className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                s.ok ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {s.ok ? '✓' : i + 1}
            </span>
            <span className={s.ok ? 'text-gray-500' : 'text-gray-900'}>{s.text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-gray-500">Gắn xong, nút &quot;Tìm BMS&quot; tự hiện ở đây sau khoảng 1 phút.</p>
    </div>
  );
}

/** Tab "Pin": số liệu BMS, chọn BMS Bluetooth, tạm nhả BMS cho app JK. */
export function HybridBmsTab({ deviceId, readOnly }: { deviceId: string; readOnly: boolean }) {
  const queryClient = useQueryClient();
  const { ask, dialog } = useConfirm();
  const key = ['hybrid-bms', deviceId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => getHybridBms(deviceId),
    refetchInterval: (query) => {
      const s = (query.state.data as HybridBms | undefined)?.state;
      return s === 'ok' || s === 'paused' || s === 'device_offline' ? 5000 : 2000;
    },
  });
  // Kết quả quét có trước khi bấm Tìm: không phải câu trả lời của lần này.
  const [scanBefore, setScanBefore] = useState<string | null | undefined>(undefined);
  const mutation = useMutation({
    mutationFn: (a: HybridBmsAction) => sendHybridBms(deviceId, a),
    onSuccess: (d) => queryClient.setQueryData(key, d),
  });

  if (q.isLoading) {
    return (
      <div className="flex justify-center py-8">
        <LoadingSpinner />
      </div>
    );
  }
  const d = q.data;
  if (!d) return <p className="py-8 text-center text-sm text-red-600">Không tải được số liệu pin</p>;

  const st = STATE[d.state];
  const scanning = d.state === 'scanning';
  const asked = scanBefore !== undefined;
  const answered = asked && (d.scan?.at ?? null) !== scanBefore;
  const list = !scanning && (answered || (!asked && d.state === 'no_bms')) ? (d.scan?.items ?? []) : [];
  const canAct = !readOnly && !!d.board && d.online && d.state !== 'board_lost';
  const busy = mutation.isPending;
  const act = (a: HybridBmsAction) => mutation.mutate(a);

  return (
    <div className="space-y-3">
      {d.values && <Values d={d} />}

      <GlassCard icon={<Bluetooth className="w-5 h-5 text-blue-600" />} title="Kết nối BMS">
        <Row label="Trạng thái">
          <span className={`inline-flex items-center gap-1.5 ${TONE[st.tone]}`}>
            {st.tone === 'wait' && d.state !== 'no_bms' && d.state !== 'paused' && d.state !== 'none' && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            {st.text}
          </span>
        </Row>
        {d.board?.mac && (
          <>
            <Row label="BMS đang chọn">{d.board.model ?? 'JK BMS'}</Row>
            <Row label="Địa chỉ">
              <span className="font-mono text-xs">{d.board.mac}</span>
            </Row>
            {d.board.rssi !== null && (
              <Row label="Sóng Bluetooth">
                {signal(d.board.rssi)} ({d.board.rssi} dBm)
              </Row>
            )}
          </>
        )}
        {d.state === 'none' && <SetupSteps d={d} />}
        {HELP[d.state] && <p className="mt-2 text-sm text-gray-500">{HELP[d.state]}</p>}

        {canAct && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              className={d.board?.mac ? BTN_SECONDARY : BTN_PRIMARY}
              disabled={busy || scanning}
              onClick={() => {
                setScanBefore(d.scan?.at ?? null);
                act({ action: 'scan' });
              }}
            >
              <Search className="h-4 w-4" /> {scanning ? 'Đang tìm...' : 'Tìm BMS'}
            </button>
            {d.board?.mac &&
              (d.state === 'paused' ? (
                <button className={BTN_PRIMARY} disabled={busy} onClick={() => act({ action: 'resume' })}>
                  Nối lại ngay
                </button>
              ) : (
                <button
                  className={BTN_SECONDARY}
                  disabled={busy || scanning}
                  onClick={() => act({ action: 'pause', minutes: PAUSE_MIN })}
                >
                  Nhả {PAUSE_MIN} phút cho app JK
                </button>
              ))}
            {d.board?.mac && (
              <button
                className={BTN_DANGER}
                disabled={busy || scanning}
                onClick={async () => {
                  const ok = await ask({
                    title: 'Quên BMS này?',
                    text: 'Máy ngừng đọc số liệu pin cho tới khi bạn chọn lại một BMS.',
                    ok: 'Quên BMS',
                    danger: true,
                  });
                  if (ok) act({ action: 'forget' });
                }}
              >
                Quên BMS
              </button>
            )}
          </div>
        )}
        {mutation.isError && <p className="mt-3 text-sm text-red-600">{errText(mutation.error)}</p>}

        {scanning && <p className="mt-3 text-sm text-gray-500">Đang tìm quanh máy, mất khoảng 10 giây.</p>}
        {asked && !scanning && !busy && !answered && !mutation.isError && (
          <p className="mt-3 text-sm text-amber-700">Mạch đọc BMS chưa trả lời, hãy bấm Tìm BMS lại.</p>
        )}
        {answered && !scanning && list.length === 0 && (
          <p className="mt-3 text-sm text-amber-700">
            Không thấy BMS nào. Kiểm tra pin đã bật, đưa mạch lại gần pin và tắt app JK trên điện thoại.
          </p>
        )}
        {list.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-sm font-semibold text-gray-800">Chọn BMS của bạn</p>
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
              {list.map((b) => (
                <li key={b.mac} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">{b.name || 'JK BMS'}</p>
                    <p className="font-mono text-xs text-gray-500">{b.mac}</p>
                    <p className="text-xs text-gray-500">
                      {signal(b.rssi)}
                      {b.rssi !== null && ` (${b.rssi} dBm)`}
                    </p>
                  </div>
                  {b.current ? (
                    <span className="text-sm font-medium text-green-600">Đang chọn</span>
                  ) : (
                    canAct && (
                      <button
                        className={BTN_PRIMARY}
                        disabled={busy}
                        onClick={() => {
                          setScanBefore(undefined);
                          act({ action: 'select', mac: b.mac });
                        }}
                      >
                        Chọn
                      </button>
                    )
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-gray-500">
              Gần đó có nhiều BMS thì so địa chỉ với app JK, hoặc chọn cái có sóng mạnh nhất.
            </p>
          </div>
        )}
      </GlassCard>
      {dialog}
    </div>
  );
}
