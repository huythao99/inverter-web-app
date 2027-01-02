export interface Device {
  _id: string;
  userId: string;
  deviceId: string;
  deviceName: string;
  firmwareVersion?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DeviceSettings {
  _id?: string;
  userId: string;
  deviceId: string;
  value: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DeviceSchedule {
  _id?: string;
  userId: string;
  deviceId: string;
  schedule: string;
  /** Lập lịch bật / tắt (tắt: máy chạy theo Cài đặt, các khung vẫn giữ). Vắng = bật. */
  enabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GridTieStatus {
  deviceId: string;
  status: number; // 1 = OFF, 0 = ON
  gridTieOff: boolean;
}

export interface InverterData {
  _id?: string;
  userId: string;
  deviceId: string;
  value: string;
  totalACapacity?: number;
  totalA2Capacity?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DailyTotal {
  _id: string;
  userId: string;
  deviceId: string;
  date: string;
  totalA: number;
  totalA2: number;
  timezone: string;
  createdAt?: string;
  updatedAt?: string;
}

// ---- Charger (Web người dùng cuối dùng bộ /api/user/chargers/*, Firebase JWT) ----
export interface ChargerDevice {
  _id: string;
  userId: string;
  deviceId: string; // dạng ChargerControl<N>
  deviceName: string;
  description?: string;
  firmwareVersion?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Snapshot realtime đã được backend giải mã từ khung raw ($TLM/$CFG/$INFO)
export interface ChargerLatest {
  userId: string;
  deviceId: string;
  status?: string; // online/offline suy ra từ heartbeat
  st?: string; // trạng thái chạy (RUN/...)
  flt?: string; // mã lỗi (0 = ok)
  lock?: string;
  rtry?: string;
  out?: string; // BAT/...
  mode?: string; // MPPT/...
  ms?: string; // TRACK/...
  temp?: string; // nhiệt độ (°C)
  // PV (đầu vào solar)
  vpv?: string;
  ipv?: string;
  ppv?: string;
  // Ắc quy / sạc
  vbat?: string;
  ibat?: string;
  il?: string;
  duty?: string;
  vref?: string;
  // Cấu hình đang áp dụng thật trên máy ($CFG)
  cfgVbat?: string;
  cfgIbat?: string;
  cfgPbat?: string;
  src?: string; // ESP/LOCAL
  cfgOut?: string;
  // Thông tin thiết bị
  fw?: string;
  hw?: string;
  raw?: string;
  updatedAt?: string;
}

export interface ChargerSetting {
  _id?: string;
  userId: string;
  deviceId: string;
  value: string; // chuỗi 8 số HHHHLLLL
  vbat?: number; // đã decode: HHHH / 10
  ibat?: number; // đã decode: LLLL / 10
  createdAt?: string;
  updatedAt?: string;
}

// ---- Hybrid (/api/user/hybrids/*): STM32 HINVLF v1 inverter ----
export type HybridDevice = ChargerDevice; // deviceId dạng HybridControl<N>

/** Khung STM32 dạng KEY -> VALUE (chuỗi, đúng như máy gửi). */
export type HinvlfFrame = Record<string, string>;

export interface HybridNak {
  of: string; // "SET" | "CMD FAULT_RST" ...
  err: string; // CRC FORMAT UNSUP KEY VALUE RANGE LOCAL BUSY FLASH
  key?: string;
  raw?: string;
  at: string;
}

export interface HybridLatest {
  userId?: string;
  deviceId: string;
  tlm?: HinvlfFrame;
  tlmAt?: string;
  cfg?: HinvlfFrame;
  cfgAt?: string;
  info?: HinvlfFrame;
  lastNak?: HybridNak | null;
  status?: string;
  lastSeenAt?: string;
  updatedAt?: string;
  /** $SCHED của ESP32 (lịch theo giờ): VER EN ST SLOT PMAX VEXP PEXP PK [ERR KEY]. */
  sched?: Record<string, string>;
  /** Lịch server giữ: bật / tắt, phiên bản, giờ các khung. */
  hourly?: { en: boolean; ver: number; slots: { from: string; to: string }[] } | null;
}

export type HybridMode = 'OFF' | 'OFFGRID' | 'LOAD' | 'CHG' | 'EXPORT' | 'ACCOUPLE' | 'LOADACC' | 'LOADHOLD';
export type HybridNumberKey = 'PCHG' | 'PEXP' | 'PIMP' | 'VEXP' | 'VCUT' | 'VRES' | 'PMAX' | 'PCMAX' | 'PMAXOG';
export type HybridConfigKey = 'MODE' | HybridNumberKey;
export type HybridConfig = { MODE?: HybridMode } & Partial<Record<HybridNumberKey, number>>;

export interface HybridSetting {
  userId: string;
  deviceId: string;
  config: HybridConfig; // các giá trị người dùng đã đặt (server giữ)
  set: string;
  updatedAt: string | null;
  cfg: HinvlfFrame | null; // $CFG máy đang chạy
  cfgAt: string | null;
  src: string | null; // LOCAL | ESP
  pending: HybridConfigKey[]; // chưa áp dụng xuống máy
  lastNak: HybridNak | null;
  status: string;
  /** Lúc lưu thay đổi đang chờ máy áp dụng (BE mới). */
  requestAt?: string | null;
  /** Firmware STM32 ($INFO FW), để làm mờ chế độ máy không chạy được. */
  fw?: string | null;
  /** $TLM IST mới nhất; "HWTEST" (STM32 >= 5.4.30) = máy đang test phần cứng. */
  ist?: string | null;
  /** BE: đang test phần cứng và $TLM còn mới. */
  hwTest?: boolean;
  /** $ADV SYS (hệ pin, V); null = chưa đọc được. */
  sys?: number | null;
  /** STM32 5.4.37: trần PMAX / PCMAX = 6000 × min(SYS/48, 1). */
  powerCap?: number;
  /** Lịch theo giờ (§14): đang bật thì PMAX / VEXP "Theo lịch", khóa. */
  hourly?: { en: boolean; ver: number } | null;
}

/** Một khung giờ của lịch PMAX / VEXP ("HH:MM", giờ Việt Nam; đến < từ = qua nửa đêm). */
export interface HybridHourlySlot {
  from: string;
  to: string;
  PMAX: number;
  VEXP: number;
}

export interface HybridHourlySchedule {
  ver: number;
  en: boolean;
  def: { PMAX: number; VEXP: number };
  slots: HybridHourlySlot[];
  updatedAt?: string;
}

/** GET /api/user/hybrids/:id/schedule */
export interface HybridScheduleView {
  schedule: HybridHourlySchedule | null;
  /** $SCHED của ESP32: VER EN ST SLOT PMAX VEXP PEXP PK [ERR KEY]. */
  status: Record<string, string> | null;
  statusAt: string | null;
  synced: boolean;
  slotNow: number;
  limits: { cap: number; vcut?: number; vcv?: number; sys: number | null };
  cfg: { PMAX?: string; PMAXOG?: string; VEXP?: string; PEXP?: string; MODE?: string } | null;
  src: string | null;
  online: boolean;
  espFw: string | null;
  supported: boolean;
  minEspFw: string;
}

/** One column of the hybrid energy chart (Wh): a day "YYYY-MM-DD" or a month "YYYY-MM". */
export interface HybridEnergyBar {
  key: string;
  edis: number;
  echg: number;
  eimp: number;
  eexp: number;
}

/** GET /api/user/hybrids/:id/energy/chart */
export interface HybridEnergyChartData {
  year: number;
  month: number | null;
  bars: HybridEnergyBar[];
  total: { edis: number; echg: number; eimp: number; eexp: number };
}

export interface HybridEnergyDay {
  day: string;
  edis: number; // Wh xả pin
  echg: number; // Wh sạc pin
  eimp: number; // Wh lấy lưới
  eexp: number; // Wh đẩy lưới
}

export interface HybridEnergyTotals {
  edis: number;
  echg: number;
  eimp: number;
  eexp: number;
}

export interface HybridEnergy {
  from: string;
  to: string;
  today: HybridEnergyDay;
  /** Current VN month (sum of its days). Older backends: missing. */
  month?: HybridEnergyTotals & { month: string };
  /** Lifetime totals from the STM32 flash ($ETOT); null on older STM firmware. */
  total?: HybridEnergyTotals | null;
  totalAt?: string | null;
  days: HybridEnergyDay[];
}

export type HybridCommand = 'FAULT_RST' | 'STOP' | 'RUN' | 'SAVE' | 'LFMEAS' | 'POWERON';

/** Advanced settings menu (STM32 >= 5.4.12): GET /hybrids/:id/advanced. */
/** Test phần cứng (STM32 >= 5.4.41, ESP32 >= 1.3.14): GET /hybrids/:id/hwtest. */
export interface HybridHwtest {
  /** null = chưa biết firmware STM32. */
  stmSupported: boolean | null;
  espSupported: boolean;
  stmFw: string | null;
  espFw: string | null;
  online: boolean;
  src: string | null;
  st: string | null;
  ist: string | null;
  running: boolean;
  /** $HWT gần nhất: ST F VO VX VB VG II IG [IH] T1 T2 FAN MVO MVG MVB MII MIG MIH MT1 MT2. */
  hwt: Record<string, string> | null;
  hwtAt: string | null;
  requestAt: string | null;
  verdict: { level: 'ok' | 'warn' | 'bad' | 'info'; text: string; ratio: number | null } | null;
  pins: { key: string; label: string; mv: number; ok: boolean }[];
  nak: { err: string; text: string; at: string } | null;
}

/** GET /hybrids/{id}/bms (ESP32 >= 1.3.16 + mạch esp32-ble-bms, hoặc BMS qua CAN). */
export type HybridBmsState =
  | 'none'
  | 'device_offline'
  | 'board_lost'
  | 'no_bms'
  | 'scanning'
  | 'connecting'
  | 'waiting'
  | 'paused'
  | 'ok'
  | 'offline';

export interface HybridBms {
  espSupported: boolean;
  minEspFw: string;
  espFw: string | null;
  /** false = chưa từng thấy BMS hay mạch đọc BMS. */
  show: boolean;
  state: HybridBmsState;
  online: boolean;
  /** null = BMS không đọc qua mạch Bluetooth. */
  board: { fw: string | null; mac: string | null; model: string | null; rssi: number | null; at: string | null } | null;
  values: {
    soc: number | null;
    soh: number | null;
    v: number | null;
    /** A, + = sạc. */
    i: number | null;
    w: number | null;
    t: number | null;
    t2: number | null;
    tmos: number | null;
    cells: number | null;
    vmin: number | null;
    vmax: number | null;
    deltaMv: number | null;
    cap: number | null;
    full: number | null;
    cycles: number | null;
    chargeOn: boolean | null;
    dischargeOn: boolean | null;
    model: string | null;
    errors: string[];
  } | null;
  valuesAt: string | null;
  fresh: boolean;
  scan: { at: string | null; items: { mac: string; rssi: number | null; name: string; current: boolean }[] } | null;
}

export type HybridBmsAction =
  | { action: 'scan' | 'forget' | 'resume' }
  | { action: 'select'; mac: string }
  | { action: 'pause'; minutes: number };

export interface HybridAdvanced {
  /** false: this STM32 firmware has no advanced menu. */
  supported: boolean;
  /** Last $ADV (strings as the STM32 sent them). */
  adv: Record<string, string> | null;
  advAt: string | null;
  requestAt: string | null;
  /** Outcome of the last change; null while it is on its way. */
  result: { ok: boolean; err?: string; key?: string; at: string } | null;
  src: string | null;
  mode: string | null;
  ist: string | null;
  /** STM32 >= 5.4.30: đang test phần cứng ($TLM còn mới). */
  hwTest?: boolean;
  st?: string | null;
  /** STM32 $INFO FW. */
  fw?: string | null;
  /** STM32 $INFO HW. */
  hw?: string | null;
  /** Battery divider 2 x 1M (HW ...-1M, 5.4.40-1m): 60 V unclamped, 72 V accepted. */
  divider1m?: boolean;
  /** Last refusal of any command, e.g. of "CMD" ERR=MODE after $CMD,LFMEAS. */
  lastNak?: HybridNak | null;
}

/** One firmware version with its release notes ("Cập nhật" tab). */
export interface FirmwareRelease {
  version: string;
  notes: string;
  date: string | null;
  installed: boolean; // the device runs it
  isNew: boolean; // newer than what the device runs
}

/** GET /api/user/hybrids/:id/firmware */
export interface HybridFirmwareOverview {
  esp: {
    currentVersion: string | null;
    targetVersion: string | null;
    updateAvailable: boolean;
    /** ESP32 >= 1.3.15: nhận lệnh khởi động lại từ xa. */
    canRestart?: boolean;
    releases: FirmwareRelease[];
  };
  stm: {
    version: string | null;
    chip: string | null;
    voltage: string | null;
    reportedAt: string | null;
    supported: boolean;
    minEspVersion: string;
    target: { version: string; crc32: string } | null;
    updateAvailable: boolean;
    reason: null | 'esp_firmware_too_old' | 'version_unknown' | 'no_firmware';
    lastOta: {
      status: string;
      progress?: number | null;
      message?: string | null;
      at: string;
    } | null;
    releases: FirmwareRelease[];
  };
}

export interface UserProfile {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  displayName?: string;
  photoURL?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page?: number;
  totalPages?: number;
  limit?: number;
  offset?: number;
}

export interface MonthlyTotals {
  year: number;
  month: number;
  totalA: number;
  totalA2: number;
  dailyRecords: Array<{
    date: string;
    totalA: number;
    totalA2: number;
    devices: number;
  }>;
  summary: {
    totalDays: number;
    averageDailyA: number;
    averageDailyA2: number;
    peakDayA: { date: string; value: number };
    peakDayA2: { date: string; value: number };
  };
}

export interface ChartDataPoint {
  date: string;
  totalA: number;
  totalA2: number;
}

export interface WebSocketDeviceData {
  currentUid: string;
  wifiSsid: string;
  data: string;
}

export interface WebSocketOtaStatus {
  deviceId: string;
  status: 'pending' | 'downloading' | 'installing' | 'completed' | 'failed';
  progress?: number;
  error?: string;
}

// ---- Energy report (kWh -> tiền theo giá EVN) ----
export interface MonthEnergy {
  year: number;
  month: number;
  days: number;
  generatedKwh: number;
  gridKwh: number;
  consumptionKwh: number;
  selfSufficiency: number;
  billWithoutSolar: number;
  billWithSolar: number;
  savings: number;
}

export interface EnergyReport extends MonthEnergy {
  tariff: {
    mode: 'tiered' | 'flat';
    tiers: { size: number; price: number }[];
    flatPrice: number | null;
    vatPercent: number;
    source: string;
  };
  bestDay: { date: string; kwh: number } | null;
  partial: boolean;
  previousMonth: MonthEnergy;
  sameMonthLastYear: MonthEnergy;
  yearToDate: { generatedKwh: number; savings: number; months: number };
}

// ---- Activity (settings / schedule / grid-tie change history) ----
export interface ActivityEntry {
  _id: string;
  deviceId: string;
  kind: 'inverter' | 'charger' | 'hybrid';
  action: 'settings' | 'schedule' | 'grid-tie' | 'command';
  source: 'app' | 'web' | 'cms' | 'api' | 'system';
  actor: string | null;
  actorLabel: string | null;
  summary: string;
  before: string | null;
  after: string | null;
  createdAt: string;
}

export interface ActivityPage {
  data: ActivityEntry[];
  nextBefore: string | null;
}

// ---- Account energy overview (GET /api/user/energy-overview) ----
export interface OverviewDevice {
  deviceId: string;
  name: string;
  generatedKwh: number;
  gridKwh: number;
  savings: number;
  sharePercent: number;
}

export interface OverviewPeriod {
  generatedKwh: number;
  gridKwh: number;
  consumptionKwh: number;
  selfSufficiency: number;
  savings: number;
  devices: OverviewDevice[];
}

export interface EnergyOverview {
  generatedAt: string;
  devices: { deviceId: string; name: string }[];
  tariff: EnergyReport['tariff'];
  today: OverviewPeriod & { date: string };
  month: OverviewPeriod & {
    year: number;
    month: number;
    partial: boolean;
    days: { date: string; generatedKwh: number; gridKwh: number }[];
  };
  year: OverviewPeriod & {
    year: number;
    months: {
      month: number;
      generatedKwh: number;
      gridKwh: number;
      savings: number;
    }[];
  };
  lifetime: OverviewPeriod & { since: string | null };
}

// ---- Power share groups (GET/POST/PATCH/DELETE /api/user/share-groups) ----
export interface ShareMember {
  deviceId: string;
  ratio: number;
}

export interface ShareGroup {
  _id: string;
  name?: string;
  enabled: boolean;
  members: ShareMember[];
  updatedAt?: string;
}

export interface ShareGroupInput {
  name?: string;
  enabled?: boolean;
  members: ShareMember[];
}

export interface ShareMemberLive {
  gridPower: number | null;
  batteryVoltage: number | null;
  gridTiePower: number | null;
  temperature: number | null;
  cutoffVoltage: number | null;
  powerLimit: number | null;
}

export interface ShareKwh {
  generatedKwh: number;
  gridKwh: number;
}

export interface ShareOverviewMember {
  deviceId: string;
  name: string;
  ratio: number;
  ratioPercent: number;
  online: boolean;
  gridTieOff: boolean;
  assignedWatts: number | null;
  live: ShareMemberLive | null;
  today: ShareKwh;
  week: ShareKwh;
  month: ShareKwh;
}

export interface ShareGroupOverview {
  groupId: string;
  name: string;
  enabled: boolean;
  generatedAt: string;
  poolWatts: number;
  weekStart: string;
  monthStart: string;
  totals: {
    gridTiePower: number;
    gridPower: number;
    assignedWatts: number;
    online: number;
    todayGeneratedKwh: number;
    todayGridKwh: number;
    weekGeneratedKwh: number;
    weekGridKwh: number;
    monthGeneratedKwh: number;
    monthGridKwh: number;
  };
  members: ShareOverviewMember[];
}

// ---- Kỹ thuật viên (technician role) ----------------------------------------
export interface TechnicianMe {
  technician: boolean;
  active?: boolean;
  name?: string | null;
  level?: 'view' | 'control';
  maxDevices?: number;
  used?: number;
}
/** A customer's device this technician services; owner null = not installed yet. */
export interface ServicedDevice {
  assignmentId: string;
  deviceId: string;
  ownerUid: string | null;
  ownerEmail: string | null;
  ownerName: string | null;
  kind: 'inverter' | 'charger' | 'hybrid' | null;
  deviceName: string | null;
  description: string | null;
  firmwareVersion?: string | null;
  /** Lần cuối máy gửi dữ liệu (null = chưa có). */
  lastSeenAt?: string | null;
  /** null = chưa lắp. */
  online?: boolean | null;
  /** Mã lỗi máy đang báo (hybrid / bộ sạc), null = không lỗi. */
  fault?: string | null;
  locked?: boolean;
}
/** A technician servicing some of my devices (read only). */
export interface MyTechnician {
  name: string | null;
  email: string | null;
  phone: string | null;
  level: 'view' | 'control';
  devices: { deviceId: string; kind: string | null }[];
}
