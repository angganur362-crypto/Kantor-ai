// Penyimpanan meter token (server) — berkas JSON lokal.
// Pemakaian hanya tercatat dari kejadian nyata (panggilan provider, Fase 6).
// Sampai ada provider, meter bernilai 0 dengan sumber 'belum-ada'.
import fs from 'fs';
import path from 'path';
import { cekBatas, pemakaianPerAgen } from '../client/src/lib/token.js';

export function buatTokoToken(dirData, dapatkanAgenAktif) {
  const berkas = path.join(dirData, 'token.json');

  function awal() {
    return {
      sumber: 'belum-ada',
      batasHarian: 0,
      batasBulanan: 0,
      catatan: []
    };
  }

  function muat() {
    try {
      const isi = JSON.parse(fs.readFileSync(berkas, 'utf-8'));
      if (Array.isArray(isi.catatan)) return isi;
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

  function hariIni() {
    return new Date().toISOString().slice(0, 10);
  }

  function bulanIni() {
    return new Date().toISOString().slice(0, 7);
  }

  function terpakaiHariIni(data) {
    const h = hariIni();
    return data.catatan.filter((c) => c.tanggal === h).reduce((s, c) => s + c.token, 0);
  }

  function terpakaiBulanIni(data) {
    const b = bulanIni();
    return data.catatan.filter((c) => c.tanggal.slice(0, 7) === b).reduce((s, c) => s + c.token, 0);
  }

  function meter() {
    const data = muat();
    const harian = terpakaiHariIni(data);
    const bulanan = terpakaiBulanIni(data);
    return {
      sumber: data.sumber,
      total: data.catatan.reduce((s, c) => s + c.token, 0),
      harian,
      bulanan,
      batasHarian: data.batasHarian,
      batasBulanan: data.batasBulanan,
      sisaHarian: data.batasHarian > 0 ? data.batasHarian - harian : null,
      sisaBulanan: data.batasBulanan > 0 ? data.batasBulanan - bulanan : null,
      perAgen: pemakaianPerAgen(data.catatan)
    };
  }

  function aturBatas(batasHarian, batasBulanan) {
    const data = muat();
    if (batasHarian !== undefined) {
      if (!Number.isInteger(batasHarian) || batasHarian < 0) return { galat: ['batas harian harus bilangan bulat >= 0'] };
      data.batasHarian = batasHarian;
    }
    if (batasBulanan !== undefined) {
      if (!Number.isInteger(batasBulanan) || batasBulanan < 0) return { galat: ['batas bulanan harus bilangan bulat >= 0'] };
      data.batasBulanan = batasBulanan;
    }
    simpan(data);
    return { meter: meter() };
  }

  // Catat pemakaian nyata dari provider. Ditolak bila melewati batas yang diatur.
  function catat({ agen, token, sumber = 'provider', keperluan = '' }) {
    const data = muat();
    if (!agen || !dapatkanAgenAktif().includes(agen)) return { galat: ['agen harus salah satu dari agen aktif'], kode: 400 };
    if (!Number.isInteger(token) || token <= 0) return { galat: ['token harus bilangan bulat > 0'], kode: 400 };
    const harian = terpakaiHariIni(data);
    const bulanan = terpakaiBulanIni(data);
    const cekH = cekBatas(harian, data.batasHarian, token);
    if (!cekH.boleh) return { galat: ['batas harian tercapai'], kode: 429 };
    const cekB = cekBatas(bulanan, data.batasBulanan, token);
    if (!cekB.boleh) return { galat: ['batas bulanan tercapai'], kode: 429 };
    const entri = {
      id: `token-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      agen, token, sumber, keperluan,
      tanggal: hariIni(),
      waktu: new Date().toISOString()
    };
    data.catatan.push(entri);
    if (data.sumber === 'belum-ada') data.sumber = sumber;
    simpan(data);
    return { catatan: entri, meter: meter() };
  }

  return { muat, simpan, meter, aturBatas, catat, berkas };
}
