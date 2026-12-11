// Uji Tahap 7 Fase 4 — skrip Node (tanpa browser manual, sesuai PRD A-04).
// Logika agen/tim/templat + API server. Menulis ../tahap7_fase4_log.txt.
// Server uji memakai DATA_DIR sementara agar data asli tidak tercampur.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { MAKS_AGEN_AKTIF, MODEL_RAMBUT, TEMPLAT_TIM, anggotaTemplat, jumlahAktif, kustomisasiDefault, validasiAktifkan, validasiKustomisasi, validasiSkill } from '../client/src/lib/agen.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const LOG = path.join(ROOT, 'tahap7_fase4_log.txt');
const DATA_UJI = path.join(__dirname, 'tmp-data');
const hasil = [];
let gagal = 0;
function cek(nama, ok, detail = '') {
  hasil.push(`${ok ? 'LOLOS' : 'GAGAL'}: ${nama}${detail ? ' — ' + detail : ''}`);
  if (!ok) gagal += 1;
}
function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

// 1. Logika murni
cek('Maks agen aktif = 12', MAKS_AGEN_AKTIF === 12);
cek('Ada 4 templat tim', TEMPLAT_TIM.length === 4, TEMPLAT_TIM.map((t) => t.id).join(','));
const agenContoh = [
  { nama: 'Angga', peran: 'CEO', aktif: true, skill: [] },
  { nama: 'Yoga', peran: 'Content Creator', aktif: true, skill: [] },
  { nama: 'Vina', peran: 'Video Editor & Graphic Designer', aktif: true, skill: [] },
  { nama: 'Sinta', peran: 'Content Strategist', aktif: true, skill: [] },
  { nama: 'Nadia', peran: 'Social Media Manager', aktif: true, skill: [] },
  { nama: 'Budi', peran: 'Staff / Admin', aktif: false, skill: [] }
];
const templatEpisode = TEMPLAT_TIM.find((t) => t.id === 'tim-episode');
const anggota = anggotaTemplat(templatEpisode, agenContoh);
cek('Templat episode memilih anggota berdasar peran', anggota.includes('Yoga') && anggota.includes('Vina') && anggota.includes('Sinta') && anggota.includes('Nadia'));
cek('Templat episode tidak memilih agen nonaktif', !anggota.includes('Budi'));
cek('Templat episode tidak memilih CEO', !anggota.includes('Angga'));
cek('jumlahAktif menghitung benar', jumlahAktif(agenContoh) === 5);
const duaBelas = Array.from({ length: 12 }, (_, i) => ({ nama: `A${i}`, slot: `S${i}`, aktif: true }));
cek('Aktifkan ke-13 ditolak (maks 12)', validasiAktifkan([...duaBelas, { nama: 'Slot_Cadangan_1', slot: 'Slot_Cadangan_1', aktif: false }], 'Slot_Cadangan_1', 'Dewi').some((g) => g.includes('maksimal')));
cek('Aktifkan nama duplikat ditolak', validasiAktifkan(agenContoh, 'Slot_Cadangan_1', 'Yoga').some((g) => g.includes('dipakai')));
cek('Aktifkan slot aktif ditolak', validasiAktifkan([...agenContoh, { nama: 'Slot_Cadangan_1', slot: 'Slot_Cadangan_1', aktif: true }], 'Slot_Cadangan_1', 'Dewi').length > 0);
cek('Kustomisasi benar lolos', validasiKustomisasi({ warnaSeragam: '#1e3a5f', gender: 'perempuan', modelRambut: 'panjang-pirang', hijab: false, peci: false }).length === 0);
cek('Kustomisasi warna salah ditolak', validasiKustomisasi({ warnaSeragam: 'biru' }).length > 0);
cek('Kustomisasi gender salah ditolak', validasiKustomisasi({ gender: 'alien' }).length > 0);
cek('Kustomisasi model rambut salah ditolak', validasiKustomisasi({ modelRambut: 'mohawk' }).length > 0);
cek('Model rambut tersedia', MODEL_RAMBUT.includes('pendek') && MODEL_RAMBUT.includes('panjang-pirang'));
cek('Skill judul kosong ditolak', validasiSkill({ judul: ' ' }).length > 0);
cek('Skill benar lolos', validasiSkill({ judul: 'Nulis hook', isi: 'Tulis hook 3 detik.' }).length === 0);
cek('Kustomisasi default perempuan: rambut panjang-pirang', kustomisasiDefault('perempuan').modelRambut === 'panjang-pirang');
cek('Kustomisasi default: tanpa hijab', kustomisasiDefault('laki-laki').hijab === false);

// 2. API server (port uji 3104, DATA_DIR sementara)
fs.rmSync(DATA_UJI, { recursive: true, force: true });
fs.mkdirSync(DATA_UJI, { recursive: true });
const PORT = 3104;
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
  const agenAwal = await api('/api/agen');
  cek('GET /api/agen 17 entri (12 aktif + 5 cadangan)', agenAwal.status === 200 && agenAwal.data.agen.length === 17 && agenAwal.data.agen.filter((a) => a.aktif).length === 12);
  cek('Agen awal punya peran (Angga = CEO)', agenAwal.data.agen.find((a) => a.nama === 'Angga')?.peran === 'CEO');
  cek('Agen awal Vina = Video Editor & Graphic Designer', agenAwal.data.agen.find((a) => a.nama === 'Vina')?.peran === 'Video Editor & Graphic Designer');

  // Tambah agen ke-13 ditolak saat sudah 12 aktif
  const tambah13 = await api('/api/agen/aktifkan', { method: 'POST', body: JSON.stringify({ slot: 'Slot_Cadangan_1', nama: 'Dewi', peran: 'Staff / Admin' }) });
  cek('Aktifkan slot saat 12 aktif -> 400', tambah13.status === 400);

  // Nonaktifkan Budi, lalu aktifkan Cadangan_1 sebagai Dewi
  const nonaktif = await api('/api/agen/Budi/nonaktifkan', { method: 'POST' });
  cek('Nonaktifkan Budi lolos', nonaktif.status === 200 && nonaktif.data.aktif === false);
  const aktifkan = await api('/api/agen/aktifkan', { method: 'POST', body: JSON.stringify({ slot: 'Slot_Cadangan_1', nama: 'Dewi', peran: 'Staff / Admin' }) });
  cek('Aktifkan Cadangan_1 sebagai Dewi lolos (kembali 12 aktif)', aktifkan.status === 201 && aktifkan.data.aktif === true);
  const tambah14 = await api('/api/agen/aktifkan', { method: 'POST', body: JSON.stringify({ slot: 'Slot_Cadangan_2', nama: 'Eko', peran: 'Staff / Admin' }) });
  cek('Aktifkan slot ke-13 lagi -> 400', tambah14.status === 400);

  // Nonaktifkan agen yang sedang berjalan tugas -> ditolak
  const buatTugas = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'Tugas Dewi', agen: 'Dewi' }) });
  await api(`/api/tugas/${buatTugas.data.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'berjalan' }) });
  const nonaktifJalan = await api('/api/agen/Dewi/nonaktifkan', { method: 'POST' });
  cek('Nonaktifkan agen bertugas berjalan -> 400', nonaktifJalan.status === 400);
  await api(`/api/tugas/${buatTugas.data.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'selesai' }) });
  const nonaktifOk = await api('/api/agen/Dewi/nonaktifkan', { method: 'POST' });
  cek('Nonaktifkan agen setelah tugas selesai lolos', nonaktifOk.status === 200);

  // Kustomisasi
  const kustomSalah = await api('/api/agen/Angga', { method: 'PATCH', body: JSON.stringify({ kustomisasi: { warnaSeragam: 'biru' } }) });
  cek('PATCH kustomisasi warna salah -> 400', kustomSalah.status === 400);
  const kustom = await api('/api/agen/Angga', { method: 'PATCH', body: JSON.stringify({ kustomisasi: { warnaSeragam: '#7f1d1d', modelRambut: 'cepak' } }) });
  cek('PATCH kustomisasi lolos + tersimpan', kustom.status === 200 && kustom.data.kustomisasi.warnaSeragam === '#7f1d1d' && kustom.data.kustomisasi.modelRambut === 'cepak');

  // Skill
  const skillKosong = await api('/api/agen/Angga/skill', { method: 'POST', body: JSON.stringify({ judul: ' ' }) });
  cek('POST skill judul kosong -> 400', skillKosong.status === 400);
  const skill = await api('/api/agen/Angga/skill', { method: 'POST', body: JSON.stringify({ judul: 'Nulis hook', isi: 'Hook 3 detik pertama.' }) });
  cek('POST skill lolos', skill.status === 201 && skill.data.judul === 'Nulis hook');
  const skillId = skill.data.id;
  const ubahSkill = await api(`/api/agen/Angga/skill/${skillId}`, { method: 'PATCH', body: JSON.stringify({ aktif: false }) });
  cek('PATCH skill nonaktifkan lolos', ubahSkill.status === 200 && ubahSkill.data.aktif === false);
  const agenSetelahSkill = await api('/api/agen');
  const skillTersimpan = agenSetelahSkill.data.agen.find((a) => a.nama === 'Angga').skill.find((s) => s.id === skillId);
  cek('Skill tersimpan di agen', Boolean(skillTersimpan) && skillTersimpan.isi === 'Hook 3 detik pertama.');
  const hapusSkill = await api(`/api/agen/Angga/skill/${skillId}`, { method: 'DELETE' });
  cek('DELETE skill lolos', hapusSkill.status === 200);

  // Tim dan templat
  const templat = await api('/api/templat');
  cek('GET /api/templat 4 templat', templat.status === 200 && templat.data.length === 4);
  const buatTim = await api('/api/tim', { method: 'POST', body: JSON.stringify({ nama: 'Tim Uji' }) });
  cek('POST /api/tim lolos', buatTim.status === 201 && buatTim.data.nama === 'Tim Uji');
  const timId = buatTim.data.id;
  const tambahAnggota = await api(`/api/tim/${timId}/anggota`, { method: 'POST', body: JSON.stringify({ nama: 'Yoga' }) });
  cek('Tambah anggota tim lolos', tambahAnggota.status === 200 && tambahAnggota.data.anggota.includes('Yoga'));
  const tambahNonaktif = await api(`/api/tim/${timId}/anggota`, { method: 'POST', body: JSON.stringify({ nama: 'Budi' }) });
  cek('Tambah agen nonaktif ke tim -> 400', tambahNonaktif.status === 400);
  const hapusAnggota = await api(`/api/tim/${timId}/anggota/Yoga`, { method: 'DELETE' });
  cek('Hapus anggota tim lolos', hapusAnggota.status === 200 && !hapusAnggota.data.anggota.includes('Yoga'));

  // Terapkan templat: hanya anggota, skill tidak terisi
  const agenSebelum = await api('/api/agen');
  const skillSebelum = JSON.stringify(agenSebelum.data.agen.map((a) => a.skill));
  const terapkan = await api('/api/tim/terapkan-templat', { method: 'POST', body: JSON.stringify({ templatId: 'tim-episode' }) });
  cek('Terapkan templat episode lolos', terapkan.status === 200 && terapkan.data.tim.nama === 'Tim Episode Short');
  cek('Templat episode berisi Yoga, Vina, Sinta, Nadia, Laras', ['Yoga', 'Vina', 'Sinta', 'Nadia', 'Laras'].every((m) => terapkan.data.tim.anggota.includes(m)));
  const agenSesudah = await api('/api/agen');
  const skillSesudah = JSON.stringify(agenSesudah.data.agen.map((a) => a.skill));
  cek('Templat TIDAK mengisi skill siapa pun', skillSebelum === skillSesudah);
  const hapusTim = await api(`/api/tim/${timId}`, { method: 'DELETE' });
  cek('DELETE tim lolos', hapusTim.status === 200);
} catch (e) {
  cek('API agen/tim merespons', false, String(e));
} finally {
  server.kill();
  await tunggu(500);
  fs.rmSync(DATA_UJI, { recursive: true, force: true });
}

// 3. Bundle memuat panel Fase 4
const distDir = path.join(ROOT, 'dist', 'assets');
const jsFiles = fs.existsSync(distDir) ? fs.readdirSync(distDir).filter((f) => f.endsWith('.js')) : [];
const bundle = jsFiles.map((f) => fs.readFileSync(path.join(distDir, f), 'utf-8')).join('\n');
cek('Bundle build ada', jsFiles.length > 0);
cek('Bundle memuat "Kelola Agen" / panel agen', bundle.includes('Agen —') || bundle.includes('Tambah agen'));
cek('Bundle memuat "Templat tim"', bundle.includes('Templat tim'));
cek('Bundle memuat "Tambah Skill"', bundle.includes('Tambah Skill'));
cek('Bundle memuat "Kustomisasi"', bundle.includes('Kustomisasi'));

const ringkasan = [
  'TAHAP7_FASE4_UJI',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  'Catatan: uji ini skrip Node saja (logika agen/tim, API, build). Panel agen/tim di browser HP BELUM TERVERIFIKASI (pelaksana tidak membuka browser manual, sesuai PRD A-04).',
  'Kustomisasi tersimpan per agen dengan pratinjau 2D langsung; model 3D di scene tetap dari Blender (Tahap 5) dan tidak diubah.',
  'Skill hanya data teks, tidak pernah dijalankan sebagai kode. Rapikan dengan AI menunggu provider (Fase 6).',
  'File Tahap 1-6 tidak diubah.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
