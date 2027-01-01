import React, { memo } from 'react';
import {
  Camera,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  findMatchingWeeklyReportsForDate,
  resolveDailyDocDate,
  resolveDailyDocumentationScope,
} from '@/entities/project/documentationPhotoLink';
import type {
  DailyLogDocumentationItem,
  DocumentationPhotoScope,
  WeeklyProgressReportEntry,
} from '@/entities/project/types';

export interface DailyLogDocumentationSectionProps {
  documentationItems: DailyLogDocumentationItem[];
  logDate: string;
  weeklyReports?: readonly WeeklyProgressReportEntry[];
  onAddRow: () => void;
  onMobileAdd?: () => void;
  onOpenPicker?: () => void;
  onOpenModal: (doc: DailyLogDocumentationItem, index: number) => void;
  onRemoveRow: (index: number) => void;
  onUpdateRow: (index: number, patch: Partial<DailyLogDocumentationItem>) => void;
  onUploadPhoto: (index: number, e: React.ChangeEvent<HTMLInputElement>) => void;
}

const SCOPE_OPTIONS: ReadonlyArray<{
  value: DocumentationPhotoScope;
  label: string;
  shortLabel: string;
}> = [
  { value: 'shared', label: 'Shared (Daily + Weekly)', shortLabel: 'Shared' },
  { value: 'daily_only', label: 'Daily Log Only', shortLabel: 'Daily Only' },
  { value: 'weekly_only', label: 'Weekly Only', shortLabel: 'Weekly Only' },
];

export const DailyLogDocumentationSection = memo(function DailyLogDocumentationSection({
  documentationItems,
  logDate,
  weeklyReports = [],
  onAddRow,
  onMobileAdd,
  onOpenPicker,
  onOpenModal,
  onRemoveRow,
  onUpdateRow,
  onUploadPhoto,
}: DailyLogDocumentationSectionProps) {
  return (
    <section className="space-y-2 pt-2 border-t border-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <Camera className="w-3.5 h-3.5 text-sky-600" />
          8. Documentation
        </div>
        <div className="flex items-center gap-2">
          {onOpenPicker && (
            <button
              type="button"
              onClick={onOpenPicker}
              className="inline-flex items-center gap-1 min-h-8 md:min-h-0 px-2.5 py-1 rounded-lg md:rounded-md border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-300 text-[11px] font-semibold text-slate-700 hover:text-sky-700 cursor-pointer"
              title="Reuse an existing photo from R2 / Weekly Reports without re-uploading"
            >
              <Link2 className="w-3 h-3 text-sky-600" />
              <span>Link Existing Photo</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddRow}
            className="hidden md:inline text-[11px] font-semibold text-sky-600 hover:underline cursor-pointer"
          >
            + Add Documentation
          </button>
          <button
            type="button"
            onClick={onMobileAdd ?? onAddRow}
            className="md:hidden inline-flex items-center gap-1 min-h-9 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Photo
          </button>
        </div>
      </div>

      {/* Mobile Compact Cards */}
      <div className="md:hidden space-y-2">
        {documentationItems.map((doc, idx) => {
          const scope = resolveDailyDocumentationScope(doc);
          const docDate = resolveDailyDocDate(doc, logDate);
          const matchingWeeks = findMatchingWeeklyReportsForDate(
            weeklyReports,
            docDate
          );
          const scopeBadge =
            scope === 'daily_only'
              ? {
                  label: 'Daily Only',
                  tone: 'bg-slate-100 text-slate-700 border-slate-200',
                }
              : scope === 'weekly_only'
                ? {
                    label:
                      matchingWeeks.length > 0
                        ? `Move to Week #${matchingWeeks[0].weekNumber}`
                        : 'Weekly Only',
                    tone: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                  }
                : matchingWeeks.length > 0
                  ? {
                      label: `Shared · Week #${matchingWeeks.map((w) => w.weekNumber).join(', #')}`,
                      tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                    }
                  : {
                      label: 'Shared (Daily + Weekly)',
                      tone: 'bg-sky-50 text-sky-700 border-sky-200',
                    };

          return (
            <div
              key={doc.id}
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {doc.photoDataUrl ? (
                  <img
                    src={doc.photoDataUrl}
                    alt={doc.description || doc.photoName || 'Documentation'}
                    className="w-14 h-14 object-cover rounded-lg border border-slate-200 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-slate-400 shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {doc.description.trim() || (
                      <span className="text-slate-400 italic font-normal">
                        Tap Edit to add photo/caption
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 text-[10px]">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded border font-semibold ${scopeBadge.tone}`}
                    >
                      {scopeBadge.label}
                    </span>
                    {docDate && (
                      <span className="text-slate-500 tabular-nums">
                        {docDate}
                      </span>
                    )}
                  </div>
                  {doc.remarks && (
                    <div className="text-[11px] text-slate-500 truncate">
                      {doc.remarks}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenModal(doc, idx)}
                  aria-label="Edit documentation"
                  title="Edit Documentation"
                  className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveRow(idx)}
                  aria-label="Remove documentation row"
                  title="Remove Documentation"
                  className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block rounded-lg border border-slate-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] text-slate-600 border-b border-slate-200">
            <tr>
              <th className="px-2 py-1.5 font-semibold w-5/12">Image</th>
              <th className="px-2 py-1.5 font-semibold w-7/12">
                Description / Date / Visibility
              </th>
              <th className="w-7" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {documentationItems.map((doc, idx) => {
              const scope = resolveDailyDocumentationScope(doc);
              const docDate = resolveDailyDocDate(doc, logDate);
              const matchingWeeks = findMatchingWeeklyReportsForDate(
                weeklyReports,
                docDate
              );
              const canMoveToWeeklyOnly = matchingWeeks.length > 0;

              return (
                <tr key={doc.id}>
                  <td className="p-2 align-middle">
                    <div className="space-y-1.5">
                      {doc.photoDataUrl ? (
                        <div className="space-y-1.5">
                          <img
                            src={doc.photoDataUrl}
                            alt={doc.description || doc.photoName || 'Documentation'}
                            className="w-full max-h-36 object-contain rounded border border-slate-200 bg-slate-50"
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[10px] font-semibold text-slate-700 cursor-pointer">
                              <ImagePlus className="w-3 h-3 text-sky-600" />
                              Replace
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => onUploadPhoto(idx, e)}
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateRow(idx, {
                                  photoDataUrl: undefined,
                                  photoName: undefined,
                                })
                              }
                              className="px-2 py-0.5 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[10px] font-semibold text-rose-700 cursor-pointer"
                            >
                              Clear Photo
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-sky-50/60 hover:border-sky-300 p-4 text-center cursor-pointer transition">
                          <ImagePlus className="w-4 h-4 text-sky-600" />
                          <span className="text-[11px] font-semibold text-sky-700">
                            Upload Photo
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => onUploadPhoto(idx, e)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </td>
                  <td className="p-2 align-top space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="block">
                        <span className="sr-only">Photo Date</span>
                        <input
                          type="date"
                          aria-label={`Photo logged date ${idx + 1}`}
                          value={docDate}
                          onChange={(e) =>
                            onUpdateRow(idx, { date: e.target.value })
                          }
                          className="w-full h-7 rounded border border-slate-200 px-2 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="sr-only">Location</span>
                        <input
                          type="text"
                          aria-label={`Photo location ${idx + 1}`}
                          value={doc.location ?? ''}
                          onChange={(e) =>
                            onUpdateRow(idx, { location: e.target.value })
                          }
                          placeholder="Location (e.g. PF-0, I-A1)"
                          className="w-full h-7 rounded border border-slate-200 px-2 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none"
                        />
                      </label>
                    </div>

                    <textarea
                      rows={2}
                      value={doc.description}
                      onChange={(e) =>
                        onUpdateRow(idx, {
                          description: e.target.value,
                        })
                      }
                      placeholder="Photo description (e.g. I-A1 excavation & rebar spacing check)"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={doc.remarks ?? ''}
                      onChange={(e) =>
                        onUpdateRow(idx, {
                          remarks: e.target.value,
                        })
                      }
                      placeholder="Remarks / notes"
                      className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                    />

                    {/* Share Scope / Visibility Control */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                      <div
                        className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-semibold"
                        role="group"
                        aria-label={`Photo sharing scope ${idx + 1}`}
                      >
                        {SCOPE_OPTIONS.map((opt) => {
                          const disabled =
                            opt.value === 'weekly_only' && !canMoveToWeeklyOnly;
                          const active = scope === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={disabled}
                              title={
                                disabled
                                  ? `No Weekly Report covers ${docDate} yet. Create that Weekly Report first or keep Shared.`
                                  : opt.label
                              }
                              onClick={() =>
                                onUpdateRow(idx, { shareScope: opt.value })
                              }
                              className={`px-2 py-0.5 rounded transition ${
                                active
                                  ? opt.value === 'shared'
                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                    : opt.value === 'weekly_only'
                                      ? 'bg-indigo-600 text-white shadow-2xs'
                                      : 'bg-slate-800 text-white shadow-2xs'
                                  : disabled
                                    ? 'text-slate-300 cursor-not-allowed'
                                    : 'text-slate-600 hover:text-slate-900 cursor-pointer'
                              }`}
                            >
                              {opt.shortLabel}
                            </button>
                          );
                        })}
                      </div>

                      <span className="text-[10px] font-medium text-slate-500">
                        {scope === 'shared' ? (
                          matchingWeeks.length > 0 ? (
                            <span className="text-emerald-700 font-semibold">
                              Linked to Week #{matchingWeeks.map((w) => w.weekNumber).join(', #')}
                            </span>
                          ) : (
                            <span className="text-sky-700">
                              Auto-links when Weekly Report covers {docDate}
                            </span>
                          )
                        ) : scope === 'daily_only' ? (
                          <span>Limited to Daily Log</span>
                        ) : (
                          <span className="text-indigo-700 font-semibold">
                            Moves to Week #{matchingWeeks[0]?.weekNumber} on Save
                          </span>
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="pr-1.5 py-2 align-top text-center">
                    <button
                      type="button"
                      onClick={() => onRemoveRow(idx)}
                      aria-label="Remove documentation row"
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
});
