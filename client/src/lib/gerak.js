// Logika gerak karakter — murni (tanpa React), dipakai Scene3D dan skrip uji.
// Rekomendasi Muse (PRD 11.18 / Fitur 7.17):
// 1. Gerak dihitung di aplikasi (three.js), memakai animasi .glb yang sudah ada
//    (Vina loop L1, Budi naik tangga) — tidak ada animasi baru di Blender.
// 2. Jalur memakai titik terverifikasi dari Blender: loop L1 (Jalur_Berjalan_L1,
//    Tahap 5 Fase 3) dan 16 anak tangga spiral (koordinat_terukur.json).
//    Pindah lantai hanya lewat tangga; tidak ada teleport.
// 3. Tujuan baru dihitung dari posisi saat ini (re-planning), bukan dari slot awal.
// 4. Tab tidak aktif tidak membuat lompatan: delta waktu dijepit (maks 0,05 detik)
//    dan animasi dijeda saat tab tersembunyi.
// 5. Pose mengikuti keadaan (berdiri/berjalan/naik tangga) dengan crossfade
//    antar aksi .glb; 'duduk' belum ada klip animasinya di .glb (BELUM DIBUAT).

export const KECEPATAN_JALAN = 1.2; // meter/detik
export const AMBANG_TIBA = 0.3; // meter

// Titik loop L1 (Jalur_Berjalan_L1, Tahap 5 Fase 3), z = atas lantai 1.
export const LOOP_L1 = [
  { x: 3, y: -0.95, z: 0.3 },
  { x: 5, y: -6, z: 0.3 },
  { x: 5, y: -10, z: 0.3 },
  { x: 0, y: -10, z: 0.3 },
  { x: -3, y: -6, z: 0.3 },
  { x: -3, y: -1, z: 0.3 },
  { x: 0, y: 0, z: 0.3 }
];

// 16 anak tangga spiral: jarak 1,0 dari tiang (6,-8), sudut 0..270 derajat,
// naik 0,287 per anak — sama dengan koordinat_terukur.json.
export const ANAK_TANGGA = Array.from({ length: 16 }, (_, i) => {
  const sudut = (i * 18 * Math.PI) / 180;
  return {
    x: 6 + Math.cos(sudut),
    y: -8 + Math.sin(sudut),
    z: 0.5 + i * 0.287
  };
});

export const PANGKAL_TANGGA = { x: 7, y: -8, z: 0.3 }; // anak 01
export const PUNCAK_TANGGA = { x: 6, y: -9, z: 4.6 }; // atas lantai 2, dekat anak 16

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

export function dekatTangga(pos) {
  return Math.hypot(pos.x - 6, pos.y - (-8)) <= 1.6 && pos.z >= 0.3 && pos.z <= 4.9;
}

function indeksLoopTerdekat(pos) {
  let idx = 0;
  let dMin = Infinity;
  LOOP_L1.forEach((p, i) => {
    const d = jarak(pos, p);
    if (d < dMin) { dMin = d; idx = i; }
  });
  return idx;
}

function jalurLoop(dariIdx, keIdx) {
  // Dua arah sepanjang loop; pilih yang lebih pendek (jumlah titik).
  const n = LOOP_L1.length;
  const maju = [];
  for (let i = dariIdx; ; i = (i + 1) % n) {
    maju.push(LOOP_L1[i]);
    if (i === keIdx) break;
  }
  const mundur = [];
  for (let i = dariIdx; ; i = (i - 1 + n) % n) {
    mundur.push(LOOP_L1[i]);
    if (i === keIdx) break;
  }
  return maju.length <= mundur.length ? maju : mundur;
}

// Susun jalur (waypoint) dari posisi sekarang ke slot tujuan.
// dari: {x,y,z,lantai} (lantai 1 atau 2). tujuan: {x,y,z,lantai}.
export function jalurKeSlot(dari, tujuan) {
  const lantaiDari = dari.lantai === 2 ? 2 : 1;
  const lantaiKe = tujuan.lantai === 2 ? 2 : 1;
  const posisi = { x: dari.x, y: dari.y, z: dari.z };
  const target = { x: tujuan.x, y: tujuan.y, z: tujuan.z };
  const jalur = [posisi];

  if (lantaiDari === 1 && lantaiKe === 1) {
    const iDari = indeksLoopTerdekat(posisi);
    const iKe = indeksLoopTerdekat(target);
    const segmen = jalurLoop(iDari, iKe);
    jalur.push(...segmen.slice(1));
    jalur.push(target);
  } else if (lantaiDari === 1 && lantaiKe === 2) {
    const iDari = indeksLoopTerdekat(posisi);
    const iPangkal = indeksLoopTerdekat(PANGKAL_TANGGA);
    jalur.push(...jalurLoop(iDari, iPangkal).slice(1));
    jalur.push(...ANAK_TANGGA);
    jalur.push(PUNCAK_TANGGA);
    jalur.push(target);
  } else if (lantaiDari === 2 && lantaiKe === 1) {
    jalur.push(PUNCAK_TANGGA);
    jalur.push(...[...ANAK_TANGGA].reverse());
    jalur.push(PANGKAL_TANGGA);
    const iPangkal = indeksLoopTerdekat(PANGKAL_TANGGA);
    const iKe = indeksLoopTerdekat(target);
    jalur.push(...jalurLoop(iPangkal, iKe).slice(1));
    jalur.push(target);
  } else {
    // Lantai 2 ke lantai 2: lewat area tangga (ruang terbuka), lalu ke tujuan.
    jalur.push(PUNCAK_TANGGA);
    jalur.push(target);
  }
  return jalur;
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
