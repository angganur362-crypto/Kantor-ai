import { useCallback, useEffect, useState } from 'react';
import { BATAS_ULANG, LABEL_STATUS_HANDOFF } from '../lib/handoff';

export default function PanelHandoff({ daftarTugas, agenAktif, onBerubah }) {
  const [terbuka, setTerbuka] = useState(false);
  const [daftar, setDaftar] = useState([]);
  const [tugasId, setTugasId] = useState('');
  const [ke, setKe] = useState('');
  const [alasan, setAlasan] = useState('');
  const [pesan, setPesan] = useState('');

  const muat = useCallback(async () => {
    try {
      const res = await fetch('/api/handoff');
      if (res.ok) setDaftar(await res.json());
    } catch {
      // Server belum siap.
    }
  }, []);

  useEffect(() => { muat(); }, [muat]);

  const menunggu = daftar.filter((h) => h.status === 'menunggu');

  const panggilApi = async (url, opsi) => {
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opsi });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.galat || ['Gagal']).join(', '));
    return data;
  };

  const buat = async () => {
    setPesan('');
    const tugas = (daftarTugas || []).find((t) => t.id === tugasId);
    if (!tugas) { setPesan('Pilih tugas dulu.'); return; }
    try {
      await panggilApi('/api/handoff', { method: 'POST', body: JSON.stringify({ tugasId, dari: tugas.agen, ke, alasan }) });
      setTugasId(''); setKe(''); setAlasan('');
      muat();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const putuskan = async (id, setuju) => {
    setPesan('');
    try {
      const hasil = await panggilApi(`/api/handoff/${id}/${setuju ? 'setuju' : 'tolak'}`, { method: 'POST' });
      if (!setuju && hasil.ditolakKe !== undefined && hasil.ditolakKe >= BATAS_ULANG) {
        setPesan(`Handoff untuk tugas ini ditolak ${hasil.ditolakKe}x — batas pengulangan tercapai, handoff dihentikan.`);
      }
      muat();
      onBerubah?.();
    } catch (e) {
      setPesan(e.message);
    }
  };

  return (
    <section style={{ borderTop: '1px solid #ddd', background: '#fff' }}>
      <button
        onClick={() => setTerbuka((t) => !t)}
        style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 600 }}
      >
        {terbuka ? '▾' : '▸'} Handoff Antar-Agen — {menunggu.length} menunggu persetujuan
      </button>
      {terbuka && (
        <div style={{ padding: '0 14px 14px', fontSize: 13 }}>
          {pesan && <p style={{ color: '#991b1b' }}>{pesan}</p>}
          <p style={{ color: '#666', margin: '6px 0' }}>Tugas pindah agen hanya setelah disetujui. Setelah ditolak {BATAS_ULANG}x, handoff untuk tugas itu dihentikan.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <select value={tugasId} onChange={(e) => setTugasId(e.target.value)} style={{ flex: '1 1 200px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
              <option value="">Pilih tugas…</option>
              {(daftarTugas || []).filter((t) => t.status === 'antre' || t.status === 'berjalan').map((t) => (
                <option key={t.id} value={t.id}>{t.judul} — {t.agen} ({t.status})</option>
              ))}
            </select>
            <select value={ke} onChange={(e) => setKe(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
              <option value="">Serahkan ke…</option>
              {(agenAktif || []).map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <input value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Alasan handoff" style={{ flex: '1 1 160px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
            <button onClick={buat} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Minta Handoff</button>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {daftar.map((h) => (
              <li key={h.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div><strong>{h.dari} → {h.ke}</strong> · {LABEL_STATUS_HANDOFF[h.status] || h.status}</div>
                {h.alasan && <div style={{ color: '#555' }}>Alasan: {h.alasan}</div>}
                <div style={{ color: '#666', fontSize: 12 }}>Dibuat: {new Date(h.dibuat).toLocaleString('id-ID')}{h.diputuskan ? ` · Diputuskan: ${new Date(h.diputuskan).toLocaleString('id-ID')}` : ''}</div>
                {h.status === 'menunggu' && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    <button onClick={() => putuskan(h.id, true)} style={{ padding: '5px 12px', borderRadius: 8, border: '1px solid #166534', background: '#166534', color: '#fff', cursor: 'pointer' }}>Setuju</button>
                    <button onClick={() => putuskan(h.id, false)} style={{ padding: '5px 12px', borderRadius: 8, border: '1px solid #991b1b', background: '#fff', color: '#991b1b', cursor: 'pointer' }}>Tolak</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {daftar.length === 0 && <p style={{ color: '#666' }}>Belum ada handoff.</p>}
        </div>
      )}
    </section>
  );
}
