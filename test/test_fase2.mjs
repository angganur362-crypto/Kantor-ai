// Uji Tahap 7 Fase 2 — skrip Node (tanpa browser manual, sesuai PRD A-04).
// Logika murni kamera/interaksi + build + server. Menulis ../tahap7_fase2_log.txt.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { ANGLE_KAMERA, langkahLerp, posisiTur, sudutKamera, sudutTur, tujuanTercapai } from '../client/src/lib/kamera.js';
import { animasiUntukSakelar, cariKarakter, labelAwal, labelHover, labelKlik, labelLepas, labelTampil, objekUntukSakelar, rekamAwal, rekamBerhenti, rekamMulai, SAKELAR_DEFAULT } from '../client/src/lib/interaksi.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const LOG = path.join(ROOT, 'tahap7_fase2_log.txt');
const hasil = [];
let gagal = 0;
function cek(nama, ok, detail = '') {
  hasil.push(`${ok ? 'LOLOS' : 'GAGAL'}: ${nama}${detail ? ' — ' + detail : ''}`);
  if (!ok) gagal += 1;
}
function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

// 1. Kamera (PRD 11.2)
cek('Angle kamera ada 6', Object.keys(ANGLE_KAMERA).length === 6, Object.keys(ANGLE_KAMERA).join(','));
// Koordinat kamera dalam three.js (Y-up), dikonversi dari Blender (Z-up):
// Blender (x,y,z) -> three.js (x,z,-y). Kamera tidak boleh di bawah tanah.
// REDESAIN: gedung baru 24 lebar, default (0,14,30), depan (0,10,28).
cek('Angle depan posisi (0,6,18)', JSON.stringify(sudutKamera('depan').posisi) === JSON.stringify([0, 6, 18]));
cek('Angle atas posisi (0,20,2) — sedikit miring dari vertikal agar up tidak degenerat', JSON.stringify(sudutKamera('atas').posisi) === JSON.stringify([0, 20, 2]));
cek('Angle pejalan tinggi mata 1.7 (sumbu Y)', sudutKamera('pejalan').posisi[1] === 1.7);
cek('Reset = posisi default (-10,8,16)', JSON.stringify(sudutKamera('reset').posisi) === JSON.stringify([-10, 8, 16]));
cek('Sudut tidak dikenal -> null', sudutKamera('tidak-ada') === null);
let pos = [-10, 8, 16], tgt = [0, 2.5, 0];
for (let i = 0; i < 80; i++) {
  const h = langkahLerp(pos, tgt, [0, 6, 18], [0, 2.5, 0], 0.08);
  pos = h.posisi; tgt = h.target;
}
cek('Transisi lerp mencapai tujuan tanpa loncat (80 langkah)', tujuanTercapai(pos, tgt, [0, 6, 18], [0, 2.5, 0]), `sisa ${pos.map((v) => v.toFixed(2))}`);
cek('Lerp 1 langkah bergerak sebagian (tidak loncat)', (() => {
  const h = langkahLerp([0, 0, 0], [0, 0, 0], [10, 0, 0], [0, 0, 0], 0.08);
  return h.posisi[0] > 0 && h.posisi[0] < 10;
})());
cek('Tur 360: sudut bertambah 2π dalam 60 detik', Math.abs(sudutTur(60) - sudutTur(0) - Math.PI * 2) < 1e-9);
cek('Tur 360: posisi di radius 19, tinggi 10 (bidang XZ, Y=tinggi)', (() => {
  const p = posisiTur(0);
  return Math.abs(Math.hypot(p[0], p[2]) - 19) < 1e-9 && p[1] === 10;
})());

// 2. Sakelar (PRD 11.4) — REDESAIN: sakelar Lalu Lintas dan Adegan Pejalan
// DIHAPUS (model baru tanpa kendaraan dan tanpa animasi baked). Hanya Sorot Agen.
cek('Sakelar laluLintas sudah dihapus (objek kosong)', objekUntukSakelar('laluLintas').length === 0);
cek('Sakelar pejalan sudah dihapus (objek kosong)', objekUntukSakelar('pejalan').length === 0);
cek('Animasi laluLintas sudah dihapus (clip kosong)', animasiUntukSakelar('laluLintas').length === 0);
cek('Animasi pejalan sudah dihapus (clip kosong)', animasiUntukSakelar('pejalan').length === 0);
cek('SAKELAR_DEFAULT hanya Sorot Agen', Object.keys(SAKELAR_DEFAULT).length === 1 && SAKELAR_DEFAULT.sorotAgen === true);

// 3. Label agen (PRD 11.5)
let st = labelAwal();
cek('Label awal: tidak tampil', labelTampil(st) === null);
st = labelHover(st, 'Angga');
cek('Hover Angga -> tampil Angga', labelTampil(st) === 'Angga');
st = labelKlik(st, 'Angga');
cek('Klik Angga -> pin Angga', st.pin === 'Angga');
st = labelHover(st, 'Citra');
cek('Pin Angga bertahan saat hover Citra', labelTampil(st) === 'Angga');
st = labelKlik(st, 'Angga');
cek('Klik Angga yang di-pin -> lepas', st.pin === null);
st = labelKlik(st, 'Vina');
st = labelLepas(st);
cek('Lepas pin -> tidak tampil', labelTampil(st) === null);
cek('cariKarakter dari mesh anak Karakter_Angga', cariKarakter({ name: 'mesh', parent: { name: 'Karakter_Angga', parent: null } }) === 'Angga');
cek('cariKarakter objek bukan karakter -> null', cariKarakter({ name: 'Meja_Angga', parent: null }) === null);

// 4. Rekam tur (PRD 11.3)
const r0 = rekamAwal();
cek('Rekam awal idle (Node: MediaRecorder tidak ada)', r0.status === 'idle');
cek('Rekam mulai tanpa MediaRecorder -> tidak-didukung', rekamMulai(r0).status === 'tidak-didukung');
cek('Rekam berhenti saat idle -> tetap idle', rekamBerhenti(r0).status === 'idle');

// 5. Build + bundle memuat fitur Fase 2
const distDir = path.join(ROOT, 'dist', 'assets');
const jsFiles = fs.existsSync(distDir) ? fs.readdirSync(distDir).filter((f) => f.endsWith('.js')) : [];
const bundle = jsFiles.map((f) => fs.readFileSync(path.join(distDir, f), 'utf-8')).join('\n');
cek('Bundle build ada', jsFiles.length > 0);
cek('Bundle memuat "Mulai Tur 360"', bundle.includes('Mulai Tur 360'));
cek('Bundle memuat "Sorot Agen"', bundle.includes('Sorot Agen'));
cek('Bundle memuat "Mata Pejalan"', bundle.includes('Mata Pejalan'));
cek('Bundle TIDAK memuat tombol "Lalu Lintas"', !bundle.includes('Lalu Lintas'));
cek('Bundle TIDAK memuat tombol "Adegan Pejalan"', !bundle.includes('Adegan Pejalan'));
cek('Bundle memuat MediaRecorder (rekam)', bundle.includes('MediaRecorder'));

// 6. Server Express (port uji 3102)
const PORT = 3102;
const server = spawn('node', ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
try {
  await tunggu(2500);
  const base = `http://localhost:${PORT}`;
  const health = await fetch(`${base}/api/health`).then((r) => r.json());
  cek('GET /api/health status ok', health.status === 'ok');
  const html = await fetch(`${base}/`).then((r) => r.text());
  cek('GET / menyajikan index.html', html.includes('Kantor AI'));
  const glbRes = await fetch(`${base}/kantor-ai.glb`);
  cek('GET /kantor-ai.glb 200', glbRes.status === 200);
} catch (e) {
  cek('Server Express merespons', false, String(e));
} finally {
  server.kill();
  await tunggu(500);
}

const ringkasan = [
  'TAHAP7_FASE2_UJI',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  'Catatan: uji ini skrip Node saja (logika kamera/interaksi, build, HTTP server). Tur 360 berhenti saat kamera manual, rekam video (.webm), dan label pin/hover di browser HP BELUM TERVERIFIKASI (pelaksana tidak membuka browser manual, sesuai PRD A-04).',
  'Progres label tidak dibuat-buat: tugas dan progres baru ada di Tahap 7 Fase 3, label Fase 2 menampilkan nama/area/lantai/status saja.',
  'File Tahap 1-6 tidak diubah.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
