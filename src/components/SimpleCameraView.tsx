import {Camera, CheckCircle2, ImagePlus, RefreshCw, ShieldAlert, VideoOff} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {safeApi} from '../lib/apiClient.ts';
import type {ServerDevice, ServerTheftCommand} from '../types/safecity.ts';

interface SimpleCameraViewProps {
  devices: ServerDevice[];
  snapshots: ServerTheftCommand[];
  currentCoords: {lat: number; lng: number} | null;
  onUploaded: () => void;
}

export function SimpleCameraView({
  devices,
  snapshots,
  currentCoords,
  onUploaded,
}: SimpleCameraViewProps) {
  const [facing, setFacing] = useState<'user' | 'environment'>('environment');
  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const attachAndPlay = () => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    video.muted = true;
    video.playsInline = true;
    void video.play().catch(() => {});
  };

  const startCamera = async (nextFacing: 'user' | 'environment' = facing) => {
    setError('');
    setSavedMsg('');
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Live camera blocked in this browser. Tap "Open Phone Camera" below instead.');
      return;
    }
    setStarting(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: {ideal: nextFacing}},
          audio: false,
        });
      } catch {
        // Fallback when device lacks requested facingMode or rejects constraint
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      setCameraActive(true);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError(
          'Camera permission blocked. Browser address bar mein Lock icon tap karke Camera "Allow" karein, ya neeche "Open Phone Camera" use karein.',
        );
      } else {
        setError(
          'Live camera start nahi hua. Neeche "Open Phone Camera" button se seedha phone ka camera kholein.',
        );
      }
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    if (cameraActive) attachAndPlay();
  }, [cameraActive]);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const uploadDataUrl = async (dataUrl: string, labelFacing: 'user' | 'environment') => {
    setUploading(true);
    setError('');
    setSavedMsg('');
    try {
      await safeApi.uploadCameraSnapshot({
        deviceId: devices[0]?.id,
        snapshotDataUrl: dataUrl,
        facing: labelFacing,
        latitude: currentCoords?.lat ?? null,
        longitude: currentCoords?.lng ?? null,
      });
      setSavedMsg('Photo saved! Parent aur saari family phones par ab dikh rahi hai.');
      onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setError('Camera preview abhi load ho raha hai — 1 second baad dobara tap karein.');
      return;
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 720 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    await uploadDataUrl(dataUrl, facing);
  };

  // Native mobile camera fallback (<input type="file" accept="image/*" capture="environment">)
  const handleNativePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 800 / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
        void uploadDataUrl(dataUrl, 'environment');
      };
      img.onerror = () => setError('Could not read photo.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const flipCamera = () => {
    const next = facing === 'user' ? 'environment' : 'user';
    setFacing(next);
    if (cameraActive) void startCamera(next);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white border border-[#D4E6DC] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-[#0B3D2E]">Live Camera</h2>
            <p className="text-xs text-[#546B60]">
              Take a safety photo visible instantly to all connected family phones.
            </p>
          </div>
          {cameraActive && (
            <button
              type="button"
              onClick={flipCamera}
              className="rounded-xl bg-[#EBFBF3] border border-[#A8F5CF] px-3 py-2 text-xs font-bold text-[#0B3D2E] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {facing === 'user' ? 'Front' : 'Rear'}
            </button>
          )}
        </div>

        {/* Hidden native camera input — works even when getUserMedia is restricted */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture={facing === 'user' ? 'user' : 'environment'}
          onChange={handleNativePhoto}
          className="hidden"
        />

        {error && (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm text-[#B91C1C] flex items-start gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {savedMsg && (
          <div className="rounded-2xl bg-[#EBFBF3] border border-[#A8F5CF] p-3.5 text-sm text-[#0B3D2E] flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-[#16A36A] shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        {cameraActive ? (
          <div className="space-y-3">
            <div className="rounded-2xl overflow-hidden bg-black border border-[#D4E6DC]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={attachAndPlay}
                className="w-full max-h-[380px] object-cover"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleCapture()}
                className="min-h-[54px] rounded-2xl bg-[#16A36A] hover:bg-[#128958] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Camera className="h-5 w-5" />
                {uploading ? 'Saving...' : 'Take & Send Photo'}
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[54px] rounded-2xl bg-[#F1F5F3] hover:bg-[#E2EBE6] text-[#17221D] font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <VideoOff className="h-5 w-5" />
                Close Camera
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={starting || uploading}
              onClick={() => void startCamera(facing)}
              className="min-h-[126px] rounded-3xl bg-[#EBFBF3] hover:bg-[#D5F6E5] border-2 border-dashed border-[#16A36A] text-[#0B3D2E] flex flex-col items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
            >
              <div className="h-12 w-12 rounded-2xl bg-[#16A36A] text-white flex items-center justify-center shadow-sm">
                <Camera className="h-6 w-6" />
              </div>
              <span className="text-sm font-extrabold">
                {starting ? 'Opening Camera...' : 'Allow Live Camera'}
              </span>
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[126px] rounded-3xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border-2 border-dashed border-[#2563EB] text-[#1E3A8A] flex flex-col items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
            >
              <div className="h-12 w-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shadow-sm">
                <ImagePlus className="h-6 w-6" />
              </div>
              <span className="text-sm font-extrabold">
                {uploading ? 'Uploading...' : 'Open Phone Camera'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Shared Family Photos */}
      <div className="rounded-3xl bg-white border border-[#D4E6DC] p-5 space-y-3">
        <h3 className="text-base font-extrabold text-[#0B3D2E]">
          Family Camera Photos ({snapshots.length})
        </h3>
        {snapshots.length === 0 ? (
          <p className="text-sm text-[#546B60] py-4 text-center">
            No photos yet. Take a photo above to share with your family.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="rounded-2xl overflow-hidden border border-[#DCEAE3] bg-[#F8FBFA]"
              >
                {snap.snapshotDataUrl && (
                  <img
                    src={snap.snapshotDataUrl}
                    alt={snap.detail}
                    className="w-full h-48 object-cover"
                  />
                )}
                <div className="p-3 text-xs space-y-0.5">
                  <div className="font-bold text-[#0B3D2E]">{snap.deviceName}</div>
                  <div className="text-[#546B60]">{snap.detail}</div>
                  <div className="font-mono-tabular text-[11px] text-[#7A9185]">
                    {new Date(snap.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
