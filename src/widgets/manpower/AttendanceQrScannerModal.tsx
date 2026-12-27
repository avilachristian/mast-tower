import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  QrCode,
  UserCheck,
  X,
} from 'lucide-react';
import {
  findMemberMatchingScannedQr,
  isWorkerIdExpired,
  parseScannedAttendanceQr,
  resolveMemberEmployeeId,
  resolveMemberExpirationDate,
} from '@/entities/project/manpowerIdCard';
import type {
  ManpowerIdCardConfig,
  ManpowerMember,
} from '@/entities/project/types';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { useFeedbackStore } from '@/shared/state/feedbackStore';

export function AttendanceQrScannerModal({
  open,
  attendanceDate,
  activeProjectId,
  roster,
  idConfig,
  presentMemberIds,
  onMarkPresent,
  onClose,
}: {
  open: boolean;
  attendanceDate: string;
  activeProjectId: string;
  roster: ManpowerMember[];
  idConfig?: ManpowerIdCardConfig;
  presentMemberIds: ReadonlySet<string>;
  onMarkPresent: (memberId: string) => void;
  onClose: () => void;
}) {
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cooldownRef = useRef<Map<string, number>>(new Map());
  const presentRef = useRef(presentMemberIds);
  presentRef.current = presentMemberIds;

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [recentScans, setRecentScans] = useState<
    Array<{
      id: string;
      name: string;
      code: string;
      status: 'marked' | 'already' | 'warning';
      detail: string;
    }>
  >([]);

  const processQrText = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      const now = Date.now();
      const lastSeen = cooldownRef.current.get(trimmed) ?? 0;
      if (now - lastSeen < 2200) return;
      cooldownRef.current.set(trimmed, now);

      const parsed = parseScannedAttendanceQr(trimmed);
      if (
        parsed.projectId &&
        activeProjectId &&
        parsed.projectId !== activeProjectId
      ) {
        pushToast({
          tone: 'warning',
          message: 'Scanned ID badge belongs to a different project.',
        });
        setRecentScans((prev) => [
          {
            id: `${now}`,
            name: 'Wrong Project ID',
            code: parsed.code || parsed.memberId || trimmed,
            status: 'warning',
            detail: 'QR belongs to another site',
          },
          ...prev.slice(0, 7),
        ]);
        return;
      }

      const member = findMemberMatchingScannedQr(roster, parsed, idConfig);
      if (!member) {
        pushToast({
          tone: 'warning',
          message: `No matching worker found for "${parsed.code || trimmed}".`,
        });
        setRecentScans((prev) => [
          {
            id: `${now}`,
            name: 'Unrecognized ID',
            code: parsed.code || trimmed,
            status: 'warning',
            detail: 'Not in project manpower roster',
          },
          ...prev.slice(0, 7),
        ]);
        return;
      }

      const idx = Math.max(0, roster.findIndex((m) => m.id === member.id));
      const code = resolveMemberEmployeeId(member, idx, idConfig);

      if (!member.active) {
        pushToast({
          tone: 'warning',
          message: `${member.name} (${code}) is marked Inactive.`,
        });
        setRecentScans((prev) => [
          {
            id: member.id,
            name: member.name,
            code,
            status: 'warning',
            detail: 'ID is inactive / deactivated',
          },
          ...prev.slice(0, 7),
        ]);
        return;
      }

      const exp = resolveMemberExpirationDate(member, idConfig);
      if (isWorkerIdExpired(exp, todayLocalIso())) {
        pushToast({
          tone: 'warning',
          message: `${member.name}'s ID expired on ${exp}.`,
        });
      }

      if (member.category !== 'civil_works') {
        pushToast({
          tone: 'info',
          message: `${member.name} (${code}) is an Individual Hauler (paid by weight trips, not daily attendance).`,
        });
        setRecentScans((prev) => [
          {
            id: member.id,
            name: member.name,
            code,
            status: 'warning',
            detail: 'Individual Hauler (trip-based)',
          },
          ...prev.slice(0, 7),
        ]);
        return;
      }

      if (presentRef.current.has(member.id)) {
        setRecentScans((prev) => [
          {
            id: `${member.id}-${now}`,
            name: member.name,
            code,
            status: 'already',
            detail: `Already marked Present on ${attendanceDate}`,
          },
          ...prev.slice(0, 7),
        ]);
        return;
      }

      onMarkPresent(member.id);
      pushToast({
        tone: 'success',
        message: `Marked Present: ${member.name} (${code})`,
      });
      setRecentScans((prev) => [
        {
          id: `${member.id}-${now}`,
          name: member.name,
          code,
          status: 'marked',
          detail: `Present on ${attendanceDate}`,
        },
        ...prev.slice(0, 7),
      ]);
    },
    [activeProjectId, roster, idConfig, attendanceDate, onMarkPresent, pushToast]
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let lastDecodeMs = 0;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Camera access is unavailable in this browser. Enter or scan with a USB barcode reader below.'
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setCameraReady(true);
        setCameraError(null);

        const tick = (ts: number) => {
          if (cancelled) return;
          if (ts - lastDecodeMs >= 180 && video.readyState >= 2) {
            lastDecodeMs = ts;
            const canvas = canvasRef.current;
            if (canvas && video.videoWidth > 0 && video.videoHeight > 0) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(
                  0,
                  0,
                  canvas.width,
                  canvas.height
                );
                const decoded = jsQR(
                  imgData.data,
                  imgData.width,
                  imgData.height,
                  { inversionAttempts: 'dontInvert' }
                );
                if (decoded?.data) {
                  processQrText(decoded.data);
                }
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? `Camera permission denied or unavailable (${err.message}). Use manual code check-in below.`
              : 'Camera unavailable. Use manual code check-in below.'
          );
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      setCameraReady(false);
    };
  }, [open, processQrText]);

  if (!open || typeof document === 'undefined') return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    processQrText(manualCode);
    setManualCode('');
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan Worker QR Code for Attendance"
      className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:hidden"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#F2F0EA] border-b border-stone-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-5 h-5 text-neutral-900 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-neutral-950 truncate">
                Scan Worker ID QR for Attendance
              </h3>
              <p className="text-[11px] text-neutral-600 truncate">
                Check-in Date: <strong>{attendanceDate}</strong> · Hold QR inside frame
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="p-1.5 border border-stone-300 bg-white text-neutral-600 hover:text-neutral-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {/* Live Camera Viewport */}
          <div className="relative aspect-video w-full bg-neutral-950 rounded-lg overflow-hidden border border-stone-300 flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
            />
            <canvas ref={canvasRef} className="hidden" />
            {cameraReady && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div className="w-44 h-44 border-2 border-emerald-400/90 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
              </div>
            )}
            {!cameraReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white/80 gap-2">
                <Camera className="w-7 h-7 text-white/60" />
                <span className="text-xs max-w-xs">
                  {cameraError || 'Starting camera...'}
                </span>
              </div>
            )}
          </div>

          {/* Manual / USB Scanner Input */}
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter Employee ID (e.g. GSL-001) or paste QR link..."
              className="flex-1 min-h-9 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="inline-flex items-center gap-1 min-h-9 px-3.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 disabled:bg-slate-300 text-white font-semibold cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Check In</span>
            </button>
          </form>

          {/* Recent Scan Feed */}
          {recentScans.length > 0 && (
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-40 overflow-y-auto">
              {recentScans.map((scan) => (
                <div
                  key={scan.id}
                  className="px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        scan.status === 'marked'
                          ? 'text-emerald-600'
                          : scan.status === 'already'
                            ? 'text-sky-600'
                            : 'text-amber-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {scan.name}{' '}
                        <span className="font-mono text-[10px] text-slate-500">
                          ({scan.code})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {scan.detail}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
