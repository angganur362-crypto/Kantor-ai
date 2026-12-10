// Uji Tahap 7 Fase 3 — skrip Node (tanpa browser manual, sesuai PRD A-04).
// Logika tugas + API server + penjadwal. Menulis ../tahap7_fase3_log.txt.
// Server uji memakai DATA_DIR sementara agar data asli tidak tercampur.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { LABEL_STATUS, STATUS_TUGAS, bolehMulai, jamKerja, ringkasanTugas, tugasAktifAgen, tugasJatuhTempo, transisiValid, validasiTugas } from '../client/src/lib/tugas.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const LOG = path.join(ROOT, 'tahap7_fase3_log.txt');
const DATA_UJI = path.join(__dirname, 'tmp-data');
const hasil = [];
let gagal = 0;
function cek(nama, ok, detail = '') {
  hasil.push(`${ok ? 'LOLOS' : 'GAGAL'}: ${nama}${detail ? ' — ' + detail : ''}`);
  if (!ok) gagal += 1;
}
function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

const AGEN = ['Angga', 'Bagas', 'Citra', 'Dimas', 'Kirana', 'Laras', 'Nadia', 'Raka', 'Sinta', 'Yoga', 'Vina', 'Budi'];

// 1. Status dan perpindahan (PRD 11.13)
cek('Ada 4 status: antre, berjalan, selesai, gagal', JSON.stringify(STATUS_TUGAS) === JSON.stringify(['antre', 'berjalan', 'selesai', 'gagal']));
cek('Label status lengkap', Object.keys(LABEL_STATUS).length === 4);
cek('antre -> berjalan diizinkan', transisiValid('antre', 'berjalan'));
cek('antre -> gagal diizinkan', transisiValid('antre', 'gagal'));
cek('berjalan -> selesai diizinkan', transisiValid('berjalan', 'selesai'));
cek('berjalan -> gagal diizinkan', transisiValid('berjalan', 'gagal'));
cek('selesai -> antre (buka lagi) diizinkan', transisiValid('selesai', 'antre'));
cek('gagal -> antre (buka lagi) diizinkan', transisiValid('gagal', 'antre'));
cek('antre -> selesai DITOLAK', !transisiValid('antre', 'selesai'));
cek('berjalan -> antre DITOLAK', !transisiValid('berjalan', 'antre'));
cek('selesai -> berjalan DITOLAK', !transisiValid('selesai', 'berjalan'));

// 2. Jam kerja / lembur (Tahap 4)
cek('Jam 08 kerja', jamKerja(8));
cek('Jam 17 kerja', jamKerja(17));
cek('Jam 18 istirahat', !jamKerja(18));
cek('Jam 03 istirahat', !jamKerja(3));
cek('Malam tanpa lembur tidak boleh mulai', !bolehMulai(22, false));
cek('Malam dengan lembur boleh mulai', bolehMulai(22, true));
cek('Siang tanpa lembur boleh mulai', bolehMulai(10, false));

// 3. Validasi
cek('Validasi: judul kosong ditolak', validasiTugas({ judul: ' ', agen: 'Angga' }, AGEN).length > 0);
cek('Validasi: agen bukan agen aktif ditolak', validasiTugas({ judul: 'X', agen: 'Zorro' }, AGEN).length > 0);
cek('Validasi: tugas benar lolos', validasiTugas({ judul: 'Episode 12', agen: 'Vina' }, AGEN).length === 0);
cek('Validasi: jadwal tidak valid ditolak', validasiTugas({ judul: 'X', agen: 'Vina', jadwal: 'bukan-tanggal' }, AGEN).length > 0);

// 4. Jatuh tempo + tugas aktif agen
const tAntre = { status: 'antre', jadwal: new Date(Date.now() - 60000).toISOString() };
cek('Tugas antre jadwal terlewati -> jatuh tempo', tugasJatuhTempo(tAntre, new Date()));
cek('Tugas tanpa jadwal -> tidak jatuh tempo', !tugasJatuhTempo({ status: 'antre', jadwal: null }, new Date()));
cek('Tugas berjalan -> tidak jatuh tempo', !tugasJatuhTempo({ ...tAntre, status: 'berjalan' }, new Date()));
const daftarContoh = [
  { agen: 'Vina', status: 'antre', jadwal: null, dibuat: '2026-12-11T00:00:00Z' },
  { agen: 'Vina', status: 'berjalan', jadwal: null, dibuat: '2026-12-11T00:00:00Z' },
  { agen: 'Budi', status: 'selesai', jadwal: null, dibuat: '2026-12-11T00:00:00Z' }
];
cek('Tugas aktif agen: yang berjalan didahulukan', tugasAktifAgen(daftarContoh, 'Vina').status === 'berjalan');
cek('Tugas aktif agen tanpa tugas -> null', tugasAktifAgen(daftarContoh, 'Angga') === null);
cek('Ringkasan tugas dihitung', JSON.stringify(ringkasanTugas(daftarContoh)) === JSON.stringify({ antre: 1, berjalan: 1, selesai: 1, gagal: 0 }));

// 5. API server (port uji 3103, DATA_DIR sementara)
fs.rmSync(DATA_UJI, { recursive: true, force: true });
fs.mkdirSync(DATA_UJI, { recursive: true });
const PORT = 3103;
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
  const health = await api('/api/health');
  cek('GET /api/health status ok', health.status === 200 && health.data.status === 'ok');

  // Buat tugas — validasi
  const kosong = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: ' ', agen: 'Vina' }) });
  cek('POST tugas judul kosong -> 400', kosong.status === 400);
  const agenSalah = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'X', agen: 'Zorro' }) });
  cek('POST tugas agen salah -> 400', agenSalah.status === 400);

  // Alur lengkap: antre -> berjalan -> selesai -> buka lagi -> berjalan -> gagal
  const buat = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'Episode 12 — Short', agen: 'Vina' }) });
  cek('POST tugas benar -> 201 + status antre', buat.status === 201 && buat.data.status === 'antre', buat.data.id || '');
  const id1 = buat.data.id;
  const langsungSelesai = await api(`/api/tugas/${id1}`, { method: 'PATCH', body: JSON.stringify({ status: 'selesai' }) });
  cek('PATCH antre -> selesai DITOLAK (400)', langsungSelesai.status === 400);
  const mulai = await api(`/api/tugas/${id1}`, { method: 'PATCH', body: JSON.stringify({ status: 'berjalan' }) });
  cek('PATCH antre -> berjalan lolos + mulai tercatat', mulai.status === 200 && mulai.data.status === 'berjalan' && Boolean(mulai.data.mulai));
  const selesai = await api(`/api/tugas/${id1}`, { method: 'PATCH', body: JSON.stringify({ status: 'selesai' }) });
  cek('PATCH berjalan -> selesai lolos + selesai tercatat', selesai.status === 200 && selesai.data.status === 'selesai' && Boolean(selesai.data.selesai));
  cek('Riwayat tercatat (dibuat, berjalan, selesai)', selesai.data.riwayat.length === 3);
  const bukaLagi = await api(`/api/tugas/${id1}`, { method: 'PATCH', body: JSON.stringify({ status: 'antre' }) });
  cek('PATCH selesai -> antre (buka lagi) lolos', bukaLagi.status === 200 && bukaLagi.data.status === 'antre');
  await api(`/api/tugas/${id1}`, { method: 'PATCH', body: JSON.stringify({ status: 'berjalan' }) });
  const gagalRes = await api(`/api/tugas/${id1}`, { method: 'PATCH', body: JSON.stringify({ status: 'gagal' }) });
  cek('PATCH berjalan -> gagal lolos (status ke-4 tercapai)', gagalRes.status === 200 && gagalRes.data.status === 'gagal');

  // Filter per agen
  const perAgen = await api('/api/tugas?agen=Vina');
  cek('GET /api/tugas?agen=Vina hanya tugas Vina', perAgen.status === 200 && perAgen.data.length === 1 && perAgen.data[0].agen === 'Vina');

  // Penjadwal: tugas lembur jatuh tempo (jam sekarang malam) mulai otomatis
  const jamSekarang = new Date().getHours();
  const masaLalu = new Date(Date.now() - 60000).toISOString();
  const buatLembur = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'Jadwal lembur', agen: 'Budi', jadwal: masaLalu, lembur: true }) });
  const idLembur = buatLembur.data.id;
  const buatBiasa = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'Jadwal biasa', agen: 'Budi', jadwal: masaLalu, lembur: false }) });
  const idBiasa = buatBiasa.data.id;
  // Penjadwal jalan tiap 5 detik; tunggu sampai 12 detik.
  let lemburJalan = false;
  for (let i = 0; i < 6; i++) {
    await tunggu(2000);
    const cekL = await api('/api/tugas?agen=Budi');
    const t = cekL.data.find((x) => x.id === idLembur);
    if (t && t.status === 'berjalan') { lemburJalan = true; break; }
  }
  cek('Penjadwal: tugas lembur jatuh tempo -> berjalan', lemburJalan, `jam sekarang ${jamSekarang}:00`);
  const cekBiasa = await api('/api/tugas?agen=Budi');
  const tBiasa = cekBiasa.data.find((x) => x.id === idBiasa);
  const harapBiasa = jamKerja(jamSekarang) ? 'berjalan' : 'antre';
  cek(`Penjadwal: tugas biasa jatuh tempo -> ${harapBiasa} (jam ${jamSekarang}:00)`, tBiasa && tBiasa.status === harapBiasa, `status ${tBiasa?.status}`);

  // Hapus
  const hapus = await api(`/api/tugas/${id1}`, { method: 'DELETE' });
  cek('DELETE tugas lolos', hapus.status === 200 && hapus.data.id === id1);
  const hapusLagi = await api(`/api/tugas/${id1}`, { method: 'DELETE' });
  cek('DELETE tugas yang sudah dihapus -> 404', hapusLagi.status === 404);
  const tugasTidakAda = await api('/api/tugas/tidak-ada', { method: 'PATCH', body: JSON.stringify({ status: 'berjalan' }) });
  cek('PATCH tugas tidak ada -> 404', tugasTidakAda.status === 404);
} catch (e) {
  cek('API tugas merespons', false, String(e));
} finally {
  server.kill();
  await tunggu(500);
  fs.rmSync(DATA_UJI, { recursive: true, force: true });
}

// 6. Bundle memuat panel tugas
const distDir = path.join(ROOT, 'dist', 'assets');
const jsFiles = fs.existsSync(distDir) ? fs.readdirSync(distDir).filter((f) => f.endsWith('.js')) : [];
const bundle = jsFiles.map((f) => fs.readFileSync(path.join(distDir, f), 'utf-8')).join('\n');
cek('Bundle build ada', jsFiles.length > 0);
cek('Bundle memuat "Buat Tugas"', bundle.includes('Buat Tugas'));
cek('Bundle memuat "Lembur"', bundle.includes('Lembur'));

const ringkasan = [
  'TAHAP7_FASE3_UJI',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  'Catatan: uji ini skrip Node saja (logika tugas, API, penjadwal, build). Panel tugas di browser HP BELUM TERVERIFIKASI (pelaksana tidak membuka browser manual, sesuai PRD A-04).',
  'Status hanya berubah dari kejadian nyata: aksi pemilik (Mulai/Selesai/Gagal/Buka Lagi/Hapus) atau jadwal jatuh tempo; setiap perubahan tercatat di riwayat tugas.',
  'File Tahap 1-6 tidak diubah.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
