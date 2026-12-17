import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Lock,
  LogIn,
  Settings,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  PHONE_PATTERN,
  approveTeacherRequest,
  checkStaffAccess,
  deleteAttendanceRecord,
  requestTeacherAccess,
  revokeTeacherAccess,
  saveAssemblyConfig,
  submitAttendance,
  subscribeAttendances,
  subscribeTeacherDirectory,
  updateAttendanceRecord,
  type StaffAccessStatus,
} from '../services/attendanceService';
import type {
  AssemblyConfig,
  AttendanceRecord,
  AttendeeType,
  SchoolClass,
  SchoolRoster,
  Student,
  TeacherAccess,
  TeacherRequest,
} from '../types/attendance';

interface TeacherRecapDashboardProps {
  roster: SchoolRoster;
  assembly: AssemblyConfig;
  onAssemblyUpdated: (updated: AssemblyConfig) => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
}

type StatusFilter = 'all' | 'present' | 'absent' | 'mama' | 'papa' | 'diwakilkan';

interface MergedStudentRow {
  classItem: SchoolClass;
  student: Student;
  record?: AttendanceRecord;
}

export const TeacherRecapDashboard: React.FC<TeacherRecapDashboardProps> = ({
  roster,
  assembly,
  onAssemblyUpdated,
  user,
  authReady,
  onSignIn,
}) => {
  const [staffStatus, setStaffStatus] = useState<StaffAccessStatus | null>(null);
  const [checkingAccess, setCheckingAccess] = useState<boolean>(false);
  const [requestSubmitting, setRequestSubmitting] = useState<boolean>(false);
  const [accessNotice, setAccessNotice] = useState<string>('');

  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [loadingAttendances, setLoadingAttendances] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string>('');

  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Teacher / Admin Management Panels
  const [showSettingsPanel, setShowSettingsPanel] = useState<boolean>(false);
  const [assemblyForm, setAssemblyForm] = useState({
    title: assembly.title,
    dateLabel: assembly.dateLabel,
    location: assembly.location,
    isOpen: assembly.isOpen,
  });
  const [savingAssembly, setSavingAssembly] = useState<boolean>(false);
  const [assemblyFeedback, setAssemblyFeedback] = useState<string>('');

  const [teachers, setTeachers] = useState<TeacherAccess[]>([]);
  const [teacherRequests, setTeacherRequests] = useState<TeacherRequest[]>([]);

  // Manual check-in / edit modal state
  const [editingRow, setEditingRow] = useState<MergedStudentRow | null>(null);
  const [editAttendeeType, setEditAttendeeType] = useState<AttendeeType>('mama');
  const [editAttendeeName, setEditAttendeeName] = useState<string>('');
  const [editPhoneNumber, setEditPhoneNumber] = useState<string>('');
  const [editRepRelation, setEditRepRelation] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [editError, setEditError] = useState<string>('');

  useEffect(() => {
    setAssemblyForm({
      title: assembly.title,
      dateLabel: assembly.dateLabel,
      location: assembly.location,
      isOpen: assembly.isOpen,
    });
  }, [assembly]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setStaffStatus(null);
      setAttendances([]);
      return;
    }

    let cancelled = false;
    setCheckingAccess(true);
    setDataError('');

    checkStaffAccess(user)
      .then((status) => {
        if (!cancelled) {
          setStaffStatus(status);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDataError(err instanceof Error ? err.message : 'Gagal memeriksa akses guru.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingAccess(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const isStaff = Boolean(staffStatus?.isAdmin || staffStatus?.isTeacher);
  const isAdmin = Boolean(staffStatus?.isAdmin);

  useEffect(() => {
    if (!authReady || !user || !isStaff) {
      setAttendances([]);
      return;
    }

    setLoadingAttendances(true);
    setDataError('');
    const unsubscribe = subscribeAttendances(
      assembly.id,
      (records) => {
        setAttendances(records);
        setLoadingAttendances(false);
      },
      (err) => {
        setDataError(err.message);
        setLoadingAttendances(false);
      }
    );

    return unsubscribe;
  }, [authReady, user, isStaff, assembly.id]);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setTeachers([]);
      setTeacherRequests([]);
      return;
    }

    const unsubscribe = subscribeTeacherDirectory(
      setTeachers,
      setTeacherRequests,
      (err) => setDataError(err.message)
    );

    return unsubscribe;
  }, [authReady, user, isAdmin]);

  const attendanceByStudentId = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of attendances) {
      map.set(rec.studentId, rec);
    }
    return map;
  }, [attendances]);

  const allMergedRows: MergedStudentRow[] = useMemo(() => {
    const rows: MergedStudentRow[] = [];
    const sortedClasses = [...roster.classes].sort((a, b) => {
      const levelA = Number.parseInt(a.level.match(/\d+/)?.[0] || '0', 10);
      const levelB = Number.parseInt(b.level.match(/\d+/)?.[0] || '0', 10);
      if (levelA !== levelB) return levelA - levelB;
      return (a.rombel || a.name).localeCompare(b.rombel || b.name, 'id');
    });
    for (const cls of sortedClasses) {
      const sortedStudents = [...cls.students].sort((a, b) =>
        (a.fullName || a.name).localeCompare(b.fullName || b.name, 'id', {
          sensitivity: 'base',
        })
      );
      for (const student of sortedStudents) {
        rows.push({
          classItem: cls,
          student,
          record: attendanceByStudentId.get(student.id),
        });
      }
    }
    return rows;
  }, [roster.classes, attendanceByStudentId]);

  const summary = useMemo(() => {
    const totalStudents = allMergedRows.length;
    let mama = 0;
    let papa = 0;
    let diwakilkan = 0;
    for (const row of allMergedRows) {
      if (!row.record) continue;
      if (row.record.attendeeType === 'mama') mama += 1;
      else if (row.record.attendeeType === 'papa') papa += 1;
      else if (row.record.attendeeType === 'diwakilkan') diwakilkan += 1;
    }
    const present = mama + papa + diwakilkan;
    const absent = Math.max(0, totalStudents - present);
    const rate = totalStudents > 0 ? Math.round((present / totalStudents) * 100) : 0;
    return { totalStudents, present, absent, mama, papa, diwakilkan, rate };
  }, [allMergedRows]);

  const classSummaries = useMemo(() => {
    const sortedClasses = [...roster.classes].sort((a, b) => {
      const levelA = Number.parseInt(a.level.match(/\d+/)?.[0] || '0', 10);
      const levelB = Number.parseInt(b.level.match(/\d+/)?.[0] || '0', 10);
      if (levelA !== levelB) return levelA - levelB;
      return (a.rombel || a.name).localeCompare(b.rombel || b.name, 'id');
    });
    return sortedClasses.map((cls) => {
      let mama = 0;
      let papa = 0;
      let diwakilkan = 0;
      for (const s of cls.students) {
        const rec = attendanceByStudentId.get(s.id);
        if (!rec) continue;
        if (rec.attendeeType === 'mama') mama += 1;
        else if (rec.attendeeType === 'papa') papa += 1;
        else if (rec.attendeeType === 'diwakilkan') diwakilkan += 1;
      }
      const total = cls.students.length;
      const present = mama + papa + diwakilkan;
      const rate = total > 0 ? Math.round((present / total) * 100) : 0;
      return {
        cls,
        total,
        present,
        absent: total - present,
        mama,
        papa,
        diwakilkan,
        rate,
      };
    });
  }, [roster.classes, attendanceByStudentId]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allMergedRows.filter((row) => {
      if (selectedClassFilter !== 'all' && row.classItem.id !== selectedClassFilter) {
        return false;
      }

      if (statusFilter === 'present' && !row.record) return false;
      if (statusFilter === 'absent' && row.record) return false;
      if (
        (statusFilter === 'mama' ||
          statusFilter === 'papa' ||
          statusFilter === 'diwakilkan') &&
        row.record?.attendeeType !== statusFilter
      ) {
        return false;
      }

      if (q) {
        const matchesStudent =
          (row.student.fullName || row.student.name).toLowerCase().includes(q) ||
          row.student.nis.toLowerCase().includes(q) ||
          (row.student.nisn || '').toLowerCase().includes(q) ||
          (row.student.parentName || '').toLowerCase().includes(q) ||
          row.classItem.name.toLowerCase().includes(q);
        const matchesAttendee =
          row.record?.attendeeName.toLowerCase().includes(q) ||
          row.record?.phoneNumber.toLowerCase().includes(q) ||
          row.record?.representativeRelation.toLowerCase().includes(q);
        if (!matchesStudent && !matchesAttendee) return false;
      }

      return true;
    });
  }, [allMergedRows, selectedClassFilter, statusFilter, searchTerm]);

  const handleRequestAccess = async () => {
    if (!user) return;
    setRequestSubmitting(true);
    setAccessNotice('');
    try {
      await requestTeacherAccess(user);
      setStaffStatus((prev) =>
        prev
          ? { ...prev, hasPendingRequest: true }
          : { isAdmin: false, isTeacher: false, hasPendingRequest: true }
      );
      setAccessNotice('Permintaan akses guru berhasil dikirim ke admin sekolah.');
    } catch (err) {
      setAccessNotice(err instanceof Error ? err.message : 'Gagal mengirim permintaan.');
    } finally {
      setRequestSubmitting(false);
    }
  };

  const handleSaveAssembly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setSavingAssembly(true);
    setAssemblyFeedback('');
    try {
      await saveAssemblyConfig(assembly.id, assemblyForm, user.uid);
      onAssemblyUpdated({
        ...assembly,
        ...assemblyForm,
        updatedAt: new Date(),
        updatedBy: user.uid,
      });
      setAssemblyFeedback('Pengaturan Assembly berhasil disimpan.');
    } catch (err) {
      setAssemblyFeedback(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingAssembly(false);
    }
  };

  const openEditModal = (row: MergedStudentRow) => {
    const initialType: AttendeeType = row.record?.attendeeType ?? 'mama';
    setEditingRow(row);
    setEditAttendeeType(initialType);
    if (row.record) {
      setEditAttendeeName(row.record.attendeeName);
      setEditPhoneNumber(row.record.phoneNumber);
      setEditRepRelation(row.record.representativeRelation);
      setEditNotes(row.record.notes);
    } else {
      setEditAttendeeName(
        initialType === 'mama' ? row.student.mamaName || '' : row.student.papaName || ''
      );
      setEditPhoneNumber(
        initialType === 'mama'
          ? row.student.mamaPhone || row.student.papaPhone || ''
          : row.student.papaPhone || row.student.mamaPhone || ''
      );
      setEditRepRelation('');
      setEditNotes('');
    }
    setEditError('');
  };

  const handleSwitchEditType = (type: AttendeeType) => {
    setEditAttendeeType(type);
    if (!editingRow) return;
    if (type === 'mama') {
      setEditAttendeeName(editingRow.student.mamaName || '');
      setEditPhoneNumber(editingRow.student.mamaPhone || editingRow.student.papaPhone || '');
      setEditRepRelation('');
    } else if (type === 'papa') {
      setEditAttendeeName(editingRow.student.papaName || '');
      setEditPhoneNumber(editingRow.student.papaPhone || editingRow.student.mamaPhone || '');
      setEditRepRelation('');
    } else {
      setEditAttendeeName('');
      setEditPhoneNumber('');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;

    if (editAttendeeName.trim().length < BLUEPRINT_LIMITS.attendeeNameMin) {
      setEditError('Nama yang hadir wajib diisi minimal 2 karakter.');
      return;
    }

    const trimmedPhone = editPhoneNumber.trim();
    if (
      trimmedPhone.length < BLUEPRINT_LIMITS.phoneNumberMin ||
      !PHONE_PATTERN.test(trimmedPhone)
    ) {
      setEditError('Nomor HP wajib diisi dengan format yang valid (minimal 8 digit).');
      return;
    }

    if (editAttendeeType === 'diwakilkan') {
      if (editRepRelation.trim().length < BLUEPRINT_LIMITS.representativeRelationMin) {
        setEditError('Hubungan perwakilan wajib diisi minimal 2 karakter.');
        return;
      }
    }

    setSavingEdit(true);
    setEditError('');
    try {
      if (editingRow.record) {
        await updateAttendanceRecord(editingRow.record.id, {
          attendeeType: editAttendeeType,
          attendeeName: editAttendeeName,
          phoneNumber: trimmedPhone,
          representativeRelation: editAttendeeType === 'diwakilkan' ? editRepRelation : '',
          notes: editNotes,
        });
      } else {
        await submitAttendance({
          assemblyId: assembly.id,
          classId: editingRow.classItem.id,
          className: editingRow.classItem.name,
          studentId: editingRow.student.id,
          studentName: editingRow.student.name,
          attendeeType: editAttendeeType,
          attendeeName: editAttendeeName,
          phoneNumber: trimmedPhone,
          representativeRelation: editAttendeeType === 'diwakilkan' ? editRepRelation : '',
          notes: editNotes,
        });
      }
      setEditingRow(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteRecord = async (record: AttendanceRecord) => {
    if (!isAdmin) return;
    try {
      await deleteAttendanceRecord(record.id);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Gagal menghapus data.');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'NIS',
      'NISN',
      'Nama Siswa',
      'Nama Wali Murid',
      'Kelas',
      'Wali Kelas',
      'Status Kehadiran',
      'Pilihan Hadir',
      'Nama yang Hadir',
      'Nomor HP',
      'Hubungan dengan Siswa',
      'Catatan',
      'Waktu Tercatat',
    ];

    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

    const lines = filteredRows.map((row) => {
      const rec = row.record;
      const statusLabel = rec ? 'Hadir' : 'Belum Hadir';
      const attendeeLabel = rec
        ? rec.attendeeType === 'mama'
          ? 'Mama'
          : rec.attendeeType === 'papa'
            ? 'Papa'
            : 'Diwakilkan'
        : '-';
      const timestamp = rec?.createdAt ? rec.createdAt.toLocaleString('id-ID') : '-';

      return [
        row.student.nis,
        row.student.nisn || '',
        row.student.fullName || row.student.name,
        row.student.parentName || '',
        `${row.classItem.level} · Rombel ${row.classItem.rombel || row.classItem.name}`,
        row.classItem.homeroomTeacher,
        statusLabel,
        attendeeLabel,
        rec?.attendeeName || '-',
        rec?.phoneNumber || '-',
        rec?.representativeRelation || '-',
        rec?.notes || '-',
        timestamp,
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csvContent = '\uFEFF' + [header.map(escapeCsv).join(','), ...lines].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rekap-kehadiran-${assembly.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady || checkingAccess) {
    return (
      <div className="bg-white border border-stone-200 rounded-2xl p-8 space-y-4">
        <div className="h-6 w-56 bg-stone-100 rounded-lg animate-pulse" />
        <div className="h-4 w-80 bg-stone-100 rounded-lg animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div className="h-20 bg-stone-100 rounded-xl animate-pulse" />
          <div className="h-20 bg-stone-100 rounded-xl animate-pulse" />
          <div className="h-20 bg-stone-100 rounded-xl animate-pulse" />
          <div className="h-20 bg-stone-100 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <section className="max-w-xl mx-auto">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-stone-900 text-balance">
                Rekapitulasi Kehadiran Guru
              </h1>
              <p className="text-sm text-stone-600 leading-relaxed">
                Data kehadiran wali murid bersifat privat untuk guru dan panitia Sekolah Alam Anak
                Saleh. Silakan masuk menggunakan akun Google sekolah atau guru yang terdaftar.
              </p>
            </div>
          </div>

          <div className="border-t border-stone-200 pt-5 space-y-4">
            <button
              type="button"
              onClick={onSignIn}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk dengan Google</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!isStaff) {
    return (
      <section className="max-w-xl mx-auto">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-stone-900">Akses Guru Diperlukan</h1>
            <p className="text-sm text-stone-600">
              Anda masuk sebagai{' '}
              <span className="font-semibold text-stone-900">{user.email}</span>, namun akun ini
              belum terdaftar sebagai wali kelas atau panitia Assembly.
            </p>
          </div>

          {staffStatus?.hasPendingRequest ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-1">
              <p className="font-semibold">Permintaan Akses Menunggu Persetujuan</p>
              <p className="text-xs text-amber-800">
                Silakan hubungi operator sekolah untuk menyetujui permintaan Anda di panel Kelola
                Akses Guru.
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleRequestAccess}
              disabled={requestSubmitting}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>{requestSubmitting ? 'Mengirim Permintaan...' : 'Ajukan Akses Guru'}</span>
            </button>
          )}

          {accessNotice && <p className="text-xs text-emerald-800 font-medium">{accessNotice}</p>}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span>{assembly.title}</span>
            <span aria-hidden="true">·</span>
            <span>{assembly.dateLabel}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                assembly.isOpen ? 'text-emerald-800 font-medium' : 'text-amber-700 font-medium'
              }
            >
              {assembly.isOpen ? 'Presensi Dibuka' : 'Presensi Ditutup'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 text-balance">
            Rekapitulasi Kehadiran Wali Murid
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowSettingsPanel((v) => !v)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-300 bg-white text-stone-800 text-xs font-semibold hover:bg-stone-50 transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Settings className="w-4 h-4" />
              <span>{showSettingsPanel ? 'Tutup Pengaturan' : 'Pengaturan & Akses'}</span>
              {teacherRequests.length > 0 && (
                <span className="font-mono-tabular text-emerald-800">
                  ({teacherRequests.length})
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Unduh CSV</span>
          </button>
        </div>
      </div>

      {dataError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-900"
        >
          <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <p className="break-all">{dataError}</p>
        </div>
      )}

      {/* Admin Settings & Teacher Approval Drawer */}
      {isAdmin && showSettingsPanel && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white border border-stone-200 rounded-2xl p-6">
          <form onSubmit={handleSaveAssembly} className="lg:col-span-6 space-y-4">
            <div className="space-y-0.5">
              <h2 className="text-base font-bold text-stone-900">Pengaturan Sesi Assembly</h2>
              <p className="text-xs text-stone-500">
                Ubah informasi agenda atau tutup pendaftaran presensi QR sementara.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="cfg-title" className="block text-xs font-semibold text-stone-700 mb-1">
                  Nama Agenda Assembly
                </label>
                <input
                  id="cfg-title"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.titleMax}
                  value={assemblyForm.title}
                  onChange={(e) => setAssemblyForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cfg-date" className="block text-xs font-semibold text-stone-700 mb-1">
                    Hari & Tanggal
                  </label>
                  <input
                    id="cfg-date"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.dateLabelMax}
                    value={assemblyForm.dateLabel}
                    onChange={(e) => setAssemblyForm((p) => ({ ...p, dateLabel: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-loc" className="block text-xs font-semibold text-stone-700 mb-1">
                    Lokasi
                  </label>
                  <input
                    id="cfg-loc"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.locationMax}
                    value={assemblyForm.location}
                    onChange={(e) => setAssemblyForm((p) => ({ ...p, location: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={assemblyForm.isOpen}
                  onChange={(e) => setAssemblyForm((p) => ({ ...p, isOpen: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-800 rounded"
                />
                <span className="text-sm font-medium text-stone-800">
                  Buka Form Kehadiran Wali Murid (QR Check-In)
                </span>
              </label>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={savingAssembly}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap"
              >
                {savingAssembly ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
              {assemblyFeedback && (
                <span className="text-xs text-emerald-800 font-medium">{assemblyFeedback}</span>
              )}
            </div>
          </form>

          <div className="lg:col-span-6 lg:border-l lg:border-stone-200 lg:pl-6 space-y-4">
            <div className="space-y-0.5">
              <h2 className="text-base font-bold text-stone-900">Kelola Akses Guru</h2>
              <p className="text-xs text-stone-500">
                Setujui permintaan wali kelas yang masuk menggunakan akun Google mereka.
              </p>
            </div>

            {teacherRequests.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-amber-800">Permintaan Baru</p>
                <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl">
                  {teacherRequests.map((req) => (
                    <div
                      key={req.uid}
                      className="p-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 truncate">{req.displayName}</p>
                        <p className="text-xs text-stone-500 truncate">{req.email}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => approveTeacherRequest(req, user.uid)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0"
                      >
                        Setujui
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-stone-700">
                Guru Terdaftar ({teachers.length})
              </p>
              {teachers.length === 0 ? (
                <p className="text-xs text-stone-500 py-3">
                  Belum ada akun guru tambahan selain admin utama.
                </p>
              ) : (
                <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl max-h-48 overflow-y-auto">
                  {teachers.map((t) => (
                    <div
                      key={t.uid}
                      className="p-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-stone-900 truncate">{t.displayName}</p>
                        <p className="text-xs text-stone-500 truncate">{t.email}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => revokeTeacherAccess(t.uid)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
                      >
                        Cabut
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4-Column Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-stone-200 rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-stone-500">Total Kehadiran</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold font-mono-tabular text-stone-900">
              {summary.present}
            </span>
            <span className="text-sm font-mono-tabular text-stone-500">
              / {summary.totalStudents} siswa
            </span>
          </div>
          <p className="text-xs font-mono-tabular text-emerald-800 font-semibold">
            {summary.rate}% hadir · {summary.absent} belum
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-stone-500">Hadir: Mama</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-emerald-800">
            {summary.mama}
          </p>
          <p className="text-xs text-stone-500">Ibu / Bunda siswa</p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-stone-500">Hadir: Papa</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-sky-800">
            {summary.papa}
          </p>
          <p className="text-xs text-stone-500">Ayah / Abi siswa</p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-stone-500">Diwakilkan</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-amber-800">
            {summary.diwakilkan}
          </p>
          <p className="text-xs text-stone-500">Wali / keluarga lain</p>
        </div>
      </div>

      {/* Per-Class Recap Breakdown */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-bold text-stone-900">Rekap Per Kelas</h2>
          <p className="text-xs text-stone-500">Klik kelas untuk menyaring daftar siswa</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {classSummaries.map((item) => {
            const active = selectedClassFilter === item.cls.id;
            return (
              <button
                key={item.cls.id}
                type="button"
                onClick={() =>
                  setSelectedClassFilter((prev) =>
                    prev === item.cls.id ? 'all' : item.cls.id
                  )
                }
                className={`p-4 rounded-2xl border text-left transition-all space-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                  active
                    ? 'bg-emerald-50 border-emerald-700'
                    : 'bg-white border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900 truncate">
                      {item.cls.level} · Rombel {item.cls.rombel || item.cls.name}
                    </p>
                    <p className="text-xs text-stone-500 truncate">{item.cls.homeroomTeacher}</p>
                  </div>
                  <span className="text-sm font-bold font-mono-tabular text-emerald-800 shrink-0">
                    {item.present}/{item.total}
                  </span>
                </div>

                <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-700 transition-all duration-300"
                    style={{ width: `${item.rate}%` }}
                  />
                </div>

                <div className="flex items-center gap-2 text-xs font-mono-tabular text-stone-600">
                  <span>Mama {item.mama}</span>
                  <span aria-hidden="true">·</span>
                  <span>Papa {item.papa}</span>
                  <span aria-hidden="true">·</span>
                  <span>Wakil {item.diwakilkan}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-stone-400">Belum {item.absent}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Detailed Student Recap Table */}
      <section className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-stone-200 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedClassFilter}
                onChange={(e) => setSelectedClassFilter(e.target.value)}
                aria-label="Filter Kelas"
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                <option value="all">Semua Kelas ({roster.classes.length})</option>
                {classSummaries.map((item) => (
                  <option key={item.cls.id} value={item.cls.id}>
                    {item.cls.level} · Rombel {item.cls.rombel || item.cls.name}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'present', label: 'Hadir' },
                    { id: 'absent', label: 'Belum' },
                    { id: 'mama', label: 'Mama' },
                    { id: 'papa', label: 'Papa' },
                    { id: 'diwakilkan', label: 'Diwakilkan' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full lg:w-72">
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama, NIS, NISN, wali murid..."
                aria-label="Cari siswa berdasarkan nama, NIS, NISN, atau wali murid"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>
          </div>
        </div>

        {loadingAttendances ? (
          <div className="p-6 space-y-3">
            <div className="h-10 bg-stone-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-stone-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-stone-100 rounded-lg animate-pulse" />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <p className="text-sm font-semibold text-stone-800">
              Tidak ada data siswa yang sesuai filter
            </p>
            <p className="text-xs text-stone-500">
              Coba ubah filter kelas, status kehadiran, atau kata kunci pencarian.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Kehadiran</th>
                  <th className="py-3 px-4">Nama yang Hadir</th>
                  <th className="py-3 px-4">Nomor HP</th>
                  <th className="py-3 px-4 text-right">Waktu</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-sm">
                {filteredRows.map((row) => {
                  const rec = row.record;
                  return (
                    <tr
                      key={row.student.id}
                      className="hover:bg-stone-50/80 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-stone-900">
                          {row.student.fullName || row.student.name}
                        </p>
                        <p className="text-xs font-mono-tabular text-stone-500">
                          NIS {row.student.nis}
                          {row.student.nisn ? ` · NISN ${row.student.nisn}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-stone-700 whitespace-nowrap">
                        {row.classItem.level} · Rombel {row.classItem.rombel || row.classItem.name}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {!rec ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-stone-400 font-medium">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Belum Hadir</span>
                          </span>
                        ) : rec.attendeeType === 'mama' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Hadir · Mama</span>
                          </span>
                        ) : rec.attendeeType === 'papa' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-sky-800 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Hadir · Papa</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-amber-800 font-semibold">
                            <Users className="w-3.5 h-3.5" />
                            <span>Diwakilkan</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-700">
                        {rec ? (
                          <div>
                            <span className="font-semibold text-stone-900">
                              {rec.attendeeName || '—'}
                            </span>
                            {rec.attendeeType === 'diwakilkan' && rec.representativeRelation && (
                              <span className="text-stone-500">
                                {' '}
                                ({rec.representativeRelation})
                              </span>
                            )}
                            {rec.notes && (
                              <p className="text-stone-500 mt-0.5">{rec.notes}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono-tabular text-stone-700 whitespace-nowrap">
                        {rec?.phoneNumber || '—'}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-mono-tabular text-stone-500 whitespace-nowrap">
                        {rec?.createdAt
                          ? rec.createdAt.toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-100 transition-colors inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{rec ? 'Ubah' : 'Catat'}</span>
                          </button>
                          {isAdmin && rec && (
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(rec)}
                              aria-label={`Hapus kehadiran ${row.student.name}`}
                              className="min-h-[34px] px-2 py-1 rounded-lg border border-stone-200 text-xs text-red-700 hover:bg-red-50 transition-colors inline-flex items-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Manual Check-In / Edit Modal */}
      {editingRow && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-stone-500">{editingRow.classItem.name}</p>
                <h3 className="text-lg font-bold text-stone-900">{editingRow.student.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                aria-label="Tutup modal"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {(['mama', 'papa', 'diwakilkan'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleSwitchEditType(type)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold capitalize flex items-center justify-center gap-1.5 ${
                      editAttendeeType === type
                        ? 'bg-emerald-800 border-emerald-800 text-white'
                        : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {editAttendeeType === type && <Check className="w-3.5 h-3.5" />}
                    <span>{type}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                <div>
                  <label
                    htmlFor="edit-attendee-name"
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    {editAttendeeType === 'mama'
                      ? 'Nama Lengkap Mama'
                      : editAttendeeType === 'papa'
                        ? 'Nama Lengkap Papa'
                        : 'Nama Lengkap Perwakilan'}{' '}
                    <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="edit-attendee-name"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.attendeeNameMax}
                    value={editAttendeeName}
                    onChange={(e) => setEditAttendeeName(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-phone"
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    Nomor HP <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="edit-phone"
                    type="tel"
                    required
                    maxLength={BLUEPRINT_LIMITS.phoneNumberMax}
                    value={editPhoneNumber}
                    onChange={(e) => setEditPhoneNumber(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm font-mono-tabular"
                  />
                </div>

                {editAttendeeType === 'diwakilkan' && (
                  <div>
                    <label
                      htmlFor="edit-rep-rel"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Hubungan dengan Siswa <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="edit-rep-rel"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.representativeRelationMax}
                      value={editRepRelation}
                      onChange={(e) => setEditRepRelation(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
                    />
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-notes"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Catatan Guru (Opsional)
                </label>
                <input
                  id="edit-notes"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.notesMax}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-stone-200 text-sm"
                />
              </div>

              {editError && <p className="text-xs text-red-700 font-medium">{editError}</p>}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{savingEdit ? 'Menyimpan...' : 'Simpan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
