import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, IdCard, Info, Trash2, Upload, UserPlus, X } from 'lucide-react';
import { CameraCaptureModal } from '@/shared/ui/CameraCaptureModal';
import { resolveHaulingRateConfig } from '@/entities/project/haulingInventory';
import {
  CIVIL_WORK_POSITIONS,
  MANPOWER_POSITIONS,
} from '@/entities/project/manpowerPayroll';
import type {
  ManpowerCategory,
  ManpowerMember,
  WorkerRole,
} from '@/entities/project/types';
import { canAccess } from '@/shared/api/access';
import { uploadOrStageProjectImage } from '@/shared/lib/imageUpload';
import { useAuthStore } from '@/shared/state/authStore';
import { useFeedbackStore } from '@/shared/state/feedbackStore';
import { useProjectStore } from '@/shared/state/projectStore';

interface ManpowerMemberModalProps {
  open: boolean;
  editingMember: ManpowerMember | null;
  defaultCategory?: ManpowerCategory;
  onClose: () => void;
  onSave: (data: Omit<ManpowerMember, 'id'>, editingId?: string) => void;
}

export function ManpowerMemberModal({
  open,
  editingMember,
  defaultCategory = 'civil_works',
  onClose,
  onSave,
}: ManpowerMemberModalProps) {
  const creditBlockKg = useProjectStore(
    (s) => s.project.haulingRateConfig?.creditBlockKg
  );
  const ratePerBlockPhp = useProjectStore(
    (s) => s.project.haulingRateConfig?.ratePerBlockPhp
  );
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const existingRoster = useProjectStore((s) => s.project.manpowerRoster);
  const authUser = useAuthStore((s) => s.user);
  const canViewPayroll = !authUser || canAccess(authUser, 'payroll');
  const rateConfig = resolveHaulingRateConfig({
    creditBlockKg,
    ratePerBlockPhp,
  });
  const [category, setCategory] = useState<ManpowerCategory>(defaultCategory);
  const [name, setName] = useState('');
  const [position, setPosition] = useState<WorkerRole>('Laborer');
  const [dailyRate, setDailyRate] = useState('500');
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [employeeIdNo, setEmployeeIdNo] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [idIssuedDate, setIdIssuedDate] = useState('');
  const [idExpirationDate, setIdExpirationDate] = useState('');
  const [bloodType, setBloodType] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [address, setAddress] = useState('');
  const [customBackNotes, setCustomBackNotes] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingMember) {
      setCategory(editingMember.category);
      setName(editingMember.name);
      setPosition(editingMember.position);
      setDailyRate(
        editingMember.category === 'civil_works'
          ? String(editingMember.dailyRatePhp ?? 0)
          : '0'
      );
      setActive(editingMember.active);
      setNotes(editingMember.notes ?? '');
      setEmployeeIdNo(editingMember.employeeIdNo ?? '');
      setPhotoDataUrl(editingMember.photoDataUrl ?? '');
      setIdIssuedDate(editingMember.idIssuedDate ?? '');
      setIdExpirationDate(editingMember.idExpirationDate ?? '');
      setBloodType(editingMember.bloodType ?? '');
      setEmergencyContactName(editingMember.emergencyContactName ?? '');
      setEmergencyContactPhone(editingMember.emergencyContactPhone ?? '');
      setAddress(editingMember.address ?? '');
      setCustomBackNotes(editingMember.customBackNotes ?? '');
    } else {
      setCategory(defaultCategory);
      setName('');
      setPosition(defaultCategory === 'hauler' ? 'Horse Hauler' : 'Laborer');
      setDailyRate(defaultCategory === 'hauler' ? '0' : '500');
      setActive(true);
      setNotes('');
      setEmployeeIdNo('');
      setPhotoDataUrl('');
      setIdIssuedDate('');
      setIdExpirationDate('');
      setBloodType('');
      setEmergencyContactName('');
      setEmergencyContactPhone('');
      setAddress('');
      setCustomBackNotes('');
    }
  }, [open, editingMember, defaultCategory]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const handleCategorySwitch = (nextCat: ManpowerCategory) => {
    setCategory(nextCat);
    if (nextCat === 'hauler') {
      setPosition('Horse Hauler');
      setDailyRate('0');
    } else {
      if (position === 'Horse Hauler') {
        setPosition(CIVIL_WORK_POSITIONS[CIVIL_WORK_POSITIONS.length - 2] ?? 'Laborer');
      }
      if (!Number(dailyRate)) {
        setDailyRate('500');
      }
    }
  };

  const handlePositionChange = (nextPos: WorkerRole) => {
    setPosition(nextPos);
    if (nextPos === 'Horse Hauler') {
      setCategory('hauler');
      setDailyRate('0');
    } else if (category === 'hauler') {
      setCategory('civil_works');
      if (!Number(dailyRate)) {
        setDailyRate('500');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const finalCat: ManpowerCategory =
      position === 'Horse Hauler' ? 'hauler' : category;
    const trimmedKey = trimmedName.toLowerCase();
    if (
      finalCat === 'hauler' &&
      (existingRoster ?? []).some(
        (m) =>
          m.id !== editingMember?.id &&
          m.category === 'hauler' &&
          m.name.trim().toLowerCase() === trimmedKey
      )
    ) {
      useFeedbackStore.getState().pushToast({
        tone: 'warning',
        message: `A hauler named "${trimmedName}" already exists. Use a distinct hauler name.`,
      });
      return;
    }
    onSave(
      {
        name: trimmedName,
        category: finalCat,
        position: finalCat === 'hauler' ? 'Horse Hauler' : position,
        dailyRatePhp:
          finalCat === 'hauler'
            ? 0
            : canViewPayroll
              ? Math.max(0, Number(dailyRate) || 0)
              : editingMember?.dailyRatePhp ?? 0,
        active,
        notes: notes.trim() || undefined,
        employeeIdNo: employeeIdNo.trim() || undefined,
        photoDataUrl: photoDataUrl.trim() || undefined,
        idIssuedDate: idIssuedDate.trim() || undefined,
        idExpirationDate: idExpirationDate.trim() || undefined,
        bloodType: bloodType.trim() || undefined,
        emergencyContactName: emergencyContactName.trim() || undefined,
        emergencyContactPhone: emergencyContactPhone.trim() || undefined,
        address: address.trim() || undefined,
        customBackNotes: customBackNotes.trim() || undefined,
      },
      editingMember?.id
    );
    onClose();
  };

  const processPhotoFile = async (file: File) => {
    setUploadingPhoto(true);
    try {
      const res = await uploadOrStageProjectImage({
        file,
        projectId: activeProjectId || 'default',
        category: 'manpower',
        maxDimension: 480,
        quality: 0.85,
      });
      if (res?.url) {
        setPhotoDataUrl(res.url);
      }
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processPhotoFile(file);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 print:hidden bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manpower-member-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="manpower-member-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                {editingMember ? 'Edit Manpower Member' : 'Add Worker or Hauler'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {category === 'hauler'
                  ? `Individual hauler paid per ${rateConfig.creditBlockKg} kg block`
                  : 'Civil works crew paid by daily rate'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 space-y-3.5 text-xs overflow-y-auto flex-1"
        >
          {/* Category Toggle */}
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Manpower Type
            </label>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => handleCategorySwitch('civil_works')}
                className={`min-h-9 rounded-md text-xs font-bold transition cursor-pointer ${
                  category === 'civil_works'
                    ? 'bg-white text-sky-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Civil Works Worker
              </button>
              <button
                type="button"
                onClick={() => handleCategorySwitch('hauler')}
                className={`min-h-9 rounded-md text-xs font-bold transition cursor-pointer ${
                  category === 'hauler'
                    ? 'bg-white text-amber-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Individual Hauler
              </button>
            </div>
          </div>

          {/* Full Name */}
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                category === 'hauler'
                  ? 'e.g. Juan Dela Cruz'
                  : 'e.g. Roberto Santos'
              }
              required
              autoFocus
              className="w-full min-h-10 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* Position Dropdown (identical options to Daily Log) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Position
              </label>
              <select
                value={position}
                onChange={(e) => handlePositionChange(e.target.value as WorkerRole)}
                className="w-full min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
              >
                {MANPOWER_POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>

            {category === 'civil_works' ? (
              canViewPayroll ? (
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Daily Rate (₱ / Day)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={dailyRate}
                    onChange={(e) => setDailyRate(e.target.value)}
                    required
                    className="w-full min-h-10 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Pay Structure
                  </label>
                  <div className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 flex items-center">
                    Civil Works Crew (Rate restricted to Payroll)
                  </div>
                </div>
              )
            ) : canViewPayroll ? (
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Pay Structure
                </label>
                <div className="min-h-10 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    ₱{rateConfig.ratePerBlockPhp.toLocaleString()} per{' '}
                    {rateConfig.creditBlockKg} kg
                  </span>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Pay Structure
                </label>
                <div className="min-h-10 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 flex items-center">
                  Individual Hauler (Per-weight tally)
                </div>
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
              Notes / Remarks (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contact no., assignment, or notes..."
              className="w-full min-h-9 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* ID Card Profile Details */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
              <IdCard className="w-3.5 h-3.5 text-sky-700" />
              <span>ID Card Profile (Optional / Printable)</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-16 h-20 rounded-md border border-slate-300 bg-white overflow-hidden flex items-center justify-center shrink-0">
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt={name || 'Worker profile'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Camera className="w-5 h-5 text-slate-300" />
                )}
              </div>
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCameraModalOpen(true)}
                    disabled={uploadingPhoto}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-sky-300 bg-sky-50 hover:bg-sky-100 text-[11px] font-semibold text-sky-800 cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Take Photo</span>
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPhoto ? 'Processing...' : photoDataUrl ? 'Replace File' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handlePhotoFileChange}
                      disabled={uploadingPhoto}
                      className="hidden"
                    />
                  </label>
                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl('')}
                      aria-label="Remove profile photo"
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-rose-200 bg-rose-50 text-[11px] font-semibold text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>
                <div>
                  <input
                    type="text"
                    value={employeeIdNo}
                    onChange={(e) => setEmployeeIdNo(e.target.value)}
                    placeholder="Employee ID No. (e.g. GSL-001 — auto if blank)"
                    className="w-full min-h-8 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-mono text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="block">
                <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Issued Date
                </span>
                <input
                  type="date"
                  value={idIssuedDate}
                  onChange={(e) => setIdIssuedDate(e.target.value)}
                  className="w-full min-h-8 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                />
              </label>
              <label className="block">
                <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Expiration Date
                </span>
                <input
                  type="date"
                  value={idExpirationDate}
                  onChange={(e) => setIdExpirationDate(e.target.value)}
                  className="w-full min-h-8 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                />
              </label>
              <label className="block">
                <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Blood Type
                </span>
                <input
                  type="text"
                  value={bloodType}
                  onChange={(e) => setBloodType(e.target.value)}
                  placeholder="e.g. O+"
                  className="w-full min-h-8 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="Emergency contact person"
                className="w-full min-h-8 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
              />
              <input
                type="text"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder="Emergency contact phone"
                className="w-full min-h-8 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
              />
            </div>

            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Home / permanent address (for card back)"
              className="w-full min-h-8 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
            />

            <input
              type="text"
              value={customBackNotes}
              onChange={(e) => setCustomBackNotes(e.target.value)}
              placeholder="Optional individual back-card note / PPE clearance"
              className="w-full min-h-8 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
            />
          </div>

          {/* Active toggle */}
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="w-4 h-4 rounded accent-sky-600"
            />
            <span className="text-xs font-semibold text-slate-800">
              Active on site (shown in Attendance &amp; Hauling chips)
            </span>
          </label>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-9 px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="min-h-9 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              {editingMember ? 'Save Changes' : 'Add to Roster'}
            </button>
          </div>
        </form>
      </div>
      <CameraCaptureModal
        open={cameraModalOpen}
        title="Capture ID Profile Photo"
        subtitle="Center face inside the dashed frame for ID badge portrait"
        aspectMode="portrait"
        defaultFacingMode="user"
        fileNamePrefix="worker-id-portrait"
        onClose={() => setCameraModalOpen(false)}
        onCapture={processPhotoFile}
      />
    </div>,
    document.body
  );
}
