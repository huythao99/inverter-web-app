import { useEffect, useRef, useState } from 'react';
import { onMessage } from '../services/mqtt';
import { auth } from '../services/firebase';
import { hybridFlow, num, parseHinvlf } from '../services/hinvlf';
import { isLegacyInverter, watchLegacyLast } from '../services/legacyInverter';
import type { DeviceKind, OnlineState } from './useDevicesOnline';

/** Công suất tức thời (W) của một máy, cùng quy ước dấu với app (DeviceLive). */
export interface DeviceLive {
  /** + pin xả / − pin sạc. */
  battery: number;
  /** + lấy lưới / − đẩy lưới. */
  grid: number;
  home: number;
  solar: number;
  /** Qua biến tần / MPPT. */
  hub: number;
  /** Bộ sạc: điện áp ắc quy (V). */
  volt?: number;
}

const ZERO: DeviceLive = { battery: 0, grid: 0, home: 0, solar: 0, hub: 0 };

/** Khung số liệu của máy → công suất, cùng công thức với app. null = khung khác. */
export function liveFromFrame(kind: DeviceKind, raw: string): DeviceLive | null {
  if (kind === 'inverter') {
    const p = raw.replace(/\$/g, '').split('#').map(Number);
    if (p.length < 8 || !Number.isFinite(p[2]) || !Number.isFinite(p[4])) return null;
    // Phía pin gồm cả tổn hao (hiệu suất 0,94), như trang chi tiết.
    return { ...ZERO, battery: p[4] / 0.94, grid: p[2], home: p[2] + p[4], hub: p[4] };
  }
  const f = parseHinvlf(raw); // bộ sạc dùng cùng kiểu khung $TLM
  if (f?.type !== 'TLM') return null;
  if (kind === 'hybrid') {
    const flow = hybridFlow(f.items);
    if (flow.pinv === undefined) return null;
    return { ...ZERO, battery: flow.pinv, grid: flow.pgrid ?? 0, home: flow.load ?? 0, hub: flow.pinv };
  }
  const pos = (v?: string) => Math.max(0, num(v) ?? 0);
  const { VPV, IPV, PPV, VBAT, IBAT } = f.items;
  return {
    ...ZERO,
    solar: pos(PPV) || pos(VPV) * pos(IPV),
    hub: pos(VBAT) * pos(IBAT),
    volt: num(VBAT),
  };
}

/**
 * deviceId → khoá "cùng đường điện lưới": các máy chung nhóm chia sẻ (bật hay
 * tắt, vì dây không đổi), gộp khi các nhóm có máy chung. Cùng luật với máy chủ
 * (gridClustersOf). Máy không ở nhóm nào thì không có trong kết quả.
 */
export function gridLinesOf(groups: { members: { deviceId: string }[] }[]): Map<string, string> {
  const line = new Map<string, string>();
  for (const g of groups) {
    const ids = g.members.map((m) => m.deviceId).filter(Boolean);
    if (ids.length < 2) continue;
    const joined = new Set(ids.map((id) => line.get(id)).filter(Boolean));
    for (const [id, k] of line) if (joined.has(k)) line.set(id, ids[0]);
    for (const id of ids) line.set(id, ids[0]);
  }
  return line;
}

/**
 * Cộng các máy đang trực tuyến; máy mất kết nối không tính. Các máy trên cùng
 * đường điện ([lines]) đều đo cùng một dòng lưới nên lưới chỉ tính một lần:
 * trung bình của những máy đo được (khác 0). Nhà dùng tính lại theo đó.
 */
export function sumLive(
  frames: Record<string, DeviceLive>,
  ids: string[],
  online: Record<string, OnlineState>,
  lines: Map<string, string> = new Map()
): DeviceLive & { online: number } {
  const shared = new Map<string, number[]>();
  const t: DeviceLive & { online: number } = { ...ZERO, online: 0 };
  for (const id of ids) {
    if (online[id] !== 'online') continue;
    t.online++;
    const d = frames[id];
    if (!d) continue;
    t.battery += d.battery;
    const line = lines.get(id);
    if (line === undefined) {
      t.grid += d.grid;
      t.home += d.home;
    } else {
      t.home += d.home - d.grid; // phần máy tự phát, lưới cộng sau
      if (d.grid !== 0) shared.set(line, [...(shared.get(line) ?? []), d.grid]);
    }
    t.solar += d.solar;
    t.hub += d.hub;
    t.volt ??= d.volt;
  }
  for (const v of shared.values()) {
    const grid = v.reduce((s, x) => s + x, 0) / v.length;
    t.grid += grid;
    t.home += grid;
  }
  return t;
}

/**
 * Tổng công suất tức thời của các máy cùng loại, cho thẻ tổng quan. Không đăng
 * ký thêm kênh MQTT: useDevicesOnline (cùng trang) đã nghe
 * `{kind}/{uid}/+/data`. Máy hoà lưới cũ (< 400) lấy từ Firebase.
 */
export function useLiveTotals(
  kind: DeviceKind,
  ids: string[],
  online: Record<string, OnlineState>,
  lines?: Map<string, string>
) {
  const [frames, setFrames] = useState<Record<string, DeviceLive>>({});
  const pending = useRef<Record<string, DeviceLive>>({});
  const key = ids.join(',');

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid || !key) return;
    const known = new Set(key.split(','));
    const prefix = `${kind}/${uid}/`;
    pending.current = {};
    setFrames({});

    // Gộp các khung tới gần nhau: vẽ lại nhiều nhất 2 lần mỗi giây.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const put = (id: string, d: DeviceLive | null) => {
      if (!d) return;
      pending.current[id] = d;
      timer ??= setTimeout(() => {
        timer = null;
        setFrames((f) => ({ ...f, ...pending.current }));
      }, 500);
    };

    const off = onMessage((topic, message) => {
      if (!topic.startsWith(prefix) || !topic.endsWith('/data')) return;
      const id = topic.slice(prefix.length, -'/data'.length);
      if (!known.has(id)) return;
      try {
        const text = message.toString();
        put(id, liveFromFrame(kind, kind === 'inverter' ? String(JSON.parse(text)?.value ?? '') : text));
      } catch {
        // khung hỏng: bỏ qua
      }
    });
    const stops =
      kind === 'inverter'
        ? [...known]
            .filter(isLegacyInverter)
            .map((id) => watchLegacyLast(uid, id, (last) => put(id, liveFromFrame(kind, String(last?.value ?? '')))))
        : [];

    return () => {
      off();
      stops.forEach((s) => s());
      if (timer) clearTimeout(timer);
    };
  }, [kind, key]);

  return sumLive(frames, ids, online, lines);
}
