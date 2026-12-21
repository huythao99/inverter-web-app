import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { RefreshCw, Plus, Eye, Wrench, Phone } from 'lucide-react';
import { Layout } from '../components/Layout';
import { DeviceCard } from '../components/DeviceCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import {
  getDevices,
  getChargerDevices,
  getHybridDevices,
  getSharedWithMe,
  leaveSharedDevice,
  getTechnicianMe,
  getMyTechnicians,
  type SharedDevice,
} from '../services/api';
import { SharedDeviceCard } from '../components/SharedDeviceCard';
import { OverviewCard } from '../components/OverviewCard';
import { TypeChips } from '../components/ui/TypeChips';
import { DeviceKindIcon } from '../components/ui/DeviceKindIcon';
import { TechnicianPanel } from '../components/TechnicianPanel';
import { useAuth } from '../contexts/AuthContext';
import { useDevicesOnline } from '../hooks/useDevicesOnline';
import { useLegacyDevicesOnline } from '../hooks/useLegacyDevicesOnline';

type TabType = 'inverter' | 'charger' | 'hybrid' | 'tech';

export function Dashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('inverter');

  const {
    data,
    isLoading,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['devices'],
    queryFn: getDevices,
  });

  const chargerQuery = useQuery({
    queryKey: ['charger-devices', user?.uid],
    queryFn: () => getChargerDevices(),
    enabled: !!user?.uid,
  });

  // Devices other people shared read-only with this account.
  const queryClient = useQueryClient();
  const sharedQuery = useQuery({
    queryKey: ['shared-with-me', user?.uid],
    queryFn: getSharedWithMe,
    enabled: !!user?.uid,
  });
  const leaveMutation = useMutation({
    mutationFn: (d: SharedDevice) => leaveSharedDevice(d),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shared-with-me'] }),
  });

  const hybridQuery = useQuery({
    queryKey: ['hybrid-devices', user?.uid],
    queryFn: () => getHybridDevices(),
    enabled: !!user?.uid,
  });

  // Technician role ("kỹ thuật viên"): its own tab with the customers' devices.
  const techQuery = useQuery({
    queryKey: ['technician-me'],
    queryFn: getTechnicianMe,
    enabled: !!user?.uid,
  });
  const techMe = techQuery.data?.technician ? techQuery.data : null;
  // Customer: technicians servicing my devices (warranty contact).
  const myTechQuery = useQuery({
    queryKey: ['my-technicians', user?.uid],
    queryFn: getMyTechnicians,
    enabled: !!user?.uid,
  });

  const chargers = chargerQuery.data ?? [];
  const hybrids = hybridQuery.data ?? [];
  const inverters = data?.devices ?? [];
  const isLoadingAny = isLoading || chargerQuery.isLoading || hybridQuery.isLoading;

  const tabs = [
    { id: 'inverter' as TabType, label: 'Hoà lưới', icon: <DeviceKindIcon kind="inverter" className="h-4 w-4" />, count: inverters.length },
    { id: 'hybrid' as TabType, label: 'Hybrid', icon: <DeviceKindIcon kind="hybrid" className="h-4 w-4" />, count: hybrids.length },
    // Technician tab before "Bộ sạc" so it stays visible on a phone.
    ...(techMe ? [{ id: 'tech' as TabType, label: 'Kỹ thuật', icon: <Wrench className="h-4 w-4" />, count: techMe.used ?? 0 }] : []),
    { id: 'charger' as TabType, label: 'Bộ sạc', icon: <DeviceKindIcon kind="charger" className="h-4 w-4" />, count: chargers.length },
  ];

  const activeList =
    activeTab === 'inverter' ? inverters : activeTab === 'hybrid' ? hybrids : chargers;
  const sharedForTab = (sharedQuery.data?.devices ?? []).filter((d) => d.kind === activeTab);

  // Live online/offline badges (one wildcard MQTT subscription per kind).
  const inverterMqttOnline = useDevicesOnline('inverter', inverters.map((d) => d.deviceId));
  // Old inverters (< 400) report through Firebase Realtime Database.
  const inverterLegacyOnline = useLegacyDevicesOnline(inverters.map((d) => d.deviceId));
  const inverterOnline = { ...inverterMqttOnline, ...inverterLegacyOnline };
  const chargerOnline = useDevicesOnline('charger', chargers.map((d) => d.deviceId));
  const hybridOnline = useDevicesOnline('hybrid', hybrids.map((d) => d.deviceId));
  const onlineCount = (m: Record<string, string>) => Object.values(m).filter((v) => v === 'online').length;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-500">
              {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' })}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold text-gray-900 sm:text-3xl">Thiết bị của tôi</h1>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => {
                refetch();
                chargerQuery.refetch();
                hybridQuery.refetch();
                sharedQuery.refetch();
              }}
              disabled={isRefetching || chargerQuery.isRefetching}
              aria-label="Làm mới"
              className="flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-4 font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 sm:flex-none"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefetching || chargerQuery.isRefetching ? 'animate-spin' : ''}`}
              />
              <span>Làm mới</span>
            </button>
            <Link
              to="/add-device"
              className="flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 font-semibold text-white transition-colors hover:bg-blue-700 sm:flex-none"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm thiết bị</span>
            </Link>
          </div>
        </div>

        {(myTechQuery.data ?? []).map((t) => (
          <div
            key={`${t.email}-${t.phone}`}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-sm text-gray-700"
          >
            <Wrench className="h-4 w-4 text-blue-700" />
            <span>
              Kỹ thuật viên phụ trách: <b>{t.name || t.email}</b> ({t.devices.map((d) => d.deviceId).join(', ')})
            </span>
            {t.phone && (
              <a href={`tel:${t.phone}`} className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                <Phone className="h-3.5 w-3.5" /> Bảo hành {t.phone}
              </a>
            )}
          </div>
        ))}

        {/* Loại thiết bị: chip cuộn ngang */}
        <TypeChips items={tabs} value={activeTab} onChange={setActiveTab} />

        {/* Tổng quan hôm nay của loại đang chọn */}
        {activeTab !== 'tech' && !isLoadingAny && activeList.length > 0 && (
          <OverviewCard
            key={activeTab}
            kind={activeTab}
            deviceIds={activeList.map((d) => d.deviceId)}
            online={onlineCount(activeTab === 'inverter' ? inverterOnline : activeTab === 'hybrid' ? hybridOnline : chargerOnline)}
          />
        )}

        {/* Content */}
        {activeTab === 'tech' && techMe ? (
          <TechnicianPanel me={techMe} />
        ) : isLoadingAny ? (
          <div className="flex justify-center py-12">
            <LoadingSpinner size="lg" />
          </div>
        ) : error && activeTab === 'inverter' ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
            <p className="text-red-600">Không thể tải danh sách thiết bị</p>
            <button
              onClick={() => refetch()}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Thử lại
            </button>
          </div>
        ) : chargerQuery.error && activeTab === 'charger' ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
            <p className="text-red-600">Không thể tải danh sách bộ sạc</p>
            <button
              onClick={() => chargerQuery.refetch()}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Thử lại
            </button>
          </div>
        ) : hybridQuery.error && activeTab === 'hybrid' ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
            <p className="text-red-600">Không thể tải danh sách thiết bị hybrid</p>
            <button
              onClick={() => hybridQuery.refetch()}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Thử lại
            </button>
          </div>
        ) : activeList.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-12">
            <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-500">
              <DeviceKindIcon kind={activeTab === 'tech' ? 'inverter' : activeTab} className="h-8 w-8" />
            </span>
            <h3 className="text-lg font-medium text-gray-900">
              {activeTab === 'inverter'
                ? 'Chưa có thiết bị hoà lưới'
                : activeTab === 'hybrid'
                  ? 'Chưa có thiết bị hybrid'
                  : 'Chưa có bộ sạc'}
            </h3>
            <p className="text-gray-500 mt-2 mb-6">
              {activeTab === 'inverter'
                ? 'Thêm thiết bị inverter đầu tiên để bắt đầu'
                : activeTab === 'hybrid'
                  ? 'Thêm thiết bị hybrid đầu tiên để bắt đầu'
                  : 'Thêm bộ sạc (charger) đầu tiên để bắt đầu'}
            </p>
            <Link
              to="/add-device"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-6 font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Plus className="w-5 h-5" />
              <span>Thêm thiết bị</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
            {activeTab === 'hybrid'
              ? hybrids.map((device) => (
                  <DeviceCard
                    key={device._id}
                    device={device}
                    variant="hybrid"
                    online={hybridOnline[device.deviceId] ?? 'checking'}
                  />
                ))
              : activeTab === 'inverter'
              ? inverters.map((device) => (
                  <DeviceCard
                    key={device._id}
                    device={device}
                    variant="inverter"
                    online={inverterOnline[device.deviceId] ?? 'checking'}
                  />
                ))
              : chargers.map((device) => (
                  <DeviceCard
                    key={device._id}
                    device={device}
                    variant="charger"
                    online={chargerOnline[device.deviceId] ?? 'checking'}
                  />
                ))}
          </div>
        )}

        {/* Shared with me (read-only) */}
        {!isLoadingAny && activeTab !== 'tech' && sharedForTab.length > 0 && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-base sm:text-lg font-semibold text-gray-900">
              <Eye className="w-5 h-5 text-amber-600" />
              Được chia sẻ với tôi
              <span className="text-sm font-normal text-gray-500">({sharedForTab.length})</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
              {sharedForTab.map((d) => (
                <SharedDeviceCard
                  key={`${d.ownerUid}/${d.kind}/${d.deviceId}`}
                  device={d}
                  leaving={leaveMutation.isPending}
                  onLeave={(dev) => {
                    if (window.confirm(`Bỏ theo dõi "${dev.deviceName || dev.deviceId}"?`)) {
                      leaveMutation.mutate(dev);
                    }
                  }}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </Layout>
  );
}
