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
  const projName = project.reportDetails?.projectName?.trim() || project.projectName;
  return (
    <LidarPrintModalWrapper
      open={open}
      onClose={onClose}
      project={project}
      clientSafe={clientSafe}
      title="Overall PV LiDAR Station Status Report"
      subtitle={`${projName} · 6000×4000 mm Enclosure, 8 PV Footings, LiDAR Plinth & PV Array`}
      documentTitle={`${projName} - Overall PV LiDAR Station Status Report`}
    >
      <OverallLidarStatusSheet project={project} />
    </LidarPrintModalWrapper>
  );
}
