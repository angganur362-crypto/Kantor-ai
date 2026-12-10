// Provider AI dan router fallback (server) — PRD 11.10 (7.9) dan 11.11 (7.10).
// Kunci API dienkripsi (AES-256-GCM) dengan kunci server di data/.kunci-server,
// disamarkan di UI, tidak pernah muncul di kode, log, atau ekspor.
// "Sign in with ChatGPT plan": diizinkan pemilik, TAPI cara resmi tertulis belum
// disampaikan — jadi TIDAK ada alur sign-in ChatGPT di sini, hanya provider
// OpenAI-compatible yang diisi pemilik sendiri.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { klasifikasiKegagalan, samarkanKunci, validasiUrutan } from '../client/src/lib/router.js';

const TIMEOUT_MS = Number(process.env.ROUTER_TIMEOUT_MS || 15000);

export function buatTokoProvider(dirData, dapatkanAgenAktif, catatToken) {
  const berkas = path.join(dirData, 'provider.json');
  const berkasKunci = path.join(dirData, '.kunci-server');
  const berkasLog = path.join(dirData, 'log.json');

  function kunciServer() {
    try {
      const hex = fs.readFileSync(berkasKunci, 'utf-8').trim();
      if (hex.length === 64) return Buffer.from(hex, 'hex');
    } catch {
      // Belum ada kunci; buat sekali dan simpan (bukan di kode).
    }
    const kunci = crypto.randomBytes(32);
    fs.mkdirSync(dirData, { recursive: true });
    fs.writeFileSync(berkasKunci, kunci.toString('hex'), { mode: 0o600 });
    return kunci;
  }

  function enkripsi(teks) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', kunciServer(), iv);
    const data = Buffer.concat([cipher.update(teks, 'utf8'), cipher.final()]);
    return Buffer.from(JSON.stringify({
      iv: iv.toString('base64'),
      data: data.toString('base64'),
      tag: cipher.getAuthTag().toString('base64')
    })).toString('base64');
  }

  function dekripsi(terenkripsi) {
    const { iv, data, tag } = JSON.parse(Buffer.from(terenkripsi, 'base64').toString('utf8'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', kunciServer(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  }

  function awal() {
    return { provider: [], router: { urutan: [] } };
  }

  function muat() {
    try {
      const isi = JSON.parse(fs.readFileSync(berkas, 'utf-8'));
      if (Array.isArray(isi.provider)) return isi;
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

  // --- Log aktivitas (PRD 11.17, bagian log) ---
  function tulisLog(jenis, detail, agen = null) {
    let daftar = [];
    try {
      daftar = JSON.parse(fs.readFileSync(berkasLog, 'utf-8'));
      if (!Array.isArray(daftar)) daftar = [];
    } catch {
      daftar = [];
    }
    daftar.push({ waktu: new Date().toISOString(), jenis, agen, detail });
    if (daftar.length > 500) daftar = daftar.slice(-500);
    fs.mkdirSync(dirData, { recursive: true });
    fs.writeFileSync(berkasLog, JSON.stringify(daftar, null, 2));
  }

  function bacaLog(filter = {}) {
    let daftar = [];
    try {
      daftar = JSON.parse(fs.readFileSync(berkasLog, 'utf-8'));
      if (!Array.isArray(daftar)) daftar = [];
    } catch {
      daftar = [];
    }
    if (filter.jenis) daftar = daftar.filter((e) => e.jenis === filter.jenis);
    if (filter.agen) daftar = daftar.filter((e) => e.agen === filter.agen);
    const limit = Number(filter.limit || 100);
    return daftar.slice(-limit);
  }

  // --- Provider ---
  function daftarProvider() {
    const data = muat();
    return data.provider.map((p) => ({
      id: p.id,
      nama: p.nama,
      baseUrl: p.baseUrl,
      model: p.model,
      kunciTersamar: samarkanKunci(dekripsi(p.kunciTerenkripsi))
    }));
  }

  function tambahProvider({ nama, baseUrl, model, kunci }) {
    const galat = [];
    if (!nama || String(nama).trim().length === 0) galat.push('nama provider wajib diisi');
    if (!baseUrl || !/^https?:\/\/.+/.test(baseUrl)) galat.push('base URL harus http(s)://...');
    if (!model || String(model).trim().length === 0) galat.push('nama model wajib diisi (diisi pemilik, bukan contoh)');
    if (!kunci || String(kunci).length < 8) galat.push('kunci API wajib diisi (minimal 8 karakter)');
    if (galat.length > 0) return { galat };
    const data = muat();
    const provider = {
      id: `provider-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      nama: String(nama).trim(),
      baseUrl: String(baseUrl).trim().replace(/\/+$/, ''),
      model: String(model).split(',').map((m) => m.trim()).filter(Boolean),
      kunciTerenkripsi: enkripsi(String(kunci))
    };
    data.provider.push(provider);
    simpan(data);
    tulisLog('provider', `Provider ditambah: ${provider.nama}`);
    return { provider: { id: provider.id, nama: provider.nama, baseUrl: provider.baseUrl, model: provider.model, kunciTersamar: samarkanKunci(kunci) } };
  }

  function hapusProvider(id) {
    const data = muat();
    const idx = data.provider.findIndex((p) => p.id === id);
    if (idx === -1) return { galat: ['provider tidak ditemukan'], kode: 404 };
    const [dihapus] = data.provider.splice(idx, 1);
    data.router.urutan = data.router.urutan.filter((e) => e.providerId !== id);
    simpan(data);
    tulisLog('provider', `Provider dihapus: ${dihapus.nama}`);
    return { provider: { id: dihapus.id, nama: dihapus.nama } };
  }

  function normalisasiBaseUrl(baseUrl) {
    const b = String(baseUrl).replace(/\/+$/, '');
    return b.endsWith('/v1') ? b : `${b}/v1`;
  }

  async function panggilDenganTimeout(url, opsi) {
    const kontrol = new AbortController();
    const timer = setTimeout(() => kontrol.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...opsi, signal: kontrol.signal });
      return res;
    } catch (e) {
      if (e.name === 'AbortError') {
        const err = new Error('tidak merespons (timeout)');
        err.kode = 'timeout';
        throw err;
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  async function ujiKoneksi(id) {
    const data = muat();
    const p = data.provider.find((x) => x.id === id);
    if (!p) return { galat: ['provider tidak ditemukan'], kode: 404 };
    try {
      const res = await panggilDenganTimeout(`${normalisasiBaseUrl(p.baseUrl)}/models`, {
        headers: { Authorization: `Bearer ${dekripsi(p.kunciTerenkripsi)}` }
      });
      if (!res.ok) return { ok: false, status: res.status, pesan: `Provider menjawab HTTP ${res.status}` };
      const json = await res.json().catch(() => ({}));
      tulisLog('provider', `Uji koneksi berhasil: ${p.nama}`);
      return { ok: true, status: 200, model: (json.data || []).map((m) => m.id) };
    } catch (e) {
      tulisLog('provider', `Uji koneksi gagal: ${p.nama} (${e.kode || e.message})`);
      return { ok: false, pesan: e.kode === 'timeout' ? 'Provider tidak merespons (timeout)' : String(e.message || e) };
    }
  }

  function aturRouter(urutan) {
    const data = muat();
    const galat = validasiUrutan(urutan, data.provider);
    if (galat.length > 0) return { galat };
    data.router.urutan = urutan.map((e) => ({ providerId: e.providerId, model: String(e.model).trim() }));
    simpan(data);
    tulisLog('router', `Urutan router diubah: ${data.router.urutan.map((e) => e.model).join(' -> ')}`);
    return { router: data.router };
  }

  // Jalankan prompt lewat router: coba urutan satu per satu sampai ada yang menjawab.
  async function jalankanRouter({ prompt, agen = null }) {
    const data = muat();
    const urutan = data.router.urutan;
    if (!prompt || String(prompt).trim().length === 0) return { galat: ['prompt wajib diisi'], kode: 400 };
    if (!urutan || urutan.length === 0) return { galat: ['urutan router kosong; atur provider dan urutan dulu'], kode: 400 };
    const percobaan = [];
    for (let i = 0; i < urutan.length; i++) {
      const entri = urutan[i];
      const p = data.provider.find((x) => x.id === entri.providerId);
      if (!p) {
        percobaan.push({ providerId: entri.providerId, model: entri.model, hasil: 'gagal', alasan: 'provider tidak ditemukan' });
        continue;
      }
      try {
        const res = await panggilDenganTimeout(`${normalisasiBaseUrl(p.baseUrl)}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${dekripsi(p.kunciTerenkripsi)}`
          },
          body: JSON.stringify({
            model: entri.model,
            messages: [{ role: 'user', content: String(prompt) }],
            max_tokens: 256
          })
        });
        if (res.status === 429) {
          percobaan.push({ providerId: p.id, model: entri.model, hasil: 'limit', alasan: 'kena batas (429)' });
          tulisLog('router', `Limit (429): ${p.nama} / ${entri.model}`, agen);
          continue;
        }
        if (!res.ok) {
          percobaan.push({ providerId: p.id, model: entri.model, hasil: 'gagal', alasan: `HTTP ${res.status}` });
          tulisLog('router', `Gagal (HTTP ${res.status}): ${p.nama} / ${entri.model}`, agen);
          continue;
        }
        const json = await res.json();
        const jawaban = json.choices?.[0]?.message?.content || '';
        const tokenPakai = json.usage?.total_tokens;
        if (agen && Number.isInteger(tokenPakai) && tokenPakai > 0) {
          catatToken({ agen, token: tokenPakai, sumber: 'provider', keperluan: 'router' });
        }
        tulisLog('router', `Dijawab oleh ${p.nama} / ${entri.model}${tokenPakai ? ` (${tokenPakai} token)` : ''}`, agen);
        return {
          jawaban,
          provider: p.nama,
          model: entri.model,
          token: Number.isInteger(tokenPakai) ? tokenPakai : null,
          sumberToken: Number.isInteger(tokenPakai) ? 'provider' : 'tidak-dilaporkan',
          percobaan
        };
      } catch (e) {
        const jenis = klasifikasiKegagalan(e);
        percobaan.push({ providerId: p.id, model: entri.model, hasil: jenis, alasan: e.kode === 'timeout' ? 'tidak merespons (timeout)' : String(e.message || e) });
        tulisLog('router', `${jenis === 'tidak-merespons' ? 'Tidak merespons' : 'Gagal'}: ${p.nama} / ${entri.model}`, agen);
      }
    }
    return { galat: ['semua provider di urutan gagal'], kode: 502, percobaan };
  }

  return {
    muat, daftarProvider, tambahProvider, hapusProvider, ujiKoneksi,
    aturRouter, jalankanRouter, tulisLog, bacaLog, berkas, berkasKunci, berkasLog,
    _dekripsi: dekripsi
  };
}
