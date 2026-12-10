// Logika handoff antar-agen — murni (tanpa React), dipakai server dan skrip uji.
// PRD 11.14 (Fitur 7.13): persetujuan manual (opsional), batas pengulangan,
// berhenti bila gagal.

// Setelah 3 kali ditolak, handoff untuk tugas itu dihentikan.
export const BATAS_ULANG = 3;

export function bolehHandoffLagi(jumlahDitolak) {
  return jumlahDitolak < BATAS_ULANG;
}

export const LABEL_STATUS_HANDOFF = {
  menunggu: 'Menunggu persetujuan',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak'
};
