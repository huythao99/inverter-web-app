import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, BatteryMedium, CalendarClock, BarChart2, Download, Eye, History, Save, Settings } from 'lucide-react';
import { Layout } from '../components/Layout';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ActivityLog } from '../components/ActivityLog';
import { HybridBmsTab } from '../components/hybrid/HybridBmsTab';
import { HybridEnergyFlow } from '../components/hybrid/HybridEnergyFlow';
import { HybridFirmwareTab } from '../components/hybrid/HybridFirmwareTab';
import { HybridStatusCard } from '../components/hybrid/HybridStatusCard';
import { HybridEnergyCard } from '../components/hybrid/HybridEnergyCard';
import { HybridSettings } from '../components/hybrid/settings/HybridSettings';
import { HybridScheduleTab } from '../components/hybrid/schedule/HybridScheduleTab';
import { HybridEnergyChart } from '../components/hybrid/HybridEnergyChart';
import { DeleteDeviceButton } from '../components/DeleteDeviceButton';
import { useHybridMqtt } from '../hooks/useHybridMqtt';
import { useAuth } from '../contexts/AuthContext';
import { useViewAccess } from '../services/viewAccess';
import type { ViewAccess } from '../services/viewAccess';
import {
  deleteHybrid,
  getHybridBms,
  getHybridDevice,
  getHybridEnergy,
  getHybridLatest,
  getHybridSetting,
  sendHybridCommand,
  updateHybridDevice,
} from '../services/api';
import type { HybridCommand } from '../types';
import { TypeChips } from '../components/ui/TypeChips';
import { DeviceKindTile } from '../components/ui/DeviceKindIcon';
import { ChargerStatusIndicator } from './ChargerDetail';

type TabType = 'overview' | 'battery' | 'chart' | 'settings' | 'schedule' | 'update' | 'history';

/**
 * Hybrid (inverter biến áp sắt, STM32 HINVLF v1): luồng năng lượng, trạng
 * thái / lỗi + lệnh (Xóa lỗi, Dừng, Chạy), điện năng hôm nay, và 9 tham số
 * cài đặt (lưu thì gửi xuống máy một lần, máy tự lưu; giá trị hiển thị = $CFG của máy).
 */
export function HybridDetail() {
  const { deviceId } = useParams<{ deviceId: string }>();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  // ?owner=<uid>&tech=view|control: a customer's hybrid opened through the
  // technician role (hybrids are not shared read-only).
  const ownerParam = searchParams.get('owner');
  const techParam = searchParams.get('tech');
  const viewOwner =
    ownerParam && ownerParam !== user?.uid && (techParam === 'view' || techParam === 'control')
      ? ownerParam
      : undefined;
  const techLevel = viewOwner ? (techParam as 'view' | 'control') : undefined;
  const isOwner = !viewOwner;
  const readOnly = techLevel === 'view';
  const viewAccess: ViewAccess | null =
    deviceId && viewOwner ? { kind: 'hybrid', deviceId, owner: viewOwner, technician: techLevel } : null;
  useViewAccess(viewAccess);
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [deviceName, setDeviceName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);

  const { isDeviceOnline } = useHybridMqtt(deviceId, viewOwner);

  const deviceQuery = useQuery({
    queryKey: ['hybrid-device', deviceId],
    queryFn: () => getHybridDevice(deviceId!),
    enabled: !!deviceId,
  });

  // Giá trị đầu từ REST; useHybridMqtt ghi khung live vào cache này.
  const latestQuery = useQuery({
    queryKey: ['hybrid-latest', deviceId],
    queryFn: () => getHybridLatest(deviceId!),
    enabled: !!deviceId,
  });

  const energyQuery = useQuery({
    queryKey: ['hybrid-energy', deviceId],
    queryFn: () => getHybridEnergy(deviceId!),
    enabled: !!deviceId && activeTab === 'overview',
    refetchInterval: 60_000,
  });

  const settingQuery = useQuery({
    queryKey: ['hybrid-setting', deviceId],
    queryFn: () => getHybridSetting(deviceId!),
    enabled: !!deviceId,
  });

  // Tab "Pin" chỉ hiện với máy có BMS (hoặc mạch đọc BMS).
  const bmsQuery = useQuery({
    queryKey: ['hybrid-bms', deviceId],
    queryFn: () => getHybridBms(deviceId!),
    enabled: !!deviceId,
    refetchInterval: 60_000,
    retry: false,
  });

  const commandMutation = useMutation({
    mutationFn: (cmd: HybridCommand) => sendHybridCommand(deviceId!, cmd),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['device-activity', 'hybrid', deviceId] });
    },
  });

  const updateNameMutation = useMutation({
    mutationFn: (name: string) => updateHybridDevice(deviceId!, { deviceName: name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hybrid-device', deviceId] });
      queryClient.invalidateQueries({ queryKey: ['hybrid-devices'] });
      setIsEditingName(false);
    },
  });

  useEffect(() => {
    if (deviceQuery.data) setDeviceName(deviceQuery.data.deviceName || '');
  }, [deviceQuery.data]);

  if (deviceQuery.isLoading) {
    return (
      <Layout>
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      </Layout>
    );
  }

  if (deviceQuery.error) {
    return (
      <Layout>
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <p className="text-red-600">Không thể tải thông tin thiết bị hybrid</p>
          <Link
            to="/"
            className="mt-4 inline-block px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
          >
            Quay lại Bảng điều khiển
          </Link>
        </div>
      </Layout>
    );
  }

  const device = deviceQuery.data;
  const latest = latestQuery.data;
  const src = latest?.tlm?.SRC ?? latest?.cfg?.SRC ?? settingQuery.data?.src ?? null;
  // Technician with "view": no settings / update screens.
  const tabs = [
    { id: 'overview' as TabType, label: 'Tổng quan', icon: BarChart3 },
    ...(bmsQuery.data?.show ? [{ id: 'battery' as TabType, label: 'Pin', icon: BatteryMedium }] : []),
    { id: 'chart' as TabType, label: 'Biểu đồ', icon: BarChart2 },
    ...(readOnly
      ? []
      : [
          { id: 'settings' as TabType, label: 'Cài đặt', icon: Settings },
          { id: 'schedule' as TabType, label: 'Lịch', icon: CalendarClock },
          { id: 'update' as TabType, label: 'Cập nhật', icon: Download },
        ]),
    { id: 'history' as TabType, label: 'Lịch sử', icon: History },
  ];

  return (
    <Layout>
      <div className="relative z-10 max-w-2xl mx-auto space-y-3 pb-8">
        <div className="flex items-center space-x-3">
          <Link to="/" aria-label="Quay lại" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white transition-colors hover:bg-gray-50">
            <ArrowLeft className="w-5 h-5 text-gray-700" />
          </Link>
          <DeviceKindTile kind="hybrid" />
          <div className="flex-1 min-w-0">
            {isEditingName && isOwner ? (
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  className="text-lg font-bold text-gray-900 border-b-2 border-blue-500 outline-none bg-transparent w-full"
                  autoFocus
                />
                <button
                  onClick={() => updateNameMutation.mutate(deviceName)}
                  disabled={updateNameMutation.isPending}
                  className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex-shrink-0"
                >
                  <Save className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <h1
                className={`text-lg font-bold text-gray-900 truncate ${isOwner ? 'cursor-pointer hover:text-blue-600' : ''}`}
                onClick={() => isOwner && setIsEditingName(true)}
              >
                {device?.deviceName || device?.deviceId}
              </h1>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              <ChargerStatusIndicator isOnline={isDeviceOnline} />
              <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 text-xs font-medium">
                Hybrid
              </span>
              {techLevel && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                    readOnly ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                  }`}
                >
                  <Eye className="w-3 h-3" /> {readOnly ? 'Chỉ xem' : 'Kỹ thuật viên'}
                </span>
              )}
            </div>
          </div>
          {deviceId && isOwner && (
            <DeleteDeviceButton
              deviceName={device?.deviceName || deviceId}
              listQueryKey="hybrid-devices"
              onDelete={() => deleteHybrid(deviceId)}
            />
          )}
        </div>

        <TypeChips
          label="Mục của thiết bị"
          items={tabs.map((t) => ({ id: t.id, label: t.label, icon: <t.icon className="h-4 w-4" /> }))}
          value={activeTab}
          onChange={setActiveTab}
        />

        {activeTab === 'overview' && (
          <div className="space-y-3">
            {latestQuery.isLoading ? (
              <div className="flex justify-center py-8">
                <LoadingSpinner />
              </div>
            ) : (
              <>
                <HybridEnergyFlow latest={latest} online={isDeviceOnline} />
                <HybridStatusCard
                  latest={latest}
                  online={isDeviceOnline}
                  src={src}
                  sending={commandMutation.isPending ? commandMutation.variables : undefined}
                  sent={commandMutation.isSuccess ? commandMutation.data.cmd : undefined}
                  error={commandMutation.isError}
                  onCommand={(cmd) => commandMutation.mutate(cmd)}
                  readOnly={readOnly}
                />
                <HybridEnergyCard
                  energy={energyQuery.data}
                  loading={energyQuery.isLoading}
                  onRefresh={() => {
                    energyQuery.refetch();
                    latestQuery.refetch();
                  }}
                  refreshing={energyQuery.isRefetching || latestQuery.isRefetching}
                />
              </>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div>
            {settingQuery.isLoading ? (
              <div className="flex justify-center py-8">
                <LoadingSpinner />
              </div>
            ) : settingQuery.error || !settingQuery.data ? (
              <div className="text-center py-6">
                <p className="text-red-600 text-sm">Không tải được cài đặt</p>
                <button
                  onClick={() => settingQuery.refetch()}
                  className="mt-3 px-4 py-2 bg-gray-600 text-white rounded-lg text-sm"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <HybridSettings
                deviceId={deviceId!}
                setting={settingQuery.data}
                latest={latest}
                online={isDeviceOnline}
              />
            )}
          </div>
        )}

        {activeTab === 'battery' && deviceId && <HybridBmsTab deviceId={deviceId} readOnly={readOnly} />}

        {activeTab === 'chart' && deviceId && <HybridEnergyChart deviceId={deviceId} />}

        {activeTab === 'schedule' && deviceId && (
          <HybridScheduleTab deviceId={deviceId} onOpenUpdate={() => setActiveTab('update')} />
        )}

        {activeTab === 'update' && deviceId && (
          <HybridFirmwareTab deviceId={deviceId} isOnline={isDeviceOnline} />
        )}

        {activeTab === 'history' && deviceId && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6">
            <ActivityLog deviceId={deviceId} kind="hybrid" />
          </div>
        )}
      </div>
    </Layout>
  );
}
