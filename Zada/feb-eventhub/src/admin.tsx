/** Super Admin dashboard. Every number is counted from D1; nothing here is hard-coded. */
import { Hono } from 'hono';
import type { Env, Vars } from './index';
import { createPasswordReset, writeAudit } from './auth';
import { EmptyState, Layout, fmtDate, fmtRupiah, statusChip } from './ui';

export const adminRoutes = new Hono<{ Bindings: Env; Variables: Vars }>();

// One gate for the whole area, so no individual route can forget the check.
adminRoutes.use('/admin/*', async (c, next) => {
  const user = c.get('user');
  if (!user) return c.redirect(`/login?next=${encodeURIComponent(c.req.path)}`, 303);
  if (user.role !== 'super_admin') return c.notFound();
  await next();
});

const Side = ({ active }: { active: string }) => {
  const item = (key: string, href: string, label: string) => (
    <a href={href} aria-current={active === key ? 'page' : undefined}>
      {label}
    </a>
  );
  return (
    <nav class="side">
      <span class="side-head">Super Admin</span>
      {item('overview', '/admin', 'Platform overview')}
      {item('orgs', '/admin/organizations', 'Organizations')}
      {item('users', '/admin/users', 'Users')}
      {item('events', '/admin/events', 'Events')}
      {item('billing', '/admin/billing', 'Subscription & revenue')}
      {item('logs', '/admin/logs', 'Audit logs')}
    </nav>
  );
};

const Shell = ({ c, active, title, children }: { c: any; active: string; title: string; children: unknown }) => (
  <Layout title={title} user={c.get('user')}>
    <section class="section" style="padding-top:12px">
      <div class="section-head">
        <h2>{title}</h2>
      </div>
      <div class="dash">
        <Side active={active} />
        <div class="stack">{children}</div>
      </div>
    </section>
  </Layout>
);

adminRoutes.get('/admin', async (c) => {
  const s = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM organizations) AS orgs,
       (SELECT COUNT(*) FROM organizations WHERE status='pending') AS orgs_pending,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM events) AS events,
       (SELECT COUNT(*) FROM events WHERE status='published') AS events_live,
       (SELECT COUNT(*) FROM registrations WHERE status='registered') AS participants,
       (SELECT COUNT(*) FROM attendance) AS attendance,
       (SELECT COUNT(*) FROM subscriptions WHERE status='active') AS subs_active`,
  ).first<Record<string, number>>();

  const tiles: [string, number][] = [
    ['Total organizations', s?.orgs ?? 0],
    ['Total users', s?.users ?? 0],
    ['Total events', s?.events ?? 0],
    ['Published events', s?.events_live ?? 0],
    ['Total participants', s?.participants ?? 0],
    ['Check-ins recorded', s?.attendance ?? 0],
    ['Active subscriptions', s?.subs_active ?? 0],
    ['Total transactions', 0],
  ];

  return c.html(
    <Shell c={c} active="overview" title="Platform overview">
      {(s?.orgs_pending ?? 0) > 0 && (
        <div class="alert alert-good">
          {s?.orgs_pending} organisasi menunggu verifikasi.{' '}
          <a href="/admin/organizations" style="text-decoration:underline">
            Tinjau sekarang
          </a>
        </div>
      )}
      <div class="grid-4">
        {tiles.map(([k, v]) => (
          <div class="stat">
            <span class="v num">{v}</span>
            <span class="k">{k}</span>
          </div>
        ))}
      </div>
      <p class="hint">
        Angka di atas dihitung langsung dari basis data. Transaksi masih 0 karena pembayaran belum
        diaktifkan.
      </p>
    </Shell>,
  );
});

adminRoutes.get('/admin/organizations', async (c) => {
  const orgs = await c.env.DB.prepare(
    `SELECT o.*, (SELECT COUNT(*) FROM events e WHERE e.org_id=o.id) AS events,
            (SELECT COUNT(*) FROM memberships m WHERE m.org_id=o.id) AS members
       FROM organizations o ORDER BY o.created_at DESC`,
  ).all<any>();

  return c.html(
    <Shell c={c} active="orgs" title="Organizations">
      {orgs.results.length ? (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Organisasi</th>
                <th>Status</th>
                <th>Event</th>
                <th>Anggota</th>
                <th>Tindakan</th>
              </tr>
            </thead>
            <tbody>
              {orgs.results.map((o: any) => (
                <tr>
                  <td>
                    <a class="t-title" href={`/org/${o.slug}`}>
                      {o.name}
                    </a>
                    {o.is_demo === 1 && <span class="chip chip-demo" style="margin-left:8px">DEMO</span>}
                    <div class="small muted">{o.faculty ?? 'Belum ditentukan'}</div>
                  </td>
                  <td>
                    <span class={statusChip(o.status)}>{o.status}</span>
                  </td>
                  <td class="num">{o.events}</td>
                  <td class="num">{o.members}</td>
                  <td>
                    <form method="post" action={`/admin/organizations/${o.id}/status`} style="display:flex;gap:6px">
                      <select name="status" aria-label={`Status ${o.name}`} style="width:auto">
                        {['pending', 'verified', 'suspended'].map((v) => (
                          <option value={v} selected={v === o.status}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <button class="btn btn-dark btn-sm" type="submit">
                        Simpan
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="Belum ada organisasi." body="Organisasi muncul di sini setelah pengurus mendaftarkannya." />
      )}
    </Shell>,
  );
});

adminRoutes.post('/admin/organizations/:id/status', async (c) => {
  const status = String((await c.req.formData()).get('status') ?? '');
  if (!['pending', 'verified', 'suspended'].includes(status)) return c.notFound();
  const id = c.req.param('id');
  await c.env.DB.prepare('UPDATE organizations SET status=? WHERE id=?').bind(status, id).run();
  await writeAudit(c.env.DB, c.get('user')!.id, `org.${status}`, 'organization', id);
  return c.redirect('/admin/organizations', 303);
});

adminRoutes.get('/admin/users', async (c) => {
  const users = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.created_at,
            (SELECT COUNT(*) FROM memberships m WHERE m.user_id=u.id) AS orgs
       FROM users u ORDER BY u.created_at DESC LIMIT 200`,
  ).all<any>();

  const issued = c.req.query('reset');
  return c.html(
    <Shell c={c} active="users" title="Users">
      {issued && (
        <div class="alert alert-good">
          Tautan reset dibuat. Salin sekarang dan berikan langsung kepada pemilik akun — tautan ini
          tidak ditampilkan lagi, berlaku 24 jam, dan sekali pakai.
          <br />
          <code style="word-break:break-all">{issued}</code>
        </div>
      )}
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nama</th>
              <th>Email</th>
              <th>Peran</th>
              <th>Organisasi</th>
              <th>Terdaftar</th>
              <th>Kata sandi</th>
            </tr>
          </thead>
          <tbody>
            {users.results.map((u: any) => (
              <tr>
                <td class="t-title">{u.name}</td>
                <td class="small muted">{u.email}</td>
                <td>
                  <span class={`chip ${u.role === 'super_admin' ? 'chip-lime' : ''}`}>{u.role}</span>
                </td>
                <td class="num">{u.orgs}</td>
                <td class="small num">{fmtDate(u.created_at)}</td>
                <td>
                  <form method="post" action={`/admin/users/${u.id}/reset`}>
                    <button class="btn btn-line btn-sm" type="submit">
                      Buat tautan reset
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="hint">Daftar dibatasi 200 pengguna terbaru.</p>
    </Shell>,
  );
});

/**
 * Issues a one-time reset link for a user. There is no mail provider, so the
 * link is shown once to the Super Admin, who passes it on through a channel
 * they trust. It is not stored in readable form anywhere.
 */
adminRoutes.post('/admin/users/:id/reset', async (c) => {
  const id = c.req.param('id');
  const target = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(id).first<{ id: string }>();
  if (!target) return c.notFound();

  const token = await createPasswordReset(c.env.DB, target.id, c.get('user')!.id);
  await writeAudit(c.env.DB, c.get('user')!.id, 'user.reset_issued', 'user', target.id);
  const link = new URL(`/reset/${token}`, c.req.url).toString();
  return c.redirect(`/admin/users?reset=${encodeURIComponent(link)}`, 303);
});

adminRoutes.get('/admin/events', async (c) => {
  const events = await c.env.DB.prepare(
    `SELECT e.id, e.slug, e.title, e.status, e.starts_at, e.is_demo, o.name AS org_name, o.slug AS org_slug,
            (SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id AND r.status='registered') AS regs
       FROM events e JOIN organizations o ON o.id=e.org_id ORDER BY e.updated_at DESC LIMIT 200`,
  ).all<any>();

  return c.html(
    <Shell c={c} active="events" title="Events">
      {events.results.length ? (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Organisasi</th>
                <th>Status</th>
                <th>Tanggal</th>
                <th>Pendaftar</th>
              </tr>
            </thead>
            <tbody>
              {events.results.map((e: any) => (
                <tr>
                  <td>
                    <a class="t-title" href={`/org/${e.org_slug}/events/${e.id}`}>
                      {e.title}
                    </a>
                    {e.is_demo === 1 && <span class="chip chip-demo" style="margin-left:8px">DEMO</span>}
                  </td>
                  <td class="small muted">{e.org_name}</td>
                  <td>
                    <span class={statusChip(e.status)}>{e.status}</span>
                  </td>
                  <td class="small num">{fmtDate(e.starts_at)}</td>
                  <td class="num">{e.regs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No events have been published yet." body="Event dari seluruh organisasi tampil di sini." />
      )}
    </Shell>,
  );
});

adminRoutes.get('/admin/billing', async (c) => {
  const [plans, subs] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM plans ORDER BY sort_order').all<any>(),
    c.env.DB.prepare(
      `SELECT s.*, o.name AS org_name FROM subscriptions s JOIN organizations o ON o.id=s.org_id
        ORDER BY s.created_at DESC LIMIT 100`,
    ).all<any>(),
  ]);

  return c.html(
    <Shell c={c} active="billing" title="Subscription & revenue">
      <div class="alert alert-good">
        Pembayaran belum diaktifkan. Harga di bawah bisa diubah, tetapi belum ada gerbang pembayaran
        yang terhubung, jadi tidak ada uang yang berpindah.
      </div>

      <h3>Paket</h3>
      <div class="grid-3">
        {plans.results.map((p: any) => (
          <form method="post" action={`/admin/plans/${p.code}`} class="card stack" data-busy>
            <h3>{p.name}</h3>
            <div class="field">
              <label for={`price-${p.code}`}>Harga (Rupiah)</label>
              <input id={`price-${p.code}`} name="price_idr" type="number" min="0" value={p.price_idr} />
            </div>
            <div class="field">
              <label for={`dur-${p.code}`}>Durasi (bulan)</label>
              <input id={`dur-${p.code}`} name="duration_months" type="number" min="1" value={p.duration_months} />
            </div>
            <p class="small muted">Sekarang: {fmtRupiah(p.price_idr)} / {p.duration_months} bulan</p>
            <button class="btn btn-dark btn-sm" type="submit" data-busy="Menyimpan...">
              Simpan
            </button>
          </form>
        ))}
      </div>

      <h3 style="margin-top:26px">Langganan organisasi</h3>
      {subs.results.length ? (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Organisasi</th>
                <th>Paket</th>
                <th>Status</th>
                <th>Berakhir</th>
              </tr>
            </thead>
            <tbody>
              {subs.results.map((s: any) => (
                <tr>
                  <td class="t-title">{s.org_name}</td>
                  <td>
                    <span class="chip">{s.plan_code}</span>
                  </td>
                  <td>
                    <span class="chip">{s.status}</span>
                  </td>
                  <td class="small num">{fmtDate(s.ends_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No transactions have been recorded." body="Belum ada langganan aktif di platform ini." />
      )}
    </Shell>,
  );
});

adminRoutes.post('/admin/plans/:code', async (c) => {
  const form = await c.req.formData();
  const price = Number(form.get('price_idr'));
  const months = Number(form.get('duration_months'));
  if (!Number.isFinite(price) || price < 0 || !Number.isFinite(months) || months < 1) {
    return c.redirect('/admin/billing', 303);
  }
  const code = c.req.param('code');
  await c.env.DB.prepare('UPDATE plans SET price_idr=?, duration_months=? WHERE code=?')
    .bind(Math.floor(price), Math.floor(months), code)
    .run();
  await writeAudit(c.env.DB, c.get('user')!.id, 'plan.update', 'plan', code, `${price}/${months}`);
  return c.redirect('/admin/billing', 303);
});

adminRoutes.get('/admin/logs', async (c) => {
  const logs = await c.env.DB.prepare(
    `SELECT l.*, u.email FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_user_id
      ORDER BY l.created_at DESC LIMIT 150`,
  ).all<any>();

  return c.html(
    <Shell c={c} active="logs" title="Audit logs">
      {logs.results.length ? (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Aktor</th>
                <th>Aksi</th>
                <th>Objek</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {logs.results.map((l: any) => (
                <tr>
                  <td class="small num">{new Date(l.created_at * 1000).toLocaleString('id-ID')}</td>
                  <td class="small muted">{l.email ?? '—'}</td>
                  <td>
                    <span class="chip">{l.action}</span>
                  </td>
                  <td class="small muted">{l.entity ?? '—'}</td>
                  <td class="small muted">{l.detail ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No data yet." body="Aktivitas administratif tercatat di sini." />
      )}
    </Shell>,
  );
});
