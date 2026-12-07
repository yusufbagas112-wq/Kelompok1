import { useCallback, useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Check, Undo2, Paperclip, Repeat } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useKontrakan } from '../context/KontrakanContext'
import { useToast } from '../context/ToastContext'
import { Button, Confirm, Empty, Field, inputCls, Loader, Modal } from '../components/ui'
import { KATEGORI, emptyBill } from '../lib/constants'
import { rupiah, tgl, sisaHari, nextMonthISO } from '../lib/format'

const FILTERS = [['semua', 'Semua'], ['belum', 'Belum dibayar'], ['lunas', 'Sudah dibayar']]

export default function Bills() {
  const { kontrakan } = useKontrakan()
  const toast = useToast()
  const [bills, setBills] = useState(null)
  const [filter, setFilter] = useState('semua')
  const [form, setForm] = useState(null)      // null = tertutup, object = form terbuka
  const [hapus, setHapus] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('bills').select('*')
      .eq('kontrakan_id', kontrakan.id).order('jatuh_tempo')
    if (error) return toast('Gagal memuat tagihan: ' + error.message, 'error')
    setBills(data)
  }, [kontrakan.id, toast])

  useEffect(() => { load() }, [load])

  async function simpan(e) {
    e.preventDefault()
    const nominal = Number(form.nominal)
    if (!form.nama.trim()) return toast('Nama tagihan belum diisi', 'error')
    if (!(nominal > 0)) return toast('Nominal harus lebih dari 0', 'error')
    if (!form.jatuh_tempo) return toast('Tanggal jatuh tempo belum diisi', 'error')

    const payload = {
      nama: form.nama.trim(), kategori: form.kategori, nominal,
      jatuh_tempo: form.jatuh_tempo, berulang: form.berulang,
    }
    if (form.file) {
      const path = `${kontrakan.id}/${Date.now()}-${form.file.name.replace(/\s+/g, '_')}`
      const up = await supabase.storage.from('bukti').upload(path, form.file)
      if (up.error) return toast('Upload bukti gagal: ' + up.error.message, 'error')
      payload.bukti_path = path
    }

    const res = form.id
      ? await supabase.from('bills').update(payload).eq('id', form.id)
      : await supabase.from('bills').insert({ ...payload, kontrakan_id: kontrakan.id, status: 'belum' })
    if (res.error) return toast(res.error.message, 'error')
    toast(form.id ? 'Tagihan diperbarui' : 'Tagihan ditambahkan')
    setForm(null)
    load()
  }

  async function togglePaid(b) {
    const lunas = b.status !== 'lunas'
    const { error } = await supabase.from('bills')
      .update({ status: lunas ? 'lunas' : 'belum', paid_at: lunas ? new Date().toISOString() : null })
      .eq('id', b.id)
    if (error) return toast(error.message, 'error')

    if (lunas) {
      await supabase.from('payments').insert({ bill_id: b.id, kontrakan_id: kontrakan.id, nominal: b.nominal })
      if (b.berulang) {
        // Tagihan berulang: buat tagihan bulan berikutnya otomatis
        await supabase.from('bills').insert({
          kontrakan_id: kontrakan.id, nama: b.nama, kategori: b.kategori, nominal: b.nominal,
          jatuh_tempo: nextMonthISO(b.jatuh_tempo), berulang: true, status: 'belum',
        })
      }
      toast(`${b.nama} ditandai lunas`)
    } else {
      await supabase.from('payments').delete().eq('bill_id', b.id)
      toast(`${b.nama} dikembalikan ke belum dibayar`)
    }
    load()
  }

  async function hapusTagihan(b) {
    const { error } = await supabase.from('bills').delete().eq('id', b.id)
    if (error) return toast(error.message, 'error')
    toast('Tagihan dihapus')
    load()
  }

  async function lihatBukti(b) {
    const { data, error } = await supabase.storage.from('bukti').createSignedUrl(b.bukti_path, 300)
    if (error) return toast(error.message, 'error')
    window.open(data.signedUrl, '_blank', 'noopener')
  }

  if (!bills) return <Loader />
  const list = bills.filter((b) => filter === 'semua' || b.status === filter)

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Tagihan</h1>
          <p className="mt-1 opacity-60">{bills.length} tagihan tercatat</p>
        </div>
        <Button onClick={() => setForm({ ...emptyBill(), id: null })}><Plus size={16} /> Tambah tagihan</Button>
      </header>

      <div role="tablist" className="flex gap-2">
        {FILTERS.map(([v, label]) => (
          <button key={v} role="tab" aria-selected={filter === v} onClick={() => setFilter(v)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${filter === v ? 'bg-forest text-cream dark:bg-orange dark:text-forest-950' : 'hover:bg-forest/10 dark:hover:bg-cream/10'}`}>
            {label}
          </button>
        ))}
      </div>

      {bills.length === 0 ? (
        <Empty title="Belum ada tagihan" action={<Button onClick={() => setForm({ ...emptyBill(), id: null })}>Tambah tagihan pertama</Button>}>
          Catat listrik, air, WiFi, atau uang sewa. Kamu bisa tandai berulang setiap bulan.
        </Empty>
      ) : list.length === 0 ? (
        <p className="py-10 text-center opacity-60">Tidak ada tagihan di filter ini.</p>
      ) : (
        <ul className="divide-y divide-forest/10 dark:divide-cream/10">
          {list.map((b) => {
            const lunas = b.status === 'lunas'
            const s = sisaHari(b.jatuh_tempo)
            return (
              <li key={b.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4">
                <button
                  onClick={() => togglePaid(b)}
                  aria-label={lunas ? `Batalkan lunas ${b.nama}` : `Tandai lunas ${b.nama}`}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${lunas ? 'border-forest bg-forest text-cream dark:border-orange dark:bg-orange dark:text-forest-950' : 'border-orange'}`}
                >
                  {lunas ? <Check size={16} /> : null}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`flex items-center gap-2 font-semibold ${lunas ? 'line-through opacity-50' : ''}`}>
                    {b.nama}
                    {b.berulang && <Repeat size={13} className="opacity-50" aria-label="Berulang" />}
                  </p>
                  <p className="text-sm opacity-60">
                    {b.kategori} · {tgl(b.jatuh_tempo)}
                    {!lunas && <span className={s < 0 ? ' text-red-700 dark:text-orange' : s <= 3 ? ' text-orange' : ''}> · {s < 0 ? `terlambat ${-s} hari` : s === 0 ? 'hari ini' : `${s} hari lagi`}</span>}
                  </p>
                </div>
                <span className="font-bold tabular-nums">{rupiah(b.nominal)}</span>
                <div className="flex items-center">
                  {b.bukti_path && (
                    <button onClick={() => lihatBukti(b)} aria-label="Lihat bukti" className="rounded-full p-2 hover:bg-forest/10 dark:hover:bg-cream/10"><Paperclip size={16} /></button>
                  )}
                  <button onClick={() => setForm({ ...b, file: null })} aria-label="Edit" className="rounded-full p-2 hover:bg-forest/10 dark:hover:bg-cream/10"><Pencil size={16} /></button>
                  <button onClick={() => setHapus(b)} aria-label="Hapus" className="rounded-full p-2 hover:bg-red-600/10"><Trash2 size={16} /></button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit tagihan' : 'Tagihan baru'}>
        {form && (
          <form onSubmit={simpan} className="space-y-5">
            <Field label="Nama tagihan">
              <input className={inputCls} value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} placeholder="Listrik PLN" />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Kategori">
                <select className={inputCls} value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value })}>
                  {KATEGORI.map((k) => <option key={k}>{k}</option>)}
                </select>
              </Field>
              <Field label="Nominal (Rp)">
                <input type="number" min={1} inputMode="numeric" className={inputCls} value={form.nominal} onChange={(e) => setForm({ ...form, nominal: e.target.value })} />
              </Field>
            </div>
            <Field label="Jatuh tempo">
              <input type="date" className={inputCls} value={form.jatuh_tempo} onChange={(e) => setForm({ ...form, jatuh_tempo: e.target.value })} />
            </Field>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-forest" checked={form.berulang} onChange={(e) => setForm({ ...form, berulang: e.target.checked })} />
              Ulangi setiap bulan
            </label>
            <Field label="Bukti pembayaran (opsional)">
              <input type="file" accept="image/*,application/pdf" className="text-sm" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" type="button" onClick={() => setForm(null)}><Undo2 size={15} /> Batal</Button>
              <Button type="submit">Simpan</Button>
            </div>
          </form>
        )}
      </Modal>

      <Confirm
        open={!!hapus}
        onClose={() => setHapus(null)}
        title="Hapus tagihan?"
        message={`"${hapus?.nama}" akan dihapus beserta riwayat pembayarannya. Tindakan ini tidak bisa dibatalkan.`}
        onConfirm={() => hapusTagihan(hapus)}
      />
    </div>
  )
}
