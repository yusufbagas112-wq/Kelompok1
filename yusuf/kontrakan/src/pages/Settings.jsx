import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useKontrakan } from '../context/KontrakanContext'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Button, Field, inputCls } from '../components/ui'

export default function Settings() {
  const { kontrakan, reload } = useKontrakan()
  const { user } = useAuth()
  const toast = useToast()
  const [nama, setNama] = useState(kontrakan.nama)
  const [jumlah, setJumlah] = useState(kontrakan.jumlah_penghuni)
  const [busy, setBusy] = useState(false)

  async function simpan(e) {
    e.preventDefault()
    if (!nama.trim()) return toast('Nama kontrakan belum diisi', 'error')
    if (!(Number(jumlah) >= 1)) return toast('Jumlah penghuni minimal 1', 'error')
    setBusy(true)
    const { error } = await supabase.from('kontrakan')
      .update({ nama: nama.trim(), jumlah_penghuni: Number(jumlah) }).eq('id', kontrakan.id)
    setBusy(false)
    if (error) return toast(error.message, 'error')
    toast('Pengaturan disimpan')
    reload()
  }

  return (
    <div className="max-w-md space-y-10">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Pengaturan</h1>
        <p className="mt-1 opacity-60">Masuk sebagai {user?.email}</p>
      </header>
      <form onSubmit={simpan} className="space-y-5">
        <Field label="Nama kontrakan">
          <input className={inputCls} value={nama} onChange={(e) => setNama(e.target.value)} />
        </Field>
        <Field label="Jumlah penghuni">
          <input type="number" min={1} className={inputCls} value={jumlah} onChange={(e) => setJumlah(e.target.value)} />
        </Field>
        <Button type="submit" disabled={busy}>Simpan perubahan</Button>
      </form>
    </div>
  )
}
