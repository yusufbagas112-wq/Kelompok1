# FEB EventHub

Platform pengelolaan kegiatan untuk organisasi mahasiswa Fakultas Ekonomika dan Bisnis,
Universitas Diponegoro. Dibangun sebagai aplikasi full-stack di atas Cloudflare Workers
dan D1, bukan purwarupa tampilan.

## Jalan cepat

```bash
npm install
npm run db:setup     # terapkan migrasi + seed demo ke D1 lokal
npm run dev          # http://localhost:8787
npm test             # uji end-to-end terhadap server sungguhan
```

Jika `npm install` berhenti dengan peringatan `install-scripts`, jalankan
`npm install-scripts approve esbuild workerd`. Keduanya memasang biner yang
dibutuhkan wrangler.

## Membuat akun Founder

Tidak ada kredensial bawaan di repositori ini. Akun Super Admin pertama dibuat lewat
endpoint bootstrap yang dijaga sebuah secret.

1. Buat berkas `.dev.vars` (sudah masuk `.gitignore`):

   ```
   BOOTSTRAP_SECRET="isi-dengan-nilai-acak-panjang"
   ```

2. Jalankan `npm run dev`, lalu kirim permintaan ini sekali:

   ```bash
   curl -X POST http://localhost:8787/bootstrap \
     -H "x-bootstrap-secret: isi-dengan-nilai-acak-panjang" \
     -H "content-type: application/json" \
     -d '{"email":"EMAIL_ANDA","name":"NAMA_ANDA","password":"KATA_SANDI_ANDA"}'
   ```

Endpoint menolak permintaan kedua begitu satu Super Admin sudah ada, menolak secret
yang salah, dan dibatasi lajunya. Untuk produksi, simpan secretnya dengan
`wrangler secret put BOOTSTRAP_SECRET`, jangan di `wrangler.jsonc`.

Email dan kata sandi Founder tidak pernah ditulis di repositori ini. Isi sendiri.

## Arsitektur

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Runtime | Cloudflare Workers | Sesuai permintaan, satu runtime untuk API dan halaman. |
| Framework | Hono 4 + `hono/jsx` | Kecil, asli Workers, render di server tanpa langkah build frontend. |
| Database | Cloudflare D1 (SQLite) | Binding native, migrasi berkas SQL. |
| Sesi | Cookie HttpOnly + tabel `sessions` | Token tidak disimpan mentah; hanya SHA-256-nya. |
| Sandi | PBKDF2-SHA256, 100.000 iterasi | Satu-satunya KDF lambat yang tersedia di WebCrypto Workers. |

Tidak ada React, bundler frontend, atau state management. Halaman dirender di server,
JavaScript sisi klien hanya dua potong kecil: animasi masuk dan perender QR.

### Berkas

```
migrations/0001_init.sql   skema + harga paket
seed.sql                   Digital Business Society + BIZZPRENEUR 2026 (demo)
src/index.tsx              entry Worker, middleware keamanan, perutean
src/auth.ts                hash sandi, sesi, rate limit, audit, cek hak akses
src/ui.tsx                 design system: token, layout, komponen
src/public.tsx             situs publik
src/accounts.tsx           register, login, logout, bootstrap, akun saya
src/org.tsx                workspace organisasi
src/admin.tsx              dashboard Super Admin
src/participate.ts         pendaftaran peserta
test/e2e.mjs               uji end-to-end
```

## Yang sudah berjalan

Semua butir di bawah diuji otomatis oleh `npm test`, yang menjalankan server sungguhan
dan menembaknya lewat HTTP.

- Registrasi, login, logout, sesi yang bertahan setelah refresh.
- Bootstrap Super Admin yang aman, sekali pakai.
- Pendaftaran organisasi, verifikasi oleh Super Admin, penangguhan.
- Event: buat, ubah, draft, publikasikan, batalkan, hapus.
- Pendaftaran peserta dengan kode tiket unik, pembatalan, pendaftaran ulang.
- Presensi lewat kode tiket, menolak kode asing dan kode yang sudah dipakai.
- Isolasi antarorganisasi: satu organisasi tidak bisa membuka workspace, event, atau
  tiket organisasi lain.
- Dashboard Super Admin dengan angka yang dihitung dari basis data.
- Audit log untuk tindakan administratif.
- Harga paket yang bisa diubah dari dashboard.
- Poster event dan logo organisasi.

### Gambar

Poster dan logo disimpan sebagai tautan, bukan berkas di basis data. Dua bentuk yang
diterima:

- Jalur berkas yang ada di folder `public/`, misalnya `/events/bizzpreneur-2026.png`.
  Isi folder itu disajikan langsung oleh Worker lewat binding `assets`.
- Alamat `https://` ke gambar di tempat lain.

`checkImageUrl` di `src/auth.ts` menolak selain itu, termasuk `javascript:`, `data:`,
`http://` biasa, dan tautan protocol-relative `//host/x.png`. Event tanpa poster memakai
sampul geometris yang dihasilkan dari id-nya, jadi dua event tetap tidak pernah kembar.

Untuk menambah gambar baru: taruh berkasnya di `public/`, lalu tempel jalurnya di kolom
Poster pada form event atau kolom Logo pada pengaturan organisasi.

### Keamanan

- Semua query memakai parameter binding, tidak ada SQL yang dirangkai dari masukan.
- Cookie sesi `HttpOnly`, `SameSite=Lax`, `Secure` saat HTTPS.
- Penjaga CSRF: permintaan yang mengubah data harus beraslan sama.
- Content-Security-Policy, `X-Frame-Options: DENY`, `frame-ancestors 'none'`.
- Rate limit pada login, registrasi, dan bootstrap.
- Login membandingkan hash dalam waktu tetap dan tetap menghitung hash untuk email
  yang tidak ada, supaya waktu balasan tidak membocorkan akun mana yang terdaftar.
- Batas tenant ada di klausa `WHERE org_id = ?`, bukan di tampilan.

## Yang belum ada

Jangan anggap bagian ini selesai.

- **Sertifikat.** Belum dibangun sama sekali.
- **Unggah berkas dari dashboard (R2).** Poster dan logo diisi dengan menempel tautan,
  bukan dengan tombol unggah. Belum ada tombol pilih berkas.
- **Pembayaran.** Struktur paket dan langganan ada, gerbang pembayaran tidak.
  Tidak ada uang yang berpindah.
- **Email.** Tidak ada notifikasi, verifikasi email, atau reset kata sandi lewat email.
- **Reset kata sandi.** Belum ada alurnya.
- **Turnstile, Queues, KV.** Belum dipakai; belum ada kebutuhan yang jelas.
- **Analitik lanjutan.** Hanya hitungan dasar.

## Batasan yang diketahui

- **Biaya CPU login.** PBKDF2 100.000 iterasi memakan sekitar 40–80 ms CPU. Paket gratis
  Workers membatasi 10 ms per permintaan, jadi login dan registrasi butuh paket berbayar.
  Menurunkan jumlah iterasi akan melemahkan semua sandi tersimpan, jadi angkanya
  dipertahankan dan paketnya yang harus menyesuaikan.
- **Kuota peserta bisa terlewat satu dua kursi.** Pengecekan sisa kursi dan penulisan
  pendaftaran belum berada dalam satu transaksi.
- **Rate limit sederhana.** Penghitung jendela tetap di D1, bukan limiter terdistribusi.
- **Belum pernah dideploy.** Semua pengujian berjalan di D1 lokal. `database_id` di
  `wrangler.jsonc` masih placeholder.

## Deploy

Belum dijalankan, dan jangan dijalankan tanpa keputusan Founder karena menyangkut akun
Cloudflare berbayar.

```bash
wrangler d1 create feb_eventhub            # salin id-nya ke wrangler.jsonc
wrangler d1 migrations apply feb_eventhub  # tanpa --local
wrangler secret put BOOTSTRAP_SECRET
npm run deploy
```

Seed demo tidak otomatis ikut. Jalankan `wrangler d1 execute feb_eventhub --file=./seed.sql`
hanya bila Anda memang ingin data contoh ikut ke produksi.

## Data contoh

Satu organisasi dan satu event, keduanya bertanda `DEMO` di antarmuka:

- **Digital Business Society** — Fakultas Ekonomika dan Bisnis, Universitas Diponegoro.
  Logo, alamat, kontak, dan kepengurusan sengaja dibiarkan kosong.
- **BIZZPRENEUR 2026** — Webinar, dipublikasikan, dengan poster resminya di
  `public/events/bizzpreneur-2026.png`.

Isi event diambil dari poster yang diberikan Founder: tema "Sustainable Mindset,
Balanced Student Life", topik "Bisnis Jalan: Rahasia Jadi Entrepreneur Muda Tanpa
Mengorbankan Akademik", tanggal 24 Oktober 2026, format daring, didukung Drizzle dan
SungPrinting.

Yang tidak tertulis di poster tetap kosong dan tampil "Belum ditentukan": jam mulai,
tautan ruang daring, pembicara, kuota peserta, dan biaya pendaftaran. Jangan mengisinya
dengan tebakan.

Tidak ada peserta, presensi, transaksi, atau statistik palsu di basis data.

## Desain

Palet mengikuti arahan Founder: lime `#E7F56B` dan `#DDF17A`, latar `#FFFFFF` dan
`#F5F5F3`, teks `#151515`, garis `#E8E8E5`. Satu penyesuaian: teks sekunder `#777777`
hanya mencapai rasio kontras 4,48:1 di atas putih, sedikit di bawah ambang WCAG AA,
jadi dipakai `#6B6B6B` (5,26:1). Lime dipakai sebagai latar saja, tidak pernah sebagai
warna teks. Huruf: Instrument Sans.
