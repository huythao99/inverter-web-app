import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { Device, ChargerDevice } from '../types';
import type { OnlineState } from '../hooks/useDevicesOnline';
import { DeviceKindTile, KIND_TONE } from './ui/DeviceKindIcon';

interface DeviceCardProps {
  device: Device | ChargerDevice;
  variant?: 'inverter' | 'charger' | 'hybrid';
  /** Live online state (MQTT heartbeat). Omitted = no badge. */
  online?: OnlineState;
}

const ONLINE_BADGE: Record<OnlineState, { label: string; dot: string; text: string; bg: string }> = {
  online: { label: 'Trực tuyến', dot: 'bg-green-500', text: 'text-green-700', bg: 'bg-green-50' },
  offline: { label: 'Mất kết nối', dot: 'bg-red-500', text: 'text-red-700', bg: 'bg-red-50' },
  checking: { label: 'Đang kiểm tra', dot: 'bg-gray-300 animate-pulse', text: 'text-gray-600', bg: 'bg-gray-100' },
};

export function DeviceCard({ device, variant = 'inverter', online }: DeviceCardProps) {
  const to =
    variant === 'charger'
      ? `/chargers/${device.deviceId}`
      : variant === 'hybrid'
        ? `/hybrids/${device.deviceId}`
        : `/devices/${device.deviceId}`;
  const name = device.deviceName?.trim();

  return (
    <Link
      to={to}
      className="group block min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-300 sm:p-5"
    >
      <div className="flex items-center gap-3">
        <DeviceKindTile kind={variant} size="lg" />
        <div className="min-w-0 flex-1">
          <h3
            className={`truncate text-base font-semibold ${name ? 'text-gray-900' : 'italic text-gray-400'}`}
            title={name || undefined}
          >
            {name || 'Chưa đặt tên'}
          </h3>
          <p className="truncate text-sm text-gray-500">{device.deviceId}</p>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-gray-400 transition-colors group-hover:text-blue-500" />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {online && (
          <span
            className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold ${ONLINE_BADGE[online].bg} ${ONLINE_BADGE[online].text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${ONLINE_BADGE[online].dot}`} />
            {ONLINE_BADGE[online].label}
          </span>
        )}
        <span className="inline-flex h-6 items-center rounded-md bg-gray-100 px-2 text-xs font-semibold text-gray-600">
          {KIND_TONE[variant].label}
        </span>
        <span className="inline-flex h-6 items-center rounded-md bg-gray-100 px-2 text-xs font-semibold text-gray-600">
          FW {device.firmwareVersion || '—'}
        </span>
      </div>

      {device.updatedAt && (
        <p className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-500">
          Cập nhật {new Date(device.updatedAt).toLocaleString('vi-VN')}
        </p>
      )}
    </Link>
  );
}
