import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useKontrakan } from '../context/KontrakanContext'
import { useToast } from '../context/ToastContext'
import { Empty, Loader } from '../components/ui'
import { format } from 'date-fns'
import { id as localeID } from 'date-fns/locale'

// Pengingat dibuat oleh penjadwal di database (pg_cron, lihat supabase/schema.sql).
// Halaman ini hanya menampilkan riwayat notifikasi yang sudah tersimpan.
export default function Reminders() {
  const { kontrakan } = useKontrakan()
  const toast = useToast()
  const [items, setItems] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('notifications').select('*')
      .eq('kontrakan_id', kontrakan.id).order('created_at', { ascending: false }).limit(100)
    if (error) return toast(error.message, 'error')
    setItems(data)
  }, [kontrakan.id, toast])

  useEffect(() => { load() }, [load])

  async function tandaiBaca() {
    const { error } = await supabase.from('notifications').update({ dibaca: true })
      .eq('kontrakan_id', kontrakan.id).eq('dibaca', false)
    if (error) return toast(error.message, 'error')
    toast('Semua notifikasi ditandai sudah dibaca'); load()
  }

  if (!items) return <Loader />
  const belumBaca = items.filter((i) => !i.dibaca).length

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Pengingat</h1>
          <p className="mt-1 opacity-60">{belumBaca} belum dibaca</p>
        </div>
        {belumBaca > 0 && (
          <button onClick={tandaiBaca} className="rounded-full px-4 py-2 text-sm font-semibold hover:bg-forest/10 dark:hover:bg-cream/10">Tandai semua dibaca</button>
        )}
      </header>

      {items.length === 0 ? (
        <Empty title="Belum ada pengingat">Pengingat muncul 3 hari, 1 hari, dan pada hari jatuh tempo, juga saat tagihan terlambat.</Empty>
      ) : (
        <ul className="divide-y divide-forest/10 dark:divide-cream/10">
          {items.map((n) => (
            <li key={n.id} className="flex gap-4 py-4">
              <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.dibaca ? 'bg-transparent' : 'bg-orange'}`} aria-label={n.dibaca ? 'Sudah dibaca' : 'Belum dibaca'} />
              <div>
                <p className={n.dibaca ? 'opacity-60' : 'font-medium'}>{n.pesan}</p>
                <p className="mt-1 text-sm opacity-50">{format(new Date(n.created_at), 'd MMM yyyy, HH:mm', { locale: localeID })}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
