import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useKontrakan } from '../context/KontrakanContext'
import { useToast } from '../context/ToastContext'
import { Button, Field, inputCls } from '../components/ui'

// Tampil saat user sudah login tapi belum punya kontrakan
export default function Setup() {
  const { user, signOut } = useAuth()
  const { reload } = useKontrakan()
  const toast = useToast()
  const [nama, setNama] = useState('')
  const [jumlah, setJumlah] = useState(2)
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!nama.trim()) return toast('Nama kontrakan belum diisi', 'error')
    if (!(jumlah >= 1)) return toast('Jumlah penghuni minimal 1', 'error')
    setBusy(true)
    // id dibuat di client agar tidak perlu RETURNING (RLS dicek setelah trigger akses berjalan)
    const kid = crypto.randomUUID()
    const { error } = await supabase.from('kontrakan').insert({
      id: kid, nama: nama.trim(), jumlah_penghuni: Number(jumlah), owner_id: user.id,
    })
    if (error) { setBusy(false); return toast(error.message, 'error') }
    await supabase.from('penghuni').insert({
      kontrakan_id: kid, nama: user.user_metadata?.nama || 'Saya', email: user.email, user_id: user.id,
    })
    toast('Kontrakan siap!')
    await reload()
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-6">
        <h1 className="text-4xl font-extrabold tracking-tight">Kontrakan kamu namanya apa?</h1>
        <p className="opacity-70">Nama ini bisa diubah nanti di pengaturan.</p>
        <Field label="Nama kontrakan">
          <input className={inputCls} value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Kontrakan Mawar 12" />
        </Field>
        <Field label="Jumlah penghuni">
          <input type="number" min={1} className={inputCls} value={jumlah} onChange={(e) => setJumlah(e.target.value)} />
        </Field>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy}>Simpan dan lanjut</Button>
          <button type="button" onClick={signOut} className="text-sm opacity-60 hover:opacity-100">Keluar</button>
        </div>
      </form>
    </div>
  )
}
