import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { CAHAYA_AMBIEN, LAMPU_PER_PRESET, SEMUA_LAMPU, WARNA_LATAR } from '../lib/preset';
import { POSISI_DEFAULT, TARGET_DEFAULT } from '../lib/kamera';
import { animasiUntukSakelar, cariKarakter, labelTampil, objekUntukSakelar } from '../lib/interaksi';
import { dekatTangga, jalurKeSlot, jepitDelta, KECEPATAN_JALAN, keadaanGerak, panjangJalur, posisiDiJalur } from '../lib/gerak';
import slots from '../data/slots.json';

// Karakter yang bisa berjalan ke tujuan (punya aksi .glb): Vina (loop L1) dan Budi (tangga).
export const KARAKTER_BERJALAN = ['Vina', 'Budi'];

// Muat kantor-ai.glb, mainkan animasi, terapkan preset cahaya + sakelar + label + sorot agen.
function Model({ preset, sakelar, labelState, onPilihAgen, onHoverAgen, onLoaded, agenNonaktif, tujuanGerak, onKeadaan, onTiba }) {
  // ?v=3 = cache-busting: paksa browser mengunduh .glb terbaru (v3: tanah hijau),
  // bukan memakai .glb lama yang tersimpan di cache.
  const gltf = useGLTF('/kantor-ai.glb?v=3');
  const { scene: rootScene } = useThree();
  const { actions } = useAnimations(gltf.animations, gltf.scene);
  // Gerak manual ke tujuan: { karakter, jalur, jarakTempuh, panjang, slot } | null.
  // Posisi tidak pernah direset; tujuan baru dihitung dari posisi saat ini.
  const gerakRef = useRef(null);
  const keadaanRef = useRef({});

  const laporkanKeadaan = (karakter, keadaan) => {
    if (keadaanRef.current[karakter] !== keadaan) {
      keadaanRef.current[karakter] = keadaan;
      onKeadaan?.({ karakter, keadaan });
    }
  };

  // tujuanGerak: { karakter, mode: 'jalan', slot } | { karakter, mode: 'loop' } | { karakter, mode: 'berhenti' }
  // Tujuan baru (atau berubah saat berjalan): susun jalur dari posisi saat ini.
  useEffect(() => {
    if (!gltf?.scene || !actions) return;
    if (!tujuanGerak || tujuanGerak.mode !== 'jalan') return;
    const { karakter, slot } = tujuanGerak;
    const obj = gltf.scene.getObjectByName(`Karakter_${karakter}`);
    const aksi = actions[`Karakter_${karakter}Action`];
    if (!obj || !aksi || !slot) return;
    const lantaiDari = obj.position.y > 2 ? 2 : 1;
    const jalur = jalurKeSlot(
      // obj.position ada di koordinat three.js (Y-up); jalurKeSlot memakai
      // koordinat Blender (Z-up) -> konversi three.js (x,y,z) ke Blender (x,-z,y).
      { x: obj.position.x, y: -obj.position.z, z: obj.position.y, lantai: lantaiDari },
      { x: slot.x, y: slot.y, z: slot.z, lantai: slot.lantai === 'Lantai 2' ? 2 : 1 }
    );
    // Aksi .glb dijeda (bobot 0 agar tidak menimpa posisi manual); posisi dikemudikan di useFrame.
    aksi.setEffectiveWeight(0);
    aksi.paused = true;
    gerakRef.current = { karakter, jalur, jarakTempuh: 0, panjang: panjangJalur(jalur), slot };
    laporkanKeadaan(karakter, 'berjalan');
  }, [tujuanGerak, gltf, actions]);

  // Lanjutkan loop .glb / berhenti di tempat.
  useEffect(() => {
    if (!tujuanGerak || !actions) return;
    const { karakter, mode } = tujuanGerak;
    const aksi = actions[`Karakter_${karakter}Action`];
    if (!aksi) return;
    if (mode === 'loop') {
      // Crossfade kembali ke loop (1,5 detik) — tanpa teleport.
      gerakRef.current = null;
      aksi.setEffectiveWeight(1);
      aksi.paused = false;
      aksi.fadeIn(1.5);
      laporkanKeadaan(karakter, 'berjalan');
    } else if (mode === 'berhenti') {
      gerakRef.current = null;
      laporkanKeadaan(karakter, 'berdiri');
    }
  }, [tujuanGerak, actions]);

  // Tab tidak aktif: jeda semua aksi agar tidak ada lompatan saat kembali.
  // Saat kembali, hanya aksi yang sakelarnya menyala yang dilanjutkan —
  // sakelar yang dimatikan tidak boleh hidup lagi sendiri (audit Tahap 8, A-01).
  useEffect(() => {
    if (!actions) return;
    const diizinkan = new Set([
      ...(sakelar.laluLintas ? animasiUntukSakelar('laluLintas') : []),
      ...(sakelar.pejalan ? animasiUntukSakelar('pejalan') : [])
    ]);
    const padaVisibilitas = () => {
      const tersembunyi = document.hidden;
      Object.entries(actions).forEach(([nama, a]) => {
        if (tersembunyi) a.paused = true;
        else if (a.getEffectiveWeight() > 0 && diizinkan.has(nama)) a.paused = false;
      });
    };
    document.addEventListener('visibilitychange', padaVisibilitas);
    return () => document.removeEventListener('visibilitychange', padaVisibilitas);
  }, [actions, sakelar]);

  // Kemudikan karakter sepanjang jalur (delta dijepit agar tidak lompat).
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
    obj.position.set(pos.x, pos.z, -pos.y);
    // Sumbu putar vertikal: Blender Z -> three.js Y.
    if (!pos.selesai) obj.rotation.y = pos.rotasiZ;
    const diTangga = dekatTangga(pos) && pos.z > 0.6;
    laporkanKeadaan(g.karakter, keadaanGerak({ bergerak: !pos.selesai, diTangga }));
    if (pos.selesai) {
      gerakRef.current = null;
      laporkanKeadaan(g.karakter, 'berdiri');
      onTiba?.({ karakter: g.karakter, slot: g.slot });
    }
  });

  useEffect(() => {
    if (gltf?.scene) onLoaded?.(gltf.scene);
  }, [gltf, onLoaded]);

  // Gedung latar diperkecil (skala 0.5) dan didorong menjauh (1.3x) agar
  // tidak mendominasi / menutupi gedung utama: aslinya ada yang 14 m
  // (lebih tinggi dari gedung utama 8,8 m) dan terlalu dekat sehingga
  // memenuhi bingkai dan menutupi gedung saat tur berputar. Posisi Y
  // ikut diskalakan agar gedung tetap menapak tanah (tidak melayang).
  // Dijaga sekali saja (ref) agar tidak menyusut berulang.
  const latarDiskalakan = useRef(false);
  useEffect(() => {
    if (!gltf?.scene || latarDiskalakan.current) return;
    latarDiskalakan.current = true;
    gltf.scene.traverse((obj) => {
      if (obj.name && obj.name.startsWith('Gedung_Latar')) {
        obj.scale.multiplyScalar(0.5);
        obj.position.x *= 1.3;
        obj.position.z *= 1.3;
        obj.position.y *= 0.5;
      }
    });
  }, [gltf]);

  // Mainkan semua animasi .glb (kendaraan + Vina/Budi) secara loop.
  useEffect(() => {
    if (!actions) return;
    Object.values(actions).forEach((a) => {
      a.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    });
  }, [actions]);

  // Intensitas lampu .glb — NILAI NORMAL three.js (~1), BUKAN lux Blender.
  // Bukti: matahari diturunkan 2049->50 (40x) tapi scene tetap putih
  // menyala & kontras ekstrem (sisi hitam vs putih). Artinya skala
  // intensitas yang dipakai renderer mendekati mode lama (pengali ~1),
  // bukan lux fisik — nilai 50 pun masih 50x terlalu terang. Maka semua
  // lampu diatur ke nilai normal ~1 agar warna material tampil apa adanya.
  // Lampu titik interior tetap rendah karena three.js tidak menghalangi
  // cahaya oleh dinding (tanpa shadow map).
  const INTENSITAS_LAMPU = {
    Matahari_Siang: 1.0,
    Matahari_Sore: 0.8,
    Bulan_Malam: 0.3,
    Cahaya_Interior_L1: 1.0,
    Cahaya_Interior_L2: 1.0,
    Cahaya_Resepsionis: 0.5,
    Cahaya_Malam_L1: 1.5,
    Cahaya_Malam_L2: 1.5
  };
  useEffect(() => {
    if (!gltf?.scene) return;
    const nyala = new Set(LAMPU_PER_PRESET[preset] || LAMPU_PER_PRESET.siang);
    gltf.scene.traverse((obj) => {
      if (obj.isLight && SEMUA_LAMPU.includes(obj.name)) {
        obj.visible = nyala.has(obj.name);
        if (INTENSITAS_LAMPU[obj.name] !== undefined) obj.intensity = INTENSITAS_LAMPU[obj.name];
      }
    });
    rootScene.background = new THREE.Color(WARNA_LATAR[preset] || WARNA_LATAR.siang);
  }, [gltf, preset, rootScene]);

  // Sakelar: sembunyikan objek + jeda animasinya (mati penuh, tanpa sisa gerak/tampilan).
  // Agen yang dinonaktifkan (Fase 4) juga disembunyikan karakternya di scene.
  useEffect(() => {
    if (!gltf?.scene) return;
    for (const [namaSakelar, aktif] of Object.entries(sakelar)) {
      if (namaSakelar === 'sorotAgen') continue;
      for (const namaObj of objekUntukSakelar(namaSakelar)) {
        if (namaObj.startsWith('Karakter_')) continue; // karakter diatur di bawah
        const obj = gltf.scene.getObjectByName(namaObj);
        if (obj) obj.visible = aktif;
      }
      if (actions) {
        for (const namaClip of animasiUntukSakelar(namaSakelar)) {
          const a = actions[namaClip];
          if (a) a.paused = !aktif;
        }
      }
    }
    const nonaktif = new Set(agenNonaktif || []);
    gltf.scene.traverse((obj) => {
      if (typeof obj.name === 'string' && obj.name.startsWith('Karakter_')) {
        const nama = obj.name.replace('Karakter_', '');
        const pejalan = nama === 'Vina' || nama === 'Budi' ? sakelar.pejalan : true;
        obj.visible = !nonaktif.has(nama) && pejalan;
      }
    });
  }, [gltf, sakelar, actions, agenNonaktif]);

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
      {/* Cincin sorot agen di tiap slot aktif.
          slots.json memakai koordinat Blender (Z-up); konversi ke three.js
          (Y-up): Blender (x,y,z) -> three.js (x,z,-y). */}
      {sakelar.sorotAgen &&
        slots
          .filter((s) => s.status === 'aktif')
          .map((s) => (
            <mesh key={s.nama} position={[s.x, s.z - 0.5 + 0.03, -s.y]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.45, 0.62, 32]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.85} side={THREE.DoubleSide} />
            </mesh>
          ))}
      {/* Label agen di atas kepala (pin/hover) — posisi dikonversi seperti cincin. */}
      {slotTampil && (
        <Html position={[slotTampil.x, slotTampil.z - 0.5 + 1.7, -slotTampil.y]} center distanceFactor={18} zIndexRange={[20, 0]}>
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
// Tur memakai OrbitControls autoRotate (1 putaran ~60 detik, sesuai sudutTur di lib/kamera);
// kamera digerakkan manual (onStart) -> tur berhenti.
function PengendaliKamera({ goal, goalKey, turAktif, onTurBerhenti }) {
  const { camera, controls } = useThree();
  const goalRef = useRef(null);
  // Keadaan tur manual: sudut awal + waktu mulai + radius + tinggi.
  // Sudut dihitung dari WAKTU BERJALAN (jam), bukan dari jumlah delta frame,
  // agar kecepatan tur tetap 1 putaran/60 detik walau FPS browser rendah
  // (delta yang dijepit 0,05 membuat tur merangkak di FPS rendah).
  // Radius/tinggi tur dihaluskan menuju orbit framing yang baik (42/10):
  // orbit dari posisi kamera saat ini bisa terlalu dekat/tinggi sehingga
  // atap memenuhi layar di tengah putaran.
  const turRef = useRef({ sudutAwal: null, mulai: 0, radius: 42, tinggi: 10 });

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
  // agar tidak melawan orbit manual.
  useEffect(() => {
    if (!controls) return;
    controls.enabled = !turAktif;
    if (!turAktif) turRef.current.sudutAwal = null;
  }, [turAktif, controls]);

  useFrame((state) => {
    if (!controls) return;
    if (turAktif) {
      // Tur 360 MANUAL (gantikan autoRotate OrbitControls yang terbukti
      // tidak jalan): putar kamera mengelilingi pusat gedung, 1 putaran
      // per 60 detik, kamera selalu tegak (up +Y).
      const t = turRef.current;
      if (t.sudutAwal === null) {
        const dx = camera.position.x - TARGET_DEFAULT[0];
        const dz = camera.position.z - TARGET_DEFAULT[2];
        t.sudutAwal = Math.atan2(dz, dx);
        t.mulai = state.clock.elapsedTime;
        t.radius = Math.max(10, Math.hypot(dx, dz));
        t.tinggi = camera.position.y;
      }
      const berjalan = Math.max(0, state.clock.elapsedTime - t.mulai);
      const sudut = t.sudutAwal + (berjalan * Math.PI * 2) / 60;
      // Haluskan radius/tinggi menuju orbit framing yang baik (50/14):
      // radius lebih besar agar kamera tidak melewati / terhalang bangunan
      // latar (yang berada ~30-35 dari pusat), tinggi 14 agar fasad gedung
      // tetap terbaca dan atap tidak memenuhi layar.
      t.radius += (50 - t.radius) * 0.05;
      t.tinggi += (14 - t.tinggi) * 0.05;
      const x = TARGET_DEFAULT[0] + Math.cos(sudut) * t.radius;
      const z = TARGET_DEFAULT[2] + Math.sin(sudut) * t.radius;
      camera.position.set(x, t.tinggi, z);
      controls.target.set(...TARGET_DEFAULT);
      camera.up.set(0, 1, 0);
      camera.lookAt(...TARGET_DEFAULT);
      // Sinkronkan OrbitControls ke posisi manual agar tidak menarik
      // kamera kembali (fight) pada frame berikutnya.
      controls.update();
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
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 14, 36], fov: 45, near: 0.1, far: 500 }}
      style={{ touchAction: 'none' }}
      onCreated={({ gl, camera }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        // Eksposur kembali 1.0: lampu kini bernilai normal (~1) sehingga
        // eksposur tidak perlu diturunkan lagi; warna material tampil
        // jenuh seperti nyata.
        gl.toneMappingExposure = 1.0;
        // Kamera awal tegak (up = +Y) dan mengarah ke pusat gedung, agar
        // horizon tidak miring dan gedung tidak tampak miring.
        camera.up.set(0, 1, 0);
        camera.lookAt(...TARGET_DEFAULT);
        onCanvasReady?.(gl);
      }}
    >
      {/* Cahaya ambien: angkat bayangan agar warna material terlihat (lihat lib/preset).
          Intensitas dijaga rendah (0.25) agar warna tidak tercuci jadi putih —
          hijau tanah dan krem plaza harus tetap terbaca. */}
      <ambientLight intensity={0.2} />
      <hemisphereLight skyColor={ambien.langit} groundColor={ambien.tanah} intensity={ambien.intensitas} />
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
