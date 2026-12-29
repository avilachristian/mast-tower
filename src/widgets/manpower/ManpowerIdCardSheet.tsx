import { ShieldCheck, User } from 'lucide-react';
import {
  buildQrMatrixSvgData,
  buildWorkerVerifyUrl,
  computeDuplexCardChunks,
  DEFAULT_BACK_BRIEF_DETAILS,
  DEFAULT_BACK_HEADER_TITLE,
  isWorkerIdExpired,
  resolveIdCardDimensionsMm,
  resolveManpowerIdLogoUrl,
  resolveMemberEmployeeId,
  resolveMemberExpirationDate,
  resolveMemberIssuedDate,
} from '@/entities/project/manpowerIdCard';
import type {
  IdCardPrintLayout,
  IdCardSizePreset,
  ManpowerIdCardConfig,
  ManpowerMember,
  MastProjectState,
} from '@/entities/project/types';
import { resolveReportLogos } from '@/shared/assets/defaultLogos';
import { todayLocalIso } from '@/shared/lib/dateUtils';

export interface ResolvedIdCardRenderProps {
  member: ManpowerMember;
  employeeIdNo: string;
  issuedDate: string;
  expirationDate: string;
  expired: boolean;
  verifyUrl: string;
  qr: ReturnType<typeof buildQrMatrixSvgData>;
}

function CardQrSvg({
  qr,
  sizePx,
}: {
  qr: ReturnType<typeof buildQrMatrixSvgData>;
  sizePx: number;
}) {
  return (
    <svg
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      width={sizePx}
      height={sizePx}
      shapeRendering="crispEdges"
      className="bg-white border border-slate-300 shrink-0"
      aria-hidden="true"
    >
      <rect width={qr.size} height={qr.size} fill="#ffffff" />
      {qr.rects.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={1}
          height={1}
          fill="#0f172a"
        />
      ))}
    </svg>
  );
}

function WorkerIdCardFront({
  item,
  widthMm,
  heightMm,
  orientation,
  companyName,
  companyTagline,
  projectName,
  logoUrl,
  accentColor,
  showProjectName,
  roundedCorners,
}: {
  item: ResolvedIdCardRenderProps;
  widthMm: number;
  heightMm: number;
  orientation: 'landscape' | 'portrait';
  companyName: string;
  companyTagline: string;
  projectName: string;
  logoUrl: string;
  accentColor: string;
  showProjectName: boolean;
  roundedCorners: boolean;
}) {
  const { member, employeeIdNo, issuedDate, expirationDate, expired, qr } = item;
  const isCompactPortrait = orientation === 'portrait';
  const qrSizePx = isCompactPortrait
    ? widthMm < 58
      ? 54
      : 64
    : heightMm < 58
      ? 52
      : 62;
  const cardRadiusClass = roundedCorners ? 'rounded-[2.5mm]' : 'rounded-none';

  return (
    <div
      style={{
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        boxSizing: 'border-box',
      }}
      className={`bg-white text-slate-900 border border-slate-400 ${cardRadiusClass} overflow-hidden flex flex-col justify-between relative select-none shadow-2xs print:shadow-none`}
    >
      {/* Top Brand Band */}
      <div
        style={{ backgroundColor: accentColor }}
        className={`text-white shrink-0 ${
          isCompactPortrait
            ? 'px-[2.6mm] py-[1.6mm] flex items-center justify-center gap-[1.8mm]'
            : 'px-[3mm] py-[1.8mm] flex items-center justify-between gap-[2mm]'
        }`}
      >
        <div
          className={`flex items-center gap-[1.8mm] min-w-0 ${
            isCompactPortrait ? 'justify-center w-full' : ''
          }`}
        >
          {logoUrl && (
            <img
              src={logoUrl}
              alt={companyName}
              className={`w-auto object-contain shrink-0 ${
                isCompactPortrait
                  ? 'h-[6mm] max-w-[13mm]'
                  : 'h-[6.8mm] max-w-[16mm]'
              }`}
            />
          )}
          <div className="min-w-0 leading-tight">
            <div
              className={`font-extrabold uppercase tracking-wide ${
                isCompactPortrait
                  ? 'text-[6.8pt] leading-[1.15] break-words'
                  : 'text-[8.5pt] truncate'
              }`}
            >
              {companyName}
            </div>
            {companyTagline && (
              <div
                className={`font-mono uppercase tracking-widest opacity-85 ${
                  isCompactPortrait
                    ? 'text-[5pt] leading-tight break-words'
                    : 'text-[5.5pt] truncate'
                }`}
              >
                {companyTagline}
              </div>
            )}
          </div>
        </div>
        {!isCompactPortrait && (
          <div className="text-right shrink-0">
            <div className="text-[5.5pt] font-mono uppercase opacity-75">ID NO.</div>
            <div className="text-[7.5pt] font-mono font-bold tracking-tight">
              {employeeIdNo}
            </div>
          </div>
        )}
      </div>

      {/* Main Front Body */}
      {isCompactPortrait ? (
        <div className="flex-1 px-[2.8mm] py-[1.8mm] flex flex-col items-center justify-between text-center min-h-0 gap-[1mm]">
          <div className="w-[21mm] h-[24mm] border border-slate-300 bg-slate-100 rounded-[1.5mm] overflow-hidden flex items-center justify-center shrink-0">
            {member.photoDataUrl ? (
              <img
                src={member.photoDataUrl}
                alt={member.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-8 h-8 text-slate-400" />
            )}
          </div>

          <div className="w-full space-y-[0.7mm] px-0.5 min-w-0">
            <div className="text-[9.5pt] font-extrabold text-slate-950 leading-tight break-words">
              {member.name}
            </div>
            <div>
              <span
                style={{ color: accentColor, borderColor: `${accentColor}40` }}
                className="inline-block px-[2mm] py-[0.35mm] border bg-slate-50 text-[6.8pt] font-mono font-bold uppercase tracking-wider rounded-[1mm]"
              >
                {member.position}
              </span>
            </div>
            <div
              data-testid="portrait-id-number"
              className="text-[6.8pt] font-mono font-bold text-slate-800 tracking-wide"
            >
              ID NO. {employeeIdNo}
            </div>
            {showProjectName && projectName && (
              <div className="text-[5.8pt] text-slate-600 leading-tight break-words">
                {projectName}
              </div>
            )}
          </div>

          <div className="w-full flex items-center justify-between gap-[2mm] pt-[1mm] border-t border-slate-200 shrink-0">
            <div className="text-left text-[5.8pt] leading-snug text-slate-600 min-w-0">
              {issuedDate && (
                <div>
                  Issued: <strong className="text-slate-900">{issuedDate}</strong>
                </div>
              )}
              <div>
                Valid Thru:{' '}
                <strong className={expired ? 'text-rose-700' : 'text-slate-900'}>
                  {expirationDate || 'Ongoing'}
                </strong>
              </div>
              <div className="text-[5.2pt] font-mono text-slate-500 uppercase mt-[0.4mm]">
                Scan QR to verify
              </div>
            </div>
            <CardQrSvg qr={qr} sizePx={qrSizePx} />
          </div>
        </div>
      ) : (
        <div className="flex-1 px-[3mm] py-[2.2mm] flex items-center gap-[2.8mm] min-h-0">
          {/* Portrait Photo */}
          <div className="w-[21mm] h-[26mm] border border-slate-300 bg-slate-100 rounded-[1.5mm] overflow-hidden flex items-center justify-center shrink-0">
            {member.photoDataUrl ? (
              <img
                src={member.photoDataUrl}
                alt={member.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-8 h-8 text-slate-400" />
            )}
          </div>

          {/* Identity Info */}
          <div className="flex-1 min-w-0 flex flex-col justify-between h-full py-[0.4mm]">
            <div className="space-y-[0.8mm]">
              <div className="text-[5.8pt] font-mono uppercase tracking-wider text-slate-500">
                Authorized Field Personnel
              </div>
              <div className="text-[10pt] font-extrabold text-slate-950 leading-tight line-clamp-2">
                {member.name}
              </div>
              <div>
                <span
                  style={{ color: accentColor, borderColor: `${accentColor}45` }}
                  className="inline-block px-[1.8mm] py-[0.4mm] border bg-slate-50 text-[6.8pt] font-mono font-bold uppercase tracking-wider rounded-[1mm]"
                >
                  {member.position}
                </span>
              </div>
            </div>

            <div className="text-[6pt] text-slate-600 leading-snug space-y-[0.4mm]">
              {showProjectName && projectName && (
                <div className="truncate font-semibold text-slate-800">
                  Site: {projectName}
                </div>
              )}
              <div className="flex flex-wrap gap-x-[2mm]">
                {issuedDate && (
                  <span>
                    Iss: <strong className="text-slate-900">{issuedDate}</strong>
                  </span>
                )}
                <span>
                  Exp:{' '}
                  <strong className={expired ? 'text-rose-700' : 'text-slate-900'}>
                    {expirationDate || 'No Expiry'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Right QR Column */}
          <div className="flex flex-col items-center justify-center gap-[0.8mm] shrink-0">
            <CardQrSvg qr={qr} sizePx={qrSizePx} />
            <span className="text-[5pt] font-mono uppercase tracking-wider text-slate-500">
              Verify / Attend
            </span>
          </div>
        </div>
      )}

      {/* Bottom Accent Strip */}
      <div
        style={{ backgroundColor: accentColor }}
        className="h-[2.2mm] px-[3mm] flex items-center justify-between text-white text-[5.2pt] font-mono uppercase tracking-widest shrink-0"
      >
        <span>{member.active ? 'ACTIVE PERSONNEL' : 'INACTIVE'}</span>
        <span>{expired ? 'EXPIRED' : 'VERIFIED ID'}</span>
      </div>
    </div>
  );
}

function WorkerIdCardBack({
  item,
  widthMm,
  heightMm,
  orientation,
  companyName,
  accentColor,
  config,
  roundedCorners,
}: {
  item: ResolvedIdCardRenderProps;
  widthMm: number;
  heightMm: number;
  orientation: 'landscape' | 'portrait';
  companyName: string;
  accentColor: string;
  config: ManpowerIdCardConfig;
  roundedCorners: boolean;
}) {
  const { member, employeeIdNo, issuedDate, expirationDate, expired } = item;
  const isCompactPortrait = orientation === 'portrait';
  const headerTitle = config.backHeaderTitle?.trim() || DEFAULT_BACK_HEADER_TITLE;
  const briefDetails =
    config.backBriefDetails?.trim() || DEFAULT_BACK_BRIEF_DETAILS;
  const fullBackMessage = `${briefDetails}${member.customBackNotes ? ` (${member.customBackNotes})` : ''}`;
  const showEmergency = config.showEmergencyContact !== false;
  const showBlood = config.showBloodType !== false;
  const showAddress = config.showAddress !== false;
  const cardRadiusClass = roundedCorners ? 'rounded-[2.5mm]' : 'rounded-none';
  const authorizedSignatureUrl = config.backAuthorizedSignatureUrl?.trim() || '';
  const authorizedByName = config.backAuthorizedBy?.trim() || companyName;
  const authorizedTitle =
    config.backAuthorizedTitle?.trim() || 'Authorized Signatory';

  return (
    <div
      style={{
        width: `${widthMm}mm`,
        height: `${heightMm}mm`,
        boxSizing: 'border-box',
      }}
      className={`bg-white text-slate-900 border border-slate-400 ${cardRadiusClass} overflow-hidden flex flex-col justify-between relative select-none shadow-2xs print:shadow-none`}
    >
      {/* Top Strip */}
      <div
        style={{ backgroundColor: accentColor }}
        className={`text-white px-[2.8mm] py-[1.5mm] flex items-center gap-[1.5mm] shrink-0 ${
          isCompactPortrait ? 'justify-center text-center' : 'justify-between'
        }`}
      >
        <div className="flex items-center gap-[1.2mm] min-w-0">
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span
            className={`font-mono font-bold uppercase tracking-wider ${
              isCompactPortrait
                ? 'text-[5.8pt] leading-tight break-words'
                : 'text-[6.5pt] truncate'
            }`}
          >
            {headerTitle}
          </span>
        </div>
        {!isCompactPortrait && (
          <span className="text-[6.5pt] font-mono font-bold shrink-0">
            {employeeIdNo}
          </span>
        )}
      </div>

      {/* Back Body */}
      <div
        className={`flex-1 flex flex-col justify-between min-h-0 text-[6pt] leading-snug ${
          isCompactPortrait
            ? 'px-[2.8mm] py-[1.6mm] gap-[1mm]'
            : 'px-[3mm] py-[1.8mm] gap-[1.2mm]'
        }`}
      >
        {/* Cardholder & Validity Summary */}
        {isCompactPortrait ? (
          <div className="space-y-[0.7mm] border-b border-slate-200 pb-[1mm] shrink-0">
            <div className="flex items-center justify-between gap-[1.5mm]">
              <div className="font-bold text-[7pt] text-slate-950 leading-tight break-words min-w-0">
                {member.name}
              </div>
              <span className="px-[1.2mm] py-[0.2mm] bg-slate-100 border border-slate-300 rounded-[0.6mm] text-[5.4pt] font-mono font-bold text-slate-800 shrink-0">
                {employeeIdNo}
              </span>
            </div>
            <div className="text-[5.6pt] text-slate-700 leading-tight break-words">
              {member.position} · {companyName}
            </div>
            <div className="flex items-center justify-between gap-[1.5mm] pt-[0.2mm]">
              {issuedDate ? (
                <span className="text-[5.3pt] text-slate-600 font-mono">
                  ISS: <strong className="text-slate-900">{issuedDate}</strong>
                </span>
              ) : (
                <span />
              )}
              <span
                className={`px-[1.4mm] py-[0.2mm] rounded-[0.6mm] border text-[5.4pt] font-mono font-bold ${
                  expired
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                }`}
              >
                EXP: {expirationDate || 'N/A'}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-[2mm] border-b border-slate-200 pb-[1mm] shrink-0">
            <div className="min-w-0">
              <div className="font-bold text-[7pt] text-slate-950 truncate">
                {member.name}
              </div>
              <div className="text-[5.8pt] text-slate-600 truncate">
                {member.position} · {companyName}
              </div>
            </div>
            <div className="text-right shrink-0">
              {issuedDate && (
                <div className="text-[5.5pt] text-slate-500 font-mono">
                  ISS: {issuedDate}
                </div>
              )}
              <div
                className={`px-[1.5mm] py-[0.3mm] rounded-[0.8mm] border text-[5.8pt] font-mono font-bold ${
                  expired
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                }`}
              >
                EXP: {expirationDate || 'N/A'}
              </div>
            </div>
          </div>
        )}

        {/* Emergency / Blood / Address Metadata (1 item per row on vertical portrait) */}
        {(showBlood || showEmergency || showAddress) && (
          <div className="grid grid-cols-1 gap-[0.6mm] bg-slate-50 border border-slate-200 rounded-[1mm] px-[2mm] py-[1mm] text-[5.5pt] shrink-0">
            {isCompactPortrait ? (
              <>
                {showEmergency && (
                  <div className="leading-tight break-words">
                    <span className="text-slate-500 font-semibold">Emergency: </span>
                    <strong className="text-slate-900">
                      {member.emergencyContactName || member.emergencyContactPhone
                        ? `${member.emergencyContactName || 'Contact'} ${member.emergencyContactPhone ? `(${member.emergencyContactPhone})` : ''}`
                        : 'On File'}
                    </strong>
                  </div>
                )}
                {showBlood && (
                  <div className="leading-tight">
                    <span className="text-slate-500 font-semibold">Blood Type: </span>
                    <strong className="text-slate-900">
                      {member.bloodType || '—'}
                    </strong>
                  </div>
                )}
                {showAddress && member.address && (
                  <div className="leading-tight break-words text-slate-700">
                    <span className="text-slate-500 font-semibold">Address: </span>
                    {member.address}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-[2mm]">
                  {showEmergency && (
                    <div className="truncate">
                      <span className="text-slate-500 font-semibold">Emergency: </span>
                      <strong className="text-slate-900">
                        {member.emergencyContactName || member.emergencyContactPhone
                          ? `${member.emergencyContactName || 'Contact'} ${member.emergencyContactPhone ? `(${member.emergencyContactPhone})` : ''}`
                          : 'On File'}
                      </strong>
                    </div>
                  )}
                  {showBlood && (
                    <div className="shrink-0">
                      <span className="text-slate-500 font-semibold">Blood: </span>
                      <strong className="text-slate-900">
                        {member.bloodType || '—'}
                      </strong>
                    </div>
                  )}
                </div>
                {showAddress && member.address && (
                  <div className="truncate text-slate-700">
                    <span className="text-slate-500 font-semibold">Address: </span>
                    {member.address}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Brief Details / Policy Notice (no line-clamp truncation) */}
        <div
          className={`flex-1 min-h-0 text-slate-700 whitespace-pre-wrap break-words ${
            isCompactPortrait
              ? fullBackMessage.length > 200
                ? 'text-[4.6pt] leading-[1.16]'
                : 'text-[5pt] leading-[1.2]'
              : fullBackMessage.length > 220
                ? 'text-[4.8pt] leading-[1.18]'
                : 'text-[5.3pt] leading-[1.24]'
          }`}
        >
          {fullBackMessage}
        </div>

        {/* Bottom Signature & Hotline */}
        {isCompactPortrait ? (
          <div className="pt-[1mm] border-t border-slate-200 space-y-[1mm] text-[5.3pt] shrink-0">
            {config.backHotline && (
              <div className="font-mono text-slate-700 text-center break-words">
                Site/HR: <strong>{config.backHotline}</strong>
              </div>
            )}
            <div className="text-center mx-auto max-w-[36mm]">
              {authorizedSignatureUrl ? (
                <div className="h-[5.5mm] flex items-end justify-center border-b border-slate-800 pb-[0.3mm] mb-[0.4mm]">
                  <img
                    src={authorizedSignatureUrl}
                    alt={authorizedByName}
                    className="max-h-[5.2mm] max-w-[34mm] w-auto object-contain"
                  />
                </div>
              ) : (
                <div className="border-b border-slate-800 h-[3.5mm] mb-[0.4mm]" />
              )}
              <div className="font-bold text-slate-900 text-[5.4pt] leading-tight break-words">
                {authorizedByName}
              </div>
              <div className="text-[4.6pt] text-slate-500 uppercase font-mono">
                {authorizedTitle}
              </div>
            </div>
            <div className="text-slate-400 font-mono text-[4.6pt] text-center">
              Non-transferable · Property of {companyName}
            </div>
          </div>
        ) : (
          <div className="flex items-end justify-between gap-[2mm] pt-[0.8mm] border-t border-slate-200 text-[5.5pt] shrink-0">
            <div className="min-w-0">
              {config.backHotline && (
                <div className="font-mono text-slate-700 truncate">
                  Site/HR: <strong>{config.backHotline}</strong>
                </div>
              )}
              <div className="text-slate-400 font-mono text-[5pt]">
                Non-transferable · Property of {companyName}
              </div>
            </div>
            <div className="text-center shrink-0 min-w-[26mm]">
              {authorizedSignatureUrl ? (
                <div className="h-[5mm] flex items-end justify-center border-b border-slate-800 pb-[0.3mm] mb-[0.4mm]">
                  <img
                    src={authorizedSignatureUrl}
                    alt={authorizedByName}
                    className="max-h-[4.8mm] max-w-[26mm] w-auto object-contain"
                  />
                </div>
              ) : (
                <div className="border-b border-slate-800 h-[3mm] mb-[0.4mm]" />
              )}
              <div className="font-bold text-slate-900 text-[5.5pt] leading-none">
                {authorizedByName}
              </div>
              <div className="text-[4.8pt] text-slate-500 uppercase font-mono">
                {authorizedTitle}
              </div>
            </div>
          </div>
        )}
      </div>

      <div
        style={{ backgroundColor: accentColor }}
        className="h-[1.5mm] shrink-0"
      />
    </div>
  );
}

export function ManpowerIdCardSheet({
  project,
  projectId,
  members,
  config,
  sizePreset,
  customWidthMm,
  customHeightMm,
  printLayout = 'duplex_long_edge',
  origin,
}: {
  project: MastProjectState;
  projectId: string;
  members: ManpowerMember[];
  config: ManpowerIdCardConfig;
  sizePreset?: IdCardSizePreset;
  customWidthMm?: number;
  customHeightMm?: number;
  printLayout?: IdCardPrintLayout;
  origin?: string;
}) {
  const fullRoster = project.manpowerRoster ?? members;
  const dims = resolveIdCardDimensionsMm(config, {
    preset: sizePreset,
    widthMm: customWidthMm,
    heightMm: customHeightMm,
  });

  const companyName =
    config.companyName?.trim() ||
    project.reportDetails?.contractor?.trim() ||
    project.contractor ||
    'Company';
  const companyTagline = config.companyTagline?.trim() || '';
  const projectName =
    project.reportDetails?.projectName?.trim() || project.projectName || '';
  const resolvedRawLogo = resolveManpowerIdLogoUrl(project, config);
  const defaultLogos = resolveReportLogos(project.reportDetails?.logos);
  const fallbackSlot =
    config.companyLogoSlot && config.companyLogoSlot !== 'custom'
      ? config.companyLogoSlot
      : 'left';
  const logoUrl =
    resolvedRawLogo ||
    defaultLogos[fallbackSlot]?.dataUrl ||
    defaultLogos.left?.dataUrl ||
    '';
  const accentColor = config.accentColor?.trim() || '#0f172a';
  const showProjectName = config.showProjectName !== false;
  const roundedCorners = config.roundedCorners !== false;
  const todayIso = todayLocalIso();

  const resolvedCards: ResolvedIdCardRenderProps[] = members.map((member) => {
    const rosterIdx = Math.max(
      0,
      fullRoster.findIndex((r) => r.id === member.id)
    );
    const employeeIdNo = resolveMemberEmployeeId(member, rosterIdx, config);
    const issuedDate = resolveMemberIssuedDate(member, config);
    const expirationDate = resolveMemberExpirationDate(member, config);
    const expired = isWorkerIdExpired(expirationDate, todayIso);
    const verifyUrl = buildWorkerVerifyUrl(
      projectId || 'default',
      member.id,
      employeeIdNo,
      origin
    );
    const qr = buildQrMatrixSvgData(verifyUrl);
    return {
      member,
      employeeIdNo,
      issuedDate,
      expirationDate,
      expired,
      verifyUrl,
      qr,
    };
  });

  if (resolvedCards.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-slate-500">
        Select at least one worker or hauler to preview ID cards.
      </div>
    );
  }

  // Columns/rows that safely fit standard A4 printable area (~190mm × 270mm)
  const columns =
    printLayout === 'fold_side_by_side'
      ? 1
      : dims.widthMm <= 90
        ? Math.max(1, Math.min(3, Math.floor(190 / (dims.widthMm + 6))))
        : 1;
  const rowsPerPage =
    printLayout === 'fold_side_by_side'
      ? Math.max(1, Math.floor(265 / (dims.heightMm + 6)))
      : Math.max(1, Math.floor(265 / (dims.heightMm + 6)));

  const renderFront = (item: ResolvedIdCardRenderProps) => (
    <WorkerIdCardFront
      item={item}
      widthMm={dims.widthMm}
      heightMm={dims.heightMm}
      orientation={dims.orientation}
      companyName={companyName}
      companyTagline={companyTagline}
      projectName={projectName}
      logoUrl={logoUrl}
      accentColor={accentColor}
      showProjectName={showProjectName}
      roundedCorners={roundedCorners}
    />
  );

  const renderBack = (item: ResolvedIdCardRenderProps) => (
    <WorkerIdCardBack
      item={item}
      widthMm={dims.widthMm}
      heightMm={dims.heightMm}
      orientation={dims.orientation}
      companyName={companyName}
      accentColor={accentColor}
      config={config}
      roundedCorners={roundedCorners}
    />
  );

  if (printLayout === 'direct_card') {
    return (
      <div className="space-y-4 print:space-y-0">
        {resolvedCards.map((item) => (
          <div key={item.member.id} className="space-y-3 print:space-y-0">
            <div className="flex flex-col items-center print:block print:break-after-page">
              <div className="text-[10px] font-mono uppercase text-slate-400 mb-1 print:hidden">
                Front — {item.member.name} ({item.employeeIdNo})
              </div>
              {renderFront(item)}
            </div>
            <div className="flex flex-col items-center print:block print:break-after-page">
              <div className="text-[10px] font-mono uppercase text-slate-400 mb-1 print:hidden">
                Back — {item.member.name} ({item.employeeIdNo})
              </div>
              {renderBack(item)}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (printLayout === 'fold_side_by_side') {
    return (
      <div className="space-y-5 p-3 print:p-0">
        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 text-center print:hidden">
          Foldable Layout · Print Single-Sided, Cut Along Outer Border, Fold Along Dashed Line &amp; Laminate
        </div>
        <div className="flex flex-col items-center gap-[5mm]">
          {resolvedCards.map((item) => (
            <div
              key={item.member.id}
              className="inline-flex items-stretch border border-dashed border-slate-300 p-[1.5mm] bg-white break-inside-avoid"
            >
              <div>{renderFront(item)}</div>
              <div
                aria-hidden="true"
                className="w-[3mm] flex flex-col items-center justify-center relative"
              >
                <div className="h-full border-l border-dashed border-slate-400" />
              </div>
              <div>{renderBack(item)}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Duplex A4/Letter Pages (Long-Edge mirrored OR Short-Edge straight alignment)
  const duplexPages = computeDuplexCardChunks(
    resolvedCards,
    columns,
    rowsPerPage
  );

  return (
    <div className="space-y-6 p-3 print:p-0">
      {duplexPages.map((page, pageIdx) => {
        const backCells =
          printLayout === 'duplex_long_edge' ? page.backMirrored : page.front;

        return (
          <div key={pageIdx} className="space-y-6 print:space-y-0">
            {/* Page A: Fronts */}
            <div className="space-y-2 print:space-y-0 print:break-after-page">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 text-center print:hidden">
                Sheet {pageIdx + 1} — Front Side ({dims.widthMm} × {dims.heightMm} mm · {columns} col)
              </div>
              <div
                style={{
                  gridTemplateColumns: `repeat(${columns}, ${dims.widthMm}mm)`,
                }}
                className="grid gap-[4mm] justify-center mx-auto"
              >
                {page.front.map((cell, idx) =>
                  cell ? (
                    <div key={`f-${cell.member.id}`} className="break-inside-avoid">
                      {renderFront(cell)}
                    </div>
                  ) : (
                    <div
                      key={`f-empty-${idx}`}
                      style={{
                        width: `${dims.widthMm}mm`,
                        height: `${dims.heightMm}mm`,
                      }}
                    />
                  )
                )}
              </div>
            </div>

            {/* Page B: Auto-Generated Backs (Aligned for Duplex) */}
            <div className="space-y-2 print:space-y-0 print:break-after-page">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 text-center print:hidden">
                Sheet {pageIdx + 1} — Back Side ({printLayout === 'duplex_long_edge' ? 'Mirrored for Long-Edge Duplex' : 'Aligned for Short-Edge Duplex'})
              </div>
              <div
                style={{
                  gridTemplateColumns: `repeat(${columns}, ${dims.widthMm}mm)`,
                }}
                className="grid gap-[4mm] justify-center mx-auto"
              >
                {backCells.map((cell, idx) =>
                  cell ? (
                    <div key={`b-${cell.member.id}`} className="break-inside-avoid">
                      {renderBack(cell)}
                    </div>
                  ) : (
                    <div
                      key={`b-empty-${idx}`}
                      style={{
                        width: `${dims.widthMm}mm`,
                        height: `${dims.heightMm}mm`,
                      }}
                    />
                  )
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
