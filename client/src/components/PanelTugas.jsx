import { useState } from 'react';
import slots from '../data/slots.json';
import { LABEL_STATUS, jamKerja, ringkasanTugas } from '../lib/tugas';

const WARNA_STATUS = {
  antre: '#6b7280',
  berjalan: '#1f6feb',
  selesai: '#166534',
  gagal: '#991b1b'
};

export default function PanelTugas({ daftar, onBerubah }) {
  const [terbuka, setTerbuka] = useState(false);
  const [filter, setFilter] = useState('semua');
  const [judul, setJudul] = useState('');
  const [agen, setAgen] = useState(slots.find((s) => s.status === 'aktif')?.nama_karakter || '');
  const [jadwal, setJadwal] = useState('');
  const [lembur, setLembur] = useState(false);
  const [pesan, setPesan] = useState('');

  const agenAktif = slots.filter((s) => s.status === 'aktif');
  const ringkasan = ringkasanTugas(daftar);
  const tampil = filter === 'semua' ? daftar : daftar.filter((t) => t.status === filter);

  const panggilApi = async (url, opsi) => {
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opsi });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.galat || ['Gagal']).join(', '));
    return data;
  };

  const buatTugas = async () => {
    setPesan('');
    try {
      await panggilApi('/api/tugas', {
        method: 'POST',
        body: JSON.stringify({ judul, agen, jadwal: jadwal || null, lembur })
      });
      setJudul('');
      setJadwal('');
      setLembur(false);
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const ubahStatus = async (id, status) => {
    setPesan('');
    try {
      await panggilApi(`/api/tugas/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const hapusTugas = async (id, judulTugas) => {
    if (!window.confirm(`Hapus tugas "${judulTugas}"?`)) return;
    setPesan('');
    try {
      await panggilApi(`/api/tugas/${id}`, { method: 'DELETE' });
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const jamJadwal = jadwal ? new Date(jadwal).getHours() : null;
  const peringatanMalam = jamJadwal !== null && !jamKerja(jamJadwal) && !lembur;

  return (
    <section style={{ borderTop: '1px solid #ddd', background: '#fff' }}>
      <button
        onClick={() => setTerbuka((t) => !t)}
        style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 600 }}
      >
        {terbuka ? '▾' : '▸'} Tugas — Antre {ringkasan.antre} · Berjalan {ringkasan.berjalan} · Selesai {ringkasan.selesai} · Gagal {ringkasan.gagal}
      </button>
      {terbuka && (
        <div style={{ padding: '0 14px 14px', fontSize: 13 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <input
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Judul tugas (mis. Episode 12 — Short)"
              style={{ flex: '1 1 200px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}
            />
            <select value={agen} onChange={(e) => setAgen(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
              {agenAktif.map((s) => (
                <option key={s.nama_karakter} value={s.nama_karakter}>{s.nama_karakter} ({s.area})</option>
              ))}
            </select>
            <input
              type="datetime-local"
              value={jadwal}
              onChange={(e) => setJadwal(e.target.value)}
              title="Jadwal mulai (opsional)"
              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input type="checkbox" checked={lembur} onChange={(e) => setLembur(e.target.checked)} /> Lembur
            </label>
            <button onClick={buatTugas} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>
              Buat Tugas
            </button>
          </div>
          {peringatanMalam && (
            <p style={{ color: '#991b1b', margin: '0 0 10px' }}>
              Jadwal jatuh di jam istirahat malam (18:00–06:00). Tugas tidak akan mulai otomatis tanpa centang Lembur.
            </p>
          )}
          {pesan && <p style={{ color: '#991b1b', margin: '0 0 10px' }}>{pesan}</p>}

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {['semua', 'antre', 'berjalan', 'selesai', 'gagal'].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                style={{
                  padding: '5px 10px', borderRadius: 8, border: '1px solid #888',
                  background: filter === f ? '#1f6feb' : '#fff', color: filter === f ? '#fff' : '#222', cursor: 'pointer'
                }}
              >
                {f === 'semua' ? 'Semua' : LABEL_STATUS[f]}
              </button>
            ))}
          </div>

          {tampil.length === 0 && <p style={{ color: '#666' }}>Belum ada tugas{filter !== 'semua' ? ` dengan status ${LABEL_STATUS[filter]}` : ''}.</p>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {tampil.map((t) => (
              <li key={t.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{t.judul}</strong>
                  <span style={{ color: WARNA_STATUS[t.status], fontWeight: 600 }}>{LABEL_STATUS[t.status]}</span>
                </div>
                <div style={{ color: '#555', marginTop: 4 }}>
                  {t.agen}
                  {t.jadwal ? ` · Jadwal: ${new Date(t.jadwal).toLocaleString('id-ID')}` : ' · Tanpa jadwal'}
                  {t.lembur ? ' · Lembur' : ''}
                  {t.mulai ? ` · Mulai: ${new Date(t.mulai).toLocaleTimeString('id-ID')}` : ''}
                  {t.selesai ? ` · Selesai: ${new Date(t.selesai).toLocaleTimeString('id-ID')}` : ''}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                  {t.status === 'antre' && (
                    <button onClick={() => ubahStatus(t.id, 'berjalan')} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Mulai</button>
                  )}
                  {t.status === 'berjalan' && (
                    <>
                      <button onClick={() => ubahStatus(t.id, 'selesai')} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #166534', background: '#166534', color: '#fff', cursor: 'pointer' }}>Selesai</button>
                      <button onClick={() => ubahStatus(t.id, 'gagal')} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #991b1b', background: '#991b1b', color: '#fff', cursor: 'pointer' }}>Gagal</button>
                    </>
                  )}
                  {(t.status === 'selesai' || t.status === 'gagal') && (
                    <button onClick={() => ubahStatus(t.id, 'antre')} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>Buka Lagi</button>
                  )}
                  <button onClick={() => hapusTugas(t.id, t.judul)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>Hapus</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
