// Penyimpanan agen, tim, dan skill (server) — berkas JSON lokal.
// Skill hanya data teks, tidak pernah dijalankan sebagai kode.
// Templat tim hanya mengatur anggota tim, tidak pernah mengisi skill.
import fs from 'fs';
import path from 'path';
import { MAKS_AGEN_AKTIF, TEMPLAT_TIM, anggotaTemplat, kustomisasiDefault, validasiAktifkan, validasiKustomisasi, validasiSkill } from '../client/src/lib/agen.js';

// Peran dan gender awal (keputusan Angga, Tahap 2 dan Tahap 5).
const PERAN_AWAL = {
  Angga: 'CEO', Bagas: 'COO', Citra: 'General Manager', Dimas: 'Project Manager',
  Kirana: 'Creative Director', Laras: 'Content Manager', Nadia: 'Social Media Manager',
  Raka: 'Team Leader', Sinta: 'Content Strategist', Yoga: 'Content Creator',
  Vina: 'Video Editor & Graphic Designer', Budi: 'Staff / Admin'
};
const GENDER_AWAL = {
  Angga: 'laki-laki', Bagas: 'laki-laki', Citra: 'perempuan', Dimas: 'laki-laki',
  Kirana: 'perempuan', Laras: 'perempuan', Nadia: 'perempuan', Raka: 'laki-laki',
  Sinta: 'perempuan', Yoga: 'laki-laki', Vina: 'perempuan', Budi: 'laki-laki'
};

export function buatTokoAgen(dirData, dirDataUtama) {
  const berkas = path.join(dirData, 'agen.json');

  function awal() {
    const slots = JSON.parse(fs.readFileSync(path.join(dirDataUtama, 'slots.json'), 'utf-8'));
    const agen = slots.map((s) => {
      const aktif = s.status === 'aktif';
      const nama = s.nama_karakter || s.nama;
      return {
        slot: s.nama,
        nama,
        peran: aktif ? (PERAN_AWAL[nama] || '-') : '-',
        aktif,
        kustomisasi: kustomisasiDefault(GENDER_AWAL[nama]),
        skill: []
      };
    });
    return { agen, tim: [] };
  }

  function muat() {
    try {
      const isi = JSON.parse(fs.readFileSync(berkas, 'utf-8'));
      if (Array.isArray(isi.agen)) return isi;
      return awal();
    } catch {
      const data = awal();
      simpan(data);
      return data;
    }
  }

  function simpan(data) {
    fs.mkdirSync(dirData, { recursive: true });
    fs.writeFileSync(berkas, JSON.stringify(data, null, 2));
  }

  function agenAktif() {
    return muat().agen.filter((a) => a.aktif).map((a) => a.nama);
  }

  function aktifkan(slot, nama, peran) {
    const data = muat();
    const galat = validasiAktifkan(data.agen, slot, nama);
    if (galat.length > 0) return { galat };
    if (data.agen.filter((a) => a.aktif).length >= MAKS_AGEN_AKTIF) {
      return { galat: [`maksimal ${MAKS_AGEN_AKTIF} agen aktif`] };
    }
    const entri = data.agen.find((a) => a.slot === slot);
    entri.nama = String(nama).trim();
    entri.peran = peran || 'Staff / Admin';
    entri.aktif = true;
    entri.kustomisasi = kustomisasiDefault('laki-laki');
    simpan(data);
    return { agen: entri };
  }

  function nonaktifkan(nama) {
    const data = muat();
    const entri = data.agen.find((a) => a.nama === nama && a.aktif);
    if (!entri) return { galat: ['agen aktif tidak ditemukan'], kode: 404 };
    // Dilarang menonaktifkan agen yang sedang menjalankan tugas.
    try {
      const tugas = JSON.parse(fs.readFileSync(path.join(dirData, 'tugas.json'), 'utf-8'));
      if (tugas.some((t) => t.agen === nama && t.status === 'berjalan')) {
        return { galat: ['agen sedang menjalankan tugas; selesaikan atau gagalkan dulu'], kode: 400 };
      }
    } catch {
      // Belum ada berkas tugas; lanjut.
    }
    entri.aktif = false;
    entri.peran = '-';
    data.tim.forEach((t) => { t.anggota = t.anggota.filter((m) => m !== nama); });
    simpan(data);
    return { agen: entri };
  }

  function ubahKustomisasi(nama, kustomisasi) {
    const galat = validasiKustomisasi(kustomisasi);
    if (galat.length > 0) return { galat };
    const data = muat();
    const entri = data.agen.find((a) => a.nama === nama);
    if (!entri) return { galat: ['agen tidak ditemukan'], kode: 404 };
    entri.kustomisasi = { ...entri.kustomisasi, ...kustomisasi };
    simpan(data);
    return { agen: entri };
  }

  function cariAgen(data, nama) {
    return data.agen.find((a) => a.nama === nama);
  }

  function tambahSkill(nama, skill) {
    const galat = validasiSkill(skill);
    if (galat.length > 0) return { galat };
    const data = muat();
    const entri = cariAgen(data, nama);
    if (!entri) return { galat: ['agen tidak ditemukan'], kode: 404 };
    const baru = {
      id: `skill-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      judul: String(skill.judul).trim(),
      isi: String(skill.isi || ''),
      aktif: true,
      dibuat: new Date().toISOString()
    };
    entri.skill.push(baru);
    simpan(data);
    return { skill: baru };
  }

  function ubahSkill(nama, id, perubahan) {
    const data = muat();
    const entri = cariAgen(data, nama);
    if (!entri) return { galat: ['agen tidak ditemukan'], kode: 404 };
    const skill = entri.skill.find((s) => s.id === id);
    if (!skill) return { galat: ['skill tidak ditemukan'], kode: 404 };
    if (perubahan.judul !== undefined) skill.judul = String(perubahan.judul).trim();
    if (perubahan.isi !== undefined) skill.isi = String(perubahan.isi);
    if (perubahan.aktif !== undefined) skill.aktif = Boolean(perubahan.aktif);
    simpan(data);
    return { skill };
  }

  function hapusSkill(nama, id) {
    const data = muat();
    const entri = cariAgen(data, nama);
    if (!entri) return { galat: ['agen tidak ditemukan'], kode: 404 };
    const idx = entri.skill.findIndex((s) => s.id === id);
    if (idx === -1) return { galat: ['skill tidak ditemukan'], kode: 404 };
    const [dihapus] = entri.skill.splice(idx, 1);
    simpan(data);
    return { skill: dihapus };
  }

  function buatTim(namaTim) {
    if (!namaTim || String(namaTim).trim().length === 0) return { galat: ['nama tim wajib diisi'] };
    const data = muat();
    if (data.tim.some((t) => t.nama.toLowerCase() === String(namaTim).trim().toLowerCase())) {
      return { galat: ['nama tim sudah dipakai'] };
    }
    const tim = { id: `tim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, nama: String(namaTim).trim(), anggota: [] };
    data.tim.push(tim);
    simpan(data);
    return { tim };
  }

  function hapusTim(id) {
    const data = muat();
    const idx = data.tim.findIndex((t) => t.id === id);
    if (idx === -1) return { galat: ['tim tidak ditemukan'], kode: 404 };
    const [dihapus] = data.tim.splice(idx, 1);
    simpan(data);
    return { tim: dihapus };
  }

  function ubahAnggotaTim(id, nama, tambah) {
    const data = muat();
    const tim = data.tim.find((t) => t.id === id);
    if (!tim) return { galat: ['tim tidak ditemukan'], kode: 404 };
    const agen = data.agen.find((a) => a.nama === nama && a.aktif);
    if (!agen) return { galat: ['agen aktif tidak ditemukan'], kode: 400 };
    if (tambah) {
      if (!tim.anggota.includes(nama)) tim.anggota.push(nama);
    } else {
      tim.anggota = tim.anggota.filter((m) => m !== nama);
    }
    simpan(data);
    return { tim };
  }

  function terapkanTemplat(templatId, namaTim) {
    const templat = TEMPLAT_TIM.find((t) => t.id === templatId);
    if (!templat) return { galat: ['templat tidak ditemukan'], kode: 404 };
    const data = muat();
    const anggota = anggotaTemplat(templat, data.agen);
    const nama = (namaTim && String(namaTim).trim()) || templat.nama;
    let tim = data.tim.find((t) => t.nama.toLowerCase() === nama.toLowerCase());
    if (!tim) {
      tim = { id: `tim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, nama, anggota: [] };
      data.tim.push(tim);
    }
    for (const m of anggota) if (!tim.anggota.includes(m)) tim.anggota.push(m);
    simpan(data);
    // Templat tidak menyentuh skill siapa pun.
    return { tim, templat: templat.nama };
  }

  return {
    muat, simpan, agenAktif, aktifkan, nonaktifkan, ubahKustomisasi,
    tambahSkill, ubahSkill, hapusSkill, buatTim, hapusTim, ubahAnggotaTim, terapkanTemplat, berkas
  };
}
