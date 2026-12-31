import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ImagePlus,
  Layers,
  PackagePlus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeWorkPackageProgressPct,
  createCustomWorkPackage,
  SCOPE_PACK_CATALOG,
  WORK_PACKAGE_STATUS_META,
  WORK_PACKAGE_STATUS_ORDER,
} from '@/entities/project/generalConstruction';
import type {
  ScopePackId,
  WorkPackageStatus,
} from '@/entities/project/types';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { todayLocalIso } from '@/shared/lib/dateUtils';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';
import { useUiStore } from '@/shared/state/uiStore';

export function GeneralConstructionActivityView() {
  const project = useProjectStore((s) => s.project);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const addConstructionWorkPackage = useProjectStore(
    (s) => s.addConstructionWorkPackage
  );
  const updateConstructionWorkPackage = useProjectStore(
    (s) => s.updateConstructionWorkPackage
  );
  const deleteConstructionWorkPackage = useProjectStore(
    (s) => s.deleteConstructionWorkPackage
  );
  const reorderConstructionWorkPackages = useProjectStore(
    (s) => s.reorderConstructionWorkPackages
  );
  const addGeneralConstructionScopePack = useProjectStore(
    (s) => s.addGeneralConstructionScopePack
  );
  const selectedWorkPackageId = useUiStore((s) => s.selectedWorkPackageId);
  const setSelectedWorkPackageId = useUiStore((s) => s.setSelectedWorkPackageId);
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const requestConfirm = useFeedbackStore((s) => s.requestConfirm);

  const packages = project.generalConstruction?.workPackages ?? [];
  const activePkg = useMemo(
    () =>
      packages.find((w) => w.id === selectedWorkPackageId) ?? packages[0] ?? null,
    [packages, selectedWorkPackageId]
  );

  const [packDrawerOpen, setPackDrawerOpen] = useState(false);
  const [newPkgOpen, setNewPkgOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newZone, setNewZone] = useState('');
  const [newTag, setNewTag] = useState('Custom');
  const [newUnit, setNewUnit] = useState('lot');
  const [newPlannedQty, setNewPlannedQty] = useState('1');
  const [newProgressMode, setNewProgressMode] = useState<'status' | 'quantity'>('status');
  const [newWeightPct, setNewWeightPct] = useState('10');

  const [newCheckLabel, setNewCheckLabel] = useState('');

  const handleAddScopePack = (packId: ScopePackId) => {
    const added = addGeneralConstructionScopePack(packId);
    if (added > 0) {
      pushToast({
        tone: 'success',
        message: `Added ${added} work ${added === 1 ? 'package' : 'packages'} to project scope.`,
      });
      setPackDrawerOpen(false);
    }
  };

  const handleCreatePackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const pkg = createCustomWorkPackage({
      code: newCode.trim() || undefined,
      name: newName.trim(),
      zoneOrLocation: newZone.trim() || 'Sitewide',
      scopePackTag: newTag.trim() || 'Custom',
      unit: newUnit.trim() || 'lot',
      plannedQty: Number(newPlannedQty) || 1,
      weightPct: Number(newWeightPct) || 10,
      progressMode: newProgressMode,
    });
    const id = addConstructionWorkPackage(pkg);
    setSelectedWorkPackageId(id);
    setNewPkgOpen(false);
    setNewCode('');
    setNewName('');
    setNewZone('');
    pushToast({ tone: 'success', message: `Added work package "${pkg.name}".` });
  };

  const handleDeletePackage = async (id: string, name: string) => {
    const ok = await requestConfirm({
      tone: 'danger',
      title: 'Delete Work Package?',
      message: `Remove "${name}" from this project's Work Breakdown Structure?`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    deleteConstructionWorkPackage(id);
    if (selectedWorkPackageId === id) {
      setSelectedWorkPackageId(null);
    }
  };

  const handleMovePackage = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= packages.length) return;
    const ids = packages.map((p) => p.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    reorderConstructionWorkPackages(ids);
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!activePkg || files.length === 0) return;

    const existingPhotos = activePkg.photos ?? [];
    const added: typeof existingPhotos = [];
    for (const file of files) {
      const res = await uploadOrStageProjectImage({
        file,
        projectId: activeProjectId,
        category: 'inspection',
      });
      if (res) {
        added.push({
          id: `wp-photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          description: `${activePkg.code} — ${activePkg.name}`,
          photoDataUrl: res.url,
          photoName: res.name,
        });
      }
    }
    if (added.length > 0) {
      updateConstructionWorkPackage(activePkg.id, {
        photos: [...existingPhotos, ...added],
      });
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4">
      {/* Header Toolbar */}
      <div className="border border-stone-300 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500">
            Work Breakdown Structure (WBS)
          </div>
          <h2 className="text-base sm:text-lg font-bold text-neutral-950 mt-0.5">
            Work Packages &amp; Scope Modules ({packages.length})
          </h2>
          <p className="text-xs text-neutral-600 mt-0.5">
            Track milestones or measured quantities, and mix in scope packs like Drainage, Roadwork, or MEP anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPackDrawerOpen((v) => !v);
              setNewPkgOpen(false);
            }}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 border border-teal-700 bg-teal-700 hover:bg-teal-800 text-white text-xs font-mono uppercase cursor-pointer"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            <span>+ Add Scope Pack</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNewPkgOpen((v) => !v);
              setPackDrawerOpen(false);
            }}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-mono uppercase cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Work Package</span>
          </button>
        </div>
      </div>

      {/* Add Scope Pack Drawer */}
      {packDrawerOpen && (
        <div className="border border-teal-700 bg-[#F2F0EA] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-950">
                Mix &amp; Match Construction Scope Packs
              </h3>
              <p className="text-[11px] text-neutral-600">
                Append pre-built packages &amp; material lists from another discipline into this project.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPackDrawerOpen(false)}
              className="p-1.5 border border-stone-300 bg-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {SCOPE_PACK_CATALOG.map((pack) => (
              <div
                key={pack.id}
                className="border border-stone-300 bg-white p-3 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-950">
                      {pack.label}
                    </span>
                    <span className="px-1.5 py-0.5 border border-stone-300 bg-[#F7F6F2] text-[10px] font-mono uppercase">
                      {pack.packages.length} WPs
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-600 mt-1">
                    {pack.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddScopePack(pack.id)}
                  className="w-full py-1.5 px-3 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-mono uppercase cursor-pointer"
                >
                  Append {pack.tag} Pack
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Custom Work Package Form */}
      {newPkgOpen && (
        <form
          onSubmit={handleCreatePackage}
          className="border border-neutral-950 bg-[#F2F0EA] p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold uppercase text-neutral-950">
              Create Custom Work Package
            </h3>
            <button
              type="button"
              onClick={() => setNewPkgOpen(false)}
              className="p-1 border border-stone-300 bg-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Code
              </label>
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="e.g. WP-07"
                className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Package Name *
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Perimeter Retaining Wall"
                className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Zone / Location
              </label>
              <input
                type="text"
                value={newZone}
                onChange={(e) => setNewZone(e.target.value)}
                placeholder="e.g. North Boundary"
                className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Scope Tag
              </label>
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="Building / Drainage"
                className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Progress Mode
              </label>
              <select
                value={newProgressMode}
                onChange={(e) =>
                  setNewProgressMode(e.target.value as 'status' | 'quantity')
                }
                className="w-full min-h-9 border border-stone-300 bg-white px-2 py-1.5"
              >
                <option value="status">Milestone Status (%)</option>
                <option value="quantity">Measured Quantity</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                  Planned Qty
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={newPlannedQty}
                  onChange={(e) => setNewPlannedQty(e.target.value)}
                  className="w-full min-h-9 border border-stone-300 bg-white px-2 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                  Unit
                </label>
                <input
                  type="text"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  placeholder="m² / lm"
                  className="w-full min-h-9 border border-stone-300 bg-white px-2 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                Weight (%)
              </label>
              <input
                type="number"
                min={1}
                value={newWeightPct}
                onChange={(e) => setNewWeightPct(e.target.value)}
                className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="px-4 py-2 bg-neutral-950 text-white text-xs font-mono uppercase cursor-pointer"
            >
              Add Package
            </button>
          </div>
        </form>
      )}

      {/* Main Split Grid */}
      {packages.length === 0 ? (
        <div className="border border-dashed border-stone-300 bg-white p-8 text-center space-y-2.5">
          <Layers className="w-8 h-8 text-stone-300 mx-auto" />
          <div className="text-sm font-bold text-neutral-800">
            No work packages yet
          </div>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Click <strong>+ Add Scope Pack</strong> to load Building, Drainage, Roadwork, Earthworks, or MEP packages, or create your own custom work package.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Package Selector */}
          <aside className="lg:col-span-4 border border-stone-300 bg-white divide-y divide-stone-200">
            <div className="px-3 py-2.5 bg-[#F2F0EA] text-[10.5px] font-mono font-bold uppercase text-neutral-600">
              Select Package ({packages.length})
            </div>
            {packages.map((wp, idx) => {
              const active = activePkg?.id === wp.id;
              const pct = computeWorkPackageProgressPct(wp);
              const meta =
                WORK_PACKAGE_STATUS_META[wp.status] ??
                WORK_PACKAGE_STATUS_META.not_started;
              return (
                <div
                  key={wp.id}
                  className={`p-3 flex items-start justify-between gap-2 transition ${
                    active ? 'bg-[#F2F0EA] border-l-4 border-l-neutral-950' : 'hover:bg-[#F7F6F2]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedWorkPackageId(wp.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.2 border border-stone-300 bg-white text-[10px] font-mono font-bold">
                        {wp.code}
                      </span>
                      <span className="px-1.5 py-0.2 bg-stone-200 text-[9.5px] font-mono uppercase text-neutral-700">
                        {wp.scopePackTag}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 border text-[9.5px] font-mono uppercase ${meta.badgeClass}`}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="text-xs font-bold text-neutral-950 mt-1 break-words">
                      {wp.name}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">
                      {wp.zoneOrLocation}
                    </div>
                  </button>

                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMovePackage(idx, -1)}
                      aria-label={`Move ${wp.name} up`}
                      className="p-1 text-neutral-500 hover:text-neutral-950 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === packages.length - 1}
                      onClick={() => handleMovePackage(idx, 1)}
                      aria-label={`Move ${wp.name} down`}
                      className="p-1 text-neutral-500 hover:text-neutral-950 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </aside>

          {/* Right Package Editor */}
          {activePkg && (
            <section className="lg:col-span-8 border border-stone-300 bg-white p-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-200 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-neutral-950 text-white text-[10.5px] font-mono font-bold">
                      {activePkg.code}
                    </span>
                    <span className="text-[11px] font-mono uppercase text-neutral-500">
                      {activePkg.scopePackTag} · Weight {activePkg.weightPct}%
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-neutral-950 mt-1">
                    {activePkg.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeletePackage(activePkg.id, activePkg.name)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                    Package Name
                  </label>
                  <input
                    type="text"
                    value={activePkg.name}
                    onChange={(e) =>
                      updateConstructionWorkPackage(activePkg.id, {
                        name: e.target.value,
                      })
                    }
                    className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                    Zone / Chainage
                  </label>
                  <input
                    type="text"
                    value={activePkg.zoneOrLocation}
                    onChange={(e) =>
                      updateConstructionWorkPackage(activePkg.id, {
                        zoneOrLocation: e.target.value,
                      })
                    }
                    className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                    Status
                  </label>
                  <select
                    value={activePkg.status}
                    onChange={(e) => {
                      const status = e.target.value as WorkPackageStatus;
                      updateConstructionWorkPackage(activePkg.id, {
                        status,
                        ...(status === 'completed'
                          ? {
                              completedQty: activePkg.plannedQty,
                              completedDate: activePkg.completedDate || todayLocalIso(),
                            }
                          : {}),
                      });
                    }}
                    className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5 font-semibold"
                  >
                    {WORK_PACKAGE_STATUS_ORDER.map((st) => (
                      <option key={st} value={st}>
                        {WORK_PACKAGE_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                    Progress Mode
                  </label>
                  <select
                    value={activePkg.progressMode}
                    onChange={(e) =>
                      updateConstructionWorkPackage(activePkg.id, {
                        progressMode: e.target.value as 'status' | 'quantity',
                      })
                    }
                    className="w-full min-h-9 border border-stone-300 bg-white px-2.5 py-1.5"
                  >
                    <option value="status">Weighted Milestone Status</option>
                    <option value="quantity">Measured Quantity</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                    Weight (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={activePkg.weightPct}
                    onChange={(e) =>
                      updateConstructionWorkPackage(activePkg.id, {
                        weightPct: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                    Completed / Planned ({activePkg.unit})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={activePkg.completedQty}
                      onChange={(e) =>
                        updateConstructionWorkPackage(activePkg.id, {
                          completedQty: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full min-h-9 border border-stone-300 px-2 py-1.5 font-mono"
                    />
                    <span className="text-neutral-500">/</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={activePkg.plannedQty}
                      onChange={(e) =>
                        updateConstructionWorkPackage(activePkg.id, {
                          plannedQty: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full min-h-9 border border-stone-300 px-2 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={activePkg.startDate ?? ''}
                    onChange={(e) =>
                      updateConstructionWorkPackage(activePkg.id, {
                        startDate: e.target.value || undefined,
                      })
                    }
                    className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase text-neutral-600 mb-1">
                    Target Finish
                  </label>
                  <input
                    type="date"
                    value={activePkg.targetDate ?? ''}
                    onChange={(e) =>
                      updateConstructionWorkPackage(activePkg.id, {
                        targetDate: e.target.value || undefined,
                      })
                    }
                    className="w-full min-h-9 border border-stone-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              {/* Milestone Checklist */}
              <div className="space-y-2 pt-2 border-t border-stone-200">
                <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-neutral-600">
                  Execution Checklist ({activePkg.checklist.filter((c) => c.done).length}/
                  {activePkg.checklist.length})
                </div>
                <div className="space-y-1.5">
                  {activePkg.checklist.map((step) => (
                    <div
                      key={step.id}
                      className="flex items-center justify-between gap-2 border border-stone-200 bg-[#F7F6F2] px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          updateConstructionWorkPackage(activePkg.id, {
                            checklist: activePkg.checklist.map((c) =>
                              c.id === step.id ? { ...c, done: !c.done } : c
                            ),
                          })
                        }
                        className="flex items-center gap-2 text-left flex-1 cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 shrink-0 border flex items-center justify-center ${
                            step.done
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white border-stone-400 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                        <span
                          className={
                            step.done
                              ? 'line-through text-neutral-500'
                              : 'text-neutral-900 font-medium'
                          }
                        >
                          {step.label}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateConstructionWorkPackage(activePkg.id, {
                            checklist: activePkg.checklist.filter(
                              (c) => c.id !== step.id
                            ),
                          })
                        }
                        aria-label={`Remove ${step.label}`}
                        className="p-1 text-neutral-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCheckLabel}
                    onChange={(e) => setNewCheckLabel(e.target.value)}
                    placeholder="Add milestone step..."
                    className="flex-1 min-h-9 border border-stone-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCheckLabel.trim()) return;
                      updateConstructionWorkPackage(activePkg.id, {
                        checklist: [
                          ...activePkg.checklist,
                          {
                            id: `${activePkg.id}-chk-${Date.now().toString(36)}`,
                            label: newCheckLabel.trim(),
                            done: false,
                          },
                        ],
                      });
                      setNewCheckLabel('');
                    }}
                    className="px-3 min-h-9 bg-neutral-950 text-white text-xs font-mono uppercase cursor-pointer"
                  >
                    Add Step
                  </button>
                </div>
              </div>

              {/* Field Notes & Photos */}
              <div className="space-y-2 pt-2 border-t border-stone-200">
                <label className="block text-[10.5px] font-mono font-bold uppercase tracking-wider text-neutral-600">
                  Field Notes
                </label>
                <textarea
                  rows={2}
                  value={activePkg.notes}
                  onChange={(e) =>
                    updateConstructionWorkPackage(activePkg.id, {
                      notes: e.target.value,
                    })
                  }
                  placeholder="Observations, weather impacts, subcontractor remarks..."
                  className="w-full border border-stone-300 p-2.5 text-xs"
                />

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10.5px] font-mono font-bold uppercase text-neutral-600">
                    Package Photos ({activePkg.photos?.length ?? 0})
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-stone-300 bg-[#F7F6F2] hover:border-neutral-950 text-xs font-semibold cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Attach Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleUploadPhoto}
                      className="hidden"
                    />
                  </label>
                </div>
                {(activePkg.photos?.length ?? 0) > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {activePkg.photos!.map((photo) => (
                      <div
                        key={photo.id}
                        className="relative border border-stone-300 bg-[#F7F6F2] overflow-hidden"
                      >
                        {photo.photoDataUrl && (
                          <img
                            src={photo.photoDataUrl}
                            alt={photo.photoName || photo.description}
                            className="w-full aspect-[4/3] object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateConstructionWorkPackage(activePkg.id, {
                              photos: (activePkg.photos ?? []).filter(
                                (p) => p.id !== photo.id
                              ),
                            })
                          }
                          aria-label="Remove photo"
                          className="absolute top-1 right-1 p-1 bg-white/90 border border-stone-300 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
