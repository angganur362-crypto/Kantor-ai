// Logika interaksi — murni (tanpa React), dipakai aplikasi dan skrip uji.
// Sakelar (PRD 11.4), label agen (PRD 11.5), rekam tur (PRD 11.3).

// Objek .glb per sakelar (berdasar nama objek di kantor-ai.glb)
export function objekUntukSakelar(namaSakelar) {
  if (namaSakelar === 'laluLintas') return ['Mobil_1', 'Mobil_2', 'Motor_1', 'Motor_2', 'Jalur_Kendaraan'];
  if (namaSakelar === 'pejalan') return ['Karakter_Vina', 'Karakter_Budi', 'Jalur_Berjalan_L1', 'Jalur_Naik_Tangga'];
  return [];
}

// Animasi .glb per sakelar (nama clip di kantor-ai.glb)
export function animasiUntukSakelar(namaSakelar) {
  if (namaSakelar === 'laluLintas') return ['Mobil_1Action', 'Mobil_2Action', 'Motor_1Action', 'Motor_2Action'];
  if (namaSakelar === 'pejalan') return ['Karakter_VinaAction', 'Karakter_BudiAction'];
  return [];
}

export const SAKELAR_DEFAULT = { sorotAgen: true, pejalan: true, laluLintas: true };

// Label agen — state machine hover / pin (klik) / lepas.
// state: { hover: nama|null, pin: nama|null }
export function labelAwal() {
  return { hover: null, pin: null };
}

export function labelHover(state, nama) {
  return { ...state, hover: nama };
}

export function labelKlik(state, nama) {
  // Klik agen yang sudah di-pin -> lepas. Klik agen lain -> pindah pin.
  return { ...state, pin: state.pin === nama ? null : nama, hover: nama };
}

export function labelLepas(state) {
  return { ...state, pin: null, hover: null };
}

// Agen yang labelnya tampil: yang di-pin, atau yang di-hover (jika tidak ada pin).
export function labelTampil(state) {
  return state.pin || state.hover;
}

// Cari nama karakter dari objek yang diklik (naik rantai parent sampai Karakter_*).
export function cariKarakter(obj) {
  let o = obj;
  while (o) {
    if (typeof o.name === 'string' && o.name.startsWith('Karakter_')) return o.name.replace('Karakter_', '');
    o = o.parent;
  }
  return null;
}

// Rekam tur — state machine. Perekaman video butuh MediaRecorder di browser;
// di Node (skrip uji) MediaRecorder tidak ada -> didukung: false.
export function rekamAwal() {
  return { status: 'idle', didukung: typeof MediaRecorder !== 'undefined' };
}

export function rekamMulai(state) {
  if (!state.didukung) return { ...state, status: 'tidak-didukung' };
  if (state.status === 'merekam') return state;
  return { ...state, status: 'merekam' };
}

export function rekamBerhenti(state) {
  if (state.status !== 'merekam') return state;
  return { ...state, status: 'selesai' };
}
