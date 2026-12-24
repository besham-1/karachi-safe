import {
  Camera,
  CheckCircle2,
  Lock,
  MapPin,
  Plus,
  Smartphone,
  Snowflake,
  Trash2,
} from 'lucide-react';
import {useState} from 'react';
import {safeApi} from '../lib/apiClient.ts';
import type {ServerDevice} from '../types/safecity.ts';

interface SimpleDevicesViewProps {
  currentProfileId: string;
  devices: ServerDevice[];
  onRefresh: () => void;
  onOpenCamera: () => void;
  onLocateDevice: (ownerProfileId: string | null) => void;
  onFreezeScreen: (device: ServerDevice) => void;
  onToast: (msg: string) => void;
}

export function SimpleDevicesView({
  currentProfileId,
  devices,
  onRefresh,
  onOpenCamera,
  onLocateDevice,
  onFreezeScreen,
  onToast,
}: SimpleDevicesViewProps) {
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    try {
      await safeApi.addDevice({name: name.trim()});
      setName('');
      onRefresh();
      onToast('Device added!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add device.');
    } finally {
      setAdding(false);
    }
  };

  const handleAction = async (
    dev: ServerDevice,
    action: 'lock' | 'freeze' | 'mark_recovered',
  ) => {
    try {
      await safeApi.sendDeviceAction({
        deviceId: dev.id,
        deviceName: dev.name,
        action,
        detail: `${action} triggered`,
        latitude: dev.latitude,
        longitude: dev.longitude,
      });
      onRefresh();
      if (action === 'freeze') {
        if (dev.ownerProfileId === currentProfileId) {
          onFreezeScreen(dev);
        } else {
          onToast(`${dev.name} frozen! Us phone ki screen 2 second mein lock ho jayegi.`);
        }
      } else if (action === 'lock') {
        onToast(`${dev.name} marked Locked.`);
      } else {
        onToast(`${dev.name} marked Safe & Unfrozen.`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* One-Line Simple Add Device */}
      <form
        onSubmit={handleAdd}
        className="rounded-3xl bg-white border border-[#D4E6DC] p-5 flex flex-col sm:flex-row gap-3"
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Add device name (e.g. Ali's Samsung)"
          className="flex-1 rounded-2xl border border-[#CBDED4] px-4 py-3 text-sm focus:border-[#16A36A] focus:outline-none"
        />
        <button
          type="submit"
          disabled={adding || !name.trim()}
          className="min-h-[48px] rounded-2xl bg-[#16A36A] hover:bg-[#128958] text-white px-5 font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add Device
        </button>
      </form>

      {/* Devices Cards */}
      {devices.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#D4E6DC] p-8 text-center text-sm text-[#546B60]">
          No devices added yet. Add a phone name above.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {devices.map((dev) => {
            const isAlert = dev.status === 'locked' || dev.status === 'frozen' || dev.status === 'stolen';
            return (
              <div
                key={dev.id}
                className={`rounded-3xl border p-5 space-y-4 bg-white ${
                  isAlert ? 'border-[#E53950]' : 'border-[#D4E6DC]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        isAlert ? 'bg-[#FFE4E6] text-[#E53950]' : 'bg-[#EBFBF3] text-[#16A36A]'
                      }`}
                    >
                      <Smartphone className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-extrabold text-[#17221D] truncate">
                        {dev.name}
                      </h3>
                      <p className="text-xs text-[#546B60]">
                        {dev.ownerName} •{' '}
                        <span className={isAlert ? 'text-[#E53950] font-bold' : 'text-[#16A36A] font-bold'}>
                          {dev.status.toUpperCase()}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await safeApi.deleteDevice(dev.id);
                      onRefresh();
                    }}
                    className="p-2 rounded-xl text-[#80968A] hover:text-[#E53950] hover:bg-[#FEF2F2] cursor-pointer"
                    title="Delete device"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* 4 Simple Big Buttons */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleAction(dev, 'lock')}
                    className="min-h-[46px] rounded-2xl bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] text-[#B45309] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="h-4 w-4" /> Lock
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAction(dev, 'freeze')}
                    className="min-h-[46px] rounded-2xl bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#E53950] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Snowflake className="h-4 w-4" /> Freeze
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCamera}
                    className="min-h-[46px] rounded-2xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[#1D4ED8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="h-4 w-4" /> Camera
                  </button>
                  {dev.latitude !== null && dev.longitude !== null ? (
                    <button
                      type="button"
                      onClick={() => onLocateDevice(dev.ownerProfileId)}
                      className="min-h-[46px] rounded-2xl bg-[#EBFBF3] hover:bg-[#D5F6E5] border border-[#A8F5CF] text-[#0B3D2E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MapPin className="h-4 w-4 text-[#16A36A]" /> Live Map
                    </button>
                  ) : (
                    <div className="min-h-[46px] rounded-2xl bg-[#F5F7F6] text-[#7A9185] text-xs font-bold flex items-center justify-center">
                      No GPS yet
                    </div>
                  )}
                </div>

                {isAlert && (
                  <button
                    type="button"
                    onClick={() => void handleAction(dev, 'mark_recovered')}
                    className="w-full min-h-[44px] rounded-2xl bg-[#16A36A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Mark Phone Safe
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
