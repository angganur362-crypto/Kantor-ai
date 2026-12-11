// Logika kamera — murni (tanpa React/three), dipakai aplikasi dan skrip uji.
// Sudut pandang (PRD 11.2): Depan, Dari Atas, Samping Kanan, Samping Kiri, Belakang, Mata Pejalan + Reset (R).
//
// PENTING — sistem koordinat: three.js memakai Y-up (Y = vertikal), sedangkan
// Blender memakai Z-up. Semua posisi/target di sini SUDAH dalam koordinat
// three.js, dikonversi dari koordinat Blender (x, y, z) -> three.js (x, z, -y).
// Inilah akar masalah tampilan hitam/putih sebelumnya: nilai Blender dipakai
// mentah di three.js sehingga kamera berada di bawah tanah (Y negatif) dan
// gedung tidak pernah masuk bingkai. Jangan kembalikan ke nilai Blender.
//
// REDESAIN (2026-12-11): gedung baru 24 lebar (X -12..+12) x 16 dalam
// (Y -8..+8), 2 lantai terbuka tanpa atap, tinggi dinding ~5,8.
// Default = isometrik dari BARAT DAYA (depan-kiri), seperti gambar
// referensi. Pelajaran ?v=47: menaikkan kamera (Y=9) TIDAK memperbaiki
// alas menyentuh bawah (0px) — alas tetap di tepi bawah di v44-v47
// apa pun tinggi/targetnya. Penyebab: target terlalu TINGGI sehingga
// gedung bergeser TURUN di bingkai. Perbaikan: target DITURUNKAN
// drastis (Y 2.5->0.5, dekat alas) agar gedung bergeser NAIK dan
// alas ada jarak ke bawah. Kamera tetap [-8,9,20] (jarak ~22).
export const POSISI_DEFAULT = [-8, 9, 20];
export const TARGET_DEFAULT = [0, 0.5, 0];

// Pusat orbit tur 360 (tengah gedung secara vertikal) + radius/tinggi orbit.
// Diturunkan mengikuti target agar alas tidak menyentuh bawah saat tur.
export const TUR_PUSAT = [0, 1, 0];
export const TUR_RADIUS = 20;
export const TUR_TINGGI = 8;

export const ANGLE_KAMERA = {
  depan: { label: 'Depan', posisi: [0, 4, 18], target: [0, 2, 0] },
  atas: { label: 'Dari Atas', posisi: [0, 25, 2], target: [0, 0, 0] },
  kanan: { label: 'Samping Kanan', posisi: [22, 6, 0], target: [0, 2.5, 0] },
  kiri: { label: 'Samping Kiri', posisi: [-22, 6, 0], target: [0, 2.5, 0] },
  belakang: { label: 'Belakang', posisi: [0, 6, -22], target: [0, 2.5, 0] },
  pejalan: { label: 'Mata Pejalan', posisi: [0, 1.7, 15], target: [0, 2, 0] }
};

export function sudutKamera(nama) {
  if (nama === 'reset') return { label: 'Reset', posisi: POSISI_DEFAULT, target: TARGET_DEFAULT };
  return ANGLE_KAMERA[nama] || null;
}

// Satu langkah lerp menuju tujuan (faktor 0..1). Mengembalikan posisi/target baru.
export function langkahLerp(posisi, target, tujuanPosisi, tujuanTarget, faktor = 0.08) {
  const lerp = (a, b) => a.map((v, i) => v + (b[i] - v) * faktor);
  return { posisi: lerp(posisi, tujuanPosisi), target: lerp(target, tujuanTarget) };
}

export function jarak(a, b) {
  return Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));
}

export function tujuanTercapai(posisi, target, tujuanPosisi, tujuanTarget, toleransi = 0.05) {
  return jarak(posisi, tujuanPosisi) < toleransi && jarak(target, tujuanTarget) < toleransi;
}

// Tur 360: sudut (radian) bertambah seiring waktu; 1 putaran penuh dalam 60 detik.
export function sudutTur(waktuDetik, sudutAwal = 0) {
  return sudutAwal + (waktuDetik * Math.PI * 2) / 60;
}

// Posisi tur dalam koordinat three.js (Y-up): lingkaran di bidang XZ pada
// ketinggian Y = tinggi, berpusat di (pusat[0], pusat[2]).
export function posisiTur(sudut, radius = TUR_RADIUS, tinggi = TUR_TINGGI, pusat = TUR_PUSAT) {
  return [pusat[0] + Math.cos(sudut) * radius, tinggi, pusat[2] + Math.sin(sudut) * radius];
}
