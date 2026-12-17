export type AttendeeType = 'mama' | 'papa' | 'diwakilkan';

export interface Student {
  id: string;
  name: string;
  nis: string;
  nisn?: string;
  parentName?: string;
  fullName?: string;
  mamaName?: string;
  mamaPhone?: string;
  papaName?: string;
  papaPhone?: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  level: string;
  rombel?: string;
  homeroomTeacher: string;
  students: Student[];
}

export interface DefaultAssemblyInfo {
  id: string;
  title: string;
  dateLabel: string;
  location: string;
}

export interface SchoolRoster {
  schoolName: string;
  schoolShortName: string;
  academicYear: string;
  defaultAssembly: DefaultAssemblyInfo;
  classes: SchoolClass[];
}

export interface AssemblyConfig {
  id: string;
  title: string;
  dateLabel: string;
  location: string;
  isOpen: boolean;
  updatedAt?: Date | null;
  updatedBy?: string;
}

export interface AttendanceRecord {
  id: string;
  assemblyId: string;
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  attendeeType: AttendeeType;
  attendeeName: string;
  phoneNumber: string;
  representativeRelation: string;
  notes: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface TeacherAccess {
  uid: string;
  email: string;
  displayName: string;
  role: 'teacher';
  approvedAt: Date | null;
  approvedBy: string;
}

export interface TeacherRequest {
  uid: string;
  email: string;
  displayName: string;
  status: 'pending' | 'approved';
  createdAt: Date | null;
}
