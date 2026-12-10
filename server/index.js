// Server lokal Express — Kantor AI (Tahap 7 Fase 1-7; Tahap 8 audit)
// Menyajikan aplikasi (dist/) dan API data lokal (slots, preset, koordinat, tugas, agen, tim).
// Tidak ada kunci API atau data rahasia di server ini.
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buatTokoTugas } from './tugas.js';
import { buatTokoAgen } from './agen.js';
import { buatTokoToken } from './token.js';
import { buatTokoProvider } from './provider.js';
import { buatTokoProyek } from './proyek.js';
import { buatTokoHandoff } from './handoff.js';
import { buatTokoChat } from './chat.js';
import { TEMPLAT_TIM } from '../client/src/lib/agen.js';
import { ringkasanKemajuan } from '../client/src/lib/token.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 3000;
const DIST = path.join(__dirname, '..', 'dist');
// DATA_DIR dapat diarahkan ke folder lain (dipakai skrip uji agar data asli tidak tercampur).
const DATA = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DATA_UTAMA = path.join(__dirname, '..', 'data');

function bacaJson(nama) {
  // Berkas statis (slots/preset/koordinat) tinggal di data utama; bila DATA_DIR
  // uji tidak memilikinya, pakai data utama (bukan 500). Ditemukan di audit Tahap 8.
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA, nama), 'utf-8'));
  } catch {
    return JSON.parse(fs.readFileSync(path.join(DATA_UTAMA, nama), 'utf-8'));
  }
}

const tokoAgen = buatTokoAgen(DATA, DATA_UTAMA);
// Validasi tugas memakai daftar agen aktif dari toko agen (maks 12).
const tokoTugas = buatTokoTugas(DATA, () => tokoAgen.agenAktif());
const tokoToken = buatTokoToken(DATA, () => tokoAgen.agenAktif());
const tokoProvider = buatTokoProvider(DATA, () => tokoAgen.agenAktif(), (catatan) => tokoToken.catat(catatan));
const tokoProyek = buatTokoProyek(DATA, () => tokoAgen.agenAktif());
const tokoHandoff = buatTokoHandoff(DATA, () => tokoAgen.agenAktif(), tokoTugas);
const tokoChat = buatTokoChat(DATA, () => tokoAgen.agenAktif(), (p) => tokoProvider.jalankanRouter(p), tokoProyek);

// Penjadwal: tiap 5 detik, mulai tugas antre yang jadwalnya jatuh tempo
// (tidak memulai di jam istirahat malam tanpa lembur — lihat server/tugas.js).
setInterval(() => {
  try {
    tokoTugas.prosesJadwal(new Date());
  } catch (e) {
    console.error('Penjadwal tugas gagal:', e.message);
  }
}, 5000);

app.use(express.json({ limit: '1mb' })); // cukup untuk naskah .md panjang (audit Tahap 8)

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', tahap: '7 Fase 7', waktu: new Date().toISOString() });
});

app.get('/api/slots', (req, res) => {
  res.json(bacaJson('slots.json'));
});

app.get('/api/preset', (req, res) => {
  res.json(bacaJson('preset_cahaya.json'));
});

app.get('/api/koordinat', (req, res) => {
  res.json(bacaJson('koordinat_terukur.json'));
});

// --- Sistem tugas (PRD 11.13) ---
app.get('/api/tugas', (req, res) => {
  let daftar = tokoTugas.muat();
  if (req.query.agen) daftar = daftar.filter((t) => t.agen === req.query.agen);
  if (req.query.status) daftar = daftar.filter((t) => t.status === req.query.status);
  res.json(daftar);
});

app.post('/api/tugas', (req, res) => {
  const hasil = tokoTugas.tambah(req.body || {});
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.status(201).json(hasil.tugas);
});

app.patch('/api/tugas/:id', (req, res) => {
  const hasil = tokoTugas.ubahStatus(req.params.id, (req.body || {}).status, (req.body || {}).kejadian || 'manual');
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.tugas);
});

app.delete('/api/tugas/:id', (req, res) => {
  const hasil = tokoTugas.hapus(req.params.id);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.tugas);
});

// --- Agen (PRD 11.6, 11.7, 11.8) ---
app.get('/api/agen', (req, res) => {
  res.json(tokoAgen.muat());
});

app.post('/api/agen/aktifkan', (req, res) => {
  const hasil = tokoAgen.aktifkan((req.body || {}).slot, (req.body || {}).nama, (req.body || {}).peran);
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.status(201).json(hasil.agen);
});

app.post('/api/agen/:nama/nonaktifkan', (req, res) => {
  const hasil = tokoAgen.nonaktifkan(req.params.nama);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.agen);
});

app.patch('/api/agen/:nama', (req, res) => {
  const hasil = tokoAgen.ubahKustomisasi(req.params.nama, (req.body || {}).kustomisasi || {});
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.agen);
});

// --- Skill agen (PRD 11.8): hanya data teks, tidak pernah dijalankan sebagai kode ---
app.post('/api/agen/:nama/skill', (req, res) => {
  const hasil = tokoAgen.tambahSkill(req.params.nama, req.body || {});
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.status(201).json(hasil.skill);
});

app.patch('/api/agen/:nama/skill/:id', (req, res) => {
  const hasil = tokoAgen.ubahSkill(req.params.nama, req.params.id, req.body || {});
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.skill);
});

app.delete('/api/agen/:nama/skill/:id', (req, res) => {
  const hasil = tokoAgen.hapusSkill(req.params.nama, req.params.id);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.skill);
});

// --- Tim dan templat (PRD 11.9) ---
app.get('/api/templat', (req, res) => {
  // Templat adalah konstanta, bukan data pengguna.
  res.json(TEMPLAT_TIM);
});

app.get('/api/tim', (req, res) => {
  res.json(tokoAgen.muat().tim);
});

app.post('/api/tim', (req, res) => {
  const hasil = tokoAgen.buatTim((req.body || {}).nama);
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.status(201).json(hasil.tim);
});

app.delete('/api/tim/:id', (req, res) => {
  const hasil = tokoAgen.hapusTim(req.params.id);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.tim);
});

app.post('/api/tim/:id/anggota', (req, res) => {
  const hasil = tokoAgen.ubahAnggotaTim(req.params.id, (req.body || {}).nama, true);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.tim);
});

app.delete('/api/tim/:id/anggota/:nama', (req, res) => {
  const hasil = tokoAgen.ubahAnggotaTim(req.params.id, req.params.nama, false);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.tim);
});

app.post('/api/tim/terapkan-templat', (req, res) => {
  const hasil = tokoAgen.terapkanTemplat((req.body || {}).templatId, (req.body || {}).namaTim);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil);
});

// --- Meter token dan ringkasan kemajuan (PRD 11.15) ---
app.get('/api/token', (req, res) => {
  res.json(tokoToken.meter());
});

app.post('/api/token/batas', (req, res) => {
  const hasil = tokoToken.aturBatas((req.body || {}).batasHarian, (req.body || {}).batasBulanan);
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.json(hasil.meter);
});

// Catat pemakaian nyata dari provider (dipakai Fase 6; tidak ada pemakaian yang dibuat-buat).
app.post('/api/token/catat', (req, res) => {
  const hasil = tokoToken.catat(req.body || {});
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.status(201).json(hasil);
});

app.get('/api/ringkasan', (req, res) => {
  res.json(ringkasanKemajuan(tokoTugas.muat(), new Date()));
});

// --- Provider AI dan router fallback (PRD 11.10, 11.11) ---
app.get('/api/provider', (req, res) => {
  res.json(tokoProvider.daftarProvider());
});

app.post('/api/provider', (req, res) => {
  const hasil = tokoProvider.tambahProvider(req.body || {});
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.status(201).json(hasil.provider);
});

app.delete('/api/provider/:id', (req, res) => {
  const hasil = tokoProvider.hapusProvider(req.params.id);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.provider);
});

app.post('/api/provider/:id/uji', async (req, res) => {
  const hasil = await tokoProvider.ujiKoneksi(req.params.id);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil);
});

app.get('/api/router', (req, res) => {
  res.json(tokoProvider.muat().router);
});

app.post('/api/router', (req, res) => {
  const hasil = tokoProvider.aturRouter((req.body || {}).urutan);
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.json(hasil.router);
});

app.post('/api/router/uji', async (req, res) => {
  const hasil = await tokoProvider.jalankanRouter(req.body || {});
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat, percobaan: hasil.percobaan || [] });
  res.json(hasil);
});

// --- Log aktivitas (PRD 11.17, bagian log) ---
app.get('/api/log', (req, res) => {
  res.json(tokoProvider.bacaLog({ jenis: req.query.jenis, agen: req.query.agen, limit: req.query.limit }));
});

app.get('/api/log/ekspor', (req, res) => {
  const daftar = tokoProvider.bacaLog({ jenis: req.query.jenis, agen: req.query.agen, limit: 500 });
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="log-kantor-ai.json"');
  res.send(JSON.stringify(daftar, null, 2));
});

// --- Proyek konten (PRD 11.12) ---
app.get('/api/proyek', (req, res) => {
  res.json(tokoProyek.muat());
});

app.post('/api/proyek', (req, res) => {
  const hasil = tokoProyek.buat(req.body || {});
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.status(201).json(hasil.proyek);
});

app.delete('/api/proyek/:id', (req, res) => {
  const hasil = tokoProyek.hapus(req.params.id);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.proyek);
});

app.get('/api/proyek/:id/berkas', (req, res) => {
  const hasil = tokoProyek.daftarBerkas(req.params.id);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.berkas);
});

app.post('/api/proyek/:id/berkas', (req, res) => {
  const hasil = tokoProyek.simpanBerkas(req.params.id, req.body || {});
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.status(201).json(hasil.berkas);
});

app.get('/api/proyek/:id/berkas/:tahap/:nama', (req, res) => {
  const hasil = tokoProyek.bacaBerkas(req.params.id, req.params.tahap, req.params.nama);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json({ isi: hasil.isi });
});

// --- Handoff antar-agen (PRD 11.14) ---
app.get('/api/handoff', (req, res) => {
  let daftar = tokoHandoff.muat();
  if (req.query.status) daftar = daftar.filter((h) => h.status === req.query.status);
  res.json(daftar);
});

app.post('/api/handoff', (req, res) => {
  const hasil = tokoHandoff.buat(req.body || {});
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.status(201).json(hasil.handoff);
});

app.post('/api/handoff/:id/setuju', (req, res) => {
  const hasil = tokoHandoff.putuskan(req.params.id, true);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil);
});

app.post('/api/handoff/:id/tolak', (req, res) => {
  const hasil = tokoHandoff.putuskan(req.params.id, false);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil);
});

// --- Chat langsung dan ruang rapat (PRD 11.16) ---
app.get('/api/chat/:agen', (req, res) => {
  res.json(tokoChat.riwayatChat(req.params.agen));
});

app.post('/api/chat/:agen', async (req, res) => {
  const hasil = await tokoChat.kirimChat(req.params.agen, req.body || {});
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.status(201).json(hasil);
});

app.get('/api/rapat', (req, res) => {
  res.json(tokoChat.muatRapat());
});

app.post('/api/rapat', (req, res) => {
  const hasil = tokoChat.buatRapat(req.body || {});
  if (hasil.galat) return res.status(400).json({ galat: hasil.galat });
  res.status(201).json(hasil.rapat);
});

app.post('/api/rapat/:id/giliran', (req, res) => {
  const hasil = tokoChat.tambahGiliran(req.params.id, req.body || {});
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil);
});

app.post('/api/rapat/:id/selesai', (req, res) => {
  const hasil = tokoChat.selesaikanRapat(req.params.id);
  if (hasil.galat) return res.status(hasil.kode || 400).json({ galat: hasil.galat });
  res.json(hasil.rapat);
});

app.use(express.static(DIST));
app.get('*', (req, res) => {
  res.sendFile(path.join(DIST, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Kantor AI berjalan di http://localhost:${PORT}`);
});
