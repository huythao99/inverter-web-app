import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Plus } from 'lucide-react';
import { LoadingSpinner } from './LoadingSpinner';
import { TechnicianDeviceList } from './TechnicianDeviceList';
import { SlidingSegmented } from './SlidingSegmented';
import { addServicedDevice, getServicedDevices } from '../services/api';
import type { TechnicianMe } from '../types';

const KIND = {
  inverter: { label: 'Hòa lưới' },
  hybrid: { label: 'Hybrid' },
  charger: { label: 'Bộ sạc' },
} as const;

type Kind = keyof typeof KIND;

const INPUT =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

/** Lỗi theo ô ({ errors: [{ key, message }] }) hoặc câu báo chung của server. */
function addError(e: unknown): { text: string; fields: Record<string, string> } {
  if (isAxiosError(e)) {
    const d = e.response?.data as { message?: unknown; errors?: { key?: string; message?: string }[] } | undefined;
    const fields: Record<string, string> = {};
    for (const x of d?.errors ?? []) if (x.key) fields[x.key] = x.message ?? '';
    const m = d?.message;
    return { text: typeof m === 'string' ? m : 'Không thêm được thiết bị, hãy thử lại.', fields };
  }
  return { text: 'Không thêm được thiết bị, hãy thử lại.', fields: {} };
}

/** Kỹ thuật viên tự thêm máy của khách: mã, loại, email khách đăng nhập app. */
function AddServicedDevice({ disabled, onAdded }: { disabled: boolean; onAdded: (text: string) => void }) {
  const queryClient = useQueryClient();
  const [deviceId, setDeviceId] = useState('');
  const [kind, setKind] = useState<Kind | ''>('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState<{ text: string; fields: Record<string, string> } | null>(null);
  const mutation = useMutation({
    mutationFn: () => addServicedDevice({ deviceId: deviceId.trim(), kind: kind as Kind, email: email.trim() }),
    onSuccess: (r) => {
      setErr(null);
      setDeviceId('');
      setEmail('');
      queryClient.invalidateQueries({ queryKey: ['technician-devices'] });
      queryClient.invalidateQueries({ queryKey: ['technician-me'] });
      onAdded(
        r.added
          ? `Đã thêm ${r.deviceId} của ${r.ownerEmail}.`
          : `${r.deviceId} của ${r.ownerEmail} đã có trong danh sách của bạn.`
      );
    },
    onError: (e) => setErr(addError(e)),
  });
  const ready = deviceId.trim() !== '' && kind !== '' && email.trim() !== '';
  const fieldErr = (k: string) => err?.fields[k] && <p className="mt-1 text-xs text-red-600">{err.fields[k]}</p>;

  return (
    <form
      className="space-y-5 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !disabled) mutation.mutate();
      }}
    >
      <p className="text-sm text-gray-600">
        Thêm máy khách đã lắp vào danh sách của bạn. Máy phải có sẵn trong tài khoản app của khách, đúng mã và đúng
        loại.
      </p>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="tech-add-id">
          Mã thiết bị <span className="text-red-600">*</span>
        </label>
        <input
          id="tech-add-id"
          className={INPUT}
          placeholder="Ví dụ HybridControl0016"
          value={deviceId}
          onChange={(e) => setDeviceId(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          required
        />
        {fieldErr('deviceId')}
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="tech-add-kind">
          Loại thiết bị <span className="text-red-600">*</span>
        </label>
        <select
          id="tech-add-kind"
          className={`${INPUT} ${kind ? 'text-gray-900' : 'text-gray-400'}`}
          value={kind}
          onChange={(e) => setKind(e.target.value as Kind | '')}
          required
        >
          <option value="" disabled>
            Chọn loại thiết bị
          </option>
          {(['hybrid', 'inverter', 'charger'] as Kind[]).map((k) => (
            <option key={k} value={k} className="text-gray-900">
              {KIND[k].label}
            </option>
          ))}
        </select>
        {fieldErr('kind')}
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="tech-add-email">
          Tài khoản khách (email đăng nhập app) <span className="text-red-600">*</span>
        </label>
        <input
          id="tech-add-email"
          type="email"
          className={INPUT}
          placeholder="khach@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
          required
        />
        {fieldErr('email')}
      </div>
      {err && Object.keys(err.fields).length === 0 && <p className="text-sm text-red-600">{err.text}</p>}
      <button
        type="submit"
        disabled={!ready || disabled || mutation.isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
      >
        {mutation.isPending ? <LoadingSpinner size="sm" className="text-white" /> : <Plus className="h-4 w-4" />}
        Thêm thiết bị
      </button>
      {disabled && <p className="text-xs text-amber-600">Vai trò kỹ thuật viên đang bị tạm khoá.</p>}
    </form>
  );
}

/** "Kỹ thuật" tab: the customers' devices this technician sold / services. */
export function TechnicianPanel({ me }: { me: TechnicianMe }) {
  const [view, setView] = useState<'list' | 'add'>('list');
  const [notice, setNotice] = useState<string | null>(null);
  // Trạng thái máy (online / lỗi) làm mới mỗi 30 s.
  const query = useQuery({
    queryKey: ['technician-devices'],
    queryFn: getServicedDevices,
    refetchInterval: 30_000,
  });
  const level = query.data?.level ?? me.level ?? 'view';
  const items = query.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600 shadow-sm">
        <span className="font-medium text-gray-900">Kỹ thuật viên{me.name ? ` · ${me.name}` : ''}</span>
        <span>
          {me.used ?? items.length}/{me.maxDevices} máy
        </span>
        <span>Quyền {level === 'control' ? 'xem và cài đặt' : 'chỉ xem'}</span>
        {!me.active && <span className="font-medium text-amber-700">Vai trò đang bị tạm khoá</span>}
      </div>

      <SlidingSegmented
        value={view}
        onChange={(v) => {
          setView(v);
          setNotice(null);
        }}
        options={[
          { id: 'list', label: `Thiết bị phụ trách (${items.length})` },
          { id: 'add', label: '+ Thêm thiết bị' },
        ]}
        className="w-fit"
      />

      {notice && view === 'list' && (
        <p className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</p>
      )}

      {view === 'add' ? (
        <AddServicedDevice
          disabled={!me.active}
          onAdded={(text) => {
            setNotice(text);
            setView('list');
          }}
        />
      ) : query.isLoading ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner />
        </div>
      ) : query.error ? (
        <p className="text-center text-sm text-red-600">Không tải được danh sách thiết bị.</p>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-gray-500">
          Chưa có thiết bị nào. Công ty sẽ gán các thiết bị bạn đã bán, hoặc bạn tự thêm ở mục Thêm thiết bị.
        </div>
      ) : (
        <TechnicianDeviceList items={items} level={level} />
      )}
    </div>
  );
}
