# Ahmad Faiz — MagangMatch

Dua hasil kerja dalam folder ini:

1. [`riset-15-masalah-mahasiswa-saas.html`](riset-15-masalah-mahasiswa-saas.html) — riset 15 masalah mahasiswa yang bisa diselesaikan dengan SaaS (self-contained HTML).
2. **MagangMatch** — aplikasi full-stack marketplace magang terverifikasi (backend Express + SQLite, frontend vanilla JS).

---

## MagangMatch

MagangMatch membantu mahasiswa mencari magang yang cocok dan melacak seluruh pipeline lamaran. Fokus utamanya: **lowongan terverifikasi**, **skor kecocokan otomatis**, **dashboard ATS pribadi**, dan **CV builder ATS-friendly**.

### Fitur

**Mahasiswa**
- Register/login dengan session cookie + password `scrypt`.
- Katalog lowongan terverifikasi dengan filter kota, kategori, jenis, remote, uang saku, dan pencarian teks.
- Match score 0–100 dari skill, kota, preferensi remote, jurusan, dan kompensasi (disertai alasan skor).
- Bookmark lowongan dan lamaran sekali klik (anti-duplikat).
- **Produk digital yang dijual:** 2 lamaran gratis, lalu paywall **MagangMatch Plus Rp3.000** (pembayaran simulasi) untuk lamaran tanpa batas.
- Dashboard pipeline: `Dikirim → Ditinjau → Interview → Offer`, lengkap dengan statistik, kartu kuota/Plus, dan tombol batalkan lamaran.
- Profile editor (skill & kota dipakai ulang untuk menghitung skor).
- CV builder dengan preview langsung dan unduh `.txt`.

**Perusahaan / Kampus**
- Register/login sebagai employer.
- Pasang lowongan baru (default menunggu verifikasi, hanya terlihat oleh pemiliknya).
- Lihat pendaftar + skill mereka, lalu update status lamaran (`applied/reviewed/interview/offer/rejected`).
- Ringkasan jumlah lowongan dan pendaftar.

### Teknologi

- Node.js **>= 22.5** (memakai modul bawaan `node:sqlite`; bersifat experimental, warning disembunyikan lewat flag `--no-warnings`).
- Express 4.
- SQLite di `data/magangmatch.db` (dibuat otomatis, WAL enabled).
- Frontend HTML/CSS/JS tanpa build step.

### Cara menjalankan

Masuk ke folder ini dulu:

```bash
cd "Ahmad Faiz"
npm install
npm start
```

Lalu buka **http://localhost:3000**.

Mode development dengan auto-restart:

```bash
npm run dev
```

Set port lain:

```bash
PORT=4000 npm start
```

> Di Windows/PowerShell yang melarang `npm.ps1`, pakai `npm.cmd install` dan `node --no-warnings server/app.js`, atau panggil path `npm.cmd` eksplisit.

### Akun demo

Dataset contoh (12 lowongan, 3 lamaran, 3 bookmark, 1 CV) otomatis di-seed sekali saat database masih kosong.

| Peran | Email | Password |
| --- | --- | --- |
| Mahasiswa | `mahasiswa@magangmatch.id` | `Mahasiswa123!` |
| Perusahaan | `employer1@magangmatch.id` | `Perusahaan123!` |

Akun employer lain: `employer2@magangmatch.id`, `employer3@magangmatch.id`, `employer4@magangmatch.id` dengan password `Perusahaan123!`.

Tombol **Coba akun demo** di hero langsung login sebagai mahasiswa. Di modal login juga ada shortcut isi otomatis untuk akun mahasiswa/perusahaan.

### Struktur

```text
Ahmad Faiz/
├── README.md
├── riset-15-masalah-mahasiswa-saas.html
├── package.json
├── .gitignore
├── public/
│   ├── index.html        # SPA + semua section
│   ├── styles.css        # styling responsif
│   └── app.js            # state, fetch API, event handling
├── server/
│   ├── app.js            # routes & API
│   ├── auth.js           # register/login/logout/session/CSRF guard
│   ├── db.js             # schema + seed idempoten
│   ├── matching.js       # algoritma skor kecocokan
│   └── security.js       # scrypt, token, cookie, JSON helpers
└── data/                 # SQLite (diabaikan git)
```

### Endpoint ringkas

| Method | Endpoint | Akses | Fungsi |
| --- | --- | --- | --- |
| GET | `/api/health` | publik | Health check |
| POST | `/api/auth/register` | publik | Buat akun student/employer |
| POST | `/api/auth/login` | publik | Login + Set-Cookie session |
| POST | `/api/auth/logout` | publik | Hapus session |
| GET | `/api/auth/me` | publik | User saat ini (atau `null`) |
| GET | `/api/jobs` | publik | Filter + skor kecocokan + status applied/bookmarked |
| GET | `/api/jobs/:id` | publik | Detail lowongan + alasan skor |
| POST | `/api/jobs` | employer | Pasang lowongan (unverified) |
| GET | `/api/applications` | user | Lamaran milik student / pendaftar employer |
| POST | `/api/applications` | student | Lamar lowongan |
| PATCH | `/api/applications/:id/status` | employer | Update status pendaftar |
| DELETE | `/api/applications/:id` | student | Batalkan lamaran |
| GET/POST | `/api/bookmarks` `/api/bookmarks/:jobId` | student | Lihat/toggle bookmark |
| PATCH | `/api/profile` | student | Simpan profil & preferensi |
| GET/PUT | `/api/cv` | student | Ambil/simpan CV |
| GET | `/api/stats` | user | Statistik sesuai peran |

Semua perubahan data memakai cookie `HttpOnly` + `SameSite=Lax` dan guard `Origin` sederhana untuk perlindungan CSRF dasar.

### Catatan keamanan

Ini prototype untuk demo/portfolio: belum ada verifikasi email, rate limiting, sandbox upload berkas, atau panel admin verifikasi lowongan. Jangan dipakai untuk data produksi tanpa hardening tersebut.
