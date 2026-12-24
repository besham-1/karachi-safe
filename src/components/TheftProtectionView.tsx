import React, {useEffect, useRef, useState} from 'react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Snowflake,
  Trash2,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CameraEvidence,
  RegisteredDevice,
  SirenSettings,
  TheftCommand,
  TheftCommandAction,
} from '../types/emergency';
import {
  createClientId,
  formatDateTime,
  formatRelativeTime,
  getOfflineAreaReference,
} from '../lib/formatters';
import {buildGoogleMapsLink} from '../lib/smsFallback';
import {KarachiRoutePlot} from './KarachiRoutePlot';

interface TheftProtectionViewProps {
  devices: RegisteredDevice[];
  selectedDeviceId: string;
  onSelectDeviceId: (id: string) => void;
  onAddDevice: (device: RegisteredDevice) => void;
  onRemoveDevice: (id: string) => void;
  onUpdateDevice: (device: RegisteredDevice) => void;
  onDispatchCommand: (
    device: RegisteredDevice,
    action: TheftCommandAction,
    detail: string,
  ) => void;
  theftCommands: TheftCommand[];
  onSaveCameraEvidence: (deviceId: string, evidence: CameraEvidence) => void;
  onPingDeviceGps: (device: RegisteredDevice) => void;
  sirenSettings: SirenSettings;
  isSirenPlaying: boolean;
  onToggleSiren: () => void;
  onTriggerLocalFreeze: (device: RegisteredDevice) => void;
  internetAvailable: boolean;
}

export const TheftProtectionView: React.FC<TheftProtectionViewProps> = ({
  devices,
  selectedDeviceId,
  onSelectDeviceId,
  onAddDevice,
  onRemoveDevice,
  onUpdateDevice,
  onDispatchCommand,
  theftCommands,
  onSaveCameraEvidence,
  onPingDeviceGps,
  sirenSettings,
  isSirenPlaying,
  onToggleSiren,
  onTriggerLocalFreeze,
  internetAvailable,
}) => {
  const selectedDevice =
    devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? null;

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newOs, setNewOs] = useState<'android' | 'ios'>('android');
  const [newImei, setNewImei] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Camera capture state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }
    let cancelled = false;
    setCameraError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera API is not available in this browser context. On native Android/iOS, the Camera2 / AVFoundation command captures remotely after authorization.',
      );
      return;
    }

    navigator.mediaDevices
      .getUserMedia({video: {facingMode: cameraFacing}, audio: false})
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      })
      .catch((err: Error) => {
        setCameraError(
          `Camera access blocked (${err.message}). Allow camera permission to capture a live evidence snapshot, or queue the remote camera command for the paired phone.`,
        );
      });

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen, cameraFacing]);

  const capturePhoto = () => {
    if (!selectedDevice || !videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);

    const evidence: CameraEvidence = {
      id: createClientId('cam'),
      deviceId: selectedDevice.id,
      capturedAt: new Date().toISOString(),
      facing: cameraFacing,
      dataUrl,
      latitude: selectedDevice.lastKnownLocation?.latitude,
      longitude: selectedDevice.lastKnownLocation?.longitude,
      note: `${cameraFacing === 'user' ? 'Front' : 'Rear'} camera evidence snapshot`,
    };
    onSaveCameraEvidence(selectedDevice.id, evidence);
    onDispatchCommand(
      selectedDevice,
      'camera',
      `Captured ${cameraFacing === 'user' ? 'front' : 'rear'} camera evidence snapshot locally (encrypted).`,
    );
    setCameraOpen(false);
  };

  const handleAddDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newOwner.trim() || newPhone.trim().length < 7) {
      setFormError('Enter device name, owner name, and phone number.');
      return;
    }
    const device: RegisteredDevice = {
      id: createClientId('dev'),
      name: newName.trim(),
      ownerName: newOwner.trim(),
      phone: newPhone.trim(),
      os: newOs,
      imeiLast4: newImei.replace(/\D/g, '').slice(-4) || '0000',
      isThisDevice: false,
      status: 'protected',
      batteryPercent: 75,
      lastSeenAt: new Date().toISOString(),
      lastKnownLocation: {
        id: createClientId('loc'),
        latitude: 24.8607,
        longitude: 67.0289,
        accuracyMeters: 20,
        timestamp: new Date().toISOString(),
        source: 'fallback_reference',
        syncStatus: internetAvailable ? 'synced' : 'pending_upload',
        recordedOffline: !internetAvailable,
      },
      lockMessage: `Lost phone belonging to ${newOwner.trim()}. Please call immediately.`,
      lockCallbackNumber: newPhone.trim(),
      unlockPin: '1234',
      cameraSnapshots: [],
    };
    onAddDevice(device);
    onSelectDeviceId(device.id);
    setNewName('');
    setNewOwner('');
    setNewPhone('');
    setNewImei('');
    setFormError(null);
    setShowAddForm(false);
  };

  const statusText: Record<RegisteredDevice['status'], {label: string; color: string}> = {
    protected: {label: 'Protected', color: 'text-[#15803D]'},
    stolen: {label: 'Reported Stolen', color: 'text-[#E11D48]'},
    locked: {label: 'Remote Lock Issued', color: 'text-[#B45309]'},
    frozen: {label: 'Phone Frozen', color: 'text-[#E11D48]'},
    recovered: {label: 'Recovered', color: 'text-[#15803D]'},
  };

  const deviceCommands = selectedDevice
    ? theftCommands.filter((c) => c.deviceId === selectedDevice.id)
    : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#526056]">
            Anti-Theft · {devices.length} registered {devices.length === 1 ? 'device' : 'devices'} ·{' '}
            {devices.filter((d) => d.status === 'stolen' || d.status === 'frozen').length} active alert
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0D1410] sm:text-3xl [text-wrap:balance]">
            Stolen Device Protection
          </h1>
          <p className="mt-1 text-sm text-[#526056]">
            Select which mobile phone was stolen to issue Lock, Camera, Live GPS, Freeze Phone, or Siren commands.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#0D1410] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1E2B22] cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Mobile Device
        </button>
      </div>

      {/* Add Device Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddDevice}
          className="rounded-[1.75rem] border border-[#DDE2DE] bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#0D1410]">Register Family Mobile Device</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#F1F4F2] cursor-pointer"
              aria-label="Close form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              placeholder="Device model (e.g. Bilal's Vivo)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#CED6D0] px-3 text-sm focus:border-[#16A34A] focus:outline-none"
            />
            <input
              type="text"
              placeholder="Owner name"
              value={newOwner}
              onChange={(e) => setNewOwner(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#CED6D0] px-3 text-sm focus:border-[#16A34A] focus:outline-none"
            />
            <input
              type="tel"
              placeholder="+923001234567"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#CED6D0] px-3 font-mono-tabular text-sm focus:border-[#16A34A] focus:outline-none"
            />
            <select
              value={newOs}
              onChange={(e) => setNewOs(e.target.value as 'android' | 'ios')}
              className="min-h-[44px] rounded-xl border border-[#CED6D0] bg-white px-3 text-sm focus:border-[#16A34A] focus:outline-none"
            >
              <option value="android">Android</option>
              <option value="ios">iPhone (iOS)</option>
            </select>
            <input
              type="text"
              placeholder="IMEI last 4"
              value={newImei}
              onChange={(e) => setNewImei(e.target.value)}
              maxLength={4}
              className="min-h-[44px] rounded-xl border border-[#CED6D0] px-3 font-mono-tabular text-sm focus:border-[#16A34A] focus:outline-none"
            />
          </div>
          {formError && <p className="mt-2 text-xs font-semibold text-[#E11D48]">{formError}</p>}
          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              className="min-h-[42px] rounded-full bg-[#16A34A] px-5 text-xs font-bold text-white hover:bg-[#15803D] cursor-pointer"
            >
              Save Device
            </button>
          </div>
        </form>
      )}

      {/* Step 1: Select Which Mobile Device Was Stolen */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {devices.map((dev) => {
          const active = selectedDevice?.id === dev.id;
          const st = statusText[dev.status];
          return (
            <button
              key={dev.id}
              type="button"
              onClick={() => onSelectDeviceId(dev.id)}
              className={`flex flex-col justify-between rounded-[1.5rem] border p-4 text-left transition-all cursor-pointer ${
                active
                  ? 'border-[#E11D48] bg-white shadow-md'
                  : 'border-[#E1E5E2] bg-white hover:border-[#B9C5BC]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                      active ? 'bg-[#E11D48] text-white' : 'bg-[#ECFBF1] text-[#15803D]'
                    }`}
                  >
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#0D1410]">{dev.name}</div>
                    <div className="truncate text-xs text-[#526056]">
                      {dev.ownerName} · {dev.os.toUpperCase()} · IMEI *{dev.imeiLast4}
                    </div>
                  </div>
                </div>
                {active && (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#E11D48]" aria-hidden="true" />
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#F0F3F1] pt-3 text-xs">
                <span className={`font-bold ${st.color}`}>{st.label}</span>
                <span className="font-mono-tabular text-[#526056]">
                  {dev.batteryPercent}% · {formatRelativeTime(dev.lastSeenAt)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Device Full Command Console */}
      {selectedDevice && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: 4 Core Anti-Theft Controls + Recovery Toggle */}
          <section className="space-y-4 lg:col-span-7">
            <div className="rounded-[1.75rem] border border-[#E1E5E2] bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#526056]">
                    Selected Device · {selectedDevice.phone}
                  </div>
                  <h2 className="mt-0.5 text-xl font-extrabold text-[#0D1410]">
                    {selectedDevice.name}
                  </h2>
                  <div className={`mt-1 text-xs font-bold ${statusText[selectedDevice.status].color}`}>
                    Status: {statusText[selectedDevice.status].label}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedDevice.status === 'stolen' ||
                  selectedDevice.status === 'locked' ||
                  selectedDevice.status === 'frozen' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateDevice({...selectedDevice, status: 'recovered'});
                        onDispatchCommand(
                          selectedDevice,
                          'mark_recovered',
                          `Marked ${selectedDevice.name} as recovered.`,
                        );
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#16A34A] px-4 text-xs font-bold text-white hover:bg-[#15803D] cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Mark Recovered
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateDevice({...selectedDevice, status: 'stolen'});
                        onDispatchCommand(
                          selectedDevice,
                          'mark_stolen',
                          `Reported ${selectedDevice.name} as stolen. Tracking prioritized.`,
                        );
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#E11D48] px-4 text-xs font-bold text-white hover:bg-[#BE123C] cursor-pointer whitespace-nowrap"
                    >
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      Report Stolen
                    </button>
                  )}

                  {!selectedDevice.isThisDevice && (
                    <button
                      type="button"
                      onClick={() => onRemoveDevice(selectedDevice.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DDE2DE] text-[#526056] hover:bg-[#FFF1F2] hover:text-[#E11D48] cursor-pointer"
                      aria-label={`Remove ${selectedDevice.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* 4 CORE ANTI-THEFT COMMAND CARDS */}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* 1. LOCK PHONE */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#F6F8F6] p-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#B45309] shadow-sm">
                        <Lock className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#0D1410]">Lock Phone</h3>
                        <p className="text-[11px] text-[#526056]">Display recovery message & lock</p>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={selectedDevice.lockMessage}
                      onChange={(e) =>
                        onUpdateDevice({...selectedDevice, lockMessage: e.target.value})
                      }
                      aria-label="Lock screen recovery message"
                      className="mt-3 min-h-[38px] w-full rounded-xl border border-[#DCE2DD] bg-white px-3 text-xs text-[#0D1410] focus:border-[#B45309] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateDevice({...selectedDevice, status: 'locked'});
                      onDispatchCommand(
                        selectedDevice,
                        'lock',
                        `Remote Lock issued with message: "${selectedDevice.lockMessage}"`,
                      );
                    }}
                    className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#B45309] px-4 text-xs font-bold text-white hover:bg-[#92400E] cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Lock This Phone
                  </button>
                </div>

                {/* 2. CAMERA CAPTURE */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#F6F8F6] p-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#2563EB] shadow-sm">
                        <Camera className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#0D1410]">Camera Capture</h3>
                        <p className="text-[11px] text-[#526056]">
                          Front or rear evidence photo
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCameraFacing('user')}
                        className={`min-h-[34px] flex-1 rounded-full text-xs font-semibold cursor-pointer ${
                          cameraFacing === 'user'
                            ? 'bg-[#0D1410] text-white'
                            : 'bg-white text-[#414E45]'
                        }`}
                      >
                        Front Cam
                      </button>
                      <button
                        type="button"
                        onClick={() => setCameraFacing('environment')}
                        className={`min-h-[34px] flex-1 rounded-full text-xs font-semibold cursor-pointer ${
                          cameraFacing === 'environment'
                            ? 'bg-[#0D1410] text-white'
                            : 'bg-white text-[#414E45]'
                        }`}
                      >
                        Rear Cam
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedDevice.isThisDevice) {
                        setCameraOpen(true);
                      } else {
                        onDispatchCommand(
                          selectedDevice,
                          'camera',
                          `Queued remote ${cameraFacing === 'user' ? 'front' : 'rear'} camera capture request for ${selectedDevice.name}.`,
                        );
                        setCameraOpen(true);
                      }
                    }}
                    className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#2563EB] px-4 text-xs font-bold text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    Capture Evidence
                  </button>
                </div>

                {/* 3. LIVE GPS */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#F6F8F6] p-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#16A34A] shadow-sm">
                        <MapPin className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#0D1410]">Live GPS Track</h3>
                        <p className="text-[11px] text-[#526056]">Ping exact coordinates now</p>
                      </div>
                    </div>
                    <div className="mt-3 rounded-xl bg-white px-3 py-2 text-xs">
                      {selectedDevice.lastKnownLocation ? (
                        <>
                          <div className="font-mono-tabular font-bold text-[#0D1410]">
                            {selectedDevice.lastKnownLocation.latitude.toFixed(5)},{' '}
                            {selectedDevice.lastKnownLocation.longitude.toFixed(5)}
                          </div>
                          <div className="text-[11px] text-[#526056]">
                            {getOfflineAreaReference(
                              selectedDevice.lastKnownLocation.latitude,
                              selectedDevice.lastKnownLocation.longitude,
                            )}
                          </div>
                        </>
                      ) : (
                        <span className="text-[#526056]">No GPS ping yet</span>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onPingDeviceGps(selectedDevice)}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#16A34A] px-3 text-xs font-bold text-white hover:bg-[#15803D] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Ping GPS
                    </button>
                    {selectedDevice.lastKnownLocation && (
                      <a
                        href={buildGoogleMapsLink(
                          selectedDevice.lastKnownLocation.latitude,
                          selectedDevice.lastKnownLocation.longitude,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-white px-3 text-xs font-bold text-[#0D1410] hover:bg-[#E7ECE9]"
                        aria-label="Open device coordinates in Google Maps"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                </div>

                {/* 4. FREEZE PHONE */}
                <div className="flex flex-col justify-between rounded-2xl bg-[#FFF1F2] p-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#E11D48] shadow-sm">
                        <Snowflake className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#881337]">Freeze Phone</h3>
                        <p className="text-[11px] text-[#9F1239]">Full lost-mode screen + PIN</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#881337] whitespace-nowrap">
                        Unlock PIN:
                      </span>
                      <input
                        type="text"
                        maxLength={6}
                        value={selectedDevice.unlockPin}
                        onChange={(e) =>
                          onUpdateDevice({
                            ...selectedDevice,
                            unlockPin: e.target.value.replace(/\D/g, '') || '1234',
                          })
                        }
                        className="min-h-[36px] w-full rounded-xl border border-[#FECDD3] bg-white px-3 font-mono-tabular text-xs font-bold text-[#0D1410] focus:border-[#E11D48] focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateDevice({...selectedDevice, status: 'frozen'});
                      onDispatchCommand(
                        selectedDevice,
                        'freeze',
                        `Freeze Phone activated with PIN protection and callback ${selectedDevice.lockCallbackNumber}.`,
                      );
                      onTriggerLocalFreeze(selectedDevice);
                    }}
                    className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#E11D48] px-4 text-xs font-bold text-white hover:bg-[#BE123C] cursor-pointer"
                  >
                    {selectedDevice.status === 'frozen' ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        Show Frozen Screen
                      </>
                    ) : (
                      <>
                        <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
                        Freeze This Phone
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Theft Loud Siren Strip */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAE6] bg-[#F9FAF9] px-4 py-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <Volume2 className="h-4 w-4 text-[#E11D48]" aria-hidden="true" />
                  <span className="font-bold text-[#0D1410]">
                    Alarm Siren ({sirenSettings.volume}%)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onToggleSiren();
                    if (!isSirenPlaying) {
                      onDispatchCommand(
                        selectedDevice,
                        'siren',
                        `Triggered loud anti-theft alarm siren at ${sirenSettings.volume}% volume.`,
                      );
                    }
                  }}
                  className={`min-h-[38px] rounded-full px-4 text-xs font-bold text-white cursor-pointer ${
                    isSirenPlaying ? 'bg-[#0D1410]' : 'bg-[#E11D48]'
                  }`}
                >
                  {isSirenPlaying ? 'Stop Siren' : 'Sound Theft Siren'}
                </button>
              </div>
            </div>

            {/* Live Evidence Camera Modal */}
            {cameraOpen && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
                role="dialog"
                aria-modal="true"
                aria-label="Anti-Theft Camera Capture"
              >
                <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#0D1410]">
                      Camera Evidence ({cameraFacing === 'user' ? 'Front' : 'Rear'})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCameraOpen(false)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F4F2] cursor-pointer"
                      aria-label="Close camera"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {cameraError ? (
                    <div className="mt-4 rounded-2xl bg-[#FFF1F2] p-4 text-xs leading-relaxed text-[#881337]">
                      {cameraError}
                    </div>
                  ) : (
                    <div className="mt-4 overflow-hidden rounded-2xl bg-black">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="h-64 w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="mt-4 flex gap-2">
                    {!cameraError && (
                      <button
                        type="button"
                        onClick={capturePhoto}
                        className="min-h-[46px] flex-1 rounded-full bg-[#E11D48] text-xs font-bold text-white hover:bg-[#BE123C] cursor-pointer"
                      >
                        Capture & Encrypt Snapshot
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCameraOpen(false)}
                      className="min-h-[46px] rounded-full border border-[#CED6D0] px-5 text-xs font-bold text-[#0D1410] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Honest OS Security Note */}
            <p className="px-2 text-[11px] leading-relaxed text-[#526056]">
              Note: Browser PWAs can lock/freeze the app screen, play sirens, capture camera photos with permission, and track GPS directly on this device. System-level silent remote lock/camera on another stolen phone requires native MDM/DevicePolicyManager (Android) or Apple Find My / Managed Lost Mode (iOS) installed in advance — commands are persisted on the SAFE server ready for paired native agents.
            </p>
          </section>

          {/* Right: Device Live GPS Plot, Evidence Locker & Command Log */}
          <aside className="space-y-4 lg:col-span-5">
            <div className="rounded-[1.75rem] border border-[#E1E5E2] bg-white p-5 shadow-sm">
              <KarachiRoutePlot
                points={selectedDevice.lastKnownLocation ? [selectedDevice.lastKnownLocation] : []}
                lastKnownLocation={selectedDevice.lastKnownLocation}
              />
            </div>

            {/* Captured Camera Evidence */}
            <div className="rounded-[1.75rem] border border-[#E1E5E2] bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#0D1410]">
                Camera Evidence Locker ({selectedDevice.cameraSnapshots.length})
              </h3>
              {selectedDevice.cameraSnapshots.length === 0 ? (
                <p className="mt-2 text-xs text-[#526056]">
                  No snapshots captured yet. Tap &ldquo;Capture Evidence&rdquo; to take an encrypted timestamped photo.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  {selectedDevice.cameraSnapshots.map((snap) => (
                    <div key={snap.id} className="overflow-hidden rounded-2xl border border-[#E1E5E2]">
                      <img
                        src={snap.dataUrl}
                        alt={snap.note}
                        className="h-28 w-full object-cover"
                      />
                      <div className="p-2 text-[10px] text-[#4B584F]">
                        <div className="font-bold text-[#0D1410]">
                          {snap.facing === 'user' ? 'Front' : 'Rear'} cam
                        </div>
                        <div className="font-mono-tabular">{formatDateTime(snap.capturedAt)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Command Log */}
            <div className="rounded-[1.75rem] border border-[#E1E5E2] bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#0D1410]">
                Device Command History ({deviceCommands.length})
              </h3>
              {deviceCommands.length === 0 ? (
                <p className="mt-2 text-xs text-[#526056]">
                  Issued Lock, Camera, Live GPS, Freeze, and Siren commands appear here.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[#EFF2F0]">
                  {deviceCommands.slice(0, 8).map((cmd) => (
                    <li key={cmd.id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold capitalize text-[#0D1410]">
                          {cmd.action.replace('_', ' ')}
                        </span>
                        <span
                          className={`font-semibold ${
                            cmd.status === 'sent_to_server'
                              ? 'text-[#15803D]'
                              : cmd.status === 'queued_offline'
                                ? 'text-[#B45309]'
                                : 'text-[#2563EB]'
                          }`}
                        >
                          {cmd.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#526056]">{cmd.detail}</p>
                      <div className="mt-0.5 font-mono-tabular text-[10px] text-[#7A867D]">
                        {formatDateTime(cmd.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
