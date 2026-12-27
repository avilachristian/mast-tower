import type {
  ClientRepresentativeSignoff,
  MastProjectState,
} from '@/entities/project/types';
import { SignatureUploadControl } from '@/widgets/report/SignatureUploadControl';

export function ClientRepresentativeSignoffsEditor({
  project,
  submittedBy,
  checkedBy,
  verifiedBy,
  resolvedDefaults,
  showVerified = true,
  onChangeRole,
}: {
  project: MastProjectState;
  submittedBy?: ClientRepresentativeSignoff;
  checkedBy?: ClientRepresentativeSignoff;
  verifiedBy?: ClientRepresentativeSignoff;
  resolvedDefaults: {
    submittedBy: Required<ClientRepresentativeSignoff>;
    checkedBy: Required<ClientRepresentativeSignoff>;
    verifiedBy: Required<ClientRepresentativeSignoff>;
  };
  showVerified?: boolean;
  onChangeRole: (
    role: 'submittedBy' | 'checkedBy' | 'verifiedBy',
    patch: ClientRepresentativeSignoff
  ) => void;
}) {
  const rd = project.reportDetails;
  const roles = [
    {
      key: 'submittedBy' as const,
      title: 'Submitted By (Sub-Contractor)',
      saved: submittedBy,
      resolved: resolvedDefaults.submittedBy,
      fallbackSig:
        rd?.subContractorSignatureUrl || rd?.preparedSignatureUrl || undefined,
    },
    {
      key: 'checkedBy' as const,
      title: 'Checked By (GEDI Representative)',
      saved: checkedBy,
      resolved: resolvedDefaults.checkedBy,
      fallbackSig: rd?.gediSignatureUrl || rd?.checkedSignatureUrl || undefined,
    },
    ...(showVerified
      ? [
          {
            key: 'verifiedBy' as const,
            title: 'Verified & Accepted (PGPC Rep)',
            saved: verifiedBy,
            resolved: resolvedDefaults.verifiedBy,
            fallbackSig:
              rd?.pgpcSignatureUrl || rd?.approvedSignatureUrl || undefined,
          },
        ]
      : []),
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          3-Party Representative Signatories (Sub-Contractor · GEDI · PGPC)
        </h3>
        <p className="text-[11px] text-slate-500 mt-0.5">
          Leave fields blank to inherit project defaults from Project Details, or customize per footing.
        </p>
      </div>
      <div
        className={`p-3.5 grid grid-cols-1 ${
          roles.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'
        } gap-3 text-xs`}
      >
        {roles.map(({ key, title, saved, resolved, fallbackSig }) => (
          <div
            key={key}
            className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2"
          >
            <div className="text-[11px] font-bold uppercase text-slate-700">
              {title}
            </div>
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                Name
              </span>
              <input
                type="text"
                value={saved?.name ?? ''}
                placeholder={resolved.name || 'Representative name'}
                onChange={(e) =>
                  onChangeRole(key, { ...(saved ?? {}), name: e.target.value })
                }
                className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                  Position
                </span>
                <input
                  type="text"
                  value={saved?.position ?? ''}
                  placeholder={resolved.position || 'Position'}
                  onChange={(e) =>
                    onChangeRole(key, {
                      ...(saved ?? {}),
                      position: e.target.value,
                    })
                  }
                  className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                  Date
                </span>
                <input
                  type="date"
                  value={saved?.date ?? ''}
                  onChange={(e) =>
                    onChangeRole(key, { ...(saved ?? {}), date: e.target.value })
                  }
                  className="w-full h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </label>
            </div>
            <SignatureUploadControl
              label="Signature"
              value={saved?.signatureUrl}
              inheritedValue={fallbackSig}
              emptyHint="Inherits project default if unset"
              defaultSignerName={saved?.name || resolved.name}
              onChange={(nextUrl) =>
                onChangeRole(key, { ...(saved ?? {}), signatureUrl: nextUrl })
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}
