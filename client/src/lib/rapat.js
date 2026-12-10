// Logika rapat — murni (tanpa React), dipakai server dan skrip uji.
// PRD 11.16 (Fitur 7.15): ruang rapat dengan batas giliran; notulen disimpan
// di folder proyek.

// Batas giliran bawaan — rekomendasi Muse: cukup untuk rapat singkat tim konten.
export const BATAS_GILIRAN_BAWAAN = 10;

export function giliranTersisa(rapat) {
  return Math.max(0, rapat.batasGiliran - (rapat.giliran || []).length);
}

export function rapatPenuh(rapat) {
  return (rapat.giliran || []).length >= rapat.batasGiliran;
}

export function buatNotulen(rapat) {
  const baris = [
    `# Notulen Rapat — ${rapat.nama}`,
    '',
    `- Topik: ${rapat.topik || '-'}`,
    `- Peserta: ${(rapat.peserta || []).join(', ')}`,
    `- Batas giliran: ${rapat.batasGiliran}`,
    `- Dibuat: ${rapat.dibuat}`,
    `- Selesai: ${rapat.selesai || '-'}`,
    '',
    '## Giliran bicara',
    ''
  ];
  (rapat.giliran || []).forEach((g, i) => {
    baris.push(`${i + 1}. **${g.agen}** (${g.waktu}): ${g.isi}`);
  });
  baris.push('', '— Dibuat otomatis oleh Kantor AI.');
  return baris.join('\n');
}
