/** Worker entry point: shared middleware, then the four route groups. */
import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { SESSION_COOKIE, readSession } from './auth';
import type { SessionUser } from './auth';
import { accountRoutes } from './accounts';
import { adminRoutes } from './admin';
import { certificateRoutes } from './certificates';
import { mediaRoutes } from './media';
import { orgRoutes } from './org';
import { participateRoutes } from './participate';
import { publicRoutes } from './public';
import { Layout } from './ui';

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  BOOTSTRAP_SECRET?: string;
}

export interface Vars {
  user: SessionUser | null;
  ip: string;
}

const app = new Hono<{ Bindings: Env; Variables: Vars }>();

// Registered before the middleware so a deploy check never depends on the
// database or the session lookup.
app.get('/__health', (c) => c.text('ok'));

app.use(
  '*',
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      // 'unsafe-inline' covers the inline <style> and the small inline scripts
      // this app ships. The only external script is the QR renderer on cdnjs.
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      // https: lets an organizer point a poster at an image host. Only https
      // passes checkImageUrl, so no http or javascript URL can reach an <img>.
      imgSrc: ["'self'", 'data:', 'https:'],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
    referrerPolicy: 'strict-origin-when-cross-origin',
    xFrameOptions: 'DENY',
  }),
);

app.use('*', async (c, next) => {
  c.set('ip', c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local');
  c.set('user', await readSession(c.env.DB, getCookie(c, SESSION_COOKIE)));
  await next();
});

/**
 * CSRF guard. Session cookies are SameSite=Lax, which already blocks
 * cross-site POSTs from a plain form, and this check closes the rest: a
 * state-changing request must carry an Origin that matches this host.
 * /bootstrap is exempt because it is called by the Founder from a terminal,
 * with no browser and no Origin header, and it has its own secret.
 */
app.use('*', async (c, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) || c.req.path.startsWith('/bootstrap')) {
    return next();
  }
  const origin = c.req.header('origin');
  if (origin && new URL(origin).host !== new URL(c.req.url).host) {
    return c.text('Cross-site request blocked.', 403);
  }
  await next();
});

app.route('/', publicRoutes);
app.route('/', mediaRoutes);
app.route('/', certificateRoutes);
app.route('/', accountRoutes);
app.route('/', participateRoutes);
app.route('/', orgRoutes);
app.route('/', adminRoutes);

app.notFound((c) =>
  c.html(
    <Layout title="Halaman tidak ditemukan" user={c.get('user')}>
      <section class="section center">
        <h1>404</h1>
        <p class="muted" style="margin:16px auto 0;max-width:46ch">
          Halaman ini tidak ada, atau Anda tidak punya akses ke sana.
        </p>
        <div class="btn-row" style="justify-content:center;margin-top:24px">
          <a class="btn btn-dark" href="/">
            Kembali ke beranda
          </a>
        </div>
      </section>
    </Layout>,
    404,
  ),
);

app.onError((err, c) => {
  console.error('unhandled', err);
  return c.html(
    <Layout title="Terjadi kesalahan" user={null}>
      <section class="section center">
        <h1>Terjadi kesalahan</h1>
        <p class="muted" style="margin:16px auto 0;max-width:46ch">
          Permintaan Anda tidak bisa diselesaikan. Coba lagi sebentar lagi.
        </p>
      </section>
    </Layout>,
    500,
  );
});

export default app;
