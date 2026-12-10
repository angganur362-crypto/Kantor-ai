# Kantor AI — Aplikasi Web

Tahap 7 Fase 1: muat `.glb` dan preset cahaya.

## Stack

- React + three.js (`@react-three/fiber`, `@react-three/drei`)
- Server lokal Express
- Penyimpanan lokal (JSON di `data/`, pilihan preset di `localStorage` browser)

## Menjalankan

```bash
npm install
npm run build
npm start
```

Buka `http://localhost:3000` di browser. Port dapat diubah dengan `PORT=3001 npm start`.

Pengembangan (Vite, port 5173, proxy `/api` ke server):

```bash
npm run dev
```

## Deployment (Render, paket gratis)

Aplikasi ini siap deploy sebagai satu Web Service Node (frontend + API satu origin, port dari `PORT`).

1. Kode ada di repo Git (`git init` sudah dilakukan di folder ini; commit awal tersedia).
2. Buat repo kosong di GitHub, lalu push dari mesin ini:
   ```bash
   git remote add origin https://github.com/<akun>/<repo>.git
   git push -u origin main
   ```
   (Butuh token GitHub pemilik untuk push; atau unggah berkas repo lewat web GitHub.)
3. Di [Render](https://render.com) → New → Web Service → pilih repo → Render membaca `render.yaml` (Blueprint): build `npm install && npm run build`, start `npm start`. Alamat jadinya `https://kantor-ai.onrender.com` (atau sesuai nama service).
4. Buka alamat itu di HP dan periksa panel + kantor 3D.

Batasan paket gratis Render: disk bersifat sementara — data yang dibuat di aplikasi (tugas, agen, proyek, chat) kembali ke keadaan awal bila service restart atau deploy ulang; service tidur setelah 15 menit tanpa kunjungan (bangun lagi sekitar satu menit saat dibuka). Untuk data yang tetap tersimpan, pakai paket berbayar dengan Persistent Disk.

## Uji (Tahap 7 Fase 1–7) dan audit (Tahap 8)

```bash
npm run build
npm test
node test/test_tahap8_audit.mjs
```

Laporan akhir: `tahap8_laporan_akhir.md`. Audit Tahap 8: build lolos, 288/288 uji fase lolos, 37/37 pemeriksaan audit lolos setelah 4 perbaikan (fallback berkas statis, sakelar animasi saat tab kembali, komentar, batas JSON 1 MB). Tampilan di browser HP belum terverifikasi oleh pelaksana (hanya skrip, sesuai PRD A-04); tautan publik sementara gagal dibuat (jaringan VM memblokir Cloudflare Tunnel, localtunnel, dan localhost.run).

Uji berupa skrip Node: build, berkas, logika preset real time, logika kamera/interaksi, logika tugas, logika agen/tim, logika meter token/ringkasan, logika router, logika gerak/proyek/handoff/rapat, API, penjadwal, dan HTTP server. Hasil di `tahap7_fase1_log.txt`, `tahap7_fase2_log.txt`, `tahap7_fase3_log.txt`, `tahap7_fase4_log.txt`, `tahap7_fase5_log.txt`, `tahap7_fase6_log.txt`, `tahap7_fase7_log.txt`. Tampilan di browser HP belum terverifikasi oleh pelaksana (hanya skrip, sesuai PRD A-04); tautan publik sementara gagal dibuat (jaringan VM memblokir Cloudflare Tunnel, localtunnel, dan localhost.run).

## Proyek konten, handoff, chat/rapat, gerak karakter (Tahap 7 Fase 7)

- Proyek konten (animasi viral): folder output otomatis di `data/proyek/<slug>/` dengan 6 tahap (01-ide, 02-naskah, 03-storyboard, 04-animasi, 05-edit, 06-publikasi). Berkas hanya .txt/.md; berkas yang sudah ada ditolak (409) tanpa konfirmasi timpa. Folder tidak disajikan statis — hanya lewat API.
- Handoff antar-agen: tugas pindah hanya setelah disetujui manual. Setelah 3x ditolak, handoff untuk tugas itu dihentikan (429).
- Chat langsung: pesan pemilik ke agen tersimpan; balasan agen hanya dari router AI (Fase 6) — tanpa provider, tidak ada balasan palsu. Rapat: peserta minimal 2, batas giliran (bawaan 10); saat batas tercapai rapat menutup otomatis dan notulen dibuat; notulen disimpan ke folder proyek bila rapat terkait proyek.
- Gerak karakter (rekomendasi Muse): dihitung di aplikasi memakai animasi .glb yang sudah ada (Vina loop L1, Budi tangga) — jalur dari titik terverifikasi Blender (loop L1 + 16 anak tangga); pindah lantai hanya lewat tangga; tanpa teleport; tujuan baru dihitung dari posisi saat ini; delta waktu dijepit 0,05 detik dan animasi dijeda saat tab tersembunyi; pose berdiri/berjalan/naik tangga dengan crossfade 1,5 detik saat kembali ke loop. Pose "duduk" belum ada klip animasinya di .glb.
- Data tersimpan di `data/proyek.json`, `data/handoff.json`, `data/chat.json`, `data/rapat.json`. API: `/api/proyek`, `/api/proyek/:id/berkas`, `/api/handoff`, `/api/handoff/:id/setuju|tolak`, `/api/chat/:agen`, `/api/rapat`, `/api/rapat/:id/giliran|selesai`.

## Provider AI & router (Tahap 7 Fase 6)

- Provider: tambah provider OpenAI-compatible (nama, base URL, nama model diisi pemilik, kunci API). Kunci dienkripsi AES-256-GCM (kunci server di `data/.kunci-server`, dibuat sekali, bukan di kode), disamarkan di UI (4 karakter terakhir), tidak pernah di log/ekspor. Uji koneksi ke `/v1/models`.
- Router fallback: urutan provider/model dapat diatur (naik/turun/hapus). Pindah otomatis saat gagal, kena batas (429), atau tidak merespons (timeout 15 detik, `ROUTER_TIMEOUT_MS`). Uji router menampilkan model yang benar-benar menjawab, percobaan tiap entri, dan token dari data provider (dicatat ke meter bila agen dipilih).
- Sign in with ChatGPT plan: diizinkan pemilik, TAPI cara resmi tertulis belum disampaikan — tidak ada alur sign-in ChatGPT di sini.
- Log aktivitas: `GET /api/log` (filter jenis/agen), ekspor `.json`. Tercatat: provider, router, dan percobaan fallback.
- Data tersimpan di `data/provider.json`, `data/log.json`. API: `GET/POST/DELETE /api/provider`, `POST /api/provider/:id/uji`, `GET/POST /api/router`, `POST /api/router/uji`, `GET /api/log`, `GET /api/log/ekspor`.

## Meter token & ringkasan kemajuan (Tahap 7 Fase 5)

- Meter token mulai 0 dengan sumber "Belum ada data provider" — tidak ada angka pemakaian yang dibuat-buat. Pemakaian hanya tercatat dari kejadian provider nyata (`POST /api/token/catat`, dipakai Fase 6).
- Batas harian/bulanan dapat diatur (0 = tanpa batas); pencatatan yang melewati batas ditolak (429) dan tidak tercatat.
- Ringkasan kemajuan dari data tugas nyata: total/selesai/berjalan/antre/gagal, selesai hari ini, tingkat selesai (%), per agen.
- Data tersimpan di `data/token.json`. API: `GET /api/token`, `POST /api/token/batas`, `POST /api/token/catat`, `GET /api/ringkasan`.

## Manajemen agen, tim, templat (Tahap 7 Fase 4)

- Agen: tambah dari slot cadangan (maks 12 aktif, ditegakkan server), nonaktifkan dengan konfirmasi (ditolak bila sedang menjalankan tugas). Agen nonaktif karakternya disembunyikan di scene 3D.
- Kustomisasi per agen: warna seragam, gender, model rambut, hijab, peci — pratinjau 2D langsung. Model 3D di scene tetap dari Blender (Tahap 5).
- Skill per agen: tambah (tulis atau unggah .txt/.md), ubah, nonaktifkan, hapus. Skill hanya data teks, tidak pernah dijalankan sebagai kode. Rapikan dengan AI menunggu provider (Fase 6).
- Tim: buat tim, tambah/keluarkan anggota, hapus tim. Templat (Tim Episode Short, Pimpinan, Produksi, Kreatif) hanya mengatur anggota berdasar peran — tidak pernah mengisi skill.
- Data tersimpan di `data/agen.json` (dibuat otomatis dari slots.json + peran awal). API: `GET /api/agen`, `POST /api/agen/aktifkan`, `POST /api/agen/:nama/nonaktifkan`, `PATCH /api/agen/:nama`, `.../skill`, `GET/POST/DELETE /api/tim`, `POST /api/tim/terapkan-templat`, `GET /api/templat`.

## Sistem tugas (Tahap 7 Fase 3)

- Status nyata: antre, berjalan, selesai, gagal. Status hanya berubah dari aksi pemilik atau jadwal jatuh tempo; setiap perubahan tercatat di riwayat tugas dengan waktu.
- Buat tugas: judul, agen (12 aktif), jadwal mulai (opsional), centang Lembur. Filter per status/agen.
- Penjadwal server (tiap 5 detik): tugas antre yang jadwalnya jatuh tempo mulai otomatis — kecuali jam istirahat malam (18:00–06:00) tanpa lembur.
- Label agen kini menampilkan tugas aktif agen dari data nyata (judul + status). Progres tetap tidak dibuat-buat.
- Data tersimpan di `data/tugas.json` (dibuat saat tugas pertama dibuat). API: `GET/POST /api/tugas`, `PATCH/DELETE /api/tugas/:id`.

## Interaksi (Tahap 7 Fase 2)

- Kamera: Depan, Dari Atas, Samping Kanan/Kiri, Belakang, Mata Pejalan, Reset (tombol R), transisi halus.
- Tur 360 (berhenti saat kamera digerakkan manual) dan Rekam Tur menjadi video `.webm`.
- Sakelar: Sorot Agen (cincin kuning di slot), Adegan Pejalan (Vina/Budi), Lalu Lintas (mobil/motor) — mati penuh.
- Label agen: hover/klik karakter untuk pin (klik lagi untuk lepas); menampilkan nama, area, lantai, status, kerja/istirahat. Tugas dan progres baru ada di Fase 3 — tidak dibuat-buat.

## Data

- `client/public/kantor-ai.glb` — model 3D (Tahap 6, 581 KB)
- `data/slots.json` — 14 slot (12 aktif)
- `data/preset_cahaya.json` — preset siang/sore/malam, real time
- `data/koordinat_terukur.json` — koordinat lantai/tangga/pintu dari .glb

## Preset cahaya (real time)

- Siang 06:00–15:00, Sore 15:00–18:00, Malam 18:00–06:00
- Agen kerja pagi–sore, malam istirahat, lembur jika pekerjaan belum selesai.
- Pilihan preset tersimpan di `localStorage` (`kantor-ai-preset`).
