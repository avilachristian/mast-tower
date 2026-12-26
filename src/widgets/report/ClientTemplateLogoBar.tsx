import type { ReportDetailsSpec } from '@/entities/project/types';
import { resolveReportLogos } from '@/shared/assets/defaultLogos';

/**
 * Renders the 3-column header logo strip using the project's existing
 * Project Details logo slot order (Left: GSL, Center: PGPC, Right: GEDI,
 * or any user-uploaded overrides).
 */
export function ClientTemplateLogoBar({
  logos,
  logoHeightPx,
}: {
  logos?: ReportDetailsSpec['logos'];
  logoHeightPx?: number;
}) {
  const resolved = resolveReportLogos(logos);
  const height = Math.max(
    28,
    Math.min(72, Number(logoHeightPx) || 44)
  );

  return (
    <div className="grid grid-cols-3 items-center gap-4 pb-2.5">
      <div className="flex flex-col items-start justify-center min-h-[42px]">
        {resolved.left?.dataUrl ? (
          <img
            src={resolved.left.dataUrl}
            alt={resolved.left.caption || 'Left logo'}
            style={{ maxHeight: `${height}px` }}
            className="w-auto max-w-[160px] object-contain"
          />
        ) : null}
        {resolved.left?.caption?.trim() && (
          <span className="text-[9px] text-slate-500 mt-0.5">
            {resolved.left.caption.trim()}
          </span>
        )}
      </div>

      <div className="flex flex-col items-center justify-center min-h-[42px]">
        {resolved.center?.dataUrl ? (
          <img
            src={resolved.center.dataUrl}
            alt={resolved.center.caption || 'Center logo'}
            style={{ maxHeight: `${height}px` }}
            className="w-auto max-w-[160px] object-contain"
          />
        ) : null}
        {resolved.center?.caption?.trim() && (
          <span className="text-[9px] text-slate-500 mt-0.5 text-center">
            {resolved.center.caption.trim()}
          </span>
        )}
      </div>

      <div className="flex flex-col items-end justify-center min-h-[42px]">
        {resolved.right?.dataUrl ? (
          <img
            src={resolved.right.dataUrl}
            alt={resolved.right.caption || 'Right logo'}
            style={{ maxHeight: `${height}px` }}
            className="w-auto max-w-[160px] object-contain"
          />
        ) : null}
        {resolved.right?.caption?.trim() && (
          <span className="text-[9px] text-slate-500 mt-0.5 text-right">
            {resolved.right.caption.trim()}
          </span>
        )}
      </div>
    </div>
  );
}
