import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from 'recharts'
import {
  startOfMonth, endOfMonth, eachDayOfInterval, getDay, format, subMonths, isSameMonth, parseISO,
} from 'date-fns'
import { supabase } from '../lib/supabase'
import { useKontrakan } from '../context/KontrakanContext'
import { useToast } from '../context/ToastContext'
import { Empty, Loader, Button } from '../components/ui'
import { rupiah, tgl, sisaHari } from '../lib/format'

export default function Dashboard() {
  const { kontrakan } = useKontrakan()
  const toast = useToast()
  const [bills, setBills] = useState(null)
  const [payments, setPayments] = useState([])
  const now = new Date()

  useEffect(() => {
    (async () => {
      const [b, p] = await Promise.all([
        supabase.from('bills').select('*').eq('kontrakan_id', kontrakan.id).order('jatuh_tempo'),
        supabase.from('payments').select('id,nominal,dibayar_at,nama_pembayar,bills(nama)').eq('kontrakan_id', kontrakan.id)
          .order('dibayar_at', { ascending: false }).limit(5),
      ])
      if (b.error) toast('Gagal memuat tagihan: ' + b.error.message, 'error')
      setBills(b.data ?? [])
      setPayments(p.data ?? [])
    })()
  }, [kontrakan.id, toast])

  const stats = useMemo(() => {
    if (!bills) return null
    const bulanIni = bills.filter((b) => isSameMonth(parseISO(b.jatuh_tempo), now))
    const sum = (arr) => arr.reduce((s, b) => s + Number(b.nominal), 0)
    return {
      total: sum(bulanIni),
      lunas: sum(bulanIni.filter((b) => b.status === 'lunas')),
      belum: sum(bulanIni.filter((b) => b.status === 'belum')),
      mendekati: bills
        .filter((b) => b.status === 'belum' && sisaHari(b.jatuh_tempo) <= 7)
        .sort((a, b) => a.jatuh_tempo.localeCompare(b.jatuh_tempo))
        .slice(0, 4),
      bulanIni,
      chart: Array.from({ length: 6 }, (_, i) => {
        const m = subMonths(now, 5 - i)
        const total = bills.filter((b) => isSameMonth(parseISO(b.jatuh_tempo), m))
          .reduce((s, b) => s + Number(b.nominal), 0)
        return { label: format(m, 'MMM'), total }
      }),
    }
  }, [bills]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!stats) return <Loader />

  if (bills.length === 0) {
    return (
      <div className="space-y-8">
        <Header nama={kontrakan.nama} />
        <Empty
          title="Belum ada tagihan. Yuk mulai dari yang paling sering dibayar."
          action={<Link to="/tagihan"><Button>Tambah tagihan pertama</Button></Link>}
        >
          Mulai dari listrik atau uang sewa. Setelah itu, beranda ini akan terisi otomatis.
        </Empty>
      </div>
    )
  }

  const persen = stats.total ? Math.round((stats.lunas / stats.total) * 100) : 0

  return (
    <div className="space-y-12">
      <Header nama={kontrakan.nama} />

      <section className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="text-sm opacity-60">Total tagihan bulan ini</p>
          <p className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums md:text-6xl">{rupiah(stats.total)}</p>
          <div className="mt-6 h-2.5 overflow-hidden rounded-full bg-forest/10 dark:bg-cream/10" role="progressbar" aria-valuenow={persen} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-forest transition-all duration-700 dark:bg-orange" style={{ width: `${persen}%` }} />
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-6 self-end">
          <div>
            <dt className="text-sm opacity-60">Sudah dibayar</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{rupiah(stats.lunas)}</dd>
          </div>
          <div>
            <dt className="text-sm opacity-60">Belum dibayar</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums text-orange dark:text-orange">{rupiah(stats.belum)}</dd>
          </div>
        </dl>
      </section>

      <section className="grid gap-12 md:grid-cols-2">
        <div>
          <h2 className="text-lg font-bold">Jatuh tempo terdekat</h2>
          {stats.mendekati.length === 0 ? (
            <p className="mt-4 text-sm opacity-60">Tidak ada tagihan yang mendekati tanggal jatuh tempo.</p>
          ) : (
            <ul className="mt-4 divide-y divide-forest/10 dark:divide-cream/10">
              {stats.mendekati.map((b) => <DueRow key={b.id} b={b} />)}
            </ul>
          )}
        </div>
        <div>
          <h2 className="text-lg font-bold">Kalender bulan ini</h2>
          <MiniCalendar bills={stats.bulanIni} />
        </div>
      </section>

      <section>
        <h2 className="text-lg font-bold">Pengeluaran 6 bulan terakhir</h2>
        <div className="mt-4 h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.chart}>
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'currentColor' }} />
              <Tooltip formatter={(v) => rupiah(v)} cursor={{ fill: 'rgba(136,141,203,.12)' }} />
              <Bar dataKey="total" fill="#888DCB" radius={[10, 10, 4, 4]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-bold">Pembayaran terbaru</h2>
        {payments.length === 0 ? (
          <p className="mt-4 text-sm opacity-60">Belum ada pembayaran tercatat.</p>
        ) : (
          <ul className="mt-4 divide-y divide-forest/10 dark:divide-cream/10">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-3">
                <span>
                  <span className="font-medium">{p.nama_pembayar ?? 'Seseorang'} <span className="font-normal opacity-70">membayar</span> {p.bills?.nama ?? 'tagihan'}</span>
                  <span className="ml-2 text-sm opacity-60">{tgl(p.dibayar_at)}</span>
                </span>
                <span className="font-semibold tabular-nums">{rupiah(p.nominal)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function Header({ nama }) {
  return (
    <header>
      <p className="text-sm opacity-60">{format(new Date(), 'EEEE, d MMMM yyyy')}</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight md:text-4xl">Halo, {nama}</h1>
    </header>
  )
}

function DueRow({ b }) {
  const s = sisaHari(b.jatuh_tempo)
  const warna = s < 0 ? 'bg-red-600' : s <= 1 ? 'bg-orange' : s <= 3 ? 'bg-lilac' : 'bg-forest'
  const label = s < 0 ? `Terlambat ${-s} hari` : s === 0 ? 'Hari ini' : `${s} hari lagi`
  return (
    <li className="flex items-center gap-4 py-3.5">
      <span className={`h-9 w-1.5 shrink-0 rounded-full ${warna}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{b.nama}</p>
        <p className="text-sm opacity-60">{tgl(b.jatuh_tempo)} · {label}</p>
      </div>
      <span className="font-semibold tabular-nums">{rupiah(b.nominal)}</span>
    </li>
  )
}

function MiniCalendar({ bills }) {
  const start = startOfMonth(new Date())
  const days = eachDayOfInterval({ start, end: endOfMonth(start) })
  const offset = (getDay(start) + 6) % 7 // minggu mulai dari Senin
  const perHari = bills.reduce((m, b) => {
    m[b.jatuh_tempo] = (m[b.jatuh_tempo] || 0) + 1
    return m
  }, {})
  const today = format(new Date(), 'yyyy-MM-dd')
  return (
    <div className="mt-4">
      <div className="grid grid-cols-7 gap-1 text-center text-xs opacity-50">
        {['S', 'S', 'R', 'K', 'J', 'S', 'M'].map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1">
        {Array.from({ length: offset }).map((_, i) => <span key={`e${i}`} />)}
        {days.map((d) => {
          const key = format(d, 'yyyy-MM-dd')
          const n = perHari[key]
          return (
            <div
              key={key}
              title={n ? `${n} tagihan` : undefined}
              className={`relative flex aspect-square items-center justify-center rounded-xl text-sm tabular-nums ${
                key === today ? 'bg-forest text-cream dark:bg-orange dark:text-forest-950' : ''
              }`}
            >
              {d.getDate()}
              {n && <span className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-orange" />}
            </div>
          )
        })}
      </div>
    </div>
  )
}
