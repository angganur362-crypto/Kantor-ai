// Logika kamera — murni (tanpa React/three), dipakai aplikasi dan skrip uji.
// Sudut pandang (PRD 11.2): Depan, Dari Atas, Samping Kanan, Samping Kiri, Belakang, Mata Pejalan + Reset (R).
export const POSISI_DEFAULT = [28, -36, 18];
export const TARGET_DEFAULT = [0, -5, 3];

export const ANGLE_KAMERA = {
  depan: { label: 'Depan', posisi: [0, -38, 10], target: [0, 0, 4] },
  atas: { label: 'Dari Atas', posisi: [0, 0, 55], target: [0, 0, 0] },
  kanan: { label: 'Samping Kanan', posisi: [38, 0, 10], target: [0, 0, 4] },
  kiri: { label: 'Samping Kiri', posisi: [-38, 0, 10], target: [0, 0, 4] },
  belakang: { label: 'Belakang', posisi: [0, 38, 10], target: [0, 0, 4] },
  pejalan: { label: 'Mata Pejalan', posisi: [0, -20, 1.7], target: [0, 0, 2] }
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

export function posisiTur(sudut, radius = 35, tinggi = 18, pusat = [0, 0, 4]) {
  return [pusat[0] + Math.cos(sudut) * radius, pusat[1] + Math.sin(sudut) * radius, tinggi];
}
