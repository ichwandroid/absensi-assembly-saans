# SAANS Assembly Attendance

Aplikasi pencatatan kehadiran orang tua/wali saat acara Assembly di Sekolah Alam Anak Saleh (SAANS).

## Fitur

- Form kehadiran orang tua, wali, atau perwakilan
- Pemilihan kelas dan siswa berdasarkan data roster sekolah
- Login guru/admin menggunakan akun Google
- Pembuatan dan pencetakan halaman kode QR
- Rekap kehadiran berdasarkan Assembly dan kelas
- Penyimpanan data ke Firebase Firestore

## Teknologi

- React 19 dan TypeScript
- Vite
- Tailwind CSS
- Firebase Authentication
- Cloud Firestore
- Firebase Hosting

## Persyaratan

- Node.js 20 atau lebih baru
- Akun Firebase dengan akses ke proyek aplikasi
- Firebase CLI untuk deployment

## Menjalankan Secara Lokal

1. Install dependensi:

   ```bash
   npm install
   ```

2. Pastikan konfigurasi Firebase tersedia di `firebase-applet-config.json`.

3. Jalankan aplikasi:

   ```bash
   npm run dev
   ```

4. Buka `http://localhost:3000`.

## Perintah Proyek

```bash
npm run dev      # Jalankan server pengembangan
npm run build    # Buat build produksi ke folder dist
npm run preview  # Pratinjau build produksi
npm run lint     # Jalankan pemeriksaan TypeScript
npm run clean    # Hapus folder dist dan server.js
```

## Data dan Firebase

- Data kelas dan siswa dimuat dari `public/data/students.json`.
- Konfigurasi Firebase tersimpan di `firebase-applet-config.json`.
- Data kehadiran disimpan ke collection `attendances`.
- Konfigurasi acara disimpan ke collection `assemblies`.
- Peraturan akses Firestore didefinisikan di `firestore.rules`.

Jangan menyimpan API key layanan rahasia atau kredensial administrator di source code atau variabel lingkungan yang diakses browser.

## Build dan Deployment

Build aplikasi:

```bash
npm run build
```

Deploy ke Firebase Hosting:

```bash
firebase deploy --only hosting
```

Deploy aturan Firestore sekaligus:

```bash
firebase deploy --only firestore:rules
```
