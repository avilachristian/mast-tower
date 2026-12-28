import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';

export interface CameraCaptureModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  aspectMode?: 'portrait' | 'free';
  defaultFacingMode?: 'user' | 'environment';
  fileNamePrefix?: string;
  onClose: () => void;
  onCapture: (file: File) => void | Promise<void>;
}

/**
 * Reusable live-viewfinder camera capture dialog powered by MediaDevices.getUserMedia.
 * Supports front/rear camera switching, preview, retake, and outputs a JPEG File.
 */
export function CameraCaptureModal({
  open,
  title = 'Take Photo',
  subtitle = 'Capture directly using your device camera',
  aspectMode = 'free',
  defaultFacingMode = 'environment',
  fileNamePrefix = 'camera-photo',
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    defaultFacingMode
  );
  const [status, setStatus] = useState<'starting' | 'ready' | 'captured' | 'error'>(
    'starting'
  );
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: 'user' | 'environment') => {
      stopStream();
      setPreviewDataUrl('');
      setCapturedBlob(null);
      setErrorMessage('');
      setStatus('starting');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setStatus('error');
        setErrorMessage(
          'Camera access is not supported in this browser or requires HTTPS.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setStatus('ready');
      } catch (err) {
        // Fallback without exact facing constraints if primary fails (e.g. desktop webcam)
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
          streamRef.current = fallbackStream;
          if (videoRef.current) {
            videoRef.current.srcObject = fallbackStream;
            await videoRef.current.play();
          }
          setStatus('ready');
        } catch (fallbackErr) {
          setStatus('error');
          const msg =
            fallbackErr instanceof Error
              ? fallbackErr.message
              : err instanceof Error
                ? err.message
                : 'Could not access camera.';
          setErrorMessage(
            `${msg} Please grant camera permissions or use Upload Photo instead.`
          );
        }
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }
    setFacingMode(defaultFacingMode);
    void startCamera(defaultFacingMode);
    return () => {
      stopStream();
    };
  }, [open, defaultFacingMode, startCamera, stopStream]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  const handleToggleCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    void startCamera(next);
  };

  const handleSnap = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;
    let outW = vw;
    let outH = vh;

    if (aspectMode === 'portrait') {
      // Center-crop to a clean 4:5 ID card portrait aspect ratio
      const targetRatio = 4 / 5;
      const currentRatio = vw / vh;
      if (currentRatio > targetRatio) {
        sw = Math.round(vh * targetRatio);
        sx = Math.round((vw - sw) / 2);
      } else {
        sh = Math.round(vw / targetRatio);
        sy = Math.round((vh - sh) / 2);
      }
      outW = Math.min(720, sw);
      outH = Math.round(outW / targetRatio);
    }

    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.save();
      ctx.translate(outW, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
      ctx.restore();
    } else {
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
    }

    const preview = canvas.toDataURL('image/jpeg', 0.9);
    setPreviewDataUrl(preview);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          setCapturedBlob(blob);
          stopStream();
          setStatus('captured');
        }
      },
      'image/jpeg',
      0.9
    );
  };

  const handleRetake = () => {
    void startCamera(facingMode);
  };

  const handleConfirm = async () => {
    if (!capturedBlob || submitting) return;
    setSubmitting(true);
    try {
      const file = new File(
        [capturedBlob],
        `${fileNamePrefix}-${Date.now()}.jpg`,
        {
          type: 'image/jpeg',
          lastModified: Date.now(),
        }
      );
      await onCapture(file);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[10000] bg-neutral-950/75 backdrop-blur-[1px] flex items-center justify-center p-3"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-white border border-stone-300 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-stone-300 bg-[#F2F0EA] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-4 h-4 text-neutral-800 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-neutral-950 truncate">
                {title}
              </h3>
              <p className="text-[11px] text-neutral-600 truncate">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close camera modal"
            className="p-1.5 text-neutral-600 hover:bg-stone-200 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div
            className={`relative w-full bg-neutral-950 overflow-hidden flex items-center justify-center ${
              aspectMode === 'portrait' ? 'aspect-[4/5] max-h-[58dvh] mx-auto max-w-[320px]' : 'aspect-[4/3] max-h-[55dvh]'
            }`}
          >
            {status === 'captured' && previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt="Captured camera preview"
                className="w-full h-full object-contain"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  facingMode === 'user' ? '-scale-x-100' : ''
                }`}
              />
            )}

            {aspectMode === 'portrait' && status === 'ready' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 border-2 border-dashed border-white/60"
              />
            )}

            {status === 'starting' && (
              <div className="absolute inset-0 bg-neutral-950/70 flex items-center justify-center text-xs font-mono uppercase tracking-wider text-white">
                Starting camera...
              </div>
            )}

            {status === 'error' && (
              <div className="absolute inset-0 bg-neutral-950/90 flex flex-col items-center justify-center p-5 text-center gap-2">
                <Camera className="w-7 h-7 text-rose-400" />
                <p className="text-xs text-rose-100 leading-relaxed">
                  {errorMessage}
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="mt-1 px-3 py-1.5 border border-stone-400 text-xs font-mono uppercase text-white hover:bg-white/10 cursor-pointer"
                >
                  Retry Camera
                </button>
              </div>
            )}
          </div>

          <canvas ref={canvasRef} className="hidden" />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {status === 'captured' ? (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-neutral-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirm()}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Saving...' : 'Use Photo'}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleToggleCamera}
                  disabled={status === 'starting'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-neutral-800 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {facingMode === 'user' ? 'Front Cam' : 'Rear Cam'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleSnap}
                  disabled={status !== 'ready'}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Capture Photo</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
