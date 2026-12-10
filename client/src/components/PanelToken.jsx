import { useCallback, useEffect, useState } from 'react';
import { SUMBER_METER, formatToken } from '../lib/token';

export default function PanelToken() {
  const [terbuka, setTerbuka] = useState(false);
  const [meter, setMeter] = useState(null);
  const [ringkasan, setRingkasan] = useState(null);
  const [batasHarian, setBatasHarian] = useState('');
  const [batasBulanan, setBatasBulanan] = useState('');
  const [pesan, setPesan] = useState('');

  const muat = useCallback(async () => {
    try {
      const [m, r] = await Promise.all([
        fetch('/api/token').then((x) => (x.ok ? x.json() : null)),
        fetch('/api/ringkasan').then((x) => (x.ok ? x.json() : null))
      ]);
      if (m) {
        setMeter(m);
        setBatasHarian(String(m.batasHarian || ''));
        setBatasBulanan(String(m.batasBulanan || ''));
      }
      if (r) setRingkasan(r);
    } catch {
      // Server belum siap; panel menunggu muat berikutnya.
    }
  }, []);

  useEffect(() => {
    muat();
    const timer = setInterval(muat, 30000);
    return () => clearInterval(timer);
  }, [muat]);

  const simpanBatas = async () => {
    setPesan('');
    try {
      const res = await fetch('/api/token/batas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batasHarian: batasHarian === '' ? 0 : parseInt(batasHarian, 10),
          batasBulanan: batasBulanan === '' ? 0 : parseInt(batasBulanan, 10)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data.galat || ['Gagal']).join(', '));
      setMeter(data);
      setPesan('Batas tersimpan.');
    } catch (e) {
      setPesan(e.message);
    }
  };

  const persenHarian = meter && meter.batasHarian > 0 ? Math.min(100, Math.round((meter.harian / meter.batasHarian) * 100)) : null;

  return (
    <section style={{ borderTop: '1px solid #ddd', background: '#fff' }}>
      <button
        onClick={() => setTerbuka((t) => !t)}
        style={{ width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 600 }}
      >
        {terbuka ? '▾' : '▸'} Token &amp; Kemajuan — {ringkasan ? `${ringkasan.selesai}/${ringkasan.total} tugas selesai` : 'memuat…'}
      </button>
      {terbuka && (
        <div style={{ padding: '0 14px 14px', fontSize: 13 }}>
          <h3 style={{ margin: '6px 0' }}>Meter token</h3>
          {meter ? (
            <>
              <p style={{ margin: '4px 0' }}>
                Sumber: <strong>{SUMBER_METER[meter.sumber] || meter.sumber}</strong>
                {meter.sumber === 'belum-ada' && ' — belum ada provider terhubung (Fase 6), jadi belum ada pemakaian yang tercatat.'}
              </p>
              <p style={{ margin: '4px 0' }}>
                Total: <strong>{formatToken(meter.total)} token</strong> · Hari ini: <strong>{formatToken(meter.harian)}</strong> · Bulan ini: <strong>{formatToken(meter.bulanan)}</strong>
              </p>
              {persenHarian !== null && (
                <div style={{ background: '#e5e7eb', borderRadius: 8, height: 12, overflow: 'hidden', margin: '6px 0' }}>
                  <div style={{ width: `${persenHarian}%`, height: '100%', background: persenHarian >= 100 ? '#991b1b' : '#1f6feb' }} />
                </div>
              )}
              <p style={{ margin: '4px 0', color: '#555' }}>
                Batas harian: {meter.batasHarian > 0 ? `${formatToken(meter.batasHarian)} (sisa ${formatToken(meter.sisaHarian)})` : 'tidak dibatasi'} · Batas bulanan: {meter.batasBulanan > 0 ? `${formatToken(meter.batasBulanan)} (sisa ${formatToken(meter.sisaBulanan)})` : 'tidak dibatasi'}
              </p>
              {Object.keys(meter.perAgen).length > 0 && (
                <p style={{ margin: '4px 0', color: '#555' }}>
                  Per agen: {Object.entries(meter.perAgen).map(([nama, n]) => `${nama} ${formatToken(n)}`).join(', ')}
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
                <label>Batas harian <input type="number" min="0" value={batasHarian} onChange={(e) => setBatasHarian(e.target.value)} placeholder="0 = tanpa batas" style={{ width: 110, padding: '6px 8px', borderRadius: 8, border: '1px solid #aaa' }} /></label>
                <label>Batas bulanan <input type="number" min="0" value={batasBulanan} onChange={(e) => setBatasBulanan(e.target.value)} placeholder="0 = tanpa batas" style={{ width: 110, padding: '6px 8px', borderRadius: 8, border: '1px solid #aaa' }} /></label>
                <button onClick={simpanBatas} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Simpan Batas</button>
              </div>
              {pesan && <p style={{ color: '#991b1b' }}>{pesan}</p>}
            </>
          ) : (
            <p style={{ color: '#666' }}>Memuat meter token…</p>
          )}

          <h3 style={{ margin: '16px 0 6px' }}>Ringkasan kemajuan (data nyata)</h3>
          {ringkasan ? (
            <>
              <p style={{ margin: '4px 0' }}>
                Total {ringkasan.total} tugas · Selesai {ringkasan.selesai} · Berjalan {ringkasan.berjalan} · Antre {ringkasan.antre} · Gagal {ringkasan.gagal} · Selesai hari ini {ringkasan.selesaiHariIni}
              </p>
              <div style={{ background: '#e5e7eb', borderRadius: 8, height: 12, overflow: 'hidden', margin: '6px 0' }}>
                <div style={{ width: `${ringkasan.tingkatSelesai}%`, height: '100%', background: '#166534' }} />
              </div>
              <p style={{ margin: '4px 0' }}>Tingkat selesai: <strong>{ringkasan.tingkatSelesai}%</strong> ({ringkasan.selesai} dari {ringkasan.total} tugas)</p>
              {Object.keys(ringkasan.perAgen).length > 0 && (
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {Object.entries(ringkasan.perAgen).map(([nama, p]) => (
                    <li key={nama}>{nama}: {p.selesai}/{p.total} selesai{p.berjalan > 0 ? `, ${p.berjalan} berjalan` : ''}</li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p style={{ color: '#666' }}>Memuat ringkasan…</p>
          )}
        </div>
      )}
    </section>
  );
}
