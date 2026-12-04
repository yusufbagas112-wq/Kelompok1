const path = require('node:path');
const express = require('express');
const db = require('./db');
const { attachUser, requireAuth, csrfGuard, register, login, logout, me } = require('./auth');
const { scoreJob } = require('./matching');
const { safeJson } = require('./security');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(csrfGuard);
app.use(attachUser);

constiso = () => new Date().toISOString();
const FREE_APPLY_LIMIT = 2;
const PLUS_PRICE = 3000;

function billingStatus(userId) {
  const row = db.prepare('SELECT plan FROM users WHERE id = ?').get(userId);
  const used = db.prepare("SELECT COUNT(*) AS n FROM applications WHERE student_id = ? AND status != 'withdrawn'").get(userId).n;
  const plan = row?.plan || 'free';
  const limit = plan === 'plus' ? null : FREE_APPLY_LIMIT;
  const remaining = plan === 'plus' ? null : Math.max(0, FREE_APPLY_LIMIT - used);
  return { plan, free_limit: FREE_APPLY_LIMIT, used, remaining, price: PLUS_PRICE, can_apply: plan === 'plus' || used < FREE_APPLY_LIMIT };
}

function jobView(row, user) {
  const { score, reasons } = scoreJob(user, row);
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    city: row.city,
    category: row.category,
    type: row.type,
    remote: !!row.remote,
    paid: !!row.paid,
    stipend_min: row.stipend_min,
    stipend_max: row.stipend_max,
    duration_months: row.duration_months,
    description: row.description,
    requirements: safeJson(row.requirements),
    verified: !!row.verified,
    created_at: row.created_at,
    match: score,
    match_reasons: reasons,
    applicant_count: db.prepare('SELECT COUNT(*) AS n FROM applications WHERE job_id = ?').get(row.id).n
  };
}

/* ---------- Auth ---------- */
app.post('/api/auth/register', register);
app.post('/api/auth/login', login);
app.post('/api/auth/logout', logout);
app.get('/api/auth/me', me);

/* ---------- Jobs ---------- */
app.get('/api/jobs', (req, res) => {
  const { q = '', city = '', category = '', type = '', remote = '', paid = '', verified = '', minMatch = '0', sort = 'match' } = req.query;
  const user = req.user;
  const rows = db.prepare(`
    SELECT * FROM jobs
    WHERE verified = 1 OR employer_id = ?
    ORDER BY created_at DESC
  `).all(user?.role === 'employer' ? user.id : -1);

  const needle = String(q).trim().toLowerCase();
  let jobs = rows
    .filter((j) => !city || j.city === city)
    .filter((j) => !category || j.category === category)
    .filter((j) => !type || j.type === type)
    .filter((j) => remote !== '1' || j.remote === 1)
    .filter((j) => paid !== '1' || j.paid === 1)
    .filter((j) => verified !== '1' || j.verified === 1)
    .filter((j) => !needle || `${j.title} ${j.company} ${j.description} ${safeJson(j.requirements).join(' ')}`.toLowerCase().includes(needle))
    .map((j) => jobView(j, user))
    .filter((j) => j.match >= Number(minMatch || 0));

  if (sort === 'newest') jobs.sort((a, b) => b.created_at.localeCompare(a.created_at));
  else if (sort === 'stipend') jobs.sort((a, b) => b.stipend_max - a.stipend_max);
  else jobs.sort((a, b) => b.match - a.match);

  let appliedIds = [];
  let bookmarkIds = [];
  if (user?.role === 'student') {
    appliedIds = db.prepare('SELECT job_id FROM applications WHERE student_id = ?').all(user.id).map((r) => r.job_id);
    bookmarkIds = db.prepare('SELECT job_id FROM bookmarks WHERE student_id = ?').all(user.id).map((r) => r.job_id);
  }
  jobs = jobs.map((j) => ({
    ...j,
    applied: appliedIds.includes(j.id),
    bookmarked: bookmarkIds.includes(j.id)
  }));

  res.json({ jobs });
});

app.get('/api/jobs/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(Number(req.params.id));
  if (!row || (!row.verified && row.employer_id !== req.user?.id)) {
    return res.status(404).json({ error: 'Lowongan tidak ditemukan.' });
  }
  const job = jobView(row, req.user);
  if (req.user?.role === 'student') {
    job.applied = !!db.prepare('SELECT 1 FROM applications WHERE job_id = ? AND student_id = ?').get(row.id, req.user.id);
    job.bookmarked = !!db.prepare('SELECT 1 FROM bookmarks WHERE job_id = ? AND student_id = ?').get(row.id, req.user.id);
  }
  res.json({ job });
});

app.post('/api/jobs', requireAuth('employer'), (req, res) => {
  const b = req.body || {};
  const required = ['title', 'company', 'city', 'category', 'description'];
  const missing = required.filter((k) => !String(b[k] || '').trim());
  if (missing.length) return res.status(400).json({ error: `Wajib diisi: ${missing.join(', ')}.` });

  const info = db.prepare(`
    INSERT INTO jobs (employer_id,title,company,city,category,type,remote,paid,stipend_min,stipend_max,duration_months,description,requirements,verified,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0,?)
  `).run(
    req.user.id, String(b.title).trim(), String(b.company).trim(), String(b.city).trim(),
    String(b.category).trim(), ['magang','part-time','fresh-graduate','remote'].includes(b.type) ? b.type : 'magang',
    b.remote ? 1 : 0, b.paid ? 1 : 0, Number(b.stipend_min || 0), Number(b.stipend_max || 0),
    Number(b.duration_months || 3), String(b.description).trim(),
    JSON.stringify(Array.isArray(b.requirements) ? b.requirements.filter(Boolean).map(String) : []),
    constiso()
  );
  res.status(201).json({ id: Number(info.lastInsertRowid), verified: false });
});

/* ---------- Applications ---------- */
app.get('/api/applications', requireAuth(), (req, res) => {
  if (req.user.role === 'student') {
    const applications = db.prepare(`
      SELECT a.*, j.title, j.company, j.city, j.category, j.remote, j.verified, j.stipend_max
      FROM applications a JOIN jobs j ON j.id = a.job_id
      WHERE a.student_id = ? ORDER BY a.updated_at DESC
    `).all(req.user.id);
    return res.json({ applications });
  }
  const applications = db.prepare(`
    SELECT a.*, j.title, j.company, j.city, j.category, u.name AS student_name,
           u.campus, u.major, u.email AS student_email, u.skills AS student_skills
    FROM applications a
    JOIN jobs j ON j.id = a.job_id
    JOIN users u ON u.id = a.student_id
    WHERE j.employer_id = ? ORDER BY a.updated_at DESC
  `).all(req.user.id).map((a) => ({ ...a, student_skills: safeJson(a.student_skills) }));
  res.json({ applications });
});

app.post('/api/applications', requireAuth('student'), (req, res) => {
  const jobId = Number(req.body?.jobId);
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
  if (!job || (!job.verified && job.employer_id !== req.user.id)) {
    return res.status(404).json({ error: 'Lowongan tidak ditemukan atau belum terverifikasi.' });
  }
  const duplicate = db.prepare('SELECT 1 FROM applications WHERE job_id = ? AND student_id = ?').get(jobId, req.user.id);
  if (duplicate) return res.status(409).json({ error: 'Kamu sudah melamar lowongan ini.' });

  const billing = billingStatus(req.user.id);
  if (!billing.can_apply) {
    return res.status(402).json({
      error: `Kuota gratis habis (${billing.used}/${billing.free_limit}). Upgrade ke MagangMatch Plus Rp${PLUS_PRICE.toLocaleString('id-ID')} untuk lanjut melamar.`,
      code: 'PAYWALL',
      billing
    });
  }

  const now = constiso();
  const info = db.prepare(`
    INSERT INTO applications (job_id,student_id,status,note,created_at,updated_at)
    VALUES (?,?, 'applied', ?, ?, ?)
  `).run(jobId, req.user.id, String(req.body?.note || '').slice(0, 500), now, now);
  res.status(201).json({ id: Number(info.lastInsertRowid), billing: billingStatus(req.user.id) });
});

app.patch('/api/applications/:id/status', requireAuth('employer'), (req, res) => {
  const allowed = ['applied', 'reviewed', 'interview', 'offer', 'rejected'];
  const status = req.body?.status;
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Status tidak valid.' });
  const appRow = db.prepare(`
    SELECT a.id FROM applications a JOIN jobs j ON j.id = a.job_id
    WHERE a.id = ? AND j.employer_id = ?
  `).get(Number(req.params.id), req.user.id);
  if (!appRow) return res.status(404).json({ error: 'Lamaran tidak ditemukan.' });
  db.prepare('UPDATE applications SET status = ?, updated_at = ? WHERE id = ?').run(status, constiso(), appRow.id);
  res.json({ ok: true });
});

app.delete('/api/applications/:id', requireAuth('student'), (req, res) => {
  const info = db.prepare("UPDATE applications SET status = 'withdrawn', updated_at = ? WHERE id = ? AND student_id = ?")
    .run(constiso(), Number(req.params.id), req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Lamaran tidak ditemukan.' });
  res.json({ ok: true });
});

/* ---------- Billing ---------- */
app.get('/api/billing/status', requireAuth('student'), (req, res) => {
  res.json({ billing: billingStatus(req.user.id) });
});

app.post('/api/billing/upgrade', requireAuth('student'), (req, res) => {
  const { product = 'plus', method = 'simulasi' } = req.body || {};
  if (product !== 'plus') return res.status(400).json({ error: 'Produk tidak dikenal.' });
  const now = constiso();
  db.prepare('UPDATE users SET plan = ?, plan_updated_at = ? WHERE id = ?').run('plus', now, req.user.id);
  db.prepare('INSERT INTO payments (user_id,product,amount,method,status,created_at) VALUES (?,?,?,?,?,?)')
    .run(req.user.id, 'MagangMatch Plus', PLUS_PRICE, String(method).slice(0, 40), 'paid', now);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({
    ok: true,
    message: 'Pembayaran simulasi berhasil. Akun kamu sekarang MagangMatch Plus.',
    billing: billingStatus(req.user.id),
    user: require('./auth').publicUser(user)
  });
});

/* ---------- Bookmarks ---------- */
app.get('/api/bookmarks', requireAuth('student'), (req, res) => {
  const ids = db.prepare('SELECT job_id FROM bookmarks WHERE student_id = ?').all(req.user.id).map((r) => r.job_id);
  res.json({ ids });
});

app.post('/api/bookmarks/:jobId', requireAuth('student'), (req, res) => {
  const jobId = Number(req.params.jobId);
  const existing = db.prepare('SELECT 1 FROM bookmarks WHERE student_id = ? AND job_id = ?').get(req.user.id, jobId);
  if (existing) {
    db.prepare('DELETE FROM bookmarks WHERE student_id = ? AND job_id = ?').run(req.user.id, jobId);
    return res.json({ bookmarked: false });
  }
  db.prepare('INSERT INTO bookmarks (student_id,job_id,created_at) VALUES (?,?,?)').run(req.user.id, jobId, constiso());
  res.json({ bookmarked: true });
});

/* ---------- Profile & CV ---------- */
app.patch('/api/profile', requireAuth('student'), (req, res) => {
  const b = req.body || {};
  const list = (v) => JSON.stringify(Array.isArray(v) ? v.filter(Boolean).map((x) => String(x).trim()).filter(Boolean) : []);
  db.prepare(`
    UPDATE users SET name=?, campus=?, major=?, grad_year=?, skills=?, cities=?, remote_only=?, bio=? WHERE id=?
  `).run(
    String(b.name || req.user.name).trim(), String(b.campus || ''), String(b.major || ''),
    b.grad_year ? Number(b.grad_year) : null, list(b.skills), list(b.cities), b.remote_only ? 1 : 0,
    String(b.bio || '').slice(0, 1000), req.user.id
  );
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: require('./auth').publicUser(row) });
});

app.get('/api/cv', requireAuth('student'), (req, res) => {
  const row = db.prepare('SELECT * FROM cvs WHERE student_id = ?').get(req.user.id);
  res.json({ cv: row || {} });
});

app.put('/api/cv', requireAuth('student'), (req, res) => {
  const b = req.body || {};
  db.prepare(`
    INSERT INTO cvs (student_id,headline,summary,education,experience,projects,skills,updated_at)
    VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(student_id) DO UPDATE SET
      headline=excluded.headline, summary=excluded.summary, education=excluded.education,
      experience=excluded.experience, projects=excluded.projects, skills=excluded.skills,
      updated_at=excluded.updated_at
  `).run(
    req.user.id, String(b.headline || ''), String(b.summary || ''), String(b.education || ''),
    String(b.experience || ''), String(b.projects || ''), String(b.skills || ''), constiso()
  );
  res.json({ ok: true });
});

/* ---------- Stats ---------- */
app.get('/api/stats', requireAuth(), (req, res) => {
  if (req.user.role === 'student') {
    const rows = db.prepare('SELECT status, COUNT(*) AS n FROM applications WHERE student_id = ? GROUP BY status').all(req.user.id);
    res.json({ stats: Object.fromEntries(rows.map((r) => [r.status, r.n])) });
  } else {
    const jobs = db.prepare('SELECT COUNT(*) AS n FROM jobs WHERE employer_id = ?').get(req.user.id).n;
    const apps = db.prepare(`
      SELECT COUNT(*) AS n FROM applications a JOIN jobs j ON j.id = a.job_id WHERE j.employer_id = ?
    `).get(req.user.id).n;
    res.json({ stats: { jobs, applications: apps } });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'magangmatch' }));

/* ---------- Static & fallback ---------- */
app.use(express.static(path.join(__dirname, '..', 'public'), { index: 'index.html' }));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`MagangMatch berjalan di http://localhost:${PORT}`));
}

module.exports = app;
