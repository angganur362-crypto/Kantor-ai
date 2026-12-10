// Logika agen, tim, dan templat — murni (tanpa React), dipakai aplikasi, server, dan skrip uji.
// PRD 11.6 (7.5 tambah/hapus, maks 12 aktif), 11.7 (7.6 kustomisasi), 11.8 (7.7 skill),
// 11.9 (7.8 tim dan templat). Templat TIDAK PERNAH mengisi skill.

export const MAKS_AGEN_AKTIF = 12;

export const PERAN = [
  'CEO', 'COO', 'General Manager', 'Project Manager', 'Creative Director',
  'Content Manager', 'Social Media Manager', 'Team Leader', 'Content Strategist',
  'Content Creator', 'Video Editor & Graphic Designer', 'Staff / Admin'
];

export const WARNA_SERAGAM = [
  { nama: 'Navy', kode: '#1e3a5f' },
  { nama: 'Hitam', kode: '#1f2937' },
  { nama: 'Abu', kode: '#6b7280' },
  { nama: 'Marun', kode: '#7f1d1d' },
  { nama: 'Hijau', kode: '#14532d' },
  { nama: 'Coklat', kode: '#78350f' }
];

export const MODEL_RAMBUT = ['pendek', 'panjang', 'panjang-pirang', 'ikal', 'cepak'];

// Templat tim untuk agensi konten video pendek per episode (berdasar peran, bukan nama).
export const TEMPLAT_TIM = [
  {
    id: 'tim-episode',
    nama: 'Tim Episode Short',
    deskripsi: 'Satu episode short: strategi, konten, edit, dan publikasi.',
    peran: ['Content Strategist', 'Content Creator', 'Video Editor & Graphic Designer', 'Social Media Manager', 'Content Manager']
  },
  {
    id: 'tim-pimpinan',
    nama: 'Tim Pimpinan',
    deskripsi: 'Pengambil keputusan kantor.',
    peran: ['CEO', 'COO', 'General Manager', 'Project Manager']
  },
  {
    id: 'tim-produksi',
    nama: 'Tim Produksi',
    deskripsi: 'Produksi konten harian.',
    peran: ['Content Manager', 'Team Leader', 'Content Creator', 'Video Editor & Graphic Designer', 'Staff / Admin']
  },
  {
    id: 'tim-kreatif',
    nama: 'Tim Kreatif',
    deskripsi: 'Arah kreatif dan ide konten.',
    peran: ['Creative Director', 'Content Strategist', 'Content Creator', 'Video Editor & Graphic Designer']
  }
];

// Anggota templat dari daftar agen (hanya agen aktif, dicocokkan lewat peran).
// Mengembalikan nama saja — templat TIDAK mengisi skill.
export function anggotaTemplat(templat, daftarAgen) {
  return daftarAgen
    .filter((a) => a.aktif && templat.peran.includes(a.peran))
    .map((a) => a.nama);
}

export function jumlahAktif(daftarAgen) {
  return daftarAgen.filter((a) => a.aktif).length;
}

export function validasiAktifkan(daftarAgen, slot, nama) {
  const galat = [];
  if (!slot) galat.push('slot wajib dipilih');
  const entri = daftarAgen.find((a) => a.slot === slot);
  if (!entri) galat.push('slot tidak ditemukan');
  else if (entri.aktif) galat.push('slot sudah aktif');
  if (!nama || String(nama).trim().length === 0) galat.push('nama agen wajib diisi');
  else if (daftarAgen.some((a) => a.aktif && a.nama.toLowerCase() === String(nama).trim().toLowerCase())) {
    galat.push('nama sudah dipakai agen aktif lain');
  }
  if (jumlahAktif(daftarAgen) >= MAKS_AGEN_AKTIF) galat.push(`maksimal ${MAKS_AGEN_AKTIF} agen aktif`);
  return galat;
}

export function validasiKustomisasi(k) {
  const galat = [];
  if (!k) return ['kustomisasi kosong'];
  if (k.warnaSeragam && !/^#[0-9a-fA-F]{6}$/.test(k.warnaSeragam)) galat.push('warna seragam harus kode hex (#rrggbb)');
  if (k.gender && !['laki-laki', 'perempuan'].includes(k.gender)) galat.push('gender harus laki-laki atau perempuan');
  if (k.modelRambut && !MODEL_RAMBUT.includes(k.modelRambut)) galat.push('model rambut tidak dikenal');
  if (k.hijab !== undefined && typeof k.hijab !== 'boolean') galat.push('hijab harus ya/tidak');
  if (k.peci !== undefined && typeof k.peci !== 'boolean') galat.push('peci harus ya/tidak');
  return galat;
}

export function validasiSkill(skill) {
  const galat = [];
  if (!skill.judul || String(skill.judul).trim().length === 0) galat.push('judul skill wajib diisi');
  if (skill.isi !== undefined && typeof skill.isi !== 'string') galat.push('isi skill harus teks');
  return galat;
}

// Kustomisasi default per agen (dari keputusan Tahap 5: seragam navy, tanpa hijab).
export function kustomisasiDefault(gender) {
  return {
    warnaSeragam: '#1e3a5f',
    gender: gender || 'laki-laki',
    modelRambut: gender === 'perempuan' ? 'panjang-pirang' : 'pendek',
    hijab: false,
    peci: false
  };
}
