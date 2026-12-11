import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Scene3D, { KARAKTER_BERJALAN } from './components/Scene3D';
import PanelTugas from './components/PanelTugas';
import PanelAgen from './components/PanelAgen';
import PanelTim from './components/PanelTim';
import PanelToken from './components/PanelToken';
import PanelProvider from './components/PanelProvider';
import PanelProyek from './components/PanelProyek';
import PanelHandoff from './components/PanelHandoff';
import PanelChat from './components/PanelChat';
import slots from './data/slots.json';
import { LABEL_STATUS, tugasAktifAgen } from './lib/tugas';
import { presetRealtime, PRESET } from './lib/preset';
import { ANGLE_KAMERA, sudutKamera } from './lib/kamera';
import { WAYPOINT } from './lib/gerak';
import { SAKELAR_DEFAULT, labelAwal, labelHover, labelKlik, labelLepas, labelTampil, rekamAwal, rekamBerhenti, rekamMulai } from './lib/interaksi';

// Tujuan gerak: slot aktif + depan ruangan L2 + titik L1 (koordinat Blender).
// Dipakai panel Gerak: agen berjalan ke sana lewat tangga bila beda lantai.
const TUJUAN_GERAK = [
  ...slots.filter((s) => s.status === 'aktif').map((s) => ({
    kunci: s.nama,
    label: `${s.nama_karakter} — ${s.lantai}`,
    tujuan: { x: s.x, y: s.y, z: s.z, lantai: s.lantai === 'Lantai 2' ? 2 : 1 }
  })),
  { kunci: 'ruang-meeting', label: 'Meeting Room — Lantai 2', tujuan: { ...WAYPOINT.depan_MeetingRoom, lantai: 2 } },
  { kunci: 'ruang-training', label: 'Training Room — Lantai 2', tujuan: { ...WAYPOINT.depan_TrainingRoom, lantai: 2 } },
  { kunci: 'ruang-hr', label: 'HR Room — Lantai 2', tujuan: { ...WAYPOINT.depan_HRRoom, lantai: 2 } },
  { kunci: 'ruang-break', label: 'Break Room — Lantai 2', tujuan: { ...WAYPOINT.depan_BreakRoom, lantai: 2 } },
  { kunci: 'ruang-pantry', label: 'Pantry — Lantai 2', tujuan: { ...WAYPOINT.depan_Pantry, lantai: 2 } },
  { kunci: 'ruang-ceo', label: 'CEO Office — Lantai 2', tujuan: { ...WAYPOINT.depan_CEOOffice, lantai: 2 } },
  { kunci: 'ruang-server', label: 'Server Room — Lantai 2', tujuan: { ...WAYPOINT.depan_ServerRoom, lantai: 2 } },
  { kunci: 'ruang-finance', label: 'Finance Room — Lantai 2', tujuan: { ...WAYPOINT.depan_FinanceRoom, lantai: 2 } },
  { kunci: 'tengah-agen', label: 'Tengah area agen — Lantai 1', tujuan: { ...WAYPOINT.tengah_area_agen_L1, lantai: 1 } },
  { kunci: 'pintu-masuk', label: 'Pintu masuk — Lantai 1', tujuan: { ...WAYPOINT.pintu_masuk_L1, lantai: 1 } }
];

const KUNCI_PRESET = 'kantor-ai-preset'; // 'siang' | 'sore' | 'malam' | 'otomatis'

class BatasError extends Component {
  constructor(props) {
    super(props);
    this.state = { adaError: false, pesan: '' };
  }
  static getDerivedStateFromError(error) {
    return { adaError: true, pesan: String(error?.message || error) };
  }
  render() {
    if (this.state.adaError) {
      return (
        <div style={{ padding: 24, color: '#fff', background: '#7a1f1f' }}>
          Model tidak dapat dimuat: {this.state.pesan}
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [pilihan, setPilihan] = useState(() => {
    try {
      return localStorage.getItem(KUNCI_PRESET) || 'otomatis';
    } catch {
      return 'otomatis';
    }
  });
  const [modelDimuat, setModelDimuat] = useState(false);
  const [jamSekarang, setJamSekarang] = useState(() => new Date().getHours());
  const [sakelar, setSakelar] = useState(SAKELAR_DEFAULT);
  const [turAktif, setTurAktif] = useState(false);
  const [rekam, setRekam] = useState(rekamAwal);
  const [labelState, setLabelState] = useState(labelAwal);
  const [goal, setGoal] = useState(null);
  const [goalKey, setGoalKey] = useState(0);
  const [daftarTugas, setDaftarTugas] = useState([]);
  const [dataAgen, setDataAgen] = useState(null);
  const [templat, setTemplat] = useState([]);
  const [daftarProyek, setDaftarProyek] = useState([]);
  // Gerak karakter (Fase 7): tujuan + keadaan pose Vina/Budi.
  const [tujuanGerak, setTujuanGerak] = useState(null);
  const [keadaanKarakter, setKeadaanKarakter] = useState({});
  const [tibaInfo, setTibaInfo] = useState(null);
  const [slotTujuan, setSlotTujuan] = useState('');
  const glRef = useRef(null);
  const perekamRef = useRef(null);
  const potonganRef = useRef([]);

  useEffect(() => {
    const timer = setInterval(() => setJamSekarang(new Date().getHours()), 60000);
    return () => clearInterval(timer);
  }, []);

  const muatTugas = useCallback(async () => {
    try {
      const res = await fetch('/api/tugas');
      if (res.ok) setDaftarTugas(await res.json());
    } catch {
      // Server belum siap; daftar tetap kosong sampai muat berikutnya.
    }
  }, []);

  useEffect(() => {
    muatTugas();
    const timer = setInterval(muatTugas, 15000); // lihat tugas yang mulai otomatis dari jadwal
    return () => clearInterval(timer);
  }, [muatTugas]);

  const muatAgen = useCallback(async () => {
    try {
      const res = await fetch('/api/agen');
      if (res.ok) setDataAgen(await res.json());
    } catch {
      // Server belum siap; panel agen menunggu muat berikutnya.
    }
  }, []);

  useEffect(() => {
    muatAgen();
    fetch('/api/templat').then((r) => (r.ok ? r.json() : [])).then(setTemplat).catch(() => {});
  }, [muatAgen]);

  const muatProyek = useCallback(async () => {
    try {
      const res = await fetch('/api/proyek');
      if (res.ok) setDaftarProyek(await res.json());
    } catch {
      // Server belum siap.
    }
  }, []);

  useEffect(() => { muatProyek(); }, [muatProyek]);

  const onKeadaanGerak = useCallback(({ karakter, keadaan }) => {
    setKeadaanKarakter((k) => ({ ...k, [karakter]: keadaan }));
  }, []);

  const onTibaGerak = useCallback(({ karakter, label }) => {
    setTibaInfo({ karakter, slot: label || '', waktu: new Date().toLocaleTimeString('id-ID') });
  }, []);

  const agenNonaktif = useMemo(
    () => (dataAgen?.agen || []).filter((a) => !a.aktif).map((a) => a.nama),
    [dataAgen]
  );
  const agenAktifNama = useMemo(
    () => (dataAgen?.agen || []).filter((a) => a.aktif).map((a) => a.nama),
    [dataAgen]
  );

  const presetAktif = pilihan === 'otomatis' ? presetRealtime() : pilihan;

  useEffect(() => {
    try {
      localStorage.setItem(KUNCI_PRESET, pilihan);
    } catch {
      // Penyimpanan lokal tidak tersedia; pilihan hanya berlaku sesi ini.
    }
  }, [pilihan]);

  // Tombol R = reset kamera.
  useEffect(() => {
    const padaTombol = (e) => {
      if (e.key === 'r' || e.key === 'R') {
        setTurAktif(false);
        setGoal(sudutKamera('reset'));
        setGoalKey((k) => k + 1);
      }
    };
    window.addEventListener('keydown', padaTombol);
    return () => window.removeEventListener('keydown', padaTombol);
  }, []);

  const agenAktif = useMemo(() => slots.filter((s) => s.status === 'aktif'), []);
  const onLoaded = useCallback(() => setModelDimuat(true), []);
  const onCanvasReady = useCallback((gl) => { glRef.current = gl; }, []);

  const keSudut = (nama) => {
    setTurAktif(false);
    setGoal(sudutKamera(nama));
    setGoalKey((k) => k + 1);
  };

  const mulaiRekam = () => {
    const gl = glRef.current;
    if (typeof MediaRecorder === 'undefined' || !gl) {
      setRekam((r) => ({ ...r, status: 'tidak-didukung' }));
      return;
    }
    try {
      const stream = gl.domElement.captureStream(30);
      const perekam = new MediaRecorder(stream, { mimeType: 'video/webm' });
      potonganRef.current = [];
      perekam.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) potonganRef.current.push(e.data);
      };
      perekam.onstop = () => {
        const blob = new Blob(potonganRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tur-kantor-ai-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        setRekam((r) => ({ ...r, status: 'selesai' }));
      };
      perekam.start();
      perekamRef.current = perekam;
      setRekam((r) => rekamMulai(r));
      setTurAktif(true); // Rekam tur -> tur jalan.
    } catch (e) {
      setRekam((r) => ({ ...r, status: 'tidak-didukung' }));
    }
  };

  const berhentiRekam = () => {
    if (perekamRef.current && rekam.status === 'merekam') {
      perekamRef.current.stop();
      setRekam((r) => rekamBerhenti(r));
      setTurAktif(false);
    }
  };

  const namaTampil = labelTampil(labelState);
  const slotTampil = namaTampil ? slots.find((s) => s.nama_karakter === namaTampil) : null;
  const statusKerja = presetAktif === 'malam' ? 'istirahat' : 'kerja';
  const tugasAgen = slotTampil ? tugasAktifAgen(daftarTugas, slotTampil.nama_karakter) : null;
  const timAgen = slotTampil
    ? (dataAgen?.tim || []).filter((t) => t.anggota.includes(slotTampil.nama_karakter)).map((t) => t.nama).join(', ')
    : '';

  const tombolPreset = (nilai, label) => (
    <button
      key={nilai}
      onClick={() => setPilihan(nilai)}
      aria-pressed={pilihan === nilai}
      style={{
        padding: '8px 12px', borderRadius: 8, border: '1px solid #888',
        background: pilihan === nilai ? '#1f6feb' : '#fff',
        color: pilihan === nilai ? '#fff' : '#222', cursor: 'pointer'
      }}
    >
      {label}
    </button>
  );

  const tombolKecil = (label, aktif, onClick) => (
    <button
      key={label}
      onClick={onClick}
      aria-pressed={aktif}
      style={{
        padding: '6px 10px', borderRadius: 8, border: '1px solid #888',
        background: aktif ? '#1f6feb' : '#fff',
        color: aktif ? '#fff' : '#222', cursor: 'pointer'
      }}
    >
      {label}
    </button>
  );

  const sakelarBtn = (kunci, label) => tombolKecil(label, sakelar[kunci], () =>
    setSakelar((s) => ({ ...s, [kunci]: !s[kunci] }))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header style={{ padding: '10px 14px', background: '#111827', color: '#fff' }}>
        <h1 style={{ margin: 0, fontSize: 20 }}>Kantor AI</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13, opacity: 0.85 }}>
          {agenAktif.length} agen aktif · {slots.length} slot · Preset: {presetAktif}
          {pilihan === 'otomatis' ? ` (otomatis, jam ${jamSekarang}:00)` : ''} ·{' '}
          {modelDimuat ? 'Model dimuat' : 'Memuat model…'}
        </p>
      </header>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '10px 14px', background: '#f3f4f6' }}>
        {tombolPreset('otomatis', 'Otomatis (waktu nyata)')}
        {tombolPreset('siang', `Siang (${PRESET.siang.jam})`)}
        {tombolPreset('sore', `Sore (${PRESET.sore.jam})`)}
        {tombolPreset('malam', `Malam (${PRESET.malam.jam})`)}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '10px 14px', background: '#e5e7eb' }}>
        <span style={{ fontSize: 13, alignSelf: 'center', fontWeight: 600 }}>Kamera:</span>
        {Object.keys(ANGLE_KAMERA).map((nama) => tombolKecil(ANGLE_KAMERA[nama].label, false, () => keSudut(nama)))}
        {tombolKecil('Reset (R)', false, () => keSudut('reset'))}
        {tombolKecil(turAktif ? 'Berhenti Tur 360' : 'Mulai Tur 360', turAktif, () => setTurAktif((t) => !t))}
        {rekam.status === 'merekam'
          ? tombolKecil('Berhenti & Unduh Rekaman', true, berhentiRekam)
          : tombolKecil('Rekam Tur', false, mulaiRekam)}
        {rekam.status === 'tidak-didukung' && <span style={{ fontSize: 12, color: '#991b1b' }}>Perekaman tidak didukung browser ini.</span>}
        {rekam.status === 'selesai' && <span style={{ fontSize: 12, color: '#166534' }}>Rekaman diunduh (.webm).</span>}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '10px 14px', background: '#f3f4f6' }}>
        <span style={{ fontSize: 13, alignSelf: 'center', fontWeight: 600 }}>Tampilkan:</span>
        {sakelarBtn('sorotAgen', 'Sorot Agen')}
      </div>

      <main style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <BatasError>
          <Scene3D
            preset={presetAktif}
            sakelar={sakelar}
            labelState={labelState}
            onPilihAgen={(nama) => setLabelState((s) => labelKlik(s, nama))}
            onHoverAgen={(nama) => setLabelState((s) => labelHover(s, nama))}
            goal={goal}
            goalKey={goalKey}
            turAktif={turAktif}
            onTurBerhenti={() => setTurAktif(false)}
            onCanvasReady={onCanvasReady}
            onLoaded={onLoaded}
            agenNonaktif={agenNonaktif}
            tujuanGerak={tujuanGerak}
            onKeadaan={onKeadaanGerak}
            onTiba={onTibaGerak}
          />
        </BatasError>
        {!modelDimuat && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
            Memuat model 3D…
          </div>
        )}
      </main>

      <PanelTugas daftar={daftarTugas} onBerubah={muatTugas} />
      <PanelAgen data={dataAgen} tim={dataAgen?.tim || []} onBerubah={muatAgen} />
      <PanelTim tim={dataAgen?.tim || []} templat={templat} agenAktif={agenAktifNama} onBerubah={muatAgen} />
      <PanelToken />
      <PanelProvider agenAktif={agenAktifNama} />
      <PanelProyek agenAktif={agenAktifNama} />
      <PanelHandoff daftarTugas={daftarTugas} agenAktif={agenAktifNama} onBerubah={muatTugas} />
      <PanelChat agenAktif={agenAktifNama} daftarProyek={daftarProyek} />

      {slotTampil && (
        <div style={{ padding: '10px 14px', background: '#fff', borderTop: '1px solid #ddd', fontSize: 13 }}>
          <strong>{slotTampil.nama_karakter}</strong> · {slotTampil.area} · {slotTampil.lantai} · {slotTampil.status} · {statusKerja}
          <br />
          Tim: {timAgen || '—'} · Tugas: {tugasAgen ? `${tugasAgen.judul} (${LABEL_STATUS[tugasAgen.status]})` : 'belum ada'} · Progres: — (hanya dari kejadian nyata)
          {labelState.pin && (
            <button onClick={() => setLabelState((s) => labelLepas(s))} style={{ marginLeft: 12, padding: '4px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>
              Lepas pin
            </button>
          )}
          {KARAKTER_BERJALAN.includes(slotTampil.nama_karakter) && (
            <div style={{ marginTop: 8, borderTop: '1px dashed #ccc', paddingTop: 8 }}>
              <strong>Gerak:</strong> {keadaanKarakter[slotTampil.nama_karakter] === 'naik-tangga' ? 'naik tangga' : keadaanKarakter[slotTampil.nama_karakter] === 'berjalan' ? 'berjalan' : 'berdiri'}
              {tibaInfo?.karakter === slotTampil.nama_karakter && ` · tiba di ${tibaInfo.slot} (${tibaInfo.waktu})`}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                <select value={slotTujuan} onChange={(e) => setSlotTujuan(e.target.value)} style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid #aaa' }}>
                  <option value="">Pilih tujuan…</option>
                  {TUJUAN_GERAK.map((t) => (
                    <option key={t.kunci} value={t.kunci}>{t.label}</option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    const t = TUJUAN_GERAK.find((x) => x.kunci === slotTujuan);
                    if (!t) return;
                    setTibaInfo(null);
                    setTujuanGerak({ karakter: slotTampil.nama_karakter, mode: 'jalan', tujuan: { ...t.tujuan, label: t.label }, kunci: Date.now() });
                  }}
                  disabled={!slotTujuan}
                  style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}
                >
                  Jalan ke sana
                </button>
                <button
                  onClick={() => setTujuanGerak({ karakter: slotTampil.nama_karakter, mode: 'berhenti', kunci: Date.now() })}
                  style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}
                >
                  Berhenti
                </button>
                <button
                  onClick={() => setTujuanGerak({ karakter: slotTampil.nama_karakter, mode: 'kembali', kunci: Date.now() })}
                  style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}
                >
                  Kembali ke meja
                </button>
                {slotTampil.nama_karakter === 'Angga' && (
                  <button
                    onClick={() => {
                      setTibaInfo(null);
                      setTujuanGerak({ karakter: 'Angga', mode: 'inspeksi', kunci: Date.now() });
                    }}
                    style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #7c3aed', background: '#7c3aed', color: '#fff', cursor: 'pointer' }}
                  >
                    Inspeksi (turun ke L1)
                  </button>
                )}
              </div>
              <p style={{ color: '#666', margin: '6px 0 0' }}>Pindah lantai hanya lewat tangga tengah; tujuan baru dihitung dari posisi saat ini (tanpa reset/teleport).</p>
            </div>
          )}
        </div>
      )}

      <footer style={{ padding: '8px 14px', fontSize: 12, background: '#f3f4f6', color: '#444' }}>
        Redesain — Kantor 2 lantai terbuka (klik agen untuk mengatur gerak; semua agen bisa naik-turun tangga tengah).
      </footer>
    </div>
  );
}
