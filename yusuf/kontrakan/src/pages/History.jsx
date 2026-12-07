import { useEffect, useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { id as localeID } from 'date-fns/locale'
import { supabase } from '../lib/supabase'
import { useKontrakan } from '../context/KontrakanContext'
import { useToast } from '../context/ToastContext'
import { Empty, Loader, inputCls } from '../components/ui'
import { KATEGORI } from '../lib/constants'
import { rupiah, tgl } from '../lib/format'

export default function History() {
  const { kontrakan } = useKontrakan()
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [bulan, setBulan] = useState('')          // 'yyyy-MM' atau kosong = semua
  const [kategori, setKategori] = useState('')

  useEffect(() => {
    supabase.from('payments')
      .select('id,nominal,dibayar_at,nama_pembayar,metode,bills(nama,kategori)')
      .eq('kontrakan_id', kontrakan.id)
      .order('dibayar_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) return toast(error.message, 'error')
        setRows(data)
      })
  }, [kontrakan.id, toast])

  const filtered = useMemo(() => (rows ?? []).filter((r) =>
    (!bulan || r.dibayar_at.slice(0, 7) === bulan) &&
    (!kategori || r.bills?.kategori === kategori)
  ), [rows, bulan, kategori])

  // Total per bulan dari data yang sudah difilter kategori (bukan bulan)
  const perBulan = useMemo(() => {
    const m = {}
    ;(rows ?? []).filter((r) => !kategori || r.bills?.kategori === kategori).forEach((r) => {
      const k = r.dibayar_at.slice(0, 7)
      m[k] = (m[k] || 0) + Number(r.nominal)
    })
    return Object.entries(m).sort(([a], [b]) => b.localeCompare(a))
  }, [rows, kategori])

  if (!rows) return <Loader />

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Riwayat pembayaran</h1>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5"><span className="text-sm font-medium">Bulan</span>
          <input type="month" className={inputCls} value={bulan} onChange={(e) => setBulan(e.target.value)} /></label>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Kategori</span>
          <select className={inputCls} value={kategori} onChange={(e) => setKategori(e.target.value)}>
            <option value="">Semua kategori</option>
            {KATEGORI.map((k) => <option key={k}>{k}</option>)}
          </select></label>
      </div>

      {perBulan.length > 0 && (
        <section>
          <h2 className="text-lg font-bold">Total per bulan</h2>
          <ul className="mt-4 divide-y divide-forest/10 dark:divide-cream/10">
            {perBulan.map(([k, v]) => (
              <li key={k} className="flex justify-between py-3">
                <span>{format(parseISO(`${k}-01`), 'MMMM yyyy', { locale: localeID })}</span>
                <span className="font-bold tabular-nums">{rupiah(v)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="text-lg font-bold">Transaksi ({filtered.length})</h2>
        {rows.length === 0 ? (
          <div className="mt-4"><Empty title="Belum ada pembayaran">Tandai tagihan sebagai lunas di menu Tagihan, nanti tercatat di sini.</Empty></div>
        ) : filtered.length === 0 ? (
          <p className="mt-4 opacity-60">Tidak ada transaksi di filter ini.</p>
        ) : (
          <ul className="mt-4 divide-y divide-forest/10 dark:divide-cream/10">
            {filtered.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.bills?.nama ?? 'Tagihan dihapus'}</p>
                  <p className="text-sm opacity-60">{tgl(r.dibayar_at)} · {r.bills?.kategori}{r.nama_pembayar ? ' · dibayar ' + r.nama_pembayar : ''}</p>
                </div>
                <span className="font-semibold tabular-nums">{rupiah(r.nominal)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
