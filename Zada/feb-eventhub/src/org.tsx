/** Organization workspace. Every query is scoped to one org id the caller belongs to. */
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env, Vars } from './index';
import { canManageOrg, checkImageUrl, newId, orgAccess, randomHex, writeAudit } from './auth';
import { storeUpload } from './media';
import type { OrgRole } from './auth';
import { EmptyState, EventCover, Layout, fmtDate, fmtRupiah, statusChip } from './ui';

export const orgRoutes = new Hono<{ Bindings: Env; Variables: Vars }>();

type Ctx = Context<{ Bindings: Env; Variables: Vars }>;

interface Org {
  id: string;
  slug: string;
  name: string;
  faculty: string | null;
  university: string | null;
  status: string;
  is_demo: number;
  description: string | null;
  contact_email: string | null;
  logo_url: string | null;
}

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'untitled'
  );
}

/**
 * Loads the org only when the caller may manage it. Returning null for both
 * "missing" and "not yours" keeps one organization from probing another's ids.
 */
async function loadOrg(c: Ctx, slug: string): Promise<{ org: Org; access: OrgRole | 'super_admin' } | null> {
  const org = await c.env.DB.prepare('SELECT * FROM organizations WHERE slug = ?').bind(slug).first<Org>();
  if (!org) return null;
  const access = await orgAccess(c.env.DB, c.get('user'), org.id);
  if (!canManageOrg(access)) return null;
  return { org, access: access as OrgRole | 'super_admin' };
}

const Side = ({ slug, active }: { slug: string; active: string }) => {
  const item = (key: string, href: string, label: string) => (
    <a href={href} aria-current={active === key ? 'page' : undefined}>
      {label}
    </a>
  );
  return (
    <nav class="side">
      <span class="side-head">Workspace</span>
      {item('overview', `/org/${slug}`, 'Overview')}
      {item('events', `/org/${slug}/events`, 'Event')}
      {item('members', `/org/${slug}/members`, 'Anggota')}
      {item('settings', `/org/${slug}/settings`, 'Pengaturan')}
    </nav>
  );
};

const Workspace = ({
  c,
  org,
  active,
  children,
}: {
  c: Ctx;
  org: Org;
  active: string;
  children: unknown;
}) => (
  <Layout title={org.name} user={c.get('user')}>
    <section class="section" style="padding-top:12px">
      <div class="section-head">
        <div>
          <div class="chips" style="margin-bottom:10px">
            {org.is_demo === 1 && <span class="chip chip-demo">DEMO</span>}
            <span class={statusChip(org.status)}>{org.status}</span>
          </div>
          <h2>{org.name}</h2>
        </div>
        <a class="btn btn-line btn-sm" href={`/organizations/${org.slug}`}>
          Lihat halaman publik
        </a>
      </div>
      <div class="dash">
        <Side slug={org.slug} active={active} />
        <div class="stack">{children}</div>
      </div>
    </section>
  </Layout>
);

/* ---------------------------------------------------------------- register */

orgRoutes.get('/org/new', (c) => {
  const user = c.get('user');
  if (!user) return c.redirect('/login?next=/org/new', 303);
  return c.html(
    <Layout title="Daftarkan organisasi" user={user}>
      <section class="section">
        <div class="form-card">
          <div>
            <h2>Daftarkan organisasi</h2>
            <p class="muted small" style="margin-top:8px">
              Organisasi masuk dengan status <strong>pending</strong>. Super Admin memverifikasinya
              sebelum kegiatan bisa dipublikasikan.
            </p>
          </div>
          {c.req.query('error') && <div class="alert alert-bad">{c.req.query('error')}</div>}
          <form method="post" action="/org/new" class="stack" data-busy>
            <div class="field">
              <label for="name">Nama organisasi</label>
              <input id="name" name="name" required maxlength={140} />
            </div>
            <div class="field">
              <label for="faculty">Fakultas</label>
              <input id="faculty" name="faculty" value="Fakultas Ekonomika dan Bisnis" maxlength={140} />
            </div>
            <div class="field">
              <label for="university">Universitas</label>
              <input id="university" name="university" value="Universitas Diponegoro" maxlength={140} />
            </div>
            <button class="btn btn-dark" type="submit" data-busy="Mendaftarkan...">
              Daftarkan
            </button>
            <p class="hint">
              Logo, alamat, kontak, dan susunan pengurus dilengkapi sendiri lewat pengaturan setelah
              organisasi dibuat.
            </p>
          </form>
        </div>
      </section>
    </Layout>,
  );
});

orgRoutes.post('/org/new', async (c) => {
  const user = c.get('user');
  if (!user) return c.redirect('/login?next=/org/new', 303);
  const form = await c.req.formData();
  const name = String(form.get('name') ?? '').trim();
  if (!name) return c.redirect(`/org/new?error=${encodeURIComponent('Nama organisasi wajib diisi.')}`, 303);

  const slug = slugify(name);
  const clash = await c.env.DB.prepare('SELECT 1 AS ok FROM organizations WHERE slug = ?').bind(slug).first();
  if (clash) {
    return c.redirect(`/org/new?error=${encodeURIComponent('Organisasi dengan nama itu sudah terdaftar.')}`, 303);
  }

  const id = newId('org');
  const now = Math.floor(Date.now() / 1000);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO organizations (id, slug, name, faculty, university, status, is_demo, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', 0, ?)`,
    ).bind(
      id,
      slug,
      name,
      String(form.get('faculty') ?? '').trim() || null,
      String(form.get('university') ?? '').trim() || null,
      now,
    ),
    c.env.DB.prepare(
      `INSERT INTO memberships (id, user_id, org_id, org_role, created_at) VALUES (?, ?, ?, 'owner', ?)`,
    ).bind(newId('mem'), user.id, id, now),
  ]);
  await writeAudit(c.env.DB, user.id, 'org.create', 'organization', id, name);
  return c.redirect(`/org/${slug}`, 303);
});

/* ---------------------------------------------------------------- overview */

orgRoutes.get('/org/:slug', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;

  const stats = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM events WHERE org_id = ?1) AS events_total,
       (SELECT COUNT(*) FROM events WHERE org_id = ?1 AND status='published') AS events_live,
       (SELECT COUNT(*) FROM registrations r JOIN events e ON e.id = r.event_id
         WHERE e.org_id = ?1 AND r.status='registered') AS participants,
       (SELECT COUNT(*) FROM attendance a JOIN registrations r ON r.id = a.registration_id
         JOIN events e ON e.id = r.event_id WHERE e.org_id = ?1) AS attended`,
  )
    .bind(org.id)
    .first<{ events_total: number; events_live: number; participants: number; attended: number }>();

  const recent = await c.env.DB.prepare(
    'SELECT id, slug, title, status, starts_at, is_demo FROM events WHERE org_id = ? ORDER BY updated_at DESC LIMIT 5',
  )
    .bind(org.id)
    .all<{ id: string; slug: string; title: string; status: string; starts_at: number | null; is_demo: number }>();

  return c.html(
    <Workspace c={c} org={org} active="overview">
      {org.status === 'pending' && (
        <div class="alert alert-bad">
          Organisasi ini belum diverifikasi, jadi event belum bisa dipublikasikan. Hubungi Super Admin.
        </div>
      )}
      <div class="grid-4">
        <div class="stat">
          <span class="v num">{stats?.events_total ?? 0}</span>
          <span class="k">Total event</span>
        </div>
        <div class="stat">
          <span class="v num">{stats?.events_live ?? 0}</span>
          <span class="k">Dipublikasikan</span>
        </div>
        <div class="stat">
          <span class="v num">{stats?.participants ?? 0}</span>
          <span class="k">Peserta terdaftar</span>
        </div>
        <div class="stat">
          <span class="v num">{stats?.attended ?? 0}</span>
          <span class="k">Hadir</span>
        </div>
      </div>

      <div class="section-head" style="margin:26px 0 0">
        <h3>Event terbaru</h3>
        <a class="btn btn-dark btn-sm" href={`/org/${org.slug}/events/new`}>
          Buat event
        </a>
      </div>
      {recent.results.length ? (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Judul</th>
                <th>Status</th>
                <th>Tanggal</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {recent.results.map((e) => (
                <tr>
                  <td>
                    <span class="t-title">{e.title}</span>
                    {e.is_demo === 1 && <span class="chip chip-demo" style="margin-left:8px">DEMO</span>}
                  </td>
                  <td>
                    <span class={statusChip(e.status)}>{e.status}</span>
                  </td>
                  <td class="small num">{fmtDate(e.starts_at)}</td>
                  <td style="text-align:right">
                    <a class="btn btn-line btn-sm" href={`/org/${org.slug}/events/${e.id}`}>
                      Kelola
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="Belum ada event."
          body="Buat event pertama sebagai draft, lengkapi rinciannya, lalu publikasikan saat sudah pasti."
          cta={{ href: `/org/${org.slug}/events/new`, label: 'Buat event' }}
        />
      )}
    </Workspace>,
  );
});

/* ------------------------------------------------------------------ events */

orgRoutes.get('/org/:slug/events', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;

  const events = await c.env.DB.prepare(
    `SELECT e.id, e.slug, e.title, e.status, e.starts_at, e.is_demo, e.category,
            (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status='registered') AS regs
       FROM events e WHERE e.org_id = ? ORDER BY e.updated_at DESC`,
  )
    .bind(org.id)
    .all<{
      id: string;
      slug: string;
      title: string;
      status: string;
      starts_at: number | null;
      is_demo: number;
      category: string | null;
      regs: number;
    }>();

  return c.html(
    <Workspace c={c} org={org} active="events">
      <div class="section-head" style="margin:0">
        <h3>Semua event</h3>
        <a class="btn btn-dark btn-sm" href={`/org/${org.slug}/events/new`}>
          Buat event
        </a>
      </div>
      {events.results.length ? (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Judul</th>
                <th>Kategori</th>
                <th>Status</th>
                <th>Tanggal</th>
                <th>Pendaftar</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {events.results.map((e) => (
                <tr>
                  <td>
                    <span class="t-title">{e.title}</span>
                    {e.is_demo === 1 && <span class="chip chip-demo" style="margin-left:8px">DEMO</span>}
                  </td>
                  <td class="small muted">{e.category ?? '—'}</td>
                  <td>
                    <span class={statusChip(e.status)}>{e.status}</span>
                  </td>
                  <td class="small num">{fmtDate(e.starts_at)}</td>
                  <td class="num">{e.regs}</td>
                  <td style="text-align:right;white-space:nowrap">
                    <a class="btn btn-line btn-sm" href={`/org/${org.slug}/events/${e.id}`}>
                      Kelola
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="Belum ada event."
          body="Event yang Anda buat muncul di sini, termasuk yang masih berstatus draft."
          cta={{ href: `/org/${org.slug}/events/new`, label: 'Buat event' }}
        />
      )}
    </Workspace>,
  );
});

const EventForm = ({
  action,
  event,
  error,
}: {
  action: string;
  event?: Record<string, unknown>;
  error?: string;
}) => {
  const v = (key: string) => {
    const raw = event?.[key];
    return raw === null || raw === undefined ? '' : String(raw);
  };
  const dateValue = (key: string) => {
    const raw = event?.[key] as number | null | undefined;
    if (!raw) return '';
    return new Date(raw * 1000).toISOString().slice(0, 16);
  };
  return (
    <form method="post" action={action} class="card stack" enctype="multipart/form-data" data-busy>
      {error && <div class="alert alert-bad">{error}</div>}
      <div class="field">
        <label for="title">Judul event</label>
        <input id="title" name="title" required maxlength={160} value={v('title')} />
      </div>
      <div class="field">
        <label for="category">Kategori</label>
        <input
          id="category"
          name="category"
          maxlength={80}
          value={v('category')}
          placeholder="Seminar, Workshop, Program Kerja Organisasi"
        />
      </div>
      <div class="field">
        <label for="summary">Ringkasan</label>
        <input id="summary" name="summary" maxlength={240} value={v('summary')} />
      </div>
      <div class="field">
        <label for="description">Deskripsi</label>
        <textarea id="description" name="description" maxlength={8000}>
          {v('description')}
        </textarea>
      </div>
      <div class="grid-2">
        <div class="field">
          <label for="starts_at">Mulai</label>
          <input id="starts_at" name="starts_at" type="datetime-local" value={dateValue('starts_at')} />
          <span class="hint">Kosongkan jika belum ditentukan.</span>
        </div>
        <div class="field">
          <label for="ends_at">Selesai</label>
          <input id="ends_at" name="ends_at" type="datetime-local" value={dateValue('ends_at')} />
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label for="location">Lokasi</label>
          <input id="location" name="location" maxlength={160} value={v('location')} />
        </div>
        <div class="field">
          <label for="capacity">Kuota peserta</label>
          <input id="capacity" name="capacity" type="number" min="1" max="100000" value={v('capacity')} />
        </div>
      </div>
      <div class="field">
        <label for="price_idr">Biaya (Rupiah)</label>
        <input id="price_idr" name="price_idr" type="number" min="0" max="100000000" value={v('price_idr')} />
        <span class="hint">Isi 0 untuk gratis. Kosongkan jika belum ditentukan.</span>
      </div>
      <div class="field">
        <label for="cover_file">Unggah poster</label>
        <input id="cover_file" name="cover_file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" />
        <span class="hint">PNG, JPEG, WebP, atau GIF, maksimal 5 MB. Menggantikan tautan di bawah.</span>
      </div>
      <div class="field">
        <label for="cover_url">atau tautan poster</label>
        <input id="cover_url" name="cover_url" maxlength={500} value={v('cover_url')} placeholder="/events/nama-berkas.png" />
        <span class="hint">
          Tautan https:// ke gambar, atau jalur berkas di folder <code>public/</code>. Kosongkan
          keduanya untuk memakai sampul otomatis.
        </span>
      </div>
      {v('cover_url') && (
        <div style="border-radius:var(--r-sm);overflow:clip;aspect-ratio:16/9;max-width:320px">
          <EventCover seed={v('id')} src={v('cover_url')} alt="Pratinjau poster" />
        </div>
      )}
      <div class="field">
        <label for="certificate_enabled">Sertifikat</label>
        <select id="certificate_enabled" name="certificate_enabled">
          <option value="0" selected={v('certificate_enabled') !== '1'}>
            Tidak menerbitkan sertifikat
          </option>
          <option value="1" selected={v('certificate_enabled') === '1'}>
            Terbitkan untuk peserta yang hadir
          </option>
        </select>
        <span class="hint">Sertifikat hanya terbit setelah presensi peserta tercatat.</span>
      </div>
      <div class="grid-2">
        <div class="field">
          <label for="certificate_signatory">Nama penanda tangan</label>
          <input id="certificate_signatory" name="certificate_signatory" maxlength={120} value={v('certificate_signatory')} />
        </div>
        <div class="field">
          <label for="certificate_signatory_role">Jabatan penanda tangan</label>
          <input
            id="certificate_signatory_role"
            name="certificate_signatory_role"
            maxlength={120}
            value={v('certificate_signatory_role')}
          />
        </div>
      </div>
      <button class="btn btn-dark" type="submit" data-busy="Menyimpan...">
        Simpan
      </button>
    </form>
  );
};

/** Stores the file on a multipart field, if one was actually chosen. */
async function readUpload(
  c: Ctx,
  orgId: string,
  form: FormData,
  field: string,
): Promise<{ url: string | null } | { error: string }> {
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) return { url: null };
  return storeUpload(c.env, orgId, c.get('user')!.id, file);
}

/** Turns the form fields into column values, keeping blanks as NULL rather than guesses. */
function readEventForm(form: FormData) {
  const text = (key: string) => {
    const value = String(form.get(key) ?? '').trim();
    return value === '' ? null : value;
  };
  const num = (key: string) => {
    const value = String(form.get(key) ?? '').trim();
    if (value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  };
  const stamp = (key: string) => {
    const value = String(form.get(key) ?? '').trim();
    if (value === '') return null;
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
  };
  const cover = checkImageUrl(String(form.get('cover_url') ?? ''));
  return {
    title: String(form.get('title') ?? '').trim(),
    category: text('category'),
    summary: text('summary'),
    description: text('description'),
    location: text('location'),
    capacity: num('capacity'),
    price_idr: num('price_idr'),
    starts_at: stamp('starts_at'),
    ends_at: stamp('ends_at'),
    cover_url: 'url' in cover ? cover.url : null,
    coverError: 'error' in cover ? cover.error : null,
    certificate_enabled: String(form.get('certificate_enabled') ?? '0') === '1' ? 1 : 0,
    certificate_signatory: text('certificate_signatory'),
    certificate_signatory_role: text('certificate_signatory_role'),
  };
}

orgRoutes.get('/org/:slug/events/new', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  return c.html(
    <Workspace c={c} org={found.org} active="events">
      <h3>Buat event</h3>
      <EventForm action={`/org/${found.org.slug}/events`} error={c.req.query('error')} />
    </Workspace>,
  );
});

orgRoutes.post('/org/:slug/events', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  const form = await c.req.formData();
  const data = readEventForm(form);
  const back = (msg: string) => c.redirect(`/org/${org.slug}/events/new?error=${encodeURIComponent(msg)}`, 303);

  if (!data.title) return back('Judul event wajib diisi.');
  if (data.coverError) return back(data.coverError);
  // An uploaded file wins over the pasted link, since picking one is the more
  // deliberate action of the two.
  const uploaded = await readUpload(c, org.id, form, 'cover_file');
  if ('error' in uploaded) return back(uploaded.error);
  if (uploaded.url) data.cover_url = uploaded.url;
  if (data.starts_at && data.ends_at && data.ends_at < data.starts_at) {
    return back('Waktu selesai tidak boleh lebih awal dari waktu mulai.');
  }

  let slug = slugify(data.title);
  const clash = await c.env.DB.prepare('SELECT 1 AS ok FROM events WHERE org_id = ? AND slug = ?')
    .bind(org.id, slug)
    .first();
  if (clash) slug = `${slug}-${Math.floor(Date.now() / 1000) % 100000}`;

  const id = newId('evt');
  const now = Math.floor(Date.now() / 1000);
  await c.env.DB.prepare(
    `INSERT INTO events (id, org_id, slug, title, summary, description, category, status, is_demo,
                         starts_at, ends_at, location, capacity, price_idr, cover_url,
                         certificate_enabled, certificate_signatory, certificate_signatory_role,
                         created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      org.id,
      slug,
      data.title,
      data.summary,
      data.description,
      data.category,
      data.starts_at,
      data.ends_at,
      data.location,
      data.capacity,
      data.price_idr,
      data.cover_url,
      data.certificate_enabled,
      data.certificate_signatory,
      data.certificate_signatory_role,
      now,
      now,
    )
    .run();
  await writeAudit(c.env.DB, c.get('user')!.id, 'event.create', 'event', id, data.title);
  return c.redirect(`/org/${org.slug}/events/${id}`, 303);
});

orgRoutes.get('/org/:slug/events/:id', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;

  // org_id in the WHERE clause is the tenant boundary: an id from another org never matches.
  const event = await c.env.DB.prepare('SELECT * FROM events WHERE id = ? AND org_id = ?')
    .bind(c.req.param('id'), org.id)
    .first<Record<string, unknown>>();
  if (!event) return c.notFound();

  const regs = await c.env.DB.prepare(
    `SELECT r.id, r.ticket_code, r.status, r.created_at, u.name, u.email,
            a.checked_in_at
       FROM registrations r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN attendance a ON a.registration_id = r.id
      WHERE r.event_id = ? ORDER BY r.created_at DESC`,
  )
    .bind(event.id as string)
    .all<{
      id: string;
      ticket_code: string;
      status: string;
      created_at: number;
      name: string;
      email: string;
      checked_in_at: number | null;
    }>();

  const present = regs.results.filter((r) => r.checked_in_at).length;
  const active = regs.results.filter((r) => r.status === 'registered').length;
  const status = String(event.status);

  return c.html(
    <Workspace c={c} org={org} active="events">
      <div class="section-head" style="margin:0">
        <div>
          <div class="chips" style="margin-bottom:8px">
            <span class={statusChip(status)}>{status}</span>
            {event.is_demo === 1 && <span class="chip chip-demo">DEMO</span>}
          </div>
          <h3>{String(event.title)}</h3>
        </div>
        <div class="btn-row">
          {status !== 'published' && (
            <form method="post" action={`/org/${org.slug}/events/${event.id}/status`} data-busy>
              <input type="hidden" name="status" value="published" />
              <button
                class="btn btn-lime btn-sm"
                type="submit"
                disabled={org.status !== 'verified'}
                data-busy="Memublikasikan..."
              >
                Publikasikan
              </button>
            </form>
          )}
          {status === 'published' && (
            <form method="post" action={`/org/${org.slug}/events/${event.id}/status`} data-busy>
              <input type="hidden" name="status" value="draft" />
              <button class="btn btn-line btn-sm" type="submit">
                Jadikan draft
              </button>
            </form>
          )}
          {status !== 'cancelled' && (
            <form method="post" action={`/org/${org.slug}/events/${event.id}/status`} data-busy>
              <input type="hidden" name="status" value="cancelled" />
              <button class="btn btn-line btn-sm" type="submit">
                Batalkan
              </button>
            </form>
          )}
        </div>
      </div>

      {org.status !== 'verified' && status !== 'published' && (
        <div class="alert alert-bad">
          Organisasi belum diverifikasi Super Admin, jadi tombol publikasi dimatikan.
        </div>
      )}

      <div class="grid-4">
        <div class="stat">
          <span class="v num">{active}</span>
          <span class="k">Pendaftar aktif</span>
        </div>
        <div class="stat">
          <span class="v num">{present}</span>
          <span class="k">Sudah hadir</span>
        </div>
        <div class="stat">
          <span class="v num">{event.capacity === null ? '—' : String(event.capacity)}</span>
          <span class="k">Kuota</span>
        </div>
        <div class="stat">
          <span class="v" style="font-size:19px">{fmtRupiah(event.price_idr as number | null)}</span>
          <span class="k">Biaya</span>
        </div>
      </div>

      <div class="grid-2" style="align-items:start;margin-top:8px">
        <div class="stack">
          <h4>Ubah rincian</h4>
          <EventForm
            action={`/org/${org.slug}/events/${event.id}`}
            event={event}
            error={c.req.query('error')}
          />
        </div>

        <div class="stack">
          <h4>Presensi</h4>
          <form method="post" action={`/org/${org.slug}/events/${event.id}/checkin`} class="card stack" data-busy>
            {c.req.query('checkin') && (
              <div class={c.req.query('checkin') === 'ok' ? 'alert alert-good' : 'alert alert-bad'}>
                {c.req.query('checkin') === 'ok'
                  ? 'Presensi tercatat.'
                  : c.req.query('checkin') === 'duplicate'
                    ? 'Kode itu sudah dipakai presensi sebelumnya.'
                    : 'Kode tiket tidak ditemukan untuk event ini.'}
              </div>
            )}
            <div class="field">
              <label for="ticket_code">Kode tiket</label>
              <input
                id="ticket_code"
                name="ticket_code"
                required
                autocomplete="off"
                placeholder="ABCDE-FGHIJ"
                style="text-transform:uppercase"
              />
              <span class="hint">Pindai QR peserta atau ketik kodenya.</span>
            </div>
            <button class="btn btn-dark" type="submit" data-busy="Mencatat...">
              Catat kehadiran
            </button>
          </form>

          <div class="card" style="padding:0;overflow:clip">
            <div style="aspect-ratio:16/7">
              <EventCover seed={String(event.id)} />
            </div>
          </div>

          <form
            method="post"
            action={`/org/${org.slug}/events/${event.id}/delete`}
            class="card stack"
            onsubmit="return confirm('Hapus event ini beserta seluruh pendaftaran dan presensinya? Tindakan ini tidak bisa dibatalkan.')"
          >
            <h4>Hapus event</h4>
            <p class="hint">
              Menghapus event juga menghapus seluruh pendaftaran dan catatan presensinya. Tidak bisa
              dibatalkan.
            </p>
            <button class="btn btn-line btn-sm" type="submit" style="color:var(--danger);border-color:currentColor">
              Hapus permanen
            </button>
          </form>
        </div>
      </div>

      <div class="section-head" style="margin:12px 0 0">
        <h4>Peserta</h4>
        {regs.results.length > 0 && (
          <a class="btn btn-line btn-sm" href={`/org/${org.slug}/events/${event.id}/participants.csv`}>
            Unduh CSV
          </a>
        )}
      </div>
      {regs.results.length ? (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Kode tiket</th>
                <th>Status</th>
                <th>Kehadiran</th>
              </tr>
            </thead>
            <tbody>
              {regs.results.map((r) => (
                <tr>
                  <td>{r.name}</td>
                  <td class="small muted">{r.email}</td>
                  <td class="num">{r.ticket_code}</td>
                  <td>
                    <span class={statusChip(r.status === 'registered' ? 'published' : 'cancelled')}>
                      {r.status}
                    </span>
                  </td>
                  <td class="small num">
                    {r.checked_in_at ? fmtDate(r.checked_in_at) : 'belum hadir'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="Participant data will appear here after registration begins."
          body="Belum ada yang mendaftar. Publikasikan event supaya mahasiswa bisa melihat dan mendaftar."
        />
      )}
    </Workspace>,
  );
});

orgRoutes.post('/org/:slug/events/:id', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  const id = c.req.param('id');
  const form = await c.req.formData();
  const data = readEventForm(form);
  const back = (msg: string) =>
    c.redirect(`/org/${org.slug}/events/${id}?error=${encodeURIComponent(msg)}`, 303);

  if (!data.title) return back('Judul event wajib diisi.');
  if (data.coverError) return back(data.coverError);
  const uploaded = await readUpload(c, org.id, form, 'cover_file');
  if ('error' in uploaded) return back(uploaded.error);
  if (uploaded.url) data.cover_url = uploaded.url;
  if (data.starts_at && data.ends_at && data.ends_at < data.starts_at) {
    return back('Waktu selesai tidak boleh lebih awal dari waktu mulai.');
  }

  const result = await c.env.DB.prepare(
    `UPDATE events SET title=?, summary=?, description=?, category=?, starts_at=?, ends_at=?,
            location=?, capacity=?, price_idr=?, cover_url=?,
            certificate_enabled=?, certificate_signatory=?, certificate_signatory_role=?, updated_at=?
      WHERE id=? AND org_id=?`,
  )
    .bind(
      data.title,
      data.summary,
      data.description,
      data.category,
      data.starts_at,
      data.ends_at,
      data.location,
      data.capacity,
      data.price_idr,
      data.cover_url,
      data.certificate_enabled,
      data.certificate_signatory,
      data.certificate_signatory_role,
      Math.floor(Date.now() / 1000),
      id,
      org.id,
    )
    .run();
  if (!result.meta.changes) return c.notFound();

  await writeAudit(c.env.DB, c.get('user')!.id, 'event.update', 'event', id, data.title);
  return c.redirect(`/org/${org.slug}/events/${id}`, 303);
});

orgRoutes.post('/org/:slug/events/:id/status', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  const id = c.req.param('id');
  const next = String((await c.req.formData()).get('status') ?? '');
  if (!['draft', 'published', 'cancelled'].includes(next)) return c.notFound();

  // Verification gate: an unverified organization cannot put anything in front of students.
  if (next === 'published' && org.status !== 'verified') {
    return c.redirect(
      `/org/${org.slug}/events/${id}?error=${encodeURIComponent('Organisasi belum diverifikasi, event belum bisa dipublikasikan.')}`,
      303,
    );
  }

  const result = await c.env.DB.prepare('UPDATE events SET status=?, updated_at=? WHERE id=? AND org_id=?')
    .bind(next, Math.floor(Date.now() / 1000), id, org.id)
    .run();
  if (!result.meta.changes) return c.notFound();

  await writeAudit(c.env.DB, c.get('user')!.id, `event.${next}`, 'event', id);
  return c.redirect(`/org/${org.slug}/events/${id}`, 303);
});

orgRoutes.post('/org/:slug/events/:id/delete', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  const id = c.req.param('id');
  // Registrations and attendance go with it through ON DELETE CASCADE.
  const result = await c.env.DB.prepare('DELETE FROM events WHERE id=? AND org_id=?').bind(id, org.id).run();
  if (!result.meta.changes) return c.notFound();
  await writeAudit(c.env.DB, c.get('user')!.id, 'event.delete', 'event', id);
  return c.redirect(`/org/${org.slug}/events`, 303);
});

orgRoutes.post('/org/:slug/events/:id/checkin', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  const id = c.req.param('id');
  const code = String((await c.req.formData()).get('ticket_code') ?? '').trim().toUpperCase();
  const back = (state: string) => c.redirect(`/org/${org.slug}/events/${id}?checkin=${state}`, 303);

  // The join on events.org_id stops a ticket from another organization checking in here.
  const reg = await c.env.DB.prepare(
    `SELECT r.id, (SELECT 1 FROM attendance a WHERE a.registration_id = r.id) AS already
       FROM registrations r JOIN events e ON e.id = r.event_id
      WHERE r.ticket_code = ? AND r.event_id = ? AND e.org_id = ? AND r.status = 'registered'`,
  )
    .bind(code, id, org.id)
    .first<{ id: string; already: number | null }>();

  if (!reg) return back('missing');
  if (reg.already) return back('duplicate');

  // The certificate code is minted at check-in, so a certificate can only ever
  // exist for someone who was actually marked present.
  await c.env.DB.prepare(
    `INSERT INTO attendance (id, registration_id, checked_in_at, checked_in_by, certificate_code)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(newId('att'), reg.id, Math.floor(Date.now() / 1000), c.get('user')!.id, randomHex(9))
    .run();
  await writeAudit(c.env.DB, c.get('user')!.id, 'attendance.checkin', 'registration', reg.id);
  return back('ok');
});

/**
 * Participant list as CSV, for the attendance annex of an LPJ.
 * Every field is quoted and inner quotes doubled, so a comma or a line break in
 * a name cannot shift the columns. A leading =, +, - or @ is prefixed with a
 * quote: spreadsheets treat those as formulas.
 */
orgRoutes.get('/org/:slug/events/:id/participants.csv', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;

  const event = await c.env.DB.prepare('SELECT slug FROM events WHERE id=? AND org_id=?')
    .bind(c.req.param('id'), org.id)
    .first<{ slug: string }>();
  if (!event) return c.notFound();

  const rows = await c.env.DB.prepare(
    `SELECT u.name, u.email, r.ticket_code, r.status, r.created_at, a.checked_in_at, a.certificate_code
       FROM registrations r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN attendance a ON a.registration_id = r.id
      WHERE r.event_id = ? ORDER BY u.name`,
  )
    .bind(c.req.param('id'))
    .all<{
      name: string;
      email: string;
      ticket_code: string;
      status: string;
      created_at: number;
      checked_in_at: number | null;
      certificate_code: string | null;
    }>();

  const cell = (value: string | number | null) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const stamp = (ts: number | null) =>
    ts ? new Date(ts * 1000).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '';

  const lines = [
    ['Nama', 'Email', 'Kode tiket', 'Status', 'Waktu daftar', 'Waktu hadir', 'Kode sertifikat']
      .map(cell)
      .join(','),
    ...rows.results.map((r) =>
      [
        cell(r.name),
        cell(r.email),
        cell(r.ticket_code),
        cell(r.status),
        cell(stamp(r.created_at)),
        cell(stamp(r.checked_in_at)),
        cell(r.certificate_code),
      ].join(','),
    ),
  ];

  // The BOM makes Excel read the file as UTF-8 instead of the system codepage.
  return new Response(`﻿${lines.join('\r\n')}\r\n`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="peserta-${event.slug}.csv"`,
    },
  });
});

/* ------------------------------------------------------- members, settings */

orgRoutes.get('/org/:slug/members', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  const members = await c.env.DB.prepare(
    `SELECT u.name, u.email, m.org_role, m.created_at FROM memberships m
       JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY m.created_at`,
  )
    .bind(org.id)
    .all<{ name: string; email: string; org_role: string; created_at: number }>();

  return c.html(
    <Workspace c={c} org={org} active="members">
      <div class="section-head" style="margin:0">
        <h3>Anggota</h3>
      </div>
      {c.req.query('error') && <div class="alert alert-bad">{c.req.query('error')}</div>}
      <form method="post" action={`/org/${org.slug}/members`} class="card stack" data-busy>
        <div class="grid-2" style="align-items:end">
          <div class="field">
            <label for="email">Email pengguna terdaftar</label>
            <input id="email" name="email" type="email" required />
          </div>
          <div class="field">
            <label for="org_role">Peran</label>
            <select id="org_role" name="org_role">
              <option value="admin">admin</option>
              <option value="member">member</option>
            </select>
          </div>
        </div>
        <button class="btn btn-dark" type="submit" data-busy="Menambahkan...">
          Tambah anggota
        </button>
        <p class="hint">Pengguna harus sudah punya akun FEB EventHub.</p>
      </form>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nama</th>
              <th>Email</th>
              <th>Peran</th>
              <th>Bergabung</th>
            </tr>
          </thead>
          <tbody>
            {members.results.map((m) => (
              <tr>
                <td>{m.name}</td>
                <td class="small muted">{m.email}</td>
                <td>
                  <span class="chip">{m.org_role}</span>
                </td>
                <td class="small num">{fmtDate(m.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Workspace>,
  );
});

orgRoutes.post('/org/:slug/members', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  const form = await c.req.formData();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const role = String(form.get('org_role') ?? 'member');
  const back = (msg: string) => c.redirect(`/org/${org.slug}/members?error=${encodeURIComponent(msg)}`, 303);
  if (!['admin', 'member'].includes(role)) return back('Peran tidak dikenal.');

  const target = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
  if (!target) return back('Tidak ada pengguna dengan email itu. Minta dia membuat akun dulu.');

  const already = await c.env.DB.prepare('SELECT 1 AS ok FROM memberships WHERE user_id=? AND org_id=?')
    .bind(target.id, org.id)
    .first();
  if (already) return back('Pengguna itu sudah menjadi anggota.');

  await c.env.DB.prepare(
    'INSERT INTO memberships (id, user_id, org_id, org_role, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(newId('mem'), target.id, org.id, role, Math.floor(Date.now() / 1000))
    .run();
  await writeAudit(c.env.DB, c.get('user')!.id, 'org.member_add', 'organization', org.id, email);
  return c.redirect(`/org/${org.slug}/members`, 303);
});

orgRoutes.get('/org/:slug/settings', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  return c.html(
    <Workspace c={c} org={org} active="settings">
      <h3>Profil organisasi</h3>
      {c.req.query('error') && <div class="alert alert-bad">{c.req.query('error')}</div>}
      <form
        method="post"
        action={`/org/${org.slug}/settings`}
        class="card stack"
        enctype="multipart/form-data"
        data-busy
      >
        <div class="field">
          <label for="name">Nama</label>
          <input id="name" name="name" required maxlength={140} value={org.name} />
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="faculty">Fakultas</label>
            <input id="faculty" name="faculty" maxlength={140} value={org.faculty ?? ''} />
          </div>
          <div class="field">
            <label for="university">Universitas</label>
            <input id="university" name="university" maxlength={140} value={org.university ?? ''} />
          </div>
        </div>
        <div class="field">
          <label for="contact_email">Email kontak</label>
          <input id="contact_email" name="contact_email" type="email" value={org.contact_email ?? ''} />
        </div>
        <div class="field">
          <label for="logo_file">Unggah logo</label>
          <input id="logo_file" name="logo_file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" />
          <span class="hint">PNG, JPEG, WebP, atau GIF, maksimal 5 MB. Menggantikan tautan di bawah.</span>
        </div>
        <div class="field">
          <label for="logo_url">atau tautan logo</label>
          <input id="logo_url" name="logo_url" maxlength={500} value={org.logo_url ?? ''} placeholder="/logos/nama-berkas.png" />
          <span class="hint">
            Tautan https:// ke gambar, atau jalur berkas di folder <code>public/</code>.
          </span>
        </div>
        {org.logo_url && <img class="org-logo" src={org.logo_url} alt="Logo organisasi saat ini" />}
        <div class="field">
          <label for="description">Deskripsi</label>
          <textarea id="description" name="description" maxlength={4000}>
            {org.description ?? ''}
          </textarea>
        </div>
        <button class="btn btn-dark" type="submit" data-busy="Menyimpan...">
          Simpan
        </button>
      </form>
      <p class="hint">
        Status verifikasi dan langganan hanya bisa diubah Super Admin, bukan dari halaman ini.
      </p>
    </Workspace>,
  );
});

orgRoutes.post('/org/:slug/settings', async (c) => {
  const found = await loadOrg(c, c.req.param('slug'));
  if (!found) return c.notFound();
  const { org } = found;
  const form = await c.req.formData();
  const name = String(form.get('name') ?? '').trim();
  const back = (msg: string) => c.redirect(`/org/${org.slug}/settings?error=${encodeURIComponent(msg)}`, 303);
  if (!name) return back('Nama organisasi wajib diisi.');
  const logo = checkImageUrl(String(form.get('logo_url') ?? ''));
  if ('error' in logo) return back(logo.error);
  const uploaded = await readUpload(c, org.id, form, 'logo_file');
  if ('error' in uploaded) return back(uploaded.error);
  const logoUrl = uploaded.url ?? logo.url;
  const opt = (key: string) => String(form.get(key) ?? '').trim() || null;

  await c.env.DB.prepare(
    'UPDATE organizations SET name=?, faculty=?, university=?, contact_email=?, description=?, logo_url=? WHERE id=?',
  )
    .bind(name, opt('faculty'), opt('university'), opt('contact_email'), opt('description'), logoUrl, org.id)
    .run();
  await writeAudit(c.env.DB, c.get('user')!.id, 'org.update', 'organization', org.id);
  return c.redirect(`/org/${org.slug}/settings`, 303);
});
