// Handoff antar-agen (server) — PRD 11.14 (Fitur 7.13).
// Persetujuan manual: tugas baru pindah agen setelah handoff disetujui.
// Batas pengulangan: 3 kali ditolak -> handoff untuk tugas itu dihentikan.
import fs from 'fs';
import path from 'path';
import { BATAS_ULANG, bolehHandoffLagi } from '../client/src/lib/handoff.js';

export function buatTokoHandoff(dirData, dapatkanAgenAktif, tokoTugas) {
  const berkas = path.join(dirData, 'handoff.json');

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

  function jumlahDitolak(tugasId) {
    return muat().filter((h) => h.tugasId === tugasId && h.status === 'ditolak').length;
  }

  function buat({ tugasId, dari, ke, alasan }) {
    const galat = [];
    const tugas = tokoTugas.muat().find((t) => t.id === tugasId);
    if (!tugas) galat.push('tugas tidak ditemukan');
    else if (tugas.agen !== dari) galat.push(`tugas saat ini dipegang ${tugas.agen}, bukan ${dari}`);
    if (!dapatkanAgenAktif().includes(ke)) galat.push('agen tujuan harus salah satu dari agen aktif');
    if (dari === ke) galat.push('agen tujuan sama dengan agen asal');
    const daftar = muat();
    if (daftar.some((h) => h.tugasId === tugasId && h.status === 'menunggu')) {
      galat.push('sudah ada handoff yang menunggu untuk tugas ini');
    }
    const ditolak = jumlahDitolak(tugasId);
    if (!bolehHandoffLagi(ditolak)) {
      galat.push(`batas pengulangan handoff tercapai (${BATAS_ULANG}x ditolak); handoff dihentikan`);
    }
    if (galat.length > 0) return { galat, kode: galat.some((g) => g.includes('batas pengulangan')) ? 429 : 400 };
    const sekarang = new Date().toISOString();
    const handoff = {
      id: `handoff-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tugasId, dari, ke,
      alasan: String(alasan || '').trim(),
      status: 'menunggu',
      dibuat: sekarang,
      diputuskan: null
    };
    daftar.push(handoff);
    simpan(daftar);
    return { handoff };
  }

  function putuskan(id, setuju) {
    const daftar = muat();
    const h = daftar.find((x) => x.id === id);
    if (!h) return { galat: ['handoff tidak ditemukan'], kode: 404 };
    if (h.status !== 'menunggu') return { galat: [`handoff sudah ${h.status}`], kode: 400 };
    const sekarang = new Date().toISOString();
    if (setuju) {
      const pindah = tokoTugas.pindahAgen(h.tugasId, h.ke);
      if (pindah.galat) return { galat: pindah.galat, kode: pindah.kode || 400 };
      h.status = 'disetujui';
      h.diputuskan = sekarang;
      simpan(daftar);
      return { handoff: h, tugas: pindah.tugas };
    }
    h.status = 'ditolak';
    h.diputuskan = sekarang;
    simpan(daftar);
    return { handoff: h, ditolakKe: jumlahDitolak(h.tugasId) };
  }

  return { muat, buat, putuskan, jumlahDitolak, berkas };
}
