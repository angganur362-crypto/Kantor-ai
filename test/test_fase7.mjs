// Uji Tahap 7 Fase 7 — skrip Node (tanpa browser manual, sesuai PRD A-04).
// Logika gerak/proyek/handoff/rapat + API proyek/handoff/chat/rapat + build.
// Menulis ../tahap7_fase7_log.txt. Server uji memakai DATA_DIR sementara.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { ANAK_TANGGA, WAYPOINT, ayunanJalan, dekatTangga, faseLangkah, jalurKeSlot, jalurL1 as buatJalurL1, jepitDelta, keadaanGerak, panjangJalur, posisiDiJalur, putarHalus, putarTitikMengitariSendi, ruteInspeksiCEO, sudahTiba } from '../client/src/lib/gerak.js';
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

// 1. Logika gerak — REDESAIN: tangga LURUS tengah (X=0, Y -1..+3,8,
// Z 0,3..4,3, 16 anak), koridor L2, waypoint redesain. Loop L1 dan tangga
// spiral lama sudah TIDAK ADA.
cek('Anak tangga lurus 16, X=0 semua', ANAK_TANGGA.length === 16 && ANAK_TANGGA.every((a) => a.x === 0));
cek('Anak tangga pertama (0,-0.85,~0.43)', Math.abs(ANAK_TANGGA[0].y - (-0.85)) < 0.01 && Math.abs(ANAK_TANGGA[0].z - 0.425) < 0.01);
cek('Anak tangga terakhir (0,3.65,~4.18)', Math.abs(ANAK_TANGGA[15].y - 3.65) < 0.01 && Math.abs(ANAK_TANGGA[15].z - 4.175) < 0.01);
cek('Anak tangga z naik monoton', ANAK_TANGGA.every((a, i) => i === 0 || a.z > ANAK_TANGGA[i - 1].z));
cek('Waypoint tangga + koridor L2 ada', Boolean(WAYPOINT.tangga_kaki_L1 && WAYPOINT.tangga_puncak_L2 && WAYPOINT.koridor_L2_utara && WAYPOINT.koridor_L2_selatan && WAYPOINT.tengah_area_agen_L1));
cek('Waypoint depan ruangan L2 ada (8 ruangan)', Boolean(WAYPOINT.depan_MeetingRoom && WAYPOINT.depan_TrainingRoom && WAYPOINT.depan_HRRoom && WAYPOINT.depan_BreakRoom && WAYPOINT.depan_CEOOffice && WAYPOINT.depan_ServerRoom && WAYPOINT.depan_FinanceRoom && WAYPOINT.depan_Pantry));
const dariL1 = { x: -7.8, y: 1.95, z: 0.3, lantai: 1 };
const keL1 = { x: 3, y: 1.95, z: 0.3, lantai: 1 };
const jalurL1 = jalurKeSlot(dariL1, keL1);
cek('Jalur L1->L1: mulai dari posisi, akhir di tujuan', jalurL1[0].x === -7.8 && jalurL1[jalurL1.length - 1].x === 3 && jalurL1[jalurL1.length - 1].y === 1.95);
cek('Jalur L1->L1: semua titik z=0.3 (tetap di lantai 1)', jalurL1.every((p) => p.z === 0.3));
cek('Jalur L1->L1: lewat lorong selatan (y=-2.0, di selatan tangga, bukan menembus meja)', jalurL1.some((p) => p.y === -2.0 && p.z === 0.3));
const keL2 = { x: -0.75, y: 4.0, z: 4.3, lantai: 2 };
const jalurNaik = jalurKeSlot(dariL1, keL2);
cek('Jalur L1->L2: melewati tangga (z naik ke 4.3)', jalurNaik.some((p) => p.z > 4.2) && jalurNaik[jalurNaik.length - 1].z === 4.3);
cek('Jalur L1->L2: 16 anak tangga muncul berurutan naik', (() => {
  let idxTerakhir = -1;
  for (const anak of ANAK_TANGGA) {
    const idx = jalurNaik.findIndex((p, i) => i > idxTerakhir && p.x === anak.x && p.y === anak.y && p.z === anak.z);
    if (idx === -1) return false;
    idxTerakhir = idx;
  }
  return true;
})());
cek('Jalur L1->L2: tangga lurus X=0 (bukan spiral)', jalurNaik.filter((p) => p.z > 0.3 && p.z < 4.3).every((p) => p.x === 0));
const dariL2 = { x: -0.75, y: 4.0, z: 4.3, lantai: 2 };
const jalurTurun = jalurKeSlot(dariL2, keL1);
cek('Jalur L2->L1: akhir di tujuan lantai 1', jalurTurun[jalurTurun.length - 1].z === 0.3 && jalurTurun[jalurTurun.length - 1].x === 3);
cek('Jalur L2->L1: anak tangga turun berurutan', (() => {
  let idxTerakhir = -1;
  for (const anak of [...ANAK_TANGGA].reverse()) {
    const idx = jalurTurun.findIndex((p, i) => i > idxTerakhir && p.x === anak.x && p.y === anak.y && p.z === anak.z);
    if (idx === -1) return false;
    idxTerakhir = idx;
  }
  return true;
})());
const ruteCEO = ruteInspeksiCEO();
cek('Rute inspeksi CEO: mulai & berakhir di meja CEO (-9,6.3,4.3)', ruteCEO[0].x === -9 && ruteCEO[0].y === 6.3 && ruteCEO[0].z === 4.3 && ruteCEO[ruteCEO.length - 1].x === -9 && ruteCEO[ruteCEO.length - 1].z === 4.3);
cek('Rute inspeksi CEO: turun ke lantai 1 (ada titik z=0.3)', ruteCEO.some((p) => p.z === 0.3));
cek('Rute inspeksi CEO: melewati lorong depan meja agen (y=-2.0, selatan tangga)', ruteCEO.some((p) => p.x === -6 && p.y === -2.0) && ruteCEO.some((p) => p.x === 6 && p.y === -2.0));
cek('Panjang jalur > 0', panjangJalur(jalurL1) > 0);
cek('posisiDiJalur(0) = awal', (() => { const p = posisiDiJalur(jalurL1, 0); return p.x === -7.8 && p.y === 1.95; })());
cek('posisiDiJalur(panjang) = akhir + selesai', (() => { const p = posisiDiJalur(jalurL1, panjangJalur(jalurL1)); return p.selesai && p.x === 3; })());
cek('posisiDiJalur tengah: ada rotasi hadap', (() => { const p = posisiDiJalur(jalurL1, 1); return Number.isFinite(p.rotasiZ); })());
// Jalan mundur (laporan Angga 2026-12-12 10:10 WIB): hadap harus searah gerak.
// Timur -> -PI/2, utara -> 0, barat -> PI/2, selatan -> PI.
cek('rotasiZ: timur=-PI/2, utara=0, barat=PI/2, selatan=PI', (() => {
  const r = (dx, dy) => posisiDiJalur([{ x: 0, y: 0, z: 0.3 }, { x: dx, y: dy, z: 0.3 }], 0.5).rotasiZ;
  return Math.abs(r(1, 0) - (-Math.PI / 2)) < 0.01 && Math.abs(r(0, 1)) < 0.01
    && Math.abs(r(-1, 0) - Math.PI / 2) < 0.01 && Math.abs(Math.abs(r(0, -1)) - Math.PI) < 0.01;
})());
// Jalan tembus (laporan Angga 2026-12-12 10:10 WIB): jalur L1 tidak boleh
// masuk kotak meja (1,4x0,7 di tiap kolom x, baris y 2,5/4,5) atau tapak
// tangga (|x|<1,5, y -0,85..3,65) saat masih di lantai 1 (z=0,3).
cek('jalurL1: tidak menembus meja/tangga (baris belakang->depan, seberang)', (() => {
  const kolomX = [-7.8, -6.2, -4.6, -3.0, 3.0, 4.6, 6.2, 7.8];
  const diMeja = (p) => kolomX.some((dx) => Math.abs(p.x - dx) < 0.75) && ([2.5, 4.5].some((dy) => Math.abs(p.y - dy) < 0.4));
  const diTangga = (p) => p.z === 0.3 && Math.abs(p.x) < 1.5 && p.y > -0.85 && p.y < 3.65;
  const rute = [
    buatJalurL1({ x: -7.8, y: 3.95, z: 0.3 }, { x: 7.8, y: 1.95, z: 0.3 }),
    buatJalurL1({ x: 7.8, y: 3.95, z: 0.3 }, { x: -7.8, y: 3.95, z: 0.3 }),
    buatJalurL1({ x: -7.8, y: 1.95, z: 0.3 }, { x: 3, y: 1.95, z: 0.3 }),
    jalurKeSlot({ x: -7.8, y: 3.95, z: 0.3, lantai: 1 }, { x: -0.75, y: 4.0, z: 4.3, lantai: 2 })
  ];
  return rute.every((j) => j.every((p) => !diMeja(p) && !diTangga(p)));
})());
cek('sudahTiba: dekat = tiba, jauh = belum', sudahTiba({ x: 0, y: 0, z: 0 }, { x: 0.2, y: 0, z: 0 }) && !sudahTiba({ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }));
cek('jepitDelta: 10 -> 0.05, 0.01 tetap, negatif -> 0', jepitDelta(10) === 0.05 && jepitDelta(0.01) === 0.01 && jepitDelta(-1) === 0);
cek('keadaanGerak: berdiri/berjalan/naik-tangga', keadaanGerak({ bergerak: false, diTangga: false }) === 'berdiri' && keadaanGerak({ bergerak: true, diTangga: false }) === 'berjalan' && keadaanGerak({ bergerak: true, diTangga: true }) === 'naik-tangga');
cek('dekatTangga: di tangga lurus = ya, di meja = tidak', dekatTangga({ x: 0, y: 1, z: 2 }) && !dekatTangga({ x: -7.8, y: 1.95, z: 0.3 }));
// Jalan seperti manusia (2026-12-11 23:35): putar bertahap, ayunan kaki/lengan, lambai.
cek('putarHalus: selisih kecil langsung sampai target', putarHalus(0, 0.1, 0.05) === 0.1);
cek('putarHalus: selisih besar dibatasi kecepatan putar', Math.abs(putarHalus(0, 1.0, 0.05) - 0.15) < 1e-9 && Math.abs(putarHalus(0, -1.0, 0.05) + 0.15) < 1e-9);
cek('putarHalus: bungkus sudut lewat jalur terpendek', Math.abs(putarHalus(3.0, -3.0, 0.05) - 3.15) < 1e-9);
cek('faseLangkah: 0 -> 0, 1,2 m -> 2PI (satu siklus)', faseLangkah(0) === 0 && Math.abs(faseLangkah(1.2) - 2 * Math.PI) < 1e-9);
cek('ayunanJalan fase 0: kaki netral, lambai maksimal', (() => { const a = ayunanJalan(0); return a.kakiKiri === 0 && a.kakiKanan === 0 && Math.abs(a.lambai - 0.04) < 1e-9; })());
cek('ayunanJalan fase PI/2: kaki berlawanan, lengan berlawanan kaki sesisi, lambai 0', (() => { const a = ayunanJalan(Math.PI / 2); return Math.abs(a.kakiKiri - 0.5) < 1e-9 && Math.abs(a.kakiKanan + 0.5) < 1e-9 && Math.abs(a.lenganKiri + 0.8) < 1e-9 && Math.abs(a.lenganKanan - 0.8) < 1e-9 && Math.abs(a.lambai) < 1e-9; })());
cek('putarTitikMengitariSendi: sudut 0 = titik tetap', (() => { const p = putarTitikMengitariSendi({ x: 0.1, y: 0.465, z: 0 }, { x: 0.1, y: 0.88, z: 0 }, 0); return Math.abs(p.y - 0.465) < 1e-9 && Math.abs(p.z) < 1e-9; })());
cek('putarTitikMengitariSendi: 90 derajat kaki ayun maju 0,415 m', (() => { const p = putarTitikMengitariSendi({ x: 0.1, y: 0.465, z: 0 }, { x: 0.1, y: 0.88, z: 0 }, Math.PI / 2); return Math.abs(p.y - 0.88) < 1e-9 && Math.abs(p.z + 0.415) < 1e-9; })());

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
cek('Bundle memuat "Kembali ke meja"', bundle.includes('Kembali ke meja'));
cek('Bundle memuat "Inspeksi (turun ke L1)"', bundle.includes('Inspeksi (turun ke L1)'));

const ringkasan = [
  'TAHAP7_FASE7_UJI',
  `Tanggal: ${new Date().toISOString()}`,
  `Hasil: ${hasil.length - gagal}/${hasil.length} lolos`,
  ...hasil,
  'Catatan: uji ini skrip Node saja (logika gerak/proyek/handoff/rapat, API, build). Panel dan gerak 3D di browser HP BELUM TERVERIFIKASI (pelaksana tidak membuka browser manual, sesuai PRD A-04).',
  'Gerak karakter: jalur dari titik terverifikasi Blender redesain (tangga lurus tengah 16 anak + koridor L2 + depan ruangan); pindah lantai hanya lewat tangga; tanpa teleport; delta dijepit 0,05 detik; pose berdiri/berjalan/naik-tangga; rute inspeksi CEO pulang-pergi. Model baru statis (tanpa animasi baked) — gerak dihitung aplikasi. Pose duduk belum ada.',
  'File Tahap 1-6 tidak diubah.'
].join('\n');
fs.writeFileSync(LOG, ringkasan);
console.log(ringkasan);
process.exit(gagal === 0 ? 0 : 1);
