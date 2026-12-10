// Logika meter token dan ringkasan kemajuan — murni (tanpa React), dipakai aplikasi, server, dan skrip uji.
// PRD 11.15 (Fitur 7.14): meter hanya menampilkan data provider atau berlabel perkiraan.
// Belum ada provider terhubung (Fase 6), jadi meter mulai dari 0 dengan sumber 'belum-ada' —
// tidak ada angka pemakaian yang dibuat-buat.

export const SUMBER_METER = {
  'belum-ada': 'Belum ada data provider',
  provider: 'Data provider',
  perkiraan: 'Perkiraan'
};

// Apakah pemakaian tambahan masih dalam batas? Batas 0/null = tidak dibatasi.
export function cekBatas(terpakai, batas, tambahan = 0) {
  if (!batas || batas <= 0) return { boleh: true, sisa: null };
  const sisa = batas - terpakai;
  return { boleh: sisa >= tambahan, sisa };
}

// Ringkasan pemakaian per agen dari catatan pemakaian.
export function pemakaianPerAgen(catatan) {
  const r = {};
  for (const c of catatan) {
    r[c.agen] = (r[c.agen] || 0) + c.token;
  }
  return r;
}

// Ringkasan kemajuan dari daftar tugas NYATA (PRD: tanpa progres palsu).
// tingkatSelesai dihitung dari data nyata: selesai / total.
export function ringkasanKemajuan(daftarTugas, sekarang = new Date()) {
  const total = daftarTugas.length;
  const selesai = daftarTugas.filter((t) => t.status === 'selesai').length;
  const berjalan = daftarTugas.filter((t) => t.status === 'berjalan').length;
  const antre = daftarTugas.filter((t) => t.status === 'antre').length;
  const gagal = daftarTugas.filter((t) => t.status === 'gagal').length;
  const hariIni = sekarang.toISOString().slice(0, 10);
  const selesaiHariIni = daftarTugas.filter(
    (t) => t.status === 'selesai' && t.selesai && t.selesai.slice(0, 10) === hariIni
  ).length;
  const perAgen = {};
  for (const t of daftarTugas) {
    perAgen[t.agen] = perAgen[t.agen] || { total: 0, selesai: 0, berjalan: 0 };
    perAgen[t.agen].total += 1;
    if (t.status === 'selesai') perAgen[t.agen].selesai += 1;
    if (t.status === 'berjalan') perAgen[t.agen].berjalan += 1;
  }
  return {
    total, selesai, berjalan, antre, gagal, selesaiHariIni,
    tingkatSelesai: total === 0 ? 0 : Math.round((selesai / total) * 100),
    perAgen
  };
}

export function formatToken(n) {
  return Number(n || 0).toLocaleString('id-ID');
}
