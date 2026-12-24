import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BatteryCharging,
  ChevronDown,
  ChevronRight,
  Cpu,
  Lock,
  Package,
  Search,
  Shuffle,
  User,
  Wifi,
  X,
} from 'lucide-react';
import type { ServicedDevice } from '../types';
import { SlidingSegmented } from './SlidingSegmented';

// Cùng icon / màu với thẻ thiết bị ở các tab Hoà lưới / Hybrid / Bộ sạc (DeviceCard).
const KIND = {
  inverter: { label: 'Hòa lưới', icon: Cpu, path: '/devices', bg: 'bg-blue-50', fg: 'text-blue-700' },
  hybrid: { label: 'Hybrid', icon: Shuffle, path: '/hybrids', bg: 'bg-purple-50', fg: 'text-purple-600' },
  charger: { label: 'Bộ sạc', icon: BatteryCharging, path: '/chargers', bg: 'bg-green-50', fg: 'text-green-600' },
} as const;
type Kind = keyof typeof KIND;
type StatusFilter = 'all' | 'online' | 'offline' | 'fault';

/** 0 lỗi / khoá, 1 offline, 2 online, 3 chưa lắp: lỗi lên đầu. */
const rank = (d: ServicedDevice) => (!d.ownerUid ? 3 : d.fault || d.locked ? 0 : d.online ? 2 : 1);

function ago(at: string | null | undefined): string {
  if (!at) return 'chưa có dữ liệu';
  const s = Math.max(0, (Date.now() - new Date(at).getTime()) / 1000);
  if (s < 90) return 'vừa xong';
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400 * 2) return `${Math.round(s / 3600)} giờ trước`;
  return `${Math.round(s / 86400)} ngày trước`;
}

/** Thẻ máy cùng kiểu DeviceCard ở trang chủ (gọn hơn): icon theo loại, tên, mã, Online / Offline. */
function Row({ d, level }: { d: ServicedDevice; level: string }) {
  const k = d.kind ? KIND[d.kind] : null;
  const Icon = k?.icon ?? Package;
  const name = d.deviceName?.trim() || '';
  const bad = !!(d.fault || d.locked);
  const body = (
    <div className="flex items-start gap-3 p-4">
      <div className={`shrink-0 rounded-lg p-3 ${k ? k.bg : 'bg-gray-50'}`}>
        <Icon className={`h-6 w-6 ${k ? k.fg : 'text-gray-400'}`} />
      </div>
      <div className="min-w-0 flex-1">
        <h3
          className={`truncate text-base font-semibold ${name ? 'text-gray-900' : 'italic text-gray-400'}`}
          title={name || undefined}
        >
          {name || 'Chưa đặt tên'}
        </h3>
        <p className="mt-0.5 flex min-w-0 items-center text-sm text-gray-500">
          <Wifi className="mr-1 h-4 w-4 shrink-0" />
          <span className="truncate">{d.deviceId}</span>
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {!d.ownerUid ? (
            <span className="font-semibold text-gray-500">Chưa lắp</span>
          ) : d.online ? (
            <span className="inline-flex items-center font-semibold text-green-700">
              <span className="mr-1.5 h-2 w-2 rounded-full bg-green-500" />
              Online
            </span>
          ) : (
            <span className="inline-flex items-center font-semibold text-red-600">
              <span className="mr-1.5 h-2 w-2 rounded-full bg-red-500" />
              Offline <span className="ml-1 font-normal text-gray-500">· {ago(d.lastSeenAt)}</span>
            </span>
          )}
          {k && <span className="text-gray-500">{k.label}</span>}
          {d.firmwareVersion && <span className="text-gray-500">v{d.firmwareVersion}</span>}
          {d.locked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700">
              <Lock className="h-3 w-3" /> Khoá
            </span>
          ) : (
            d.fault && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700">
                <AlertTriangle className="h-3 w-3" /> Lỗi {d.fault}
              </span>
            )
          )}
        </div>
      </div>
      {k && d.ownerUid && <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-gray-400" />}
    </div>
  );
  const card = `block min-w-0 rounded-lg border bg-white shadow-sm transition-all ${
    bad ? 'border-red-200' : 'border-gray-200'
  }`;
  return k && d.ownerUid ? (
    <Link
      to={`${k.path}/${encodeURIComponent(d.deviceId)}?owner=${encodeURIComponent(d.ownerUid)}&tech=${level}`}
      className={`${card} hover:border-blue-300 hover:shadow-md`}
    >
      {body}
    </Link>
  ) : (
    <div className={`${card} opacity-60`}>{body}</div>
  );
}

/**
 * Danh sách máy kỹ thuật viên phụ trách: tìm theo mã / tên / khách, lọc loại
 * và trạng thái, nhóm theo khách (thu gọn được), máy lỗi / offline lên đầu.
 */
export function TechnicianDeviceList({ items, level }: { items: ServicedDevice[]; level: string }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  const counts = useMemo(
    () => ({
      online: items.filter((d) => d.online).length,
      offline: items.filter((d) => d.ownerUid && !d.online).length,
      fault: items.filter((d) => d.fault || d.locked).length,
    }),
    [items]
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((d) => {
      if (kind !== 'all' && d.kind !== kind) return false;
      if (status === 'online' && !d.online) return false;
      if (status === 'offline' && (!d.ownerUid || d.online)) return false;
      if (status === 'fault' && !(d.fault || d.locked)) return false;
      if (!s) return true;
      return [d.deviceId, d.deviceName, d.description, d.ownerEmail, d.ownerName].some((x) =>
        (x ?? '').toLowerCase().includes(s)
      );
    });
  }, [items, q, kind, status]);

  // Nhóm theo khách; nhóm có máy lỗi / offline lên trước, chưa lắp cuối cùng.
  const groups = useMemo(() => {
    const m = new Map<string, ServicedDevice[]>();
    for (const d of filtered) m.set(d.ownerUid ?? '', [...(m.get(d.ownerUid ?? '') ?? []), d]);
    for (const list of m.values()) list.sort((a, b) => rank(a) - rank(b) || a.deviceId.localeCompare(b.deviceId));
    const label = (k: string) => {
      const f = m.get(k)![0];
      return k ? f.ownerName || f.ownerEmail || k : '';
    };
    return [...m.keys()]
      .sort((a, b) => {
        if (!a || !b) return a ? -1 : b ? 1 : 0;
        const ra = Math.min(...m.get(a)!.map(rank));
        const rb = Math.min(...m.get(b)!.map(rank));
        return ra - rb || label(a).localeCompare(label(b));
      })
      .map((k) => ({ key: k, label: label(k), list: m.get(k)! }));
  }, [filtered]);

  const searching = q.trim() !== '' || kind !== 'all' || status !== 'all';
  // Nhiều khách: thu gọn mặc định, trừ nhóm có máy lỗi; đang tìm thì mở hết.
  const isOpen = (key: string, list: ServicedDevice[]) =>
    closed[key] === undefined ? searching || groups.length <= 4 || list.some((d) => rank(d) === 0) : !closed[key];

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm mã máy, tên, email khách…"
            className="w-full rounded-lg border h-12 border-gray-300 bg-white pl-9 pr-9 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-600"
              aria-label="Xoá tìm kiếm"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2 overflow-x-auto scrollbar-none">
          <SlidingSegmented
            value={status}
            onChange={setStatus}
            options={[
              { id: 'all', label: `Tất cả (${items.length})` },
              { id: 'fault', label: `Có lỗi (${counts.fault})` },
              { id: 'offline', label: `Offline (${counts.offline})` },
              { id: 'online', label: `Online (${counts.online})` },
            ]}
          />
          <SlidingSegmented
            value={kind}
            onChange={setKind}
            options={[
              { id: 'all', label: 'Mọi loại' },
              { id: 'hybrid', label: 'Hybrid' },
              { id: 'inverter', label: 'Hòa lưới' },
              { id: 'charger', label: 'Bộ sạc' },
            ]}
          />
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-lg border border-gray-200 bg-white p-6 text-center text-sm text-gray-500 shadow-sm sm:p-12">
          Không có máy nào khớp.
        </p>
      ) : (
        groups.map(({ key, label, list }) => {
          const open = isOpen(key, list);
          const bad = list.filter((d) => rank(d) === 0).length;
          const on = list.filter((d) => d.online).length;
          return (
            <section key={key || 'none'} className="space-y-3">
              <button
                type="button"
                onClick={() => setClosed((c) => ({ ...c, [key]: open }))}
                className="flex w-full items-center gap-2 text-left"
              >
                {key ? (
                  <User className="h-5 w-5 shrink-0 text-blue-700" />
                ) : (
                  <Package className="h-5 w-5 shrink-0 text-gray-500" />
                )}
                <span className="min-w-0 truncate text-base font-semibold text-gray-900 sm:text-lg">
                  {key ? label : 'Chưa lắp / chưa thêm vào app'}
                </span>
                <span className="shrink-0 text-sm font-normal text-gray-500">({list.length})</span>
                <span className="flex-1" />
                {bad > 0 && (
                  <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                    {bad} lỗi
                  </span>
                )}
                {key && <span className="shrink-0 text-xs text-gray-500">{on} online</span>}
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
                />
              </button>
              {open && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {list.map((d) => (
                    <Row key={`${d.assignmentId}-${d.ownerUid ?? ''}`} d={d} level={level} />
                  ))}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
