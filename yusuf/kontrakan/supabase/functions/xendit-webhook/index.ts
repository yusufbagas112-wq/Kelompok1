// Menerima callback invoice dari Xendit dan mencatat pembayaran.
// Deploy dengan: supabase functions deploy xendit-webhook --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  // Xendit mengirim token verifikasi di header; tolak jika tidak cocok
  if (req.headers.get('x-callback-token') !== Deno.env.get('XENDIT_CALLBACK_TOKEN')) {
    return new Response('forbidden', { status: 403 })
  }
  if (req.method !== 'POST') return new Response('ok')

  const p = await req.json().catch(() => null)
  if (!p) return new Response('bad request', { status: 400 })
  if (p.status !== 'PAID' && p.status !== 'SETTLED') return new Response('ignored')

  const [kind, splitId] = String(p.external_id ?? '').split(':')
  if (kind !== 'split' || !splitId) return new Response('ignored')

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: s } = await admin.from('bill_splits')
    .select('id, bill_id, kontrakan_id, nominal, lunas, penghuni_id, penghuni(nama), bills(nama)')
    .eq('id', splitId).single()
  if (!s) return new Response('split not found', { status: 200 })
  if (s.lunas) return new Response('already recorded') // webhook bisa terkirim dua kali

  const dibayar = Number(p.paid_amount ?? p.amount ?? 0)
  if (dibayar < Number(s.nominal)) {
    console.warn(`Pembayaran kurang untuk split ${splitId}: ${dibayar} < ${s.nominal}`)
    return new Response('underpaid')
  }

  const waktu = p.paid_at ?? new Date().toISOString()
  const nama = s.penghuni?.nama ?? 'Penghuni'
  const metode = p.payment_channel ?? p.payment_method ?? 'XENDIT'

  // Update hanya jika belum lunas, supaya aman dari callback ganda
  const { data: updated } = await admin.from('bill_splits')
    .update({ lunas: true, paid_at: waktu, paid_by: nama, metode })
    .eq('id', s.id).eq('lunas', false).select('id')
  if (!updated?.length) return new Response('already recorded')

  await admin.from('payments').insert({
    bill_id: s.bill_id, kontrakan_id: s.kontrakan_id, split_id: s.id, penghuni_id: s.penghuni_id,
    nama_pembayar: nama, nominal: dibayar, metode, dibayar_at: waktu,
  })
  return new Response('ok')
})
