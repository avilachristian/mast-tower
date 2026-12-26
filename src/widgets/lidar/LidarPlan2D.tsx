import { STATUS_META } from '@/entities/project/mast2Baseline';
import {
  LIDAR_DESIGN_SPECS,
  LIDAR_SUBSYSTEM_STATUS_META,
} from '@/entities/project/lidarBaseline';
import type {
  LidarStationState,
  LidarSubsystemId,
} from '@/entities/project/types';
import type { LidarSelectionTarget } from '@/shared/state/uiStore';

interface LidarPlan2DProps {
  lidar: LidarStationState;
  selectedTarget?: LidarSelectionTarget | null;
  onSelectTarget?: (target: LidarSelectionTarget) => void;
  compact?: boolean;
  showDimensions?: boolean;
}

export function LidarPlan2D({
  lidar,
  selectedTarget,
  onSelectTarget,
  compact = false,
  showDimensions = true,
}: LidarPlan2DProps) {
  const interactive = Boolean(onSelectTarget);
  const subsMap = new Map(lidar.subsystems.map((s) => [s.id, s]));

  const subColor = (id: LidarSubsystemId) => {
    const s = subsMap.get(id);
    return s ? LIDAR_SUBSYSTEM_STATUS_META[s.status].color : '#94a3b8';
  };

  const isSelected = (kind: 'footing' | 'subsystem', id: string) =>
    selectedTarget?.kind === kind && selectedTarget.id === id;

  // Map engineering mm coordinates (6000 × 4000 compound) into SVG viewBox
  const padLeft = 72;
  const padTop = 58;
  const scale = 0.088; // 6000 * 0.088 = 528 px; 4000 * 0.088 = 352 px
  const svgW = Math.round(padLeft * 2 + LIDAR_DESIGN_SPECS.compoundLengthMm * scale);
  const svgH = Math.round(padTop * 2 + LIDAR_DESIGN_SPECS.compoundWidthMm * scale + 18);

  const sx = (xMm: number) => padLeft + xMm * scale;
  const sy = (zMm: number) => padTop + zMm * scale;
  const sw = (wMm: number) => wMm * scale;

  const compoundColor = subColor('COMPOUND-PAD');
  const fenceColor = subColor('FENCE-1800');
  const poleColor = subColor('POLE-2800');
  const rackColor = subColor('PV-RACK');
  const panelsColor = subColor('PV-PANELS');
  const ldrUnitColor = subColor('LDR-UNIT');

  // PV Rack centered around 6000 mm -> 4600 mm wide => starts at X = 700 mm
  const rackXMm = (LIDAR_DESIGN_SPECS.compoundLengthMm - LIDAR_DESIGN_SPECS.pvArraySpanMm) / 2;
  const rackZMm = 540;
  const rackDepthMm = 1780;

  return (
    <div className="w-full flex flex-col items-center">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className={`w-full h-auto ${compact ? 'max-h-[260px]' : 'max-h-[420px]'} select-none`}
        role="img"
        aria-label="PV LiDAR Station 6000 by 4000 mm Plan View"
      >
        <defs>
          <pattern
            id="lidarGrid"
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
          fill="url(#lidarGrid)"
        />

        {/* 1. Compound Pad (6000 × 4000 mm) */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'COMPOUND-PAD' })}
        >
          <rect
            x={sx(0)}
            y={sy(0)}
            width={sw(LIDAR_DESIGN_SPECS.compoundLengthMm)}
            height={sw(LIDAR_DESIGN_SPECS.compoundWidthMm)}
            fill={compoundColor}
            fillOpacity={0.1}
            stroke={isSelected('subsystem', 'COMPOUND-PAD') ? '#0f172a' : 'transparent'}
            strokeWidth={isSelected('subsystem', 'COMPOUND-PAD') ? 2.5 : 0}
          />
          <text
            x={sx(180)}
            y={sy(3820)}
            fontSize="9"
            fontWeight="700"
            fill="#475569"
          >
            COMPOUND PAD (6000 × 4000 mm)
          </text>
        </g>

        {/* 2. Perimeter Fence (1800 mm H) + Front Gate Opening */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'FENCE-1800' })}
        >
          <rect
            x={sx(0)}
            y={sy(0)}
            width={sw(LIDAR_DESIGN_SPECS.compoundLengthMm)}
            height={sw(LIDAR_DESIGN_SPECS.compoundWidthMm)}
            fill="none"
            stroke={fenceColor}
            strokeWidth={isSelected('subsystem', 'FENCE-1800') ? 5 : 3.2}
            strokeDasharray="10 3"
          />
          {/* Corner fence post markers */}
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

        {/* 3. PV Rack Frame & 4 Solar Panels (4600 × 1900 mm slope plan projection) */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'PV-RACK' })}
        >
          <rect
            x={sx(rackXMm)}
            y={sy(rackZMm)}
            width={sw(LIDAR_DESIGN_SPECS.pvArraySpanMm)}
            height={sw(rackDepthMm)}
            rx={3}
            fill={rackColor}
            fillOpacity={0.12}
            stroke={isSelected('subsystem', 'PV-RACK') ? '#0f172a' : rackColor}
            strokeWidth={isSelected('subsystem', 'PV-RACK') ? 2.6 : 1.6}
          />
        </g>

        {/* 4 Solar PV Panels overlay inside Rack */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'PV-PANELS' })}
        >
          {[0, 1, 2, 3].map((idx) => {
            const pWidthMm = (LIDAR_DESIGN_SPECS.pvArraySpanMm - 180) / 4;
            const pxMm = rackXMm + 90 + idx * pWidthMm;
            return (
              <g key={idx}>
                <rect
                  x={sx(pxMm) + 2}
                  y={sy(rackZMm + 70)}
                  width={Math.max(8, sw(pWidthMm) - 4)}
                  height={sw(rackDepthMm - 140)}
                  rx={2}
                  fill={panelsColor}
                  fillOpacity={0.28}
                  stroke={isSelected('subsystem', 'PV-PANELS') ? '#0f172a' : panelsColor}
                  strokeWidth={isSelected('subsystem', 'PV-PANELS') ? 2.2 : 1.2}
                />
                <text
                  x={sx(pxMm + pWidthMm / 2)}
                  y={sy(rackZMm + rackDepthMm / 2) + 3}
                  fontSize="8.5"
                  fontWeight="700"
                  textAnchor="middle"
                  fill="#0f172a"
                >
                  PV-{idx + 1}
                </text>
              </g>
            );
          })}
        </g>

        {/* 4. 8× PV Concrete Footings (400×400×300) + 1× LiDAR Concrete Plinth (600×600×200) */}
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
              <rect
                x={cx - halfW}
                y={cy - halfL}
                width={sw(f.widthMm)}
                height={sw(f.lengthMm)}
                rx={2}
                fill={fill}
                fillOpacity={0.85}
                stroke={selected ? '#0f172a' : '#1e293b'}
                strokeWidth={selected ? 3 : 1.2}
              />
              {/* Anchor bolt markers */}
              {f.role === 'pv_footing' ? (
                <>
                  <circle cx={cx - 4} cy={cy} r={1.8} fill="#0f172a" />
                  <circle cx={cx + 4} cy={cy} r={1.8} fill="#0f172a" />
                </>
              ) : (
                <>
                  <circle cx={cx - halfW + 5} cy={cy - halfL + 5} r={1.8} fill="#0f172a" />
                  <circle cx={cx + halfW - 5} cy={cy - halfL + 5} r={1.8} fill="#0f172a" />
                  <circle cx={cx - halfW + 5} cy={cy + halfL - 5} r={1.8} fill="#0f172a" />
                  <circle cx={cx + halfW - 5} cy={cy + halfL - 5} r={1.8} fill="#0f172a" />
                </>
              )}
              <text
                x={cx}
                y={cy + halfL + 11}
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

        {/* 5. LiDAR Unit Mounted on LDR-PAD */}
        {(() => {
          const cx = sx(3000);
          const cy = sy(3150);
          const selected = isSelected('subsystem', 'LDR-UNIT');
          return (
            <g
              className={interactive ? 'cursor-pointer' : undefined}
              onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'LDR-UNIT' })}
            >
              <circle
                cx={cx}
                cy={cy}
                r={14}
                fill={ldrUnitColor}
                fillOpacity={0.92}
                stroke={selected ? '#0f172a' : '#ffffff'}
                strokeWidth={selected ? 3 : 2}
              />
              <circle cx={cx} cy={cy} r={5} fill="#0f172a" />
              <text
                x={cx + 22}
                y={cy + 3}
                fontSize="9.5"
                fontWeight="800"
                fill="#0f172a"
              >
                LDR-UNIT (446mm)
              </text>
            </g>
          );
        })()}

        {/* 6. 2800 mm Corner Telemetry / Lightning Pole */}
        {(() => {
          const px = sx(140);
          const py = sy(140);
          const selected = isSelected('subsystem', 'POLE-2800');
          return (
            <g
              className={interactive ? 'cursor-pointer' : undefined}
              onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'POLE-2800' })}
            >
              <circle
                cx={px}
                cy={py}
                r={11}
                fill={poleColor}
                stroke={selected ? '#0f172a' : '#ffffff'}
                strokeWidth={selected ? 3 : 2}
              />
              <circle cx={px} cy={py} r={3} fill="#0f172a" />
              <text
                x={px + 15}
                y={py + 3}
                fontSize="9"
                fontWeight="800"
                fill="#0f172a"
              >
                POLE-2800 (2.8m)
              </text>
            </g>
          );
        })()}

        {/* CAD Dimension Lines */}
        {showDimensions && (
          <g fill="#334155" stroke="#64748b" strokeWidth="1" fontSize="9.5" fontWeight="700">
            {/* Overall Top 6000 mm */}
            <line x1={sx(0)} y1={padTop - 22} x2={sx(6000)} y2={padTop - 22} />
            <line x1={sx(0)} y1={padTop - 28} x2={sx(0)} y2={padTop - 6} />
            <line x1={sx(6000)} y1={padTop - 28} x2={sx(6000)} y2={padTop - 6} />
            <rect
              x={sx(3000) - 42}
              y={padTop - 30}
              width={84}
              height={14}
              fill="#ffffff"
              stroke="none"
            />
            <text x={sx(3000)} y={padTop - 20} textAnchor="middle" stroke="none">
              6000 mm Enclosure
            </text>

            {/* PV Array Width 4600 mm */}
            <line x1={sx(rackXMm)} y1={sy(260)} x2={sx(rackXMm + 4600)} y2={sy(260)} stroke="#0284c7" />
            <text x={sx(3000)} y={sy(210)} textAnchor="middle" stroke="none" fill="#0369a1">
              PV Array Span: 4600 mm (3 × 1300 mm c/c Footings)
            </text>

            {/* Left 4000 mm */}
            <line x1={padLeft - 24} y1={sy(0)} x2={padLeft - 24} y2={sy(4000)} />
            <line x1={padLeft - 30} y1={sy(0)} x2={padLeft - 8} y2={sy(0)} />
            <line x1={padLeft - 30} y1={sy(4000)} x2={padLeft - 8} y2={sy(4000)} />
            <text
              x={padLeft - 30}
              y={sy(2000)}
              textAnchor="middle"
              stroke="none"
              transform={`rotate(-90 ${padLeft - 30} ${sy(2000)})`}
            >
              4000 mm
            </text>

            {/* Right Row Pitch 1150 mm */}
            <line
              x1={sx(5250)}
              y1={sy(900)}
              x2={sx(5250)}
              y2={sy(2050)}
              stroke="#0284c7"
            />
            <line x1={sx(5050)} y1={sy(900)} x2={sx(5320)} y2={sy(900)} stroke="#0284c7" />
            <line x1={sx(5050)} y1={sy(2050)} x2={sx(5320)} y2={sy(2050)} stroke="#0284c7" />
            <text x={sx(5360)} y={sy(1500)} stroke="none" fill="#0369a1" fontSize="9">
              1150 mm
            </text>
          </g>
        )}
      </svg>

      {!compact && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" /> Pending
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" /> Excavated / Staged
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-cyan-500 inline-block" /> Rebar / Mounted
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" /> Poured / Wired
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> Completed / Commissioned
          </span>
        </div>
      )}
    </div>
  );
}
