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

// JALAN SEPERTI MANUSIA (2026-12-11 23:35, laporan Angga: jalannya kaya
// hantu, belok kiri/kanan harus muter seperti manusia asli, kaya Roblox).
// Sebelumnya rotasi langsung diset ke arah segmen (snap instan) dan badan
// meluncur tanpa gerak kaki — jadi seperti hantu melayang. Perbaikan:
// (1) putar badan BERTAHAP menuju arah gerak (maks KECEPATAN_PUTAR
// radian/detik); (2) ayunan kaki/lengan + lambai badan prosedural
// (karakter .glb statis, tanpa armature — gerak dihitung aplikasi).
export const KECEPATAN_PUTAR = 3.0; // radian/detik saat belok
export const PANJANG_LANGKAH = 0.6; // meter per langkah
export const AYUN_KAKI = 0.5; // radian ayunan kaki
export const AYUN_LENGAN = 0.8; // radian ayunan lengan (berlawanan kaki) — 0,8 rad (~46°) agar TERLIHAT jelas (lengan hitam di atas torso hitam; ?v=66 hanya menangkap miring 5-15°)
export const AMPLITUDO_LAMBAI = 0.04; // naik-turun badan saat jalan (meter)
export const TINGGI_PINGGUL = 0.88; // sumbu putar kaki (meter, dari .glb)
export const TINGGI_BAHU = 1.36; // sumbu putar lengan (meter, dari .glb)

// Putar halus menuju arah target: kembalikan rotasi baru setelah memutar
// paling banyak kecepatanPutar*dt radian ke arah terdekat. Menangani
// bungkus sudut (-PI..PI) agar selalu lewat jalur terpendek.
export function putarHalus(rotasiSaatIni, rotasiTarget, dt, kecepatanPutar = KECEPATAN_PUTAR) {
  let selisih = rotasiTarget - rotasiSaatIni;
  while (selisih > Math.PI) selisih -= 2 * Math.PI;
  while (selisih <= -Math.PI) selisih += 2 * Math.PI;
  const maks = kecepatanPutar * dt;
  if (Math.abs(selisih) <= maks) return rotasiTarget;
  return rotasiSaatIni + Math.sign(selisih) * maks;
}

// Fase langkah (radian) dari jarak tempuh. Satu siklus penuh (kiri+kanan)
// = 2 langkah = 1,2 m.
export function faseLangkah(jarakTempuh) {
  return (jarakTempuh / (2 * PANJANG_LANGKAH)) * 2 * Math.PI;
}

// Sudut ayunan kaki/lengan & lambai badan pada fase tertentu.
// Kaki kiri/kanan berlawanan; lengan berlawanan dengan kaki sesisi;
// badan naik saat kaki berpapasan (fase 0, PI), turun saat kaki membuka.
export function ayunanJalan(fase) {
  const s = Math.sin(fase);
  return {
    kakiKiri: s * AYUN_KAKI,
    kakiKanan: -s * AYUN_KAKI,
    lenganKiri: -s * AYUN_LENGAN,
    lenganKanan: s * AYUN_LENGAN,
    lambai: (0.5 + 0.5 * Math.cos(2 * fase)) * AMPLITUDO_LAMBAI
  };
}

// Putar satu titik mengitari sendi (sumbu X, ayunan maju-mundur) —
// kembalikan posisi baru. titik & sendi: {x,y,z} ruang lokal karakter.
// Dipakai agar kaki/lengan berputar dari pinggul/bahu, bukan dari tengah
// mesh (pivot mesh ada di tengah badan bagian itu).
export function putarTitikMengitariSendi(titik, sendi, sudut) {
  const dx = titik.x - sendi.x;
  const dy = titik.y - sendi.y;
  const dz = titik.z - sendi.z;
  const c = Math.cos(sudut);
  const s = Math.sin(sudut);
  return {
    x: sendi.x + dx,
    y: sendi.y + dy * c - dz * s,
    z: sendi.z + dy * s + dz * c
  };
}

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
  // Tengah area agen = hub transit L1. Dulu (0, 0.5): SALAH, titik itu
  // berada DI DALAM tangga (anak tangga y -0,85..3,65, x -1,5..1,5) —
  // agen yang lewat sana menembus tangga. Dipindah ke (0, -2.0), di
  // selatan tangga (kaki tangga), lorong selatan yang bebas.
  // (Beda dengan karakter_redesain.json/layout_redesain.json yang masih
  // menulis 0.5 — nilai JSON itu yang keliru.)
  tengah_area_agen_L1: { x: 0, y: -2.0, z: 0.3 }
};

// Titik jalan di depan kelompok meja (lorong selatan L1, Y=-2.0) — dipakai
// rute inspeksi CEO saat mengecek agen. Dulu Y=0.5: SALAH, lorong itu
// memotong tangga (x -1,5..1,5) sehingga CEO menembus tangga. Y=-2.0
// berada di selatan tangga, bebas, tetap "di depan" kelompok meja.
export const LORONG_INSPEKSI = [
  { x: -6, y: -2.0, z: 0.3 },
  { x: 6, y: -2.0, z: 0.3 }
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

// Lorong bersih L1 (Blender) — agen jalan mengikuti lorong (axis-aligned),
// bukan diagonal menembus meja/kursi/tangga. Laporan Angga 2026-12-12
// 10:10 WIB: "jalannya jangan tembus ... lewat jalan yang sudah disediakan".
// - Lorong selatan y=-2.0: di selatan tangga (anak pertama y=-0,85),
//   bebas timur-barat; dipakai transit & menyeberang barat-timur.
// - Lorong antar-meja y=3.1: antara meja depan (tepi utara y=2,85) dan
//   kursi belakang (tepi selatan y~3,36); bebas, dipakai keluar/masuk
//   baris belakang. (Diverifikasi: tidak ada objek di y 2,9..3,3.)
// - Lorong depan kursi y=1.0: di selatan kursi depan (tepi selatan
//   y~1,36); bebas, dipakai pindah antar meja depan yang sesisi.
// - Sisi tangga x=±2: di luar lebar tangga (x -1,5..1,5); bebas naik-turun.
export const Y_HUB_L1 = -2.0;
export const Y_ANTAR_MEJA = 3.1;
export const Y_DEPAN_KURSI = 1.0;
export const X_SISI_TANGGA = 2.0;

function hapusDuplikat(jalur) {
  const hasil = [];
  for (const p of jalur) {
    const t = hasil[hasil.length - 1];
    if (!t || Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) > 0.01) hasil.push(p);
  }
  return hasil;
}

// Jalur L1 mengikuti lorong (axis-aligned). dari & ke: {x,y,z} di L1 (z=0.3).
// Baris depan = y<3 (agen y=1,95); baris belakang = y>3 (agen y=3,95).
export function jalurL1(dari, ke) {
  const z = 0.3;
  const belakang = (p) => p.y > 3;
  const sisi = (x) => (x < 0 ? -X_SISI_TANGGA : X_SISI_TANGGA);
  const sesisi = dari.x !== 0 && ke.x !== 0 && Math.sign(dari.x) === Math.sign(ke.x);
  const seg = [];
  if (!belakang(dari) && !belakang(ke) && sesisi) {
    // Sesama baris depan, sesisi tangga: langsung lewat lorong depan kursi.
    seg.push({ x: dari.x, y: Y_DEPAN_KURSI, z });
    seg.push({ x: ke.x, y: Y_DEPAN_KURSI, z });
  } else if (belakang(dari) && belakang(ke) && sesisi) {
    // Sesama baris belakang, sesisi: langsung lewat lorong antar-meja.
    seg.push({ x: dari.x, y: Y_ANTAR_MEJA, z });
    seg.push({ x: ke.x, y: Y_ANTAR_MEJA, z });
  } else {
    // Keluar dari meja asal ke lorong selatan.
    if (belakang(dari)) {
      seg.push({ x: dari.x, y: Y_ANTAR_MEJA, z });
      seg.push({ x: sisi(dari.x), y: Y_ANTAR_MEJA, z });
      seg.push({ x: sisi(dari.x), y: Y_HUB_L1, z });
    } else {
      seg.push({ x: dari.x, y: Y_HUB_L1, z });
    }
    // Masuk ke meja tujuan dari lorong selatan.
    if (belakang(ke)) {
      seg.push({ x: sisi(ke.x), y: Y_HUB_L1, z });
      seg.push({ x: sisi(ke.x), y: Y_ANTAR_MEJA, z });
      seg.push({ x: ke.x, y: Y_ANTAR_MEJA, z });
    } else {
      seg.push({ x: ke.x, y: Y_HUB_L1, z });
    }
  }
  seg.push({ x: ke.x, y: ke.y, z: ke.z });
  return hapusDuplikat(seg);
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
// Segmen L1 lewat lorong bersih (jalurL1), bukan diagonal menembus meja.
// Pindah lantai hanya lewat tangga lurus tengah.
export function jalurKeSlot(dari, tujuan) {
  const lantaiDari = dari.lantai === 2 ? 2 : 1;
  const lantaiKe = tujuan.lantai === 2 ? 2 : 1;
  const posisi = { x: dari.x, y: dari.y, z: dari.z };
  const target = { x: tujuan.x, y: tujuan.y, z: tujuan.z };
  const kaki = WAYPOINT.tangga_kaki_L1;
  const puncak = WAYPOINT.tangga_puncak_L2;
  let jalur;
  if (lantaiDari === 1 && lantaiKe === 1) {
    jalur = [posisi, ...jalurL1(posisi, target)];
  } else if (lantaiDari === 1 && lantaiKe === 2) {
    jalur = [posisi, ...jalurL1(posisi, kaki), ...ANAK_TANGGA, puncak, ...koridorKe(target), target];
  } else if (lantaiDari === 2 && lantaiKe === 1) {
    jalur = [posisi, ...koridorKe(posisi).reverse(), puncak, ...[...ANAK_TANGGA].reverse(), kaki, ...jalurL1(kaki, target)];
  } else {
    // Lantai 2 ke lantai 2: lewat koridor tengah, lalu ke tujuan.
    jalur = [posisi, ...koridorKe(posisi).reverse(), ...koridorKe(target), target];
  }
  return hapusDuplikat(jalur);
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
  return hapusDuplikat([ceo, ...turun, ceo]);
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
      // Karakter menghadap +Y saat rotasi 0 (Blender). Arah hadap
      // (-sin θ, cos θ) harus sama dengan arah gerak (dx, dy) ternormalisasi,
      // jadi θ = atan2(-dx, dy). Sebelumnya atan2(dx, dy): benar hanya
      // untuk utara/selatan; untuk timur/barat karakter menghadap
      // BERLAWANAN arah gerak = jalan mundur (laporan Angga 2026-12-12).
      const rotasiZ = Math.atan2(-(b.x - a.x), b.y - a.y);
      return { x, y, z, rotasiZ, selesai: false };
    }
    sisa -= seg;
  }
  return { x: akhir.x, y: akhir.y, z: akhir.z, rotasiZ: 0, selesai: true };
}
