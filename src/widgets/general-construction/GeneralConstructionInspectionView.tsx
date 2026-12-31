import { useMemo, useState } from 'react';
import {
  CheckCheck,
  ClipboardCheck,
  Plus,
  Trash2,
} from 'lucide-react';
import { WORK_PACKAGE_STATUS_META } from '@/entities/project/generalConstruction';
import type {
  ConstructionWorkPackage,
  FoundationInspectionStatus,
} from '@/entities/project/types';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';
import { resolveMatchingPreparedSignature } from '@/widgets/report/ReportLetterhead';
import { SignatureUploadControl } from '@/widgets/report/SignatureUploadControl';

const INSPECTION_STATUS_OPTIONS: FoundationInspectionStatus[] = [
  'Pending',
  'Passed',
  'For Rectification',
  'N/A',
];

function buildInspectionRowsForPackage(wp: ConstructionWorkPackage) {
  const removed = new Set(wp.removedInspectionKeys ?? []);
  const builtIn = wp.checklist
    .filter((c) => !removed.has(c.id))
    .map((c) => ({
      key: c.id,
      description: c.label,
      planMeasurement: 'Per Approved Drawings & Specs',
      entry: wp.inspectionChecklist?.[c.id],
      isCustom: false,
    }));
  const custom = (wp.customInspectionItems ?? [])
    .filter((c) => !removed.has(c.key))
    .map((c) => ({
      key: c.key,
      description: c.description,
      planMeasurement: c.planMeasurement,
      entry: wp.inspectionChecklist?.[c.key],
      isCustom: true,
    }));
  return [...builtIn, ...custom];
}

export function GeneralConstructionInspectionView() {
  const project = useProjectStore((s) => s.project);
  const updateWorkPackageInspectionItem = useProjectStore(
    (s) => s.updateWorkPackageInspectionItem
  );
  const addWorkPackageInspectionItem = useProjectStore(
    (s) => s.addWorkPackageInspectionItem
  );
  const removeWorkPackageInspectionItem = useProjectStore(
    (s) => s.removeWorkPackageInspectionItem
  );
  const updateWorkPackageInspectionMeta = useProjectStore(
    (s) => s.updateWorkPackageInspectionMeta
  );
  const selectedWorkPackageId = useUiStore((s) => s.selectedWorkPackageId);
  const setSelectedWorkPackageId = useUiStore((s) => s.setSelectedWorkPackageId);

  const [addingItem, setAddingItem] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newPlan, setNewPlan] = useState('');

  const packages = project.generalConstruction?.workPackages ?? [];
  const activePkg = useMemo(
    () =>
      packages.find((w) => w.id === selectedWorkPackageId) ?? packages[0] ?? null,
    [packages, selectedWorkPackageId]
  );

  const rows = useMemo(
    () => (activePkg ? buildInspectionRowsForPackage(activePkg) : []),
    [activePkg]
  );

  if (!activePkg) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="border border-dashed border-stone-300 bg-white p-8 text-center text-xs text-neutral-500">
          <ClipboardCheck className="w-8 h-8 text-stone-300 mx-auto mb-2" />
          Add work packages in <strong>Work Packages</strong> to run QA/QC inspections.
        </div>
      </div>
    );
  }

  const meta = activePkg.inspectionMeta ?? {};
  const defaultInspectorName =
    meta.inspectorName ??
    (project.reportDetails?.preparedBy || project.preparedBy || '');
  const matchedSignature = resolveMatchingPreparedSignature(
    project,
    defaultInspectorName
  );

  const handleMarkAllPassed = () => {
    for (const row of rows) {
      updateWorkPackageInspectionItem(activePkg.id, row.key, {
        status: 'Passed',
      });
    }
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) return;
    addWorkPackageInspectionItem(activePkg.id, {
      description: newDesc.trim(),
      planMeasurement: newPlan.trim() || 'Per Approved Plan / Specs',
      status: 'Pending',
    });
    setNewDesc('');
    setNewPlan('');
    setAddingItem(false);
  };

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-5 space-y-4">
      <div className="border border-stone-300 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
            Quality Assurance &amp; Inspection
          </div>
          <h2 className="text-base sm:text-lg font-bold text-neutral-950 mt-0.5">
            {activePkg.code} — {activePkg.name}
          </h2>
          <div className="text-xs text-neutral-500 mt-0.5">
            {activePkg.zoneOrLocation} · Status:{' '}
            {WORK_PACKAGE_STATUS_META[activePkg.status].label}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select work package for inspection"
            value={activePkg.id}
            onChange={(e) => setSelectedWorkPackageId(e.target.value)}
            className="min-h-9 border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
          >
            {packages.map((wp) => (
              <option key={wp.id} value={wp.id}>
                {wp.code} — {wp.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleMarkAllPassed}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 border border-emerald-700 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-mono uppercase cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All Passed</span>
          </button>

          <button
            type="button"
            onClick={() => setAddingItem((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 bg-neutral-950 text-white text-xs font-mono uppercase cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Check</span>
          </button>
        </div>
      </div>

      {addingItem && (
        <form
          onSubmit={handleAddItem}
          className="border border-neutral-950 bg-[#F2F0EA] p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end text-xs"
        >
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
              Inspection Requirement *
            </label>
            <input
              type="text"
              required
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="e.g. Slump test 100mm ± 25mm"
              className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
              Spec / Tolerance
            </label>
            <input
              type="text"
              value={newPlan}
              onChange={(e) => setNewPlan(e.target.value)}
              placeholder="e.g. ASTM C143"
              className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <button
            type="submit"
            className="min-h-9 px-3 bg-neutral-950 text-white font-mono uppercase cursor-pointer"
          >
            Add Item
          </button>
        </form>
      )}

      {/* Inspection Checklist Table */}
      <div className="border border-stone-300 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-[#F2F0EA] border-b border-stone-300 text-[10.5px] font-mono uppercase text-neutral-600">
            <tr>
              <th className="px-3 py-2.5">Inspection Item</th>
              <th className="px-2.5 py-2.5">Specification</th>
              <th className="px-2.5 py-2.5 w-36">Actual / Reading</th>
              <th className="px-2.5 py-2.5 w-40">Status</th>
              <th className="px-2.5 py-2.5">Remarks</th>
              <th className="px-2 py-2.5 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {rows.map((row) => {
              const status = row.entry?.status ?? 'Pending';
              return (
                <tr key={row.key} className="align-top">
                  <td className="px-3 py-2.5 font-semibold text-neutral-950">
                    {row.description}
                  </td>
                  <td className="px-2.5 py-2.5 text-neutral-600">
                    {row.planMeasurement}
                  </td>
                  <td className="px-2.5 py-2.5">
                    <input
                      type="text"
                      value={row.entry?.actualMeasurement ?? ''}
                      onChange={(e) =>
                        updateWorkPackageInspectionItem(activePkg.id, row.key, {
                          actualMeasurement: e.target.value,
                        })
                      }
                      placeholder="Measured..."
                      className="w-full min-h-8 border border-stone-300 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-2.5 py-2.5">
                    <select
                      value={status}
                      onChange={(e) =>
                        updateWorkPackageInspectionItem(activePkg.id, row.key, {
                          status: e.target.value as FoundationInspectionStatus,
                        })
                      }
                      className="w-full min-h-8 border border-stone-300 bg-white px-2 py-1 text-xs font-semibold"
                    >
                      {INSPECTION_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2.5 py-2.5">
                    <input
                      type="text"
                      value={row.entry?.remarks ?? ''}
                      onChange={(e) =>
                        updateWorkPackageInspectionItem(activePkg.id, row.key, {
                          remarks: e.target.value,
                        })
                      }
                      placeholder="Notes / action..."
                      className="w-full min-h-8 border border-stone-300 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-2 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        removeWorkPackageInspectionItem(activePkg.id, row.key)
                      }
                      aria-label={`Remove ${row.description}`}
                      className="p-1.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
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

      {/* Inspector Meta & Sign-off */}
      <div className="border border-stone-300 bg-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
            Inspection Date
          </label>
          <input
            type="date"
            value={meta.inspectionDate ?? ''}
            onChange={(e) =>
              updateWorkPackageInspectionMeta(activePkg.id, {
                inspectionDate: e.target.value || undefined,
              })
            }
            className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5 font-mono"
          />
        </div>
        <div>
          <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
            Inspector / QA Engineer
          </label>
          <input
            type="text"
            value={meta.inspectorName ?? defaultInspectorName}
            onChange={(e) =>
              updateWorkPackageInspectionMeta(activePkg.id, {
                inspectorName: e.target.value,
              })
            }
            className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5"
          />
        </div>
        <div>
          <SignatureUploadControl
            label="Inspector Signature"
            value={meta.inspectorSignatureUrl ?? matchedSignature}
            onChange={(url) =>
              updateWorkPackageInspectionMeta(activePkg.id, {
                inspectorSignatureUrl: url,
              })
            }
          />
        </div>
      </div>
    </div>
  );
}
