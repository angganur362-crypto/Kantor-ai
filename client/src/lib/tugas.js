// Logika sistem tugas — murni (tanpa React), dipakai aplikasi, server, dan skrip uji.
// PRD 11.13 (Fitur 7.12): status nyata antre, berjalan, selesai, gagal; status hanya berubah
// dari kejadian nyata (aksi pemilik atau jadwal yang jatuh tempo) dan tercatat dengan waktu.
// Aturan Tahap 4: agen kerja 06:00-18:00, malam istirahat, lembur hanya jika pekerjaan belum selesai.

export const STATUS_TUGAS = ['antre', 'berjalan', 'selesai', 'gagal'];

export const LABEL_STATUS = {
  antre: 'Antre',
  berjalan: 'Berjalan',
  selesai: 'Selesai',
  gagal: 'Gagal'
};

// Perpindahan status yang diizinkan.
export const TRANSISI_VALID = {
  antre: ['berjalan', 'gagal'],
  berjalan: ['selesai', 'gagal'],
  selesai: ['antre'], // buka lagi
  gagal: ['antre'] // buka lagi
};

export function transisiValid(dari, ke) {
  return (TRANSISI_VALID[dari] || []).includes(ke);
}

// Jam kerja agen: 06:00-18:00. Di luar itu hanya lembur.
export function jamKerja(jam) {
  return jam >= 6 && jam < 18;
}

export function bolehMulai(jam, lembur = false) {
  return jamKerja(jam) || Boolean(lembur);
}

// Validasi data tugas baru. agenAktif: daftar nama karakter aktif (dari slots.json).
export function validasiTugas(data, agenAktif) {
  const galat = [];
  if (!data.judul || String(data.judul).trim().length === 0) galat.push('judul wajib diisi');
  if (!data.agen || !agenAktif.includes(data.agen)) galat.push('agen harus salah satu dari 12 agen aktif');
  if (data.jadwal) {
    const t = new Date(data.jadwal);
    if (Number.isNaN(t.getTime())) galat.push('jadwal tidak valid');
  }
  return galat;
}

// Apakah tugas sudah jatuh tempo untuk dimulai (status antre + jadwal terlewati)?
export function tugasJatuhTempo(tugas, sekarang = new Date()) {
  if (!tugas || tugas.status !== 'antre' || !tugas.jadwal) return false;
  return new Date(tugas.jadwal).getTime() <= sekarang.getTime();
}

// Tugas aktif seorang agen: yang berjalan dulu, lalu antre dengan jadwal paling awal.
export function tugasAktifAgen(daftarTugas, namaAgen) {
  const milik = daftarTugas.filter((t) => t.agen === namaAgen);
  const berjalan = milik.find((t) => t.status === 'berjalan');
  if (berjalan) return berjalan;
  const antre = milik
    .filter((t) => t.status === 'antre')
    .sort((a, b) => new Date(a.jadwal || a.dibuat) - new Date(b.jadwal || b.dibuat));
  return antre[0] || null;
}

export function ringkasanTugas(daftarTugas) {
  const r = { antre: 0, berjalan: 0, selesai: 0, gagal: 0 };
  for (const t of daftarTugas) if (r[t.status] !== undefined) r[t.status] += 1;
  return r;
}
