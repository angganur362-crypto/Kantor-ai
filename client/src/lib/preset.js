// Preset cahaya — logika murni (tanpa React), dipakai aplikasi dan skrip uji.
// Sumber: preset_cahaya.json (Tahap 4 Fase 2). Jam ASUMSI: Siang 06:00-15:00, Sore 15:00-18:00, Malam 18:00-06:00.
import presetData from '../data/preset_cahaya.json' with { type: 'json' };

export const PRESET = presetData;

// Jam (0-23) -> nama preset
export function presetUntukJam(jam) {
  if (jam >= 6 && jam < 15) return 'siang';
  if (jam >= 15 && jam < 18) return 'sore';
  return 'malam';
}

export function presetRealtime(tanggal = new Date()) {
  return presetUntukJam(tanggal.getHours());
}

// Warna latar scene per preset (aplikasi three.js; .glb tidak menyimpan langit/World)
export const WARNA_LATAR = {
  siang: '#bfd4e6',
  sore: '#e8c9a0',
  malam: '#0a0f24'
};

// Cahaya matahari/bulan APLIKASI (directionalLight di Canvas).
// REDESAIN (2026-12-11): .glb baru TIDAK punya lampu sama sekali (tidak ada
// node light; entri "Sun" 2049 di ekstensi KHR_lights_punctual tidak terikat
// ke node mana pun sehingga tidak menyala). Jadi matahari/bulan disediakan
// aplikasi, dengan intensitas NORMAL three.js (~1, bukan lux Blender —
// bukti v5.6: matahari 2049 -> 50 (40x) tetap putih menyala).
// PERBAIKAN 2026-12-11 15:39 (laporan Angga di HP: "masih putih, terang
// banget"; verifikasi ?v=48: L1 sangat putih menyala): total cahaya
// (matahari + hemisphere + ambien) 1.45 membuat material krem/putih
// ter-clip jadi putih. Matahari siang DITURUNKAN 0.85->0.55, sore 0.8->0.5,
// agar warna material (kayu, krem, putih) tidak tercuci jadi putih.
export const CAHAYA_MATAHARI = {
  siang: { intensitas: 0.55, warna: '#fff2d8', posisi: [20, 30, 15] },
  sore: { intensitas: 0.5, warna: '#ffb37a', posisi: [-20, 25, 15] },
  malam: { intensitas: 0.25, warna: '#8fb0ff', posisi: [-15, 30, -10] }
};

// Lampu interior malam (pointLight di Canvas, hanya menyala saat malam):
// model terbuka tanpa atap, jadi siang/sore cukup matahari + hemisphere;
// malam butuh cahaya hangat agar interior dan agen tetap terbaca.
export const CAHAYA_MALAM_INTERIOR = {
  intensitas: 1.0,
  warna: '#ffd9a0',
  posisiL1: [0, 3.2, 0],
  posisiL2: [0, 7.2, 0]
};

// Warna material kunci .glb BARU (redesain) sebagai acuan — semuanya
// tersimpan sebagai baseColorFactor di kantor-ai.glb, jadi tidak lagi
// dikompensasi di aplikasi.
export const WARNA_MATERIAL_GLB = {
  Meja_Kayu_Muda: '#c8a06a',
  Layar_Biru: '#2a6fd6',
  Tanaman_Hijau: '#4d7c4a',
  Biru_Sign: '#1a5fd0',
  Lantai1_Krem: '#e8e0d0',
  Lantai2_Kayu: '#d8c8a8'
};

// Cahaya ambien (hemisphere) per preset. .glb tidak menyimpan langit/World
// Blender, jadi tanpa ini sisi yang membelakangi matahari hitam pekat dan
// warna tidak terlihat. Langit/ tanah mengikuti preset yang sama.
// PERBAIKAN 2026-12-11 15:39 (terang banget): siang 0.4->0.28, sore
// 0.38->0.26, agar total cahaya turun dan material terang tidak putih.
export const CAHAYA_AMBIEN = {
  siang: { langit: '#bfd4e6', tanah: '#8a7f70', intensitas: 0.28 },
  sore: { langit: '#e8c9a0', tanah: '#7a6f60', intensitas: 0.26 },
  malam: { langit: '#1a2340', tanah: '#2a2a30', intensitas: 0.25 }
};
