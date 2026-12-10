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

// Lampu .glb yang menyala per preset (nama objek di kantor-ai.glb)
export const LAMPU_PER_PRESET = {
  siang: ['Matahari_Siang', 'Cahaya_Interior_L1', 'Cahaya_Interior_L2', 'Cahaya_Resepsionis'],
  sore: ['Matahari_Sore', 'Cahaya_Interior_L1', 'Cahaya_Interior_L2', 'Cahaya_Resepsionis'],
  malam: ['Bulan_Malam', 'Cahaya_Malam_L1', 'Cahaya_Malam_L2']
};

// Semua lampu preset (untuk dimatikan saat ganti preset)
export const SEMUA_LAMPU = [
  'Matahari_Siang', 'Matahari_Sore', 'Bulan_Malam',
  'Cahaya_Interior_L1', 'Cahaya_Interior_L2', 'Cahaya_Resepsionis',
  'Cahaya_Malam_L1', 'Cahaya_Malam_L2'
];

// Warna material yang hilang di ekspor .glb: keempat material ini memakai
// tekstur Noise prosedural di Blender, yang tidak ikut terekspor sehingga
// baseColor-nya kosong dan three.js menampilkannya putih. Kompensasi di
// aplikasi (sama seperti langit yang dibuat ulang dari preset_cahaya.json).
// Nilai rekomendasi Muse: hijau rumput, krem plaza, abu trotoar, cokelat setapak.
export const WARNA_MATERIAL_HILANG = {
  Rumput_Taman: '#4d7c4a',
  Plaza_Prosedural: '#b8b0a4',
  Trotoar_Prosedural: '#9a9a9e',
  Setapak_Taman: '#a68b6a'
};

// Cahaya ambien (hemisphere) per preset. .glb tidak menyimpan langit/World
// Blender, jadi tanpa ini sisi yang membelakangi matahari hitam pekat dan
// warna tidak terlihat. Langit/ tanah mengikuti preset yang sama.
export const CAHAYA_AMBIEN = {
  siang: { langit: '#bfd4e6', tanah: '#8a7f70', intensitas: 0.6 },
  sore: { langit: '#e8c9a0', tanah: '#7a6f60', intensitas: 0.5 },
  malam: { langit: '#1a2340', tanah: '#2a2a30', intensitas: 0.25 }
};
