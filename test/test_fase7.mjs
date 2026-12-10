// Uji Tahap 7 Fase 7 — skrip Node (tanpa browser manual, sesuai PRD A-04).
// Logika gerak/proyek/handoff/rapat + API proyek/handoff/chat/rapat + build.
// Menulis ../tahap7_fase7_log.txt. Server uji memakai DATA_DIR sementara.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { ANAK_TANGGA, LOOP_L1, dekatTangga, jalurKeSlot, jepitDelta, keadaanGerak, panjangJalur, posisiDiJalur, sudahTiba } from '../client/src/lib/gerak.js';
import { TAHAP_PROYEK, slugProyek, validasiNamaBerkas, validasiTahap } from '../client/src/lib/proyek.js';
import { BATAS_ULANG, bolehHandoffLagi } from '../client/src/lib/handoff.js';
import { buatNotulen, giliranTersisa, rapatPenuh } from '../client/src/lib/rapat.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const LOG = path.join(ROOT, 'tahap7_fase7_log.txt');
const DATA_UJI = path.join(__dirname, 'tmp-data');
const hasil = [];
let gagal = 0;
function cek(nama, ok, detail = '') {
  hasil.push(`${ok ? 'LOLOS' : 'GAGAL'}: ${nama}${detail ? ' — ' + detail : ''}`);
  if (!ok) gagal += 1;
}
function tunggu(ms) { return new Promise((r) => setTimeout(r, ms)); }

// 1. Logika gerak
cek('Anak tangga 16, pertama (7,-8,0.5)', ANAK_TANGGA.length === 16 && ANAK_TANGGA[0].x === 7 && ANAK_TANGGA[0].y === -8 && ANAK_TANGGA[0].z === 0.5);
cek('Anak tangga terakhir (6,-9,~4.8)', ANAK_TANGGA[15].x === 6 && ANAK_TANGGA[15].y === -9 && Math.abs(ANAK_TANGGA[15].z - 4.8) < 0.01);
cek('Loop L1 7 titik', LOOP_L1.length === 7);
const dariL1 = { x: 3, y: -0.95, z: 0.3, lantai: 1 };
const keL1 = { x: -6, y: 3.05, z: 0.3, lantai: 1 };
const jalurL1 = jalurKeSlot(dariL1, keL1);
cek('Jalur L1->L1: mulai dari posisi, akhir di tujuan', jalurL1[0].x === 3 && jalurL1[jalurL1.length - 1].x === -6 && jalurL1[jalurL1.length - 1].y === 3.05);
cek('Jalur L1->L1: semua titik z=0.3 (tetap di lantai 1)', jalurL1.every((p) => p.z === 0.3));
const keL2 = { x: -6, y: -4.95, z: 4.6, lantai: 2 };
const jalurNaik = jalurKeSlot(dariL1, keL2);
cek('Jalur L1->L2: melewati tangga (z naik ke 4.6)', jalurNaik.some((p) => p.z > 4.5) && jalurNaik[jalurNaik.length - 1].z === 4.6);
cek('Jalur L1->L2: 16 anak tangga muncul berurutan naik', (() => {
  // Anak tangga 16 (z 4,805) sedikit di atas lantai 2 (4,6) — sesuai verifikasi
  // Tahap 1: anak teratas 0,20 di atas pelat. Jadi cek urutan anaknya, bukan z monoton.
  let idxTerakhir = -1;
  for (const anak of ANAK_TANGGA) {
    const idx = jalurNaik.findIndex((p, i) => i > idxTerakhir && p.x === anak.x && p.y === anak.y && p.z === anak.z);
    if (idx === -1) return false;
    idxTerakhir = idx;
  }
  return true;
})());
const dariL2 = { x: -6, y: -4.95, z: 4.6, lantai: 2 };
const jalurTurun = jalurKeSlot(dariL2, keL1);
cek('Jalur L2->L1: akhir di tujuan lantai 1', jalurTurun[jalurTurun.length - 1].z === 0.3 && jalurTurun[jalurTurun.length - 1].x === -6);
cek('Panjang jalur > 0', panjangJalur(jalurL1) > 0);
cek('posisiDiJalur(0) = awal', (() => { const p = posisiDiJalur(jalurL1, 0); return p.x === 3 && p.y === -0.95; })());
cek('posisiDiJalur(panjang) = akhir + selesai', (() => { const p = posisiDiJalur(jalurL1, panjangJalur(jalurL1)); return p.selesai && p.x === -6; })());
cek('posisiDiJalur tengah: ada rotasi hadap', (() => { const p = posisiDiJalur(jalurL1, 1); return Number.isFinite(p.rotasiZ); })());
cek('sudahTiba: dekat = tiba, jauh = belum', sudahTiba({ x: 0, y: 0, z: 0 }, { x: 0.2, y: 0, z: 0 }) && !sudahTiba({ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }));
cek('jepitDelta: 10 -> 0.05, 0.01 tetap, negatif -> 0', jepitDelta(10) === 0.05 && jepitDelta(0.01) === 0.01 && jepitDelta(-1) === 0);
cek('keadaanGerak: berdiri/berjalan/naik-tangga', keadaanGerak({ bergerak: false, diTangga: false }) === 'berdiri' && keadaanGerak({ bergerak: true, diTangga: false }) === 'berjalan' && keadaanGerak({ bergerak: true, diTangga: true }) === 'naik-tangga');
cek('dekatTangga: di tiang = ya, di meja = tidak', dekatTangga({ x: 6, y: -8, z: 2 }) && !dekatTangga({ x: -6, y: 0, z: 0.3 }));

// 2. Logika proyek/handoff/rapat
cek('Tahap proyek 6: ide..publikasi', TAHAP_PROYEK.length === 6 && TAHAP_PROYEK[0].id === '01-ide' && TAHAP_PROYEK[5].id === '06-publikasi');
cek('slugProyek', slugProyek('Kuntilanak Ngonten Ep 1') === 'kuntilanak-ngonten-ep-1');
cek('validasiNamaBerkas: .md lolos', validasiNamaBerkas('naskah.md').length === 0);
cek('validasiNamaBerkas: .png ditolak', validasiNamaBerkas('gambar.png').length > 0);
cek('validasiNamaBerkas: traversal ditolak', validasiNamaBerkas('../rahasia.md').length > 0);
cek('validasiTahap: 02-naskah ada, 99 tidak', validasiTahap('02-naskah') && !validasiTahap('99'));
cek('Batas ulang handoff = 3', BATAS_ULANG === 3 && bolehHandoffLagi(2) && !bolehHandoffLagi(3));
const rapatContoh = { batasGiliran: 3, giliran: [{ agen: 'Vina', isi: 'Halo', waktu: '2026-12-11T00:00:00.000Z' }] };
cek('giliranTersisa 2 dari 3', giliranTersisa(rapatContoh) === 2);
cek('rapatPenuh: 3/3 penuh', rapatPenuh({ batasGiliran: 3, giliran: [{}, {}, {}] }));
const notulen = buatNotulen({ nama: 'Rapat Ep 1', topik: 'Ide viral', peserta: ['Vina', 'Yoga'], batasGiliran: 3, dibuat: '2026-12-11T00:00:00.000Z', selesai: '2026-12-11T01:00:00.000Z', giliran: [{ agen: 'Vina', isi: 'Hook kuntilanak', waktu: '2026-12-11T00:10:00.000Z' }] });
cek('Notulen memuat nama, peserta, giliran', notulen.includes('Rapat Ep 1') && notulen.includes('Vina') && notulen.includes('Hook kuntilanak'));

// 3. API server (port uji 3107, DATA_DIR sementara)
fs.rmSync(DATA_UJI, { recursive: true, force: true });
fs.mkdirSync(DATA_UJI, { recursive: true });
const PORT = 3107;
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

  // --- Proyek konten ---
  const proyekSalah = await api('/api/proyek', { method: 'POST', body: JSON.stringify({ nama: '', agen: 'Vina' }) });
  cek('POST proyek tanpa nama -> 400', proyekSalah.status === 400);
  const proyek = await api('/api/proyek', { method: 'POST', body: JSON.stringify({ nama: 'Kuntilanak Ngonten Ep 1', deskripsi: 'Short viral', agen: 'Vina' }) });
  cek('POST proyek lolos, jenis animasi-viral', proyek.status === 201 && proyek.data.jenis === 'animasi-viral' && proyek.data.slug === 'kuntilanak-ngonten-ep-1');
  const folderProyek = path.join(DATA_UJI, 'proyek', 'kuntilanak-ngonten-ep-1');
  cek('Folder proyek + 6 subfolder tahap dibuat', fs.existsSync(folderProyek) && TAHAP_PROYEK.every((t) => fs.existsSync(path.join(folderProyek, t.id))));
  const berkasSalah = await api(`/api/proyek/${proyek.data.id}/berkas`, { method: 'POST', body: JSON.stringify({ tahap: '01-ide', nama: 'gambar.png', isi: 'x' }) });
  cek('POST berkas .png -> 400', berkasSalah.status === 400);
  const berkas1 = await api(`/api/proyek/${proyek.data.id}/berkas`, { method: 'POST', body: JSON.stringify({ tahap: '01-ide', nama: 'ide.md', isi: '# Hook kuntilanak' }) });
  cek('POST berkas ide.md lolos', berkas1.status === 201);
  const berkasDuplikat = await api(`/api/proyek/${proyek.data.id}/berkas`, { method: 'POST', body: JSON.stringify({ tahap: '01-ide', nama: 'ide.md', isi: 'baru' }) });
  cek('POST berkas sama tanpa timpa -> 409', berkasDuplikat.status === 409);
  const berkasTimpa = await api(`/api/proyek/${proyek.data.id}/berkas`, { method: 'POST', body: JSON.stringify({ tahap: '01-ide', nama: 'ide.md', isi: 'baru', timpa: true }) });
  cek('POST berkas sama dengan timpa -> 201', berkasTimpa.status === 201);
  const bacaBerkas = await api(`/api/proyek/${proyek.data.id}/berkas/01-ide/ide.md`);
  cek('GET isi berkas = isi timpa', bacaBerkas.status === 200 && bacaBerkas.data.isi === 'baru');
  const daftarBerkas = await api(`/api/proyek/${proyek.data.id}/berkas`);
  cek('GET daftar berkas memuat ide.md', daftarBerkas.status === 200 && daftarBerkas.data.some((b) => b.nama === 'ide.md' && b.tahap === '01-ide'));

  // --- Handoff ---
  const tugas = await api('/api/tugas', { method: 'POST', body: JSON.stringify({ judul: 'Ep 1 edit', agen: 'Vina' }) });
  cek('Tugas uji dibuat (Vina)', tugas.status === 201);
  const handoffSalah = await api('/api/handoff', { method: 'POST', body: JSON.stringify({ tugasId: tugas.data.id, dari: 'Yoga', ke: 'Vina' }) });
  cek('POST handoff dari agen salah -> 400', handoffSalah.status === 400);
  const h1 = await api('/api/handoff', { method: 'POST', body: JSON.stringify({ tugasId: tugas.data.id, dari: 'Vina', ke: 'Yoga', alasan: 'butuh editor' }) });
  cek('POST handoff Vina->Yoga lolos (menunggu)', h1.status === 201 && h1.data.status === 'menunggu');
  const hDuplikat = await api('/api/handoff', { method: 'POST', body: JSON.stringify({ tugasId: tugas.data.id, dari: 'Vina', ke: 'Budi' }) });
  cek('POST handoff kedua saat menunggu -> 400', hDuplikat.status === 400);
  const setuju = await api(`/api/handoff/${h1.data.id}/setuju`, { method: 'POST' });
  cek('Setuju handoff: tugas pindah ke Yoga', setuju.status === 200 && setuju.data.tugas.agen === 'Yoga' && setuju.data.handoff.status === 'disetujui');
  // Tolak 3x -> handoff ke-4 diblokir (429)
  for (let i = 1; i <= 3; i++) {
    const h = await api('/api/handoff', { method: 'POST', body: JSON.stringify({ tugasId: tugas.data.id, dari: 'Yoga', ke: 'Vina', alasan: `coba ${i}` }) });
    if (h.status !== 201) { cek(`Handoff tolak ${i} dibuat`, false, `status ${h.status}`); continue; }
    const tolak = await api(`/api/handoff/${h.data.id}/tolak`, { method: 'POST' });
    cek(`Tolak handoff ${i} tercatat`, tolak.status === 200 && tolak.data.handoff.status === 'ditolak');
  }
  const hBlokir = await api('/api/handoff', { method: 'POST', body: JSON.stringify({ tugasId: tugas.data.id, dari: 'Yoga', ke: 'Vina', alasan: 'coba 4' }) });
  cek('Handoff ke-4 setelah 3x ditolak -> 429 (dihentikan)', hBlokir.status === 429);

  // --- Chat ---
  const chatKosong = await api('/api/chat/Vina');
  cek('GET chat Vina awal kosong', chatKosong.status === 200 && chatKosong.data.length === 0);
  const chatSalah = await api('/api/chat/Zorro', { method: 'POST', body: JSON.stringify({ isi: 'halo' }) });
  cek('POST chat agen salah -> 400', chatSalah.status === 400);
  const chat1 = await api('/api/chat/Vina', { method: 'POST', body: JSON.stringify({ isi: 'Halo Vina, kerjakan Ep 1 ya', balasDenganAI: false }) });
  cek('POST chat tanpa AI: tersimpan, tanpa balasan palsu', chat1.status === 201 && chat1.data.pesan.isi.includes('Ep 1') && chat1.data.balasan === null);
  const chat2 = await api('/api/chat/Vina', { method: 'POST', body: JSON.stringify({ isi: 'Ada ide hook?', balasDenganAI: true }) });
  cek('POST chat dengan AI tanpa provider: balasan null, ada catatan', chat2.status === 201 && chat2.data.balasan === null && typeof chat2.data.catatan === 'string');
  const chatRiwayat = await api('/api/chat/Vina');
  cek('GET chat Vina: 2 pesan pemilik, tanpa balasan palsu', chatRiwayat.status === 200 && chatRiwayat.data.length === 2 && chatRiwayat.data.every((m) => m.dari === 'Pemilik'));

  // --- Rapat ---
  const rapatSalah = await api('/api/rapat', { method: 'POST', body: JSON.stringify({ nama: 'R', peserta: ['Vina'], topik: 'x' }) });
  cek('POST rapat 1 peserta -> 400', rapatSalah.status === 400);
  const rapat = await api('/api/rapat', { method: 'POST', body: JSON.stringify({ nama: 'Rapat Ep 1', peserta: ['Vina', 'Yoga'], topik: 'Ide viral', batasGiliran: 3 }) });
  cek('POST rapat lolos (batas 3 giliran)', rapat.status === 201 && rapat.data.batasGiliran === 3);
  const giliranSalah = await api(`/api/rapat/${rapat.data.id}/giliran`, { method: 'POST', body: JSON.stringify({ agen: 'Budi', isi: 'ikut' }) });
  cek('Giliran bukan peserta -> 400', giliranSalah.status === 400);
  const g1 = await api(`/api/rapat/${rapat.data.id}/giliran`, { method: 'POST', body: JSON.stringify({ agen: 'Vina', isi: 'Hook kuntilanak' }) });
  cek('Giliran 1 lolos, rapat masih berjalan', g1.status === 200 && g1.data.rapat.giliran.length === 1 && g1.data.ditutupOtomatis === false);
  await api(`/api/rapat/${rapat.data.id}/giliran`, { method: 'POST', body: JSON.stringify({ agen: 'Yoga', isi: 'Setuju' }) });
  const g3 = await api(`/api/rapat/${rapat.data.id}/giliran`, { method: 'POST', body: JSON.stringify({ agen: 'Vina', isi: 'Lanjut produksi' }) });
  cek('Giliran 3: batas tercapai, rapat tutup otomatis + notulen', g3.status === 200 && g3.data.ditutupOtomatis === true && g3.data.rapat.status === 'selesai' && g3.data.rapat.notulen.includes('Hook kuntilanak'));
  const g4 = await api(`/api/rapat/${rapat.data.id}/giliran`, { method: 'POST', body: JSON.stringify({ agen: 'Vina', isi: 'lagi' }) });
  cek('Giliran setelah rapat selesai -> 400', g4.status === 400);
  // Rapat dengan proyek: notulen tersimpan di folder proyek
  const rapat2 = await api('/api/rapat', { method: 'POST', body: JSON.stringify({ nama: 'Rapat Ep 2', peserta: ['Vina', 'Yoga'], topik: 'Naskah', proyekId: proyek.data.id, batasGiliran: 2 }) });
  await api(`/api/rapat/${rapat2.data.id}/giliran`, { method: 'POST', body: JSON.stringify({ agen: 'Vina', isi: 'Naskah siap' }) });
  const selesai2 = await api(`/api/rapat/${rapat2.data.id}/selesai`, { method: 'POST' });
  const notulenDiFolder = fs.readdirSync(folderProyek).filter((f) => f.startsWith('notulen-'));
  cek('Rapat selesai: notulen tersimpan di folder proyek', selesai2.status === 200 && selesai2.data.status === 'selesai' && notulenDiFolder.length === 1 && fs.readFileSync(path.join(folderProyek, notulenDiFolder[0]), 'utf-8').includes('Naskah siap'));
} catch (e) {
  cek('API proyek/handoff/chat/rapat merespons', false, String(e));
} finally {
  server.kill();
  await tunggu(500);
  fs.rmSync(DATA_UJI, { recursive: true, force: true });
}

// 4. Bundle memuat panel Fase 7
const distDir = path.join(ROOT, 'dist', 'assets');
const jsFiles = fs.existsSync(distDir) ? fs.readdirSync(distDir).filter((f) => f.endsWith('.js')) : [];
const bundle = jsFiles.map((f) => fs.readFileSync(path.join(distDir, f), 'utf-8')).join('\n');
cek('Bundle build ada', jsFiles.length > 0);
cek('Bundle memuat "Proyek Konten"', bundle.includes('Proyek Konten'));
cek('Bundle memuat "Handoff Antar-Agen"', bundle.includes('Handoff Antar-Agen'));
cek('Bundle memuat "Chat &"', bundle.includes('Chat &'));
cek('Bundle memuat "Ruang rapat"', bundle.includes('Ruang rapat'));
cek('Bundle memuat "Jalan ke sana"', bundle.includes('Jalan ke sana'));
cek('Bundle memuat "Lanjutkan loop"', bundle.includes('Lanjutkan loop'));

const ringkasan = [
  'TAHAP7_FASE7_UJI',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  'Catatan: uji ini skrip Node saja (logika gerak/proyek/handoff/rapat, API, build). Panel dan gerak 3D di browser HP BELUM TERVERIFIKASI (pelaksana tidak membuka browser manual, sesuai PRD A-04).',
  'Gerak karakter: jalur dari titik terverifikasi Blender (loop L1 + 16 anak tangga); pindah lantai hanya lewat tangga; tanpa teleport; delta dijepit 0,05 detik; pose berdiri/berjalan/naik-tangga. Pose duduk belum ada klip animasinya di .glb.',
  'File Tahap 1-6 tidak diubah.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
