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
