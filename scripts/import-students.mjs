import fs from 'node:fs';
import path from 'node:path';

const csvPath = path.resolve('public/data/students-template.csv');
const jsonPath = path.resolve('public/data/students.json');
const checkOnly = process.argv.includes('--check');

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      row.push(value.trim());
      value = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(value.trim());
      if (row.some((item) => item !== '')) rows.push(row);
      row = [];
      value = '';
    } else {
      value += char;
    }
  }

  if (value !== '' || row.length > 0) {
    row.push(value.trim());
    if (row.some((item) => item !== '')) rows.push(row);
  }

  return rows;
}

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

if (!fs.existsSync(csvPath)) {
  fail(`File CSV tidak ditemukan: ${csvPath}`);
}

const csvText = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
const rows = parseCsv(csvText);
if (rows.length < 2) fail('CSV belum berisi data siswa.');

const headers = rows[0];
const requiredHeaders = [
  'level',
  'rombel',
  'nis',
  'nisn',
  'namaLengkap',
  'namaWaliMurid',
];
for (const header of requiredHeaders) {
  if (!headers.includes(header)) fail(`Kolom wajib "${header}" tidak ada pada CSV.`);
}

const existingText = fs.readFileSync(jsonPath, 'utf8').replace(/^\uFEFF/, '');
const existing = JSON.parse(existingText);
const classes = new Map();
const usedIds = new Set();
const usedNis = new Set();

for (let index = 1; index < rows.length; index += 1) {
  const values = rows[index];
  const record = Object.fromEntries(headers.map((header, i) => [header, values[i] || '']));
  const levelMatch = String(record.level).match(/([1-6])/);
  const rombelMatch = String(record.rombel).match(/([1-6])\s*([A-D])/i);
  const level = levelMatch?.[1] || rombelMatch?.[1] || '';
  const rombelLetter = rombelMatch?.[2]?.toUpperCase() || '';
  if (!level) fail(`Baris ${index + 1}: level harus 1 sampai 6.`);
  if (!/^[A-D]$/.test(rombelLetter)) fail(`Baris ${index + 1}: rombel harus A, B, C, atau D.`);
  if (!record.nis) fail(`Baris ${index + 1}: NIS wajib diisi.`);
  if (!record.nisn) fail(`Baris ${index + 1}: NISN wajib diisi.`);
  if (!record.namaLengkap) fail(`Baris ${index + 1}: namaLengkap wajib diisi.`);
  if (!record.namaWaliMurid) fail(`Baris ${index + 1}: namaWaliMurid wajib diisi.`);

  if (usedNis.has(record.nis)) fail(`Baris ${index + 1}: NIS "${record.nis}" duplikat.`);
  usedNis.add(record.nis);

  const rombel = `${level}${rombelLetter}`;
  const classId = `kelas-${level}-${rombelLetter.toLowerCase()}`;
  if (!classes.has(classId)) {
    classes.set(classId, {
      id: classId,
      name: rombel,
      level: `Kelas ${level}`,
      rombel,
      homeroomTeacher: record.waliKelas || '',
      students: [],
    });
  }

  const studentId = `s-${record.nis}`;
  if (usedIds.has(studentId)) fail(`Baris ${index + 1}: ID siswa "${studentId}" duplikat.`);
  usedIds.add(studentId);

  classes.get(classId).students.push({
    id: studentId,
    name: record.namaLengkap,
    fullName: record.namaLengkap,
    nis: record.nis,
    nisn: record.nisn,
    parentName: record.namaWaliMurid,
    mamaName: record.mamaName || record.namaWaliMurid,
    mamaPhone: record.mamaPhone || '',
    papaName: record.papaName || '',
    papaPhone: record.papaPhone || '',
  });
}

for (let level = 1; level <= 6; level += 1) {
  for (const letter of ['A', 'B', 'C', 'D']) {
    const classId = `kelas-${level}-${letter.toLowerCase()}`;
    if (!classes.has(classId)) {
      classes.set(classId, {
        id: classId,
        name: `${level}${letter}`,
        level: `Kelas ${level}`,
        rombel: `${level}${letter}`,
        homeroomTeacher: '',
        students: [],
      });
    }
  }
}

const output = {
  ...existing,
  classes: Array.from(classes.values()).sort((a, b) => {
    const levelA = Number.parseInt(String(a.level).match(/([1-6])/)?.[1] || '0', 10);
    const levelB = Number.parseInt(String(b.level).match(/([1-6])/)?.[1] || '0', 10);
    if (levelA !== levelB) return levelA - levelB;
    return String(a.rombel || a.name).localeCompare(String(b.rombel || b.name), 'id');
  }).map((cls) => ({
    ...cls,
    students: [...cls.students].sort((a, b) =>
      String(a.fullName || a.name).localeCompare(String(b.fullName || b.name), 'id', {
        sensitivity: 'base',
      })
    ),
  })),
};

if (checkOnly) {
  const total = output.classes.reduce((sum, cls) => sum + cls.students.length, 0);
  console.log(`Valid: ${output.classes.length} rombel, ${total} siswa.`);
  process.exit(0);
}

fs.writeFileSync(jsonPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
const total = output.classes.reduce((sum, cls) => sum + cls.students.length, 0);
console.log(`Berhasil: ${output.classes.length} rombel, ${total} siswa.`);
console.log(`Data disimpan ke ${jsonPath}`);
