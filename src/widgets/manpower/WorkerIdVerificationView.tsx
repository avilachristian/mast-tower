import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldAlert,
  User,
} from 'lucide-react';
import type { PublicWorkerIdVerificationDto } from '@/entities/project/types';
import { ApiError, apiClient } from '@/shared/api/client';

export function WorkerIdVerificationView({
  projectId,
  memberId,
}: {
  projectId: string;
  memberId: string;
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PublicWorkerIdVerificationDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setErrorMsg(null);
    apiClient
      .verifyWorkerIdPublic(projectId, memberId)
      .then((res) => {
        if (live) setData(res.verification);
      })
      .catch((err) => {
        if (!live) return;
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Unable to verify this worker ID record.'
        );
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [projectId, memberId]);

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-neutral-900 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-stone-300 shadow-lg overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 py-3 bg-neutral-950 text-white flex items-center justify-between gap-2">
          <div className="text-[10px] font-mono uppercase tracking-widest">
            Official Personnel ID Verification
          </div>
          <span className="text-[10px] font-mono text-stone-300">LIVE REGISTRY</span>
        </div>

        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-neutral-500">
            <Loader2 className="w-6 h-6 animate-spin text-neutral-700" />
            <span>Verifying identification record...</span>
          </div>
        ) : errorMsg || !data ? (
          <div className="p-6 text-center space-y-3">
            <div className="w-12 h-12 mx-auto bg-rose-50 border border-rose-300 text-rose-700 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-base font-bold text-neutral-950">
              ID Record Not Found
            </h1>
            <p className="text-xs text-neutral-600">
              {errorMsg || 'This QR code does not match an active worker ID in this registry.'}
            </p>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {/* Verification Status Banner */}
            <div
              className={`border p-3 flex items-center gap-2.5 ${
                data.status === 'valid'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : data.status === 'expired'
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-rose-300 bg-rose-50 text-rose-900'
              }`}
            >
              {data.status === 'valid' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              ) : data.status === 'expired' ? (
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0" />
              )}
              <div>
                <div className="text-xs font-mono font-bold uppercase tracking-wider">
                  {data.status === 'valid'
                    ? 'Verified Active ID'
                    : data.status === 'expired'
                      ? 'Expired ID Badge'
                      : 'Inactive / Revoked ID'}
                </div>
                <div className="text-[11px]">{data.statusReason}</div>
              </div>
            </div>

            {/* Company Branding */}
            <div className="flex items-center gap-3 border-b border-stone-200 pb-3">
              {data.logoUrl && (
                <div className="h-10 max-w-[110px] border border-stone-200 bg-white p-1 flex items-center justify-center shrink-0">
                  <img
                    src={data.logoUrl}
                    alt={data.companyName}
                    className="h-full w-auto max-w-full object-contain"
                  />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-950 truncate">
                  {data.companyName}
                </div>
                {data.companyTagline && (
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 truncate">
                    {data.companyTagline}
                  </div>
                )}
              </div>
            </div>

            {/* Photo & Worker Identity */}
            <div className="flex items-center gap-4">
              <div className="w-24 h-28 border border-stone-300 bg-stone-100 overflow-hidden flex items-center justify-center shrink-0">
                {data.photoUrl ? (
                  <img
                    src={data.photoUrl}
                    alt={data.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-10 h-10 text-stone-400" />
                )}
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="inline-block px-2 py-0.5 bg-neutral-950 text-white text-[11px] font-mono font-bold">
                  {data.employeeIdNo}
                </div>
                <h1 className="text-lg font-extrabold text-neutral-950 leading-tight">
                  {data.name}
                </h1>
                <div className="inline-block px-2.5 py-0.5 border border-stone-300 bg-[#F7F6F2] text-xs font-semibold text-neutral-800">
                  {data.position}
                </div>
              </div>
            </div>

            {/* Public Site Assignment & Dates */}
            <div className="border border-stone-200 bg-[#F7F6F2] p-3 space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <Building2 className="w-4 h-4 text-neutral-500 mt-0.5 shrink-0" />
                <div>
                  <div className="text-[10px] font-mono uppercase text-neutral-500">
                    Assigned Project
                  </div>
                  <div className="font-semibold text-neutral-950">
                    {data.projectName}
                  </div>
                </div>
              </div>

              {data.projectLocation && (
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-neutral-500 mt-0.5 shrink-0" />
                  <div className="text-neutral-700">{data.projectLocation}</div>
                </div>
              )}

              {(data.issuedDate || data.expirationDate) && (
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-neutral-500 mt-0.5 shrink-0" />
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-neutral-700 tabular-nums">
                    {data.issuedDate && (
                      <span>
                        Issued: <strong>{data.issuedDate}</strong>
                      </span>
                    )}
                    {data.expirationDate && (
                      <span>
                        Valid Until: <strong>{data.expirationDate}</strong>
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="text-[10px] font-mono text-neutral-400 text-center">
              Verified at {data.verifiedAt.slice(0, 19).replace('T', ' ')} UTC
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
