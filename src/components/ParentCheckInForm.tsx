import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Phone,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  PHONE_PATTERN,
  submitAttendance,
} from '../services/attendanceService';
import type {
  AssemblyConfig,
  AttendeeType,
  SchoolClass,
  SchoolRoster,
  Student,
} from '../types/attendance';

interface ParentCheckInFormProps {
  roster: SchoolRoster;
  assembly: AssemblyConfig;
  initialClassId?: string;
}

interface SubmittedReceipt {
  studentName: string;
  studentNis: string;
  className: string;
  attendeeType: AttendeeType;
  attendeeName: string;
  phoneNumber: string;
  representativeRelation: string;
  submittedAt: Date;
}

const RELATION_SUGGESTIONS = [
  'Kakek',
  'Nenek',
  'Paman',
  'Bibi',
  'Kakak',
  'Wali Murid',
];

function getDefaultNameForType(student: Student | undefined, type: AttendeeType): string {
  if (!student) return '';
  if (type === 'mama') return student.mamaName || '';
  if (type === 'papa') return student.papaName || '';
  return '';
}

function getDefaultPhoneForType(student: Student | undefined, type: AttendeeType): string {
  if (!student) return '';
  if (type === 'mama') return student.mamaPhone || student.papaPhone || '';
  if (type === 'papa') return student.papaPhone || student.mamaPhone || '';
  return '';
}

function getLocalSubmittedMap(assemblyId: string): Record<string, SubmittedReceipt> {
  try {
    const raw = localStorage.getItem(`saans_submitted_${assemblyId}`);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, SubmittedReceipt>;
  } catch {
    return {};
  }
}

function saveLocalSubmittedReceipt(
  assemblyId: string,
  studentId: string,
  receipt: SubmittedReceipt
): void {
  try {
    const current = getLocalSubmittedMap(assemblyId);
    current[studentId] = receipt;
    localStorage.setItem(`saans_submitted_${assemblyId}`, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function parseReadableSubmitError(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(rawMessage) as { error?: string };
    const inner = parsed.error || rawMessage;
    if (
      inner.includes('Missing or insufficient permissions') ||
      inner.includes('PERMISSION_DENIED')
    ) {
      return 'Data kehadiran untuk siswa ini sudah tercatat sebelumnya atau pendaftaran kehadiran sedang ditutup oleh panitia.';
    }
    return inner;
  } catch {
    if (
      rawMessage.includes('Missing or insufficient permissions') ||
      rawMessage.includes('PERMISSION_DENIED')
    ) {
      return 'Data kehadiran untuk siswa ini sudah tercatat sebelumnya atau pendaftaran kehadiran sedang ditutup oleh panitia.';
    }
    return rawMessage || 'Terjadi kesalahan saat menyimpan data kehadiran.';
  }
}

export const ParentCheckInForm: React.FC<ParentCheckInFormProps> = ({
  roster,
  assembly,
  initialClassId,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [studentQuery, setStudentQuery] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [attendeeType, setAttendeeType] = useState<AttendeeType | ''>('');
  const [attendeeName, setAttendeeName] = useState<string>('');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [representativeRelation, setRepresentativeRelation] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);
  const [localSubmitted, setLocalSubmitted] = useState<Record<string, SubmittedReceipt>>(() =>
    getLocalSubmittedMap(assembly.id)
  );

  useEffect(() => {
    setLocalSubmitted(getLocalSubmittedMap(assembly.id));
  }, [assembly.id]);

  useEffect(() => {
    if (!initialClassId) return;
    const exactRombel = roster.classes.find((c) => c.id === initialClassId);
    if (exactRombel) {
      setSelectedClassId(exactRombel.id);
    }
  }, [initialClassId, roster.classes]);

  const initialLevel = useMemo(() => {
    if (!initialClassId) return '';
    const exactRombel = roster.classes.find((c) => c.id === initialClassId);
    if (exactRombel) {
      return exactRombel.level.match(/\d+/)?.[0] || '';
    }
    return /^\d+$/.test(initialClassId) ? initialClassId : '';
  }, [initialClassId, roster.classes]);

  const availableRombels = useMemo(() => {
    const filtered = initialLevel
      ? roster.classes.filter((cls) => {
      const level = cls.level.match(/\d+/)?.[0] || '';
      return level === initialLevel;
      })
      : [...roster.classes];
    return filtered.sort((a, b) => {
      const levelA = Number.parseInt(a.level.match(/\d+/)?.[0] || '0', 10);
      const levelB = Number.parseInt(b.level.match(/\d+/)?.[0] || '0', 10);
      if (levelA !== levelB) return levelA - levelB;
      return (a.rombel || a.name).localeCompare(b.rombel || b.name, 'id');
    });
  }, [initialLevel, roster.classes]);

  const selectedClass: SchoolClass | undefined = useMemo(
    () => roster.classes.find((c) => c.id === selectedClassId),
    [roster.classes, selectedClassId]
  );

  const filteredStudents: Student[] = useMemo(() => {
    if (!selectedClass) return [];
    const q = studentQuery.trim().toLowerCase();
    if (!q) {
      return [...selectedClass.students].sort((a, b) =>
        (a.fullName || a.name).localeCompare(b.fullName || b.name, 'id', {
          sensitivity: 'base',
        })
      );
    }
    return selectedClass.students.filter(
      (s) =>
        (s.fullName || s.name).toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        (s.nisn || '').toLowerCase().includes(q)
    );
  }, [selectedClass, studentQuery]);

  const selectedStudent: Student | undefined = useMemo(
    () => selectedClass?.students.find((s) => s.id === selectedStudentId),
    [selectedClass, selectedStudentId]
  );

  const handleSelectClass = (classId: string) => {
    setSelectedClassId(classId);
    setSelectedStudentId('');
    setStudentQuery('');
    setAttendeeType('');
    setAttendeeName('');
    setPhoneNumber('');
    setRepresentativeRelation('');
    setErrorMessage('');
  };

  const handleSelectStudent = (studentId: string) => {
    setSelectedStudentId(studentId);
    const nextStudent = selectedClass?.students.find((s) => s.id === studentId);
    if (attendeeType) {
      setAttendeeName(getDefaultNameForType(nextStudent, attendeeType));
      setPhoneNumber(getDefaultPhoneForType(nextStudent, attendeeType));
    }
    setErrorMessage('');
  };

  const handleSelectAttendee = (type: AttendeeType) => {
    setAttendeeType(type);
    setAttendeeName(getDefaultNameForType(selectedStudent, type));
    setPhoneNumber(getDefaultPhoneForType(selectedStudent, type));
    if (type !== 'diwakilkan') {
      setRepresentativeRelation('');
    }
    setErrorMessage('');
  };

  const handleReset = () => {
    setSelectedStudentId('');
    setStudentQuery('');
    setAttendeeType('');
    setAttendeeName('');
    setPhoneNumber('');
    setRepresentativeRelation('');
    setErrorMessage('');
    setReceipt(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!assembly.isOpen) {
      setErrorMessage('Pencatatan kehadiran untuk Assembly ini sedang ditutup oleh panitia.');
      return;
    }

    if (!selectedClass || !selectedStudent) {
      setErrorMessage('Silakan pilih kelas dan nama siswa terlebih dahulu.');
      return;
    }

    if (!attendeeType) {
      setErrorMessage('Silakan pilih siapa yang hadir (Mama, Papa, atau Diwakilkan).');
      return;
    }

    if (attendeeName.trim().length < BLUEPRINT_LIMITS.attendeeNameMin) {
      setErrorMessage(
        attendeeType === 'diwakilkan'
          ? 'Nama lengkap perwakilan wajib diisi (minimal 2 karakter).'
          : `Nama lengkap ${attendeeType === 'mama' ? 'Mama' : 'Papa'} wajib diisi (minimal 2 karakter).`
      );
      return;
    }

    if (attendeeType === 'diwakilkan') {
      if (representativeRelation.trim().length < BLUEPRINT_LIMITS.representativeRelationMin) {
        setErrorMessage('Hubungan perwakilan dengan siswa wajib diisi (misal: Nenek, Paman, Kakak).');
        return;
      }
    }

    const trimmedPhone = phoneNumber.trim();
    if (
      trimmedPhone.length < BLUEPRINT_LIMITS.phoneNumberMin ||
      !PHONE_PATTERN.test(trimmedPhone)
    ) {
      setErrorMessage('Nomor HP wajib diisi dengan format yang valid (minimal 8 digit).');
      return;
    }

    setIsSubmitting(true);
    try {
      await submitAttendance({
        assemblyId: assembly.id,
        classId: selectedClass.id,
        className: selectedClass.name,
        studentId: selectedStudent.id,
        studentName: selectedStudent.name,
        attendeeType,
        attendeeName,
        phoneNumber: trimmedPhone,
        representativeRelation: attendeeType === 'diwakilkan' ? representativeRelation : '',
        notes: '',
      });

      const newReceipt: SubmittedReceipt = {
        studentName: selectedStudent.name,
        studentNis: selectedStudent.nis,
        className: selectedClass.name,
        attendeeType,
        attendeeName: attendeeName.trim(),
        phoneNumber: trimmedPhone,
        representativeRelation:
          attendeeType === 'diwakilkan' ? representativeRelation.trim() : '',
        submittedAt: new Date(),
      };

      saveLocalSubmittedReceipt(assembly.id, selectedStudent.id, newReceipt);
      setLocalSubmitted(getLocalSubmittedMap(assembly.id));
      setReceipt(newReceipt);
    } catch (error) {
      setErrorMessage(parseReadableSubmitError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (receipt) {
    const attendeeLabel =
      receipt.attendeeType === 'mama'
        ? `Mama · ${receipt.attendeeName}`
        : receipt.attendeeType === 'papa'
          ? `Papa · ${receipt.attendeeName}`
          : `Diwakilkan · ${receipt.attendeeName} (${receipt.representativeRelation})`;

    return (
      <section className="max-w-2xl mx-auto">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-stone-900 text-balance">
                Kehadiran Berhasil Dicatat
              </h2>
              <p className="text-sm text-stone-600">
                Terima kasih telah menghadiri {assembly.title} di {roster.schoolName}.
              </p>
            </div>
          </div>

          <div className="border-t border-b border-stone-200 py-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-stone-500">Nama Siswa</span>
              <span className="font-semibold text-stone-900 text-right">{receipt.studentName}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-stone-500">Kelas</span>
              <span className="font-medium text-stone-800 text-right">{receipt.className}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-stone-500">Kehadiran</span>
              <span className="font-semibold text-emerald-800 text-right">{attendeeLabel}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-stone-500">Nomor HP</span>
              <span className="font-mono-tabular text-stone-800 text-right">
                {receipt.phoneNumber}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-stone-500">Waktu Tercatat</span>
              <span className="font-mono-tabular text-stone-700 text-right">
                {receipt.submittedAt.toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                WIB
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-stone-50 px-5 py-6 text-center space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-stone-900">
                Bagaimana pengalaman Anda?
              </h2>
              <p className="text-sm text-stone-600">
                Ulasan Anda membantu kami meningkatkan layanan sekolah.
              </p>
            </div>
            <a
              href="https://search.google.com/local/writereview?placeid=ChIJNcf0gf-DeC4RZjMS4w29dSI"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Beri ulasan di Google, opsional"
              className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-800 shadow-xs transition-colors hover:border-stone-400 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 active:scale-[0.99]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 48 48"
                className="h-5 w-5 shrink-0"
              >
                <path
                  fill="#4285F4"
                  d="M48 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h13.47c-.6 3.05-2.27 5.63-4.74 7.36l7.65 5.94C44.83 37.82 48 31.7 48 24.55z"
                />
                <path
                  fill="#34A853"
                  d="M24 49c6.48 0 11.93-2.15 15.9-5.84l-7.65-5.94c-2.13 1.43-4.85 2.28-8.25 2.28-6.33 0-11.7-4.28-13.62-10.05l-7.9 6.1C6.42 43.86 14.51 49 24 49z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.38 29.16A14.96 14.96 0 0 1 9.6 24c0-1.79.31-3.52.86-5.16l-7.9-6.1A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.74l7.82-5.58z"
                />
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
              </svg>
              <span>Beri ulasan di Google</span>
              <ExternalLink aria-hidden="true" className="w-4 h-4 text-stone-500" />
            </a>
          </div>
        </div>
      </section>
    );
  }

  const existingLocal = selectedStudent ? localSubmitted[selectedStudent.id] : undefined;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: Event Context & Flow Guide */}
      <aside className="lg:col-span-4 space-y-6">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <span>{roster.schoolName}</span>
              <span aria-hidden="true">·</span>
              <span>TA {roster.academicYear}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 text-balance">
              Presensi Wali Murid Assembly
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              Silakan lengkapi seluruh kolom wajib di bawah ini setelah memindai QR Code di pintu
              masuk.
            </p>
          </div>

          <div className="border-t border-stone-200 pt-4 space-y-2.5 text-sm">
            <div>
              <p className="text-xs text-stone-500">Agenda</p>
              <p className="font-semibold text-stone-900">{assembly.title}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-600">
              <span>{assembly.dateLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{assembly.location}</span>
            </div>
            <div className="pt-1">
              <span
                className={`text-xs font-semibold ${
                  assembly.isOpen ? 'text-emerald-800' : 'text-amber-700'
                }`}
              >
                {assembly.isOpen
                  ? 'Status: Presensi Terbuka'
                  : 'Status: Presensi Ditutup Sementara'}
              </span>
            </div>
          </div>

          <div className="border-t border-stone-200 pt-4 space-y-2.5">
            <p className="text-xs font-semibold text-stone-700">Alur Pengisian</p>
            <ol className="space-y-2 text-xs text-stone-600">
              <li className="flex items-start gap-2.5">
                <span className="font-mono-tabular font-semibold text-emerald-800">01.</span>
                <span>Pilih kelas dan nama siswa ananda.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-tabular font-semibold text-emerald-800">02.</span>
                <span>Pilih Mama, Papa, atau Diwakilkan.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono-tabular font-semibold text-emerald-800">03.</span>
                <span>Periksa nama dan nomor HP yang tampil otomatis (ubah jika perlu).</span>
              </li>
            </ol>
          </div>
        </div>
      </aside>

      {/* Right Column: Interactive Check-In Form */}
      <section className="lg:col-span-8">
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-8"
          noValidate
        >
          {!assembly.isOpen && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-sm text-amber-900">
              <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Presensi Ditutup Sementara</p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Panitia saat ini menutup pencatatan kehadiran baru. Silakan hubungi guru atau wali
                  kelas jika Anda baru tiba.
                </p>
              </div>
            </div>
          )}

          {/* Step 1: Class Selection */}
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-emerald-800">Langkah 1 · Wajib diisi</p>
                <h2 className="text-lg font-bold text-stone-900">
                  {initialLevel ? `Pilih Rombel Kelas ${initialLevel}` : 'Pilih Rombel Ananda'}
                </h2>
              </div>
              {selectedClass && (
                <span className="text-xs text-stone-500">
                  Wali Kelas: {selectedClass.homeroomTeacher}
                </span>
              )}
            </div>

            {availableRombels.length <= 12 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {availableRombels.map((cls) => {
                  const isSelected = cls.id === selectedClassId;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => handleSelectClass(cls.id)}
                      className={`min-h-[56px] p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                        isSelected
                          ? 'bg-emerald-800 border-emerald-800 text-white'
                          : 'bg-stone-50 border-stone-200 text-stone-800 hover:border-stone-300 hover:bg-stone-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {cls.level} · Rombel {cls.rombel || cls.name}
                        </p>
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            isSelected ? 'text-emerald-100' : 'text-stone-500'
                          }`}
                        >
                          {cls.students.length} siswa
                        </p>
                      </div>
                      {isSelected ? (
                        <Check className="w-4 h-4 shrink-0 text-white" />
                      ) : (
                        <ChevronRight className="w-4 h-4 shrink-0 text-stone-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <select
                required
                value={selectedClassId}
                onChange={(e) => handleSelectClass(e.target.value)}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                <option value="">-- Pilih Kelas --</option>
                {availableRombels.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.level} · Rombel {cls.rombel || cls.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Step 2: Student Selection */}
          <div className="border-t border-stone-200 pt-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-emerald-800">Langkah 2 · Wajib diisi</p>
                <h2 className="text-lg font-bold text-stone-900">Pilih Nama Siswa</h2>
              </div>

              {selectedClass && (
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Cari nama siswa..."
                    aria-label="Cari nama siswa"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-stone-200 bg-stone-50 text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
              )}
            </div>

            {!selectedClass ? (
              <div className="py-8 px-4 rounded-xl bg-stone-50 border border-dashed border-stone-200 text-center text-sm text-stone-500">
                Pilih kelas pada Langkah 1 untuk menampilkan daftar nama siswa.
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="py-6 px-4 rounded-xl bg-stone-50 border border-stone-200 text-center text-sm text-stone-500">
                Tidak ada nama siswa yang cocok dengan pencarian &ldquo;{studentQuery}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {filteredStudents.map((student) => {
                  const isSelected = student.id === selectedStudentId;
                  const alreadySubmitted = Boolean(localSubmitted[student.id]);
                  return (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => handleSelectStudent(student.id)}
                      className={`min-h-[52px] px-4 py-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                        isSelected
                          ? 'bg-emerald-50 border-emerald-700 text-emerald-950'
                          : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50 hover:border-stone-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {student.fullName || student.name}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-stone-500 mt-0.5">
                          <span className="font-mono-tabular">NIS {student.nis}</span>
                          {student.nisn && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">NISN {student.nisn}</span>
                            </>
                          )}
                          {alreadySubmitted && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-800 font-medium">Sudah dicatat</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-emerald-800 border-emerald-800 text-white'
                            : 'border-stone-300'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {existingLocal && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                Catatan perangkat ini: Kehadiran untuk{' '}
                <span className="font-semibold">{existingLocal.studentName}</span> sudah dikirim
                pada{' '}
                <span className="font-mono-tabular">
                  {new Date(existingLocal.submittedAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                . Jika ada perubahan, silakan hubungi wali kelas.
              </div>
            )}
          </div>

          {/* Step 3: Validate Attendee + Auto-Filled Editable Details */}
          <div className="border-t border-stone-200 pt-7 space-y-5">
            <div>
              <p className="text-xs font-medium text-emerald-800">Langkah 3 · Wajib diisi</p>
              <h2 className="text-lg font-bold text-stone-900">Validasi Siapa yang Hadir</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Pilih pihak yang hadir. Nama wali murid dan nomor HP akan terisi otomatis jika
                tersedia di data sekolah dan dapat diedit bila ada perbaikan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'mama' as const,
                  label: 'Mama',
                  sub: 'Ibu / Bunda',
                  icon: UserCheck,
                },
                {
                  id: 'papa' as const,
                  label: 'Papa',
                  sub: 'Ayah / Abi',
                  icon: UserCheck,
                },
                {
                  id: 'diwakilkan' as const,
                  label: 'Diwakilkan',
                  sub: 'Keluarga / Wali',
                  icon: Users,
                },
              ].map((option) => {
                const Icon = option.icon;
                const active = attendeeType === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={!selectedStudent}
                    onClick={() => handleSelectAttendee(option.id)}
                    className={`min-h-[64px] p-4 rounded-xl border text-left transition-all flex items-center gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-emerald-800 border-emerald-800 text-white'
                        : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100 hover:border-stone-300'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        active ? 'text-emerald-100' : 'text-stone-500'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-bold">{option.label}</p>
                      <p
                        className={`text-xs ${
                          active ? 'text-emerald-100' : 'text-stone-500'
                        }`}
                      >
                        {option.sub}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {!selectedStudent && (
              <p className="text-xs text-stone-500">
                Pilih nama siswa terlebih dahulu untuk mengaktifkan pilihan kehadiran.
              </p>
            )}

            {/* Auto-populated & Editable Attendee Details (Always visible once attendeeType is picked) */}
            {selectedStudent && attendeeType && (
              <div className="p-5 rounded-xl bg-stone-50 border border-stone-200 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-stone-900">
                    {attendeeType === 'mama'
                      ? 'Konfirmasi Data Mama yang Hadir'
                      : attendeeType === 'papa'
                        ? 'Konfirmasi Data Papa yang Hadir'
                        : 'Data Perwakilan yang Hadir'}
                  </p>
                  <span className="text-xs text-stone-500">Semua kolom wajib diisi</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="attendee-name"
                      className="block text-xs font-semibold text-stone-700"
                    >
                      {attendeeType === 'mama'
                        ? 'Nama Lengkap Mama'
                        : attendeeType === 'papa'
                          ? 'Nama Lengkap Papa'
                          : 'Nama Lengkap Perwakilan'}{' '}
                      <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="attendee-name"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.attendeeNameMax}
                      value={attendeeName}
                      onChange={(e) => setAttendeeName(e.target.value)}
                      placeholder={
                        attendeeType === 'diwakilkan'
                          ? 'Contoh: Ibu Hj. Aminah'
                          : 'Periksa atau perbaiki nama...'
                      }
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="attendee-phone"
                      className="block text-xs font-semibold text-stone-700"
                    >
                      Nomor HP Aktif <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="attendee-phone"
                        type="tel"
                        required
                        inputMode="tel"
                        maxLength={BLUEPRINT_LIMITS.phoneNumberMax}
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="Contoh: 081234567890"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-mono-tabular text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>
                  </div>
                </div>

                {attendeeType === 'diwakilkan' && (
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="rep-relation"
                        className="block text-xs font-semibold text-stone-700"
                      >
                        Hubungan dengan Siswa <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="rep-relation"
                        type="text"
                        required
                        maxLength={BLUEPRINT_LIMITS.representativeRelationMax}
                        value={representativeRelation}
                        onChange={(e) => setRepresentativeRelation(e.target.value)}
                        placeholder="Contoh: Nenek, Paman, Kakak"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs text-stone-500">Pilih cepat hubungan:</p>
                      <div className="flex flex-wrap gap-2">
                        {RELATION_SUGGESTIONS.map((rel) => (
                          <button
                            key={rel}
                            type="button"
                            onClick={() => setRepresentativeRelation(rel)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                              representativeRelation === rel
                                ? 'bg-emerald-800 border-emerald-800 text-white'
                                : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            {rel}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <p className="text-xs text-stone-500">
                  {attendeeType === 'diwakilkan'
                    ? 'Silakan isi nama, nomor HP aktif perwakilan, dan hubungan dengan siswa.'
                    : 'Pastikan nama dan nomor HP sudah sesuai. Anda dapat langsung mengeditnya jika ada kesalahan data.'}
                </p>
              </div>
            )}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-900"
            >
              <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <p>{errorMessage}</p>
            </div>
          )}

          {/* Submit Action */}
          <div className="border-t border-stone-200 pt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="text-xs text-stone-500">
              {selectedClass && selectedStudent ? (
                <span>
                  Akan mencatat kehadiran{' '}
                  <strong className="text-stone-800">{selectedStudent.name}</strong> (
                  {selectedClass.name})
                </span>
              ) : (
                <span>Pastikan seluruh kolom wajib telah diisi dengan benar.</span>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !assembly.isOpen}
              className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
            >
              {isSubmitting ? 'Menyimpan Kehadiran...' : 'Kirim Data Kehadiran'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
