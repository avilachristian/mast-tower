import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckSquare,
  IdCard,
  Printer,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_BACK_BRIEF_DETAILS,
  DEFAULT_BACK_HEADER_TITLE,
  ID_CARD_PRESET_ORDER,
  ID_CARD_SIZE_PRESETS,
  resolveIdCardDimensionsMm,
} from '@/entities/project/manpowerIdCard';
import type {
  IdCardPrintLayout,
  IdCardSizePreset,
  ManpowerIdCardConfig,
  ManpowerMember,
  MastProjectState,
} from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { useProjectStore } from '@/shared/state/projectStore';
import {
  releaseReportModalBodyClass,
  retainReportModalBodyClass,
} from '@/widgets/report/PrintPageControls';
import {
  applyPrintPageStyle,
  triggerReportPrint,
} from '@/widgets/report/ReportLetterhead';
import { SignatureUploadControl } from '@/widgets/report/SignatureUploadControl';
import { ManpowerIdCardSheet } from './ManpowerIdCardSheet';

const LAYOUT_OPTIONS: ReadonlyArray<{
  id: IdCardPrintLayout;
  label: string;
  hint: string;
}> = [
  {
    id: 'duplex_long_edge',
    label: 'Duplex Back-to-Back (Long-Edge Flip)',
    hint: 'Page 1 Fronts · Page 2 Mirrored Backs (Recommended A4/Letter Duplex)',
  },
  {
    id: 'duplex_short_edge',
    label: 'Duplex Back-to-Back (Short-Edge Flip)',
    hint: 'Page 1 Fronts · Page 2 Un-mirrored Backs',
  },
  {
    id: 'fold_side_by_side',
    label: 'Foldable Side-by-Side (1 Page)',
    hint: 'Front + Back adjacent with fold line (Single-sided printers & lamination)',
  },
  {
    id: 'direct_card',
    label: 'Direct PVC Card Printer (1:1 Card Size)',
    hint: 'Sets exact card dimensions on @page with zero margin',
  },
];

export function ManpowerIdCardPrintModal({
  open,
  project,
  projectId,
  roster,
  initialSelectedMemberIds,
  onClose,
}: {
  open: boolean;
  project: MastProjectState;
  projectId: string;
  roster: ManpowerMember[];
  initialSelectedMemberIds?: string[];
  onClose: () => void;
}) {
  const updateManpowerIdConfig = useProjectStore(
    (s) => s.updateManpowerIdConfig
  );

  const savedConfig = project.manpowerIdConfig ?? {};
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sizePreset, setSizePreset] = useState<IdCardSizePreset>(
    savedConfig.defaultSizePreset ?? 'cr80_landscape'
  );
  const [customWidthMm, setCustomWidthMm] = useState<number>(
    savedConfig.customWidthMm ?? 85.6
  );
  const [customHeightMm, setCustomHeightMm] = useState<number>(
    savedConfig.customHeightMm ?? 53.98
  );
  const [printLayout, setPrintLayout] = useState<IdCardPrintLayout>(
    savedConfig.defaultPrintLayout ?? 'duplex_long_edge'
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (!open) return;
    retainReportModalBodyClass();
    return () => releaseReportModalBodyClass();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (initialSelectedMemberIds && initialSelectedMemberIds.length > 0) {
      setSelectedIds(initialSelectedMemberIds);
    } else {
      const activeIds = roster.filter((m) => m.active).map((m) => m.id);
      setSelectedIds(
        activeIds.length > 0 ? activeIds : roster.slice(0, 1).map((m) => m.id)
      );
    }
  }, [open, initialSelectedMemberIds, roster]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const effectiveConfig: ManpowerIdCardConfig = useMemo(
    () => ({
      ...savedConfig,
      defaultSizePreset: sizePreset,
      customWidthMm,
      customHeightMm,
      defaultPrintLayout: printLayout,
    }),
    [savedConfig, sizePreset, customWidthMm, customHeightMm, printLayout]
  );

  const dims = useMemo(
    () =>
      resolveIdCardDimensionsMm(effectiveConfig, {
        preset: sizePreset,
        widthMm: customWidthMm,
        heightMm: customHeightMm,
      }),
    [effectiveConfig, sizePreset, customWidthMm, customHeightMm]
  );

  const selectedMembers = useMemo(
    () => roster.filter((m) => selectedIds.includes(m.id)),
    [roster, selectedIds]
  );

  if (!open || typeof document === 'undefined') return null;

  const patchConfig = (patch: Partial<ManpowerIdCardConfig>) => {
    updateManpowerIdConfig(patch);
  };

  const handleUploadCustomLogo = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const uploaded = await uploadOrStageProjectImage({
        file,
        projectId: projectId || 'default',
        category: 'logo',
      });
      if (uploaded?.url) {
        patchConfig({
          companyLogoSlot: 'custom',
          customLogoUrl: uploaded.url,
        });
      }
    } finally {
      setUploadingLogo(false);
    }
  };

  const handlePrint = () => {
    if (printLayout === 'direct_card') {
      const styleId = 'mast-dynamic-print-page-style';
      document.getElementById(styleId)?.remove();
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `@media print { @page { size: ${dims.widthMm}mm ${dims.heightMm}mm; margin: 0; } }`;
      document.head.appendChild(style);
      const prevTitle = document.title;
      document.title = `${project.projectName || 'Project'}_Manpower_ID_Cards`;
      window.print();
      document.title = prevTitle;
      setTimeout(() => applyPrintPageStyle(), 500);
      return;
    }
    triggerReportPrint(`${project.projectName || 'Project'}_Manpower_ID_Cards`);
  };

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Manpower ID Card Generator & Back-to-Back Print"
      className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-2 sm:p-4 overflow-hidden print:static print:inset-auto print:z-auto print:bg-white print:p-0 print:block print:overflow-visible report-modal-portal"
    >
      <div className="bg-white w-full max-w-6xl h-[94dvh] rounded-xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden print:max-w-none print:h-auto print:max-h-none print:shadow-none print:border-0 print:rounded-none print:overflow-visible">
        {/* Top Header */}
        <div className="print:hidden px-4 py-3 border-b border-slate-200 bg-[#F2F0EA] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <IdCard className="w-5 h-5 text-neutral-900 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-neutral-950 truncate">
                Manpower ID Card Generator (Front &amp; Auto Back)
              </h3>
              <p className="text-[11px] text-neutral-600 truncate">
                {dims.widthMm} × {dims.heightMm} mm · {selectedMembers.length} card
                {selectedMembers.length === 1 ? '' : 's'} queued · QR links to live ID verification &amp; attendance check-in
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={selectedMembers.length === 0}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 min-h-9 px-3.5 py-1.5 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white text-xs font-mono uppercase tracking-wider cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF ({selectedMembers.length})</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ID Card Generator"
              className="p-2 border border-stone-300 bg-white hover:border-neutral-950 text-neutral-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Two-Pane Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden print:block print:overflow-visible">
          {/* Left Customization Controls (Hidden on Print) */}
          <aside className="print:hidden w-full lg:w-88 border-b lg:border-b-0 lg:border-r border-stone-300 bg-[#F7F6F2] overflow-y-auto p-3.5 space-y-4 text-xs shrink-0 max-h-[42dvh] lg:max-h-none">
            {/* 1. Card Size & Back-to-Back Print Layout */}
            <div className="space-y-2 border-b border-stone-300 pb-3">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-700">
                <Settings2 className="w-3.5 h-3.5" />
                <span>Card Size &amp; Back-to-Back Layout</span>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-700">
                  ID Card Dimensions
                </span>
                <select
                  aria-label="ID card size preset"
                  value={sizePreset}
                  onChange={(e) => {
                    const next = e.target.value as IdCardSizePreset;
                    setSizePreset(next);
                    patchConfig({ defaultSizePreset: next });
                  }}
                  className="w-full px-2.5 py-1.5 border border-stone-300 bg-white text-xs font-semibold text-neutral-900"
                >
                  {ID_CARD_PRESET_ORDER.map((key) => (
                    <option key={key} value={key}>
                      {ID_CARD_SIZE_PRESETS[key].label}
                    </option>
                  ))}
                </select>
              </label>

              {sizePreset === 'custom' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10px] font-semibold text-neutral-600">
                      Width (mm)
                    </span>
                    <input
                      type="number"
                      min={40}
                      max={140}
                      step="0.1"
                      value={customWidthMm}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 85.6;
                        setCustomWidthMm(val);
                        patchConfig({ customWidthMm: val });
                      }}
                      className="w-full px-2 py-1 border border-stone-300 bg-white text-xs font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-neutral-600">
                      Height (mm)
                    </span>
                    <input
                      type="number"
                      min={40}
                      max={180}
                      step="0.1"
                      value={customHeightMm}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 53.98;
                        setCustomHeightMm(val);
                        patchConfig({ customHeightMm: val });
                      }}
                      className="w-full px-2 py-1 border border-stone-300 bg-white text-xs font-mono"
                    />
                  </label>
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-neutral-700">
                  Back-to-Back Print Arrangement
                </span>
                <select
                  aria-label="Back-to-back print layout"
                  value={printLayout}
                  onChange={(e) => {
                    const next = e.target.value as IdCardPrintLayout;
                    setPrintLayout(next);
                    patchConfig({ defaultPrintLayout: next });
                  }}
                  className="w-full px-2.5 py-1.5 border border-stone-300 bg-white text-xs font-semibold text-neutral-900"
                >
                  {LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[10.5px] text-neutral-500 leading-snug">
                  {LAYOUT_OPTIONS.find((o) => o.id === printLayout)?.hint}
                </p>
              </label>
            </div>

            {/* 2. Front Branding & Logo */}
            <div className="space-y-2 border-b border-stone-300 pb-3">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-700">
                Front Branding &amp; Logo
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 block">
                  <span className="text-[10px] font-semibold text-neutral-600">
                    Company Name
                  </span>
                  <input
                    type="text"
                    value={savedConfig.companyName ?? ''}
                    onChange={(e) => patchConfig({ companyName: e.target.value })}
                    placeholder={project.reportDetails?.contractor || project.contractor}
                    className="w-full px-2 py-1 border border-stone-300 bg-white text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold text-neutral-600">
                    Accent
                  </span>
                  <input
                    type="color"
                    value={savedConfig.accentColor || '#0f172a'}
                    onChange={(e) => patchConfig({ accentColor: e.target.value })}
                    className="w-full h-7 border border-stone-300 bg-white cursor-pointer"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] font-semibold text-neutral-600">
                    ID Prefix
                  </span>
                  <input
                    type="text"
                    value={savedConfig.idPrefix ?? ''}
                    onChange={(e) => patchConfig({ idPrefix: e.target.value })}
                    placeholder="GSL-"
                    className="w-full px-2 py-1 border border-stone-300 bg-white text-xs font-mono"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold text-neutral-600">
                    Logo Source
                  </span>
                  <select
                    value={savedConfig.companyLogoSlot ?? 'left'}
                    onChange={(e) =>
                      patchConfig({
                        companyLogoSlot: e.target.value as ManpowerIdCardConfig['companyLogoSlot'],
                      })
                    }
                    className="w-full px-2 py-1 border border-stone-300 bg-white text-xs"
                  >
                    <option value="left">Project Left Logo</option>
                    <option value="center">Project Center Logo</option>
                    <option value="right">Project Right Logo</option>
                    <option value="custom">Custom Uploaded Logo</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-stone-300 bg-white hover:border-neutral-950 text-[11px] font-semibold cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>{uploadingLogo ? 'Uploading...' : 'Upload Custom Card Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleUploadCustomLogo}
                    disabled={uploadingLogo}
                    className="hidden"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savedConfig.showProjectName !== false}
                    onChange={(e) =>
                      patchConfig({ showProjectName: e.target.checked })
                    }
                  />
                  <span>Show Site</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savedConfig.roundedCorners !== false}
                    onChange={(e) =>
                      patchConfig({ roundedCorners: e.target.checked })
                    }
                  />
                  <span>Rounded Corners</span>
                </label>
              </div>
            </div>

            {/* 3. Auto Back-of-Card Details */}
            <div className="space-y-2 border-b border-stone-300 pb-3">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-700">
                Auto Back-Side Content
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] font-semibold text-neutral-600">
                    Default Issued
                  </span>
                  <input
                    type="date"
                    value={savedConfig.defaultIssuedDate ?? ''}
                    onChange={(e) =>
                      patchConfig({ defaultIssuedDate: e.target.value })
                    }
                    className="w-full px-2 py-1 border border-stone-300 bg-white text-[11px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold text-neutral-600">
                    Default Expiration
                  </span>
                  <input
                    type="date"
                    value={savedConfig.defaultExpirationDate ?? ''}
                    onChange={(e) =>
                      patchConfig({ defaultExpirationDate: e.target.value })
                    }
                    className="w-full px-2 py-1 border border-stone-300 bg-white text-[11px]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[10px] font-semibold text-neutral-600">
                  Back Header Title
                </span>
                <input
                  type="text"
                  value={savedConfig.backHeaderTitle ?? ''}
                  onChange={(e) =>
                    patchConfig({ backHeaderTitle: e.target.value })
                  }
                  placeholder={DEFAULT_BACK_HEADER_TITLE}
                  className="w-full px-2 py-1 border border-stone-300 bg-white text-xs"
                />
              </label>

              <label className="block">
                <span className="text-[10px] font-semibold text-neutral-600">
                  Brief Details / Notice / Instructions
                </span>
                <textarea
                  rows={3}
                  value={savedConfig.backBriefDetails ?? ''}
                  onChange={(e) =>
                    patchConfig({ backBriefDetails: e.target.value })
                  }
                  placeholder={DEFAULT_BACK_BRIEF_DETAILS}
                  className="w-full px-2 py-1 border border-stone-300 bg-white text-[11px]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] font-semibold text-neutral-600">
                    Authorized By
                  </span>
                  <input
                    type="text"
                    value={savedConfig.backAuthorizedBy ?? ''}
                    onChange={(e) =>
                      patchConfig({ backAuthorizedBy: e.target.value })
                    }
                    placeholder="Site Engineer / HR"
                    className="w-full px-2 py-1 border border-stone-300 bg-white text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold text-neutral-600">
                    Authorized Title
                  </span>
                  <input
                    type="text"
                    value={savedConfig.backAuthorizedTitle ?? ''}
                    onChange={(e) =>
                      patchConfig({ backAuthorizedTitle: e.target.value })
                    }
                    placeholder="Authorized Signatory"
                    className="w-full px-2 py-1 border border-stone-300 bg-white text-xs"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[10px] font-semibold text-neutral-600">
                  Site / HR Hotline
                </span>
                <input
                  type="text"
                  value={savedConfig.backHotline ?? ''}
                  onChange={(e) => patchConfig({ backHotline: e.target.value })}
                  placeholder="e.g. +63 917 000 0000"
                  className="w-full px-2 py-1 border border-stone-300 bg-white text-xs"
                />
              </label>

              <SignatureUploadControl
                label="Authorized Signatory Signature (Draw or Upload)"
                value={savedConfig.backAuthorizedSignatureUrl}
                emptyHint="Draw a signature or upload PNG/JPG to stamp above Authorized By"
                defaultSignerName={savedConfig.backAuthorizedBy}
                onChange={(nextUrl) =>
                  patchConfig({ backAuthorizedSignatureUrl: nextUrl })
                }
              />

              <div className="flex flex-wrap gap-3 pt-1 text-[11px]">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savedConfig.showEmergencyContact !== false}
                    onChange={(e) =>
                      patchConfig({ showEmergencyContact: e.target.checked })
                    }
                  />
                  <span>Emergency</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savedConfig.showBloodType !== false}
                    onChange={(e) =>
                      patchConfig({ showBloodType: e.target.checked })
                    }
                  />
                  <span>Blood Type</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savedConfig.showAddress !== false}
                    onChange={(e) =>
                      patchConfig({ showAddress: e.target.checked })
                    }
                  />
                  <span>Address</span>
                </label>
              </div>
            </div>

            {/* 4. Worker Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-700">
                  Workers Selected ({selectedIds.length}/{roster.length})
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        roster.filter((m) => m.active).map((m) => m.id)
                      )
                    }
                    className="inline-flex items-center gap-1 text-sky-700 font-semibold hover:underline cursor-pointer"
                  >
                    <CheckSquare className="w-3 h-3" />
                    Active
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(roster.map((m) => m.id))}
                    className="text-neutral-700 font-semibold hover:underline cursor-pointer"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-neutral-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="space-y-1 max-h-44 overflow-y-auto border border-stone-200 bg-white p-1.5">
                {roster.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 hover:bg-stone-50 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(m.id)}
                        onChange={() => toggleMember(m.id)}
                        className="w-3.5 h-3.5 accent-neutral-950"
                      />
                      <span className="truncate font-semibold text-neutral-900">
                        {m.name}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500 shrink-0">
                      {m.position}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </aside>

          {/* Right Live Printable Card Sheet */}
          <div className="flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-6 print:bg-white print:p-0 print:overflow-visible">
            <div className="mx-auto bg-white border border-slate-200 shadow-sm p-3 sm:p-5 print:border-0 print:shadow-none print:p-0">
              <ManpowerIdCardSheet
                project={project}
                projectId={projectId}
                members={selectedMembers}
                config={effectiveConfig}
                sizePreset={sizePreset}
                customWidthMm={customWidthMm}
                customHeightMm={customHeightMm}
                printLayout={printLayout}
              />
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
