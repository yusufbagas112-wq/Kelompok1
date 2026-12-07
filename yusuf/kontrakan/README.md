# KONTRAKAN

> Tagihan Aman, Hidup Nyaman.

Aplikasi pengelola tagihan rutin untuk penghuni kontrakan dan kos. Dibangun dengan React + Vite, Tailwind CSS, Supabase (Auth, Postgres, Storage, pg_cron), Recharts, dan date-fns.

## Fitur

- Daftar, masuk, dan keluar dengan email dan kata sandi (Supabase Auth), dengan validasi form.
- Setup kontrakan pertama kali: nama dan jumlah penghuni.
- Beranda: total tagihan bulan ini, sudah dan belum dibayar, jatuh tempo terdekat, kalender, grafik 6 bulan, dan pembayaran terbaru. Semua dihitung dari database.
- Tagihan: tambah, edit, hapus (dengan konfirmasi), tandai lunas, tagihan berulang yang otomatis dibuat untuk bulan berikutnya, dan unggah bukti pembayaran.
- Split bill: tambah penghuni, bagi rata, atau tentukan nominal sendiri. Selisih rupiah dibagi tepat sehingga total selalu sama.
- Riwayat pembayaran dengan filter bulan dan kategori, plus total per bulan.
- Pengingat: H-3, H-1, hari H, dan terlambat, dijadwalkan oleh pg_cron di database, bukan notifikasi palsu.
- Dark mode, toast untuk setiap aksi, empty state, dan layout responsif (sidebar di desktop, navigasi bawah di ponsel).

## Menjalankan secara lokal

1. Pasang dependensi:
   ```bash
   npm install
   ```
2. Buat proyek di [supabase.com](https://supabase.com).
3. Buka **Project Settings > API**, lalu salin **Project URL** dan **anon public key**.
4. Salin `.env.example` menjadi `.env` dan isi kedua nilainya:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
5. Buka **SQL Editor** di Supabase, tempel seluruh isi `supabase/schema.sql`, lalu **Run**. Skema ini membuat tabel, RLS, bucket `bukti`, dan jadwal pengingat.
6. Aktifkan pg_cron: **Database > Extensions**, cari `pg_cron`, lalu aktifkan. Jika belum aktif, perintah `create extension pg_cron` di langkah 5 akan gagal.
7. Di **Authentication > Providers > Email**, pilih sesuai kebutuhan. Untuk pengembangan, matikan *Confirm email* agar akun langsung aktif.
8. Jalankan:
   ```bash
   npm run dev
   ```
   Buka http://localhost:5173, lalu daftar.

## Catatan keamanan

- Anon key boleh ada di frontend. Keamanan data dijamin oleh RLS di `schema.sql`, jadi jangan pernah menaruh `service_role` key di frontend.
- Setiap tabel hanya bisa diakses oleh anggota kontrakan yang tercatat di `kontrakan_akses`.
- Bucket `bukti` bersifat privat. Berkas dibuka lewat signed URL yang berlaku 5 menit.

## Mengirim email pengingat (opsional)

Pengingat di aplikasi sudah berjalan tanpa email. Untuk email:
1. Buat Edge Function (`supabase functions new kirim-pengingat`) yang membaca `notifications` dengan `dibaca = false`.
2. Kirim lewat Resend atau SendGrid menggunakan API key yang disimpan sebagai secret (`supabase secrets set`).
3. Jadwalkan pemanggilannya dengan pg_cron melalui `net.http_post`, atau gunakan Supabase Scheduled Functions.

## Struktur proyek

```
src/
  App.jsx                  routing dan proteksi halaman
  main.jsx                 provider global
  components/              Layout, komponen UI bersama
  context/                 Auth, Kontrakan, Toast
  lib/                     client Supabase, format rupiah/tanggal, bagiRata
  pages/                   Landing, Auth, Setup, Dashboard, Bills, Split,
                           History, Reminders, Settings
supabase/schema.sql        tabel, RLS, storage, penjadwal pengingat
```

## Ruang pengembangan berikutnya

- Edge Function untuk email dan push notification.
- Undang penghuni lain dengan tautan, sehingga bisa login sendiri.
- Ekspor riwayat ke CSV.
- Tes end-to-end dengan Playwright.

## Pembayaran dengan Xendit

Alur: owner membagi tagihan di **Split bill** > tekan **Buat link bayar** pada tiap penghuni > penghuni membayar lewat link (QRIS, VA, e-wallet) > Xendit memanggil webhook > pembayaran tercatat dengan nama penghuni dan status berubah otomatis.

### Setup
1. Daftar di [dashboard.xendit.co](https://dashboard.xendit.co). Mulailah dengan mode **test** (sandbox).
2. Ambil **Secret API key** (Settings > API Keys). Berikan izin *Invoices: Write* dan *Invoices: Read*.
3. Di Settings > Webhooks, buat callback untuk *Invoice paid* dengan URL:
   `https://<project-ref>.supabase.co/functions/v1/xendit-webhook`
   Salin **Callback verification token** yang diberikan Xendit.
4. Jalankan migrasi: buka SQL Editor di Supabase dan jalankan `supabase/migrations/002_pembayaran.sql`.
5. Simpan secret ke Supabase:
   ```bash
   supabase secrets set XENDIT_SECRET_KEY=xnd_development_... \
     XENDIT_CALLBACK_TOKEN=token_dari_xendit \
     APP_URL=https://domain-kamu.com
   ```
6. Deploy kedua Edge Function. Webhook harus tanpa verifikasi JWT karena Xendit tidak mengirim token Supabase:
   ```bash
   supabase functions deploy buat-link-bayar
   supabase functions deploy xendit-webhook --no-verify-jwt
   ```
7. Isi email tiap penghuni di menu Split bill, karena invoice dikirim ke email itu.

### Catatan
- Di mode test, pembayaran hanya bisa diuji dengan metode simulasi dari dashboard Xendit. Uang sungguhan baru bergerak setelah akun Xendit diaktifkan.
- Pembayaran yang kurang dari nominal tidak ditandai lunas. Webhook mencatatnya di log Edge Function untuk ditindaklanjuti.
- Callback yang dikirim dua kali tidak membuat pencatatan ganda.
- Tandai tunai dicatat sebagai `CASH` dan tidak lewat Xendit.
- Biaya transaksi Xendit dipotong dari hasil pembayaran sesuai tarif di akun Xendit kamu.
