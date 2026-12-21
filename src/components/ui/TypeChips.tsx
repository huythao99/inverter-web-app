import { useEffect, useRef, type ReactNode } from 'react';

export interface TypeChip<T extends string> {
  id: T;
  label: string;
  icon: ReactNode;
  count?: number;
}

/** Hàng chip chọn loại thiết bị, cuộn ngang trên điện thoại (thay cho thanh gạch chân). */
export function TypeChips<T extends string>({
  items,
  value,
  onChange,
  label = 'Loại thiết bị',
}: {
  items: TypeChip<T>[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  useEffect(() => {
    refs.current[value]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [value]);
  return (
    <div
      role="tablist"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0"
    >
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            ref={(el) => {
              refs.current[it.id] = el;
            }}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(it.id)}
            className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
              on
                ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-500'
                : 'border-gray-200 bg-white text-gray-900 hover:border-gray-300'
            }`}
          >
            <span className={on ? 'text-blue-500' : 'text-gray-600'}>{it.icon}</span>
            {it.label}
            {it.count !== undefined && (
              <span
                className={`inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs font-bold ${
                  on ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'
                }`}
              >
                {it.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
