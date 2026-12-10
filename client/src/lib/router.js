// Logika router fallback — murni (tanpa React), dipakai aplikasi, server, dan skrip uji.
// PRD 11.10 (Fitur 7.10): urutan provider/model dapat diatur; pindah otomatis saat model
// utama gagal, kena batas, atau tidak merespons; tampilkan model yang benar-benar menjawab.
// Nama model diisi pengguna, tidak disalin dari contoh.

// Klasifikasi kegagalan panggilan provider.
export function klasifikasiKegagalan(error) {
  if (!error) return 'gagal';
  if (error.status === 429) return 'limit';
  if (error.kode === 'timeout' || error.name === 'TimeoutError' || error.name === 'AbortError') return 'tidak-merespons';
  if (error.status >= 500) return 'gagal';
  return 'gagal';
}

// Entri router berikutnya setelah indeks yang gagal (null bila habis).
export function entriBerikutnya(urutan, indeksGagal) {
  const berikutnya = indeksGagal + 1;
  return berikutnya < urutan.length ? { entri: urutan[berikutnya], indeks: berikutnya } : null;
}

// Validasi urutan router: tiap entri harus punya providerId dan model.
export function validasiUrutan(urutan, providerTersedia) {
  const galat = [];
  if (!Array.isArray(urutan) || urutan.length === 0) galat.push('urutan router kosong');
  for (const e of urutan || []) {
    if (!e.providerId) galat.push('entri router tanpa providerId');
    else if (!providerTersedia.some((p) => p.id === e.providerId)) galat.push(`provider tidak ditemukan: ${e.providerId}`);
    if (!e.model || String(e.model).trim().length === 0) galat.push('entri router tanpa nama model');
  }
  return galat;
}

// Samarkan kunci API untuk UI: hanya 4 karakter terakhir yang tampil.
export function samarkanKunci(kunci) {
  if (!kunci) return '';
  const k = String(kunci);
  if (k.length <= 4) return '••••';
  return `••••${k.slice(-4)}`;
}
