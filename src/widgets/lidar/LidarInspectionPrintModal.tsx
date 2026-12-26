import type { MastProjectState } from '@/entities/project/types';
import type { LidarSelectionTarget } from '@/shared/state/uiStore';
import { LidarInspectionSheet } from './LidarInspectionSheet';
import { LidarPrintModalWrapper } from './LidarPrintModalWrapper';

export function LidarInspectionPrintModal({
  open,
  onClose,
  project,
  target,
}: {
  open: boolean;
  onClose: () => void;
  project: MastProjectState;
  target: LidarSelectionTarget;
}) {
  const projName = project.reportDetails?.projectName?.trim() || project.projectName;
  return (
    <LidarPrintModalWrapper
      open={open}
      onClose={onClose}
      project={project}
      title={`PV LiDAR Station Inspection Report — ${target.id}`}
      subtitle={`${projName} · QA/QC Checklist, Measurements & Verification`}
      documentTitle={`${projName} - LiDAR Inspection Report - ${target.id}`}
    >
      <LidarInspectionSheet project={project} target={target} />
    </LidarPrintModalWrapper>
  );
}
