/** Account routes: register, login, logout, the Founder bootstrap, and "my account". */
import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Env, Vars } from './index';
import {
  SESSION_COOKIE,
  clearedCookie,
  createPasswordReset,
  createSession,
  destroySession,
  redeemPasswordReset,
  hitRateLimit,
  hashPassword,
  isValidEmail,
  newId,
  passwordProblem,
  randomHex,
  sessionCookie,
  timingSafeEqual,
  verifyPassword,
  writeAudit,
} from './auth';
import { EmptyState, Layout, fmtDate, statusChip } from './ui';

export const accountRoutes = new Hono<{ Bindings: Env; Variables: Vars }>();

const isSecure = (url: string) => new URL(url).protocol === 'https:';

/** Only same-origin relative paths, so ?next= cannot bounce a user to another site. */
function safeNext(next: string | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/me';
  return next;
}

const AuthShell = ({
  title,
  intro,
  children,
  user,
}: {
  title: string;
  intro: string;
  children: unknown;
  user: null;
}) => (
  <Layout title={title} user={user}>
    <section class="section">
      <div class="form-card">
        <div>
          <h2>{title}</h2>
          <p class="muted small" style="margin-top:8px">
            {intro}
          </p>
        </div>
        {children}
      </div>
    </section>
  </Layout>
);

accountRoutes.get('/register', (c) =>
  c.html(
    <AuthShell
      title="Buat akun"
      intro="Satu akun untuk mendaftar kegiatan dan, bila Anda pengurus, mengelola organisasi."
      user={null}
    >
      {c.req.query('error') && <div class="alert alert-bad">{c.req.query('error')}</div>}
      <form method="post" action="/register" class="stack" data-busy>
        <div class="field">
          <label for="name">Nama lengkap</label>
          <input id="name" name="name" required maxlength={120} autocomplete="name" />
        </div>
        <div class="field">
          <label for="email">Email</label>
          <input id="email" name="email" type="email" required autocomplete="email" />
        </div>
        <div class="field">
          <label for="password">Kata sandi</label>
          <input id="password" name="password" type="password" required autocomplete="new-password" />
          <span class="hint">Minimal 10 karakter, tidak boleh hanya angka.</span>
        </div>
        <button class="btn btn-dark" type="submit" data-busy="Membuat akun...">
          Buat akun
        </button>
        <p class="hint center">
          Sudah punya akun? <a href="/login" style="text-decoration:underline">Masuk</a>
        </p>
      </form>
    </AuthShell>,
  ),
);

accountRoutes.post('/register', async (c) => {
  const form = await c.req.formData();
  const name = String(form.get('name') ?? '').trim();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');

  const fail = (msg: string) => c.redirect(`/register?error=${encodeURIComponent(msg)}`, 303);
  if (!name) return fail('Nama wajib diisi.');
  if (!isValidEmail(email)) return fail('Format email tidak valid.');
  const pwProblem = passwordProblem(password);
  if (pwProblem) return fail(pwProblem);

  if (!(await hitRateLimit(c.env.DB, `register:${c.get('ip')}`, 8, 3600))) {
    return fail('Terlalu banyak percobaan pendaftaran. Coba lagi nanti.');
  }

  const existing = await c.env.DB.prepare('SELECT 1 AS ok FROM users WHERE email = ?').bind(email).first();
  if (existing) return fail('Email itu sudah terdaftar.');

  const salt = randomHex(16);
  const id = newId('usr');
  await c.env.DB.prepare(
    `INSERT INTO users (id, email, name, password_hash, password_salt, role, created_at)
     VALUES (?, ?, ?, ?, ?, 'student', ?)`,
  )
    .bind(id, email, name, await hashPassword(password, salt), salt, Math.floor(Date.now() / 1000))
    .run();
  await writeAudit(c.env.DB, id, 'user.register', 'user', id);

  const token = await createSession(c.env.DB, id);
  setCookieHeader(c, sessionCookie(token, isSecure(c.req.url)));
  return c.redirect(safeNext(c.req.query('next')), 303);
});

accountRoutes.get('/login', (c) =>
  c.html(
    <AuthShell title="Masuk" intro="Masuk untuk mendaftar kegiatan atau membuka workspace organisasi." user={null}>
      {c.req.query('error') && <div class="alert alert-bad">{c.req.query('error')}</div>}
      <form method="post" action={`/login?next=${encodeURIComponent(safeNext(c.req.query('next')))}`} class="stack" data-busy>
        <div class="field">
          <label for="email">Email</label>
          <input id="email" name="email" type="email" required autocomplete="email" />
        </div>
        <div class="field">
          <label for="password">Kata sandi</label>
          <input id="password" name="password" type="password" required autocomplete="current-password" />
        </div>
        <button class="btn btn-dark" type="submit" data-busy="Memeriksa...">
          Masuk
        </button>
        <p class="hint center">
          Belum punya akun? <a href="/register" style="text-decoration:underline">Daftar</a>
        </p>
      </form>
    </AuthShell>,
  ),
);

accountRoutes.post('/login', async (c) => {
  const form = await c.req.formData();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const next = safeNext(c.req.query('next'));
  const fail = () =>
    c.redirect(`/login?error=${encodeURIComponent('Email atau kata sandi salah.')}&next=${encodeURIComponent(next)}`, 303);

  if (!(await hitRateLimit(c.env.DB, `login:${c.get('ip')}:${email}`, 10, 900))) {
    return c.redirect(
      `/login?error=${encodeURIComponent('Terlalu banyak percobaan masuk. Tunggu 15 menit.')}`,
      303,
    );
  }

  const user = await c.env.DB.prepare(
    'SELECT id, password_hash, password_salt FROM users WHERE email = ?',
  )
    .bind(email)
    .first<{ id: string; password_hash: string; password_salt: string }>();

  // Hash even when the email is unknown, so the reply time does not reveal which accounts exist.
  const salt = user?.password_salt ?? 'absent-account-placeholder-salt';
  const ok = await verifyPassword(password, salt, user?.password_hash ?? (await hashPassword('x', salt)));
  if (!user || !ok) {
    await writeAudit(c.env.DB, null, 'auth.login_failed', 'user', null, email);
    return fail();
  }

  await writeAudit(c.env.DB, user.id, 'auth.login', 'user', user.id);
  const token = await createSession(c.env.DB, user.id);
  setCookieHeader(c, sessionCookie(token, isSecure(c.req.url)));
  return c.redirect(next, 303);
});

accountRoutes.post('/logout', async (c) => {
  await destroySession(c.env.DB, getCookie(c, SESSION_COOKIE));
  setCookieHeader(c, clearedCookie(isSecure(c.req.url)));
  return c.redirect('/', 303);
});

/**
 * Creates the first Super Admin. Guarded three ways: it needs the
 * BOOTSTRAP_SECRET that only the Founder holds, it refuses once any Super Admin
 * exists, and it is rate limited. No credentials are written in this repository.
 */
accountRoutes.post('/bootstrap', async (c) => {
  const secret = c.env.BOOTSTRAP_SECRET;
  if (!secret) return c.json({ error: 'BOOTSTRAP_SECRET is not configured on this deployment.' }, 503);
  if (!(await hitRateLimit(c.env.DB, `bootstrap:${c.get('ip')}`, 5, 3600))) {
    return c.json({ error: 'Too many bootstrap attempts.' }, 429);
  }

  const supplied = c.req.header('x-bootstrap-secret') ?? '';
  if (!timingSafeEqual(supplied, secret)) {
    await writeAudit(c.env.DB, null, 'bootstrap.rejected', null, null, c.get('ip'));
    return c.json({ error: 'Invalid bootstrap secret.' }, 403);
  }

  const existing = await c.env.DB.prepare("SELECT 1 AS ok FROM users WHERE role = 'super_admin'").first();
  if (existing) {
    return c.json({ error: 'A Super Admin already exists. Use password reset instead.' }, 409);
  }

  type BootstrapBody = { email?: string; name?: string; password?: string };
  const body: BootstrapBody = await c.req.json<BootstrapBody>().catch(() => ({}) as BootstrapBody);
  const email = (body.email ?? '').trim().toLowerCase();
  const name = (body.name ?? '').trim();
  const password = body.password ?? '';
  if (!isValidEmail(email)) return c.json({ error: 'A valid email is required.' }, 400);
  if (!name) return c.json({ error: 'A name is required.' }, 400);
  const pwProblem = passwordProblem(password);
  if (pwProblem) return c.json({ error: pwProblem }, 400);

  const salt = randomHex(16);
  const id = newId('usr');
  await c.env.DB.prepare(
    `INSERT INTO users (id, email, name, password_hash, password_salt, role, created_at)
     VALUES (?, ?, ?, ?, ?, 'super_admin', ?)`,
  )
    .bind(id, email, name, await hashPassword(password, salt), salt, Math.floor(Date.now() / 1000))
    .run();
  await writeAudit(c.env.DB, id, 'bootstrap.super_admin_created', 'user', id);
  return c.json({ ok: true, id, email, role: 'super_admin' }, 201);
});

/**
 * Password reset.
 *
 * There is no mail provider wired up, so a link is never sent: a Super Admin
 * issues one from the dashboard and hands it over, and the Founder recovers
 * their own account with the bootstrap secret. Redeeming a link ends every
 * session of that account.
 */
accountRoutes.get('/reset/:token', (c) =>
  c.html(
    <AuthShell
      title="Atur ulang kata sandi"
      intro="Tautan ini hanya bisa dipakai satu kali. Setelah berhasil, semua sesi akun ini keluar."
      user={null}
    >
      {c.req.query('error') && <div class="alert alert-bad">{c.req.query('error')}</div>}
      <form method="post" action={`/reset/${c.req.param('token')}`} class="stack" data-busy>
        <div class="field">
          <label for="password">Kata sandi baru</label>
          <input id="password" name="password" type="password" required autocomplete="new-password" />
          <span class="hint">Minimal 10 karakter, tidak boleh hanya angka.</span>
        </div>
        <button class="btn btn-dark" type="submit" data-busy="Menyimpan...">
          Simpan kata sandi
        </button>
      </form>
    </AuthShell>,
  ),
);

accountRoutes.post('/reset/:token', async (c) => {
  const token = c.req.param('token');
  const password = String((await c.req.formData()).get('password') ?? '');
  const fail = (msg: string) => c.redirect(`/reset/${token}?error=${encodeURIComponent(msg)}`, 303);

  if (!(await hitRateLimit(c.env.DB, `reset:${c.get('ip')}`, 10, 900))) {
    return fail('Terlalu banyak percobaan. Tunggu 15 menit.');
  }
  const problem = passwordProblem(password);
  if (problem) return fail(problem);

  const result = await redeemPasswordReset(c.env.DB, token, password);
  if ('error' in result) return fail(result.error);

  await writeAudit(c.env.DB, result.userId, 'auth.password_reset', 'user', result.userId);
  return c.redirect(`/login?next=/me`, 303);
});

/**
 * Recovers the Founder's own account. The bootstrap endpoint refuses once a
 * Super Admin exists, so without this a forgotten password locks the owner out
 * of their own platform for good. Same secret, same rate limit, and it only
 * ever issues a link for an account that is already a Super Admin.
 */
accountRoutes.post('/bootstrap/recover', async (c) => {
  const secret = c.env.BOOTSTRAP_SECRET;
  if (!secret) return c.json({ error: 'BOOTSTRAP_SECRET is not configured on this deployment.' }, 503);
  if (!(await hitRateLimit(c.env.DB, `recover:${c.get('ip')}`, 5, 3600))) {
    return c.json({ error: 'Too many recovery attempts.' }, 429);
  }
  if (!timingSafeEqual(c.req.header('x-bootstrap-secret') ?? '', secret)) {
    await writeAudit(c.env.DB, null, 'bootstrap.recover_rejected', null, null, c.get('ip'));
    return c.json({ error: 'Invalid bootstrap secret.' }, 403);
  }

  const body: { email?: string } = await c.req.json<{ email?: string }>().catch(() => ({}));
  const email = (body.email ?? '').trim().toLowerCase();
  const user = await c.env.DB.prepare("SELECT id FROM users WHERE email = ? AND role = 'super_admin'")
    .bind(email)
    .first<{ id: string }>();
  if (!user) return c.json({ error: 'No Super Admin with that email.' }, 404);

  const token = await createPasswordReset(c.env.DB, user.id, null);
  await writeAudit(c.env.DB, user.id, 'bootstrap.recover_issued', 'user', user.id);
  return c.json({ ok: true, reset_path: `/reset/${token}`, expires_in_hours: 24 });
});

accountRoutes.get('/me', async (c) => {
  const user = c.get('user');
  if (!user) return c.redirect('/login?next=/me', 303);

  const [tickets, orgs] = await Promise.all([
    c.env.DB.prepare(
      `SELECT r.ticket_code, r.status, e.title, e.slug, e.starts_at, o.name AS org_name, o.slug AS org_slug,
              (SELECT a.certificate_code FROM attendance a WHERE a.registration_id = r.id) AS cert_code,
              e.certificate_enabled,
              (SELECT 1 FROM attendance a WHERE a.registration_id = r.id) AS attended
         FROM registrations r
         JOIN events e ON e.id = r.event_id
         JOIN organizations o ON o.id = e.org_id
        WHERE r.user_id = ? ORDER BY r.created_at DESC`,
    )
      .bind(user.id)
      .all<{
        ticket_code: string;
        status: string;
        title: string;
        slug: string;
        starts_at: number | null;
        org_name: string;
        org_slug: string;
        attended: number | null;
        cert_code: string | null;
        certificate_enabled: number;
      }>(),
    c.env.DB.prepare(
      `SELECT o.slug, o.name, o.status, m.org_role FROM memberships m
         JOIN organizations o ON o.id = m.org_id WHERE m.user_id = ? ORDER BY o.name`,
    )
      .bind(user.id)
      .all<{ slug: string; name: string; status: string; org_role: string }>(),
  ]);

  return c.html(
    <Layout title="Akun saya" user={user}>
      <section class="section" style="padding-top:20px">
        <div class="section-head">
          <div>
            <h2>Halo, {user.name}</h2>
            <p class="muted small" style="margin-top:8px">
              {user.email}
            </p>
          </div>
          <a class="btn btn-dark btn-sm" href="/org/new">
            Daftarkan organisasi
          </a>
        </div>

        <h3 style="margin-bottom:14px">Organisasi saya</h3>
        {orgs.results.length ? (
          <div class="grid-3">
            {orgs.results.map((o) => (
              <a class="card" href={`/org/${o.slug}`}>
                <div class="chips">
                  <span class={statusChip(o.status)}>{o.status}</span>
                  <span class="chip">{o.org_role}</span>
                </div>
                <h3>{o.name}</h3>
                <p class="small muted">Buka workspace</p>
              </a>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Anda belum tergabung di organisasi mana pun."
            body="Daftarkan organisasi Anda untuk mulai menyusun kegiatan, atau minta pengurus menambahkan Anda sebagai anggota."
            cta={{ href: '/org/new', label: 'Daftarkan organisasi' }}
          />
        )}

        <h3 style="margin:40px 0 14px">Tiket saya</h3>
        {tickets.results.length ? (
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Organisasi</th>
                  <th>Tanggal</th>
                  <th>Kode tiket</th>
                  <th>Kehadiran</th>
                  <th>Sertifikat</th>
                </tr>
              </thead>
              <tbody>
                {tickets.results.map((t) => (
                  <tr>
                    <td>
                      <a class="t-title" href={`/events/${t.org_slug}/${t.slug}`}>
                        {t.title}
                      </a>
                    </td>
                    <td class="small muted">{t.org_name}</td>
                    <td class="small num">{fmtDate(t.starts_at)}</td>
                    <td class="num">{t.status === 'cancelled' ? '—' : t.ticket_code}</td>
                    <td>
                      <span class={`chip ${t.attended ? 'chip-ok' : ''}`}>
                        {t.status === 'cancelled' ? 'dibatalkan' : t.attended ? 'hadir' : 'belum hadir'}
                      </span>
                    </td>
                    <td>
                      {t.cert_code && t.certificate_enabled === 1 ? (
                        <a class="btn btn-lime btn-sm" href={`/certificates/${t.cert_code}`}>
                          Buka sertifikat
                        </a>
                      ) : (
                        <span class="small muted">
                          {t.attended ? 'tidak diterbitkan' : 'setelah presensi'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Belum ada tiket."
            body="Tiket muncul di sini setelah Anda mendaftar sebuah kegiatan."
            cta={{ href: '/events', label: 'Explore events' }}
          />
        )}
      </section>
    </Layout>,
  );
});

/** hono/cookie's setCookie re-encodes the value; the raw header keeps the token intact. */
function setCookieHeader(c: { header: (k: string, v: string, o?: { append?: boolean }) => void }, value: string) {
  c.header('Set-Cookie', value, { append: true });
}
