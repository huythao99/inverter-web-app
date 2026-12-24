import type { ReactElement } from 'react';

// Biểu tượng loại thiết bị theo chức năng, giống app di động:
// hoà lưới = hộp biến tần + sóng sin, hybrid = hộp + mũi tên hai chiều,
// bộ sạc = pin + tia sét.
export type DeviceKind = 'inverter' | 'hybrid' | 'charger';

const PATHS: Record<DeviceKind, ReactElement> = {
  inverter: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M7 12.5c1.2-2.4 2.4-2.4 3.5 0s2.3 2.4 3.5 0 2.3-2.4 3 0" />
      <path d="M8 7h8" />
    </>
  ),
  hybrid: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M9.5 16V8M7.5 10l2-2 2 2M14.5 8v8M12.5 14l2 2 2-2" />
    </>
  ),
  charger: (
    <>
      <rect x="2" y="7" width="17" height="10" rx="2.5" />
      <path d="M21.5 10.5v3" />
      <path d="m11.5 9-2.5 3.5h3l-2.5 3.5" />
    </>
  ),
};

export function DeviceKindIcon({ kind, className = 'h-5 w-5' }: { kind: DeviceKind; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {PATHS[kind]}
    </svg>
  );
}

/** Màu ô biểu tượng theo loại (nền nhạt + màu nét). */
export const KIND_TONE: Record<DeviceKind, { bg: string; fg: string; label: string }> = {
  inverter: { bg: 'bg-blue-50', fg: 'text-blue-500', label: 'Hoà lưới' },
  hybrid: { bg: 'bg-energy-battery-soft', fg: 'text-energy-battery', label: 'Hybrid' },
  charger: { bg: 'bg-energy-solar-soft', fg: 'text-energy-solar', label: 'Bộ sạc' },
};

export function DeviceKindTile({ kind, size = 'md' }: { kind: DeviceKind; size?: 'sm' | 'md' | 'lg' }) {
  const t = KIND_TONE[kind];
  const box = size === 'lg' ? 'h-12 w-12 rounded-lg' : size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-10 w-10 rounded-lg';
  const ico = size === 'lg' ? 'h-7 w-7' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${box} ${t.bg} ${t.fg}`}>
      <DeviceKindIcon kind={kind} className={ico} />
    </span>
  );
}
