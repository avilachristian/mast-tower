import { STATUS_META } from '@/entities/project/mast2Baseline';
import { LIDAR_SUBSYSTEM_STATUS_META } from '@/entities/project/lidarBaseline';
import type {
  LidarStationState,
  LidarSubsystemId,
} from '@/entities/project/types';
import type { LidarSelectionTarget } from '@/shared/state/uiStore';

interface LidarElevation2DProps {
  lidar: LidarStationState;
  selectedTarget?: LidarSelectionTarget | null;
  onSelectTarget?: (target: LidarSelectionTarget) => void;
  compact?: boolean;
}

export function LidarElevation2D({
  lidar,
  selectedTarget,
  onSelectTarget,
  compact = false,
}: LidarElevation2DProps) {
  const interactive = Boolean(onSelectTarget);
  const footingMap = new Map(lidar.footings.map((f) => [f.id, f]));
  const subsMap = new Map(lidar.subsystems.map((s) => [s.id, s]));

  const footingColor = (id: string) => {
    const f = footingMap.get(id);
    return f ? STATUS_META[f.status].color : '#94a3b8';
  };

  const subColor = (id: LidarSubsystemId) => {
    const s = subsMap.get(id);
    return s ? LIDAR_SUBSYSTEM_STATUS_META[s.status].color : '#94a3b8';
  };

  const isSelected = (kind: 'footing' | 'subsystem', id: string) =>
    selectedTarget?.kind === kind && selectedTarget.id === id;

  // Dual profile SVG: Side Elevation (X=20..360) + Front Array Elevation (X=380..740)
  const groundY = 235;
  const pxPerMm = 0.058; // 2800 mm * 0.058 = 162.4 px

  return (
    <div className="w-full flex flex-col items-center">
      <svg
        viewBox="0 0 760 295"
        className={`w-full h-auto ${compact ? 'max-h-[240px]' : 'max-h-[340px]'} select-none`}
        role="img"
        aria-label="PV LiDAR Side and Front Elevation Diagrams"
      >
        {/* Titles */}
        <text x="180" y="20" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e293b">
          SIDE PROFILE (PV RACK + LIDAR + POLE)
        </text>
        <text x="565" y="20" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1e293b">
          FRONT ARRAY ELEVATION (4600 mm SPAN)
        </text>

        {/* Center divider */}
        <line x1="370" y1="15" x2="370" y2="280" stroke="#cbd5e1" strokeDasharray="4 4" />

        {/* === LEFT: SIDE PROFILE === */}
        {/* Ground datum */}
        <line x1="25" y1={groundY} x2="355" y2={groundY} stroke="#334155" strokeWidth="1.8" />

        {/* Corner Pole 2800 mm at rear left (x=62) */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'POLE-2800' })}
        >
          <line
            x1="62"
            y1={groundY}
            x2="62"
            y2={groundY - 2800 * pxPerMm}
            stroke={subColor('POLE-2800')}
            strokeWidth={isSelected('subsystem', 'POLE-2800') ? 5.5 : 4}
          />
          <polygon
            points={`58,${groundY - 2800 * pxPerMm + 4} 66,${groundY - 2800 * pxPerMm + 4} 62,${groundY - 2800 * pxPerMm - 8}`}
            fill={subColor('POLE-2800')}
          />
          <text x="70" y={groundY - 2800 * pxPerMm + 4} fontSize="8.5" fontWeight="800" fill="#0f172a">
            2800 mm Pole
          </text>
        </g>

        {/* Perimeter Fence 1800 mm outline */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'FENCE-1800' })}
        >
          <rect
            x="62"
            y={groundY - 1800 * pxPerMm}
            width="275"
            height={1800 * pxPerMm}
            fill="none"
            stroke={subColor('FENCE-1800')}
            strokeWidth={isSelected('subsystem', 'FENCE-1800') ? 2.6 : 1.5}
            strokeDasharray="6 3"
          />
          <text x="334" y={groundY - 1800 * pxPerMm - 5} textAnchor="end" fontSize="8.5" fontWeight="700" fill="#475569">
            1800 mm Fence
          </text>
        </g>

        {/* Rear Footing (PV-F1..4, 400×300 mm) */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'footing', id: 'PV-F1' })}
        >
          <rect
            x="105"
            y={groundY}
            width={400 * pxPerMm}
            height={300 * pxPerMm}
            fill={footingColor('PV-F1')}
            stroke="#0f172a"
            strokeWidth="1.2"
          />
          <text x="116" y={groundY + 30} fontSize="8" fontWeight="700" fill="#334155">
            PV-F1..4
          </text>
        </g>

        {/* Front Footing (PV-F5..8, 400×300 mm @ 1150 mm spacing) */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'footing', id: 'PV-F5' })}
        >
          <rect
            x={105 + 1150 * pxPerMm}
            y={groundY}
            width={400 * pxPerMm}
            height={300 * pxPerMm}
            fill={footingColor('PV-F5')}
            stroke="#0f172a"
            strokeWidth="1.2"
          />
          <text x={116 + 1150 * pxPerMm} y={groundY + 30} fontSize="8" fontWeight="700" fill="#334155">
            PV-F5..8
          </text>
        </g>

        {/* PV Rack Rear Post (1000 mm), Front Post (400 mm), 800 mm Diagonal Brace */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'PV-RACK' })}
        >
          {/* Rear leg 1000 mm */}
          <line
            x1="116"
            y1={groundY}
            x2="116"
            y2={groundY - 1000 * pxPerMm}
            stroke={subColor('PV-RACK')}
            strokeWidth="4"
          />
          {/* Front leg 400 mm */}
          <line
            x1={116 + 1150 * pxPerMm}
            y1={groundY}
            x2={116 + 1150 * pxPerMm}
            y2={groundY - 400 * pxPerMm}
            stroke={subColor('PV-RACK')}
            strokeWidth="4"
          />
          {/* Diagonal Brace 800 mm */}
          <line
            x1="116"
            y1={groundY - 220 * pxPerMm}
            x2={116 + 1150 * pxPerMm}
            y2={groundY - 400 * pxPerMm}
            stroke={subColor('PV-RACK')}
            strokeWidth="2.4"
          />
          <text x="88" y={groundY - 30} fontSize="8" fontWeight="700" fill="#0369a1">
            1000mm
          </text>
          <text x={116 + 1150 * pxPerMm + 16} y={groundY - 12} fontSize="8" fontWeight="700" fill="#0369a1">
            400mm
          </text>
        </g>

        {/* Sloped PV Array (1900 mm slope) */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'PV-PANELS' })}
        >
          <line
            x1="100"
            y1={groundY - 1080 * pxPerMm}
            x2={132 + 1150 * pxPerMm}
            y2={groundY - 340 * pxPerMm}
            stroke={subColor('PV-PANELS')}
            strokeWidth={isSelected('subsystem', 'PV-PANELS') ? 6.5 : 5}
            strokeLinecap="round"
          />
          <text x="155" y={groundY - 82} fontSize="8.5" fontWeight="800" fill="#0f172a">
            1900 mm PV Slope
          </text>
        </g>

        {/* Side LiDAR Concrete Plinth (600×200) + LiDAR Unit (446 mm) */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'footing', id: 'LDR-PAD' })}
        >
          <rect
            x="258"
            y={groundY - 200 * pxPerMm}
            width={600 * pxPerMm}
            height={200 * pxPerMm}
            fill={footingColor('LDR-PAD')}
            stroke="#0f172a"
            strokeWidth="1.3"
          />
          <text x="275" y={groundY + 14} textAnchor="middle" fontSize="8" fontWeight="800" fill="#0f172a">
            600×200 Plinth
          </text>
        </g>
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'LDR-UNIT' })}
        >
          <rect
            x="264"
            y={groundY - (200 + 446) * pxPerMm}
            width="22"
            height={446 * pxPerMm}
            rx={2}
            fill={subColor('LDR-UNIT')}
            stroke="#0f172a"
            strokeWidth="1.2"
          />
          <text x="275" y={groundY - 46} textAnchor="middle" fontSize="8" fontWeight="800" fill="#0f172a">
            446 mm
          </text>
        </g>

        {/* Pitch label */}
        <text x="148" y={groundY + 46} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#64748b">
          1150 mm Row Spacing
        </text>

        {/* === RIGHT: FRONT ELEVATION (4600 mm SPAN + 4 COLUMNS) === */}
        <line x1="395" y1={groundY} x2="735" y2={groundY} stroke="#334155" strokeWidth="1.8" />

        {/* 4600 mm Solar Array Panel Beam */}
        <g
          className={interactive ? 'cursor-pointer' : undefined}
          onClick={() => onSelectTarget?.({ kind: 'subsystem', id: 'PV-PANELS' })}
        >
          <rect
            x="430"
            y={groundY - 1020 * pxPerMm}
            width="268"
            height={620 * pxPerMm}
            rx={2}
            fill={subColor('PV-PANELS')}
            fillOpacity={0.28}
            stroke={subColor('PV-PANELS')}
            strokeWidth="2"
          />
          {[1, 2, 3].map((divider) => (
            <line
              key={divider}
              x1={430 + (268 / 4) * divider}
              y1={groundY - 1020 * pxPerMm}
              x2={430 + (268 / 4) * divider}
              y2={groundY - 400 * pxPerMm}
              stroke={subColor('PV-PANELS')}
              strokeWidth="1.2"
            />
          ))}
          <text x="564" y={groundY - 1020 * pxPerMm - 8} textAnchor="middle" fontSize="9" fontWeight="800" fill="#0369a1">
            4600 mm Array Span (4× Modules)
          </text>
        </g>

        {/* 4 Columns at 1300 mm c/c pitch */}
        {[0, 1, 2, 3].map((col) => {
          const cx = 452 + col * 74.5; // 3 * 74.5 = 223.5 (proportional to 3900mm c/c)
          const fId = `PV-F${col + 5}`;
          return (
            <g key={col}>
              <line
                x1={cx}
                y1={groundY}
                x2={cx}
                y2={groundY - 400 * pxPerMm}
                stroke={subColor('PV-RACK')}
                strokeWidth="3.5"
              />
              <g
                className={interactive ? 'cursor-pointer' : undefined}
                onClick={() => onSelectTarget?.({ kind: 'footing', id: fId })}
              >
                <rect
                  x={cx - 12}
                  y={groundY}
                  width="24"
                  height={300 * pxPerMm}
                  fill={footingColor(fId)}
                  stroke="#0f172a"
                  strokeWidth="1.2"
                />
                <text x={cx} y={groundY + 29} textAnchor="middle" fontSize="8" fontWeight="800" fill="#0f172a">
                  {fId}
                </text>
              </g>
            </g>
          );
        })}

        {/* 1300 mm pitch dimension ticks */}
        <text x="564" y={groundY + 46} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#64748b">
          1300 mm · 1300 mm · 1300 mm (400×400×300 mm Footings, Ø12 Bolts)
        </text>
      </svg>
    </div>
  );
}
