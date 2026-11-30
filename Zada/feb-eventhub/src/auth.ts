/**
 * Passwords, sessions and access checks.
 *
 * Password hashing is PBKDF2-SHA256, the only slow KDF the Workers runtime
 * offers through WebCrypto. 100k iterations costs roughly 40-80ms of CPU, which
 * is over the 10ms budget of the Workers free plan: login and registration need
 * the paid plan. Lowering the count to fit the free plan would weaken every
 * stored password, so the cost stays and the plan has to match it.
 */

const PBKDF2_ITERATIONS = 100_000;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
export const SESSION_COOKIE = 'fe_session';

export type PlatformRole = 'super_admin' | 'student';
export type OrgRole = 'owner' | 'admin' | 'member';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: PlatformRole;
}

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomHex(bytes = 16): string {
  const out = new Uint8Array(bytes);
  crypto.getRandomValues(out);
  return [...out].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function newId(prefix: string): string {
  return `${prefix}_${randomHex(12)}`;
}

/** Ticket codes are read aloud and typed in at the door, so skip look-alike characters. */
export function newTicketCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const raw = new Uint8Array(10);
  crypto.getRandomValues(raw);
  const chars = [...raw].map((b) => alphabet[b % alphabet.length]);
  return `${chars.slice(0, 5).join('')}-${chars.slice(5).join('')}`;
}

export async function sha256Hex(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return toHex(bits);
}

/** Compare in constant time so a wrong password cannot be found byte by byte. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(password: string, salt: string, expected: string) {
  return timingSafeEqual(await hashPassword(password, salt), expected);
}

/**
 * Returns the raw token for the cookie. Only its SHA-256 reaches the database,
 * so a leaked `sessions` table cannot be replayed as a login.
 */
export async function createSession(db: D1Database, userId: string): Promise<string> {
  const token = randomHex(32);
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), userId, now + SESSION_TTL_SECONDS, now)
    .run();
  return token;
}

export async function readSession(db: D1Database, token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.expires_at > ?`,
    )
    .bind(await sha256Hex(token), Math.floor(Date.now() / 1000))
    .first<SessionUser>();
  return row ?? null;
}

export async function destroySession(db: D1Database, token: string | undefined): Promise<void> {
  if (!token) return;
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256Hex(token)).run();
}

export function sessionCookie(token: string, secure: boolean): string {
  const flags = ['Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${SESSION_TTL_SECONDS}`];
  if (secure) flags.push('Secure');
  return `${SESSION_COOKIE}=${token}; ${flags.join('; ')}`;
}

export function clearedCookie(secure: boolean): string {
  const flags = ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) flags.push('Secure');
  return `${SESSION_COOKIE}=; ${flags.join('; ')}`;
}

/**
 * Fixed-window counter in D1. Good enough to blunt password guessing from one
 * address; it is not a distributed limiter and resets on the window boundary.
 * shortcut: single-window counting, move to Durable Objects or the Rate Limiting
 * binding when the platform sees real traffic.
 */
export async function hitRateLimit(
  db: D1Database,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  const row = await db
    .prepare('SELECT count, window_start FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ count: number; window_start: number }>();

  if (!row || now - row.window_start >= windowSeconds) {
    await db
      .prepare(
        `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
           ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`,
      )
      .bind(key, now)
      .run();
    return true;
  }
  if (row.count >= limit) return false;
  await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}

export async function writeAudit(
  db: D1Database,
  actorUserId: string | null,
  action: string,
  entity: string | null,
  entityId: string | null,
  detail?: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO audit_logs (id, actor_user_id, action, entity, entity_id, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(newId('log'), actorUserId, action, entity, entityId, detail ?? null, Math.floor(Date.now() / 1000))
    .run();
}

/** The caller's rights inside one organization. `null` means no access at all. */
export async function orgAccess(
  db: D1Database,
  user: SessionUser | null,
  orgId: string,
): Promise<OrgRole | 'super_admin' | null> {
  if (!user) return null;
  if (user.role === 'super_admin') return 'super_admin';
  const row = await db
    .prepare('SELECT org_role FROM memberships WHERE user_id = ? AND org_id = ?')
    .bind(user.id, orgId)
    .first<{ org_role: OrgRole }>();
  return row?.org_role ?? null;
}

export function canManageOrg(access: OrgRole | 'super_admin' | null): boolean {
  return access === 'super_admin' || access === 'owner' || access === 'admin';
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

/**
 * Posters and logos are pasted in by organizers, so the value is untrusted.
 * Only two shapes are allowed into an `src`: a path this Worker serves itself,
 * and an https address. That rules out `javascript:`, `data:` and plain http.
 * Returns the cleaned value, or an error message.
 */
export function checkImageUrl(raw: string): { url: string | null } | { error: string } {
  const value = raw.trim();
  if (value === '') return { url: null };
  if (value.length > 500) return { error: 'Tautan gambar terlalu panjang.' };
  if (value.startsWith('/')) {
    // A second slash would be a protocol-relative URL pointing off-site.
    if (value.startsWith('//')) return { error: 'Tautan gambar tidak valid.' };
    return { url: value };
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { error: 'Tautan gambar harus diawali https:// atau / untuk berkas di situs ini.' };
  }
  if (parsed.protocol !== 'https:') return { error: 'Tautan gambar harus memakai https://.' };
  return { url: parsed.toString() };
}

/** Rejects the passwords that break in a dictionary run, without pretending to be a strength meter. */
export function passwordProblem(value: string): string | null {
  if (value.length < 10) return 'Kata sandi minimal 10 karakter.';
  if (value.length > 200) return 'Kata sandi terlalu panjang.';
  if (/^\d+$/.test(value)) return 'Kata sandi tidak boleh hanya angka.';
  return null;
}
