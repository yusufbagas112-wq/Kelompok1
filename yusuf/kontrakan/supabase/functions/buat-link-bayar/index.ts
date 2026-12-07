// Membuat invoice Xendit untuk bagian satu penghuni, lalu menyimpan link-nya.
// Dipanggil dari frontend oleh user yang sudah login. Akses dicek lewat RLS.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return json({ error: 'Harus masuk dulu' }, 401)

  const { split_id } = await req.json().catch(() => ({}))
  if (!split_id) return json({ error: 'split_id wajib diisi' }, 400)

  // RLS: hanya bisa membaca pembagian dari kontrakan yang user ini akses
  const { data: split, error } = await sb.from('bill_splits')
    .select('id, nominal, lunas, bills(nama), penghuni(nama, email)')
    .eq('id', split_id).single()
  if (error || !split) return json({ error: 'Pembagian tidak ditemukan' }, 404)
  if (split.lunas) return json({ error: 'Bagian ini sudah lunas' }, 400)
  if (!split.penghuni?.email) return json({ error: 'Isi email penghuni dulu di menu Split bill' }, 400)
  if (!(Number(split.nominal) > 0)) return json({ error: 'Nominal tidak valid' }, 400)

  const app = Deno.env.get('APP_URL') ?? 'http://localhost:5173'
  const res = await fetch('https://api.xendit.co/v2/invoices', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + btoa(Deno.env.get('XENDIT_SECRET_KEY') + ':'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      // Format external_id dipakai webhook untuk mengenali pembagian: split:<uuid>:<timestamp>
      external_id: `split:${split.id}:${Date.now()}`,
      amount: Number(split.nominal),
      payer_email: split.penghuni.email,
      description: `${split.bills?.nama ?? 'Tagihan'} — ${split.penghuni.nama}`,
      currency: 'IDR',
      invoice_duration: 86400,
      success_redirect_url: `${app}/split?bayar=sukses`,
      failure_redirect_url: `${app}/split?bayar=gagal`,
    }),
  })
  const inv = await res.json()
  if (!res.ok) return json({ error: inv.message ?? 'Gagal membuat invoice Xendit' }, 502)

  await sb.from('bill_splits').update({ invoice_id: inv.id, invoice_url: inv.invoice_url }).eq('id', split.id)
  return json({ invoice_url: inv.invoice_url })
})
