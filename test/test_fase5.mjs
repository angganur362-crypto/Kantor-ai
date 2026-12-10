// Uji Tahap 7 Fase 5 — skrip Node (tanpa browser manual, sesuai PRD A-04).
// Logika meter token + ringkasan kemajuan + API server. Menulis ../tahap7_fase5_log.txt.
// Server uji memakai DATA_DIR sementara agar data asli tidak tercampur.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { cekBatas, formatToken, pemakaianPerAgen, ringkasanKemajuan } from '../client/src/lib/token.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const LOG = path.join(ROOT, 'tahap7_fase5_log.txt');
const DATA_UJI = path.join(__dirname, 'tmp-data');
const hasil = [];
let gagal = 0;
function cek(nama, ok, detail = '') {
  hasil.push(`${ok ? 'LOLOS' : 'GAGAL'}: ${nama}${detail ? ' — ' + detail : ''}`);
  if (!ok) gagal += 1;
}
function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

// 1. Logika murni
cek('Tanpa batas: selalu boleh', cekBatas(999999, 0).boleh && cekBatas(999999, null).boleh);
cek('Dalam batas: boleh, sisa dihitung', (() => { const r = cekBatas(400, 1000, 100); return r.boleh && r.sisa === 600; })());
cek('Melewati batas: tidak boleh', !cekBatas(950, 1000, 100).boleh);
cek('Tepat di batas: boleh', cekBatas(900, 1000, 100).boleh);
cek('Pemakaian per agen dijumlah', JSON.stringify(pemakaianPerAgen([{ agen: 'Vina', token: 100 }, { agen: 'Vina', token: 50 }, { agen: 'Yoga', token: 200 }])) === JSON.stringify({ Vina: 150, Yoga: 200 }));
cek('Format token id-ID', formatToken(1234567) === '1.234.567');
const tugasContoh = [
  { agen: 'Vina', status: 'selesai', selesai: '2026-12-11T01:00:00.000Z' },
  { agen: 'Vina', status: 'selesai', selesai: '2026-12-10T01:00:00.000Z' },
  { agen: 'Vina', status: 'berjalan' },
  { agen: 'Yoga', status: 'antre' },
  { agen: 'Yoga', status: 'gagal' }
];
const ring = ringkasanKemajuan(tugasContoh, new Date('2026-12-11T05:00:00.000Z'));
cek('Ringkasan: total 5', ring.total === 5);
cek('Ringkasan: selesai 2, berjalan 1, antre 1, gagal 1', ring.selesai === 2 && ring.berjalan === 1 && ring.antre === 1 && ring.gagal === 1);
cek('Ringkasan: selesai hari ini 1', ring.selesaiHariIni === 1);
cek('Ringkasan: tingkat selesai 40% (data nyata)', ring.tingkatSelesai === 40);
cek('Ringkasan per agen benar', ring.perAgen.Vina.total === 3 && ring.perAgen.Vina.selesai === 2 && ring.perAgen.Yoga.total === 2);
cek('Ringkasan kosong: total 0, tingkat 0%', (() => { const r = ringkasanKemajuan([]); return r.total === 0 && r.tingkatSelesai === 0; })());

// 2. API server (port uji 3105, DATA_DIR sementara)
fs.rmSync(DATA_UJI, { recursive: true, force: true });
fs.mkdirSync(DATA_UJI, { recursive: true });
const PORT = 3105;
const server = spawn('node', ['server/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA_UJI }
});
const base = `http://localhost:${PORT}`;
async function api(p, opsi = {}) {
  const r = await fetch(`${base}${p}`, { headers: { 'Content-Type': 'application/json' }, ...opsi });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}
try {
  await tunggu(2500);
  // Meter awal: 0, sumber belum-ada (tidak ada angka dibuat-buat)
  const meterAwal = await api('/api/token');
  cek('GET /api/token awal: total 0, sumber belum-ada', meterAwal.status === 200 && meterAwal.data.total === 0 && meterAwal.data.sumber === 'belum-ada');
  cek('GET /api/token awal: tanpa batas (sisa null)', meterAwal.data.sisaHarian === null && meterAwal.data.sisaBulanan === null);

  // Ringkasan awal kosong
  const ringAwal = await api('/api/ringkasan');
  cek('GET /api/ringkasan awal: total 0', ringAwal.status === 200 && ringAwal.data.total === 0 && ringAwal.data.tingkatSelesai === 0);

  // Atur batas
  const batasSalah = await api('/api/token/batas', { method: 'POST', body: JSON.stringify({ batasHarian: -5 }) });
  cek('POST batas harian negatif -> 400', batasSalah.status === 400);
  const batas = await api('/api/token/batas', { method: 'POST', body: JSON.stringify({ batasHarian: 1000, batasBulanan: 10000 }) });
  cek('POST batas lolos + meter menampilkan batas', batas.status === 200 && batas.data.batasHarian === 1000 && batas.data.batasBulanan === 10000 && batas.data.sisaHarian === 1000);

  // Catat pemakaian (simulasi data provider)
  const catatSalah = await api('/api/token/catat', { method: 'POST', body: JSON.stringify({ agen: 'Zorro', token: 100 }) });
  cek('POST catat agen salah -> 400', catatSalah.status === 400);
  const catatNol = await api('/api/token/catat', { method: 'POST', body: JSON.stringify({ agen: 'Vina', token: 0 }) });
  cek('POST catat token 0 -> 400', catatNol.status === 400);
  const catat1 = await api('/api/token/catat', { method: 'POST', body: JSON.stringify({ agen: 'Vina', token: 400, keperluan: 'uji' }) });
  cek('POST catat 400 token lolos', catat1.status === 201 && catat1.data.meter.harian === 400);
  const catat2 = await api('/api/token/catat', { method: 'POST', body: JSON.stringify({ agen: 'Yoga', token: 500 }) });
  cek('POST catat 500 token lolos (total 900)', catat2.status === 201 && catat2.data.meter.harian === 900);
  const meterTengah = await api('/api/token');
  cek('Meter per agen: Vina 400, Yoga 500', meterTengah.data.perAgen.Vina === 400 && meterTengah.data.perAgen.Yoga === 500);
  cek('Meter sumber berubah ke provider setelah catatan nyata', meterTengah.data.sumber === 'provider');
  const catatLebih = await api('/api/token/catat', { method: 'POST', body: JSON.stringify({ agen: 'Vina', token: 200 }) });
  cek('POST catat melewati batas harian (900+200>1000) -> 429', catatLebih.status === 429);
  const meterAkhir = await api('/api/token');
  cek('Pemakaian ditolak tidak tercatat (tetap 900)', meterAkhir.data.harian === 900);

  // Ringkasan dari tugas nyata
  const t1 = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'Ep 1', agen: 'Vina' }) });
  const t2 = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'Ep 2', agen: 'Vina' }) });
  const t3 = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'Ep 3', agen: 'Yoga' }) });
  await api(`/api/tugas/${t1.data.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'berjalan' }) });
  await api(`/api/tugas/${t1.data.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'selesai' }) });
  await api(`/api/tugas/${t2.data.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'berjalan' }) });
  const ring2 = await api('/api/ringkasan');
  cek('Ringkasan dari tugas nyata: total 3, selesai 1, berjalan 1, antre 1', ring2.data.total === 3 && ring2.data.selesai === 1 && ring2.data.berjalan === 1 && ring2.data.antre === 1);
  cek('Ringkasan tingkat selesai 33% (1/3)', ring2.data.tingkatSelesai === 33);
  cek('Ringkasan per agen: Vina 1/2 selesai', ring2.data.perAgen.Vina.selesai === 1 && ring2.data.perAgen.Vina.total === 2);
} catch (e) {
  cek('API token/ringkasan merespons', false, String(e));
} finally {
  server.kill();
  await tunggu(500);
  fs.rmSync(DATA_UJI, { recursive: true, force: true });
}

// 3. Bundle memuat panel Fase 5
const distDir = path.join(ROOT, 'dist', 'assets');
const jsFiles = fs.existsSync(distDir) ? fs.readdirSync(distDir).filter((f) => f.endsWith('.js')) : [];
const bundle = jsFiles.map((f) => fs.readFileSync(path.join(distDir, f), 'utf-8')).join('\n');
cek('Bundle build ada', jsFiles.length > 0);
cek('Bundle memuat "Meter token"', bundle.includes('Meter token'));
cek('Bundle memuat "Ringkasan kemajuan"', bundle.includes('Ringkasan kemajuan'));
cek('Bundle memuat "Belum ada data provider"', bundle.includes('Belum ada data provider'));

const ringkasan = [
  'TAHAP7_FASE5_UJI',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  'Catatan: uji ini skrip Node saja (logika meter/ringkasan, API, build). Panel token di browser HP BELUM TERVERIFIKASI (pelaksana tidak membuka browser manual, sesuai PRD A-04).',
  'Meter mulai 0 dengan sumber belum-ada; tidak ada angka pemakaian yang dibuat-buat. Pemakaian hanya tercatat dari kejadian provider nyata (endpoint /api/token/catat, dipakai Fase 6).',
  'File Tahap 1-6 tidak diubah.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
