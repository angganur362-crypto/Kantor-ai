// Logika proyek konten — murni (tanpa React), dipakai server dan skrip uji.
// PRD 11.12 (Fitur 7.11): proyek konten dengan folder output otomatis dan
// subfolder per tahap kerja; tidak menimpa berkas tanpa konfirmasi; akses folder
// terbatas (hanya lewat API, folder tidak disajikan statis).

// Tahap kerja animasi viral — rekomendasi Muse untuk agensi short per episode.
export const TAHAP_PROYEK = [
  { id: '01-ide', nama: 'Ide & Hook' },
  { id: '02-naskah', nama: 'Naskah & Dialog' },
  { id: '03-storyboard', nama: 'Storyboard & Shot List' },
  { id: '04-animasi', nama: 'Animasi' },
  { id: '05-edit', nama: 'Edit & Suara' },
  { id: '06-publikasi', nama: 'Publikasi' }
];

export function slugProyek(nama) {
  return String(nama || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'proyek';
}

// Berkas hanya .txt/.md, tanpa jalur (cegah traversal).
export function validasiNamaBerkas(nama) {
  const galat = [];
  if (!nama || String(nama).trim().length === 0) galat.push('nama berkas wajib diisi');
  const n = String(nama).trim();
  if (n.includes('/') || n.includes('\\') || n.includes('..')) galat.push('nama berkas tidak boleh berisi jalur');
  if (!/\.(txt|md)$/i.test(n)) galat.push('berkas hanya .txt atau .md');
  return galat;
}

export function validasiTahap(tahap) {
  return TAHAP_PROYEK.some((t) => t.id === tahap);
}
