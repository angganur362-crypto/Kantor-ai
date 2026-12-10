// Penyimpanan proyek konten (server) — berkas JSON lokal + folder output.
// PRD 11.12 (Fitur 7.11): folder output otomatis dengan subfolder per tahap;
// tidak menimpa berkas tanpa konfirmasi; akses folder terbatas (hanya lewat API).
import fs from 'fs';
import path from 'path';
import { TAHAP_PROYEK, slugProyek, validasiNamaBerkas, validasiTahap } from '../client/src/lib/proyek.js';

export function buatTokoProyek(dirData, dapatkanAgenAktif) {
  const berkas = path.join(dirData, 'proyek.json');
  const akarProyek = path.join(dirData, 'proyek');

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

  function folderProyek(proyek) {
    return path.join(akarProyek, proyek.slug);
  }

  function buat(data) {
    const galat = [];
    if (!data.nama || String(data.nama).trim().length === 0) galat.push('nama proyek wajib diisi');
    if (data.agen && !dapatkanAgenAktif().includes(data.agen)) galat.push('penanggung jawab harus salah satu dari agen aktif');
    if (galat.length > 0) return { galat };
    const daftar = muat();
    const sekarang = new Date().toISOString();
    const proyek = {
      id: `proyek-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      nama: String(data.nama).trim(),
      slug: slugProyek(data.nama),
      jenis: 'animasi-viral',
      deskripsi: String(data.deskripsi || '').trim(),
      agen: data.agen || null,
      status: 'aktif',
      dibuat: sekarang
    };
    // Folder output otomatis + subfolder per tahap kerja.
    const folder = folderProyek(proyek);
    fs.mkdirSync(folder, { recursive: true });
    for (const t of TAHAP_PROYEK) fs.mkdirSync(path.join(folder, t.id), { recursive: true });
    daftar.push(proyek);
    simpan(daftar);
    return { proyek };
  }

  function hapus(id) {
    const daftar = muat();
    const idx = daftar.findIndex((p) => p.id === id);
    if (idx === -1) return { galat: ['proyek tidak ditemukan'], kode: 404 };
    const [dihapus] = daftar.splice(idx, 1);
    simpan(daftar);
    fs.rmSync(folderProyek(dihapus), { recursive: true, force: true });
    return { proyek: dihapus };
  }

  function cari(id) {
    return muat().find((p) => p.id === id) || null;
  }

  function daftarBerkas(id) {
    const proyek = cari(id);
    if (!proyek) return { galat: ['proyek tidak ditemukan'], kode: 404 };
    const folder = folderProyek(proyek);
    const hasil = [];
    for (const t of TAHAP_PROYEK) {
      const dir = path.join(folder, t.id);
      let nama = [];
      try { nama = fs.readdirSync(dir).filter((f) => /\.(txt|md)$/i.test(f)); } catch { nama = []; }
      for (const n of nama) {
        const stat = fs.statSync(path.join(dir, n));
        hasil.push({ tahap: t.id, nama: n, ukuran: stat.size, diubah: stat.mtime.toISOString() });
      }
    }
    return { berkas: hasil };
  }

  // Simpan berkas teks ke subfolder tahap. Tanpa timpa=true, berkas yang sudah
  // ada ditolak (409) — tidak menimpa tanpa konfirmasi.
  function simpanBerkas(id, { tahap, nama, isi, timpa = false }) {
    const proyek = cari(id);
    if (!proyek) return { galat: ['proyek tidak ditemukan'], kode: 404 };
    const galat = [];
    if (!validasiTahap(tahap)) galat.push(`tahap tidak dikenal: ${tahap}`);
    galat.push(...validasiNamaBerkas(nama));
    if (typeof isi !== 'string') galat.push('isi berkas harus teks');
    if (galat.length > 0) return { galat };
    const tujuan = path.join(folderProyek(proyek), tahap, String(nama).trim());
    if (fs.existsSync(tujuan) && !timpa) {
      return { galat: ['berkas sudah ada; konfirmasi timpa untuk menimpa'], kode: 409 };
    }
    fs.mkdirSync(path.dirname(tujuan), { recursive: true });
    fs.writeFileSync(tujuan, isi);
    const stat = fs.statSync(tujuan);
    return { berkas: { tahap, nama: String(nama).trim(), ukuran: stat.size, diubah: stat.mtime.toISOString() } };
  }

  function bacaBerkas(id, tahap, nama) {
    const proyek = cari(id);
    if (!proyek) return { galat: ['proyek tidak ditemukan'], kode: 404 };
    if (!validasiTahap(tahap)) return { galat: [`tahap tidak dikenal: ${tahap}`] };
    const galat = validasiNamaBerkas(nama);
    if (galat.length > 0) return { galat };
    const tujuan = path.join(folderProyek(proyek), tahap, String(nama).trim());
    if (!fs.existsSync(tujuan)) return { galat: ['berkas tidak ditemukan'], kode: 404 };
    return { isi: fs.readFileSync(tujuan, 'utf-8') };
  }

  // Notulen rapat disimpan di folder proyek (akar, bukan subfolder tahap).
  function simpanNotulen(id, namaBerkas, isi) {
    const proyek = cari(id);
    if (!proyek) return { galat: ['proyek tidak ditemukan'], kode: 404 };
    const tujuan = path.join(folderProyek(proyek), namaBerkas);
    fs.writeFileSync(tujuan, isi);
    return { berkas: namaBerkas };
  }

  return { muat, buat, hapus, cari, daftarBerkas, simpanBerkas, bacaBerkas, simpanNotulen, berkas, akarProyek };
}
