import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { CAHAYA_AMBIEN, CAHAYA_MALAM_INTERIOR, CAHAYA_MATAHARI, WARNA_LATAR } from '../lib/preset';
import { POSISI_DEFAULT, TARGET_DEFAULT, TUR_PUSAT, TUR_RADIUS, TUR_TINGGI } from '../lib/kamera';
import { cariKarakter, labelTampil } from '../lib/interaksi';
import { ayunanJalan, dekatTangga, faseLangkah, jalurKeSlot, jepitDelta, KECEPATAN_JALAN, keadaanGerak, panjangJalur, posisiDiJalur, putarHalus, ruteInspeksiCEO, TINGGI_BAHU, TINGGI_PINGGUL } from '../lib/gerak';
import slots from '../data/slots.json';

// REDESAIN (2026-12-11): model baru STATIS (tanpa animasi baked di .glb) —
// semua 12 karakter bisa berjalan, geraknya dihitung aplikasi (lib/gerak).
export const KARAKTER_BERJALAN = ['Angga', 'Bagas', 'Citra', 'Dimas', 'Kirana', 'Laras', 'Nadia', 'Raka', 'Sinta', 'Yoga', 'Vina', 'Budi'];

// Muat kantor-ai.glb (redesain), terapkan preset cahaya + label + sorot agen.
function Model({ preset, sakelar, labelState, onPilihAgen, onHoverAgen, onLoaded, agenNonaktif, tujuanGerak, onKeadaan, onTiba }) {
  // ?v=4 = cache-busting: paksa browser mengunduh .glb REDESAIN
  // (kantor 2 lantai terbuka), bukan memakai .glb lama yang tersimpan di cache.
  const gltf = useGLTF('/kantor-ai.glb?v=7');
  const gerakRef = useRef(null);
  const keadaanRef = useRef({});
  // Pivot sendi per karakter (Group di pinggul/bahu) — untuk animasi jalan.
  // Anggota badan dipindah (attach) ke pivot saat gerak pertama kali,
  // agar ayunan memutar mengitari sendi yang benar tanpa dipengaruhi
  // rotasi dasar quaternion mesh .glb (yang membuat rotation.x Euler
  // memelintir lengan sehingga tampak diam — ?v=64/?v=65).
  const pivotRef = useRef({});

  // Buat pivot pinggul/bahu untuk karakter (sekali per karakter):
  // kaki+sepatu di pinggul, lengan+tangan+strip+logo di bahu.
  const buatPivotJalan = (karakter) => {
    if (pivotRef.current[karakter]) return pivotRef.current[karakter];
    const obj = gltf.scene.getObjectByName(`Karakter_${karakter}`);
    if (!obj) return null;
    const ambil = (bagian) => gltf.scene.getObjectByName(`${karakter}_${bagian}`);
    const konfigurasi = [
      { kunci: 'pinggulKiri', acuan: 'Kaki_Kiri', y: TINGGI_PINGGUL, z: 0, bagian: ['Kaki_Kiri', 'Sepatu_Kiri'] },
      { kunci: 'pinggulKanan', acuan: 'Kaki_Kanan', y: TINGGI_PINGGUL, z: 0, bagian: ['Kaki_Kanan', 'Sepatu_Kanan'] },
      { kunci: 'bahuKiri', acuan: 'Lengan_Kiri', y: TINGGI_BAHU, z: -0.025, bagian: ['Lengan_Kiri', 'Tangan_Kiri', 'Strip_Lengan_Kiri'] },
      { kunci: 'bahuKanan', acuan: 'Lengan_Kanan', y: TINGGI_BAHU, z: -0.025, bagian: ['Lengan_Kanan', 'Tangan_Kanan', 'Strip_Lengan_Kanan', 'Logo_Lengan'] }
    ];
    const pivot = {};
    for (const k of konfigurasi) {
      const acuan = ambil(k.acuan);
      if (!acuan) continue;
      const p = new THREE.Group();
      p.position.set(acuan.position.x, k.y, k.z);
      obj.add(p);
      for (const b of k.bagian) {
        const m = ambil(b);
        if (m) p.attach(m);
      }
      pivot[k.kunci] = p;
    }
    pivotRef.current[karakter] = pivot;
    return pivot;
  };

  // Kembalikan semua pivot ke netral (saat berhenti).
  const resetPivot = (karakter) => {
    const pivot = pivotRef.current[karakter];
    if (!pivot) return;
    for (const k of ['pinggulKiri', 'pinggulKanan', 'bahuKiri', 'bahuKanan']) {
      if (pivot[k]) pivot[k].rotation.set(0, 0, 0);
    }
  };

  const laporkanKeadaan = (karakter, keadaan) => {
    if (keadaanRef.current[karakter] !== keadaan) {
      keadaanRef.current[karakter] = keadaan;
      onKeadaan?.({ karakter, keadaan });
    }
  };

  // tujuanGerak:
  //  { karakter, mode: 'jalan', tujuan: {x,y,z,lantai,label}, kunci }
  //  { karakter, mode: 'inspeksi', kunci }   (CEO: rute inspeksi pulang-pergi)
  //  { karakter, mode: 'kembali', kunci }    (kembali ke meja sendiri)
  //  { karakter, mode: 'berhenti', kunci }
  // Gerak dihitung aplikasi (model statis, tanpa animasi baked): posisi
  // dikemudikan di useFrame sepanjang jalur; tanpa teleport. Tujuan baru
  // dihitung dari posisi saat ini.
  useEffect(() => {
    if (!gltf?.scene) return;
    if (!tujuanGerak) return;
    const { karakter, mode } = tujuanGerak;
    const obj = gltf.scene.getObjectByName(`Karakter_${karakter}`);
    if (!obj) return;
    // Posisi saat ini (three.js Y-up) -> Blender (Z-up) untuk jalurKeSlot.
    const lantaiDari = obj.position.y > 2 ? 2 : 1;
    const dari = { x: obj.position.x, y: -obj.position.z, z: obj.position.y, lantai: lantaiDari };
    let jalur = null;
    let label = '';
    if (mode === 'jalan') {
      const t = tujuanGerak.tujuan;
      if (!t) return;
      jalur = jalurKeSlot(dari, { x: t.x, y: t.y, z: t.z, lantai: t.lantai === 2 ? 2 : 1 });
      label = t.label || '';
    } else if (mode === 'inspeksi') {
      // Rute inspeksi mulai/berakhir di meja CEO; bila CEO sedang di tempat
      // lain, susun dulu jalur dari posisi saat ini ke meja CEO.
      const mejaCEO = { x: -9, y: 6.3, z: 4.3, lantai: 2 };
      const keMeja = jalurKeSlot(dari, mejaCEO);
      const rute = ruteInspeksiCEO();
      jalur = [...keMeja, ...rute.slice(1)];
      label = 'Inspeksi';
    } else if (mode === 'kembali') {
      const slot = slots.find((s) => s.nama_karakter === karakter);
      if (!slot) return;
      jalur = jalurKeSlot(dari, { x: slot.x, y: slot.y, z: slot.z, lantai: slot.lantai === 'Lantai 2' ? 2 : 1 });
      label = slot.nama;
    } else if (mode === 'berhenti') {
      gerakRef.current = null;
      laporkanKeadaan(karakter, 'berdiri');
      return;
    } else {
      return;
    }
    gerakRef.current = { karakter, jalur, jarakTempuh: 0, panjang: panjangJalur(jalur), label };
    laporkanKeadaan(karakter, 'berjalan');
  }, [tujuanGerak, gltf]);

  // Kemudikan karakter sepanjang jalur (delta dijepit agar tidak lompat).
  // JALAN SEPERTI MANUSIA (2026-12-11 23:35): badan berputar BERTAHAP
  // (putarHalus) saat belok — bukan snap instan; kaki/lengan diayun +
  // badan melambai naik-turun agar tidak meluncur seperti hantu.
  useFrame((_, delta) => {
    const g = gerakRef.current;
    if (!g || !gltf?.scene) return;
    const obj = gltf.scene.getObjectByName(`Karakter_${g.karakter}`);
    if (!obj) return;
    const dt = jepitDelta(delta);
    g.jarakTempuh += KECEPATAN_JALAN * dt;
    const pos = posisiDiJalur(g.jalur, g.jarakTempuh);
    // pos ada di koordinat Blender (Z-up) dari lib/gerak; konversi ke
    // three.js (Y-up): Blender (x,y,z) -> three.js (x,z,-y).
    const ayun = ayunanJalan(faseLangkah(g.jarakTempuh));
    obj.position.set(pos.x, pos.z + ayun.lambai, -pos.y);
    // Sumbu putar vertikal: Blender Z -> three.js Y. Putar BERTAHAP
    // menuju arah gerak (manusia muter badan saat belok, bukan snap).
    if (!pos.selesai) obj.rotation.y = putarHalus(obj.rotation.y, pos.rotasiZ, dt);
    // Ayunan kaki/lengan mengitari pivot sendi (pinggul/bahu). Pivot
    // Group tidak punya rotasi dasar — putar rotation.x-nya langsung
    // mengayun maju-mundur, dan semua bagian di bawahnya (kaki+sepatu,
    // lengan+tangan+strip+logo) ikut.
    const pivot = buatPivotJalan(g.karakter);
    if (pivot) {
      if (pivot.pinggulKiri) pivot.pinggulKiri.rotation.x = ayun.kakiKiri;
      if (pivot.pinggulKanan) pivot.pinggulKanan.rotation.x = ayun.kakiKanan;
      if (pivot.bahuKiri) pivot.bahuKiri.rotation.x = ayun.lenganKiri;
      if (pivot.bahuKanan) pivot.bahuKanan.rotation.x = ayun.lenganKanan;
    }
    laporkanKeadaan(g.karakter, keadaanGerak({ bergerak: !pos.selesai, diTangga: dekatTangga(pos) }));
    if (pos.selesai) {
      gerakRef.current = null;
      resetPivot(g.karakter);
      laporkanKeadaan(g.karakter, 'berdiri');
      onTiba?.({ karakter: g.karakter, label: g.label });
    }
  });

  // TANAH & LANTAI diganti BIDANG aplikasi (2026-12-11 16:09, permintaan
  // Angga: tanah coklat & tidak bercahaya): TIGA upaya gagal — override
  // aplikasi v1 (nama node) & v2 (nama material) tidak mengubah tampilan,
  // dan warna coklat yang dibakar ke .glb pun tetap tampil PUTIH di
  // browser (?v=52, ?v=53 hard refresh). Akar masalah di render
  // mesh .glb itu sendiri (bukan data/deploy — .glb live terverifikasi
  // berisi coklat). Solusi definitif: SEMBUNYIKAN mesh .glb Tanah_Depan
  // & Pelat_Lantai1, ganti dengan bidang PlaneGeometry aplikasi yang
  // warnanya dikendalikan penuh: tanah COKLAT #6B4226, lantai krem kayu
  // hangat #A67C52, keduanya DOFF (roughness 1, metalness 0).
  // Bidang diletakkan sedikit DI ATAS permukaan asli (tanah Y 0.02,
  // lantai Y 0.31) agar menutupi aslinya meski penyembunyian gagal.
  useEffect(() => {
    if (!gltf?.scene) return;
    gltf.scene.traverse((obj) => {
      if (obj.name === 'Tanah_Depan' || obj.name === 'Pelat_Lantai1'
        || obj.name === 'Pelat_Lantai2_Barat' || obj.name === 'Pelat_Lantai2_Timur'
        || obj.name === 'Pelat_Lantai2_Depan' || obj.name === 'Pelat_Lantai2_Belakang') {
        obj.visible = false;
      }
    });
  }, [gltf]);

  // Material MEJA, TANAMAN & AGEN jadi BasicMaterial (2026-12-11 22:46,
  // laporan Angga: meja masih putih seharusnya coklat, tanaman putih
  // seharusnya hijau; 22:46 WIB: agen warnanya kurang jelas, masih hitam
  // putih): material standar tercuci putih / pudar oleh cahaya, sama
  // seperti lantai. Ganti ke meshBasicMaterial (tanpa cahaya — warna
  // tampil persis seperti yang ditulis) + DoubleSide. Warna dari .glb:
  // Meja_Kayu_Muda #C8A06A, Meja_Rapat_Kayu #8A6A4A, Tanaman_Hijau
  // #4D7C4A, Pot_Tanaman #8A5A3A, Kulit_Sawo #CEAD95, Kulit_Putih
  // #F6E7DA, Rambut_Pirang #EDDAAA. Rambut hitam & celana/sepatu hitam
  // digelapkan ke #1A1A1A (nilai .glb #505050/#595961 terlalu abu-abu,
  // harus tampak hitam). Karakter BARU (2026-12-11 23:13): Agen_Neon_Biru
  // #2A6FD6 & Agen_Logo_Emas #D4A019 (neon biru + logo emas, harus tampil
  // persis, bukan tercuci putih). Seragam_Navy/Dasi_Merah tidak lagi
  // dipakai karakter baru (dihapus dari .glb).
  useEffect(() => {
    if (!gltf?.scene) return;
    const WARNA_BASIC = {
      Meja_Kayu_Muda: '#C8A06A',
      Meja_Rapat_Kayu: '#8A6A4A',
      Meja_Kayu_Gelap: '#6A4A2A',
      Tanaman_Hijau: '#4D7C4A',
      Pot_Tanaman: '#8A5A3A',
      Kulit_Sawo: '#CEAD95',
      Kulit_Putih: '#F6E7DA',
      Rambut_Hitam: '#1A1A1A',
      Rambut_Pirang: '#EDDAAA',
      Celana_Sepatu_Hitam: '#1A1A1A',
      Agen_Neon_Biru: '#2A6FD6',
      Agen_Logo_Emas: '#D4A019',
      // Koreksi warna laporan Angga 2026-12-12 10:01 WIB (meja CEO, sofa,
      // kursi, tangga, tembok, galon, mesin masih putih): material gelap
      // & dinding krem juga tercuci putih oleh cahaya (meshStandard),
      // jadi ikut jadi BasicMaterial agar warnanya tampil persis.
      Sofa_Abu: '#3A3A3A',
      Hitam: '#1A1A1A',
      Server_Hitam: '#14141A',
      Layar_Biru: '#2A6FD6',
      Dinding_Krem: '#D8CBB0',
      Putih: '#F0F0F0',
      // Kulkas jangan putih (laporan Angga 10:05 WIB): stainless steel.
      Kulkas_Putih: '#B0B8C0'
    };
    // Wastafel toilet jangan putih (laporan Angga 10:05 WIB): biru baja.
    // Pakai nama node karena material 'Putih' dipakai bersama dispenser,
    // kasir & teks sign yang memang harus tetap putih.
    const WARNA_NODE = {
      Toilet_WastafelKaki: '#A8C0D8',
      Toilet_WastafelBak: '#A8C0D8'
    };
    gltf.scene.traverse((obj) => {
      if (!obj.isMesh) return;
      const warnaNode = WARNA_NODE[obj.name];
      if (warnaNode) {
        obj.material = new THREE.MeshBasicMaterial({
          color: warnaNode,
          side: THREE.DoubleSide
        });
        return;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      let diubah = false;
      const baru = mats.map((mat) => {
        if (!mat || !WARNA_BASIC[mat.name]) return mat;
        diubah = true;
        return new THREE.MeshBasicMaterial({
          color: WARNA_BASIC[mat.name],
          side: THREE.DoubleSide
        });
      });
      if (diubah) obj.material = Array.isArray(obj.material) ? baru : baru[0];
    });
  }, [gltf]);

  useEffect(() => {
    if (gltf?.scene) onLoaded?.(gltf.scene);
  }, [gltf, onLoaded]);

  // Agen yang dinonaktifkan (Fase 4) disembunyikan karakternya di scene.
  useEffect(() => {
    if (!gltf?.scene) return;
    const nonaktif = new Set(agenNonaktif || []);
    gltf.scene.traverse((obj) => {
      if (typeof obj.name === 'string' && obj.name.startsWith('Karakter_')) {
        const nama = obj.name.replace('Karakter_', '');
        obj.visible = !nonaktif.has(nama);
      }
    });
  }, [gltf, agenNonaktif]);

  const tampil = labelTampil(labelState);
  const slotTampil = tampil ? slots.find((s) => s.nama_karakter === tampil) : null;

  const klikAgen = (e) => {
    if (e.delta > 5) return; // drag orbit, bukan klik
    const nama = cariKarakter(e.object);
    if (nama) {
      e.stopPropagation();
      onPilihAgen(nama);
    }
  };
  const hoverAgen = (e) => {
    if (e.delta > 5) return;
    onHoverAgen(cariKarakter(e.object));
  };

  return (
    <>
      <primitive
        object={gltf.scene}
        onClick={klikAgen}
        onPointerOver={hoverAgen}
        onPointerOut={() => onHoverAgen(null)}
      />
      {/* Bidang TANAH & LANTAI aplikasi: WARNA TETAP PUTIH (2026-12-11 19:04).
          ?v=58 MEMBUKTIKAN DoubleSide bekerja — bidang kini TERLIHAT dari
          atas (belah ketupat putih besar di bawah gedung), tapi warnanya
          tetap PUTIH, bukan coklat/krem. Artinya material standar
          (meshStandardMaterial) tercuci putih oleh cahaya pada permukaan
          horizontal yang menerima cahaya maksimum. Perbaikan: pakai
          meshBasicMaterial (TANPA cahaya — warna tampil persis seperti
          yang ditulis, doff) + DoubleSide. Tanah COKLAT #6B4226 (28x20,
          Y 0.05, Z 1) & lantai krem kayu hangat #A67C52 (24x16, Y 0.35). */}
      <mesh position={[0, 0.05, 1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28, 20]} />
        <meshBasicMaterial color="#6B4226" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[24, 16]} />
        <meshBasicMaterial color="#A67C52" side={THREE.DoubleSide} />
      </mesh>
      {/* Bidang LANTAI 2 aplikasi (2026-12-11 22:43, laporan Angga: L2 masih
          terang, minta seperti L1): 4 bidang mengikuti potongan pelat L2
          asli (membiarkan lubang tangga tengah terbuka X -1.5..1.5,
          Z -4..1) — Barat 10.5x16 di [-6.75, 4.35, 0], Timur 10.5x16 di
          [6.75, 4.35, 0], Depan 3x7 di [0, 4.35, 4.5], Belakang 3x4 di
          [0, 4.35, -6]. Warna SAMA seperti L1: krem kayu hangat #A67C52,
          meshBasicMaterial (tanpa cahaya, doff) + DoubleSide. */}
      <mesh position={[-6.75, 4.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[10.5, 16]} />
        <meshBasicMaterial color="#A67C52" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[6.75, 4.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[10.5, 16]} />
        <meshBasicMaterial color="#A67C52" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 4.35, 4.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3, 7]} />
        <meshBasicMaterial color="#A67C52" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 4.35, -6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3, 4]} />
        <meshBasicMaterial color="#A67C52" side={THREE.DoubleSide} />
      </mesh>
      {/* Cincin sorot agen di tiap slot aktif.
          slots.json memakai koordinat Blender (Z-up); konversi ke three.js
          (Y-up): Blender (x,y,z) -> three.js (x,z,-y). z slot = atas lantai,
          jadi cincin tepat di atas lantai (+0,03). */}
      {sakelar.sorotAgen &&
        slots
          .filter((s) => s.status === 'aktif')
          .map((s) => (
            <mesh key={s.nama} position={[s.x, s.z + 0.03, -s.y]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.45, 0.62, 32]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.85} side={THREE.DoubleSide} />
            </mesh>
          ))}
      {/* Label agen di atas kepala (pin/hover) — posisi dikonversi seperti cincin. */}
      {slotTampil && (
        <Html position={[slotTampil.x, slotTampil.z + 1.7, -slotTampil.y]} center distanceFactor={18} zIndexRange={[20, 0]}>
          <div
            style={{
              background: 'rgba(17,24,39,0.92)', color: '#fff', padding: '6px 10px', borderRadius: 8,
              fontSize: 12, lineHeight: 1.5, whiteSpace: 'nowrap', pointerEvents: 'none'
            }}
          >
            <strong>{slotTampil.nama_karakter}</strong> · {slotTampil.area}
            <br />
            {slotTampil.lantai} · {slotTampil.status}
          </div>
        </Html>
      )}
    </>
  );
}

// Pengendali kamera: tujuan sudut (transisi halus) + tur 360.
// Tur memakai orbit manual (1 putaran ~60 detik); kamera digerakkan manual
// (onStart) -> tur berhenti.
function PengendaliKamera({ goal, goalKey, turAktif, onTurBerhenti }) {
  const { camera, controls } = useThree();
  const goalRef = useRef(null);
  // Keadaan tur manual: sudut awal + waktu mulai + radius + tinggi.
  // Sudut dihitung dari WAKTU BERJALAN (jam), bukan dari jumlah delta frame,
  // agar kecepatan tur tetap 1 putaran/60 detik walau FPS browser rendah
  // (delta yang dijepit 0,05 membuat tur merangkak di FPS rendah).
  // Radius/tinggi tur dihaluskan menuju orbit framing yang baik (35/16):
  // gedung baru 24 lebar harus tetap utuh di tengah sepanjang putaran.
  const turRef = useRef({ sudutAwal: null, mulai: 0, radius: TUR_RADIUS, tinggi: TUR_TINGGI });

  // Inisialisasi SEKALI setelah OrbitControls terpasang: tegakkan kamera
  // (up +Y), posisikan di default, arahkan ke pusat gedung, lalu sinkronkan
  // OrbitControls. Ini memastikan horizon lurus dan gedung tegak sejak awal.
  useEffect(() => {
    if (!controls) return;
    camera.up.set(0, 1, 0);
    camera.position.set(...POSISI_DEFAULT);
    controls.target.set(...TARGET_DEFAULT);
    camera.lookAt(...TARGET_DEFAULT);
    controls.update();
  }, [controls, camera]);

  useEffect(() => {
    if (goal) {
      // Rekam posisi/target SAAT INI sebagai titik awal transisi, agar
      // transisi selalu berangkat dari posisi kamera yang sebenarnya
      // (bukan dari posisi lama yang sudah kedaluwarsa).
      goalRef.current = {
        posisi: goal.posisi,
        target: goal.target,
        dariPosisi: [camera.position.x, camera.position.y, camera.position.z],
        dariTarget: [controls.target.x, controls.target.y, controls.target.z],
        mulai: performance.now()
      };
    }
  }, [goal, goalKey, camera, controls]);

  // Tur manual dinyalakan/dimatikan: OrbitControls dinonaktifkan selama tur
  // agar tidak melawan orbit manual. Saat tur berhenti, sinkronkan sekali
  // OrbitControls ke posisi kamera saat ini agar drag berikutnya tidak
  // melompat (selama tur controls.update() sengaja tidak dipanggil).
  useEffect(() => {
    if (!controls) return;
    controls.enabled = !turAktif;
    if (!turAktif) {
      turRef.current.sudutAwal = null;
      controls.target.set(...TUR_PUSAT);
      camera.up.set(0, 1, 0);
      camera.lookAt(...TUR_PUSAT);
      controls.update();
    }
  }, [turAktif, controls, camera]);

  useFrame((state) => {
    if (!controls) return;
    if (turAktif) {
      // Tur 360 MANUAL (gantikan autoRotate OrbitControls yang terbukti
      // tidak jalan): putar kamera mengelilingi pusat gedung, 1 putaran
      // per 60 detik, kamera selalu tegak (up +Y).
      const t = turRef.current;
      if (t.sudutAwal === null) {
        const dx = camera.position.x - TUR_PUSAT[0];
        const dz = camera.position.z - TUR_PUSAT[2];
        t.sudutAwal = Math.atan2(dz, dx);
        t.mulai = state.clock.elapsedTime;
        // Orbit TETAP (radius + tinggi langsung ke nilai tur): elevasi
        // konstan selama putaran, rotasi horizontal murni. Sebelumnya
        // radius/tinggi dihaluskan dari posisi kamera saat ini, sehingga
        // elevasi ikut berubah selama tur (terlihat miring/diagonal).
        t.radius = TUR_RADIUS;
        t.tinggi = TUR_TINGGI;
      }
      const berjalan = Math.max(0, state.clock.elapsedTime - t.mulai);
      const sudut = t.sudutAwal + (berjalan * Math.PI * 2) / 60;
      const x = TUR_PUSAT[0] + Math.cos(sudut) * t.radius;
      const z = TUR_PUSAT[2] + Math.sin(sudut) * t.radius;
      camera.position.set(x, t.tinggi, z);
      controls.target.set(...TUR_PUSAT);
      camera.up.set(0, 1, 0);
      camera.lookAt(...TUR_PUSAT);
      // JANGAN panggil controls.update() selama tur: OrbitControls
      // (damping aktif) menghitung ulang posisi dari keadaan internalnya
      // dan menarik kamera — inilah yang membuat elevasi merayap naik
      // selama putaran meski radius/tinggi sudah tetap. Kontrol sudah
      // dinonaktifkan selama tur, jadi tidak ada yang melawan posisi
      // manual; sinkronisasi dilakukan sekali saat tur berhenti.
      return;
    }
    const g = goalRef.current;
    if (!g) return;
    // Transisi BERBASIS WAKTU (bukan lerp per-frame): selesai tepat 0,8
    // detik apa pun FPS-nya, dan PASTI mencapai tujuan persis. Lerp
    // per-frame (0,12/frame) bergantung pada FPS — di FPS rendah ia
    // merangkak dan bisa berhenti di tengah jalan (inilah yang membuat
    // Reset kadang kembali ke tampilan yang salah).
    const DURASI = 800; // ms
    const t = Math.min(1, (performance.now() - g.mulai) / DURASI);
    const e = t * t * (3 - 2 * t); // smoothstep: halus di awal & akhir
    const campur = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
    const posBaru = campur(g.dariPosisi, g.posisi);
    const tgtBaru = campur(g.dariTarget, g.target);
    camera.position.set(...posBaru);
    controls.target.set(...tgtBaru);
    // Sinkronkan OrbitControls ke posisi transisi agar damping tidak
    // menarik kamera kembali ke posisi lama.
    controls.update();
    if (t >= 1) goalRef.current = null;
  });

  return (
    <OrbitControls
      makeDefault
      enableDamping
      dampingFactor={0.1}
      autoRotate={false}
      onStart={() => {
        // Kamera digerakkan manual -> tur berhenti, tujuan sudut dibatalkan.
        if (turAktif) onTurBerhenti();
        goalRef.current = null;
      }}
    />
  );
}

export default function Scene3D({ preset, sakelar, labelState, onPilihAgen, onHoverAgen, goal, goalKey, turAktif, onTurBerhenti, onCanvasReady, onLoaded, agenNonaktif, tujuanGerak, onKeadaan, onTiba }) {
  const ambien = CAHAYA_AMBIEN[preset] || CAHAYA_AMBIEN.siang;
  const matahari = CAHAYA_MATAHARI[preset] || CAHAYA_MATAHARI.siang;
  const malam = preset === 'malam';
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: POSISI_DEFAULT, fov: 45, near: 0.1, far: 500 }}
      style={{ touchAction: 'none' }}
      onCreated={({ gl, camera }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        // Eksposur 0.9 (diturunkan dari 1.0, 2026-12-11 15:39): laporan Angga
        // di HP "masih putih, terang banget" + verifikasi ?v=48 (L1 sangat
        // putih menyala). Eksposur lebih rendah menjaga material krem/putih
        // tidak ter-clip jadi putih menyala.
        gl.toneMappingExposure = 0.9;
        // Kamera awal tegak (up = +Y) dan mengarah ke pusat gedung, agar
        // horizon tidak miring dan gedung tidak tampak miring.
        camera.up.set(0, 1, 0);
        camera.lookAt(...TARGET_DEFAULT);
        onCanvasReady?.(gl);
      }}
    >
      <color attach="background" args={[WARNA_LATAR[preset] || WARNA_LATAR.siang]} />
      {/* Cahaya ambien: angkat bayangan agar warna material terlihat.
          Intensitas 0.1 (diturunkan dari 0.2, 2026-12-11 15:39): total cahaya
          terlalu tinggi membuat material terang tercuci jadi putih. */}
      <ambientLight intensity={0.1} />
      <hemisphereLight skyColor={ambien.langit} groundColor={ambien.tanah} intensity={ambien.intensitas} />
      {/* Matahari/bulan APLIKASI: .glb baru tidak punya lampu sama sekali,
          jadi cahaya arah disediakan di sini (intensitas normal ~1). */}
      <directionalLight position={matahari.posisi} intensity={matahari.intensitas} color={matahari.warna} />
      {/* Lampu interior hangat, hanya saat malam agar interior terbaca. */}
      <pointLight position={CAHAYA_MALAM_INTERIOR.posisiL1} intensity={malam ? CAHAYA_MALAM_INTERIOR.intensitas : 0} color={CAHAYA_MALAM_INTERIOR.warna} />
      <pointLight position={CAHAYA_MALAM_INTERIOR.posisiL2} intensity={malam ? CAHAYA_MALAM_INTERIOR.intensitas : 0} color={CAHAYA_MALAM_INTERIOR.warna} />
      <Suspense fallback={null}>
        <Model
          preset={preset}
          sakelar={sakelar}
          labelState={labelState}
          onPilihAgen={onPilihAgen}
          onHoverAgen={onHoverAgen}
          onLoaded={onLoaded}
          agenNonaktif={agenNonaktif}
          tujuanGerak={tujuanGerak}
          onKeadaan={onKeadaan}
          onTiba={onTiba}
        />
      </Suspense>
      <PengendaliKamera goal={goal} goalKey={goalKey} turAktif={turAktif} onTurBerhenti={onTurBerhenti} />
    </Canvas>
  );
}
