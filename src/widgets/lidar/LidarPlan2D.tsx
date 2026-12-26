import { useId, useRef, useState } from 'react';
import { STATUS_META } from '@/entities/project/mast2Baseline';
import {
  LIDAR_DESIGN_SPECS,
  LIDAR_SUBSYSTEM_STATUS_META,
  resolveLidarLayoutVariant,
} from '@/entities/project/lidarBaseline';
import type {
  FoundationStatus,
  LidarStationState,
  LidarSubsystemId,
} from '@/entities/project/types';
import type { LidarSelectionTarget } from '@/shared/state/uiStore';
import { DiagramDownloadButtons } from '@/widgets/common/DiagramDownloadButtons';

interface LidarPlan2DProps {
  lidar: LidarStationState;
  selectedTarget?: LidarSelectionTarget | null;
  onSelectTarget?: (target: LidarSelectionTarget) => void;
  compact?: boolean;
  showDimensions?: boolean;
  hideHeader?: boolean;
  frameless?: boolean;
  title?: string;
  subtitle?: string;
}

const FOOTING_STAGE_PILLS_ORDER: FoundationStatus[] = [
  'completed',
  'curing',
  'concreted',
  'formwork',
  'rebar_and_anchor',
  'lean_concrete',
  'excavation_inspected',
  'excavated',
  'not_started',
];

const FOOTING_LEGEND_ORDER: FoundationStatus[] = [
  'not_started',
  'excavated',
  'excavation_inspected',
  'lean_concrete',
  'rebar_and_anchor',
  'formwork',
  'concreted',
  'curing',
  'completed',
];

export function LidarPlan2D({
  lidar,
  selectedTarget,
  onSelectTarget,
  compact = false,
  showDimensions = true,
  hideHeader = false,
  frameless = false,
  title = '2D PV LiDAR Compound Layout Plan',
  subtitle = 'Select any concrete footing, LiDAR plinth, fence, or station component',
}: LidarPlan2DProps) {
  const [showSelection, setShowSelection] = useState(true);
  const gridPatternId = `lidar-grid-${useId().replace(/:/g, '')}`;
  const svgRef = useRef<SVGSVGElement | null>(null);

  const layoutVariant = resolveLidarLayoutVariant(lidar.layoutVariant);
  const interactive = Boolean(onSelectTarget);
  const subsMap = new Map(lidar.subsystems.map((s) => [s.id, s]));

  const footingStatusCounts = lidar.footings.reduce<Record<FoundationStatus, number>>(
    (acc, f) => {
      acc[f.status] = (acc[f.status] ?? 0) + 1;
      return acc;
    },
    {
      not_started: 0,
      excavated: 0,
      excavation_inspected: 0,
      lean_concrete: 0,
      rebar_and_anchor: 0,
      formwork: 0,
      concreted: 0,
      curing: 0,
      completed: 0,
    }
  );

  const subColor = (id: LidarSubsystemId) => {
    const s = subsMap.get(id);
    return s ? LIDAR_SUBSYSTEM_STATUS_META[s.status].color : '#94a3b8';
  };

  const isSelected = (kind: 'footing' | 'subsystem', id: string) =>
    showSelection && selectedTarget?.kind === kind && selectedTarget.id === id;

  // Map engineering mm coordinates (6000 × 4000 compound) into left canvas + Legend box on right
  const padLeft = 72;
  const padTop = 58;
  const scale = 0.088; // 6000 * 0.088 = 528 px; 4000 * 0.088 = 352 px
  const legendX = Math.round(
    padLeft + LIDAR_DESIGN_SPECS.compoundLengthMm * scale + 38
  ); // ~638
  const legendW = 264;
  const svgW = legendX + legendW + 18; // ~920
  const svgH = Math.round(
    padTop * 2 + LIDAR_DESIGN_SPECS.compoundWidthMm * scale + 18
  ); // ~486

  const sx = (xMm: number) => padLeft + xMm * scale;
  const sy = (zMm: number) => padTop + zMm * scale;
  const sw = (wMm: number) => wMm * scale;

  const compoundColor = subColor('COMPOUND-PAD');
  const fenceColor = subColor('FENCE-1800');
  const ldrUnitColor = subColor('LDR-UNIT');

  const lidarFooting = lidar.footings.find((f) => f.role === 'lidar_plinth');
  const ldrX = lidarFooting?.xMm ?? 3000;
  const ldrZ = lidarFooting?.zMm ?? 3150;

  const pvCount = lidar.footings.filter((f) => f.role === 'pv_footing').length;

  return (
    <div
      className={
        frameless
          ? 'w-full bg-white'
          : 'rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden'
      }
    >
      {!hideHeader && (
        <div
          className={
            frameless
              ? 'flex flex-col gap-2 px-4 py-2.5 border-b border-stone-200 bg-white shrink-0'
              : 'flex flex-col gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 shrink-0'
          }
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900">{title}</h2>
              <p className="text-xs text-slate-500">{subtitle}</p>
            </div>
            <DiagramDownloadButtons
              svgRef={svgRef}
              filenameBase={title}
              frameless={frameless}
              showSelection={showSelection}
              onShowSelectionChange={setShowSelection}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {FOOTING_STAGE_PILLS_ORDER.map((st) => {
              const count = footingStatusCounts[st];
              if (count === 0 && compact) return null;
              return (
                <span
                  key={st}
                  className={
                    frameless
                      ? 'inline-flex items-center gap-1.5 px-1.5 py-0.5 font-mono text-[10px] text-neutral-700'
                      : 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-white text-slate-700 border-slate-200'
                  }
                >
                  <span
                    className={frameless ? 'w-2 h-2' : 'w-2 h-2 rounded-full'}
                    style={{ backgroundColor: STATUS_META[st].color }}
                  />
                  {STATUS_META[st].shortLabel}: <strong>{count}</strong>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className={frameless ? 'p-2 sm:p-3 bg-white' : 'p-2 sm:p-4 bg-white'}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className={`w-full h-auto ${compact ? 'max-h-[300px]' : 'max-h-[500px]'} select-none`}
          role="img"
          aria-label="PV LiDAR Station 6000 by 4000 mm Foundation Plan with Activities Legend"
        >
          <defs>
            <pattern
              id={gridPatternId}
              width={500 * scale}
              height={500 * scale}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M ${500 * scale} 0 L 0 0 0 ${500 * scale}`}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="0.6"
              />
            </pattern>
          </defs>

          {/* Background Grid */}
          <rect
            x={padLeft}
            y={padTop}
            width={sw(LIDAR_DESIGN_SPECS.compoundLengthMm)}
            height={sw(LIDAR_DESIGN_SPECS.compoundWidthMm)}
            fill={`url(#${gridPatternId})`}
          />

          {/* 1. Compound Pad (6000 × 4000 mm) */}
          <g
            className={interactive ? 'cursor-pointer' : undefined}
            onClick={() =>
              onSelectTarget?.({ kind: 'subsystem', id: 'COMPOUND-PAD' })
            }
          >
            <rect
              x={sx(0)}
              y={sy(0)}
              width={sw(LIDAR_DESIGN_SPECS.compoundLengthMm)}
              height={sw(LIDAR_DESIGN_SPECS.compoundWidthMm)}
              fill={compoundColor}
              fillOpacity={0.08}
              stroke={
                isSelected('subsystem', 'COMPOUND-PAD') ? '#0284c7' : 'transparent'
              }
              strokeWidth={isSelected('subsystem', 'COMPOUND-PAD') ? 2.5 : 0}
              strokeDasharray={
                isSelected('subsystem', 'COMPOUND-PAD') ? '5 3' : undefined
              }
            />
            <text
              x={sx(180)}
              y={sy(3850)}
              fontSize="8.5"
              fontWeight="700"
              fill="#475569"
            >
              COMPOUND PAD (6000 × 4000 mm)
            </text>
          </g>

          {/* 2. Perimeter Fence (1800 mm H) + Front Gate Opening */}
          <g
            className={interactive ? 'cursor-pointer' : undefined}
            onClick={() =>
              onSelectTarget?.({ kind: 'subsystem', id: 'FENCE-1800' })
            }
          >
            <rect
              x={sx(0)}
              y={sy(0)}
              width={sw(LIDAR_DESIGN_SPECS.compoundLengthMm)}
              height={sw(LIDAR_DESIGN_SPECS.compoundWidthMm)}
              fill="none"
              stroke={isSelected('subsystem', 'FENCE-1800') ? '#0284c7' : fenceColor}
              strokeWidth={isSelected('subsystem', 'FENCE-1800') ? 5 : 3.2}
              strokeDasharray="10 3"
            />
            {[
              [0, 0],
              [6000, 0],
              [0, 4000],
              [6000, 4000],
            ].map(([cx, cz], i) => (
              <rect
                key={i}
                x={sx(cx) - 4}
                y={sy(cz) - 4}
                width={8}
                height={8}
                fill={fenceColor}
                stroke="#0f172a"
                strokeWidth="1"
              />
            ))}
            {/* Access Gate on Front Right */}
            <line
              x1={sx(4200)}
              y1={sy(4000)}
              x2={sx(5200)}
              y2={sy(4000)}
              stroke="#ffffff"
              strokeWidth="5"
            />
            <path
              d={`M ${sx(4200)} ${sy(4000)} L ${sx(5150)} ${sy(3550)}`}
              stroke={fenceColor}
              strokeWidth="2.2"
            />
            <path
              d={`M ${sx(5200)} ${sy(4000)} A ${sw(1000)} ${sw(1000)} 0 0 0 ${sx(5150)} ${sy(3550)}`}
              fill="none"
              stroke="#94a3b8"
              strokeDasharray="3 2"
              strokeWidth="1"
            />
            <text
              x={sx(4700)}
              y={sy(3920)}
              fontSize="8.5"
              fontWeight="700"
              textAnchor="middle"
              fill="#334155"
            >
              ACCESS GATE
            </text>
          </g>

          {/* Subtle Row Alignment Reference Centerlines (panels hidden cleanly) */}
          {layoutVariant === 'pv_12_split_two_row' ? (
            <g stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 3">
              {/* Row 1 Axis lines */}
              <line x1={sx(1050)} y1={sy(620)} x2={sx(4950)} y2={sy(620)} />
              <line x1={sx(1050)} y1={sy(1520)} x2={sx(4950)} y2={sy(1520)} />
              {/* Row 2 Axis lines (4 footings on left) */}
              <line x1={sx(1050)} y1={sy(2480)} x2={sx(2350)} y2={sy(2480)} />
              <line x1={sx(1050)} y1={sy(3380)} x2={sx(2350)} y2={sy(3380)} />
              <text
                x={sx(760)}
                y={sy(1080)}
                fontSize="8"
                fontWeight="700"
                fill="#64748b"
                stroke="none"
                textAnchor="middle"
                transform={`rotate(-90 ${sx(760)} ${sy(1080)})`}
              >
                ROW 1 (8 PADS)
              </text>
              <text
                x={sx(760)}
                y={sy(2930)}
                fontSize="8"
                fontWeight="700"
                fill="#64748b"
                stroke="none"
                textAnchor="middle"
                transform={`rotate(-90 ${sx(760)} ${sy(2930)})`}
              >
                ROW 2 (4 PADS)
              </text>
            </g>
          ) : (
            <g stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 3">
              <line
                x1={sx(layoutVariant === 'pv_12_single_row' ? 650 : 1050)}
                y1={sy(900)}
                x2={sx(layoutVariant === 'pv_12_single_row' ? 5350 : 4950)}
                y2={sy(900)}
              />
              <line
                x1={sx(layoutVariant === 'pv_12_single_row' ? 650 : 1050)}
                y1={sy(2050)}
                x2={sx(layoutVariant === 'pv_12_single_row' ? 5350 : 4950)}
                y2={sy(2050)}
              />
            </g>
          )}

          {/* 3. PV Concrete Footings (8 or 12) + 1× LiDAR Concrete Plinth (600×600×200) */}
          {lidar.footings.map((f) => {
            const fill = STATUS_META[f.status].color;
            const selected = isSelected('footing', f.id);
            const halfW = sw(f.widthMm) / 2;
            const halfL = sw(f.lengthMm) / 2;
            const cx = sx(f.xMm);
            const cy = sy(f.zMm);
            return (
              <g
                key={f.id}
                className={interactive ? 'cursor-pointer' : undefined}
                onClick={() => onSelectTarget?.({ kind: 'footing', id: f.id })}
              >
                {selected && (
                  <rect
                    x={cx - halfW - 5}
                    y={cy - halfL - 5}
                    width={sw(f.widthMm) + 10}
                    height={sw(f.lengthMm) + 10}
                    rx={4}
                    fill="#0284c7"
                    fillOpacity={0.14}
                    stroke="#0284c7"
                    strokeWidth="2"
                    strokeDasharray="4 2"
                  />
                )}
                <rect
                  x={cx - halfW}
                  y={cy - halfL}
                  width={sw(f.widthMm)}
                  height={sw(f.lengthMm)}
                  rx={2}
                  fill={fill}
                  fillOpacity={f.status === 'not_started' ? 0.35 : 0.88}
                  stroke={selected ? '#0284c7' : '#1e293b'}
                  strokeWidth={selected ? 2.4 : 1.2}
                />
                {f.role === 'pv_footing' ? (
                  <>
                    <circle cx={cx - 4} cy={cy} r={1.8} fill="#0f172a" />
                    <circle cx={cx + 4} cy={cy} r={1.8} fill="#0f172a" />
                  </>
                ) : (
                  <>
                    <circle
                      cx={cx - halfW + 5}
                      cy={cy - halfL + 5}
                      r={1.8}
                      fill="#0f172a"
                    />
                    <circle
                      cx={cx + halfW - 5}
                      cy={cy - halfL + 5}
                      r={1.8}
                      fill="#0f172a"
                    />
                    <circle
                      cx={cx - halfW + 5}
                      cy={cy + halfL - 5}
                      r={1.8}
                      fill="#0f172a"
                    />
                    <circle
                      cx={cx + halfW - 5}
                      cy={cy + halfL - 5}
                      r={1.8}
                      fill="#0f172a"
                    />
                  </>
                )}
                <text
                  x={cx}
                  y={cy + halfL + 12}
                  fontSize="8.5"
                  fontWeight="800"
                  textAnchor="middle"
                  fill={selected ? '#0284c7' : '#0f172a'}
                >
                  {f.id}
                </text>
              </g>
            );
          })}

          {/* 4. LiDAR Unit Mounted on LDR-PAD */}
          {(() => {
            const cx = sx(ldrX);
            const cy = sy(ldrZ);
            const selected = isSelected('subsystem', 'LDR-UNIT');
            return (
              <g
                className={interactive ? 'cursor-pointer' : undefined}
                onClick={() =>
                  onSelectTarget?.({ kind: 'subsystem', id: 'LDR-UNIT' })
                }
              >
                {selected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={20}
                    fill="#0284c7"
                    fillOpacity={0.14}
                    stroke="#0284c7"
                    strokeWidth="2"
                    strokeDasharray="4 2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={14}
                  fill={ldrUnitColor}
                  fillOpacity={0.92}
                  stroke={selected ? '#0284c7' : '#ffffff'}
                  strokeWidth={selected ? 2.8 : 2}
                />
                <circle cx={cx} cy={cy} r={5} fill="#0f172a" />
                <text
                  x={cx + 22}
                  y={cy + 3}
                  fontSize="9.5"
                  fontWeight="800"
                  fill={selected ? '#0284c7' : '#0f172a'}
                >
                  LDR-UNIT
                </text>
              </g>
            );
          })()}

          {/* CAD Dimension Lines */}
          {showDimensions && (
            <g
              fill="#334155"
              stroke="#64748b"
              strokeWidth="1"
              fontSize="9.5"
              fontWeight="700"
            >
              {/* Overall Top 6000 mm */}
              <line x1={sx(0)} y1={padTop - 22} x2={sx(6000)} y2={padTop - 22} />
              <line x1={sx(0)} y1={padTop - 28} x2={sx(0)} y2={padTop - 6} />
              <line
                x1={sx(6000)}
                y1={padTop - 28}
                x2={sx(6000)}
                y2={padTop - 6}
              />
              <rect
                x={sx(3000) - 48}
                y={padTop - 30}
                width={96}
                height={14}
                fill="#ffffff"
                stroke="none"
              />
              <text
                x={sx(3000)}
                y={padTop - 20}
                textAnchor="middle"
                stroke="none"
              >
                6000 mm Enclosure
              </text>

              {/* Foundation Grid Header Callout */}
              <text
                x={sx(3000)}
                y={sy(210)}
                textAnchor="middle"
                stroke="none"
                fill="#0369a1"
              >
                {layoutVariant === 'pv_12_single_row'
                  ? '1 Row · 12 PV Footings (6 Cols × 940 mm c/c)'
                  : layoutVariant === 'pv_12_split_two_row'
                    ? 'Row 1: 8 Pads (2×4) · Row 2: 4 Pads + LiDAR Beside'
                    : '8 PV Footings (3 × 1300 mm c/c × 1150 mm Pitch)'}
              </text>

              {/* Left 4000 mm */}
              <line
                x1={padLeft - 24}
                y1={sy(0)}
                x2={padLeft - 24}
                y2={sy(4000)}
              />
              <line
                x1={padLeft - 30}
                y1={sy(0)}
                x2={padLeft - 8}
                y2={sy(0)}
              />
              <line
                x1={padLeft - 30}
                y1={sy(4000)}
                x2={padLeft - 8}
                y2={sy(4000)}
              />
              <text
                x={padLeft - 30}
                y={sy(2000)}
                textAnchor="middle"
                stroke="none"
                transform={`rotate(-90 ${padLeft - 30} ${sy(2000)})`}
              >
                4000 mm
              </text>

              {/* Row Pitch Indicator */}
              {layoutVariant !== 'pv_12_split_two_row' && (
                <>
                  <line
                    x1={sx(5580)}
                    y1={sy(900)}
                    x2={sx(5580)}
                    y2={sy(2050)}
                    stroke="#0284c7"
                  />
                  <line
                    x1={sx(5450)}
                    y1={sy(900)}
                    x2={sx(5640)}
                    y2={sy(900)}
                    stroke="#0284c7"
                  />
                  <line
                    x1={sx(5450)}
                    y1={sy(2050)}
                    x2={sx(5640)}
                    y2={sy(2050)}
                    stroke="#0284c7"
                  />
                  <text
                    x={sx(5660)}
                    y={sy(1500)}
                    stroke="none"
                    fill="#0369a1"
                    fontSize="8.5"
                  >
                    1150mm
                  </text>
                </>
              )}
            </g>
          )}

          {/* Embedded Legend — Activities Panel (matching Mast Tower Foundation Phase Diagram) */}
          <g transform={`translate(${legendX}, ${padTop - 8})`}>
            <rect
              x="0"
              y="0"
              width={legendW}
              height="368"
              rx="6"
              fill="#f8fafc"
              stroke="#cbd5e1"
              strokeWidth="1.2"
            />
            <text
              x="12"
              y="19"
              className="fill-slate-900 text-[10.5px] font-bold tracking-wider uppercase"
            >
              Legend — Activities
            </text>
            <line
              x1="10"
              y1="26"
              x2={legendW - 10}
              y2="26"
              stroke="#cbd5e1"
              strokeWidth="0.9"
            />

            {FOOTING_LEGEND_ORDER.map((status, idx) => {
              const syOffset = 34 + idx * 17.5;
              const stMeta = STATUS_META[status];
              return (
                <g key={status} transform={`translate(12, ${syOffset})`}>
                  <rect
                    x="0"
                    y="0"
                    width="11"
                    height="11"
                    rx="2"
                    fill={stMeta.color}
                    fillOpacity={status === 'not_started' ? 0.25 : 0.88}
                    stroke="#1e293b"
                    strokeWidth="0.9"
                  />
                  <text
                    x="17"
                    y="9"
                    className="fill-slate-700 text-[9.5px] font-medium"
                  >
                    {stMeta.label}
                  </text>
                </g>
              );
            })}

            <line
              x1="10"
              y1="196"
              x2={legendW - 10}
              y2="196"
              stroke="#cbd5e1"
              strokeWidth="0.9"
            />
            <text
              x="12"
              y="211"
              className="fill-slate-800 text-[9.5px] font-bold uppercase tracking-wider"
            >
              Foundation &amp; Site Symbols
            </text>

            {/* Selected Component */}
            <g transform="translate(18, 229)">
              <circle
                cx="0"
                cy="0"
                r="6.5"
                fill="#0284c7"
                fillOpacity={0.14}
                stroke="#0284c7"
                strokeWidth="1.5"
                strokeDasharray="2.5 1.5"
              />
              <rect
                x="-3.5"
                y="-3.5"
                width="7"
                height="7"
                rx="1"
                fill="#ffffff"
                stroke="#0369a1"
                strokeWidth="1.1"
              />
              <text
                x="14"
                y="3.5"
                className="fill-slate-800 text-[9.5px] font-semibold"
              >
                Selected / Active Component
              </text>
            </g>

            {/* PV Footing Symbol */}
            <g transform="translate(18, 254)">
              <rect
                x="-6"
                y="-6"
                width="12"
                height="12"
                rx="1.5"
                fill="#e2e8f0"
                stroke="#1e293b"
                strokeWidth="0.9"
              />
              <circle cx="-2.5" cy="0" r="1.4" fill="#0f172a" />
              <circle cx="2.5" cy="0" r="1.4" fill="#0f172a" />
              <text
                x="14"
                y="3.5"
                className="fill-slate-700 text-[9.5px] font-medium"
              >
                PV Footing ×{pvCount} (400×400×300 · Ø12)
              </text>
            </g>

            {/* LiDAR Plinth + Unit */}
            <g transform="translate(18, 279)">
              <rect
                x="-6"
                y="-6"
                width="12"
                height="12"
                rx="1.5"
                fill="#e2e8f0"
                stroke="#1e293b"
                strokeWidth="0.9"
              />
              <circle
                cx="0"
                cy="0"
                r="4"
                fill="#06b6d4"
                stroke="#0f172a"
                strokeWidth="0.9"
              />
              <text
                x="14"
                y="3.5"
                className="fill-slate-700 text-[9.5px] font-medium"
              >
                LDR-PAD (600×600) + LiDAR Unit
              </text>
            </g>

            {/* Fence Enclosure */}
            <g transform="translate(18, 304)">
              <line
                x1="-6"
                y1="0"
                x2="6"
                y2="0"
                stroke="#10b981"
                strokeWidth="2.8"
                strokeDasharray="4 2"
              />
              <text
                x="14"
                y="3.5"
                className="fill-slate-700 text-[9.5px] font-medium"
              >
                Security Fence &amp; Gate (6000×4000)
              </text>
            </g>

            <g transform="translate(12, 330)">
              <text
                x="0"
                y="8"
                className="fill-slate-500 text-[8.5px] font-bold uppercase"
              >
                Active Layout Preset:
              </text>
              <text
                x="0"
                y="21"
                className="fill-slate-700 text-[9px] font-semibold"
              >
                {layoutVariant === 'pv_12_single_row'
                  ? '12 PV Pads (Single Row · 2×6) + LDR'
                  : layoutVariant === 'pv_12_split_two_row'
                    ? '12 PV Pads (2 Rows: 8 + 4) + LDR Beside'
                    : '8 PV Pads (Single Row · 2×4) + LDR'}
              </text>
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
