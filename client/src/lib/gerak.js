// Logika gerak karakter — murni (tanpa React), dipakai Scene3D dan skrip uji.
// REDESAIN (2026-12-11): kantor 2 lantai terbuka. Jalur memakai titik
// terverifikasi dari Blender (karakter_redesain.json / layout_redesain.json):
// tangga LURUS tengah (X -1.5..+1.5, kaki Y=-1 z=0.3 -> puncak Y=+3.8 z=4.3,
// 16 anak), koridor L2, dan depan tiap ruangan L2.
// Pindah lantai hanya lewat tangga; tidak ada teleport.
// Tujuan baru dihitung dari posisi saat ini (re-planning), bukan dari slot awal.
// Tab tidak aktif tidak membuat lompatan: delta waktu dijepit (maks 0,05 detik).
// Pose mengikuti keadaan (berdiri/berjalan/naik tangga).
// Model baru STATIS (tanpa animasi baked di .glb) — gerak dihitung aplikasi;
// tidak ada klip animasi baru yang diklaim. Pose "duduk" belum ada.

export const KECEPATAN_JALAN = 1.2; // meter/detik
export const AMBANG_TIBA = 0.3; // meter

// Waypoint (koordinat Blender Z-up) — sama dengan karakter_redesain.json.
export const WAYPOINT = {
  tangga_kaki_L1: { x: 0, y: -2.0, z: 0.3 },
  tangga_puncak_L2: { x: 0, y: 5.0, z: 4.3 },
  koridor_L2_tengah: { x: 0, y: 0, z: 4.3 },
  koridor_L2_utara: { x: 0, y: 4.0, z: 4.3 },
  koridor_L2_selatan: { x: 0, y: -4.0, z: 4.3 },
  depan_MeetingRoom: { x: -0.75, y: 4.0, z: 4.3 },
  depan_TrainingRoom: { x: 0.75, y: 4.0, z: 4.3 },
  depan_HRRoom: { x: -0.75, y: -4.0, z: 4.3 },
  depan_BreakRoom: { x: 0.75, y: -4.0, z: 4.3 },
  depan_CEOOffice: { x: -5.25, y: 4.0, z: 4.3 },
  depan_ServerRoom: { x: 5.25, y: 4.0, z: 4.3 },
  depan_FinanceRoom: { x: -5.25, y: -4.0, z: 4.3 },
  depan_Pantry: { x: 5.25, y: -4.0, z: 4.3 },
  pintu_masuk_L1: { x: 0, y: -8.0, z: 0.3 },
  tengah_area_agen_L1: { x: 0, y: 0.5, z: 0.3 }
};

// Titik jalan di depan kelompok meja (lorong tengah L1, Y=0.5) — dipakai
// rute inspeksi CEO saat mengecek agen.
export const LORONG_INSPEKSI = [
  { x: -6, y: 0.5, z: 0.3 },
  { x: 6, y: 0.5, z: 0.3 }
];

// 16 anak tangga LURUS tengah: X=0, Y -1 -> +3.8 (0,3/anak), Z 0,3 -> 4,3
// (naik 0,25/anak) — sama dengan karakter_redesain.json.
export const ANAK_TANGGA = Array.from({ length: 16 }, (_, i) => ({
  x: 0,
  y: -1 + (i + 0.5) * 0.3,
  z: 0.3 + (i + 0.5) * 0.25
}));

export const PANGKAL_TANGGA = { x: 0, y: -1, z: 0.3 }; // kaki tangga L1
export const PUNCAK_TANGGA = { x: 0, y: 3.8, z: 4.3 }; // puncak tangga L2

export function jarak(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function sudahTiba(pos, tujuan, ambang = AMBANG_TIBA) {
  return jarak(pos, tujuan) <= ambang;
}

// Jepit delta waktu agar tab yang lama tidak aktif tidak membuat lompatan.
export function jepitDelta(dt) {
  if (!Number.isFinite(dt) || dt < 0) return 0;
  return Math.min(dt, 0.05);
}

export function keadaanGerak({ bergerak, diTangga }) {
  if (!bergerak) return 'berdiri';
  if (diTangga) return 'naik-tangga';
  return 'berjalan';
}

// Di tangga lurus tengah: |x| <= 1,6, Y -1..3,8, dan sudah naik dari lantai.
export function dekatTangga(pos) {
  return Math.abs(pos.x) <= 1.6 && pos.y >= -1 && pos.y <= 3.8 && pos.z > 0.3 && pos.z < 4.3;
}

function dekat(pos, titik, ambang = 0.6) {
  return Math.hypot(pos.x - titik.x, pos.y - titik.y) <= ambang;
}

// Koridor L2 (X=0) dari tangga menuju ruangan: utara (Y=4) untuk ruangan
// baris belakang (Y 0..8), selatan (Y=-4) untuk ruangan baris depan (Y -8..0).
function koridorKe(tujuan) {
  const segmen = [];
  if (tujuan.y >= 0) {
    segmen.push(WAYPOINT.koridor_L2_utara);
  } else {
    segmen.push(WAYPOINT.koridor_L2_utara, WAYPOINT.koridor_L2_tengah, WAYPOINT.koridor_L2_selatan);
  }
  return segmen;
}

// Susun jalur (waypoint) dari posisi sekarang ke tujuan.
// dari: {x,y,z,lantai} (lantai 1 atau 2). tujuan: {x,y,z,lantai}.
// L1->L1 lewat lorong tengah (Y=0.5) agar tidak menabrak meja.
// Pindah lantai hanya lewat tangga lurus tengah.
export function jalurKeSlot(dari, tujuan) {
  const lantaiDari = dari.lantai === 2 ? 2 : 1;
  const lantaiKe = tujuan.lantai === 2 ? 2 : 1;
  const posisi = { x: dari.x, y: dari.y, z: dari.z };
  const target = { x: tujuan.x, y: tujuan.y, z: tujuan.z };
  const jalur = [posisi];
  const tengah = WAYPOINT.tengah_area_agen_L1;
  const kaki = WAYPOINT.tangga_kaki_L1;
  const puncak = WAYPOINT.tangga_puncak_L2;

  if (lantaiDari === 1 && lantaiKe === 1) {
    if (!dekat(posisi, tengah)) jalur.push(tengah);
    jalur.push(target);
  } else if (lantaiDari === 1 && lantaiKe === 2) {
    if (!dekat(posisi, tengah)) jalur.push(tengah);
    jalur.push(kaki);
    jalur.push(...ANAK_TANGGA);
    jalur.push(puncak);
    jalur.push(...koridorKe(target));
    jalur.push(target);
  } else if (lantaiDari === 2 && lantaiKe === 1) {
    jalur.push(...koridorKe(posisi).reverse());
    jalur.push(puncak);
    jalur.push(...[...ANAK_TANGGA].reverse());
    jalur.push(kaki);
    jalur.push(tengah);
    jalur.push(target);
  } else {
    // Lantai 2 ke lantai 2: lewat koridor tengah, lalu ke tujuan.
    jalur.push(...koridorKe(posisi).reverse());
    jalur.push(...koridorKe(target));
    jalur.push(target);
  }
  return jalur;
}

// Rute INSPEKSI CEO (pulang-pergi): CEO Office L2 -> tangga tengah ->
// area agen L1 (berjalan di depan kelompok meja, mengecek) -> kembali naik
// ke CEO Office. Dipakai saat Angga memilih "Inspeksi".
export function ruteInspeksiCEO() {
  const ceo = { x: -9, y: 6.3, z: 4.3 };
  const turun = [
    WAYPOINT.depan_CEOOffice,
    WAYPOINT.koridor_L2_utara,
    WAYPOINT.tangga_puncak_L2,
    ...[...ANAK_TANGGA].reverse(),
    WAYPOINT.tangga_kaki_L1,
    WAYPOINT.tengah_area_agen_L1,
    LORONG_INSPEKSI[0],
    LORONG_INSPEKSI[1],
    WAYPOINT.tengah_area_agen_L1,
    WAYPOINT.tangga_kaki_L1,
    ...ANAK_TANGGA,
    WAYPOINT.tangga_puncak_L2,
    WAYPOINT.koridor_L2_utara,
    WAYPOINT.depan_CEOOffice
  ];
  return [ceo, ...turun, ceo];
}

export function panjangJalur(jalur) {
  let total = 0;
  for (let i = 1; i < jalur.length; i++) total += jarak(jalur[i - 1], jalur[i]);
  return total;
}

// Posisi + arah hadap pada jarak tertentu sepanjang jalur.
export function posisiDiJalur(jalur, jarakTempuh) {
  const akhir = jalur[jalur.length - 1];
  // Jepit ke ujung bila sudah sampai (toleransi float) agar karakter benar-benar tiba.
  if (jarakTempuh >= panjangJalur(jalur) - 1e-9) {
    return { x: akhir.x, y: akhir.y, z: akhir.z, rotasiZ: 0, selesai: true };
  }
  let sisa = Math.max(0, jarakTempuh);
  for (let i = 1; i < jalur.length; i++) {
    const seg = jarak(jalur[i - 1], jalur[i]);
    if (sisa <= seg) {
      const t = seg === 0 ? 0 : sisa / seg;
      const a = jalur[i - 1];
      const b = jalur[i];
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      // Karakter menghadap +Y saat rotasi 0 (Blender): rotasi_z = atan2(dx, dy).
      const rotasiZ = Math.atan2(b.x - a.x, b.y - a.y);
      return { x, y, z, rotasiZ, selesai: false };
    }
    sisa -= seg;
  }
  return { x: akhir.x, y: akhir.y, z: akhir.z, rotasiZ: 0, selesai: true };
}
