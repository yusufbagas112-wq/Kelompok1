const db = require('./db');
const { hashPassword, verifyPassword, newToken, parseCookies, safeJson } = require('./security');

const COOKIE = 'mm_session';
const MAX_AGE = 7 * 24 * 60 * 60; // 7 hari

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    email: row.email,
    campus: row.campus || '',
    major: row.major || '',
    grad_year: row.grad_year || null,
    company: row.company || '',
    company_website: row.company_website || '',
    skills: safeJson(row.skills),
    cities: safeJson(row.cities),
    remote_only: !!row.remote_only,
    bio: row.bio || '',
    plan: row.plan || 'free'
  };
}

function attachUser(req, _res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  req.user = null;
  req.sessionId = null;
  if (token) {
    const row = db.prepare(`
      SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > ?
    `).get(token, Date.now());
    if (row) {
      req.user = publicUser(row);
      req.sessionId = token;
    }
  }
  next();
}

function requireAuth(role) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
    if (role && req.user.role !== role) {
      return res.status(403).json({ error: `Akses ini hanya untuk akun ${role}.` });
    }
    next();
  };
}

// Proteksi CSRF ringan: tolak POST/PATCH/DELETE bila Origin tidak cocok dengan host.
function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== req.get('host')) {
        return res.status(403).json({ error: 'Permintaan ditolak (origin tidak cocok).' });
      }
    } catch {
      return res.status(403).json({ error: 'Origin tidak valid.' });
    }
  }
  next();
}

function setSession(res, userId) {
  const token = newToken();
  db.prepare('INSERT INTO sessions (id,user_id,expires_at) VALUES (?,?,?)')
    .run(token, userId, Date.now() + MAX_AGE * 1000);
  const parts = [`${COOKIE}=${token}`, 'HttpOnly', 'Path=/', 'SameSite=Lax', `Max-Age=${MAX_AGE}`];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function register(req, res) {
  const { role, name, email, password, campus, major, grad_year, company, company_website } = req.body || {};
  if (!['student', 'employer'].includes(role)) {
    return res.status(400).json({ error: 'Peran harus student atau employer.' });
  }
  if (!name || String(name).trim().length < 2) return res.status(400).json({ error: 'Nama minimal 2 karakter.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) {
    return res.status(400).json({ error: 'Format email tidak valid.' });
  }
  if (String(password || '').length < 8) return res.status(400).json({ error: 'Password minimal 8 karakter.' });
  if (role === 'employer' && !company) return res.status(400).json({ error: 'Nama perusahaan wajib diisi.' });

  const exists = db.prepare('SELECT 1 FROM users WHERE email = ?').get(String(email).toLowerCase());
  if (exists) return res.status(409).json({ error: 'Email sudah terdaftar.' });

  try {
    const info = db.prepare(`
      INSERT INTO users (role,name,email,password_hash,campus,major,grad_year,company,company_website,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)
    `).run(
      role, String(name).trim(), String(email).toLowerCase().trim(), hashPassword(password),
      role === 'student' ? String(campus || '').trim() : null,
      role === 'student' ? String(major || '').trim() : null,
      role === 'student' && grad_year ? Number(grad_year) : null,
      role === 'employer' ? String(company).trim() : null,
      role === 'employer' ? String(company_website || '').trim() : null,
      new Date().toISOString()
    );
    if (role === 'student') {
      db.prepare('INSERT OR IGNORE INTO billing_usage (user_id,free_used,updated_at) VALUES (?,0,?)')
        .run(info.lastInsertRowid, new Date().toISOString());
    }
    setSession(res, info.lastInsertRowid);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    console.error('register error:', err.message);
    res.status(500).json({ error: 'Gagal membuat akun.' });
  }
}

function login(req, res) {
  const { email, password } = req.body || {};
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase().trim());
  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ error: 'Email atau password salah.' });
  }
  setSession(res, row.id);
  res.json({ user: publicUser(row) });
}

function logout(req, res) {
  if (req.sessionId) db.prepare('DELETE FROM sessions WHERE id = ?').run(req.sessionId);
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
}

function me(req, res) {
  res.json({ user: req.user });
}

// Bersihkan session kedaluwarsa setiap kali modul dimuat (proses start).
db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());

module.exports = { attachUser, requireAuth, csrfGuard, register, login, logout, me, publicUser };
