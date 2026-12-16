# Security Specification: SAANS Assembly Attendance

## 1. Data Invariants
1. **Attendance Record Integrity (`attendances/{attendanceId}`)**:
   - Every attendance document ID MUST strictly match `{assemblyId}__{studentId}` (`^[a-zA-Z0-9_\-]+$`), enforcing one check-in per student per assembly and preventing arbitrary ID flooding.
   - `attendeeType` MUST be one of `mama`, `papa`, or `diwakilkan`.
   - `attendeeName` (2..120 chars) and `phoneNumber` (8..24 chars matching `^[0-9+\-\s()]+$`) are REQUIRED for ALL choices (`mama`, `papa`, and `diwakilkan`).
   - When `attendeeType == 'diwakilkan'`, `representativeRelation` MUST be a non-empty string (`>= 2` chars). When `attendeeType` is `mama` or `papa`, `representativeRelation` MUST be `""`.
   - `createdAt` on create and `updatedAt` on create/update MUST equal `request.time`.
   - Unauthenticated parents can ONLY `create` an attendance submission when the assembly is not closed (`!exists(...) || get(...).data.isOpen == true`). Parents can NEVER `get`, `list`, `update`, or `delete` attendance records (preventing PII exposure).
2. **Assembly Configuration (`assemblies/{assemblyId}`)**:
   - Public `get` is permitted for a valid `assemblyId` so the QR form displays the active event title, date, location, and open status.
   - Only the verified admin (`opsdanaksaleh@gmail.com` with `email_verified == true`) can create or update assembly configuration.
3. **Teacher RBAC (`teachers/{teacherId}` & `teacherRequests/{requestId}`)**:
   - Verified teachers can submit a `pending` access request only for their own `uid` and verified `email`.
   - Only the verified admin can approve requests, list teachers, or grant/revoke teacher access.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection**: Attendance create with extra ghost field `isApproved: true` -> MUST return `PERMISSION_DENIED`.
2. **Missing Representative Relation**: Attendance create with `attendeeType: 'diwakilkan'` and `representativeRelation: ''` -> MUST return `PERMISSION_DENIED`.
3. **Empty Attendee Name or Invalid Phone**: Attendance create with `attendeeType: 'mama'` and `attendeeName: ''` or `phoneNumber: 'abc'` -> MUST return `PERMISSION_DENIED`.
4. **Path/Payload Mismatch**: Attendance create at `/attendances/fake_id` with `assemblyId: 'assembly-aktif'` and `studentId: 's-101'` -> MUST return `PERMISSION_DENIED`.
5. **Client Timestamp Forgery**: Attendance create with client-supplied `createdAt` != `request.time` -> MUST return `PERMISSION_DENIED`.
6. **Oversized String DoS**: Attendance create with 5000-character `notes` or `studentName` -> MUST return `PERMISSION_DENIED`.
7. **Unauthenticated List Scrape**: Unauthenticated `list` query on `/attendances` -> MUST return `PERMISSION_DENIED`.
8. **Unverified Admin Email Spoof**: User with `email: 'opsdanaksaleh@gmail.com'` and `email_verified: false` attempting to list `/attendances` -> MUST return `PERMISSION_DENIED`.
9. **Self-Granted Teacher Role**: Non-admin signed-in user attempting to write `/teachers/{theirUid}` -> MUST return `PERMISSION_DENIED`.
10. **Pre-Approved Request Spoof**: User submitting `/teacherRequests/{uid}` with `status: 'approved'` -> MUST return `PERMISSION_DENIED`.
11. **Immutable Field Tampering**: Teacher updating an attendance record's `studentId` or `createdAt` -> MUST return `PERMISSION_DENIED`.
12. **Closed Assembly Bypass**: Parent creating an attendance record when `assemblies/assembly-aktif.isOpen == false` -> MUST return `PERMISSION_DENIED`.
