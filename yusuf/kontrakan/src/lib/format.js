import { format, parseISO, differenceInCalendarDays, addMonths } from 'date-fns'
import { id as localeID } from 'date-fns/locale'

export const rupiah = (n) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(n) || 0)

export const tgl = (d) => format(typeof d === 'string' ? parseISO(d) : d, 'd MMM yyyy', { locale: localeID })

export const sisaHari = (d) => differenceInCalendarDays(parseISO(d), new Date())

export const nextMonthISO = (d) => format(addMonths(parseISO(d), 1), 'yyyy-MM-dd')

// Bagi total rupiah ke n orang. Hasilnya selalu berjumlah tepat sama dengan total.
// Sisa pembagian (dalam rupiah) diberikan satu-satu ke orang pertama.
export function bagiRata(total, orang) {
  if (orang <= 0) return []
  const base = Math.floor(total / orang)
  const sisa = total - base * orang
  return Array.from({ length: orang }, (_, i) => base + (i < sisa ? 1 : 0))
}
