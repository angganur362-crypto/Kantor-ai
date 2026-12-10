import { useCallback, useEffect, useState } from 'react';
import { BATAS_GILIRAN_BAWAAN, giliranTersisa } from '../lib/rapat';

export default function PanelChat({ agenAktif, daftarProyek }) {
  const [terbuka, setTerbuka] = useState(false);
  const [agenChat, setAgenChat] = useState('');
  const [riwayat, setRiwayat] = useState([]);
  const [isiPesan, setIsiPesan] = useState('');
  const [balasAI, setBalasAI] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [pesan, setPesan] = useState('');
  const [rapat, setRapat] = useState([]);
  const [rapatDipilih, setRapatDipilih] = useState(null);
  const [namaRapat, setNamaRapat] = useState('');
  const [topikRapat, setTopikRapat] = useState('');
  const [proyekRapat, setProyekRapat] = useState('');
  const [batasGiliran, setBatasGiliran] = useState(BATAS_GILIRAN_BAWAAN);
  const [pesertaDipilih, setPesertaDipilih] = useState([]);
  const [agenGiliran, setAgenGiliran] = useState('');
  const [isiGiliran, setIsiGiliran] = useState('');

  const muatRapat = useCallback(async () => {
    try {
      const res = await fetch('/api/rapat');
      if (res.ok) setRapat(await res.json());
    } catch {
      // Server belum siap.
    }
  }, []);

  useEffect(() => { muatRapat(); }, [muatRapat]);

  const muatChat = useCallback(async (agen) => {
    if (!agen) { setRiwayat([]); return; }
    try {
      const res = await fetch(`/api/chat/${encodeURIComponent(agen)}`);
      if (res.ok) setRiwayat(await res.json());
    } catch {
      setRiwayat([]);
    }
  }, []);

  useEffect(() => { muatChat(agenChat); }, [agenChat, muatChat]);

  const panggilApi = async (url, opsi) => {
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opsi });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.galat || ['Gagal']).join(', '));
    return data;
  };

  const kirimPesan = async () => {
    if (!agenChat || !isiPesan.trim()) return;
    setMengirim(true);
    setPesan('');
    try {
      const hasil = await panggilApi(`/api/chat/${encodeURIComponent(agenChat)}`, {
        method: 'POST',
        body: JSON.stringify({ isi: isiPesan, balasDenganAI: balasAI })
      });
      setIsiPesan('');
      if (hasil.catatan) setPesan(hasil.catatan);
      muatChat(agenChat);
    } catch (e) {
      setPesan(e.message);
    } finally {
      setMengirim(false);
    }
  };

  const buatRapat = async () => {
    setPesan('');
    try {
      const r = await panggilApi('/api/rapat', {
        method: 'POST',
        body: JSON.stringify({
          nama: namaRapat, peserta: pesertaDipilih, topik: topikRapat,
          proyekId: proyekRapat || null, batasGiliran: parseInt(batasGiliran, 10) || BATAS_GILIRAN_BAWAAN
        })
      });
      setNamaRapat(''); setTopikRapat(''); setProyekRapat(''); setPesertaDipilih([]);
      muatRapat();
      setRapatDipilih(r);
    } catch (e) {
      setPesan(e.message);
    }
  };

  const tambahGiliran = async () => {
    setPesan('');
    try {
      const hasil = await panggilApi(`/api/rapat/${rapatDipilih.id}/giliran`, {
        method: 'POST',
        body: JSON.stringify({ agen: agenGiliran, isi: isiGiliran })
      });
      setIsiGiliran('');
      setRapatDipilih(hasil.rapat);
      muatRapat();
      if (hasil.ditutupOtomatis) setPesan('Batas giliran tercapai — rapat ditutup otomatis dan notulen dibuat.');
    } catch (e) {
      setPesan(e.message);
    }
  };

  const selesaikanRapat = async () => {
    setPesan('');
    try {
      const r = await panggilApi(`/api/rapat/${rapatDipilih.id}/selesai`, { method: 'POST' });
      setRapatDipilih(r);
      muatRapat();
      setPesan(r.proyekId ? 'Rapat selesai; notulen tersimpan di folder proyek.' : 'Rapat selesai; notulen tersimpan di rapat ini.');
    } catch (e) {
      setPesan(e.message);
    }
  };

  const togglePeserta = (nama) => {
    setPesertaDipilih((p) => (p.includes(nama) ? p.filter((x) => x !== nama) : [...p, nama]));
  };

  return (
    <section style={{ borderTop: '1px solid #ddd', background: '#fff' }}>
      <button
        onClick={() => setTerbuka((t) => !t)}
        style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 600 }}
      >
        {terbuka ? '▾' : '▸'} Chat &amp; Rapat — {rapat.filter((r) => r.status === 'berjalan').length} rapat berjalan
      </button>
      {terbuka && (
        <div style={{ padding: '0 14px 14px', fontSize: 13 }}>
          {pesan && <p style={{ color: '#991b1b' }}>{pesan}</p>}

          <h3 style={{ margin: '6px 0' }}>Chat langsung</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <select value={agenChat} onChange={(e) => setAgenChat(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
              <option value="">Pilih agen…</option>
              {(agenAktif || []).map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <label style={{ alignSelf: 'center' }}>
              <input type="checkbox" checked={balasAI} onChange={(e) => setBalasAI(e.target.checked)} /> Balas dengan AI (router)
            </label>
          </div>
          {agenChat && (
            <>
              <div style={{ border: '1px solid #ddd', borderRadius: 8, padding: 10, maxHeight: 200, overflowY: 'auto', marginBottom: 8 }}>
                {riwayat.length === 0 ? (
                  <p style={{ color: '#666', margin: 0 }}>Belum ada pesan dengan {agenChat}.</p>
                ) : (
                  riwayat.map((m) => (
                    <p key={m.id} style={{ margin: '4px 0' }}>
                      <strong>{m.dari === 'Pemilik' ? 'Pemilik' : `${agenChat}${m.model ? ` (${m.model})` : ''}`}:</strong> {m.isi}
                      <span style={{ color: '#888', fontSize: 11 }}> · {new Date(m.waktu).toLocaleString('id-ID')}</span>
                    </p>
                  ))
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input value={isiPesan} onChange={(e) => setIsiPesan(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') kirimPesan(); }} placeholder={`Pesan untuk ${agenChat}…`} style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
                <button onClick={kirimPesan} disabled={mengirim} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>{mengirim ? 'Mengirim…' : 'Kirim'}</button>
              </div>
              <p style={{ color: '#666', margin: '6px 0 0' }}>Balasan agen hanya dari router AI (Fase 6). Tanpa provider, tidak ada balasan palsu — pesan tersimpan dan balasan menunggu.</p>
            </>
          )}

          <h3 style={{ margin: '16px 0 6px' }}>Ruang rapat</h3>
          <div style={{ border: '1px dashed #aaa', borderRadius: 8, padding: 10, marginBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <input value={namaRapat} onChange={(e) => setNamaRapat(e.target.value)} placeholder="Nama rapat" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
              <input value={topikRapat} onChange={(e) => setTopikRapat(e.target.value)} placeholder="Topik" style={{ flex: '1 1 160px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
              <label>Batas giliran <input type="number" min="2" max="50" value={batasGiliran} onChange={(e) => setBatasGiliran(e.target.value)} style={{ width: 60, padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} /></label>
              <select value={proyekRapat} onChange={(e) => setProyekRapat(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
                <option value="">Tanpa proyek (notulen di rapat)</option>
                {(daftarProyek || []).map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {(agenAktif || []).map((a) => (
                <button key={a} onClick={() => togglePeserta(a)} aria-pressed={pesertaDipilih.includes(a)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #888', background: pesertaDipilih.includes(a) ? '#1f6feb' : '#fff', color: pesertaDipilih.includes(a) ? '#fff' : '#222', cursor: 'pointer' }}>{a}</button>
              ))}
            </div>
            <button onClick={buatRapat} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Buat Rapat</button>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rapat.map((r) => (
              <li key={r.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <button onClick={() => setRapatDipilih(r)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, textAlign: 'left', padding: 0 }}>
                    {r.nama} {rapatDipilih?.id === r.id ? '▾' : '▸'}
                  </button>
                  <span style={{ color: '#555' }}>{r.status} · Giliran {r.giliran.length}/{r.batasGiliran} · Peserta: {r.peserta.join(', ')}</span>
                </div>
                {rapatDipilih?.id === r.id && (
                  <div style={{ marginTop: 8 }}>
                    {r.giliran.map((g, i) => (
                      <p key={`${g.waktu}-${i}`} style={{ margin: '4px 0' }}><strong>{g.agen}:</strong> {g.isi}</p>
                    ))}
                    {r.status === 'berjalan' ? (
                      <>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                          <select value={agenGiliran} onChange={(e) => setAgenGiliran(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
                            <option value="">Siapa bicara…</option>
                            {r.peserta.map((p) => <option key={p} value={p}>{p}</option>)}
                          </select>
                          <input value={isiGiliran} onChange={(e) => setIsiGiliran(e.target.value)} placeholder="Isi giliran…" style={{ flex: '1 1 160px', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
                          <button onClick={tambahGiliran} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Tambah Giliran ({giliranTersisa(r)} tersisa)</button>
                          <button onClick={selesaikanRapat} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>Selesaikan Rapat</button>
                        </div>
                      </>
                    ) : (
                      <div style={{ marginTop: 8 }}>
                        <p style={{ color: '#166534' }}>Rapat selesai{r.proyekId ? ' — notulen tersimpan di folder proyek.' : '.'}</p>
                        {r.notulen && <pre style={{ whiteSpace: 'pre-wrap', background: '#f3f4f6', padding: 10, borderRadius: 8, fontSize: 12 }}>{r.notulen}</pre>}
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {rapat.length === 0 && <p style={{ color: '#666' }}>Belum ada rapat.</p>}
        </div>
      )}
    </section>
  );
}
