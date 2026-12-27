import { useState } from 'react';
import {
  Award,
  Camera,
  CheckSquare,
  ClipboardCheck,
  FileCheck2,
  Printer,
} from 'lucide-react';
import { computeClientCloseoutStats } from '@/entities/project/clientCloseout';
import type {
  MastProjectState,
} from '@/entities/project/types';
import { useProjectStore } from '@/shared/state/projectStore';
import {
  useUiStore,
  type ClientCloseoutDocType,
} from '@/shared/state/uiStore';
import {
  CompletionCertificateEditor,
  CompletionReportEditor,
  PatEditor,
  PunchlistEditor,
} from './CloseoutDocumentEditors';
import { ProjectPhotoPickerModal } from './ProjectPhotoPickerModal';
import { SelfCheckEditor } from './SelfCheckEditor';

export function ClientCloseoutWorkspace({
  project,
}: {
  project: MastProjectState;
}) {
  const updateClientCloseout = useProjectStore((s) => s.updateClientCloseout);
  const activeCloseoutDoc = useUiStore((s) => s.activeCloseoutDoc);
  const setActiveCloseoutDoc = useUiStore((s) => s.setActiveCloseoutDoc);
  const setClientCloseoutPrintTarget = useUiStore(
    (s) => s.setClientCloseoutPrintTarget
  );

  const [photoPickerState, setPhotoPickerState] = useState<{
    title: string;
    apply: (picked: {
      photoDataUrl: string;
      photoName?: string;
      description?: string;
    }) => void;
  } | null>(null);

  const stats = computeClientCloseoutStats(project);

  const docTabs: Array<{
    id: ClientCloseoutDocType;
    label: string;
    shortLabel: string;
    badge: string;
    Icon: typeof Camera;
  }> = [
    {
      id: 'self_check',
      label: 'Self-Check Report',
      shortLabel: 'Self-Check',
      badge: `${stats.selfCheckPhotos}/${stats.selfCheckCapacity}`,
      Icon: Camera,
    },
    {
      id: 'punchlist',
      label: 'Punchlist Clearing',
      shortLabel: 'Punchlist',
      badge: `${stats.punchlistItems}`,
      Icon: CheckSquare,
    },
    {
      id: 'completion_report',
      label: 'Completion Report',
      shortLabel: 'Completion',
      badge: `${stats.completionDone}/${stats.completionTotal} · ${stats.completionPhotos}/8`,
      Icon: FileCheck2,
    },
    {
      id: 'completion_certificate',
      label: 'Completion Certificate',
      shortLabel: 'Certificate',
      badge: `${stats.certPhotos}/4`,
      Icon: Award,
    },
    {
      id: 'pat',
      label: 'PAT Civil Work',
      shortLabel: 'PAT',
      badge: stats.patOutcome
        ? stats.patOutcome === 'rejected'
          ? 'Rejected'
          : 'Accepted'
        : 'Pending',
      Icon: ClipboardCheck,
    },
  ];

  const handleOpenPicker = (
    title: string,
    apply: (picked: {
      photoDataUrl: string;
      photoName?: string;
      description?: string;
    }) => void
  ) => {
    setPhotoPickerState({ title, apply });
  };

  return (
    <div className="p-2.5 sm:p-4 max-w-7xl w-full mx-auto space-y-4">
      {/* Closeout Navigation Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Client Closeout &amp; Handover Reports
            </h2>
            <p className="text-xs text-slate-500">
              Self-Check (7 stages), Punchlist Clearing, Civil Work Completion Report &amp; Certificate, and PAT — inherits Project Details &amp; reuses existing project photos
            </p>
          </div>
          <button
            type="button"
            onClick={() => setClientCloseoutPrintTarget(activeCloseoutDoc)}
            className="inline-flex items-center gap-1.5 min-h-9 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs cursor-pointer shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF Current Report</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
          {docTabs.map(({ id, label, shortLabel, badge, Icon }) => {
            const active = activeCloseoutDoc === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveCloseoutDoc(id)}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate hidden sm:inline">{label}</span>
                  <span className="truncate sm:hidden">{shortLabel}</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums shrink-0 ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeCloseoutDoc === 'self_check' && (
        <SelfCheckEditor
          project={project}
          onPatch={(updater) =>
            updateClientCloseout((prev) => ({
              ...prev,
              selfCheck: updater(prev.selfCheck ?? {}),
            }))
          }
          onPickPhoto={handleOpenPicker}
        />
      )}

      {activeCloseoutDoc === 'punchlist' && (
        <PunchlistEditor
          project={project}
          onPatch={(updater) =>
            updateClientCloseout((prev) => ({
              ...prev,
              punchlist: updater(prev.punchlist ?? {}),
            }))
          }
          onPickPhoto={handleOpenPicker}
        />
      )}

      {activeCloseoutDoc === 'completion_report' && (
        <CompletionReportEditor
          project={project}
          onPatch={(updater) =>
            updateClientCloseout((prev) => ({
              ...prev,
              completionReport: updater(prev.completionReport ?? {}),
            }))
          }
          onPickPhoto={handleOpenPicker}
        />
      )}

      {activeCloseoutDoc === 'completion_certificate' && (
        <CompletionCertificateEditor
          project={project}
          onPatch={(updater) =>
            updateClientCloseout((prev) => ({
              ...prev,
              completionCertificate: updater(prev.completionCertificate ?? {}),
            }))
          }
          onPickPhoto={handleOpenPicker}
        />
      )}

      {activeCloseoutDoc === 'pat' && (
        <PatEditor
          project={project}
          onPatch={(updater) =>
            updateClientCloseout((prev) => ({
              ...prev,
              pat: updater(prev.pat ?? {}),
            }))
          }
        />
      )}

      <ProjectPhotoPickerModal
        open={photoPickerState !== null}
        project={project}
        title={photoPickerState?.title}
        onSelect={(picked) => {
          photoPickerState?.apply({
            photoDataUrl: picked.photoDataUrl,
            photoName: picked.photoName,
            description: picked.description,
          });
        }}
        onClose={() => setPhotoPickerState(null)}
      />
    </div>
  );
}
