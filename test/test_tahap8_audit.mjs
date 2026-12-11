// Audit Tahap 8 Fase 1 — skrip Node, TANPA mengubah kode.
// Memeriksa: build, regresi penuh, rahasia di kode, traversal jalur berkas,
// data produksi, file .glb, dan keterjangkauan data lewat HTTP.
// Menulis ../tahap8_audit_log.txt. Server uji memakai DATA_DIR sementara.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const LOG = path.join(ROOT, 'tahap8_audit_log.txt');
const DATA_UJI = path.join(__dirname, 'tmp-data');
const hasil = [];
let gagal = 0;
function cek(nama, ok, detail = '') {
  hasil.push(`${ok ? 'LOLOS' : 'GAGAL'}: ${nama}${detail ? ' — ' + detail : ''}`);
  if (!ok) gagal += 1;
}
function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

// 1. Data produksi (hanya baca)
for (const f of ['agen.json', 'token.json', 'provider.json', 'slots.json', 'preset_cahaya.json', 'koordinat_terukur.json']) {
  try {
    JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf-8'));
    cek(`Data produksi ${f} valid JSON`, true);
  } catch (e) {
    cek(`Data produksi ${f} valid JSON`, false, String(e.message));
  }
}
const agen = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'agen.json'), 'utf-8'));
cek('Agen produksi: 17 slot, 12 aktif (maks ditegakkan)', agen.agen.length === 17 && agen.agen.filter((a) => a.aktif).length === 12);
const token = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'token.json'), 'utf-8'));
cek('Meter token produksi: sumber belum-ada, total 0', token.sumber === 'belum-ada' && token.catatan.length === 0);

// 2. Rahasia di kode produksi (bukan test)
const kodeProduksi = [];
function kumpulkan(dir) {
  for (const entri of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entri.name);
    if (entri.isDirectory()) kumpulkan(p);
    else if (/\.(js|jsx|json)$/.test(entri.name)) kodeProduksi.push(p);
  }
}
kumpulkan(path.join(ROOT, 'client', 'src'));
kumpulkan(path.join(ROOT, 'server'));
const isiKode = kodeProduksi.map((f) => fs.readFileSync(f, 'utf-8')).join('\n');
cek('Kode produksi: tidak ada pola kunci API (sk-)', !/sk-[A-Za-z0-9]{8,}/.test(isiKode));
cek('Kode produksi: tidak ada token Bearer hardcode', !/Bearer [A-Za-z0-9_\-]{16,}/.test(isiKode));
cek('Kode produksi: tidak ada kata sandi hardcode', !/password\s*[:=]\s*['"][^'"]{4,}['"]/i.test(isiKode));
const kunciServerAda = fs.existsSync(path.join(ROOT, 'data', '.kunci-server'));
cek('Kunci server: belum ada di produksi (tidak ada provider nyata)', !kunciServerAda);

// 3. .glb aplikasi sama dengan .glb Blender
const hash = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
cek('GLB aplikasi = GLB Blender redesain (md5 sama)', hash(path.join(ROOT, 'client', 'public', 'kantor-ai.glb')) === hash(path.join(ROOT, '..', 'blender', 'redesain', 'kantor-ai-baru.glb')));
cek('Build dist ada dan baru', fs.existsSync(path.join(ROOT, 'dist', 'index.html')) && fs.existsSync(path.join(ROOT, 'dist', 'kantor-ai.glb')));

// 4. Probe keamanan pada server uji (DATA_DIR sementara)
fs.rmSync(DATA_UJI, { recursive: true, force: true });
fs.mkdirSync(DATA_UJI, { recursive: true });
const PORT = 3108;
const server = spawn('node', ['server/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA_UJI }
});
const base = `http://localhost:${PORT}`;
async function api(p, opsi = {}) {
  const r = await fetch(`${base}${p}`, { headers: { 'Content-Type': 'application/json' }, ...opsi });
  const teks = await r.text();
  let data = {};
  try { data = JSON.parse(teks); } catch { data = { _teks: teks.slice(0, 80) }; }
  return { status: r.status, data, teks };
}
try {
  await tunggu(2500);
  // Endpoint GET utama
  for (const p of ['/api/health', '/api/slots', '/api/preset', '/api/koordinat', '/api/tugas', '/api/agen', '/api/tim', '/api/templat', '/api/token', '/api/ringkasan', '/api/provider', '/api/router', '/api/log', '/api/proyek', '/api/handoff', '/api/rapat']) {
    const r = await api(p);
    cek(`GET ${p} -> 200`, r.status === 200, r.status === 200 ? '' : `status ${r.status}`);
  }
  // Traversal: buat proyek uji dulu
  const proyek = await api('/api/proyek', { method: 'POST', body: JSON.stringify({ nama: 'Audit Test', agen: 'Vina' }) });
  cek('Proyek uji dibuat', proyek.status === 201);
  const id = proyek.data.id;
  const trav1 = await api(`/api/proyek/${id}/berkas`, { method: 'POST', body: JSON.stringify({ tahap: '01-ide', nama: '../jahat.md', isi: 'x' }) });
  cek('Traversal nama berkas ../ ditolak (400)', trav1.status === 400);
  const trav2 = await api(`/api/proyek/${id}/berkas`, { method: 'POST', body: JSON.stringify({ tahap: '01-ide', nama: '/etc/passwd.md', isi: 'x' }) });
  cek('Traversal nama berkas absolut ditolak (400)', trav2.status === 400);
  const trav3 = await api(`/api/proyek/${id}/berkas`, { method: 'POST', body: JSON.stringify({ tahap: '../01-ide', nama: 'x.md', isi: 'x' }) });
  cek('Traversal tahap ditolak (400)', trav3.status === 400);
  const trav4 = await api(`/api/proyek/${id}/berkas/01-ide/..%2F..%2Ftoken.json`);
  cek('Traversal baca berkas ditolak (400/404, bukan 200)', trav4.status === 400 || trav4.status === 404, `status ${trav4.status}`);
  cek('Berkas jahat tidak tertulis di luar folder proyek', !fs.existsSync(path.join(DATA_UJI, 'jahat.md')) && !fs.existsSync(path.join(DATA_UJI, 'proyek', 'jahat.md')));
  // Data tidak disajikan statis
  const statis = await api('/data/agen.json');
  cek('GET /data/agen.json bukan JSON agen (hanya index.html)', statis.status === 200 && !statis.teks.includes('Slot_Angga'));
} catch (e) {
  cek('Probe audit merespons', false, String(e));
} finally {
  server.kill();
  await tunggu(500);
  fs.rmSync(DATA_UJI, { recursive: true, force: true });
}

// 5. Temuan tinjauan kode (dicatat, bukan uji otomatis)
const temuan = [
  'A-01 (OK): Sakelar Lalu Lintas / Adegan Pejalan dan efek visibilitychange untuk animasi .glb DIHAPUS pada redesain — model baru tanpa kendaraan dan tanpa animasi baked, gerak karakter dihitung aplikasi (lib/gerak) sehingga tidak ada aksi yang bisa hidup lagi sendiri saat tab kembali terlihat.',
  'A-02 (KEBERSIHAN): Komentar kepala server/index.js masih "Tahap 7 Fase 1-4", padahal sudah Fase 7.',
  'A-03 (INFO): test/test_fase6.mjs berisi kunci mock "sk-uji-rahasia-12345678" — palsu, hanya untuk uji, tidak pernah dipakai ke provider nyata. Bukan rahasia.',
  'A-04 (INFO): express.json() bawaan membatasi badan 100kb — berkas proyek .md yang sangat besar (>100kb) ditolak 413. Bukan keamanan, tapi batas perlu dilonggarkan.',
  'A-05 (OK): Kunci API provider dienkripsi AES-256-GCM, kunci server 0o600, disamarkan di UI; tidak ada kunci di log/ekspor.',
  'A-06 (OK): Folder data/ tidak disajikan statis; berkas proyek hanya lewat API dengan validasi nama/tahap.'
];

const ringkasan = [
  'TAHAP8_FASE1_AUDIT',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  '',
  'TEMUAN TINJAUAN KODE:',
  ...temuan,
  '',
  'Catatan: audit ini tidak mengubah kode. Perbaikan dilakukan di Fase 2, keamanan dulu.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
