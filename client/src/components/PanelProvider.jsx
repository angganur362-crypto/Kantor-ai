import { useCallback, useEffect, useState } from 'react';

export default function PanelProvider({ agenAktif }) {
  const [terbuka, setTerbuka] = useState(false);
  const [provider, setProvider] = useState([]);
  const [router, setRouter] = useState({ urutan: [] });
  const [log, setLog] = useState([]);
  const [filterLog, setFilterLog] = useState('');
  const [pesan, setPesan] = useState('');
  const [nama, setNama] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [kunci, setKunci] = useState('');
  const [ujiProvider, setUjiProvider] = useState({});
  const [tambahProviderId, setTambahProviderId] = useState('');
  const [tambahModel, setTambahModel] = useState('');
  const [prompt, setPrompt] = useState('');
  const [agenUji, setAgenUji] = useState('');
  const [hasilUji, setHasilUji] = useState(null);
  const [menjalankan, setMenjalankan] = useState(false);

  const muat = useCallback(async () => {
    try {
      const [p, r, l] = await Promise.all([
        fetch('/api/provider').then((x) => (x.ok ? x.json() : [])),
        fetch('/api/router').then((x) => (x.ok ? x.json() : { urutan: [] })),
        fetch('/api/log?limit=50').then((x) => (x.ok ? x.json() : []))
      ]);
      setProvider(p);
      setRouter(r);
      setLog(l);
    } catch {
      // Server belum siap; panel menunggu muat berikutnya.
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const panggilApi = async (url, opsi) => {
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opsi });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.galat || ['Gagal']).join(', '));
    return data;
  };

  const tambah = async () => {
    setPesan('');
    try {
      await panggilApi('/api/provider', { method: 'POST', body: JSON.stringify({ nama, baseUrl, model, kunci }) });
      setNama(''); setBaseUrl(''); setModel(''); setKunci('');
      muat();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const hapus = async (id, namaP) => {
    if (!window.confirm(`Hapus provider "${namaP}"? Urutan router yang memakainya ikut terhapus.`)) return;
    try {
      await panggilApi(`/api/provider/${id}`, { method: 'DELETE' });
      muat();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const uji = async (id) => {
    setUjiProvider((u) => ({ ...u, [id]: 'menguji…' }));
    try {
      const hasil = await panggilApi(`/api/provider/${id}/uji`, { method: 'POST' });
      setUjiProvider((u) => ({ ...u, [id]: hasil.ok ? `Terhubung (HTTP ${hasil.status})` : `Gagal: ${hasil.pesan || 'tidak terhubung'}` }));
      muat();
    } catch (e) {
      setUjiProvider((u) => ({ ...u, [id]: `Gagal: ${e.message}` }));
    }
  };

  const simpanRouter = async (urutanBaru) => {
    setPesan('');
    try {
      const hasil = await panggilApi('/api/router', { method: 'POST', body: JSON.stringify({ urutan: urutanBaru }) });
      setRouter(hasil);
      muat();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const geser = (idx, arah) => {
    const urutan = [...router.urutan];
    const tujuan = idx + arah;
    if (tujuan < 0 || tujuan >= urutan.length) return;
    [urutan[idx], urutan[tujuan]] = [urutan[tujuan], urutan[idx]];
    simpanRouter(urutan);
  };

  const tambahEntri = () => {
    if (!tambahProviderId || !tambahModel.trim()) return;
    simpanRouter([...router.urutan, { providerId: tambahProviderId, model: tambahModel.trim() }]);
    setTambahModel('');
  };

  const jalankanUji = async () => {
    setMenjalankan(true);
    setHasilUji(null);
    setPesan('');
    try {
      const hasil = await panggilApi('/api/router/uji', {
        method: 'POST',
        body: JSON.stringify({ prompt, agen: agenUji || null })
      });
      setHasilUji(hasil);
      muat();
    } catch (e) {
      setHasilUji({ galat: e.message });
    } finally {
      setMenjalankan(false);
    }
  };

  const namaProvider = (id) => provider.find((p) => p.id === id)?.nama || id;

  return (
    <section style={{ borderTop: '1px solid #ddd', background: '#fff' }}>
      <button
        onClick={() => setTerbuka((t) => !t)}
        style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 600 }}
      >
        {terbuka ? '▾' : '▸'} Provider AI &amp; Router — {provider.length} provider · {router.urutan.length} entri router
      </button>
      {terbuka && (
        <div style={{ padding: '0 14px 14px', fontSize: 13 }}>
          {pesan && <p style={{ color: '#991b1b' }}>{pesan}</p>}
          <p style={{ color: '#666', margin: '6px 0' }}>
            Sign in with ChatGPT plan: diizinkan pemilik, tetapi cara resmi tertulis belum disampaikan — jadi belum ada alur sign-in ChatGPT di sini. Provider di bawah diisi pemilik sendiri (OpenAI-compatible).
          </p>

          <h3 style={{ margin: '6px 0' }}>Provider AI</h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {provider.map((p) => (
              <li key={p.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{p.nama}</strong>
                  <span style={{ color: '#555' }}>{p.baseUrl} · Model: {p.model.join(', ')} · Kunci: {p.kunciTersamar}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                  <button onClick={() => uji(p.id)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #1f6feb', background: '#fff', color: '#1f6feb', cursor: 'pointer' }}>Uji Koneksi</button>
                  <button onClick={() => hapus(p.id, p.nama)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #991b1b', background: '#fff', color: '#991b1b', cursor: 'pointer' }}>Hapus</button>
                  {ujiProvider[p.id] && <span style={{ alignSelf: 'center' }}>{ujiProvider[p.id]}</span>}
                </div>
              </li>
            ))}
          </ul>
          {provider.length === 0 && <p style={{ color: '#666' }}>Belum ada provider. Tambahkan provider OpenAI-compatible di bawah.</p>}
          <div style={{ border: '1px dashed #aaa', borderRadius: 8, padding: 10, marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama provider" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="Base URL (mis. https://api.contoh.com)" style={{ flex: '1 1 220px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="Nama model (diisi pemilik)" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
              <input type="password" value={kunci} onChange={(e) => setKunci(e.target.value)} placeholder="Kunci API" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
              <button onClick={tambah} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Tambah Provider</button>
            </div>
            <p style={{ color: '#666', margin: '8px 0 0' }}>Kunci disimpan terenkripsi di server lokal dan hanya tampil 4 karakter terakhir.</p>
          </div>

          <h3 style={{ margin: '6px 0' }}>Urutan router (fallback)</h3>
          <p style={{ color: '#666', margin: '0 0 8px' }}>Dicoba dari atas ke bawah. Pindah otomatis saat gagal, kena batas (429), atau tidak merespons.</p>
          <ol style={{ margin: '0 0 8px', paddingLeft: 20 }}>
            {router.urutan.map((e, idx) => (
              <li key={`${e.providerId}-${e.model}-${idx}`} style={{ marginBottom: 6 }}>
                {namaProvider(e.providerId)} / <strong>{e.model}</strong>
                {' '}
                <button onClick={() => geser(idx, -1)} disabled={idx === 0} style={{ padding: '2px 8px', borderRadius: 6, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>↑</button>
                {' '}
                <button onClick={() => geser(idx, 1)} disabled={idx === router.urutan.length - 1} style={{ padding: '2px 8px', borderRadius: 6, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>↓</button>
                {' '}
                <button onClick={() => simpanRouter(router.urutan.filter((_, i) => i !== idx))} style={{ padding: '2px 8px', borderRadius: 6, border: '1px solid #991b1b', background: '#fff', color: '#991b1b', cursor: 'pointer' }}>Hapus</button>
              </li>
            ))}
          </ol>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <select value={tambahProviderId} onChange={(e) => setTambahProviderId(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
              <option value="">Pilih provider…</option>
              {provider.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
            </select>
            <input value={tambahModel} onChange={(e) => setTambahModel(e.target.value)} placeholder="Nama model" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
            <button onClick={tambahEntri} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Tambah ke Router</button>
          </div>

          <h3 style={{ margin: '6px 0' }}>Uji router</h3>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} placeholder="Tulis prompt untuk diuji lewat router…" style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
            <select value={agenUji} onChange={(e) => setAgenUji(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
              <option value="">Tanpa pencatatan token</option>
              {(agenAktif || []).map((a) => <option key={a} value={a}>Catat token ke {a}</option>)}
            </select>
            <button onClick={jalankanUji} disabled={menjalankan || !prompt.trim()} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>
              {menjalankan ? 'Menjalankan…' : 'Jalankan via Router'}
            </button>
          </div>
          {hasilUji && (
            <div style={{ border: '1px solid #ddd', borderRadius: 8, padding: 10, marginTop: 10 }}>
              {hasilUji.galat ? (
                <p style={{ color: '#991b1b', margin: 0 }}>Gagal: {hasilUji.galat}</p>
              ) : (
                <>
                  <p style={{ margin: '0 0 6px' }}>Dijawab oleh: <strong>{hasilUji.provider} / {hasilUji.model}</strong>{hasilUji.token ? ` · ${hasilUji.token} token (${hasilUji.sumberToken === 'provider' ? 'data provider' : 'tidak dilaporkan provider'})` : ''}</p>
                  <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{hasilUji.jawaban}</p>
                </>
              )}
              {hasilUji.percobaan && hasilUji.percobaan.length > 0 && (
                <p style={{ color: '#555', margin: '8px 0 0' }}>
                  Percobaan: {hasilUji.percobaan.map((c) => `${c.model} (${c.hasil})`).join(' → ')}
                </p>
              )}
            </div>
          )}

          <h3 style={{ margin: '16px 0 6px' }}>Log aktivitas</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <select value={filterLog} onChange={(e) => { setFilterLog(e.target.value); fetch(`/api/log?limit=50${e.target.value ? `&jenis=${e.target.value}` : ''}`).then((x) => (x.ok ? x.json() : [])).then(setLog).catch(() => {}); }} style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid #aaa' }}>
              <option value="">Semua jenis</option>
              <option value="router">Router</option>
              <option value="provider">Provider</option>
            </select>
            <a href="/api/log/ekspor" download style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', color: '#222', textDecoration: 'none' }}>Ekspor Log (.json)</a>
            <button onClick={muat} style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>Muat Ulang</button>
          </div>
          {log.length === 0 ? (
            <p style={{ color: '#666' }}>Belum ada log.</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 220, overflowY: 'auto' }}>
              {[...log].reverse().map((e, i) => (
                <li key={`${e.waktu}-${i}`} style={{ borderBottom: '1px solid #eee', padding: '4px 0' }}>
                  <span style={{ color: '#666' }}>{new Date(e.waktu).toLocaleString('id-ID')}</span> · <strong>{e.jenis}</strong>{e.agen ? ` · ${e.agen}` : ''} · {e.detail}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
