/**
 * Attendance certificates.
 *
 * A certificate is not a stored document: it is a page rendered from the
 * attendance record, so it cannot exist for someone who never checked in and
 * cannot drift from the event it belongs to. The code on it is public on
 * purpose, so anyone handed a printout can open the same page and see the same
 * facts.
 */
import { Hono } from 'hono';
import type { Env, Vars } from './index';
import { Layout, fmtDate } from './ui';

export const certificateRoutes = new Hono<{ Bindings: Env; Variables: Vars }>();

interface CertRow {
  certificate_code: string;
  checked_in_at: number;
  participant: string;
  event_title: string;
  event_slug: string;
  event_category: string | null;
  starts_at: number | null;
  certificate_enabled: number;
  certificate_signatory: string | null;
  certificate_signatory_role: string | null;
  org_name: string;
  org_slug: string;
  org_faculty: string | null;
  org_university: string | null;
  org_logo: string | null;
}

const CERT_SELECT = `
  SELECT a.certificate_code, a.checked_in_at,
         u.name AS participant,
         e.title AS event_title, e.slug AS event_slug, e.category AS event_category,
         e.starts_at, e.certificate_enabled, e.certificate_signatory, e.certificate_signatory_role,
         o.name AS org_name, o.slug AS org_slug, o.faculty AS org_faculty,
         o.university AS org_university, o.logo_url AS org_logo
    FROM attendance a
    JOIN registrations r ON r.id = a.registration_id
    JOIN users u ON u.id = r.user_id
    JOIN events e ON e.id = r.event_id
    JOIN organizations o ON o.id = e.org_id`;

const PRINT_CSS = `
.sheet{background:var(--bg);border:1px solid var(--line);border-radius:var(--r-lg);
  padding:54px 56px;max-width:900px;margin:0 auto;display:grid;gap:22px;
  border-top:10px solid var(--lime)}
.sheet .kicker{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-2)}
.sheet .who{font-size:clamp(30px,5vw,50px);font-weight:600;letter-spacing:-.03em;line-height:1.05}
.sheet .what{font-size:19px;max-width:60ch}
.sheet .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:18px;
  border-top:1px solid var(--line);padding-top:22px}
.sheet .grid div{display:grid;gap:3px}
.sheet .grid span:first-child{font-size:12px;color:var(--ink-2)}
.sign{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap;
  border-top:1px solid var(--line);padding-top:22px}
.sign .line{min-width:220px;border-top:1px solid var(--ink);padding-top:7px;font-size:14px}
.verify{font-variant-numeric:tabular-nums;font-size:14px;word-break:break-all}
@media print{
  @page{size:A4 landscape;margin:12mm}
  body{background:#fff}
  .frame{margin:0;border-radius:0;padding:0}
  .nav,footer,.no-print{display:none !important}
  .sheet{border:0;border-top:10px solid #C9DC4A;padding:0;max-width:none}
}
`;

certificateRoutes.get('/certificates/:code', async (c) => {
  const row = await c.env.DB.prepare(`${CERT_SELECT} WHERE a.certificate_code = ?`)
    .bind(c.req.param('code'))
    .first<CertRow>();

  if (!row) {
    return c.html(
      <Layout title="Sertifikat tidak ditemukan" user={c.get('user')}>
        <section class="section center">
          <h1>Sertifikat tidak ditemukan</h1>
          <p class="muted" style="margin:16px auto 0;max-width:48ch">
            Kode itu tidak terdaftar. Periksa kembali penulisannya, atau hubungi organisasi
            penyelenggara.
          </p>
        </section>
      </Layout>,
      404,
    );
  }

  // Turning certificates off withdraws them: the page stays, the claim does not.
  if (row.certificate_enabled !== 1) {
    return c.html(
      <Layout title="Sertifikat belum diterbitkan" user={c.get('user')}>
        <section class="section center">
          <h1>Sertifikat belum diterbitkan</h1>
          <p class="muted" style="margin:16px auto 0;max-width:48ch">
            Kehadiran pada {row.event_title} tercatat, tetapi {row.org_name} belum menerbitkan
            sertifikat untuk kegiatan ini.
          </p>
        </section>
      </Layout>,
      404,
    );
  }

  return c.html(
    <Layout title={`Sertifikat ${row.participant}`} user={c.get('user')}>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <section class="section">
        <div class="sheet">
          {row.org_logo && <img class="org-logo" src={row.org_logo} alt="" />}
          <span class="kicker">Sertifikat kehadiran</span>
          <div>
            <p class="muted" style="margin-bottom:10px">Diberikan kepada</p>
            <p class="who">{row.participant}</p>
          </div>
          <p class="what">
            atas kehadirannya dalam <strong>{row.event_title}</strong>
            {row.event_category ? ` (${row.event_category})` : ''} yang diselenggarakan oleh{' '}
            {row.org_name}
            {row.org_faculty ? `, ${row.org_faculty}` : ''}
            {row.org_university ? `, ${row.org_university}` : ''}.
          </p>

          <div class="grid">
            <div>
              <span>Tanggal kegiatan</span>
              <span>{fmtDate(row.starts_at)}</span>
            </div>
            <div>
              <span>Kehadiran tercatat</span>
              <span>{fmtDate(row.checked_in_at)}</span>
            </div>
            <div>
              <span>Kode verifikasi</span>
              <span class="verify">{row.certificate_code}</span>
            </div>
          </div>

          <div class="sign">
            <span class="small muted" style="max-width:38ch">
              Keaslian sertifikat ini dapat diperiksa dengan membuka halaman kode verifikasi di
              atas pada situs FEB EventHub.
            </span>
            {row.certificate_signatory ? (
              <span class="line">
                {row.certificate_signatory}
                {row.certificate_signatory_role ? (
                  <>
                    <br />
                    <span class="muted small">{row.certificate_signatory_role}</span>
                  </>
                ) : null}
              </span>
            ) : null}
          </div>
        </div>

        <div class="btn-row no-print" style="justify-content:center;margin-top:24px">
          <button class="btn btn-dark" type="button" id="print">
            Cetak atau simpan PDF
          </button>
          <a class="btn btn-line" href={`/events/${row.org_slug}/${row.event_slug}`}>
            Lihat kegiatan
          </a>
        </div>
      </section>
      <script
        dangerouslySetInnerHTML={{
          __html: `document.getElementById('print')?.addEventListener('click', () => window.print());`,
        }}
      />
    </Layout>,
  );
});
