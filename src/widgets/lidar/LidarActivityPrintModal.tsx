import type { MastProjectState } from '@/entities/project/types';
import type { LidarSelectionTarget } from '@/shared/state/uiStore';
import { LidarActivitySheet } from './LidarActivitySheet';
import { LidarPrintModalWrapper } from './LidarPrintModalWrapper';

export function LidarActivityPrintModal({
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
      title={`PV LiDAR Station Activity Report — ${target.id}`}
      subtitle={`${projName} · CAD Layout, Work Checklist & Field Notes`}
      documentTitle={`${projName} - LiDAR Activity Report - ${target.id}`}
    >
      <LidarActivitySheet project={project} target={target} />
    </LidarPrintModalWrapper>
  );
}
