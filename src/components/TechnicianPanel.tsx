import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BatteryCharging, ChevronRight, Cpu, Package, Shuffle, User } from 'lucide-react';
import { LoadingSpinner } from './LoadingSpinner';
import { getServicedDevices } from '../services/api';
import type { ServicedDevice, TechnicianMe } from '../types';

const KIND = {
  inverter: { label: 'Hòa lưới', icon: Cpu, path: '/devices' },
  hybrid: { label: 'Hybrid', icon: Shuffle, path: '/hybrids' },
  charger: { label: 'Bộ sạc', icon: BatteryCharging, path: '/chargers' },
} as const;

/** "Kỹ thuật" tab: the customers' devices this technician sold / services. */
export function TechnicianPanel({ me }: { me: TechnicianMe }) {
  const query = useQuery({ queryKey: ['technician-devices'], queryFn: getServicedDevices });
  const level = query.data?.level ?? me.level ?? 'view';
  const items = query.data?.items ?? [];
  // Customers first (by owner), devices not installed yet at the end.
  const groups = new Map<string, ServicedDevice[]>();
  for (const d of items) groups.set(d.ownerUid ?? '', [...(groups.get(d.ownerUid ?? '') ?? []), d]);
  const keys = [...groups.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : 0));

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-sm text-gray-700">
        Bạn là kỹ thuật viên{me.name ? ` (${me.name})` : ''}, phụ trách {me.used ?? items.length}/{me.maxDevices} thiết
        bị, quyền {level === 'control' ? 'xem và cài đặt' : 'chỉ xem'}. Thiết bị do công ty gán theo đơn bán.
        {!me.active && ' Vai trò đang bị tạm khoá.'}
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-8">
          <LoadingSpinner />
        </div>
      ) : query.error ? (
        <p className="text-center text-sm text-red-600">Không tải được danh sách thiết bị.</p>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center text-gray-500">
          Chưa có thiết bị nào. Công ty sẽ gán các thiết bị bạn đã bán vào tài khoản này.
        </div>
      ) : (
        keys.map((k) => {
          const group = groups.get(k)!;
          const first = group[0];
          return (
            <section key={k || 'none'} className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900">
                {k ? <User className="h-5 w-5 text-blue-600" /> : <Package className="h-5 w-5 text-gray-500" />}
                {k ? first.ownerName || first.ownerEmail || first.ownerUid : 'Chưa lắp / chưa thêm vào app'}
                <span className="text-sm font-normal text-gray-500">({group.length})</span>
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {group.map((d) => {
                  const k2 = d.kind ? KIND[d.kind] : null;
                  const Icon = k2?.icon ?? Package;
                  const body = (
                    <div className="flex items-start gap-3">
                      <div className="shrink-0 rounded-lg bg-blue-50 p-3">
                        <Icon className="h-6 w-6 text-blue-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words font-semibold text-gray-900">
                          {d.deviceName?.trim() || d.deviceId}
                        </h3>
                        <p className="text-sm text-gray-500">{k2 ? `${k2.label} · ${d.deviceId}` : 'Chưa lắp'}</p>
                      </div>
                      {k2 && <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-gray-400" />}
                    </div>
                  );
                  return k2 && d.ownerUid ? (
                    <Link
                      key={`${d.assignmentId}-${d.ownerUid}`}
                      to={`${k2.path}/${encodeURIComponent(d.deviceId)}?owner=${encodeURIComponent(d.ownerUid)}&tech=${level}`}
                      className="block rounded-lg border border-blue-200 bg-white p-4 shadow-sm hover:bg-blue-50/40"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div
                      key={d.assignmentId}
                      className="rounded-lg border border-gray-200 bg-white p-4 opacity-60 shadow-sm"
                    >
                      {body}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
