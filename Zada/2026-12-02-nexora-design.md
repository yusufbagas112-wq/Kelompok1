# Nexora — Desain

Tanggal: 2 Desember 2026 · Status: menunggu persetujuan pemilik

## 1. Maksud & alasan

Nexora adalah aplikasi web berlangganan untuk organisasi mahasiswa (ormawa) dari kampus mana pun: HIMA, BEM, DPM, UKM, dan sejenisnya. Nexora dikembangkan dari DBS Management System (Apps Script, satu ormawa) menjadi satu layanan untuk banyak ormawa.

Proyek ini adalah **tugas** yang harus **siap dijual**: belum ada pembeli, tetapi hasilnya harus bisa didemokan dengan meyakinkan dan langsung menerima pelanggan pertama tanpa perombakan. Karena itu yang diutamakan:
- alur pendaftaran mandiri yang lengkap,
- halaman produk dan harga,
- data demo yang hidup,
- keamanan antar-ormawa,

lebih dulu daripada fitur tambahan.

## 2. Tujuan, bukan-tujuan, anti-tujuan

**Tujuan**
- Ormawa mendaftar sendiri, memilih templat struktur, langsung mendapat uji coba 14 hari fitur Max.
- Setiap ormawa menyusun bidang/biro/unit, jabatan, dan anggotanya sendiri.
- Fitur inti DBS tetap ada: tugas, program kerja 9 tahap, Portal Panitia, kas anggota, buku kas KM/KK bernomor, surat bernomor, aspirasi publik, pengawasan, ekspor.
- Fitur dibatasi per paket di server: Basic, Pro, Max.
- Pemilik Nexora punya panel admin: daftar ormawa, langganan, aktivasi manual, tangguhkan.
- Berjalan di paket **gratis** Cloudflare; naik ke Workers Paid (USD 5/bulan) tanpa ubah kode.

**Bukan tujuan (versi ini)**
- Pembayaran otomatis Duitku. Yang dibangun hanya tempat sambungnya (tabel, rute callback, halaman tagihan). Kredensial dan aktivasi menyusul setelah situs disetujui Duitku.
- Impor data lama DBS dari Google Sheets.
- Aplikasi Android/iOS, notifikasi email/WhatsApp otomatis, subdomain per ormawa.

**Anti-tujuan (gagal walau "jalan")**
- Data satu ormawa terlihat oleh ormawa lain.
- Admin Nexora atau pengurus non-keuangan bisa membuka rincian transaksi keuangan ormawa.
- Melewati batas gratis Cloudflare sampai aplikasi mati di tengah demo.
- Tampilan terasa seperti templat SaaS generik.

## 3. Batasan

| Batasan | Nilai |
|---|---|
| Workers Free | 100.000 permintaan/hari (aset statis tidak dihitung), **CPU 10 ms per permintaan**, 5 Cron Trigger, 50 subrequest |
| D1 Free | 500 MB per database, 5 GB total, 5 juta baris dibaca & 100.000 baris ditulis per hari; melewati batas = query gagal sampai 00.00 UTC |
| R2 Free | 10 GB, 1 juta operasi tulis & 10 juta baca per bulan; perlu metode pembayaran di akun (pemilik setuju) |
| Bahasa | Antarmuka bahasa Indonesia |
| Hukum | UU PDP: kebijakan privasi, syarat layanan, ekspor & penghapusan data ormawa |
| Lingkungan pembangun | Tanpa akses internet untuk `npm install` → kode **tanpa dependensi**; uji memakai `node:sqlite` sebagai pengganti D1 |

**Hasil ukur:** PBKDF2-SHA256 100.000 iterasi memakan ±14 ms CPU (mesin uji). Ini melewati batas 10 ms. Di paket gratis dipakai 25.000 iterasi + pepper rahasia; dinaikkan ke 100.000 setelah upgrade (hash lama dinaikkan otomatis saat login).

## 4. Pendekatan yang dipertimbangkan

| | Pendekatan | Untung | Rugi |
|---|---|---|---|
| **A (dipilih)** | Workers + satu D1 untuk semua ormawa (kolom `org_id`) + R2 | Satu tempat, gratis, laporan lintas ormawa mudah | Pemisahan data bergantung pada disiplin kode → ditutup dengan lapisan data wajib + uji kebocoran |
| B | Workers + MySQL luar via Hyperdrive | Bisa dibuka dengan alat MySQL | Vendor & biaya kedua, lebih lambat, Hyperdrive gratis hanya di paket berbayar |
| C | Workers + satu D1 per ormawa | Pemisahan paling kuat | Paket gratis hanya 10 database; migrasi skema ke ratusan DB |

Pemilik memilih "yang gratis" → A pada paket gratis.

## 5. Yang sudah diputuskan pemilik

- **Nama & merek:** Nexora, logo terlampir (pita "N" gradasi biru→ungu + bintang, wordmark navy).
- **Paket** (harga per tahun):

| | Basic | Pro | Max |
|---|---|---|---|
| Harga | Rp149.000 | Rp299.000 | Rp499.000 |
| Anggota | 40 | 120 | tanpa batas (wajar: 500) |
| Tugas, proker 9 tahap, pengumuman, kalender, direktori WA, kas anggota | ✓ | ✓ | ✓ |
| Portal Panitia, buku kas KM/KK + bukti, surat bernomor, aspirasi publik, ekspor | — | ✓ | ✓ |
| Pengawasan/inspektorat, draf LPJ PDF, arsip antar-kepengurusan | — | — | ✓ |
| Penyimpanan berkas* | 200 MB | 1 GB | 3 GB |

Uji coba 14 hari = fitur Max, tanpa pembayaran.

\*Kuota diturunkan dari usulan awal (1/5/20 GB) karena R2 gratis 10 GB dibagi semua ormawa. Kuota dinaikkan setelah upgrade.

- **Struktur organisasi** bisa diubah tiap ormawa. Templat disediakan: GDO DBS (11 unit), BEM (kementerian), HIMA standar, UKM.
- **Platform:** Cloudflare (Workers, D1, R2). **Pembayaran:** Duitku, menyusul.

## 6. Rancangan

### 6.1 Bentuk deploy
- Satu Worker (`worker.js`) melayani situs publik, aplikasi, dan API `/api/*`.
- Frontend dibundel ke dalam Worker. Deploy bisa dengan `wrangler deploy` **atau** tempel satu file di editor dasbor Cloudflare, mirip alur Apps Script sebelumnya.
- `schema.sql` dijalankan sekali di konsol D1.
- Binding yang dipakai: `DB` (D1), `FILES` (R2). Secret: `PEPPER`, `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD` (bootstrap, wajib ganti saat login pertama).
- Alamat awal: `nexora.<akun>.workers.dev`. Domain sendiri ditambahkan kapan saja tanpa ubah kode.

### 6.2 Akun & multi-ormawa
- **Akun** global berbasis email/username. Satu orang bisa anggota beberapa ormawa (umum di mahasiswa) → setelah login memilih ormawa. Ini pola yang sama dengan pemilih program di Portal Panitia.
- **Keanggotaan** (`memberships`) menyimpan ormawa, unit, jabatan, status.
- **Sesi:** token acak di cookie `HttpOnly; Secure; SameSite=Lax`, hash token di D1, 12 jam bergeser, kunci setelah 5 gagal.
  - Ormawa aktif disimpan di sesi dan **tidak pernah** diambil dari isi permintaan browser.
  - Tidak memakai localStorage untuk autentikasi.
- **Portal Panitia:** akun panitia non-anggota per program, seperti versi DBS.

### 6.3 Pemisahan data
- Setiap tabel milik ormawa punya `org_id`. Akses hanya lewat fungsi `q(ctx, sql, ...)` yang menolak SQL tanpa `org_id = ?` dan selalu mengikat `ctx.orgId` dari sesi.
- Berkas R2 berkunci `org/<org_id>/...`. Unduhan lewat Worker setelah cek izin. Tidak ada URL publik.
- Uji khusus: ormawa B mencoba membaca/mengubah setiap jenis data ormawa A lewat setiap rute → harus ditolak.

### 6.4 Struktur & hak akses (generalisasi dari DBS)
- **Unit** ormawa punya *jenis*: `PIMPINAN`, `SEKRETARIAT`, `KEUANGAN`, `PENGAWAS`, `BIDANG`. Nama bebas.
- **Jabatan** punya *tingkat*: Ketua umum, Wakil, Ketua unit, Wakil unit, Staf.
- Hak akses diturunkan dari jenis unit + tingkat jabatan, meniru aturan DBS. Contoh:
  - rincian keuangan hanya untuk anggota unit `KEUANGAN`;
  - ketua umum hanya melihat ringkasan keuangan;
  - admin ormawa tidak otomatis bisa membuka keuangan.
- Pengecualian per orang tetap bisa diberikan, kecuali hak keuangan.
- **Modul tupoksi** DBS (surat, mitra, konten, aspirasi, peluang, temuan, dll.) menjadi katalog modul. Templat mengaktifkan modul ke unit yang cocok; admin ormawa bisa mengaktifkan atau mematikan modul per unit.

### 6.5 Langganan & batas paket
- Tabel `subscriptions` (paket, status `TRIAL/AKTIF/TENGGANG/BERAKHIR/DITANGGUHKAN`, mulai, berakhir) dan `invoices` (nomor, nominal, status, referensi Duitku).
- Gerbang fitur & kuota diperiksa di server: modul, jumlah anggota aktif, total byte R2 per ormawa.
- Siklus status:
  - Habis masa berlaku → **tenggang 7 hari**.
  - Lalu **hanya-baca 30 hari**; ekspor tetap bisa.
  - Data dihapus 90 hari setelah berakhir, dengan peringatan di aplikasi.
- Sampai Duitku aktif: tombol "Bayar" membuat tagihan dan menampilkan instruksi transfer. Admin Nexora mengaktifkan secara manual.
- Rute `POST /api/billing/duitku/callback` disiapkan dengan verifikasi tanda tangan; dinyalakan setelah kredensial ada.

### 6.6 Pekerjaan terjadwal
- Pengingat (deadline, kas jatuh tempo, temuan) dihitung **saat anggota membuka aplikasi**, bukan oleh cron, karena cron gratis hanya 10 ms CPU.
- Satu Cron Trigger harian memperbarui status langganan dalam batch kecil.

### 6.7 Halaman
- **Publik:**
  - Beranda produk.
  - Harga.
  - Daftar ormawa: nama, kampus, jenis, templat, akun pengurus pertama.
  - Masuk, lupa password.
  - Portal Panitia.
  - Form aspirasi publik per ormawa (`/a/<slug-ormawa>`).
  - Kebijakan privasi, Syarat layanan.
- **Aplikasi ormawa:** seluruh halaman DBS yang digeneralisasi, ditambah:
  - Pengaturan ormawa: profil, logo, warna aksen, struktur, modul, anggota & undangan.
  - Langganan & tagihan.
- **Panel Nexora:** ormawa, langganan, tagihan, aktivasi/penangguhan, statistik pemakaian terhadap batas gratis Cloudflare.

### 6.8 Tampilan
- Merek Nexora memakai warna logo: gradasi biru→ungu dan navy.
- Tiap ormawa memasang logo & satu warna aksen di ruang kerjanya.
- Arah visual detail diputuskan lewat mockup bersama pemilik sebelum UI dibangun.

### 6.9 Data demo
- Tombol "Coba demo" di beranda produk membuka ormawa contoh siap pakai (berbasis data DBS), hanya-baca.
- Demo di-reset setiap hari oleh cron.

### 6.10 Pengujian
- Uji backend berbasis skenario dibawa dari 354 uji DBS, diadaptasi, ditambah uji kebocoran antar-ormawa dan gerbang paket. Berjalan di Node dengan `node:sqlite` sebagai D1 dan Map sebagai R2.
- Uji antarmuka Playwright terhadap server lokal yang menjalankan `worker.fetch`.

## 7. Diserahkan ke pembangun
- Struktur file kode, nama tabel/kolom, indeks.
- Format nomor tagihan dan nomor surat per ormawa.
- Detail kompresi gambar (target ≤300 KB per bukti).
- Isi lengkap templat BEM/HIMA/UKM, berdasarkan struktur umum ormawa Indonesia.
- Isi teks kebijakan privasi & syarat layanan, sebagai draf yang perlu ditinjau pemilik.

## 8. Risiko
- **Hashing password** di paket gratis lebih lemah dari ideal (25.000 iterasi). Dikompensasi pepper rahasia + penguncian login; dinaikkan saat upgrade.
- **Batas harian D1.** Kalau demo kelas ramai dan menembus 100.000 tulis/hari, aplikasi berhenti menulis sampai 07.00 WIB. Dipantau di panel Nexora.
- **Persetujuan Duitku** di luar kendali; aktivasi manual adalah cadangan.
