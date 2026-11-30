/** Design system: tokens, page shell and the components every route reuses. */
import type { FC, PropsWithChildren } from 'hono/jsx';
import type { SessionUser } from './auth';

/**
 * Palette from the Founder's brief. Two values were darkened so text clears
 * WCAG AA on white: secondary text #777777 (4.48:1, under 4.5) became #6B6B6B
 * (5.26:1), and the lime is a background only — never a text colour.
 */
export const CSS = `
:root{
  --lime:#E7F56B; --lime-2:#DDF17A; --lime-deep:#C9DC4A;
  --bg:#FFFFFF; --bg-2:#F5F5F3; --ink:#151515; --ink-2:#6B6B6B; --line:#E8E8E5;
  --ok:#1F7A4C; --warn:#8A5B00; --danger:#B3261E;
  --r-sm:12px; --r:20px; --r-lg:32px; --r-xl:44px;
  --font:'Instrument Sans','Segoe UI',system-ui,-apple-system,sans-serif;
  color-scheme:light;
}
*{box-sizing:border-box}
html{overflow-x:clip;scroll-behavior:smooth}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
body{margin:0;background:var(--bg-2);color:var(--ink);font-family:var(--font);
  font-size:16px;line-height:1.55;-webkit-font-smoothing:antialiased;overflow-x:clip}
h1,h2,h3,h4{margin:0;line-height:1.06;letter-spacing:-.03em;font-weight:600;text-wrap:balance}
h1{font-size:clamp(34px,5.4vw,62px)} h2{font-size:clamp(27px,3.6vw,42px)}
h3{font-size:19px;letter-spacing:-.02em} h4{font-size:15px;letter-spacing:-.01em}
p{margin:0}
a{color:inherit;text-decoration:none}
:focus-visible{outline:2.5px solid var(--ink);outline-offset:3px;border-radius:8px}
img{max-width:100%;display:block}

.shell{max-width:1200px;margin:0 auto;
  padding-left:max(16px,env(safe-area-inset-left,0px));
  padding-right:max(16px,env(safe-area-inset-right,0px))}
.frame{background:var(--bg);border-radius:var(--r-xl);margin:14px auto;max-width:1240px;
  padding-block:14px;overflow:clip}
.stack{display:grid;gap:14px}
.muted{color:var(--ink-2)}
.small{font-size:13.5px}
.center{text-align:center}

/* ---- nav ---- */
.nav{display:flex;align-items:center;gap:10px;padding-block:6px 20px;flex-wrap:wrap}
.nav-group{display:flex;align-items:center;gap:6px;background:var(--bg-2);
  border-radius:999px;padding:5px}
.nav-group a{padding:9px 16px;border-radius:999px;font-size:14px;font-weight:500;white-space:nowrap}
.nav-group a:hover{background:var(--bg)}
.nav-group a[aria-current="page"]{background:var(--ink);color:var(--bg)}
.logo{display:flex;align-items:center;gap:9px;font-weight:600;letter-spacing:-.03em;
  font-size:16px;margin-inline:auto;padding:9px 18px;background:var(--bg-2);border-radius:999px}
.logo svg{flex:none}
.nav-right{display:flex;align-items:center;gap:6px;margin-left:auto}

/* ---- buttons ---- */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;
  font:inherit;font-size:14.5px;font-weight:500;padding:12px 22px;border-radius:999px;
  border:1px solid transparent;transition:background .18s ease,border-color .18s ease,transform .18s ease}
.btn:active{transform:translateY(1px)}
.btn-dark{background:var(--ink);color:var(--bg)}
.btn-dark:hover{background:#2c2c2c}
.btn-lime{background:var(--lime);color:var(--ink)}
.btn-lime:hover{background:var(--lime-deep)}
.btn-line{background:var(--bg);color:var(--ink);border-color:var(--line)}
.btn-line:hover{border-color:var(--ink)}
.btn-sm{padding:9px 16px;font-size:13.5px}
.btn[disabled],.btn[aria-disabled="true"]{opacity:.45;pointer-events:none}
.btn-row{display:flex;gap:10px;flex-wrap:wrap}

/* ---- hero ---- */
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.08fr);gap:14px}
.hero-left{background:var(--lime);border-radius:var(--r-lg);padding:46px 40px;
  display:flex;flex-direction:column;justify-content:center;gap:22px;min-height:430px}
.eyebrow{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:500}
.hero-right{background:var(--bg-2);border-radius:var(--r-lg);padding:20px;position:relative;
  display:flex;flex-direction:column;gap:14px;justify-content:space-between;min-height:430px}
.float-card{background:var(--bg);border-radius:var(--r);padding:13px 15px;box-shadow:0 6px 24px rgba(21,21,21,.07)}
.tagpin{position:absolute;background:var(--bg);border-radius:999px;padding:6px 13px;font-size:12.5px;
  font-weight:500;box-shadow:0 4px 16px rgba(21,21,21,.1);display:inline-flex;align-items:center;gap:7px}
.tagpin::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--lime-deep)}

/* ---- editorial strip ---- */
.strip{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.strip > *{border-radius:var(--r-lg);min-height:150px;display:grid;place-items:center;
  font-size:clamp(22px,2.8vw,36px);font-weight:600;letter-spacing:-.03em}
.strip .s-plain{background:var(--bg-2)}
.strip .s-lime{background:var(--lime)}
.strip .s-art{position:relative;overflow:clip;color:var(--bg)}
.strip .s-art span{position:relative;z-index:1}
.strip .s-art svg,.strip .s-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}

/* ---- cards ---- */
.grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.grid-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.card{background:var(--bg);border:1px solid var(--line);border-radius:var(--r);padding:20px;
  display:flex;flex-direction:column;gap:9px;min-width:0}
.card-soft{background:var(--bg-2);border-color:transparent}

.ev{background:var(--bg);border:1px solid var(--line);border-radius:var(--r-lg);overflow:clip;
  display:flex;flex-direction:column;min-width:0;transition:border-color .18s ease}
.ev:hover{border-color:var(--ink)}
.ev-cover{aspect-ratio:4/3;position:relative;overflow:clip}
.ev-cover svg,.ev-cover img{width:100%;height:100%;display:block;object-fit:cover}
.cover-fill{width:100%;height:100%;display:block;object-fit:cover}
.org-logo{width:56px;height:56px;border-radius:14px;object-fit:cover;flex:none;background:var(--bg-2)}
.ev-body{padding:16px 17px 18px;display:flex;flex-direction:column;gap:7px;flex:1}
.ev-foot{margin-top:auto;padding-top:12px;display:flex;align-items:center;justify-content:space-between;gap:9px}

.chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;
  padding:4px 12px;font-size:12.5px;font-weight:500;white-space:nowrap;background:var(--bg)}
.chip-lime{background:var(--lime);border-color:transparent}
.chip-demo{background:var(--ink);color:var(--bg);border-color:transparent;letter-spacing:.07em;font-size:11px}
.chip-ok{color:var(--ok);border-color:currentColor}
.chip-warn{color:var(--warn);border-color:currentColor}
.chip-danger{color:var(--danger);border-color:currentColor}
.chips{display:flex;gap:6px;flex-wrap:wrap}

/* ---- table ---- */
.table-wrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14.5px;min-width:520px}
th{text-align:left;font-weight:500;color:var(--ink-2);font-size:13px;padding:0 12px 10px 0;
  border-bottom:1px solid var(--line)}
td{padding:16px 12px 16px 0;border-bottom:1px solid var(--line);vertical-align:middle}
tr:last-child td{border-bottom:0}
td .t-title{font-size:17px;font-weight:500;letter-spacing:-.02em}
.num{font-variant-numeric:tabular-nums}

/* ---- forms ---- */
.field{display:grid;gap:6px}
.field label{font-size:13.5px;font-weight:500}
input,select,textarea{font:inherit;font-size:15px;padding:12px 14px;border:1px solid var(--line);
  border-radius:var(--r-sm);background:var(--bg);color:var(--ink);width:100%;min-width:0}
input:focus,select:focus,textarea:focus{outline:2px solid var(--ink);outline-offset:-1px;border-color:transparent}
textarea{min-height:100px;resize:vertical}
.form-card{background:var(--bg);border:1px solid var(--line);border-radius:var(--r-lg);
  padding:32px;max-width:460px;margin:0 auto;display:grid;gap:16px}
.hint{font-size:12.5px;color:var(--ink-2)}
.alert{border-radius:var(--r-sm);padding:11px 14px;font-size:14px;border:1px solid}
.alert-bad{color:var(--danger);border-color:currentColor;background:#FDF3F2}
.alert-good{color:var(--ok);border-color:currentColor;background:#F1F9F4}

/* ---- empty state ---- */
.empty{display:grid;gap:12px;justify-items:center;text-align:center;padding:52px 24px;
  background:var(--bg-2);border-radius:var(--r-lg)}
.empty svg{opacity:.75}
.empty p{max-width:42ch}

/* ---- dashboard ---- */
.dash{display:grid;grid-template-columns:230px minmax(0,1fr);gap:20px;align-items:start}
.side{background:var(--bg);border:1px solid var(--line);border-radius:var(--r);padding:12px;
  display:grid;gap:2px;position:sticky;top:14px}
.side a{padding:10px 13px;border-radius:var(--r-sm);font-size:14px;font-weight:500}
.side a:hover{background:var(--bg-2)}
.side a[aria-current="page"]{background:var(--ink);color:var(--bg)}
.side .side-head{font-size:12px;color:var(--ink-2);padding:10px 13px 5px;font-weight:500}
.stat{background:var(--bg);border:1px solid var(--line);border-radius:var(--r);padding:18px 20px;display:grid;gap:3px}
.stat .v{font-size:32px;font-weight:600;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.stat .k{font-size:13px;color:var(--ink-2)}

.section{padding-block:56px}
.section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;
  margin-bottom:26px;flex-wrap:wrap}
footer{padding:40px 0 48px;border-top:1px solid var(--line);margin-top:40px;
  display:flex;gap:16px;justify-content:space-between;flex-wrap:wrap;font-size:13.5px;color:var(--ink-2)}

.reveal{opacity:0;transform:translateY(14px);transition:opacity .5s ease,transform .5s ease}
.reveal.in{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.reveal{opacity:1;transform:none;transition:none}}

@media (max-width:1000px){
  .hero{grid-template-columns:1fr}
  .hero-left{min-height:0;padding:34px 26px}
  .hero-right{min-height:330px}
  .grid-4,.strip{grid-template-columns:repeat(2,minmax(0,1fr))}
  .dash{grid-template-columns:1fr}
  .side{position:static;display:flex;flex-wrap:wrap;overflow-x:auto}
}
@media (max-width:640px){
  .grid-3,.grid-2,.grid-4{grid-template-columns:1fr}
  .strip{grid-template-columns:1fr}
  .nav-desktop{display:none}
  .form-card{padding:24px 20px}
  .section{padding-block:40px}
  .frame{border-radius:28px;margin:8px auto}
}
`;

/**
 * The event's own poster when it has one, otherwise deterministic generated art
 * so two events without a picture still never look alike.
 */
export const EventCover: FC<{ seed: string; src?: string | null; alt?: string }> = ({ seed, src, alt }) => {
  if (src) {
    return <img class="cover-fill" src={src} alt={alt ?? 'Poster kegiatan'} loading="lazy" />;
  }
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  const pick = (n: number, salt: number) => Math.floor(((h >>> salt) % 1000) / 1000 * n);
  const grounds = ['#E7F56B', '#151515', '#DDF17A', '#F5F5F3', '#C9DC4A'];
  const ground = grounds[pick(grounds.length, 3)]!;
  const onDark = ground === '#151515';
  const mark = onDark ? '#E7F56B' : '#151515';
  const rot = pick(4, 7) * 90;
  const variant = pick(3, 11);
  return (
    <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Sampul event">
      <rect width="160" height="120" fill={ground} />
      <g transform={`rotate(${rot} 80 60)`} fill="none" stroke={mark} stroke-width="3" opacity="0.9">
        {variant === 0 && (
          <>
            <circle cx="80" cy="60" r={22 + pick(14, 13)} />
            <path d="M18 96 L80 26 L142 96" />
          </>
        )}
        {variant === 1 && (
          <>
            <rect x="30" y="30" width="60" height="60" rx="14" />
            <circle cx="112" cy="78" r="20" />
            <path d="M14 22 H146" />
          </>
        )}
        {variant === 2 && (
          <>
            <path d="M20 90 Q 56 22 92 90 T 150 70" />
            <circle cx="46" cy="36" r="12" />
            <rect x="100" y="24" width="38" height="38" rx="19" />
          </>
        )}
      </g>
    </svg>
  );
};

const Logo: FC = () => (
  <span class="logo">
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="0" y="4" width="2.6" height="8" rx="1.3" fill="#151515" />
      <rect x="4.4" y="0" width="2.6" height="16" rx="1.3" fill="#151515" />
      <rect x="8.8" y="2.5" width="2.6" height="11" rx="1.3" fill="#151515" />
      <rect x="13.2" y="5.5" width="2.6" height="5" rx="1.3" fill="#151515" />
    </svg>
    FEB EventHub
  </span>
);

export const EmptyState: FC<{ title: string; body: string; cta?: { href: string; label: string } }> = ({
  title,
  body,
  cta,
}) => (
  <div class="empty">
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#151515" stroke-width="1.4" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="4" />
      <path d="M8 3v4M16 3v4M3 11h18" />
    </svg>
    <h3>{title}</h3>
    <p class="muted">{body}</p>
    {cta && (
      <a class="btn btn-dark btn-sm" href={cta.href}>
        {cta.label}
      </a>
    )}
  </div>
);

export interface LayoutProps {
  title: string;
  user: SessionUser | null;
  active?: string;
  wide?: boolean;
}

export const Layout: FC<PropsWithChildren<LayoutProps>> = ({ title, user, active, children }) => {
  const link = (href: string, label: string, key: string) => (
    <a href={href} aria-current={active === key ? 'page' : undefined}>
      {label}
    </a>
  );
  return (
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{title} · FEB EventHub</title>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&display=swap"
        />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <div class="frame">
          <div class="shell">
            <nav class="nav">
              <div class="nav-group nav-desktop">
                {link('/', 'Home', 'home')}
                {link('/events', 'Explore Events', 'events')}
                {link('/organizations', 'Organizations', 'orgs')}
              </div>
              <a href="/">
                <Logo />
              </a>
              <div class="nav-right">
                <div class="nav-group nav-desktop">
                  {link('/about', 'About', 'about')}
                  {link('/contact', 'Contact', 'contact')}
                </div>
                {user ? (
                  <>
                    <a class="btn btn-line btn-sm" href={user.role === 'super_admin' ? '/admin' : '/me'}>
                      {user.role === 'super_admin' ? 'Super Admin' : 'Akun saya'}
                    </a>
                    <form method="post" action="/logout">
                      <button class="btn btn-dark btn-sm" type="submit">
                        Keluar
                      </button>
                    </form>
                  </>
                ) : (
                  <>
                    <a class="btn btn-line btn-sm" href="/login">
                      Login
                    </a>
                    <a class="btn btn-dark btn-sm" href="/register">
                      Register
                    </a>
                  </>
                )}
              </div>
            </nav>
            {children}
            <footer>
              <span>© {new Date().getFullYear()} FEB EventHub</span>
              <span>Fakultas Ekonomika dan Bisnis · Universitas Diponegoro</span>
            </footer>
          </div>
        </div>
        <script
          dangerouslySetInnerHTML={{
            __html: `
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((rows) => {
    for (const r of rows) if (r.isIntersecting) { r.target.classList.add('in'); io.unobserve(r.target); }
  }, { rootMargin: '0px 0px -8%' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
} else {
  document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
}
for (const f of document.querySelectorAll('form[data-busy]')) {
  f.addEventListener('submit', () => {
    const b = f.querySelector('button[type=submit]');
    if (b) { b.setAttribute('aria-disabled', 'true'); b.textContent = b.dataset.busy || 'Memproses...'; }
  });
}`,
          }}
        />
      </body>
    </html>
  );
};

/** Dates the Founder has not set stay visibly unset instead of being invented. */
export function fmtDate(ts: number | null): string {
  if (!ts) return 'Belum ditentukan';
  // Workers run in UTC, so name the zone or an evening event in Jakarta can
  // print the day before.
  return new Date(ts * 1000).toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function fmtRupiah(value: number | null): string {
  if (value === null || value === undefined) return 'Belum ditentukan';
  if (value === 0) return 'Gratis';
  return `Rp${value.toLocaleString('id-ID')}`;
}

export function statusChip(status: string) {
  const map: Record<string, string> = {
    published: 'chip-ok',
    draft: 'chip-warn',
    cancelled: 'chip-danger',
    verified: 'chip-ok',
    pending: 'chip-warn',
    suspended: 'chip-danger',
  };
  return `chip ${map[status] ?? ''}`;
}
