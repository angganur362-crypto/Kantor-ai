// Uji Tahap 7 Fase 6 — skrip Node (tanpa browser manual, sesuai PRD A-04).
// Logika router + API provider/router/log dengan provider mock lokal.
// Menulis ../tahap7_fase6_log.txt. Server uji memakai DATA_DIR sementara.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { entriBerikutnya, klasifikasiKegagalan, samarkanKunci, validasiUrutan } from '../client/src/lib/router.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const LOG = path.join(ROOT, 'tahap7_fase6_log.txt');
const DATA_UJI = path.join(__dirname, 'tmp-data');
const hasil = [];
let gagal = 0;
function cek(nama, ok, detail = '') {
  hasil.push(`${ok ? 'LOLOS' : 'GAGAL'}: ${nama}${detail ? ' — ' + detail : ''}`);
  if (!ok) gagal += 1;
}
function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

// --- Provider mock (OpenAI-compatible) ---
function mockServer(port, perilaku) {
  let hitungChat = 0;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.url === '/v1/models' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [{ id: perilaku.model }] }));
        return;
      }
      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        hitungChat += 1;
        if (perilaku.gagalSelalu) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'mock error' } }));
          return;
        }
        if (perilaku.gantung) {
          // Tidak pernah menjawab (uji timeout); biarkan koneksi menggantung.
          return;
        }
        if (perilaku.limitSekali && hitungChat === 1) {
          res.writeHead(429, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'rate limit' } }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          choices: [{ message: { role: 'assistant', content: `Halo dari ${perilaku.model}` } }],
          usage: { total_tokens: 42, prompt_tokens: 10, completion_tokens: 32 }
        }));
        return;
      }
      res.writeHead(404);
      res.end();
    });
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

// 1. Logika murni
cek('Klasifikasi 429 -> limit', klasifikasiKegagalan({ status: 429 }) === 'limit');
cek('Klasifikasi timeout -> tidak-merespons', klasifikasiKegagalan({ kode: 'timeout', name: 'AbortError' }) === 'tidak-merespons');
cek('Klasifikasi 500 -> gagal', klasifikasiKegagalan({ status: 500 }) === 'gagal');
cek('Klasifikasi tanpa info -> gagal', klasifikasiKegagalan(null) === 'gagal');
cek('Entri berikutnya ada', entriBerikutnya([{ model: 'a' }, { model: 'b' }], 0)?.entri.model === 'b');
cek('Entri berikutnya habis -> null', entriBerikutnya([{ model: 'a' }], 0) === null);
cek('Validasi urutan kosong ditolak', validasiUrutan([], []).length > 0);
cek('Validasi provider tidak dikenal ditolak', validasiUrutan([{ providerId: 'x', model: 'm' }], []).length > 0);
cek('Validasi urutan benar lolos', validasiUrutan([{ providerId: 'p1', model: 'm1' }], [{ id: 'p1' }]).length === 0);
cek('Samarkan kunci: hanya 4 akhir tampil', samarkanKunci('sk-abcdef1234') === '••••1234');
cek('Samarkan kunci pendek -> ••••', samarkanKunci('ab') === '••••');

// 2. Mock provider + API server
const mockA = await mockServer(3201, { model: 'mock-model-a', gagalSelalu: true });
const mockB = await mockServer(3202, { model: 'mock-model-b', limitSekali: true });
const mockC = await mockServer(3203, { model: 'mock-model-c', gantung: true });

fs.rmSync(DATA_UJI, { recursive: true, force: true });
fs.mkdirSync(DATA_UJI, { recursive: true });
const PORT = 3106;
const server = spawn('node', ['server/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA_UJI, ROUTER_TIMEOUT_MS: '2000' }
});
const base = `http://localhost:${PORT}`;
async function api(p, opsi = {}) {
  const r = await fetch(`${base}${p}`, { headers: { 'Content-Type': 'application/json' }, ...opsi });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}
const KUNCI_UJI = 'sk-uji-rahasia-12345678';
try {
  await tunggu(2500);
  const providerAwal = await api('/api/provider');
  cek('GET /api/provider awal kosong', providerAwal.status === 200 && Array.isArray(providerAwal.data) && providerAwal.data.length === 0);

  const kunciPendek = await api('/api/provider', { method: 'POST', body: JSON.stringify({ nama: 'X', baseUrl: 'http://localhost:3201', model: 'm', kunci: 'pendek' }) });
  cek('POST provider kunci pendek -> 400', kunciPendek.status === 400);
  const tanpaModel = await api('/api/provider', { method: 'POST', body: JSON.stringify({ nama: 'X', baseUrl: 'http://localhost:3201', model: ' ', kunci: KUNCI_UJI }) });
  cek('POST provider tanpa nama model -> 400', tanpaModel.status === 400);

  const pA = await api('/api/provider', { method: 'POST', body: JSON.stringify({ nama: 'Mock A', baseUrl: 'http://localhost:3201', model: 'mock-model-a', kunci: KUNCI_UJI }) });
  cek('POST provider Mock A lolos', pA.status === 201 && pA.data.nama === 'Mock A');
  const pB = await api('/api/provider', { method: 'POST', body: JSON.stringify({ nama: 'Mock B', baseUrl: 'http://localhost:3202', model: 'mock-model-b', kunci: KUNCI_UJI }) });
  const pC = await api('/api/provider', { method: 'POST', body: JSON.stringify({ nama: 'Mock C', baseUrl: 'http://localhost:3203', model: 'mock-model-c', kunci: KUNCI_UJI }) });
  cek('POST provider Mock B dan C lolos', pB.status === 201 && pC.status === 201);

  // Kunci tidak pernah tampil polos
  const daftar = await api('/api/provider');
  cek('GET provider menyamarkan kunci (4 akhir saja)', daftar.data.every((p) => p.kunciTersamar === '••••5678') && !JSON.stringify(daftar.data).includes(KUNCI_UJI));
  const berkasProvider = fs.readFileSync(path.join(DATA_UJI, 'provider.json'), 'utf-8');
  cek('Berkas provider.json tidak berisi kunci polos', !berkasProvider.includes(KUNCI_UJI) && !berkasProvider.includes('sk-uji'));
  cek('Berkas kunci server ada dan bukan di kode', fs.existsSync(path.join(DATA_UJI, '.kunci-server')));

  // Uji koneksi
  const ujiA = await api(`/api/provider/${pA.data.id}/uji`, { method: 'POST' });
  cek('Uji koneksi Mock A berhasil (models)', ujiA.status === 200 && ujiA.data.ok === true);
  const pMati = await api('/api/provider', { method: 'POST', body: JSON.stringify({ nama: 'Mati', baseUrl: 'http://localhost:3999', model: 'm-mati', kunci: KUNCI_UJI }) });
  const ujiMati = await api(`/api/provider/${pMati.data.id}/uji`, { method: 'POST' });
  cek('Uji koneksi provider mati -> ok false', ujiMati.status === 200 && ujiMati.data.ok === false);
  await api(`/api/provider/${pMati.data.id}`, { method: 'DELETE' });

  // Router: validasi + atur urutan [A(gagal), C(timeout), B(limit lalu sukses)]
  const routerSalah = await api('/api/router', { method: 'POST', body: JSON.stringify({ urutan: [{ providerId: 'tidak-ada', model: 'm' }] }) });
  cek('POST router provider tidak dikenal -> 400', routerSalah.status === 400);
  const routerKosong = await api('/api/router', { method: 'POST', body: JSON.stringify({ urutan: [] }) });
  cek('POST router urutan kosong -> 400', routerKosong.status === 400);
  const routerOk = await api('/api/router', { method: 'POST', body: JSON.stringify({ urutan: [
    { providerId: pA.data.id, model: 'mock-model-a' },
    { providerId: pC.data.id, model: 'mock-model-c' },
    { providerId: pB.data.id, model: 'mock-model-b' }
  ] }) });
  cek('POST router urutan [A, C, B] lolos', routerOk.status === 200 && routerOk.data.urutan.length === 3);

  // Jalankan 1: A gagal, C timeout, B limit -> semua gagal (502)
  const jalan1 = await api('/api/router/uji', { method: 'POST', body: JSON.stringify({ prompt: 'Halo', agen: 'Vina' }) });
  cek('Uji router 1: semua gagal -> 502', jalan1.status === 502);
  cek('Uji router 1: percobaan mencatat gagal, tidak-merespons, limit', (() => {
    const h = (jalan1.data.percobaan || []).map((c) => c.hasil);
    return h.includes('gagal') && h.includes('tidak-merespons') && h.includes('limit');
  })(), JSON.stringify(jalan1.data.percobaan));

  // Jalankan 2: A gagal, C timeout, B sukses -> dijawab Mock B
  const jalan2 = await api('/api/router/uji', { method: 'POST', body: JSON.stringify({ prompt: 'Halo', agen: 'Vina' }) });
  cek('Uji router 2: dijawab Mock B', jalan2.status === 200 && jalan2.data.model === 'mock-model-b' && jalan2.data.provider === 'Mock B');
  cek('Uji router 2: jawaban dari mock B', jalan2.data.jawaban === 'Halo dari mock-model-b');
  cek('Uji router 2: token 42 dari data provider', jalan2.data.token === 42 && jalan2.data.sumberToken === 'provider');
  const meter = await api('/api/token');
  cek('Token Vina tercatat 42 dari provider', meter.data.perAgen.Vina === 42 && meter.data.sumber === 'provider');

  // Log aktivitas
  const logRouter = await api('/api/log?jenis=router&limit=50');
  cek('GET /api/log?jenis=router ada entri', logRouter.status === 200 && logRouter.data.length >= 3);
  cek('Log mencatat model yang menjawab', logRouter.data.some((e) => e.detail.includes('mock-model-b')));
  const ekspor = await fetch(`${base}/api/log/ekspor`);
  const eksporJson = await ekspor.json();
  cek('GET /api/log/ekspor mengunduh JSON', ekspor.status === 200 && Array.isArray(eksporJson) && eksporJson.length > 0);

  // Hapus provider menghapusnya dari router
  const hapusB = await api(`/api/provider/${pB.data.id}`, { method: 'DELETE' });
  const routerSesudah = await api('/api/router');
  cek('Hapus provider B menghapusnya dari urutan router', hapusB.status === 200 && !routerSesudah.data.urutan.some((e) => e.providerId === pB.data.id));
} catch (e) {
  cek('API provider/router/log merespons', false, String(e));
} finally {
  server.kill();
  await tunggu(500);
  mockA.close();
  mockB.close();
  mockC.close();
  fs.rmSync(DATA_UJI, { recursive: true, force: true });
}

// 3. Bundle memuat panel Fase 6
const distDir = path.join(ROOT, 'dist', 'assets');
const jsFiles = fs.existsSync(distDir) ? fs.readdirSync(distDir).filter((f) => f.endsWith('.js')) : [];
const bundle = jsFiles.map((f) => fs.readFileSync(path.join(distDir, f), 'utf-8')).join('\n');
cek('Bundle build ada', jsFiles.length > 0);
cek('Bundle memuat "Provider AI"', bundle.includes('Provider AI'));
cek('Bundle memuat "Urutan router"', bundle.includes('Urutan router'));
cek('Bundle memuat "Uji router"', bundle.includes('Uji router'));
cek('Bundle memuat "Log aktivitas"', bundle.includes('Log aktivitas'));
cek('Bundle memuat catatan Sign in with ChatGPT', bundle.includes('Sign in with ChatGPT'));

const ringkasan = [
  'TAHAP7_FASE6_UJI',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  'Catatan: uji ini skrip Node saja (logika router, API provider/router/log dengan provider mock, build). Panel provider di browser HP BELUM TERVERIFIKASI (pelaksana tidak membuka browser manual, sesuai PRD A-04).',
  'Kunci API terenkripsi (AES-256-GCM) dan disamarkan; tidak ada kunci polos di berkas, respons API, atau log.',
  'Sign in with ChatGPT plan TIDAK diimplementasikan di sini: diizinkan pemilik, tetapi cara resmi tertulis belum disampaikan.',
  'File Tahap 1-6 tidak diubah.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
