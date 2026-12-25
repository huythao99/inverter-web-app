import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { getHybridSchedule, saveHybridSchedule } from '../../../services/api';
import type { HybridHourlySchedule, HybridHourlySlot, HybridScheduleView } from '../../../types';
import { LoadingSpinner } from '../../LoadingSpinner';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT } from '../styles';
import { useConfirm } from '../useConfirm';
import { hasPmaxog, vexpBelowText } from '../../../services/hinvlf';

const MAX_SLOTS = 6;

type Draft = Pick<HybridHourlySchedule, 'en' | 'def' | 'slots'>;
type Errors = Record<string, string>;

const toMin = (s: string) => {
  const m = /^(\d{2}):(\d{2})$/.exec(s);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const fmtV = (v: number | string | undefined) =>
  v === undefined || v === '' ? '—' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: 1 });

/** Kiểm như server (hybrid-schedule.ts): dải, giờ, không chồng nhau. */
function validateDraft(d: Draft, lim: HybridScheduleView['limits']): Errors {
  const e: Errors = {};
  const vlo = lim.vcut ?? 5;
  const vhi = lim.vcv ?? 99.9;
  const pair = (p: { PMAX: number; VEXP: number }, key: string) => {
    if (!Number.isInteger(p.PMAX) || p.PMAX < 500 || p.PMAX > lim.cap) e[`${key}.PMAX`] = `500 – ${lim.cap} W`;
    if (!Number.isFinite(p.VEXP) || p.VEXP < vlo || p.VEXP > vhi) e[`${key}.VEXP`] = `${fmtV(vlo)} – ${fmtV(vhi)} V`;
  };
  pair(d.def, 'def');
  const used = new Array<number>(1440).fill(-1);
  d.slots.forEach((k, i) => {
    const key = `slots.${i}`;
    pair(k, key);
    const a = toMin(k.from);
    const b = toMin(k.to);
    if (a === null || b === null) {
      e[`${key}.time`] = 'Nhập giờ bắt đầu và kết thúc';
      return;
    }
    if (a === b) {
      e[`${key}.time`] = 'Giờ bắt đầu và kết thúc phải khác nhau';
      return;
    }
    for (let m = a; m !== b; m = (m + 1) % 1440) {
      if (used[m] >= 0) {
        e[`${key}.time`] = `Trùng với khung ${used[m] + 1}`;
        return;
      }
    }
    for (let m = a; m !== b; m = (m + 1) % 1440) used[m] = i;
  });
  return e;
}

/** Dòng trạng thái từ $SCHED của ESP32. */
function statusLine(v: HybridScheduleView): { tone: 'ok' | 'warn' | 'err' | 'info'; text: string } | null {
  const s = v.status;
  const sch = v.schedule;
  if (!sch) return null;
  if (v.src === 'LOCAL') {
    return {
      tone: 'warn',
      text: 'Lịch tạm dừng: trên máy đang chọn "Cai dat tu = MAY". Chọn APP trên máy để lịch chạy.',
    };
  }
  if (!v.synced) {
    return v.online
      ? { tone: 'info', text: 'Đang gửi lịch xuống thiết bị…' }
      : { tone: 'warn', text: 'Thiết bị đang offline: lịch sẽ được gửi khi thiết bị online lại.' };
  }
  if (!sch.en) return null;
  switch (s?.ST) {
    case 'NOTIME':
      return { tone: 'warn', text: 'Lịch chờ đồng bộ giờ (thiết bị chưa lấy được giờ qua Internet).' };
    case 'OFFLINE':
      return { tone: 'warn', text: 'Bộ điều khiển không nhận được dữ liệu từ máy, lịch tạm chờ.' };
    case 'BUSY':
      return { tone: 'info', text: 'Có người đang thao tác trên máy, thiết bị sẽ áp lịch lại sau 1 phút.' };
    case 'ERR': {
      const slot = Number(s.SLOT);
      const where = slot >= 0 ? `khung ${slot + 1}` : 'mức ngoài khung giờ';
      return {
        tone: 'err',
        text: `Máy không nhận ${where} (${s.ERR ?? 'lỗi'}${s.KEY ? ` ${s.KEY}` : ''}). Hãy sửa lại giá trị của khung này.`,
      };
    }
    case 'OK': {
      const slot = Number(s.SLOT);
      return {
        tone: 'ok',
        text: `Đang chạy ${slot >= 0 ? `khung ${slot + 1}` : 'mức ngoài khung giờ'}: CS tối đa ${s.PMAX} W, mức giữ áp pin ${fmtV(s.VEXP)} V.`,
      };
    }
    default:
      return null;
  }
}

/**
 * Máy vừa chuyển "Cai dat tu = MAY" giữa một khung: nó giữ (và đã ghi flash)
 * số của khung đó. Báo nếu khác mức ngoài khung giờ (§14, bảng Bẫy).
 */
function localHoldWarning(v: HybridScheduleView): string | null {
  const sch = v.schedule;
  const slot = Number(v.status?.SLOT ?? -1);
  if (!sch?.en || v.src !== 'LOCAL' || v.status?.ST !== 'LOCAL' || slot < 0 || !sch.slots[slot]) return null;
  const pmax = Number(v.cfg?.PMAX);
  const vexp = Number(v.cfg?.VEXP);
  if (pmax === sch.def.PMAX && Math.abs(vexp - sch.def.VEXP) < 0.05) return null;
  const k = sch.slots[slot];
  return `Lịch đã dừng. Máy đang giữ CS tối đa ${v.cfg?.PMAX ?? '—'} W, mức giữ áp pin ${fmtV(v.cfg?.VEXP)} V của khung ${k.from} – ${k.to}, hãy kiểm tra lại trên máy.`;
}

export function HybridScheduleTab({ deviceId, onOpenUpdate }: { deviceId: string; onOpenUpdate?: () => void }) {
  const queryClient = useQueryClient();
  const { ask, dialog } = useConfirm();
  const query = useQuery({
    queryKey: ['hybrid-schedule', deviceId],
    queryFn: () => getHybridSchedule(deviceId),
    refetchInterval: 10000,
  });
  const view = query.data;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Bản đang sửa: lấy từ server lần đầu (hoặc sau khi lưu).
  useEffect(() => {
    if (view && draft === null && view.schedule) {
      const s = view.schedule;
      setDraft({ en: s.en, def: { ...s.def }, slots: s.slots.map((k) => ({ ...k })) });
    }
  }, [view, draft]);

  const errors = useMemo(() => (view && draft ? validateDraft(draft, view.limits) : {}), [view, draft]);
  const allErrors = { ...errors, ...serverErrors };
  const dirty = useMemo(() => {
    if (!draft) return false;
    const s = view?.schedule;
    if (!s) return true;
    return JSON.stringify({ en: s.en, def: s.def, slots: s.slots }) !== JSON.stringify(draft);
  }, [draft, view]);

  const save = useMutation({
    mutationFn: (d: Draft) => saveHybridSchedule(deviceId, d),
    onSuccess: (v, d) => {
      queryClient.setQueryData(['hybrid-schedule', deviceId], v);
      void queryClient.invalidateQueries({ queryKey: ['hybrid-setting', deviceId] });
      void queryClient.invalidateQueries({ queryKey: ['hybrid-latest', deviceId] });
      setDraft(null);
      setServerErrors({});
      setMessage({
        ok: true,
        text: d.en
          ? 'Đã lưu lịch. Thiết bị áp khung giờ hiện tại trong vòng 1 phút.'
          : 'Đã tắt lịch. Máy về mức ngoài khung giờ và lưu lại.',
      });
    },
    onError: (err) => {
      if (isAxiosError(err)) {
        const data = err.response?.data as
          { message?: string; errors?: { key: string; message: string }[] } | undefined;
        setServerErrors(Object.fromEntries((data?.errors ?? []).map((x) => [x.key, x.message])));
        setMessage({ ok: false, text: data?.message ?? 'Không lưu được lịch' });
      } else setMessage({ ok: false, text: 'Không lưu được lịch' });
    },
  });

  if (query.isLoading) {
    return (
      <div className="flex justify-center py-8">
        <LoadingSpinner />
      </div>
    );
  }
  if (!view) {
    return (
      <div className="text-center py-6">
        <p className="text-red-600 text-sm">Không tải được lịch</p>
        <button onClick={() => query.refetch()} className={`mt-3 ${BTN_SECONDARY}`}>
          Thử lại
        </button>
      </div>
    );
  }

  const local = view.src === 'LOCAL';
  const cfgPmax = Number(view.cfg?.PMAX);
  const cfgVexp = Number(view.cfg?.VEXP);
  // Bật lần đầu: điền sẵn mức ngoài khung bằng $CFG hiện tại (§14).
  const startDraft = (): Draft => ({
    en: true,
    def: {
      PMAX: Number.isFinite(cfgPmax) ? Math.min(cfgPmax, view.limits.cap) : view.limits.cap,
      VEXP: Number.isFinite(cfgVexp) ? cfgVexp : (view.limits.vcut ?? 48),
    },
    slots: [],
  });
  const status = statusLine(view);
  const hold = localHoldWarning(view);

  const setSlot = (i: number, patch: Partial<HybridHourlySlot>) =>
    setDraft((x) => (x ? { ...x, slots: x.slots.map((k, j) => (j === i ? { ...k, ...patch } : k)) } : x));
  const addSlot = () =>
    setDraft((x) =>
      x && x.slots.length < MAX_SLOTS
        ? { ...x, slots: [...x.slots, { from: '', to: '', PMAX: x.def.PMAX, VEXP: x.def.VEXP }] }
        : x
    );

  const onSave = async () => {
    if (!draft || Object.keys(errors).length) return;
    setMessage(null);
    if (!draft.en && view.schedule?.en) {
      const ok = await ask({
        title: 'Tắt lịch theo giờ?',
        text: `Máy sẽ về mức ngoài khung giờ (CS tối đa ${draft.def.PMAX} W, mức giữ áp pin ${fmtV(draft.def.VEXP)} V) và lưu lại vào máy.`,
        ok: 'Tắt lịch',
      });
      if (!ok) return;
    }
    const higher = draft.en ? draft.slots.filter((k) => k.VEXP > draft.def.VEXP) : [];
    if (higher.length) {
      const ok = await ask({
        title: 'Khung giờ giữ pin cao hơn mức thường',
        text: `${vexpBelowText(view.cfg?.MODE)}:`,
        list: higher.map((k) => `${k.from} – ${k.to}: ${fmtV(k.VEXP)} V`),
        ok: 'Lưu lịch',
      });
      if (!ok) return;
    }
    save.mutate(draft);
  };

  if (!view.supported) {
    return (
      <div className={`${CARD} p-4 sm:p-5 text-sm text-gray-700`}>
        <h4 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-blue-700" /> Lịch theo giờ
        </h4>
        <p>
          Cần cập nhật bộ điều khiển (ESP32) lên bản {view.minEspFw} trở lên để dùng lịch theo giờ
          {view.espFw ? ` (đang chạy ${view.espFw})` : ''}.
        </p>
        {onOpenUpdate && (
          <button type="button" onClick={onOpenUpdate} className={`mt-3 ${BTN_PRIMARY}`}>
            Đến trang Cập nhật
          </button>
        )}
      </div>
    );
  }

  const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));
  const err = (k: string) => allErrors[k] && <p className="mt-1 text-xs text-red-600">{allErrors[k]}</p>;
  const valueInputs = (
    p: { PMAX: number; VEXP: number },
    key: string,
    onChange: (x: Partial<{ PMAX: number; VEXP: number }>) => void
  ) => (
    <div className="grid grid-cols-2 gap-2">
      <label className="text-xs text-gray-600">
        CS tối đa{hasPmaxog(view.cfg) ? ' khi hòa lưới' : ''} (W)
        <input
          type="number"
          inputMode="numeric"
          step={100}
          min={500}
          max={view.limits.cap}
          value={Number.isFinite(p.PMAX) ? p.PMAX : ''}
          onChange={(e) => onChange({ PMAX: num(e.target.value) })}
          className={`${INPUT} mt-1`}
          disabled={local}
        />
        {err(`${key}.PMAX`)}
      </label>
      <label className="text-xs text-gray-600">
        Mức giữ áp pin (V)
        <input
          type="number"
          inputMode="decimal"
          step={0.1}
          value={Number.isFinite(p.VEXP) ? p.VEXP : ''}
          onChange={(e) => onChange({ VEXP: num(e.target.value) })}
          className={`${INPUT} mt-1`}
          disabled={local}
        />
        {err(`${key}.VEXP`)}
      </label>
    </div>
  );

  const toneCls = {
    ok: 'bg-green-50 border-green-200 text-green-800',
    warn: 'bg-amber-50 border-amber-200 text-amber-800',
    err: 'bg-red-50 border-red-200 text-red-700',
    info: 'bg-blue-50 border-blue-200 text-blue-800',
  };

  return (
    <div className="space-y-4">
      {dialog}
      <div className={`${CARD} p-4 sm:p-5`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-base font-semibold text-gray-900 flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-blue-700" /> Lịch theo giờ
            </h4>
            <p className="mt-1 text-xs text-gray-500">
              Đổi Công suất tối đa và Mức giữ áp pin theo giờ trong ngày (giờ Việt Nam). Bộ điều khiển tự áp theo giờ,
              kể cả khi mất Internet.
              {hasPmaxog(view.cfg) && ' Lịch chỉ đổi công suất khi hòa lưới, không đổi mức khi chạy độc lập.'} Chỉ chạy
              khi trên máy chọn "Cai dat tu = APP".
            </p>
          </div>
          <label className={`inline-flex items-center gap-2 shrink-0 ${local ? 'opacity-50' : 'cursor-pointer'}`}>
            <span className="text-sm text-gray-700">{(draft?.en ?? view.schedule?.en) ? 'Bật' : 'Tắt'}</span>
            <input
              type="checkbox"
              className="w-5 h-5 accent-blue-600"
              checked={!!(draft?.en ?? view.schedule?.en)}
              disabled={local}
              onChange={(e) => {
                const on = e.target.checked;
                setMessage(null);
                setDraft((x) => (x ? { ...x, en: on } : on ? startDraft() : x));
              }}
            />
          </label>
        </div>

        {status && (
          <div className={`mt-3 flex items-start gap-2 rounded-lg border p-3 text-sm ${toneCls[status.tone]}`}>
            {status.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            ) : status.tone === 'info' ? (
              <RefreshCw className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <p>{status.text}</p>
          </div>
        )}
        {hold && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border p-3 text-sm bg-amber-50 border-amber-200 text-amber-800">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <p>{hold}</p>
          </div>
        )}
      </div>

      {draft && (
        <>
          <div className={`${CARD} p-4 sm:p-5 space-y-2`}>
            <h5 className="text-sm font-semibold text-gray-900">Ngoài khung giờ</h5>
            <p className="text-xs text-gray-500">Dùng cho mọi giờ không thuộc khung nào, và khi tắt lịch.</p>
            {valueInputs(draft.def, 'def', (x) => setDraft({ ...draft, def: { ...draft.def, ...x } }))}
          </div>

          {draft.slots.map((k, i) => (
            <div
              key={i}
              className={`${CARD} p-4 sm:p-5 space-y-2 ${view.slotNow === i && view.schedule?.en ? 'ring-2 ring-blue-400' : ''}`}
            >
              <div className="flex items-center justify-between">
                <h5 className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-gray-500" /> Khung {i + 1}
                  {view.slotNow === i && view.schedule?.en && (
                    <span className="ml-1 text-xs font-medium text-blue-700">· đang trong khung</span>
                  )}
                </h5>
                {!local && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, slots: draft.slots.filter((_, j) => j !== i) })}
                    className="p-1.5 text-gray-400 hover:text-red-600"
                    aria-label={`Xóa khung ${i + 1}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-gray-600">
                  Từ
                  <input
                    type="time"
                    value={k.from}
                    onChange={(e) => setSlot(i, { from: e.target.value })}
                    className={`${INPUT} mt-1`}
                    disabled={local}
                  />
                </label>
                <label className="text-xs text-gray-600">
                  Đến
                  <input
                    type="time"
                    value={k.to}
                    onChange={(e) => setSlot(i, { to: e.target.value })}
                    className={`${INPUT} mt-1`}
                    disabled={local}
                  />
                </label>
              </div>
              {err(`slots.${i}.time`)}
              {toMin(k.to) !== null && toMin(k.from) !== null && toMin(k.to)! < toMin(k.from)! && (
                <p className="text-xs text-gray-500">Qua nửa đêm, kết thúc sáng hôm sau.</p>
              )}
              {valueInputs(k, `slots.${i}`, (x) => setSlot(i, x))}
              {k.VEXP > draft.def.VEXP && (
                <p className="text-xs text-amber-700">Cao hơn mức ngoài khung. {vexpBelowText(view.cfg?.MODE)}.</p>
              )}
            </div>
          ))}

          {!local && draft.slots.length < MAX_SLOTS && (
            <button type="button" onClick={addSlot} className={`${BTN_SECONDARY} w-full`}>
              <Plus className="w-4 h-4" /> Thêm khung giờ ({draft.slots.length}/{MAX_SLOTS})
            </button>
          )}

          <p className="text-xs text-gray-500">
            Công suất tối đa: 500 – {view.limits.cap.toLocaleString('vi-VN')} W
            {view.limits.sys ? ` (pin ${view.limits.sys} V)` : ''}. Mức giữ áp pin: {fmtV(view.limits.vcut ?? 5)} –{' '}
            {fmtV(view.limits.vcv)} V (từ Pin ngắt xả đến Áp sạc).
          </p>

          {message && <p className={`text-sm ${message.ok ? 'text-green-700' : 'text-red-600'}`}>{message.text}</p>}
          {!local && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void onSave()}
                disabled={!dirty || save.isPending || Object.keys(errors).length > 0}
                className={`${BTN_PRIMARY} flex-1`}
              >
                {save.isPending && <RefreshCw className="w-4 h-4 animate-spin" />}
                Lưu lịch
              </button>
              {dirty && view.schedule && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(null);
                    setServerErrors({});
                    setMessage(null);
                  }}
                  className={BTN_SECONDARY}
                >
                  Hủy
                </button>
              )}
            </div>
          )}
        </>
      )}
      {!draft && !view.schedule && <p className="text-sm text-gray-500 px-1">Bật công tắc để đặt lịch.</p>}
      {!draft && message && (
        <p className={`text-sm px-1 ${message.ok ? 'text-green-700' : 'text-red-600'}`}>{message.text}</p>
      )}
    </div>
  );
}
