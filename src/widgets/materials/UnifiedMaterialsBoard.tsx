import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Check,
  Layers,
  Plus,
  Trash2,
  Warehouse,
} from 'lucide-react';
import type {
  FoundationRecord,
  WeeklyReportCentralMaterialPoolItem,
  WeeklyReportMaterialDeliveryItem,
} from '@/entities/project/types';
import { FOUNDATION_SPECS } from '@/entities/project/foundationSpecs';
import {
  allocateFoundationFromCentralPool,
  allocateMaterialFromCentralPool,
  buildDefaultCentralMaterialPool,
  buildFoundationStandardMaterials,
  computeCentralMaterialPoolBalances,
  computeMaterialDeliveryPct,
  computeWeeklyMaterialDeliverySummary,
  createEmptyCentralMaterialPoolItem,
  createEmptyWeeklyMaterialDelivery,
  findMatchingCentralPoolItem,
  formatMaterialDeliveryPct,
  groupWeeklyMaterialsByFoundation,
  type WeeklyFoundationMaterialGroup,
} from '@/entities/project/weeklyReport';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { WeeklyCentralMaterialPoolCard } from '@/widgets/project-status/WeeklyCentralMaterialPoolCard';

export interface UnifiedMaterialsBoardProps {
  foundations: readonly (Pick<FoundationRecord, 'id' | 'type'> &
    Partial<Pick<FoundationRecord, 'sector' | 'customSpecs'>>)[];
  pool: readonly WeeklyReportCentralMaterialPoolItem[];
  items: readonly WeeklyReportMaterialDeliveryItem[];
  onChange: (next: {
    pool: WeeklyReportCentralMaterialPoolItem[];
    items: WeeklyReportMaterialDeliveryItem[];
  }) => void;
  /** Optional search query from HaulingInventoryView to filter visible materials/foundations */
  searchQuery?: string;
  /** Optional pull-from-inventory action in Weekly Report view when editing older or diverged drafts */
  onSyncFromInventory?: () => void;
  syncButtonLabel?: string;
  syncStatusBadge?: string;
}

export type MaterialsBoardTab = 'central_pool' | 'foundations';

export function UnifiedMaterialsBoard({
  foundations,
  pool,
  items,
  onChange,
  searchQuery = '',
  onSyncFromInventory,
  syncButtonLabel,
  syncStatusBadge,
}: UnifiedMaterialsBoardProps) {
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const [boardTab, setBoardTab] = useState<MaterialsBoardTab>('central_pool');
  const [selectedFoundation, setSelectedFoundation] = useState<string>(
    () => foundations[0]?.id ?? '__general__'
  );
  const [customRowIds, setCustomRowIds] = useState<Record<string, boolean>>({});

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const effectiveSelectedFoundation = useMemo(() => {
    if (
      selectedFoundation === '__general__' ||
      foundations.some((f) => f.id === selectedFoundation)
    ) {
      return selectedFoundation;
    }
    return foundations[0]?.id ?? '__general__';
  }, [selectedFoundation, foundations]);

  const nonEmptyItems = useMemo(
    () =>
      items.filter(
        (m) =>
          m.materialName.trim().length > 0 ||
          (Number(m.estimatedRequiredQty) || 0) > 0 ||
          (Number(m.stockyardQty) || 0) > 0 ||
          (Number(m.siteQty) || 0) > 0
      ),
    [items]
  );

  const materialSummary = useMemo(
    () => computeWeeklyMaterialDeliverySummary(nonEmptyItems),
    [nonEmptyItems]
  );

  const materialGroupsAll = useMemo(
    () =>
      groupWeeklyMaterialsByFoundation(items, foundations, {
        includeEmpty: true,
      }),
    [items, foundations]
  );

  const filteredPool = useMemo(() => {
    if (!normalizedQuery) return pool;
    return pool.filter(
      (p) =>
        p.materialName.toLowerCase().includes(normalizedQuery) ||
        (p.unit ?? '').toLowerCase().includes(normalizedQuery) ||
        (p.remarks ?? '').toLowerCase().includes(normalizedQuery)
    );
  }, [pool, normalizedQuery]);

  const centralPoolBalances = useMemo(
    () => computeCentralMaterialPoolBalances(pool, items),
    [pool, items]
  );

  const centralPoolBalanceById = useMemo(
    () => new Map(centralPoolBalances.map((b) => [b.poolItem.id, b])),
    [centralPoolBalances]
  );

  const namedCentralPool = useMemo(
    () => pool.filter((p) => p.materialName.trim().length > 0),
    [pool]
  );

  const foundationStatsMap = useMemo(() => {
    const map = new Map<string, { count: number; pct: number }>();
    for (const group of materialGroupsAll) {
      map.set(group.foundationId, {
        count: group.summary.itemCount,
        pct: group.summary.overallDeliveryPct,
      });
    }
    return map;
  }, [materialGroupsAll]);

  // Pool Handlers
  const handleAddCentralPoolItem = () => {
    onChange({
      pool: [...pool, createEmptyCentralMaterialPoolItem('', 'bags')],
      items: [...items],
    });
  };

  const handleAddStandardCentralPool = () => {
    const existingNames = new Set(
      pool.map((p) => p.materialName.trim().toLowerCase())
    );
    const toAdd = buildDefaultCentralMaterialPool().filter(
      (p) => !existingNames.has(p.materialName.trim().toLowerCase())
    );
    if (toAdd.length === 0) {
      pushToast({
        tone: 'info',
        message:
          'Standard sitewide materials (Cement, Sand, Gravel, Rebars) are already in the central source.',
      });
      return;
    }
    onChange({
      pool: [...pool, ...toAdd],
      items: [...items],
    });
    pushToast({
      tone: 'success',
      message: `Added ${toAdd.length} standard sitewide ${toAdd.length === 1 ? 'material' : 'materials'} to the central source.`,
    });
  };

  const handleUpdateCentralPoolItem = (
    id: string,
    patch: Partial<WeeklyReportCentralMaterialPoolItem>
  ) => {
    const nextPool = pool.map((p) => (p.id === id ? { ...p, ...patch } : p));
    const syncedItems =
      patch.materialName !== undefined || patch.unit !== undefined
        ? items.map((m) => {
            const isLinked =
              m.sourceMaterialId === id ||
              (Boolean(m.foundationId?.trim()) &&
                findMatchingCentralPoolItem(m, pool)?.id === id);
            return isLinked
              ? {
                  ...m,
                  sourceMaterialId: id,
                  ...(patch.materialName !== undefined
                    ? { materialName: patch.materialName }
                    : {}),
                  ...(patch.unit !== undefined ? { unit: patch.unit } : {}),
                }
              : m;
          })
        : [...items];

    onChange({ pool: nextPool, items: syncedItems });
  };

  const handleRemoveCentralPoolItem = (id: string) => {
    onChange({
      pool: pool.filter((p) => p.id !== id),
      items: items.map((m) =>
        m.sourceMaterialId === id ? { ...m, sourceMaterialId: undefined } : m
      ),
    });
  };

  // Foundation Row Handlers
  const handleAddMaterialRow = (targetFoundationId?: string) => {
    let resolvedFoundationId: string | undefined;
    if (targetFoundationId !== undefined) {
      resolvedFoundationId = targetFoundationId.trim() || undefined;
    } else if (effectiveSelectedFoundation !== '__general__') {
      resolvedFoundationId = effectiveSelectedFoundation;
    }

    onChange({
      pool: [...pool],
      items: [
        ...items,
        createEmptyWeeklyMaterialDelivery('', 'bags', resolvedFoundationId),
      ],
    });
  };

  const handleAddFoundationMaterialFromPool = (
    foundationId: string,
    poolItem: WeeklyReportCentralMaterialPoolItem
  ) => {
    onChange({
      pool: [...pool],
      items: [
        ...items,
        createEmptyWeeklyMaterialDelivery(
          poolItem.materialName,
          poolItem.unit || 'bags',
          foundationId,
          poolItem.id
        ),
      ],
    });
  };

  const handleAddStandardFoundationMaterials = (foundationId: string) => {
    const foundation = foundations.find((f) => f.id === foundationId);
    if (!foundation) return;
    const standard = buildFoundationStandardMaterials(foundation, pool);
    const existingForPad = items.filter(
      (m) => (m.foundationId?.trim() || '') === foundationId
    );
    const existingNames = new Set(
      existingForPad.map((m) => m.materialName.trim().toLowerCase())
    );
    const existingPoolIds = new Set(
      existingForPad
        .map((m) => findMatchingCentralPoolItem(m, pool)?.id)
        .filter((id): id is string => Boolean(id))
    );
    const toAdd = standard.filter((m) => {
      if (m.sourceMaterialId && existingPoolIds.has(m.sourceMaterialId)) {
        return false;
      }
      return !existingNames.has(m.materialName.trim().toLowerCase());
    });
    if (toAdd.length === 0) {
      pushToast({
        tone: 'info',
        message: `Standard materials (Cement, Sand, Gravel, Rebars) are already added for ${foundationId}.`,
      });
      return;
    }
    onChange({
      pool: [...pool],
      items: [...items, ...toAdd],
    });
    pushToast({
      tone: 'success',
      message: `Added ${toAdd.length} standard ${toAdd.length === 1 ? 'material' : 'materials'} for ${foundationId}.`,
    });
  };

  const handleSelectCentralSourceForRow = (rowId: string, value: string) => {
    if (value === '__custom__') {
      setCustomRowIds((prev) => ({ ...prev, [rowId]: true }));
      handleUpdateMaterialById(rowId, { sourceMaterialId: undefined });
      return;
    }
    if (!value) return;
    const poolItem = pool.find((p) => p.id === value);
    if (!poolItem) return;
    setCustomRowIds((prev) => {
      if (!prev[rowId]) return prev;
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
    handleUpdateMaterialById(rowId, {
      sourceMaterialId: poolItem.id,
      materialName: poolItem.materialName,
      unit: poolItem.unit || 'bags',
    });
  };

  const handleFillSingleMaterialFromCentral = (
    rowId: string,
    foundationLabel: string
  ) => {
    const res = allocateMaterialFromCentralPool(items, pool, rowId);
    if (res.filledQty > 0) {
      onChange({ pool: [...pool], items: res.items });
    }

    const unitSuffix = res.unit ? ` ${res.unit}` : '';
    const matLabel = res.poolMaterialName || 'material';
    if (res.status === 'filled') {
      pushToast({
        tone: 'success',
        message: `Filled ${res.filledQty.toLocaleString()}${unitSuffix} of ${matLabel} for ${foundationLabel} from central source (${res.freeAfter.toLocaleString()}${unitSuffix} free left).`,
      });
    } else if (res.status === 'partial') {
      pushToast({
        tone: 'warning',
        message: `Partially filled ${res.filledQty.toLocaleString()}${unitSuffix} of ${matLabel} for ${foundationLabel} — central source is now exhausted (${res.remainingNeeded.toLocaleString()}${unitSuffix} still needed).`,
      });
    } else if (res.status === 'no_free_stock') {
      pushToast({
        tone: 'warning',
        message: `No free unused ${matLabel} left in the Central Sitewide Source.`,
      });
    } else if (res.status === 'no_source') {
      pushToast({
        tone: 'info',
        message:
          'Add a matching material to the Central Sitewide Material Source above first.',
      });
    } else if (res.status === 'no_required_qty') {
      pushToast({
        tone: 'info',
        message: 'Enter a Required Qty above 0 before filling from the central source.',
      });
    } else if (res.status === 'already_full') {
      pushToast({
        tone: 'info',
        message: `On-site quantity already meets the required amount for ${foundationLabel}.`,
      });
    }
  };

  const handleFillFoundationFromCentral = (foundationId: string) => {
    const res = allocateFoundationFromCentralPool(items, pool, foundationId);
    if (res.totalFilledQty > 0) {
      onChange({ pool: [...pool], items: res.items });
      const parts: string[] = [];
      if (res.filledCount > 0) parts.push(`${res.filledCount} filled to 100%`);
      if (res.partialCount > 0) {
        parts.push(`${res.partialCount} partial (pool reached 0)`);
      }
      if (res.noFreeStockCount > 0) {
        parts.push(`${res.noFreeStockCount} skipped (0 free in central source)`);
      }
      pushToast({
        tone: res.partialCount > 0 || res.noFreeStockCount > 0 ? 'warning' : 'success',
        message: `Filled ${foundationId} from central source: ${parts.join(', ')}.`,
      });
      return;
    }

    if (res.noFreeStockCount > 0) {
      pushToast({
        tone: 'warning',
        message: `No free unused stock left in the Central Sitewide Source for ${foundationId}'s materials.`,
      });
    } else if (res.noSourceCount > 0) {
      pushToast({
        tone: 'info',
        message: `No matching materials found in the Central Sitewide Material Source for ${foundationId}.`,
      });
    } else if (res.noRequiredQtyCount > 0 && res.alreadyFullCount === 0) {
      pushToast({
        tone: 'info',
        message: `Enter Required Qty values for ${foundationId} before filling from the central source.`,
      });
    } else {
      pushToast({
        tone: 'info',
        message: `All materials for ${foundationId} are already filled to their required quantities.`,
      });
    }
  };

  const handleUpdateMaterialById = (
    id: string,
    patch: Partial<WeeklyReportMaterialDeliveryItem>
  ) => {
    onChange({
      pool: [...pool],
      items: items.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    });
  };

  const handleRemoveMaterialById = (id: string) => {
    onChange({
      pool: [...pool],
      items: items.filter((row) => row.id !== id),
    });
  };

  const groupsToDisplay: WeeklyFoundationMaterialGroup[] = useMemo(() => {
    const targetKey =
      effectiveSelectedFoundation === '__general__'
        ? ''
        : effectiveSelectedFoundation;
    const existingGroup = materialGroupsAll.find(
      (g) => g.foundationId === targetKey
    );
    const foundationMeta = targetKey
      ? foundations.find((f) => f.id === targetKey)
      : undefined;
    const singleGroup: WeeklyFoundationMaterialGroup = existingGroup ?? {
      foundationId: targetKey,
      label: targetKey || 'General / Site Wide',
      sublabel: foundationMeta
        ? FOUNDATION_SPECS[foundationMeta.type]?.label
        : undefined,
      items: [],
      summary: computeWeeklyMaterialDeliverySummary([]),
    };

    if (!normalizedQuery) return [singleGroup];

    const groupMatches =
      singleGroup.label.toLowerCase().includes(normalizedQuery) ||
      (singleGroup.sublabel ?? '').toLowerCase().includes(normalizedQuery);
    if (groupMatches) return [singleGroup];

    const matchedItems = singleGroup.items.filter(
      (m) =>
        m.materialName.toLowerCase().includes(normalizedQuery) ||
        (m.unit ?? '').toLowerCase().includes(normalizedQuery) ||
        (m.remarks ?? '').toLowerCase().includes(normalizedQuery)
    );
    return [
      {
        ...singleGroup,
        items: matchedItems,
        summary: computeWeeklyMaterialDeliverySummary(matchedItems),
      },
    ];
  }, [
    effectiveSelectedFoundation,
    materialGroupsAll,
    foundations,
    normalizedQuery,
  ]);

  return (
    <div className="space-y-3.5">
      <datalist id="weekly-foundation-material-suggestions">
        <option value="Portland Cement" />
        <option value="Washed Sand" />
        <option value="Crushed Gravel" />
        <option value="Rebars" />
        <option value="Tie Wire" />
        <option value="Phenolic Boards" />
        <option value="Anchor Bolts & Accessories" />
        <option value="Concrete Admixture" />
      </datalist>

      {/* Clean Materials Section Sub-Tabs (Central Pool vs Individual Foundations) */}
      <div className="border border-stone-300 bg-[#F2F0EA] p-1.5 flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Materials Inventory Views"
          className="grid grid-cols-2 sm:inline-flex gap-1 w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={boardTab === 'central_pool'}
            onClick={() => setBoardTab('central_pool')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-mono uppercase tracking-wider cursor-pointer transition ${
              boardTab === 'central_pool'
                ? 'bg-neutral-950 text-white font-bold'
                : 'bg-white border border-stone-300 text-neutral-700 hover:border-neutral-950 hover:text-neutral-950'
            }`}
          >
            <Warehouse className="w-3.5 h-3.5 shrink-0" />
            <span>Central Material Pool</span>
            <span
              className={`px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                boardTab === 'central_pool'
                  ? 'bg-white/20 text-white'
                  : 'bg-stone-100 text-neutral-700'
              }`}
            >
              {namedCentralPool.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={boardTab === 'foundations'}
            onClick={() => setBoardTab('foundations')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-mono uppercase tracking-wider cursor-pointer transition ${
              boardTab === 'foundations'
                ? 'bg-neutral-950 text-white font-bold'
                : 'bg-white border border-stone-300 text-neutral-700 hover:border-neutral-950 hover:text-neutral-950'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Individual Foundation Materials</span>
            <span
              className={`px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                boardTab === 'foundations'
                  ? 'bg-white/20 text-white'
                  : 'bg-stone-100 text-neutral-700'
              }`}
            >
              {materialGroupsAll.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-neutral-700 px-1 tabular-nums">
          <span>
            Overall Delivery:{' '}
            <strong className="text-neutral-950">
              {formatMaterialDeliveryPct(materialSummary.overallDeliveryPct)}
            </strong>
          </span>
          {syncStatusBadge && (
            <span className="px-2 py-0.5 border border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
              {syncStatusBadge}
            </span>
          )}
        </div>
      </div>

      {/* Tab 1: Central Sitewide Material Pool */}
      {boardTab === 'central_pool' && (
        <WeeklyCentralMaterialPoolCard
          pool={filteredPool}
          balances={centralPoolBalances}
          onAddPoolItem={handleAddCentralPoolItem}
          onAddStandardPool={handleAddStandardCentralPool}
          onSyncFromInventory={onSyncFromInventory}
          syncButtonLabel={syncButtonLabel}
          syncStatusBadge={syncStatusBadge}
          onUpdatePoolItem={handleUpdateCentralPoolItem}
          onRemovePoolItem={handleRemoveCentralPoolItem}
        />
      )}

      {/* Tab 2: Individual Foundation Materials (Single-Pad Picker, no All Configured) */}
      {boardTab === 'foundations' && (
        <>
          <div className="border border-stone-300 bg-white p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                Select Foundation to View &amp; Configure Materials
              </div>
              <button
                type="button"
                onClick={() => handleAddMaterialRow()}
                className="inline-flex items-center gap-1 min-h-8 px-2.5 bg-neutral-950 hover:bg-neutral-800 text-white text-[11px] font-mono uppercase tracking-wider transition cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Material Row</span>
              </button>
            </div>
            <div className="flex flex-nowrap overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap items-center gap-1.5">
              {foundations.map((f) => {
                const stat = foundationStatsMap.get(f.id);
                const isSelected = effectiveSelectedFoundation === f.id;
                const pctBadgeColor = !stat
                  ? ''
                  : stat.pct >= 100
                    ? isSelected
                      ? 'bg-emerald-400/25 text-emerald-100'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : stat.pct >= 50
                      ? isSelected
                        ? 'bg-sky-400/25 text-sky-100'
                        : 'bg-sky-50 text-sky-700 border border-sky-200'
                      : isSelected
                        ? 'bg-amber-400/25 text-amber-100'
                        : 'bg-amber-50 text-amber-800 border border-amber-200';
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFoundation(f.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-2.5 border text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'bg-neutral-950 border-neutral-950 text-white'
                        : stat
                          ? 'bg-white border-stone-300 text-neutral-900 hover:border-neutral-950'
                          : 'bg-[#F7F6F2] border-stone-200 text-neutral-500 hover:text-neutral-900 hover:border-stone-400 hover:bg-white'
                    }`}
                  >
                    <span>{f.id}</span>
                    {stat && (
                      <span
                        className={`px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${pctBadgeColor}`}
                      >
                        {formatMaterialDeliveryPct(stat.pct)}
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setSelectedFoundation('__general__')}
                className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-2.5 border text-xs font-semibold transition cursor-pointer ${
                  effectiveSelectedFoundation === '__general__'
                    ? 'bg-neutral-950 border-neutral-950 text-white'
                    : foundationStatsMap.has('')
                      ? 'bg-white border-stone-300 text-neutral-900 hover:border-neutral-950'
                      : 'bg-[#F7F6F2] border-stone-200 text-neutral-500 hover:text-neutral-900 hover:bg-white'
                }`}
              >
                <span>General / Site Wide</span>
                {foundationStatsMap.has('') && (
                  <span
                    className={`px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                      effectiveSelectedFoundation === '__general__'
                        ? 'bg-white/20 text-white'
                        : 'bg-stone-100 text-neutral-700'
                    }`}
                  >
                    {foundationStatsMap.get('')?.count}
                  </span>
                )}
              </button>
            </div>
          </div>
          <div className="space-y-3">
          {groupsToDisplay.map((group) => {
            const isRealFoundation = Boolean(
              group.foundationId &&
                foundations.some((f) => f.id === group.foundationId)
            );
            const groupPct = group.summary.overallDeliveryPct;
            const groupBadgeStyle =
              groupPct >= 100
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : groupPct >= 50
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-amber-50 border-amber-200 text-amber-800';

            const alreadyLinkedIds = new Set(
              group.items
                .map((m) => findMatchingCentralPoolItem(m, pool)?.id)
                .filter(Boolean)
            );
            const availablePoolChips = namedCentralPool.filter(
              (p) => !alreadyLinkedIds.has(p.id)
            );

            return (
              <div
                key={group.foundationId || '__general__'}
                data-testid={`material-group-${group.foundationId || 'general'}`}
                className="rounded-lg border border-slate-200 bg-white overflow-hidden"
              >
                {/* Foundation Card Header */}
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-xs font-bold tracking-wide">
                      {group.label}
                    </span>
                    {group.sublabel && (
                      <span className="text-xs font-medium text-slate-600 truncate">
                        {group.sublabel}
                      </span>
                    )}
                    {group.items.length > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold tabular-nums ${groupBadgeStyle}`}
                      >
                        {formatMaterialDeliveryPct(groupPct)} Delivered
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isRealFoundation &&
                      namedCentralPool.length > 0 &&
                      group.items.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleFillFoundationFromCentral(group.foundationId)
                          }
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shadow-2xs transition cursor-pointer"
                          title="Check the Central Sitewide Source for free unused materials and fill on-site quantities for this foundation"
                        >
                          <ArrowDownToLine className="w-3 h-3" />
                          <span>Fill All from Site</span>
                        </button>
                      )}
                    {isRealFoundation && (
                      <button
                        type="button"
                        onClick={() =>
                          handleAddStandardFoundationMaterials(
                            group.foundationId
                          )
                        }
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[11px] font-semibold text-sky-800 transition cursor-pointer"
                        title="Add Cement, Sand, Gravel, and Rebars pre-filled with this foundation's estimated required quantities"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Standard Set</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAddMaterialRow(group.foundationId)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Material</span>
                    </button>
                  </div>
                </div>

                {/* Quick-Select Central Source Chips */}
                {isRealFoundation && availablePoolChips.length > 0 && (
                  <div className="px-3 py-1.5 bg-sky-50/45 border-b border-slate-200/80 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-[10px] text-slate-500 mr-0.5">
                      Select from Central:
                    </span>
                    {availablePoolChips.map((poolItem) => {
                      const bal = centralPoolBalanceById.get(poolItem.id);
                      const free = bal?.freeSiteQty ?? poolItem.siteQty;
                      return (
                        <button
                          key={poolItem.id}
                          type="button"
                          onClick={() =>
                            handleAddFoundationMaterialFromPool(
                              group.foundationId,
                              poolItem
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-sky-200 bg-white hover:bg-sky-50 hover:border-sky-400 text-slate-800 font-semibold transition cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-sky-600" />
                          <span>{poolItem.materialName}</span>
                          <span
                            className={`text-[10px] font-bold tabular-nums ${
                              free > 0 ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            ({free.toLocaleString()}{' '}
                            {poolItem.unit?.trim() || 'free'})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Foundation Card Body */}
                {group.items.length === 0 ? (
                  <div className="p-4 text-center space-y-2 bg-slate-50/40">
                    <p className="text-xs text-slate-600">
                      No materials added for{' '}
                      <strong className="text-slate-900">{group.label}</strong>{' '}
                      yet.
                      {isRealFoundation && namedCentralPool.length > 0
                        ? ' Pick from the Central Source above, add the standard set, or add a custom material.'
                        : ''}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {isRealFoundation && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAddStandardFoundationMaterials(
                              group.foundationId
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            Add Standard Set (Cement, Sand, Gravel, Rebars)
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAddMaterialRow(group.foundationId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Custom Material</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 sm:p-3">
                    {/* Mobile Stacked Material Cards */}
                    <div className="md:hidden space-y-2.5">
                      {group.items.map((mat, idx) => {
                        const pct = computeMaterialDeliveryPct(
                          mat.estimatedRequiredQty,
                          mat.siteQty
                        );
                        const matchedPool = isRealFoundation
                          ? findMatchingCentralPoolItem(mat, pool)
                          : undefined;
                        const poolBal = matchedPool
                          ? centralPoolBalanceById.get(matchedPool.id)
                          : undefined;
                        const freeInPool = poolBal?.freeSiteQty ?? 0;
                        const neededQty = Math.max(
                          0,
                          (Number(mat.estimatedRequiredQty) || 0) -
                            (Number(mat.siteQty) || 0)
                        );
                        const isAlreadyFull =
                          (Number(mat.estimatedRequiredQty) || 0) > 0 &&
                          neededQty <= 0;
                        const canFillNow =
                          Boolean(matchedPool) && neededQty > 0 && freeInPool > 0;
                        const useCentralSelect =
                          isRealFoundation &&
                          namedCentralPool.length > 0 &&
                          !customRowIds[mat.id] &&
                          (Boolean(mat.sourceMaterialId) ||
                            Boolean(matchedPool) ||
                            mat.materialName.trim() === '');

                        return (
                          <div
                            key={mat.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-slate-500">
                                {group.label} · Material #{idx + 1}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-800 tabular-nums">
                                  {formatMaterialDeliveryPct(pct)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMaterialById(mat.id)}
                                  aria-label={`Remove ${group.label} material ${idx + 1}`}
                                  className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              {useCentralSelect ? (
                                <select
                                  value={matchedPool?.id ?? ''}
                                  onChange={(e) =>
                                    handleSelectCentralSourceForRow(
                                      mat.id,
                                      e.target.value
                                    )
                                  }
                                  className="col-span-2 h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                                >
                                  {!matchedPool && (
                                    <option value="">
                                      Select material from central...
                                    </option>
                                  )}
                                  {namedCentralPool.map((p) => {
                                    const b = centralPoolBalanceById.get(p.id);
                                    const f = b?.freeSiteQty ?? p.siteQty;
                                    return (
                                      <option key={p.id} value={p.id}>
                                        {p.materialName} ({f.toLocaleString()}{' '}
                                        {p.unit || ''} free)
                                      </option>
                                    );
                                  })}
                                  <option value="__custom__">
                                    + Custom material...
                                  </option>
                                </select>
                              ) : (
                                <input
                                  type="text"
                                  list="weekly-foundation-material-suggestions"
                                  value={mat.materialName}
                                  onChange={(e) =>
                                    handleUpdateMaterialById(mat.id, {
                                      materialName: e.target.value,
                                      sourceMaterialId: undefined,
                                    })
                                  }
                                  placeholder="Material (e.g. Cement)"
                                  className="col-span-2 h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                                />
                              )}
                              <input
                                type="text"
                                value={mat.unit ?? ''}
                                onChange={(e) =>
                                  handleUpdateMaterialById(mat.id, {
                                    unit: e.target.value,
                                  })
                                }
                                placeholder="Unit"
                                className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
                              />
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <label className="block space-y-0.5">
                                <span className="text-[10px] font-bold uppercase text-slate-500">
                                  Est. Req
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={mat.estimatedRequiredQty}
                                  onChange={(e) =>
                                    handleUpdateMaterialById(mat.id, {
                                      estimatedRequiredQty: Math.max(
                                        0,
                                        Number(e.target.value) || 0
                                      ),
                                    })
                                  }
                                  className="w-full h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 tabular-nums"
                                />
                              </label>
                              <label className="block space-y-0.5">
                                <span className="text-[10px] font-bold uppercase text-slate-500">
                                  Stockyard
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={mat.stockyardQty}
                                  onChange={(e) =>
                                    handleUpdateMaterialById(mat.id, {
                                      stockyardQty: Math.max(
                                        0,
                                        Number(e.target.value) || 0
                                      ),
                                    })
                                  }
                                  className="w-full h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 tabular-nums"
                                />
                              </label>
                              <label className="block space-y-0.5">
                                <span className="text-[10px] font-bold uppercase text-slate-500">
                                  Site Qty
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={mat.siteQty}
                                  onChange={(e) =>
                                    handleUpdateMaterialById(mat.id, {
                                      siteQty: Math.max(
                                        0,
                                        Number(e.target.value) || 0
                                      ),
                                    })
                                  }
                                  className="w-full h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-sky-900 tabular-nums"
                                />
                              </label>
                            </div>
                            {isRealFoundation && namedCentralPool.length > 0 && (
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span className="text-[10.5px] text-slate-600 tabular-nums">
                                  {matchedPool ? (
                                    <>
                                      Central{' '}
                                      <strong className="text-slate-800">
                                        {matchedPool.materialName}
                                      </strong>
                                      :{' '}
                                      <strong
                                        className={
                                          freeInPool > 0
                                            ? 'text-emerald-700'
                                            : 'text-amber-700'
                                        }
                                      >
                                        {freeInPool.toLocaleString()}{' '}
                                        {matchedPool.unit || ''} free
                                      </strong>
                                    </>
                                  ) : (
                                    <span className="text-slate-400">
                                      Not linked to central source
                                    </span>
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleFillSingleMaterialFromCentral(
                                      mat.id,
                                      group.label
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                                    canFillNow
                                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                      : isAlreadyFull
                                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                                        : 'bg-slate-100 border border-slate-200 text-slate-600 hover:bg-slate-200/70'
                                  }`}
                                >
                                  {isAlreadyFull ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <ArrowDownToLine className="w-3 h-3" />
                                  )}
                                  <span>
                                    {isAlreadyFull ? 'Filled' : 'Fill from Site'}
                                  </span>
                                </button>
                              </div>
                            )}
                            <input
                              type="text"
                              value={mat.remarks ?? ''}
                              onChange={(e) =>
                                handleUpdateMaterialById(mat.id, {
                                  remarks: e.target.value,
                                })
                              }
                              placeholder="Remarks (optional)"
                              className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"
                            />
                          </div>
                        );
                      })}
                      <div className="rounded-lg border border-slate-200 bg-slate-100 p-2 flex items-center justify-between text-xs font-bold text-slate-900 tabular-nums">
                        <span>
                          {group.label}: Req{' '}
                          {group.summary.totalEstimatedRequired.toLocaleString()}{' '}
                          · Yard{' '}
                          {group.summary.totalStockyardQty.toLocaleString()} ·
                          Site {group.summary.totalSiteQty.toLocaleString()}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px]">
                          {formatMaterialDeliveryPct(groupPct)}
                        </span>
                      </div>
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[10.5px] font-bold uppercase text-slate-500">
                            <th className="py-1.5 pl-2 pr-1 w-8 text-center">
                              #
                            </th>
                            <th className="py-1.5 px-1.5">Material</th>
                            <th className="py-1.5 px-1.5 w-20 text-center">
                              Unit
                            </th>
                            <th className="py-1.5 px-1.5 w-28 text-right">
                              Est. Required Qty
                            </th>
                            <th className="py-1.5 px-1.5 w-24 text-right">
                              Stockyard Qty
                            </th>
                            <th className="py-1.5 px-1.5 w-44 text-right">
                              Site Qty
                            </th>
                            <th className="py-1.5 px-1.5 w-32 text-center">
                              Delivery %
                            </th>
                            <th className="py-1.5 px-1.5 w-40">Remarks</th>
                            <th className="py-1.5 pr-2 w-9 text-center" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.items.map((mat, idx) => {
                            const pct = computeMaterialDeliveryPct(
                              mat.estimatedRequiredQty,
                              mat.siteQty
                            );
                            const barWidth = Math.min(100, Math.max(0, pct));
                            const barColor =
                              pct >= 100
                                ? 'bg-emerald-600'
                                : pct >= 50
                                  ? 'bg-sky-600'
                                  : 'bg-amber-500';
                            const matchedPool = isRealFoundation
                              ? findMatchingCentralPoolItem(mat, pool)
                              : undefined;
                            const poolBal = matchedPool
                              ? centralPoolBalanceById.get(matchedPool.id)
                              : undefined;
                            const freeInPool = poolBal?.freeSiteQty ?? 0;
                            const neededQty = Math.max(
                              0,
                              (Number(mat.estimatedRequiredQty) || 0) -
                                (Number(mat.siteQty) || 0)
                            );
                            const isAlreadyFull =
                              (Number(mat.estimatedRequiredQty) || 0) > 0 &&
                              neededQty <= 0;
                            const canFillNow =
                              Boolean(matchedPool) &&
                              neededQty > 0 &&
                              freeInPool > 0;
                            const showCentralSelect =
                              isRealFoundation &&
                              namedCentralPool.length > 0 &&
                              !customRowIds[mat.id] &&
                              (Boolean(mat.sourceMaterialId) ||
                                Boolean(matchedPool) ||
                                mat.materialName.trim() === '');

                            return (
                              <tr key={mat.id} className="hover:bg-slate-50/70">
                                <td className="py-1.5 pl-2 pr-1 text-center font-bold text-slate-400 tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <div className="space-y-0.5">
                                    {showCentralSelect ? (
                                      <select
                                        aria-label={`${group.label} material selector ${idx + 1}`}
                                        value={matchedPool?.id ?? ''}
                                        onChange={(e) =>
                                          handleSelectCentralSourceForRow(
                                            mat.id,
                                            e.target.value
                                          )
                                        }
                                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none cursor-pointer"
                                      >
                                        {!matchedPool && (
                                          <option value="">
                                            Select material from central...
                                          </option>
                                        )}
                                        {namedCentralPool.map((p) => {
                                          const b = centralPoolBalanceById.get(
                                            p.id
                                          );
                                          const f =
                                            b?.freeSiteQty ?? p.siteQty;
                                          return (
                                            <option key={p.id} value={p.id}>
                                              {p.materialName} (
                                              {f.toLocaleString()}{' '}
                                              {p.unit || ''} free)
                                            </option>
                                          );
                                        })}
                                        <option value="__custom__">
                                          + Custom material...
                                        </option>
                                      </select>
                                    ) : (
                                      <input
                                        type="text"
                                        list="weekly-foundation-material-suggestions"
                                        aria-label={`${group.label} material name ${idx + 1}`}
                                        value={mat.materialName}
                                        onChange={(e) =>
                                          handleUpdateMaterialById(mat.id, {
                                            materialName: e.target.value,
                                            sourceMaterialId: undefined,
                                          })
                                        }
                                        placeholder="e.g. Portland Cement, Washed Sand, Rebars"
                                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                                      />
                                    )}
                                    {isRealFoundation && matchedPool && (
                                      <div className="text-[10px] text-slate-500 pl-0.5 tabular-nums">
                                        Central free:{' '}
                                        <span
                                          className={
                                            freeInPool > 0
                                              ? 'font-bold text-emerald-700'
                                              : 'font-semibold text-amber-700'
                                          }
                                        >
                                          {freeInPool.toLocaleString()}{' '}
                                          {matchedPool.unit || ''}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="text"
                                    aria-label={`${group.label} unit for material ${idx + 1}`}
                                    value={mat.unit ?? ''}
                                    onChange={(e) =>
                                      handleUpdateMaterialById(mat.id, {
                                        unit: e.target.value,
                                      })
                                    }
                                    placeholder="bags"
                                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-700 text-center focus:border-sky-500 focus:outline-none"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    aria-label={`${group.label} estimated required quantity for material ${idx + 1}`}
                                    value={mat.estimatedRequiredQty}
                                    onChange={(e) =>
                                      handleUpdateMaterialById(mat.id, {
                                        estimatedRequiredQty: Math.max(
                                          0,
                                          Number(e.target.value) || 0
                                        ),
                                      })
                                    }
                                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-right font-semibold text-slate-900 tabular-nums focus:border-sky-500 focus:outline-none"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    aria-label={`${group.label} stockyard quantity for material ${idx + 1}`}
                                    value={mat.stockyardQty}
                                    onChange={(e) =>
                                      handleUpdateMaterialById(mat.id, {
                                        stockyardQty: Math.max(
                                          0,
                                          Number(e.target.value) || 0
                                        ),
                                      })
                                    }
                                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-right text-slate-800 tabular-nums focus:border-sky-500 focus:outline-none"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      aria-label={`${group.label} site quantity for material ${idx + 1}`}
                                      value={mat.siteQty}
                                      onChange={(e) =>
                                        handleUpdateMaterialById(mat.id, {
                                          siteQty: Math.max(
                                            0,
                                            Number(e.target.value) || 0
                                          ),
                                        })
                                      }
                                      className="w-full min-w-[4.25rem] rounded-md border border-slate-300 px-2 py-1.5 text-xs text-right font-semibold text-sky-800 tabular-nums focus:border-sky-500 focus:outline-none"
                                    />
                                    {isRealFoundation &&
                                      namedCentralPool.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleFillSingleMaterialFromCentral(
                                              mat.id,
                                              group.label
                                            )
                                          }
                                          aria-label={`Fill ${mat.materialName || `material ${idx + 1}`} for ${group.label} from central source`}
                                          title={
                                            matchedPool
                                              ? isAlreadyFull
                                                ? 'Already at 100% of required quantity'
                                                : freeInPool > 0
                                                  ? `Fill up to ${Math.min(neededQty, freeInPool).toLocaleString()} ${matchedPool.unit || ''} from Central ${matchedPool.materialName} (${freeInPool.toLocaleString()} free)`
                                                  : `No free unused ${matchedPool.materialName} left in Central Source`
                                              : 'No matching material in Central Sitewide Source'
                                          }
                                          className={`shrink-0 inline-flex items-center gap-1 h-[30px] px-2 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                                            canFillNow
                                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                                              : isAlreadyFull
                                                ? 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100/70'
                                                : 'bg-slate-100 border border-slate-200 text-slate-500 hover:bg-slate-200/70'
                                          }`}
                                        >
                                          {isAlreadyFull ? (
                                            <Check className="w-3 h-3" />
                                          ) : (
                                            <ArrowDownToLine className="w-3 h-3" />
                                          )}
                                          <span>Fill</span>
                                        </button>
                                      )}
                                  </div>
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full transition-all ${barColor}`}
                                        style={{ width: `${barWidth}%` }}
                                      />
                                    </div>
                                    <span className="font-bold text-[11px] text-slate-900 tabular-nums w-11 text-right">
                                      {formatMaterialDeliveryPct(pct)}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="text"
                                    aria-label={`${group.label} remarks for material ${idx + 1}`}
                                    value={mat.remarks ?? ''}
                                    onChange={(e) =>
                                      handleUpdateMaterialById(mat.id, {
                                        remarks: e.target.value,
                                      })
                                    }
                                    placeholder="Delivery batch / note"
                                    className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-700 focus:border-sky-500 focus:outline-none"
                                  />
                                </td>
                                <td className="pr-2 py-1.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveMaterialById(mat.id)
                                    }
                                    aria-label={`Remove ${group.label} material ${idx + 1}`}
                                    title="Remove material"
                                    className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-slate-200 bg-slate-50/90 font-bold text-slate-900">
                            <td
                              colSpan={3}
                              className="py-1.5 pl-2 pr-1.5 text-[11px] uppercase tracking-wider text-slate-600"
                            >
                              {group.label} Subtotal
                            </td>
                            <td className="py-1.5 px-1.5 text-right tabular-nums">
                              {group.summary.totalEstimatedRequired.toLocaleString()}
                            </td>
                            <td className="py-1.5 px-1.5 text-right tabular-nums">
                              {group.summary.totalStockyardQty.toLocaleString()}
                            </td>
                            <td className="py-1.5 px-1.5 text-right text-sky-900 tabular-nums">
                              {group.summary.totalSiteQty.toLocaleString()}
                            </td>
                            <td className="py-1.5 px-1.5 text-center">
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold tabular-nums">
                                {formatMaterialDeliveryPct(groupPct)}
                              </span>
                            </td>
                            <td
                              colSpan={2}
                              className="py-1.5 px-1.5 text-[10.5px] font-medium text-slate-500"
                            >
                              Auto: Site Qty ÷ Required
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Overall Summary Strip across all foundations */}
          {materialSummary.itemCount > 0 && (
            <div className="border border-stone-300 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div
                data-testid="material-overall-summary"
                className="font-mono font-bold uppercase tracking-wider text-[11px] text-neutral-700"
              >
                Overall Site Material Delivery ({materialGroupsAll.length}{' '}
                {materialGroupsAll.length === 1 ? 'Group' : 'Groups'} ·{' '}
                {materialSummary.itemCount}{' '}
                {materialSummary.itemCount === 1 ? 'Material' : 'Materials'})
              </div>
              <div className="flex flex-wrap items-center gap-3 tabular-nums font-bold text-neutral-900">
                <span className="text-[11px] font-semibold text-neutral-600">
                  Req:{' '}
                  <strong className="text-neutral-900">
                    {materialSummary.totalEstimatedRequired.toLocaleString()}
                  </strong>
                </span>
                <span className="text-[11px] font-semibold text-neutral-600">
                  Yard:{' '}
                  <strong className="text-neutral-900">
                    {materialSummary.totalStockyardQty.toLocaleString()}
                  </strong>
                </span>
                <span className="text-[11px] font-semibold text-neutral-600">
                  Site:{' '}
                  <strong className="text-sky-900">
                    {materialSummary.totalSiteQty.toLocaleString()}
                  </strong>
                </span>
                <span
                  data-testid="material-overall-pct"
                  className="inline-flex items-center px-2 py-0.5 bg-neutral-950 text-white text-[11px]"
                >
                  {formatMaterialDeliveryPct(materialSummary.overallDeliveryPct)}
                </span>
              </div>
            </div>
          )}
        </div>
        </>
      )}
    </div>
  );
}
