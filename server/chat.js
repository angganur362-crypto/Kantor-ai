// Chat langsung dan ruang rapat (server) — PRD 11.16 (Fitur 7.15).
// Chat: pesan pemilik ke agen tersimpan; balasan agen hanya dari router AI
// (Fase 6) — tanpa provider, tidak ada balasan palsu.
// Rapat: giliran bicara dibatasi; saat batas tercapai rapat menutup otomatis
// dan notulen dibuat; notulen dapat disimpan ke folder proyek.
import fs from 'fs';
import path from 'path';
import { BATAS_GILIRAN_BAWAAN, buatNotulen, rapatPenuh } from '../client/src/lib/rapat.js';

export function buatTokoChat(dirData, dapatkanAgenAktif, jalankanRouter, tokoProyek) {
  const berkasChat = path.join(dirData, 'chat.json');
  const berkasRapat = path.join(dirData, 'rapat.json');

  function muatJson(berkas) {
    try {
      const isi = JSON.parse(fs.readFileSync(berkas, 'utf-8'));
      return isi;
    } catch {
      return berkas === berkasChat ? {} : [];
    }
  }

  function simpanJson(berkas, data) {
    fs.mkdirSync(dirData, { recursive: true });
    fs.writeFileSync(berkas, JSON.stringify(data, null, 2));
  }

  // --- Chat langsung per agen ---
  function riwayatChat(agen) {
    const semua = muatJson(berkasChat);
    return semua[agen] || [];
  }

  async function kirimChat(agen, { isi, balasDenganAI = false }) {
    const galat = [];
    if (!dapatkanAgenAktif().includes(agen)) galat.push('agen harus salah satu dari agen aktif');
    if (!isi || String(isi).trim().length === 0) galat.push('pesan wajib diisi');
    if (galat.length > 0) return { galat };
    const semua = muatJson(berkasChat);
    const daftar = semua[agen] || [];
    const sekarang = new Date().toISOString();
    const pesan = { id: `pesan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, dari: 'Pemilik', isi: String(isi).trim(), waktu: sekarang };
    daftar.push(pesan);
    let balasan = null;
    let catatan = null;
    if (balasDenganAI) {
      const hasil = await jalankanRouter({
        prompt: `Kamu adalah ${agen}, agen di Kantor AI (agensi konten video pendek per episode). Jawab singkat dalam Bahasa Indonesia.\n\nPemilik: ${pesan.isi}`,
        agen
      });
      if (hasil.jawaban) {
        balasan = {
          id: `pesan-${Date.now()}-balasan`,
          dari: 'agen',
          isi: hasil.jawaban,
          waktu: new Date().toISOString(),
          model: `${hasil.provider} / ${hasil.model}`
        };
        daftar.push(balasan);
      } else {
        catatan = 'Router belum menjawab (tidak ada provider atau semua gagal); pesan tersimpan, balasan menunggu.';
      }
    } else {
      catatan = 'Pesan tersimpan; balasan AI tidak diminta.';
    }
    semua[agen] = daftar;
    simpanJson(berkasChat, semua);
    return { pesan, balasan, catatan };
  }

  // --- Ruang rapat ---
  function muatRapat() {
    const isi = muatJson(berkasRapat);
    return Array.isArray(isi) ? isi : [];
  }

  function buatRapat({ nama, peserta, topik, proyekId = null, batasGiliran = BATAS_GILIRAN_BAWAAN }) {
    const galat = [];
    if (!nama || String(nama).trim().length === 0) galat.push('nama rapat wajib diisi');
    if (!Array.isArray(peserta) || peserta.length < 2) galat.push('rapat butuh minimal 2 peserta');
    const aktif = dapatkanAgenAktif();
    for (const p of peserta || []) {
      if (!aktif.includes(p)) galat.push(`peserta bukan agen aktif: ${p}`);
    }
    if (!Number.isInteger(batasGiliran) || batasGiliran < 2 || batasGiliran > 50) {
      galat.push('batas giliran harus 2..50');
    }
    if (proyekId && !tokoProyek.cari(proyekId)) galat.push('proyek tidak ditemukan');
    if (galat.length > 0) return { galat };
    const daftar = muatRapat();
    const rapat = {
      id: `rapat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      nama: String(nama).trim(),
      peserta: [...peserta],
      topik: String(topik || '').trim(),
      proyekId,
      batasGiliran,
      giliran: [],
      status: 'berjalan',
      dibuat: new Date().toISOString(),
      selesai: null,
      notulen: null
    };
    daftar.push(rapat);
    simpanJson(berkasRapat, daftar);
    return { rapat };
  }

  function tutupRapat(rapat, daftar) {
    rapat.status = 'selesai';
    rapat.selesai = new Date().toISOString();
    rapat.notulen = buatNotulen(rapat);
    if (rapat.proyekId) {
      tokoProyek.simpanNotulen(rapat.proyekId, `notulen-${rapat.id}.md`, rapat.notulen);
    }
    simpanJson(berkasRapat, daftar);
    return rapat;
  }

  function tambahGiliran(id, { agen, isi }) {
    const daftar = muatRapat();
    const rapat = daftar.find((r) => r.id === id);
    if (!rapat) return { galat: ['rapat tidak ditemukan'], kode: 404 };
    const galat = [];
    if (rapat.status !== 'berjalan') galat.push('rapat sudah selesai');
    if (!rapat.peserta.includes(agen)) galat.push('hanya peserta rapat yang boleh bicara');
    if (!isi || String(isi).trim().length === 0) galat.push('isi giliran wajib diisi');
    if (rapatPenuh(rapat)) galat.push('batas giliran tercapai; rapat sudah ditutup');
    if (galat.length > 0) return { galat, kode: 400 };
    rapat.giliran.push({ agen, isi: String(isi).trim(), waktu: new Date().toISOString() });
    let ditutupOtomatis = false;
    if (rapatPenuh(rapat)) {
      tutupRapat(rapat, daftar);
      ditutupOtomatis = true;
    } else {
      simpanJson(berkasRapat, daftar);
    }
    return { rapat, ditutupOtomatis };
  }

  function selesaikanRapat(id) {
    const daftar = muatRapat();
    const rapat = daftar.find((r) => r.id === id);
    if (!rapat) return { galat: ['rapat tidak ditemukan'], kode: 404 };
    if (rapat.status !== 'berjalan') return { galat: ['rapat sudah selesai'], kode: 400 };
    tutupRapat(rapat, daftar);
    return { rapat };
  }

  return {
    riwayatChat, kirimChat, muatRapat, buatRapat, tambahGiliran, selesaikanRapat,
    berkasChat, berkasRapat
  };
}
