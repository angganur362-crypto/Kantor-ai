// Uji Tahap 7 Fase 1 — skrip Node (tanpa browser manual, sesuai PRD A-04).
// Menulis log ke ../tahap7_fase1_log.txt dan keluar dengan kode 0 jika semua lolos.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { presetUntukJam } from '../client/src/lib/preset.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const LOG = path.join(ROOT, 'tahap7_fase1_log.txt');
const hasil = [];
let gagal = 0;
function cek(nama, ok, detail = '') {
  hasil.push(`${ok ? 'LOLOS' : 'GAGAL'}: ${nama}${detail ? ' — ' + detail : ''}`);
  if (!ok) gagal += 1;
}
function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

// 1. Berkas ada
const distIndex = path.join(ROOT, 'dist', 'index.html');
cek('Build ada (dist/index.html)', fs.existsSync(distIndex));
const glb = path.join(ROOT, 'dist', 'kantor-ai.glb');
cek('GLB di dist', fs.existsSync(glb));
if (fs.existsSync(glb)) {
  const buf = fs.readFileSync(glb);
  cek('GLB diawali magic glTF', buf.subarray(0, 4).toString() === 'glTF', `ukuran ${buf.length} byte`);
  cek('GLB ukuran > 500 KB', buf.length > 500000, `${buf.length} byte`);
}
const indexHtml = fs.existsSync(distIndex) ? fs.readFileSync(distIndex, 'utf-8') : '';
cek('index.html memuat judul Kantor AI', indexHtml.includes('Kantor AI'));
cek('index.html memuat root React', indexHtml.includes('id="root"'));

// 2. Data
const slots = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'slots.json'), 'utf-8'));
cek('slots.json 17 entri (16 meja + CEO Office)', slots.length === 17);
cek('slots.json 12 aktif', slots.filter((s) => s.status === 'aktif').length === 12);
const preset = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'preset_cahaya.json'), 'utf-8'));
cek('preset_cahaya.json punya siang/sore/malam', Boolean(preset.siang && preset.sore && preset.malam));
cek('preset siang jam 06:00-15:00', preset.siang.jam === '06:00-15:00');
cek('preset malam agen istirahat/lembur', String(preset.malam.agen).includes('istirahat'));

// 3. Logika preset real time
cek('preset jam 08 -> siang', presetUntukJam(8) === 'siang');
cek('preset jam 12 -> siang', presetUntukJam(12) === 'siang');
cek('preset jam 16 -> sore', presetUntukJam(16) === 'sore');
cek('preset jam 21 -> malam', presetUntukJam(21) === 'malam');
cek('preset jam 03 -> malam', presetUntukJam(3) === 'malam');
cek('preset jam 06 -> siang (batas)', presetUntukJam(6) === 'siang');
cek('preset jam 15 -> sore (batas)', presetUntukJam(15) === 'sore');
cek('preset jam 18 -> malam (batas)', presetUntukJam(18) === 'malam');

// 4. Server Express (port uji 3101)
const PORT = 3101;
const server = spawn('node', ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });
try {
  await tunggu(2500);
  const base = `http://localhost:${PORT}`;
  const health = await fetch(`${base}/api/health`).then((r) => r.json());
  cek('GET /api/health status ok', health.status === 'ok', JSON.stringify(health));
  const slotsApi = await fetch(`${base}/api/slots`).then((r) => r.json());
  cek('GET /api/slots 17 entri', Array.isArray(slotsApi) && slotsApi.length === 17);
  const presetApi = await fetch(`${base}/api/preset`).then((r) => r.json());
  cek('GET /api/preset punya malam', Boolean(presetApi.malam));
  const html = await fetch(`${base}/`).then((r) => r.text());
  cek('GET / menyajikan index.html', html.includes('Kantor AI'));
  const glbRes = await fetch(`${base}/kantor-ai.glb`);
  const glbBuf = Buffer.from(await glbRes.arrayBuffer());
  cek('GET /kantor-ai.glb 200 + magic glTF', glbRes.status === 200 && glbBuf.subarray(0, 4).toString() === 'glTF', `status ${glbRes.status}, ${glbBuf.length} byte`);
} catch (e) {
  cek('Server Express merespons', false, String(e));
} finally {
  server.kill();
  await tunggu(500);
}

const ringkasan = [
  'TAHAP7_FASE1_UJI',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  'Catatan: uji ini skrip Node saja (build, berkas, logika preset, HTTP server). Tampilan di browser HP BELUM TERVERIFIKASI (pelaksana tidak membuka browser manual, sesuai PRD A-04).',
  'File Tahap 1-6 tidak diubah.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
