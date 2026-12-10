// Penyimpanan tugas (server) — berkas JSON lokal, tanpa database.
// Setiap perubahan status tercatat di riwayat tugas dengan waktu kejadian.
import fs from 'fs';
import path from 'path';
import { bolehMulai, tugasJatuhTempo, transisiValid, validasiTugas } from '../client/src/lib/tugas.js';

export function buatTokoTugas(dirData, dapatkanAgenAktif) {
  // dapatkanAgenAktif: fungsi () -> [nama agen aktif] (dari toko agen, maks 12).
  const berkas = path.join(dirData, 'tugas.json');

  function muat() {
    try {
      const isi = JSON.parse(fs.readFileSync(berkas, 'utf-8'));
      return Array.isArray(isi) ? isi : [];
    } catch {
      return [];
    }
  }

  function simpan(daftar) {
    fs.mkdirSync(dirData, { recursive: true });
    fs.writeFileSync(berkas, JSON.stringify(daftar, null, 2));
  }

  function tambah(data) {
    const galat = validasiTugas(data, dapatkanAgenAktif());
    if (galat.length > 0) return { galat };
    const daftar = muat();
    const sekarang = new Date().toISOString();
    const tugas = {
      id: `tugas-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      judul: String(data.judul).trim(),
      deskripsi: String(data.deskripsi || '').trim(),
      agen: data.agen,
      status: 'antre',
      jadwal: data.jadwal || null,
      lembur: Boolean(data.lembur),
      dibuat: sekarang,
      mulai: null,
      selesai: null,
      riwayat: [{ status: 'antre', waktu: sekarang, kejadian: 'dibuat' }]
    };
    daftar.push(tugas);
    simpan(daftar);
    return { tugas };
  }

  function ubahStatus(id, statusBaru, kejadian = 'manual') {
    if (!['antre', 'berjalan', 'selesai', 'gagal'].includes(statusBaru)) {
      return { galat: [`status tidak dikenal: ${statusBaru}`] };
    }
    const daftar = muat();
    const tugas = daftar.find((t) => t.id === id);
    if (!tugas) return { galat: ['tugas tidak ditemukan'], kode: 404 };
    if (!transisiValid(tugas.status, statusBaru)) {
      return { galat: [`perpindahan ${tugas.status} -> ${statusBaru} tidak diizinkan`], kode: 400 };
    }
    const sekarang = new Date().toISOString();
    tugas.status = statusBaru;
    if (statusBaru === 'berjalan' && !tugas.mulai) tugas.mulai = sekarang;
    if (statusBaru === 'selesai' || statusBaru === 'gagal') tugas.selesai = sekarang;
    if (statusBaru === 'antre') { tugas.mulai = null; tugas.selesai = null; }
    tugas.riwayat.push({ status: statusBaru, waktu: sekarang, kejadian });
    simpan(daftar);
    return { tugas };
  }

  function hapus(id) {
    const daftar = muat();
    const idx = daftar.findIndex((t) => t.id === id);
    if (idx === -1) return { galat: ['tugas tidak ditemukan'], kode: 404 };
    const [dihapus] = daftar.splice(idx, 1);
    simpan(daftar);
    return { tugas: dihapus };
  }

  // Pindah tugas ke agen lain (dipakai handoff yang disetujui). Status tugas
  // tidak berubah; perpindahan tercatat di riwayat.
  function pindahAgen(id, agenBaru) {
    const daftar = muat();
    const tugas = daftar.find((t) => t.id === id);
    if (!tugas) return { galat: ['tugas tidak ditemukan'], kode: 404 };
    if (!dapatkanAgenAktif().includes(agenBaru)) {
      return { galat: ['agen tujuan harus salah satu dari agen aktif'], kode: 400 };
    }
    if (tugas.agen === agenBaru) return { galat: ['tugas sudah dipegang agen itu'], kode: 400 };
    const agenLama = tugas.agen;
    tugas.agen = agenBaru;
    tugas.riwayat.push({
      status: tugas.status,
      waktu: new Date().toISOString(),
      kejadian: `handoff: ${agenLama} -> ${agenBaru}`
    });
    simpan(daftar);
    return { tugas };
  }

  // Penjadwal: tugas antre yang jadwalnya jatuh tempo dimulai otomatis,
  // kecuali di jam istirahat malam (18:00-06:00) tanpa lembur.
  function prosesJadwal(sekarang = new Date()) {
    const daftar = muat();
    const berubah = [];
    for (const tugas of daftar) {
      if (!tugasJatuhTempo(tugas, sekarang)) continue;
      if (!bolehMulai(sekarang.getHours(), tugas.lembur)) continue; // malam, istirahat
      const hasil = ubahStatus(tugas.id, 'berjalan', 'jadwal');
      if (hasil.tugas) berubah.push(hasil.tugas);
    }
    return berubah;
  }

  return { muat, tambah, ubahStatus, hapus, pindahAgen, prosesJadwal, berkas };
}
