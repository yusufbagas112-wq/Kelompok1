import { Link } from 'react-router-dom'
import { ArrowRight, BellRing, Receipt, Users, History } from 'lucide-react'
import { rupiah } from '../lib/format'

const fitur = [
  { icon: Receipt, judul: 'Semua tagihan dalam satu daftar', teks: 'Listrik, air, WiFi, sampai uang sewa. Tanggal jatuh tempo dan nominalnya langsung kelihatan.' },
  { icon: BellRing, judul: 'Pengingat yang benar-benar dijadwalkan', teks: 'Pengingat dikirim 3 hari, 1 hari, dan pada hari jatuh tempo lewat penjadwal di server.' },
  { icon: Users, judul: 'Split bill tanpa ribut', teks: 'Bagi rata atau tentukan nominal sendiri per orang. Selisih rupiah tidak pernah hilang.' },
  { icon: History, judul: 'Riwayat yang bisa dicek ulang', teks: 'Setiap pembayaran tercatat dengan tanggal dan nominal, bisa difilter per bulan dan kategori.' },
]

const sampel = [
  { nama: 'Listrik PLN', tempo: '12 Des', nominal: 245000, lunas: false, r: '-2.5deg', d: '120ms' },
  { nama: 'WiFi Indihome', tempo: '15 Des', nominal: 340000, lunas: true, r: '1.5deg', d: '260ms' },
  { nama: 'Iuran kebersihan', tempo: '18 Des', nominal: 50000, lunas: false, r: '-0.8deg', d: '400ms' },
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-cream text-forest-900 dark:bg-forest-950 dark:text-cream">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="text-xl font-extrabold tracking-tight">KONTRAKAN</span>
        <div className="flex items-center gap-2">
          <Link to="/masuk" className="rounded-full px-4 py-2 text-sm font-semibold hover:bg-forest/10 dark:hover:bg-cream/10">Masuk</Link>
          <Link to="/daftar" className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-cream hover:bg-forest-900 dark:bg-orange dark:text-forest-950">Daftar</Link>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-14 px-6 pb-24 pt-10 md:grid-cols-[1.1fr_1fr] md:pt-20">
        <div>
          <h1 className="text-5xl font-extrabold leading-[1.02] tracking-tight md:text-7xl">
            Tagihan kontrakan, tanpa ada yang kelupaan.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed opacity-75">
            Catat listrik, air, WiFi, dan uang sewa. Lihat siapa yang sudah bayar, dan bagi tagihan dengan teman satu kontrakan.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link to="/daftar" className="inline-flex items-center gap-2 rounded-full bg-forest px-7 py-3.5 font-semibold text-cream transition hover:bg-forest-900 active:scale-[.98] dark:bg-orange dark:text-forest-950">
              Mulai Kelola Kontrakan <ArrowRight size={18} />
            </Link>
            <Link to="/masuk" className="font-semibold underline-offset-4 hover:underline">Sudah punya akun</Link>
          </div>
          <p className="mt-6 text-sm opacity-60">Tagihan Aman, Hidup Nyaman.</p>
        </div>

        <div className="relative mx-auto h-72 w-full max-w-sm" aria-hidden="true">
          {sampel.map((s) => (
            <div
              key={s.nama}
              className={`slip absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-slip p-5 shadow-xl ${
                s.lunas ? 'bg-white dark:bg-forest-900' : 'bg-orange text-forest-950'
              }`}
              style={{ '--r': s.r, '--d': s.d, transform: `translateY(-50%) rotate(${s.r})`, marginTop: s.d === '120ms' ? '-70px' : s.d === '400ms' ? '70px' : '0' }}
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide opacity-70">
                <span>{s.lunas ? 'Lunas' : 'Belum dibayar'}</span>
                <span>Tempo {s.tempo}</span>
              </div>
              <div className="mt-3 flex items-end justify-between">
                <p className="text-lg font-bold">{s.nama}</p>
                <p className="font-bold tabular-nums">{rupiah(s.nominal)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-forest/10 dark:border-cream/10">
        <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-6 py-20 md:grid-cols-2">
          {fitur.map(({ icon: Icon, judul, teks }) => (
            <div key={judul} className="flex gap-4">
              <Icon size={22} className="mt-1 shrink-0 text-lilac" />
              <div>
                <h3 className="font-bold">{judul}</h3>
                <p className="mt-1.5 leading-relaxed opacity-70">{teks}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="rounded-[28px] bg-forest px-8 py-14 text-cream md:px-14 dark:bg-forest-900">
          <h2 className="max-w-xl text-3xl font-extrabold tracking-tight md:text-4xl">Biar urusan bayar-membayar cukup sekali diatur.</h2>
          <Link to="/daftar" className="mt-8 inline-flex items-center gap-2 rounded-full bg-cream px-6 py-3 font-semibold text-forest-900 transition hover:bg-white">
            Mulai Kelola Kontrakan <ArrowRight size={18} />
          </Link>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col gap-2 px-6 pb-10 text-sm opacity-60 md:flex-row md:justify-between">
        <span>© {new Date().getFullYear()} KONTRAKAN</span>
        <span>Dibuat untuk anak rantau di Indonesia</span>
      </footer>
    </div>
  )
}
