/** Public website: homepage, event catalogue, event detail, organization directory. */
import { Hono } from 'hono';
import type { Env, Vars } from './index';
import { EmptyState, EventCover, Layout, fmtDate, fmtRupiah, statusChip } from './ui';

export interface EventRow {
  id: string;
  org_id: string;
  slug: string;
  title: string;
  summary: string | null;
  description: string | null;
  category: string | null;
  status: string;
  is_demo: number;
  starts_at: number | null;
  location: string | null;
  capacity: number | null;
  price_idr: number | null;
  cover_url: string | null;
  org_name: string;
  org_slug: string;
}

export interface OrgRow {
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
  event_count?: number;
}

const EVENT_SELECT = `
  SELECT e.*, o.name AS org_name, o.slug AS org_slug
    FROM events e JOIN organizations o ON o.id = e.org_id`;

/** A missing field is shown as unset, never filled in with a guess. */
const orNotSet = (value: string | null) => value ?? 'Belum ditentukan';

const DemoBadge = () => <span class="chip chip-demo">DEMO</span>;

const EventCard = ({ e }: { e: EventRow }) => (
  <a class="ev reveal" href={`/events/${e.org_slug}/${e.slug}`}>
    <div class="ev-cover">
      <EventCover seed={e.id} src={e.cover_url} alt={`Poster ${e.title}`} />
    </div>
    <div class="ev-body">
      <div class="chips">
        {e.is_demo === 1 && <DemoBadge />}
        {e.category && <span class="chip">{e.category}</span>}
        <span class={statusChip(e.status)}>{e.status}</span>
      </div>
      <h3>{e.title}</h3>
      <p class="small muted">{e.org_name}</p>
      <p class="small muted">{fmtDate(e.starts_at)}</p>
      <div class="ev-foot">
        <span class="small">{fmtRupiah(e.price_idr)}</span>
        <span class="btn btn-lime btn-sm">Lihat detail</span>
      </div>
    </div>
  </a>
);

export const publicRoutes = new Hono<{ Bindings: Env; Variables: Vars }>();

publicRoutes.get('/', async (c) => {
  const db = c.env.DB;
  const [featured, upcoming, orgs, counts] = await Promise.all([
    db.prepare(`${EVENT_SELECT} WHERE e.id = 'evt_bizzpreneur_2026'`).first<EventRow>(),
    db
      .prepare(`${EVENT_SELECT} WHERE e.status = 'published' ORDER BY COALESCE(e.starts_at, 1e12) LIMIT 4`)
      .all<EventRow>(),
    db
      .prepare(
        `SELECT o.*, (SELECT COUNT(*) FROM events e WHERE e.org_id = o.id AND e.status='published') AS event_count
           FROM organizations o WHERE o.status != 'suspended' ORDER BY o.name LIMIT 6`,
      )
      .all<OrgRow>(),
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM organizations) AS orgs,
                (SELECT COUNT(*) FROM events WHERE status='published') AS events,
                (SELECT COUNT(*) FROM registrations WHERE status='registered') AS regs`,
      )
      .first<{ orgs: number; events: number; regs: number }>(),
  ]);

  return c.html(
    <Layout title="Home" user={c.get('user')} active="home">
      {/* 2. Hero */}
      <section class="hero">
        <div class="hero-left">
          <span class="eyebrow">
            <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 0l1.8 5.4L15 8l-5.2 2.6L8 16l-1.8-5.4L1 8l5.2-2.6z" fill="#151515" />
            </svg>
            FEB UNDIP
          </span>
          <h1>Every Campus Event, One Connected Ecosystem.</h1>
          <p>
            Discover campus experiences, connect with student organizations, and manage every event in
            one place.
          </p>
          <div class="btn-row">
            <a class="btn btn-dark" href="/events">
              Explore Events
            </a>
            <a class="btn btn-line" href="/register">
              Join FEB EventHub
            </a>
          </div>
        </div>

        <div class="hero-right">
          {featured ? (
            <>
              <div class="float-card" style="display:flex;gap:13px;align-items:center">
                <div style="width:64px;height:64px;border-radius:16px;overflow:hidden;flex:none">
                  <EventCover seed={featured.id} src={featured.cover_url} alt="" />
                </div>
                <div style="min-width:0">
                  <div class="chips" style="margin-bottom:4px">
                    {featured.is_demo === 1 && <DemoBadge />}
                  </div>
                  <h4>{featured.title}</h4>
                  {featured.summary && <p class="small">{featured.summary}</p>}
                  <p class="small muted">{featured.org_name}</p>
                </div>
              </div>
              <div style="flex:1;border-radius:20px;overflow:clip;position:relative;min-height:150px">
                <EventCover
                  seed={`${featured.id}-wide`}
                  src={featured.cover_url}
                  alt={`Poster ${featured.title}`}
                />
                <span class="tagpin" style="left:14px;top:14px">
                  {featured.category ?? 'Program Kerja'}
                </span>
                <span class="tagpin" style="right:14px;bottom:14px">
                  {fmtDate(featured.starts_at)}
                </span>
              </div>
              <a class="float-card" href={`/events/${featured.org_slug}/${featured.slug}`}>
                <p class="small">
                  <strong>Featured event.</strong> Data kegiatan ini masih contoh. Rincian yang belum
                  diisi organisasi ditandai “Belum ditentukan”.
                </p>
              </a>
            </>
          ) : (
            <EmptyState
              title="Belum ada featured event"
              body="Event pilihan akan muncul di sini setelah organisasi mempublikasikan kegiatannya."
            />
          )}
        </div>
      </section>

      {/* 3. Platform introduction */}
      <section class="section center">
        <h2>Satu ekosistem untuk organisasi dan mahasiswa FEB</h2>
        <p class="muted" style="max-width:60ch;margin:14px auto 0">
          FEB EventHub menyatukan agenda, pendaftaran, presensi, dan laporan kegiatan di satu tempat,
          sehingga panitia berhenti bekerja lewat spreadsheet dan grup chat yang terpisah.
        </p>
        <div class="btn-row" style="justify-content:center;margin-top:22px">
          <a class="btn btn-dark" href="/events">
            Explore Events
          </a>
          <a class="btn btn-line" href="/about">
            Pelajari cara kerjanya
          </a>
        </div>
        <div class="grid-3" style="margin-top:40px">
          <div class="stat">
            <span class="v num">{counts?.orgs ?? 0}</span>
            <span class="k">Organisasi terdaftar</span>
          </div>
          <div class="stat">
            <span class="v num">{counts?.events ?? 0}</span>
            <span class="k">Event dipublikasikan</span>
          </div>
          <div class="stat">
            <span class="v num">{counts?.regs ?? 0}</span>
            <span class="k">Pendaftaran peserta</span>
          </div>
        </div>
      </section>

      {/* 6. Editorial strip */}
      <section class="strip">
        <div class="s-plain">Discover</div>
        <div class="s-art">
          <EventCover seed="strip-connect" />
          <span style="color:#151515">Connect</span>
        </div>
        <div class="s-lime">
          <svg width="56" height="30" viewBox="0 0 56 30" fill="none" stroke="#151515" stroke-width="3" aria-hidden="true">
            <path d="M2 15h50M40 4l12 11-12 11" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
        <div class="s-art">
          <EventCover seed="strip-experience" />
          <span style="color:#151515">Experience</span>
        </div>
      </section>

      {/* 7. Upcoming events */}
      <section class="section">
        <div class="section-head">
          <h2>Upcoming events</h2>
          <a class="btn btn-line btn-sm" href="/events">
            Lihat semua
          </a>
        </div>
        {upcoming.results.length ? (
          <div class="grid-4">
            {upcoming.results.map((e) => (
              <EventCard e={e} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No events have been published yet."
            body="Kegiatan yang sudah dipublikasikan organisasi akan tampil di sini. Saat ini belum ada satu pun."
            cta={{ href: '/register', label: 'Daftarkan organisasi' }}
          />
        )}
      </section>

      {/* 8. Explore organizations */}
      <section class="section">
        <div class="section-head">
          <h2>Explore organizations</h2>
          <a class="btn btn-line btn-sm" href="/organizations">
            Direktori lengkap
          </a>
        </div>
        {orgs.results.length ? (
          <div class="grid-3">
            {orgs.results.map((o) => (
              <a class="card reveal" href={`/organizations/${o.slug}`}>
                {o.logo_url && <img class="org-logo" src={o.logo_url} alt="" />}
                <div class="chips">
                  {o.is_demo === 1 && <DemoBadge />}
                  <span class={statusChip(o.status)}>{o.status}</span>
                </div>
                <h3>{o.name}</h3>
                <p class="small muted">{orNotSet(o.faculty)}</p>
                <p class="small muted num">{o.event_count ?? 0} event dipublikasikan</p>
              </a>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Discover organizations across FEB UNDIP."
            body="Belum ada organisasi yang terdaftar di platform ini."
          />
        )}
      </section>

      {/* 9. How it works + benefits */}
      <section class="section">
        <div class="section-head">
          <h2>How FEB EventHub works</h2>
        </div>
        <div class="grid-4">
          {[
            ['Daftarkan organisasi', 'Pengurus membuat akun, lalu Super Admin memverifikasi organisasi sebelum bisa publikasi.'],
            ['Susun event', 'Buat event sebagai draft, lengkapi rinciannya, publikasikan saat sudah pasti.'],
            ['Kelola pendaftar', 'Mahasiswa mendaftar lewat halaman event dan menerima kode tiket masing-masing.'],
            ['Presensi dan laporan', 'Panitia memindai kode tiket di pintu masuk, lalu menarik rekap kehadiran.'],
          ].map(([t, d], i) => (
            <div class="card card-soft reveal">
              <span class="chip chip-lime num">{i + 1}</span>
              <h3>{t}</h3>
              <p class="small muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section class="section">
        <div class="hero-left" style="border-radius:var(--r-lg);align-items:flex-start">
          <h2>Siap memakai FEB EventHub untuk kegiatan berikutnya?</h2>
          <p style="max-width:52ch">
            Buat akun, daftarkan organisasi Anda, lalu susun event pertama sebagai draft. Tidak ada
            tagihan sebelum Anda memilih paket langganan.
          </p>
          <div class="btn-row">
            <a class="btn btn-dark" href="/register">
              Join FEB EventHub
            </a>
            <a class="btn btn-line" href="/events">
              Explore Events
            </a>
          </div>
        </div>
      </section>
    </Layout>,
  );
});

publicRoutes.get('/events', async (c) => {
  const q = (c.req.query('q') ?? '').trim();
  const category = (c.req.query('category') ?? '').trim();

  // Parameter binding only; never string-concatenate user input into SQL.
  const where = ["e.status = 'published'"];
  const binds: unknown[] = [];
  if (q) {
    where.push('(e.title LIKE ?1 OR o.name LIKE ?1)');
    binds.push(`%${q}%`);
  }
  if (category) {
    where.push(`e.category = ?${binds.length + 1}`);
    binds.push(category);
  }

  const [events, categories] = await Promise.all([
    c.env.DB.prepare(
      `${EVENT_SELECT} WHERE ${where.join(' AND ')} ORDER BY COALESCE(e.starts_at, 1e12) LIMIT 60`,
    )
      .bind(...binds)
      .all<EventRow>(),
    c.env.DB.prepare(
      `SELECT DISTINCT category FROM events WHERE status='published' AND category IS NOT NULL ORDER BY category`,
    ).all<{ category: string }>(),
  ]);

  return c.html(
    <Layout title="Explore Events" user={c.get('user')} active="events">
      <section class="section" style="padding-top:20px">
        <div class="section-head">
          <div>
            <h2>Explore events</h2>
            <p class="muted small" style="margin-top:8px">
              {events.results.length} event dipublikasikan
            </p>
          </div>
          <form method="get" action="/events" style="display:flex;gap:8px;flex-wrap:wrap">
            <input
              type="search"
              name="q"
              id="q"
              value={q}
              placeholder="Cari event atau organisasi"
              style="width:230px"
            />
            <select name="category" id="category" style="width:auto">
              <option value="">Semua kategori</option>
              {categories.results.map((row) => (
                <option value={row.category} selected={row.category === category}>
                  {row.category}
                </option>
              ))}
            </select>
            <button class="btn btn-dark" type="submit">
              Cari
            </button>
          </form>
        </div>

        {events.results.length ? (
          <div class="grid-4">
            {events.results.map((e) => (
              <EventCard e={e} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No events have been published yet."
            body={
              q || category
                ? 'Tidak ada event yang cocok dengan pencarian Anda. Coba kata kunci lain.'
                : 'Belum ada organisasi yang mempublikasikan kegiatan. Event yang masih draft tidak tampil di halaman publik.'
            }
            cta={{ href: '/organizations', label: 'Lihat organisasi' }}
          />
        )}
      </section>
    </Layout>,
  );
});

publicRoutes.get('/events/:orgSlug/:slug', async (c) => {
  const user = c.get('user');
  const event = await c.env.DB.prepare(
    `${EVENT_SELECT} WHERE o.slug = ? AND e.slug = ?`,
  )
    .bind(c.req.param('orgSlug'), c.req.param('slug'))
    .first<EventRow>();

  if (!event) return c.notFound();

  // Drafts stay invisible to the public; only the organizers can preview them.
  let canPreview = false;
  if (event.status !== 'published' && user) {
    if (user.role === 'super_admin') canPreview = true;
    else {
      const m = await c.env.DB.prepare(
        'SELECT 1 AS ok FROM memberships WHERE user_id = ? AND org_id = ?',
      )
        .bind(user.id, event.org_id)
        .first();
      canPreview = Boolean(m);
    }
  }
  if (event.status !== 'published' && !canPreview) return c.notFound();

  const [registration, taken] = await Promise.all([
    user
      ? c.env.DB.prepare(
          'SELECT id, status, ticket_code FROM registrations WHERE event_id = ? AND user_id = ?',
        )
          .bind(event.id, user.id)
          .first<{ id: string; status: string; ticket_code: string }>()
      : Promise.resolve(null),
    c.env.DB.prepare(
      "SELECT COUNT(*) AS n FROM registrations WHERE event_id = ? AND status = 'registered'",
    )
      .bind(event.id)
      .first<{ n: number }>(),
  ]);

  const seatsLeft = event.capacity === null ? null : event.capacity - (taken?.n ?? 0);
  const open = event.status === 'published' && (seatsLeft === null || seatsLeft > 0);

  return c.html(
    <Layout title={event.title} user={user} active="events">
      <section class="section" style="padding-top:20px">
        <div class="grid-2" style="align-items:start">
          <div style="border-radius:var(--r-lg);overflow:clip">
            <EventCover seed={event.id} src={event.cover_url} alt={`Poster ${event.title}`} />
          </div>
          <div class="stack">
            <div class="chips">
              {event.is_demo === 1 && <DemoBadge />}
              <span class={statusChip(event.status)}>{event.status}</span>
              {event.category && <span class="chip">{event.category}</span>}
            </div>
            <h1>{event.title}</h1>
            <p class="muted">
              Diselenggarakan oleh{' '}
              <a href={`/organizations/${event.org_slug}`} style="text-decoration:underline">
                {event.org_name}
              </a>
            </p>
            {event.is_demo === 1 && (
              <div class="alert alert-good">
                Ini data contoh untuk menguji sistem, bukan pengumuman kegiatan resmi. Rincian yang
                belum ditetapkan organisasi ditulis “Belum ditentukan”.
              </div>
            )}
            {event.summary && <p>{event.summary}</p>}

            <div class="card" style="gap:12px">
              {[
                ['Tanggal', fmtDate(event.starts_at)],
                ['Lokasi', orNotSet(event.location)],
                ['Biaya', fmtRupiah(event.price_idr)],
                ['Kuota', event.capacity === null ? 'Belum ditentukan' : `${event.capacity} peserta`],
                [
                  'Sisa kursi',
                  seatsLeft === null ? 'Belum ditentukan' : String(Math.max(0, seatsLeft)),
                ],
              ].map(([k, v]) => (
                <div style="display:flex;justify-content:space-between;gap:14px">
                  <span class="small muted">{k}</span>
                  <span class="small num" style="text-align:right">
                    {v}
                  </span>
                </div>
              ))}
            </div>

            {registration && registration.status === 'registered' ? (
              <div class="card" style="gap:10px">
                <h3>Anda terdaftar</h3>
                <p class="small muted">
                  Tunjukkan kode ini di pintu masuk. Panitia memindai atau mengetiknya untuk presensi.
                </p>
                <p class="num" style="font-size:26px;font-weight:600;letter-spacing:.06em">
                  {registration.ticket_code}
                </p>
                <div id="qr" data-code={registration.ticket_code} />
                <form method="post" action={`/events/${event.id}/unregister`} data-busy>
                  <button class="btn btn-line btn-sm" type="submit" data-busy="Membatalkan...">
                    Batalkan pendaftaran
                  </button>
                </form>
                <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js" />
                <script
                  dangerouslySetInnerHTML={{
                    __html: `
const box = document.getElementById('qr');
if (box && window.QRCode) new QRCode(box, { text: box.dataset.code, width: 148, height: 148,
  colorDark: '#151515', colorLight: '#ffffff' });`,
                  }}
                />
              </div>
            ) : user ? (
              <form method="post" action={`/events/${event.id}/register`} data-busy>
                <button class="btn btn-lime" type="submit" disabled={!open} data-busy="Mendaftarkan...">
                  {open ? 'Daftar sekarang' : 'Pendaftaran belum dibuka'}
                </button>
                {!open && (
                  <p class="hint" style="margin-top:8px">
                    {event.status === 'published'
                      ? 'Kuota peserta sudah penuh.'
                      : 'Event ini belum dipublikasikan, jadi pendaftaran belum dibuka.'}
                  </p>
                )}
              </form>
            ) : (
              <a class="btn btn-lime" href={`/login?next=/events/${event.org_slug}/${event.slug}`}>
                Masuk untuk mendaftar
              </a>
            )}
          </div>
        </div>

        {event.description && (
          <div class="card" style="margin-top:28px;max-width:72ch">
            <h3>Tentang kegiatan</h3>
            <p style="white-space:pre-wrap">{event.description}</p>
          </div>
        )}
      </section>
    </Layout>,
  );
});

publicRoutes.get('/organizations', async (c) => {
  const orgs = await c.env.DB.prepare(
    `SELECT o.*, (SELECT COUNT(*) FROM events e WHERE e.org_id = o.id AND e.status='published') AS event_count
       FROM organizations o WHERE o.status != 'suspended' ORDER BY o.name`,
  ).all<OrgRow>();

  return c.html(
    <Layout title="Organizations" user={c.get('user')} active="orgs">
      <section class="section" style="padding-top:20px">
        <div class="section-head">
          <div>
            <h2>Organizations</h2>
            <p class="muted small" style="margin-top:8px">
              Organisasi mahasiswa yang sudah terdaftar di FEB EventHub.
            </p>
          </div>
        </div>
        {orgs.results.length ? (
          <div class="grid-3">
            {orgs.results.map((o) => (
              <a class="card reveal" href={`/organizations/${o.slug}`}>
                {o.logo_url && <img class="org-logo" src={o.logo_url} alt="" />}
                <div class="chips">
                  {o.is_demo === 1 && <DemoBadge />}
                  <span class={statusChip(o.status)}>{o.status}</span>
                </div>
                <h3>{o.name}</h3>
                <p class="small muted">{orNotSet(o.faculty)}</p>
                <p class="small muted">{orNotSet(o.university)}</p>
                <p class="small muted num">{o.event_count ?? 0} event dipublikasikan</p>
              </a>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Discover organizations across FEB UNDIP."
            body="Belum ada organisasi yang terdaftar. Organisasi pertama bisa mendaftar lewat halaman register."
            cta={{ href: '/register', label: 'Daftarkan organisasi' }}
          />
        )}
      </section>
    </Layout>,
  );
});

publicRoutes.get('/organizations/:slug', async (c) => {
  const org = await c.env.DB.prepare('SELECT * FROM organizations WHERE slug = ?')
    .bind(c.req.param('slug'))
    .first<OrgRow>();
  if (!org || org.status === 'suspended') return c.notFound();

  const events = await c.env.DB.prepare(
    `${EVENT_SELECT} WHERE e.org_id = ? AND e.status = 'published' ORDER BY COALESCE(e.starts_at, 1e12)`,
  )
    .bind(org.id)
    .all<EventRow>();

  return c.html(
    <Layout title={org.name} user={c.get('user')} active="orgs">
      <section class="section" style="padding-top:20px">
        <div class="hero-left" style="border-radius:var(--r-lg);min-height:0;align-items:flex-start">
          {org.logo_url && <img class="org-logo" src={org.logo_url} alt={`Logo ${org.name}`} />}
          <div class="chips">
            {org.is_demo === 1 && <DemoBadge />}
            <span class={statusChip(org.status)}>{org.status}</span>
          </div>
          <h1>{org.name}</h1>
          <p>
            {orNotSet(org.faculty)} · {orNotSet(org.university)}
          </p>
          {org.description ? <p style="max-width:60ch">{org.description}</p> : null}
        </div>

        <div class="grid-3" style="margin-top:20px">
          <div class="card">
            <h4>Kontak</h4>
            <p class="small muted">{orNotSet(org.contact_email)}</p>
            <p class="hint">Dilengkapi pengurus lewat dashboard organisasi.</p>
          </div>
          <div class="card">
            <h4>Status verifikasi</h4>
            <p class="small muted">{org.status}</p>
          </div>
          <div class="card">
            <h4>Event dipublikasikan</h4>
            <p class="small muted num">{events.results.length}</p>
          </div>
        </div>

        <div class="section-head" style="margin-top:40px">
          <h2>Kegiatan</h2>
        </div>
        {events.results.length ? (
          <div class="grid-4">
            {events.results.map((e) => (
              <EventCard e={e} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No events have been published yet."
            body={`${org.name} belum mempublikasikan kegiatan di FEB EventHub.`}
          />
        )}
      </section>
    </Layout>,
  );
});

publicRoutes.get('/about', (c) =>
  c.html(
    <Layout title="About" user={c.get('user')} active="about">
      <section class="section" style="padding-top:20px;max-width:72ch">
        <h1>Tentang FEB EventHub</h1>
        <p class="muted" style="margin-top:18px">
          FEB EventHub adalah platform pengelolaan kegiatan untuk organisasi mahasiswa di Fakultas
          Ekonomika dan Bisnis, Universitas Diponegoro. Satu akun mahasiswa untuk menemukan dan
          mendaftar kegiatan, satu workspace per organisasi untuk mengelolanya.
        </p>
        <h2 style="margin-top:36px">Apa yang sudah berjalan</h2>
        <ul class="muted" style="margin-top:14px;line-height:1.9">
          <li>Akun, sesi login, dan pembagian hak akses per organisasi.</li>
          <li>Event: buat, ubah, publikasikan, batalkan, hapus.</li>
          <li>Pendaftaran peserta dengan kode tiket unik.</li>
          <li>Presensi lewat pemindaian kode tiket.</li>
          <li>Rekap peserta dan kehadiran per event.</li>
        </ul>
        <h2 style="margin-top:36px">Yang belum ada</h2>
        <p class="muted" style="margin-top:14px">
          Penerbitan sertifikat, unggah berkas, pembayaran langganan, dan notifikasi email belum
          dibangun. Struktur datanya sudah disiapkan, tetapi alurnya belum berjalan.
        </p>
      </section>
    </Layout>,
  ),
);

publicRoutes.get('/contact', (c) =>
  c.html(
    <Layout title="Contact" user={c.get('user')} active="contact">
      <section class="section" style="padding-top:20px;max-width:60ch">
        <h1>Kontak</h1>
        <p class="muted" style="margin-top:18px">
          Alamat surel dan kontak resmi platform belum ditetapkan, jadi halaman ini sengaja dibiarkan
          kosong daripada diisi data karangan. Founder dapat mengisinya lewat Super Admin dashboard
          setelah kontak resmi tersedia.
        </p>
      </section>
    </Layout>,
  ),
);
