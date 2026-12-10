import { useState } from 'react';
import { MODEL_RAMBUT, PERAN, WARNA_SERAGAM } from '../lib/agen';

// Pratinjau langsung (2D) kustomisasi agen. Model 3D di scene berasal dari Blender
// (Tahap 5) sehingga kustomisasi tersimpan per agen, bukan mengubah model 3D.
function PratinjauChibi({ k }) {
  const kulit = k.gender === 'perempuan' ? '#f2d5c0' : '#a07850';
  const rambut = k.modelRambut === 'panjang-pirang' ? '#1a1a1a' : '#1a1a1a';
  const pirang = k.modelRambut === 'panjang-pirang';
  const panjang = k.modelRambut === 'panjang' || pirang;
  return (
    <svg width="120" height="150" viewBox="0 0 120 150" role="img" aria-label="Pratinjau karakter">
      <rect x="0" y="0" width="120" height="150" rx="10" fill="#eef2f7" />
      {/* badan: seragam */}
      <rect x="35" y="88" width="50" height="52" rx="8" fill={k.warnaSeragam} />
      <rect x="52" y="88" width="16" height="52" fill="#ffffff" />
      {k.gender === 'laki-laki' && <polygon points="60,92 66,92 60,118 54,92" fill="#b91c1c" />}
      {/* kepala */}
      <circle cx="60" cy="55" r="26" fill={kulit} />
      {/* rambut */}
      {!k.hijab && (
        <>
          <path d="M34,55 a26,26 0 0,1 52,0 l0,-6 a26,20 0 0,0 -52,0 z" fill={rambut} />
          {panjang && <rect x="30" y="55" width="8" height="34" rx="4" fill={rambut} />}
          {panjang && <rect x="82" y="55" width="8" height="34" rx="4" fill={rambut} />}
          {pirang && <circle cx="34" cy="62" r="4" fill="#d9b36c" />}
          {pirang && <circle cx="86" cy="62" r="4" fill="#d9b36c" />}
          {k.modelRambut === 'ikal' && <circle cx="60" cy="26" r="8" fill={rambut} />}
          {k.modelRambut === 'ikal' && <circle cx="40" cy="34" r="7" fill={rambut} />}
          {k.modelRambut === 'ikal' && <circle cx="80" cy="34" r="7" fill={rambut} />}
        </>
      )}
      {/* hijab / peci */}
      {k.hijab && <path d="M30,60 a30,30 0 0,1 60,0 l0,34 a30,12 0 0,1 -60,0 z" fill={k.warnaSeragam} opacity="0.95" />}
      {k.hijab && <circle cx="60" cy="58" r="20" fill={kulit} />}
      {!k.hijab && k.peci && <path d="M38,42 a22,14 0 0,1 44,0 l0,-4 a22,10 0 0,0 -44,0 z" fill="#111827" />}
      {/* mata */}
      <circle cx="50" cy="56" r="3" fill="#111" />
      <circle cx="70" cy="56" r="3" fill="#111" />
    </svg>
  );
}

export default function PanelAgen({ data, tim, onBerubah }) {
  const [terbuka, setTerbuka] = useState(false);
  const [dipilih, setDipilih] = useState(null);
  const [pesan, setPesan] = useState('');
  const [slotBaru, setSlotBaru] = useState('');
  const [namaBaru, setNamaBaru] = useState('');
  const [peranBaru, setPeranBaru] = useState('Staff / Admin');
  const [kustom, setKustom] = useState(null);
  const [skillJudul, setSkillJudul] = useState('');
  const [skillIsi, setSkillIsi] = useState('');
  const [editSkill, setEditSkill] = useState(null);
  const [editJudul, setEditJudul] = useState('');
  const [editIsi, setEditIsi] = useState('');

  const agen = data?.agen || [];
  const aktif = agen.filter((a) => a.aktif);
  const cadangan = agen.filter((a) => !a.aktif);
  const agenDipilih = dipilih ? agen.find((a) => a.nama === dipilih) : null;

  const panggilApi = async (url, opsi) => {
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opsi });
    const dataRes = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((dataRes.galat || ['Gagal']).join(', '));
    return dataRes;
  };

  const pilihAgen = (nama) => {
    const a = agen.find((x) => x.nama === nama);
    setDipilih(nama);
    setKustom(a ? { ...a.kustomisasi } : null);
    setEditSkill(null);
  };

  const simpanKustom = async () => {
    setPesan('');
    try {
      await panggilApi(`/api/agen/${encodeURIComponent(dipilih)}`, { method: 'PATCH', body: JSON.stringify({ kustomisasi: kustom }) });
      onBerubah();
      setPesan('Kustomisasi tersimpan.');
    } catch (e) {
      setPesan(e.message);
    }
  };

  const nonaktifkan = async (nama) => {
    if (!window.confirm(`Nonaktifkan agen "${nama}"? Tugas antre-nya tetap ada, tapi tidak bisa diberi tugas baru.`)) return;
    setPesan('');
    try {
      await panggilApi(`/api/agen/${encodeURIComponent(nama)}/nonaktifkan`, { method: 'POST' });
      if (dipilih === nama) setDipilih(null);
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const aktifkan = async () => {
    setPesan('');
    try {
      await panggilApi('/api/agen/aktifkan', { method: 'POST', body: JSON.stringify({ slot: slotBaru, nama: namaBaru, peran: peranBaru }) });
      setNamaBaru('');
      setSlotBaru('');
      onBerubah();
      setPesan('Agen diaktifkan.');
    } catch (e) {
      setPesan(e.message);
    }
  };

  const tambahSkill = async () => {
    setPesan('');
    try {
      await panggilApi(`/api/agen/${encodeURIComponent(dipilih)}/skill`, { method: 'POST', body: JSON.stringify({ judul: skillJudul, isi: skillIsi }) });
      setSkillJudul('');
      setSkillIsi('');
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const unggahSkill = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.txt$|\.md$/i.test(file.name)) {
      setPesan('Hanya berkas .txt atau .md.');
      return;
    }
    const baca = new FileReader();
    baca.onload = () => {
      setSkillIsi(String(baca.result || ''));
      if (!skillJudul) setSkillJudul(file.name.replace(/\.(txt|md)$/i, ''));
    };
    baca.readAsText(file);
  };

  const ubahSkill = async (id, perubahan) => {
    setPesan('');
    try {
      await panggilApi(`/api/agen/${encodeURIComponent(dipilih)}/skill/${id}`, { method: 'PATCH', body: JSON.stringify(perubahan) });
      setEditSkill(null);
      onBerubah();
    } catch (e) {
      setPesan(e.message);
    }
  };

  const hapusSkill = async (id, judul) => {
    if (!window.confirm(`Hapus skill "${judul}"?`)) return;
    try {
      await panggilApi(`/api/agen/${encodeURIComponent(dipilih)}/skill/${id}`, { method: 'DELETE' });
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
        {terbuka ? '▾' : '▸'} Agen — {aktif.length} aktif / {agen.length} slot (maks 12)
      </button>
      {terbuka && (
        <div style={{ padding: '0 14px 14px', fontSize: 13 }}>
          {pesan && <p style={{ color: '#991b1b' }}>{pesan}</p>}

          <h3 style={{ margin: '6px 0' }}>Agen aktif</h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {aktif.map((a) => (
              <li key={a.nama} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{a.nama}</strong>
                  <span>{a.peran}</span>
                </div>
                <div style={{ color: '#555', marginTop: 4 }}>
                  Tim: {(tim || []).filter((t) => t.anggota.includes(a.nama)).map((t) => t.nama).join(', ') || '—'} · Skill: {a.skill.filter((s) => s.aktif).length} aktif / {a.skill.length}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button onClick={() => pilihAgen(a.nama)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #1f6feb', background: dipenuhi(a.nama) ? '#1f6feb' : '#fff', color: dipenuhi(a.nama) ? '#fff' : '#1f6feb', cursor: 'pointer' }}>Kelola</button>
                  <button onClick={() => nonaktifkan(a.nama)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #991b1b', background: '#fff', color: '#991b1b', cursor: 'pointer' }}>Nonaktifkan</button>
                </div>
              </li>
            ))}
          </ul>

          {cadangan.length > 0 && (
            <div style={{ border: '1px dashed #aaa', borderRadius: 8, padding: 10, marginBottom: 12 }}>
              <strong>Tambah agen dari slot cadangan</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <select value={slotBaru} onChange={(e) => setSlotBaru(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
                  <option value="">Pilih slot…</option>
                  {cadangan.map((c) => <option key={c.slot} value={c.slot}>{c.slot}</option>)}
                </select>
                <input value={namaBaru} onChange={(e) => setNamaBaru(e.target.value)} placeholder="Nama agen baru" style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
                <select value={peranBaru} onChange={(e) => setPeranBaru(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }}>
                  {PERAN.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <button onClick={aktifkan} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Aktifkan Agen</button>
              </div>
            </div>
          )}

          {agenDipilih && kustom && (
            <div style={{ borderTop: '1px solid #ddd', paddingTop: 10 }}>
              <h3 style={{ margin: '6px 0' }}>Kelola: {agenDipilih.nama} ({agenDipilih.peran})</h3>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <div>
                  <PratinjauChibi k={kustom} />
                  <p style={{ color: '#666', margin: '6px 0 0', fontSize: 12 }}>Pratinjau langsung (2D). Model 3D di scene tetap dari Blender.</p>
                </div>
                <div style={{ flex: '1 1 220px' }}>
                  <label style={{ display: 'block', marginBottom: 8 }}>
                    Warna seragam:{' '}
                    <input type="color" value={kustom.warnaSeragam} onChange={(e) => setKustom({ ...kustom, warnaSeragam: e.target.value })} />
                    {' '}
                    {WARNA_SERAGAM.map((w) => (
                      <button key={w.kode} onClick={() => setKustom({ ...kustom, warnaSeragam: w.kode })} title={w.nama} style={{ width: 22, height: 22, borderRadius: '50%', background: w.kode, border: kustom.warnaSeragam === w.kode ? '2px solid #000' : '1px solid #999', marginLeft: 4, cursor: 'pointer' }} />
                    ))}
                  </label>
                  <label style={{ display: 'block', marginBottom: 8 }}>
                    Gender:{' '}
                    <select value={kustom.gender} onChange={(e) => setKustom({ ...kustom, gender: e.target.value })}>
                      <option value="laki-laki">Laki-laki</option>
                      <option value="perempuan">Perempuan</option>
                    </select>
                  </label>
                  <label style={{ display: 'block', marginBottom: 8 }}>
                    Model rambut:{' '}
                    <select value={kustom.modelRambut} onChange={(e) => setKustom({ ...kustom, modelRambut: e.target.value })}>
                      {MODEL_RAMBUT.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                  <label style={{ display: 'block', marginBottom: 8 }}>
                    <input type="checkbox" checked={kustom.hijab} onChange={(e) => setKustom({ ...kustom, hijab: e.target.checked })} /> Hijab
                  </label>
                  <label style={{ display: 'block', marginBottom: 8 }}>
                    <input type="checkbox" checked={kustom.peci} onChange={(e) => setKustom({ ...kustom, peci: e.target.checked })} /> Peci
                  </label>
                  <button onClick={simpanKustom} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Simpan Kustomisasi</button>
                </div>
              </div>

              <h3 style={{ margin: '16px 0 6px' }}>Skill — {agenDipilih.nama}</h3>
              <p style={{ color: '#666', margin: '0 0 8px' }}>Skill hanya data teks (instruksi), tidak pernah dijalankan sebagai kode. Rapikan dengan AI tersedia setelah provider terhubung (Fase 6).</p>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {agenDipilih.skill.map((s) => (
                  <li key={s.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                    {editSkill === s.id ? (
                      <div>
                        <input value={editJudul} onChange={(e) => setEditJudul(e.target.value)} style={{ width: '100%', padding: '6px 8px', borderRadius: 8, border: '1px solid #aaa', marginBottom: 6 }} />
                        <textarea value={editIsi} onChange={(e) => setEditIsi(e.target.value)} rows={3} style={{ width: '100%', padding: '6px 8px', borderRadius: 8, border: '1px solid #aaa' }} />
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <button onClick={() => ubahSkill(s.id, { judul: editJudul, isi: editIsi })} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #166534', background: '#166534', color: '#fff', cursor: 'pointer' }}>Simpan</button>
                          <button onClick={() => setEditSkill(null)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>Batal</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <strong>{s.judul}</strong>
                          <label><input type="checkbox" checked={s.aktif} onChange={() => ubahSkill(s.id, { aktif: !s.aktif })} /> Aktif</label>
                        </div>
                        <p style={{ whiteSpace: 'pre-wrap', color: '#444', margin: '6px 0' }}>{s.isi || '(tanpa isi)'}</p>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => { setEditSkill(s.id); setEditJudul(s.judul); setEditIsi(s.isi); }} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>Ubah</button>
                          <button onClick={() => hapusSkill(s.id, s.judul)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid #991b1b', background: '#fff', color: '#991b1b', cursor: 'pointer' }}>Hapus</button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <div style={{ border: '1px dashed #aaa', borderRadius: 8, padding: 10 }}>
                <input value={skillJudul} onChange={(e) => setSkillJudul(e.target.value)} placeholder="Judul skill baru" style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa', marginBottom: 8 }} />
                <textarea value={skillIsi} onChange={(e) => setSkillIsi(e.target.value)} rows={3} placeholder="Tulis instruksi skill di sini, atau unggah berkas .txt/.md" style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #aaa' }} />
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button onClick={tambahSkill} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #1f6feb', background: '#1f6feb', color: '#fff', cursor: 'pointer' }}>Tambah Skill</button>
                  <label style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #888', background: '#fff', cursor: 'pointer' }}>
                    Unggah .txt/.md
                    <input type="file" accept=".txt,.md" onChange={unggahSkill} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );

  function dipenuhi(nama) {
    return dipilih === nama;
  }
}
