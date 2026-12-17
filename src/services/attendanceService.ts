import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import type {
  AssemblyConfig,
  AttendanceRecord,
  AttendeeType,
  DefaultAssemblyInfo,
  SchoolRoster,
  TeacherAccess,
  TeacherRequest,
} from '../types/attendance';

export const ADMIN_EMAIL = 'opsdanaksaleh@gmail.com';
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const PHONE_PATTERN = /^[0-9+\-\s()]+$/;

export const BLUEPRINT_LIMITS = {
  assemblyIdMax: 64,
  classIdMax: 64,
  classNameMax: 80,
  studentIdMax: 64,
  studentNameMin: 2,
  studentNameMax: 120,
  attendeeNameMin: 2,
  attendeeNameMax: 120,
  phoneNumberMin: 8,
  phoneNumberMax: 24,
  representativeRelationMin: 2,
  representativeRelationMax: 80,
  notesMax: 240,
  titleMin: 3,
  titleMax: 120,
  dateLabelMin: 3,
  dateLabelMax: 80,
  locationMin: 2,
  locationMax: 100,
} as const;

function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) {
    return val.toDate();
  }
  return null;
}

export async function fetchSchoolRoster(): Promise<SchoolRoster> {
  const response = await fetch('/data/students.json', { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error('Gagal memuat data kelas dan siswa dari file JSON.');
  }
  const data = (await response.json()) as {
    schoolName: string;
    schoolShortName: string;
    academicYear: string;
    defaultAssembly: DefaultAssemblyInfo;
    classes: Array<{
      id: string;
      name?: string;
      level?: string;
      kelas?: string;
      rombel?: string;
      homeroomTeacher?: string;
      students: Array<{
        id: string;
        name?: string;
        fullName?: string;
        namaLengkap?: string;
        nis: string;
        nisn?: string;
        parentName?: string;
        namaOrangTua?: string;
        namaWaliMurid?: string;
        mamaName?: string;
        mamaPhone?: string;
        papaName?: string;
        papaPhone?: string;
      }>;
    }>;
  };
  if (!data || !Array.isArray(data.classes)) {
    throw new Error('Format file JSON data siswa tidak valid.');
  }
  return {
    schoolName: data.schoolName,
    schoolShortName: data.schoolShortName,
    academicYear: data.academicYear,
    defaultAssembly: data.defaultAssembly,
    classes: data.classes.map((cls) => ({
      id: cls.id,
      name: cls.name || cls.rombel || cls.kelas || '',
      level: cls.level || cls.kelas || '',
      rombel: cls.rombel,
      homeroomTeacher: cls.homeroomTeacher || '',
      students: cls.students.map((student) => {
        const parentName =
          student.parentName || student.namaWaliMurid || student.namaOrangTua || student.mamaName;
        return {
          id: student.id,
          name: student.fullName || student.namaLengkap || student.name || '',
          fullName: student.fullName || student.namaLengkap || student.name,
          nis: student.nis,
          nisn: student.nisn,
          parentName,
          mamaName: parentName,
          mamaPhone: student.mamaPhone,
          papaName: student.papaName,
          papaPhone: student.papaPhone,
        };
      }),
    })),
  };
}

export async function getAssemblyConfig(
  assemblyId: string,
  fallback: DefaultAssemblyInfo
): Promise<AssemblyConfig> {
  const path = `assemblies/${assemblyId}`;
  try {
    const snap = await getDoc(doc(db, 'assemblies', assemblyId));
    if (!snap.exists()) {
      return {
        id: fallback.id,
        title: fallback.title,
        dateLabel: fallback.dateLabel,
        location: fallback.location,
        isOpen: true,
        updatedAt: null,
      };
    }
    const data = snap.data();
    return {
      id: snap.id,
      title: String(data.title ?? fallback.title),
      dateLabel: String(data.dateLabel ?? fallback.dateLabel),
      location: String(data.location ?? fallback.location),
      isOpen: Boolean(data.isOpen),
      updatedAt: toDateOrNull(data.updatedAt),
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAssemblyConfig(
  assemblyId: string,
  input: { title: string; dateLabel: string; location: string; isOpen: boolean },
  adminUid: string
): Promise<void> {
  if (!ID_PATTERN.test(assemblyId) || assemblyId.length > BLUEPRINT_LIMITS.assemblyIdMax) {
    throw new Error('ID Assembly tidak valid.');
  }
  const title = sanitizeText(input.title, BLUEPRINT_LIMITS.titleMax);
  const dateLabel = sanitizeText(input.dateLabel, BLUEPRINT_LIMITS.dateLabelMax);
  const location = sanitizeText(input.location, BLUEPRINT_LIMITS.locationMax);

  if (title.length < BLUEPRINT_LIMITS.titleMin) {
    throw new Error('Judul Assembly minimal 3 karakter.');
  }
  if (dateLabel.length < BLUEPRINT_LIMITS.dateLabelMin) {
    throw new Error('Tanggal Assembly minimal 3 karakter.');
  }
  if (location.length < BLUEPRINT_LIMITS.locationMin) {
    throw new Error('Lokasi Assembly minimal 2 karakter.');
  }

  const path = `assemblies/${assemblyId}`;
  try {
    await setDoc(doc(db, 'assemblies', assemblyId), {
      title,
      dateLabel,
      location,
      isOpen: Boolean(input.isOpen),
      updatedAt: serverTimestamp(),
      updatedBy: adminUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface SubmitAttendanceInput {
  assemblyId: string;
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  attendeeType: AttendeeType;
  attendeeName: string;
  phoneNumber: string;
  representativeRelation?: string;
  notes?: string;
}

export async function submitAttendance(input: SubmitAttendanceInput): Promise<string> {
  const assemblyId = sanitizeText(input.assemblyId, BLUEPRINT_LIMITS.assemblyIdMax);
  const classId = sanitizeText(input.classId, BLUEPRINT_LIMITS.classIdMax);
  const className = sanitizeText(input.className, BLUEPRINT_LIMITS.classNameMax);
  const studentId = sanitizeText(input.studentId, BLUEPRINT_LIMITS.studentIdMax);
  const studentName = sanitizeText(input.studentName, BLUEPRINT_LIMITS.studentNameMax);
  const attendeeName = sanitizeText(input.attendeeName, BLUEPRINT_LIMITS.attendeeNameMax);
  const phoneNumber = sanitizeText(input.phoneNumber, BLUEPRINT_LIMITS.phoneNumberMax);
  const notes = sanitizeText(input.notes ?? '', BLUEPRINT_LIMITS.notesMax);

  if (!ID_PATTERN.test(assemblyId) || !ID_PATTERN.test(classId) || !ID_PATTERN.test(studentId)) {
    throw new Error('Identitas kelas atau siswa tidak valid.');
  }
  if (studentName.length < BLUEPRINT_LIMITS.studentNameMin || className.length < 1) {
    throw new Error('Data kelas dan nama siswa wajib diisi.');
  }
  if (attendeeName.length < BLUEPRINT_LIMITS.attendeeNameMin) {
    throw new Error('Nama yang hadir wajib diisi (minimal 2 karakter).');
  }
  if (
    phoneNumber.length < BLUEPRINT_LIMITS.phoneNumberMin ||
    !PHONE_PATTERN.test(phoneNumber)
  ) {
    throw new Error('Nomor HP wajib diisi dengan format angka yang valid (minimal 8 digit).');
  }

  const isDelegated = input.attendeeType === 'diwakilkan';
  const representativeRelation = isDelegated
    ? sanitizeText(input.representativeRelation ?? '', BLUEPRINT_LIMITS.representativeRelationMax)
    : '';

  if (
    isDelegated &&
    representativeRelation.length < BLUEPRINT_LIMITS.representativeRelationMin
  ) {
    throw new Error('Hubungan perwakilan dengan siswa wajib diisi (minimal 2 karakter).');
  }

  const docId = `${assemblyId}__${studentId}`;
  const path = `attendances/${docId}`;

  try {
    await setDoc(doc(db, 'attendances', docId), {
      assemblyId,
      classId,
      className,
      studentId,
      studentName,
      attendeeType: input.attendeeType,
      attendeeName,
      phoneNumber,
      representativeRelation,
      notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAttendanceRecord(
  recordId: string,
  patch: {
    attendeeType: AttendeeType;
    attendeeName: string;
    phoneNumber: string;
    representativeRelation: string;
    notes: string;
  }
): Promise<void> {
  const isDelegated = patch.attendeeType === 'diwakilkan';
  const attendeeName = sanitizeText(patch.attendeeName, BLUEPRINT_LIMITS.attendeeNameMax);
  const phoneNumber = sanitizeText(patch.phoneNumber, BLUEPRINT_LIMITS.phoneNumberMax);
  const representativeRelation = isDelegated
    ? sanitizeText(patch.representativeRelation, BLUEPRINT_LIMITS.representativeRelationMax)
    : '';
  const notes = sanitizeText(patch.notes, BLUEPRINT_LIMITS.notesMax);

  if (attendeeName.length < BLUEPRINT_LIMITS.attendeeNameMin) {
    throw new Error('Nama yang hadir wajib diisi minimal 2 karakter.');
  }
  if (
    phoneNumber.length < BLUEPRINT_LIMITS.phoneNumberMin ||
    !PHONE_PATTERN.test(phoneNumber)
  ) {
    throw new Error('Nomor HP wajib diisi dengan format yang valid (minimal 8 digit).');
  }
  if (
    isDelegated &&
    representativeRelation.length < BLUEPRINT_LIMITS.representativeRelationMin
  ) {
    throw new Error('Hubungan dengan siswa wajib diisi minimal 2 karakter.');
  }

  const path = `attendances/${recordId}`;
  try {
    await updateDoc(doc(db, 'attendances', recordId), {
      attendeeType: patch.attendeeType,
      attendeeName,
      phoneNumber,
      representativeRelation,
      notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAttendanceRecord(recordId: string): Promise<void> {
  const path = `attendances/${recordId}`;
  try {
    await deleteDoc(doc(db, 'attendances', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeAttendances(
  assemblyId: string,
  onData: (records: AttendanceRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'attendances';
  const q = query(
    collection(db, path),
    where('assemblyId', '==', assemblyId),
    limit(500)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: AttendanceRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          assemblyId: String(d.assemblyId ?? ''),
          classId: String(d.classId ?? ''),
          className: String(d.className ?? ''),
          studentId: String(d.studentId ?? ''),
          studentName: String(d.studentName ?? ''),
          attendeeType: (d.attendeeType as AttendeeType) ?? 'mama',
          attendeeName: String(d.attendeeName ?? d.representativeName ?? ''),
          phoneNumber: String(d.phoneNumber ?? ''),
          representativeRelation: String(d.representativeRelation ?? ''),
          notes: String(d.notes ?? ''),
          createdAt: toDateOrNull(d.createdAt),
          updatedAt: toDateOrNull(d.updatedAt),
        };
      });

      records.sort((a, b) => {
        const ta = a.createdAt ? a.createdAt.getTime() : 0;
        const tb = b.createdAt ? b.createdAt.getTime() : 0;
        return tb - ta;
      });

      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface StaffAccessStatus {
  isAdmin: boolean;
  isTeacher: boolean;
  hasPendingRequest: boolean;
}

export async function checkStaffAccess(user: User): Promise<StaffAccessStatus> {
  const isAdmin = Boolean(user.emailVerified && user.email === ADMIN_EMAIL);
  if (isAdmin) {
    return { isAdmin: true, isTeacher: true, hasPendingRequest: false };
  }

  let isTeacher = false;
  let hasPendingRequest = false;

  try {
    const teacherSnap = await getDoc(doc(db, 'teachers', user.uid));
    isTeacher = teacherSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `teachers/${user.uid}`);
  }

  if (!isTeacher) {
    try {
      const reqSnap = await getDoc(doc(db, 'teacherRequests', user.uid));
      if (reqSnap.exists() && reqSnap.data().status === 'pending') {
        hasPendingRequest = true;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `teacherRequests/${user.uid}`);
    }
  }

  return { isAdmin: false, isTeacher, hasPendingRequest };
}

export async function requestTeacherAccess(user: User): Promise<void> {
  if (!user.email || !user.emailVerified) {
    throw new Error('Akun Google Anda harus terverifikasi untuk mengajukan akses guru.');
  }
  const path = `teacherRequests/${user.uid}`;
  try {
    await setDoc(doc(db, 'teacherRequests', user.uid), {
      uid: user.uid,
      email: sanitizeText(user.email, 160),
      displayName: sanitizeText(user.displayName || user.email.split('@')[0] || 'Guru SAANS', 120),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeTeacherDirectory(
  onTeachers: (list: TeacherAccess[]) => void,
  onRequests: (list: TeacherRequest[]) => void,
  onError: (err: Error) => void
): () => void {
  const unsubTeachers = onSnapshot(
    query(collection(db, 'teachers'), limit(100)),
    (snap) => {
      onTeachers(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid ?? d.id),
            email: String(data.email ?? ''),
            displayName: String(data.displayName ?? ''),
            role: 'teacher',
            approvedAt: toDateOrNull(data.approvedAt),
            approvedBy: String(data.approvedBy ?? ''),
          };
        })
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'teachers');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubRequests = onSnapshot(
    query(collection(db, 'teacherRequests'), limit(100)),
    (snap) => {
      onRequests(
        snap.docs
          .map((d) => {
            const data = d.data();
            return {
              uid: String(data.uid ?? d.id),
              email: String(data.email ?? ''),
              displayName: String(data.displayName ?? ''),
              status: (data.status as 'pending' | 'approved') ?? 'pending',
              createdAt: toDateOrNull(data.createdAt),
            };
          })
          .filter((item) => item.status === 'pending')
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'teacherRequests');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubTeachers();
    unsubRequests();
  };
}

export async function approveTeacherRequest(
  request: TeacherRequest,
  adminUid: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'teachers', request.uid), {
    uid: request.uid,
    email: request.email,
    displayName: request.displayName,
    role: 'teacher',
    approvedAt: serverTimestamp(),
    approvedBy: adminUid,
  });
  batch.update(doc(db, 'teacherRequests', request.uid), {
    status: 'approved',
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teachers/${request.uid}`);
  }
}

export async function revokeTeacherAccess(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teachers', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teachers/${uid}`);
  }
}
