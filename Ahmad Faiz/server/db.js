const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./security');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, 'magangmatch.db'));
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('student','employer')),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  campus TEXT,
  major TEXT,
  grad_year INTEGER,
  company TEXT,
  company_website TEXT,
  skills TEXT NOT NULL DEFAULT '[]',
  cities TEXT NOT NULL DEFAULT '[]',
  remote_only INTEGER NOT NULL DEFAULT 0,
  bio TEXT,
  plan TEXT NOT NULL DEFAULT 'free',
  plan_updated_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  city TEXT NOT NULL,
  category TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('magang','part-time','fresh-graduate','remote')),
  remote INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 1,
  stipend_min INTEGER NOT NULL DEFAULT 0,
  stipend_max INTEGER NOT NULL DEFAULT 0,
  duration_months INTEGER NOT NULL DEFAULT 3,
  description TEXT NOT NULL,
  requirements TEXT NOT NULL DEFAULT '[]',
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'applied'
    CHECK (status IN ('applied','reviewed','interview','offer','rejected','withdrawn')),
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (job_id, student_id)
);

CREATE TABLE IF NOT EXISTS bookmarks (
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (student_id, job_id)
);

CREATE TABLE IF NOT EXISTS cvs (
  student_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  headline TEXT,
  summary TEXT,
  education TEXT,
  experience TEXT,
  projects TEXT,
  skills TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product TEXT NOT NULL,
  amount INTEGER NOT NULL,
  method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS billing_usage (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  free_used INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_city ON jobs(city);
CREATE INDEX IF NOT EXISTS idx_jobs_category ON jobs(category);
CREATE INDEX IF NOT EXISTS idx_apps_student ON applications(student_id);
CREATE INDEX IF NOT EXISTS idx_apps_job ON applications(job_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
`);

const isoDaysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

function seed() {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (count > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (role,name,email,password_hash,campus,major,grad_year,company,company_website,skills,cities,remote_only,bio,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const insertJob = db.prepare(`
    INSERT INTO jobs (employer_id,title,company,city,category,type,remote,paid,stipend_min,stipend_max,duration_months,description,requirements,verified,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  // node:sqlite (DatabaseSync) tidak menyediakan helper .transaction(), jadi pakai SQL eksplisit.
  db.exec('BEGIN IMMEDIATE');
  try {
    const studentId = insertUser.run(
      'student', 'Nadia Putri', 'mahasiswa@magangmatch.id', hashPassword('Mahasiswa123!'),
      'Universitas Gadjah Mada', 'Teknik Informatika', 2027, null, null,
      JSON.stringify(['JavaScript','React','SQL','Figma','Python']),
      JSON.stringify(['Yogyakarta','Jakarta','Bandung']), 0,
      'Mahasiswa tingkat akhir yang tertarik pada produk digital dan data.',
      isoDaysAgo(120)
    ).lastInsertRowid;

    const employers = [
      ['Bukalapak', 'https://bukalapak.com', 'Andi Wijaya', 'employer1@magangmatch.id', 'Perusahaan123!', 'Jakarta'],
      ['GoTo', 'https://goto.id', 'Sari Damayanti', 'employer2@magangmatch.id', 'Perusahaan123!', 'Jakarta'],
      ['Telkom University', 'https://telkomuniversity.ac.id', 'Dr. Rina Sari', 'employer3@magangmatch.id', 'Perusahaan123!', 'Bandung'],
      ['Traveloka', 'https://traveloka.com', 'Budi Santoso', 'employer4@magangmatch.id', 'Perusahaan123!', 'Jakarta']
    ].map(([company, website, name, email, password, city]) =>
      insertUser.run('employer', name, email, hashPassword(password), null, null, null,
        company, website, '[]', JSON.stringify([city]), 0, '', isoDaysAgo(150)).lastInsertRowid
    );

    const jobs = [
      ['Front-end Engineering Intern', 'Bukalapak', 'Jakarta', 'Teknologi', 'magang', 1, 1, 2500000, 3500000, 4,
       'Bantu tim UI mengembangkan dashboard internal berbasis React. Kamu akan bekerja bersama mentor engineering, mengikuti code review, dan dilibatkan dari perencanaan sampai deploy.',
       ['Mahasiswa aktif S1 Teknik Informatika / Ilmu Komputer','Paham HTML, CSS, JavaScript dasar','Portofolio proyek (GitHub wajib)','Available 3–4 bulan']],
      ['Data Analyst Intern', 'GoTo', 'Jakarta', 'Data', 'magang', 0, 1, 3000000, 4000000, 3,
       'Mendukung tim Growth dalam analisis funnel pengguna, menyiapkan dashboard harian, dan membuat rekomendasi berbasis data untuk campaign.',
       ['Familiar dengan SQL & spreadsheet','Pernah memakai Python untuk analisis (pandas)','Teliti dan nyaman dengan angka','Bisa hadir kantor 4 hari/minggu']],
      ['UI/UX Design Intern', 'Telkom University', 'Bandung', 'Desain', 'magang', 1, 1, 1500000, 2000000, 3,
       'Terlibat dalam riset pengguna dan pembuatan prototype untuk aplikasi layanan kampus. Output akan dipresentasikan ke tim produk.',
       ['Portofolio desain UI/UX','Menguasai Figma','Paham riset pengguna dasar','Mahasiswa semester 5 ke atas']],
      ['Backend Engineering Intern (Go)', 'Traveloka', 'Jakarta', 'Teknologi', 'magang', 0, 1, 3500000, 5000000, 6,
       'Ikut membangun microservice untuk layanan pemesanan. Fokus pada API design, testing, dan observability dengan pendampingan senior engineer.',
       ['Paham satu bahasa backend (Go/Java/Node)','Dasar REST API & database relasional','Git & collaborative workflow','Magang minimal 6 bulan']],
      ['Marketing & Content Intern', 'Bukalapak', 'Yogyakarta', 'Marketing', 'magang', 1, 1, 1800000, 2500000, 3,
       'Buat konten edukasi untuk UMKM mitra, kelola kalender konten, dan bantu analisis performa kampanye media sosial.',
       ['Minat pada pemasaran digital','Bisa menulis dengan baik','Familiar dengan Canva / CapCut','Aktif di organisasi kampus menjadi nilai plus']],
      ['Product Management Intern', 'GoTo', 'Jakarta', 'Produk', 'magang', 0, 1, 3000000, 4000000, 4,
       'Dampingi PM dalam discovery kebutuhan pengguna, penyusunan PRD, dan koordinasi dengan tim desain serta engineering.',
       ['Mahasiswa semester 6 ke atas','Pernah mengerjakan proyek berbasis tim','Penalaran analitis & komunikasi baik','Bisa join hybrid di Jakarta']],
      ['QA Automation Intern', 'Traveloka', 'Bandung', 'Teknologi', 'magang', 1, 1, 2500000, 3200000, 4,
       'Membantu automation regression test dan pelaporan bug. Peluang besar untuk belajar CI/CD di lingkungan produksi.',
       ['Paham dasar testing perangkat lunak','JavaScript / Python dasar','Teliti & dokumenter','Bisa bekerja remote dari Bandung']],
      ['HR & People Operations Intern', 'Telkom University', 'Bandung', 'HR', 'magang', 0, 1, 1200000, 1800000, 3,
       'Bantu proses rekrutmen mahasiswa asisten dosen, administrasi pelatihan, dan inisiatif engagement karyawan.',
       ['Mahasiswa Manajemen / Psikologi / Komunikasi','Rapi & nyaman dengan administrasi','Bisa menjaga kerahasiaan data']],
      ['Finance Intern', 'Bukalapak', 'Jakarta', 'Keuangan', 'magang', 0, 1, 2200000, 2800000, 3,
       'Mendukung rekonsiliasi transaksi harian dan persiapan laporan bulanan tim finance.',
       ['Mahasiswa Akuntansi / Keuangan','Paham Excel (vlookup, pivot)','Teliti dan disiplin']],
      ['UX Research Intern (Remote)', 'Traveloka', 'Yogyakarta', 'Desain', 'remote', 1, 1, 2000000, 3000000, 4,
       'Kerja penuh remote: bantu wawancara pengguna, coding data kualitatif, dan sintesis insight untuk tim desain.',
       ['Paham metode wawancara & survei','Bahasa Indonesia & Inggris aktif','Nyaman bekerja asynchronous']],
      ['IT Support Intern', 'Telkom University', 'Bandung', 'Teknologi', 'magang', 0, 0, 0, 0, 3,
       'Bantu mahasiswa dan dosen mengatasi kendala teknis SIAKAD dan konektivitas kampus. Uang saku berupa konversi SKS.',
       ['Mahasiswa Teknik Informatika / Sistem Informasi','Komunikasi sabar & jelas','Bersedia jadwal shift kampus']],
      ['Business Development Intern', 'GoTo', 'Surabaya', 'Bisnis', 'magang', 0, 1, 2000000, 2600000, 3,
       'Bantu eksplorasi mitra UMKM di Jawa Timur, menyiapkan materi pitch, dan mendampingi proses onboarding.',
       ['Mahasiswa Manajemen / Ekonomi','Berani menghubungkan orang baru','Bisa mobile ke lokasi mitra']]
    ];

    jobs.forEach((j, i) => {
      const [title, company, city, category, type, remote, paid, min, max, months, description, requirements] = j;
      const employerIdx = i % employers.length;
      insertJob.run(employers[employerIdx], title, company, city, category, type, remote, paid, min, max,
        months, description, JSON.stringify(requirements), i === 10 ? 0 : 1, isoDaysAgo(i + 1));
    });

    db.prepare(`INSERT INTO applications (job_id,student_id,status,note,created_at,updated_at) VALUES (?,?,?,?,?,?)`)
      .run(1, studentId, 'interview', 'Sudah interview HR, menunggu technical test.', isoDaysAgo(5), isoDaysAgo(2));
    db.prepare(`INSERT INTO applications (job_id,student_id,status,note,created_at,updated_at) VALUES (?,?,?,?,?,?)`)
      .run(3, studentId, 'reviewed', 'Portofolio sudah dikirim via email.', isoDaysAgo(3), isoDaysAgo(3));
    db.prepare(`INSERT INTO applications (job_id,student_id,status,note,created_at,updated_at) VALUES (?,?,?,?,?,?)`)
      .run(10, studentId, 'applied', 'Melamar lewat MagangMatch.', isoDaysAgo(1), isoDaysAgo(1));

    [2, 6, 9].forEach((jobId) => db.prepare('INSERT INTO bookmarks (student_id,job_id,created_at) VALUES (?,?,?)')
      .run(studentId, jobId, isoDaysAgo(2)));

    db.prepare(`INSERT INTO cvs (student_id,headline,summary,education,experience,projects,skills,updated_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(
      studentId,
      'Front-end Developer & Product-minded CS Student',
      'Mahasiswa Teknik Informatika UGM semester 7 dengan pengalaman membangun aplikasi web responsif dan antarmuka berbasis data. Tertarik pada produk yang membantu mahasiswa Indonesia.',
      'S1 Teknik Informatika, Universitas Gadjah Mada (2023–2027) | IPK 3,72',
      'Asisten Praktikum Web Development (2025) — membimbing 40 mahasiswa dasar HTML/CSS/JS.\nStaff IT HIMA Teknik (2024–2025) — mengelola website organisasi.',
      'MagangMatch — prototype platform pencarian magang dengan fitur matching (React, Node).\nSkripsi: Sistem rekomendasi lowongan berbasis kemampuan mahasiswa.',
      'JavaScript, React, SQL, Python, Figma, Git',
      isoDaysAgo(4)
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Migrasi ringan untuk database yang dibuat sebelum kolom plan/payments ditambahkan.
try {
  db.exec('ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT "free"');
} catch { /* kolom sudah ada */ }
try {
  db.exec('ALTER TABLE users ADD COLUMN plan_updated_at TEXT');
} catch { /* kolom sudah ada */ }

seed();

module.exports = db;
