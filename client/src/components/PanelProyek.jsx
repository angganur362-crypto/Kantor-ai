import { useCallback, useEffect, useState } from 'react';
import { TAHAP_PROYEK } from '../lib/proyek';

export default function PanelProyek({ agenAktif }) {
  const [terbuka, setTerbuka] = useState(false);
  const [daftar, setDaftar] = useState([]);
  const [dipilih, setDipilih] = useState(null);
  const [berkas, setBerkas] = useState([]);
  const [nama, setNama] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [agen, setAgen] = useState('');
  const [tahapBaru, setTahapBaru] = useState('01-ide');
  const [namaBerkas, setNamaBerkas] = useState('');
  const [isiBerkas, setIsiBerkas] = useState('');
  const [pesan, setPesan] = useState('');

  const muat = useCallback(async () => {
    try {
      const res = await fetch('/api/proyek');
      if (res.ok) setDaftar(await res.json());
    } catch {
      // Server belum siap.
    }
  }, []);

  useEffect(() => { muat(); }, [muat]);

  const muatBerkas = useCallback(async (id) => {
    try {
      const res = await fetch(`/api/proyek/${id}/berkas`);
      if (res.ok) setBerkas(await res.json());
    } catch {
      setBerkas([]);
    }
  }, []);

  const pilihProyek = (p) => {
    setDipilih(p);
    muatBerkas(p.id);
  };

  const panggilApi = async (url, opsi) => {
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opsi });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.galat || ['Gagal']).join(', '));
    return data;
  };

  const buatProyek = async () => {
    setPesan('');
    try {
      const p = await panggilApi('/api/proyek', { method: 'POST', body: JSON.stringify({ nama, deskripsi, agen: agen || null }) });
      setNama(''); setDeskripsi(''); setAgen('');
      muat();
      pilihProyek(p);
    } catch (e) {
      setPesan(e.message);
    }
  };

  const hapusProyek = async (p) => {
    if (!window.confirm(`Hapus proyek "${p.nama}" beserta semua berkasnya?`)) return;
    try {
      await panggilApi(`/api/proyek/${p.id}`, { method: 'DELETE' });
      if (dipilih?.id === p.id) { setDipilih(null); setBerkas([]); }
      muat();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const simpanBerkas = async (timpa = false) => {
    setPesan('');
    try {
      await panggilApi(`/api/proyek/${dipilih.id}/berkas`, {
        method: 'POST',
        body: JSON.stringify({ tahap: tahapBaru, nama: namaBerkas, isi: isiBerkas, timpa })
      });
      setNamaBerkas(''); setIsiBerkas('');
      muatBerkas(dipilih.id);
    } catch (e) {
      if (e.message.includes('sudah ada') && !timpa) {
        if (window.confirm('Berkas sudah ada. Timpa isinya?')) simpanBerkas(true);
        return;
      }
      setPesan(e.message);
    }
  };

  return (
    <section style={{ borderTop: '1px solid #ddd', background: '#fff' }}>
      <button
        onClick={() => setTerbuka((t) => !t)}
        style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 600 }}
      >
        {terbuka ? '▾' : '▸'} Proyek Konten — {daftar.length} proyek animasi viral
      </button>
      {terbuka && (
        <div style={{ padding: '0 14px 14px', fontSize: 13 }}>
          {pesan && <p style={{ color: '#991b1b' }}>{pesan}</p>}
          <p style={{ color: '#666', margin: '6px 0' }}>Proyek animasi viral per episode. Folder output dibuat otomatis dengan 6 tahap (Ide → Naskah → Storyboard → Animasi → Edit → Publikasi). Berkas hanya .txt/.md dan tidak ditimpa tanpa konfirmasi.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama proyek (mis. Kuntilanak Ngonten Ep 1)" style={{ flex: '1 1 200px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
            <input value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="Deskripsi singkat" style={{ flex: '1 1 200px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
            <select value={agen} onChange={(e) => setAgen(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
              <option value="">Penanggung jawab…</option>
              {(agenAktif || []).map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <button onClick={buatProyek} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Buat Proyek</button>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {daftar.map((p) => (
              <li key={p.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <button onClick={() => pilihProyek(p)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, textAlign: 'left', padding: 0 }}>
                    {p.nama} {dipilih?.id === p.id ? '▾' : '▸'}
                  </button>
                  <span style={{ color: '#555' }}>{p.jenis} · {p.agen || 'tanpa penanggung jawab'} · {p.status}</span>
                </div>
                {p.deskripsi && <p style={{ color: '#555', margin: '4px 0 0' }}>{p.deskripsi}</p>}
                <button onClick={() => hapusProyek(p)} style={{ marginTop: 6, padding: '4px 10px', borderRadius: 8, border: '1px solid #991b1b', background: '#fff', color: '#991b1b', cursor: 'pointer' }}>Hapus Proyek</button>
                {dipilih?.id === p.id && (
                  <div style={{ marginTop: 10 }}>
                    <h4 style={{ margin: '6px 0' }}>Berkas per tahap</h4>
                    {TAHAP_PROYEK.map((t) => {
                      const isi = berkas.filter((b) => b.tahap === t.id);
                      return (
                        <p key={t.id} style={{ margin: '4px 0' }}>
                          <strong>{t.id} {t.nama}:</strong> {isi.length === 0 ? '—' : isi.map((b) => `${b.nama} (${b.ukuran} B)`).join(', ')}
                        </p>
                      );
                    })}
                    <div style={{ border: '1px dashed #aaa', borderRadius: 8, padding: 10, marginTop: 8 }}>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <select value={tahapBaru} onChange={(e) => setTahapBaru(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
                          {TAHAP_PROYEK.map((t) => <option key={t.id} value={t.id}>{t.id} {t.nama}</option>)}
                        </select>
                        <input value={namaBerkas} onChange={(e) => setNamaBerkas(e.target.value)} placeholder="nama-berkas.md" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
                        <button onClick={() => simpanBerkas(false)} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Simpan Berkas</button>
                      </div>
                      <textarea value={isiBerkas} onChange={(e) => setIsiBerkas(e.target.value)} rows={4} placeholder="Isi berkas…" style={{ width: '100%', marginTop: 8, padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {daftar.length === 0 && <p style={{ color: '#666' }}>Belum ada proyek. Buat proyek animasi viral pertama di atas.</p>}
        </div>
      )}
    </section>
  );
}
