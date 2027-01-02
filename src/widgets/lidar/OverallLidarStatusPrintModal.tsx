import { useMemo, useState } from 'react';
import { Calendar, RotateCcw } from 'lucide-react';
import { projectStateAsOfDate } from '@/entities/project/diagramDateTrace';
import type { MastProjectState } from '@/entities/project/types';
import { LidarPrintModalWrapper } from './LidarPrintModalWrapper';
import { OverallLidarStatusSheet } from './OverallLidarStatusSheet';

export function OverallLidarStatusPrintModal({
  open,
  onClose,
  project,
  clientSafe = false,
}: {
  open: boolean;
  onClose: () => void;
  project: MastProjectState;
  clientSafe?: boolean;
}) {
  const [diagramAsOfDate, setDiagramAsOfDate] = useState('');
  const tracedProject = useMemo(
    () => (diagramAsOfDate ? projectStateAsOfDate(project, diagramAsOfDate) : project),
    [project, diagramAsOfDate]
  );

  const projName = project.reportDetails?.projectName?.trim() || project.projectName;
  return (
    <LidarPrintModalWrapper
      open={open}
      onClose={onClose}
      project={project}
      clientSafe={clientSafe}
      title="Overall PV LiDAR Station Status Report"
      subtitle={`${projName} · 6000×4000 mm Enclosure, 8 PV Footings, LiDAR Plinth & PV Array${diagramAsOfDate ? ` · Diagram As of ${diagramAsOfDate}` : ''}`}
      titleExtra={
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs">
          <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <label
            htmlFor="overall-lidar-as-of-date"
            className="font-semibold text-slate-600 whitespace-nowrap"
          >
            As-Of:
          </label>
          <input
            id="overall-lidar-as-of-date"
            type="date"
            value={diagramAsOfDate}
            onChange={(e) => setDiagramAsOfDate(e.target.value)}
            className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none"
            title="Optional historical snapshot date for diagrams and progress"
          />
          {diagramAsOfDate && (
            <button
              type="button"
              onClick={() => setDiagramAsOfDate('')}
              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 cursor-pointer"
              title="Reset to live current status"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Live</span>
            </button>
          )}
        </div>
      }
      documentTitle={`${projName} - Overall PV LiDAR Station Status Report`}
    >
      <OverallLidarStatusSheet project={tracedProject} />
    </LidarPrintModalWrapper>
  );
}
