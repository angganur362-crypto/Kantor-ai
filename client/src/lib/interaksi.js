// Logika interaksi — murni (tanpa React), dipakai aplikasi dan skrip uji.
// Sakelar (PRD 11.4), label agen (PRD 11.5), rekam tur (PRD 11.3).
//
// REDESAIN (2026-12-11): sakelar "Lalu Lintas" dan "Adegan Pejalan" DIHAPUS.
// Model baru tidak punya kendaraan, jalur kendaraan, maupun animasi baked
// (tidak ada Mobil/Motor/Jalur_Kendaraan dan tidak ada clip .glb). Semua
// 12 karakter statis di .glb dan geraknya dihitung aplikasi (lib/gerak).
// Satu-satunya sakelar tampilan yang tersisa: "Sorot Agen".
export function objekUntukSakelar(namaSakelar) {
  return [];
}

export function animasiUntukSakelar(namaSakelar) {
  return [];
}

export const SAKELAR_DEFAULT = { sorotAgen: true };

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
