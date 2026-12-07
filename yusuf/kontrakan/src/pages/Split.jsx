import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useKontrakan } from '../context/KontrakanContext'
import { useToast } from '../context/ToastContext'
import { Button, Empty, Field, inputCls, Loader } from '../components/ui'
import { bagiRata, rupiah, tgl } from '../lib/format'

export default function Split() {
  const { kontrakan } = useKontrakan()
  const toast = useToast()
  const [penghuni, setPenghuni] = useState(null)
  const [bills, setBills] = useState([])
  const [billId, setBillId] = useState('')
  const [mode, setMode] = useState('rata')
  const [custom, setCustom] = useState({})
  const [splits, setSplits] = useState([])
  const [busyId, setBusyId] = useState(null)
  const [form, setForm] = useState({ nama: '', email: '' })

  const loadPenghuni = useCallback(async () => {
    const { data, error } = await supabase.from('penghuni').select('*')
      .eq('kontrakan_id', kontrakan.id).order('created_at')
    if (error) return toast(error.message, 'error')
    setPenghuni(data)
  }, [kontrakan.id, toast])

  const loadBills = useCallback(async () => {
    const { data } = await supabase.from('bills').select('id,nama,nominal,status,jatuh_tempo')
      .eq('kontrakan_id', kontrakan.id).order('jatuh_tempo', { ascending: false })
    setBills(data ?? [])
  }, [kontrakan.id])

  const loadSplits = useCallback(async (id) => {
    if (!id) return setSplits([])
    const { data } = await supabase.from('bill_splits')
      .select('*, penghuni(nama, email)').eq('bill_id', id).order('created_at')
    setSplits(data ?? [])
  }, [])

  useEffect(() => { loadPenghuni(); loadBills() }, [loadPenghuni, loadBills])
  useEffect(() => { loadSplits(billId) }, [billId, loadSplits])

  // Tampilkan hasil dari halaman sukses/gagal Xendit
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('bayar')
    if (p === 'sukses') toast('Pembayaran diterima. Status akan diperbarui sebentar lagi.')
    if (p === 'gagal') toast('Pembayaran belum berhasil', 'error')
  }, [toast])

  const bill = bills.find((b) => b.id === billId)
  const total = Number(bill?.nominal ?? 0)

  const preview = useMemo(() => {
    if (!penghuni || !bill) return []
    if (mode === 'rata') {
      const bagian = bagiRata(total, penghuni.length)
      return penghuni.map((p, i) => ({ id: p.id, nama: p.nama, nominal: bagian[i] }))
    }
    return penghuni.map((p) => ({ id: p.id, nama: p.nama, nominal: Number(custom[p.id] || 0) }))
  }, [penghuni, bill, mode, total, custom])

  const selisih = total - preview.reduce((s, x) => s + x.nominal, 0)

  async function tambahPenghuni(e) {
    e.preventDefault()
    const email = form.email.trim().toLowerCase()
    if (!form.nama.trim()) return toast('Nama penghuni belum diisi', 'error')
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return toast('Format email belum benar', 'error')
    const { error } = await supabase.from('penghuni').insert({
      kontrakan_id: kontrakan.id, nama: form.nama.trim(), email: email || null,
    })
    if (error) return toast(error.message, 'error')
    setForm({ nama: '', email: '' })
    toast('Penghuni ditambahkan')
    loadPenghuni()
  }

  async function hapusPenghuni(p) {
    const { error } = await supabase.from('penghuni').delete().eq('id', p.id)
    if (error) return toast(error.message, 'error')
    toast(`${p.nama} dihapus`)
    loadPenghuni()
  }

  async function simpanSplit() {
    if (!bill) return toast('Pilih tagihan dulu', 'error')
    if (preview.length === 0) return toast('Tambahkan penghuni dulu', 'error')
    if (mode === 'custom' && selisih !== 0) {
      return toast(selisih > 0 ? `Masih kurang ${rupiah(selisih)}` : `Kelebihan ${rupiah(-selisih)}`, 'error')
    }
    const ada = splits.some((s) => s.lunas)
    if (ada && !window.__konfirmasiUlang) {
      // Tanpa confirm() karena dialog native tidak tampil di halaman publish
      window.__konfirmasiUlang = true
      return toast('Ada bagian yang sudah lunas. Tekan simpan lagi untuk mengganti pembagiannya.', 'error')
    }
    window.__konfirmasiUlang = false
    await supabase.from('bill_splits').delete().eq('bill_id', bill.id)
    const { error } = await supabase.from('bill_splits').insert(preview.map((x) => ({
      bill_id: bill.id, kontrakan_id: kontrakan.id, penghuni_id: x.id, nominal: x.nominal, lunas: false,
    })))
    if (error) return toast(error.message, 'error')
    toast('Pembagian disimpan')
    loadSplits(bill.id)
  }

  async function buatLinkBayar(s) {
    // Buka tab dulu agar tidak diblokir browser, lalu isi alamatnya setelah link dibuat
    const tab = window.open('', '_blank', 'noopener')
    setBusyId(s.id)
    const { data, error } = await supabase.functions.invoke('buat-link-bayar', { body: { split_id: s.id } })
    setBusyId(null)
    const msg = error ? (await error.context?.json?.().catch(() => null))?.error ?? error.message : data?.error
    if (msg || !data?.invoice_url) {
      tab?.close()
      return toast(msg || 'Gagal membuat link bayar', 'error')
    }
    if (tab) tab.location = data.invoice_url
    else window.location.href = data.invoice_url
    loadSplits(bill.id)
  }

  async function tandaiTunai(s) {
    const { error } = await supabase.from('bill_splits')
      .update({ lunas: true, paid_at: new Date().toISOString(), paid_by: 'Tunai', metode: 'CASH' })
      .eq('id', s.id)
    if (error) return toast(error.message, 'error')
    await supabase.from('payments').insert({
      bill_id: bill.id, kontrakan_id: kontrakan.id, split_id: s.id, penghuni_id: s.penghuni_id,
      nama_pembayar: s.penghuni?.nama, nominal: s.nominal, metode: 'CASH',
    })
    toast(`Pembayaran tunai ${s.penghuni?.nama} dicatat`)
    loadSplits(bill.id)
  }

  if (!penghuni) return <Loader />

  const terbayar = splits.filter((s) => s.lunas).reduce((a, s) => a + Number(s.nominal), 0)
  const totalSplit = splits.reduce((a, s) => a + Number(s.nominal), 0)

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Split bill</h1>
        <p className="mt-1 opacity-60">Bagi tagihan, kirim link bayar ke tiap penghuni, lalu lihat siapa yang sudah bayar.</p>
      </header>

      <section>
        <h2 className="text-lg font-bold">Penghuni ({penghuni.length})</h2>
        <form onSubmit={tambahPenghuni} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input className={inputCls} placeholder="Nama" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} aria-label="Nama penghuni baru" />
          <input type="email" className={inputCls} placeholder="Email (untuk link bayar)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-label="Email penghuni baru" />
          <Button type="submit" variant="ghost">Tambah</Button>
        </form>
        {penghuni.length === 0 ? <p className="mt-4 text-sm opacity-60">Belum ada penghuni.</p> : (
          <ul className="mt-4 divide-y divide-forest/10 dark:divide-cream/10">
            {penghuni.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2.5">
                <span><span className="font-medium">{p.nama}</span>
                  <span className="ml-2 text-sm opacity-60">{p.email || 'belum ada email'}</span></span>
                <button onClick={() => hapusPenghuni(p)} className="rounded-full px-2.5 py-1 text-sm text-red-700 hover:bg-red-600/10">Hapus</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-6">
        <h2 className="text-lg font-bold">Buat pembagian</h2>
        {bills.length === 0 ? <Empty title="Belum ada tagihan untuk dibagi">Tambahkan tagihan dulu di menu Tagihan.</Empty> : (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Tagihan">
                <select className={inputCls} value={billId} onChange={(e) => { setBillId(e.target.value); setCustom({}) }}>
                  <option value="">Pilih tagihan</option>
                  {bills.map((b) => <option key={b.id} value={b.id}>{b.nama} · {rupiah(b.nominal)}</option>)}
                </select>
              </Field>
              <div>
                <span className="text-sm font-medium">Cara membagi</span>
                <div role="radiogroup" className="mt-1.5 flex gap-2">
                  {[['rata', 'Rata'], ['custom', 'Nominal sendiri']].map(([v, l]) => (
                    <button key={v} role="radio" aria-checked={mode === v} onClick={() => setMode(v)}
                      className={`rounded-full px-4 py-2.5 text-sm font-medium transition ${mode === v ? 'bg-forest text-cream dark:bg-orange dark:text-forest-950' : 'border border-forest/20 dark:border-cream/20'}`}>{l}</button>
                  ))}
                </div>
              </div>
            </div>

            {bill && penghuni.length > 0 && (
              <div className="space-y-3">
                {preview.map((x) => (
                  <div key={x.id} className="flex items-center justify-between gap-4 border-b border-forest/10 pb-3 dark:border-cream/10">
                    <span className="font-medium">{x.nama}</span>
                    {mode === 'rata'
                      ? <span className="font-bold tabular-nums">{rupiah(x.nominal)}</span>
                      : <input type="number" min={0} inputMode="numeric" aria-label={`Nominal ${x.nama}`} className={`${inputCls} max-w-40 text-right`}
                          value={custom[x.id] ?? ''} onChange={(e) => setCustom({ ...custom, [x.id]: e.target.value })} />}
                  </div>
                ))}
                {mode === 'custom' && (
                  <p className={`text-sm ${selisih === 0 ? 'text-forest dark:text-lilac' : 'text-orange'}`}>
                    {selisih === 0 ? 'Pas, sudah sama dengan total tagihan.' : selisih > 0 ? `Masih kurang ${rupiah(selisih)} dari ${rupiah(total)}` : `Kelebihan ${rupiah(-selisih)}`}
                  </p>
                )}
                <Button onClick={simpanSplit}>Simpan pembagian</Button>
              </div>
            )}
          </>
        )}
      </section>

      {splits.length > 0 && (
        <section>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-lg font-bold">Siapa sudah bayar</h2>
            <p className="text-sm tabular-nums opacity-60">{rupiah(terbayar)} dari {rupiah(totalSplit)} terkumpul</p>
          </div>
          <ul className="mt-4 divide-y divide-forest/10 dark:divide-cream/10">
            {splits.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs ${s.lunas ? 'border-forest bg-forest text-cream dark:border-orange dark:bg-orange dark:text-forest-950' : 'border-orange'}`} aria-hidden="true">{s.lunas ? '✓' : ''}</span>
                    {s.penghuni?.nama ?? 'Penghuni dihapus'}
                  </p>
                  <p className={`mt-0.5 text-sm ${s.lunas ? 'opacity-70' : 'text-orange'}`}>
                    {s.lunas
                      ? `Sudah bayar${s.paid_by ? ' · ' + s.paid_by : ''}${s.metode ? ' · ' + s.metode.replace(/_/g, ' ').toLowerCase() : ''}${s.paid_at ? ' · ' + tgl(s.paid_at) : ''}`
                      : 'Belum bayar'}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">{rupiah(s.nominal)}</span>
                {!s.lunas && (
                  <div className="flex gap-2">
                    <Button variant="ghost" disabled={busyId === s.id} onClick={() => buatLinkBayar(s)}>
                      {busyId === s.id ? 'Membuat link...' : 'Buat link bayar'}
                    </Button>
                    <Button variant="ghost" onClick={() => tandaiTunai(s)}>Tandai tunai</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
