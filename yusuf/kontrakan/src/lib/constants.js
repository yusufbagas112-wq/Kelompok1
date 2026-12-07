export const KATEGORI = ['Listrik', 'Air', 'WiFi / Internet', 'Iuran kebersihan', 'Uang sewa', 'Gas', 'Lainnya']

export const emptyBill = () => ({
  nama: '',
  kategori: KATEGORI[0],
  nominal: '',
  jatuh_tempo: new Date().toISOString().slice(0, 10),
  berulang: false,
})
