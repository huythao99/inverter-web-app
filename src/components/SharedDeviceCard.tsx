import { Link } from 'react-router-dom';
import { ChevronRight, Eye } from 'lucide-react';
import { DeviceKindTile } from './ui/DeviceKindIcon';
import type { SharedDevice } from '../services/api';

interface SharedDeviceCardProps {
  device: SharedDevice;
  onLeave: (device: SharedDevice) => void;
  leaving?: boolean;
}

/** A device someone else shared read-only with the signed-in user. */
export function SharedDeviceCard({ device, onLeave, leaving }: SharedDeviceCardProps) {
  const isCharger = device.kind === 'charger';
  const to = `${isCharger ? '/chargers' : '/devices'}/${encodeURIComponent(
    device.deviceId
  )}?owner=${encodeURIComponent(device.ownerUid)}`;

  return (
    <div className="min-w-0 rounded-2xl border border-amber-200 bg-white shadow-sm transition-all hover:border-amber-300">
      <Link to={to} className="block p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <DeviceKindTile kind={device.kind} size="lg" />
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 break-words line-clamp-2">
                {device.deviceName?.trim() || device.deviceId}
              </h3>
              <p className="mt-0.5 truncate text-sm text-gray-500">{device.deviceId}</p>
              <span className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-medium">
                <Eye className="w-3 h-3" /> Chỉ xem
              </span>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-gray-400 shrink-0 mt-1" />
        </div>
      </Link>
      <div className="px-4 sm:px-6 pb-4 -mt-1 flex justify-end">
        <button
          onClick={() => onLeave(device)}
          disabled={leaving}
          className="text-xs text-gray-500 hover:text-red-600 disabled:opacity-50"
        >
          Bỏ theo dõi
        </button>
      </div>
    </div>
  );
}
