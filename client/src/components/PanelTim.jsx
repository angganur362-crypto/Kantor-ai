import { useState } from 'react';

export default function PanelTim({ tim, templat, agenAktif, onBerubah }) {
  const [terbuka, setTerbuka] = useState(false);
  const [namaTim, setNamaTim] = useState('');
  const [tambahKe, setTambahKe] = useState({});
  const [pesan, setPesan] = useState('');

  const panggilApi = async (url, opsi) => {
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opsi });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.galat || ['Gagal']).join(', '));
    return data;
  };

  const buatTim = async () => {
    setPesan('');
    try {
      await panggilApi('/api/tim', { method: 'POST', body: JSON.stringify({ nama: namaTim }) });
      setNamaTim('');
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const hapusTim = async (id, nama) => {
    if (!window.confirm(`Hapus tim "${nama}"?`)) return;
    try {
      await panggilApi(`/api/tim/${id}`, { method: 'DELETE' });
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const terapkan = async (templatId) => {
    setPesan('');
    try {
      await panggilApi('/api/tim/terapkan-templat', { method: 'POST', body: JSON.stringify({ templatId }) });
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const tambahAnggota = async (id) => {
    const nama = tambahKe[id];
    if (!nama) return;
    try {
      await panggilApi(`/api/tim/${id}/anggota`, { method: 'POST', body: JSON.stringify({ nama }) });
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const hapusAnggota = async (id, nama) => {
    try {
      await panggilApi(`/api/tim/${id}/anggota/${encodeURIComponent(nama)}`, { method: 'DELETE' });
      onBerubah();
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
        {terbuka ? '▾' : '▸'} Tim &amp; Templat — {(tim || []).length} tim
      </button>
      {terbuka && (
        <div style={{ padding: '0 14px 14px', fontSize: 13 }}>
          {pesan && <p style={{ color: '#991b1b' }}>{pesan}</p>}

          <h3 style={{ margin: '6px 0' }}>Templat tim</h3>
          <p style={{ color: '#666', margin: '0 0 8px' }}>Templat hanya mengatur anggota tim berdasarkan peran. Templat tidak pernah mengisi skill.</p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {(templat || []).map((t) => (
              <li key={t.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{t.nama}</strong>
                  <button onClick={() => terapkan(t.id)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Terapkan</button>
                </div>
                <div style={{ color: '#555', marginTop: 4 }}>{t.deskripsi}</div>
                <div style={{ color: '#555' }}>Peran: {t.peran.join(', ')}</div>
              </li>
            ))}
          </ul>

          <h3 style={{ margin: '12px 0 6px' }}>Tim</h3>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <input value={namaTim} onChange={(e) => setNamaTim(e.target.value)} placeholder="Nama tim baru" style={{ flex: '1 1 160px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
            <button onClick={buatTim} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Buat Tim</button>
          </div>
          {(tim || []).length === 0 && <p style={{ color: '#666' }}>Belum ada tim. Terapkan salah satu templat di atas.</p>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {(tim || []).map((t) => (
              <li key={t.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{t.nama}</strong>
                  <button onClick={() => hapusTim(t.id, t.nama)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #991b1b', background: '#fff', color: '#991b1b', cursor: 'pointer' }}>Hapus Tim</button>
                </div>
                <div style={{ marginTop: 6 }}>
                  {t.anggota.length === 0 ? (
                    <span style={{ color: '#666' }}>Belum ada anggota.</span>
                  ) : (
                    t.anggota.map((m) => (
                      <span key={m} style={{ display: 'inline-block', background: '#e5e7eb', borderRadius: 12, padding: '3px 8px', margin: '0 6px 6px 0' }}>
                        {m} <button onClick={() => hapusAnggota(t.id, m)} title="Keluarkan dari tim" style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#991b1b' }}>×</button>
                      </span>
                    ))
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <select value={tambahKe[t.id] || ''} onChange={(e) => setTambahKe({ ...tambahKe, [t.id]: e.target.value })} style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid #aaa' }}>
                    <option value="">Tambah anggota…</option>
                    {(agenAktif || []).filter((a) => !t.anggota.includes(a)).map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                  <button onClick={() => tambahAnggota(t.id)} style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>Tambah</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
