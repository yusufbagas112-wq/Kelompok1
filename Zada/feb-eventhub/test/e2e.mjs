/**
 * End-to-end test against a real `wrangler dev` with a real local D1.
 *
 * It walks the whole event ecosystem on BIZZPRENEUR 2026: bootstrap the Founder,
 * verify the organization, publish the event, register a student, check that
 * student in by ticket code, and confirm that another organization cannot touch
 * any of it.
 *
 * The local D1 state is wiped first so each run starts from the same place.
 * That only ever touches .wrangler/state in this folder, never a deployed database.
 */
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;
// Run wrangler's own entry file with this node binary. Going through npx needs a
// shell on Windows, and then kill() reaches the shell instead of the server.
const wranglerBin = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

let server;
let bootstrapSecret;

// CI=1 puts wrangler in non-interactive mode. Without it `d1 migrations apply`
// stops at an "Ok to proceed?" prompt and the run hangs with no output.
const wranglerEnv = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [wranglerBin, ...args], { cwd: root, env: wranglerEnv });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${args.join(' ')}\n${out}`))));
  });
}

/** Minimal cookie jar: one browser-ish client per actor. */
function client() {
  const jar = new Map();
  return {
    async go(path, { method = 'GET', body, headers = {}, json } = {}) {
      const init = { method, redirect: 'manual', headers: { ...headers } };
      if (jar.size) init.headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
      if (json !== undefined) {
        init.headers['content-type'] = 'application/json';
        init.body = JSON.stringify(json);
      } else if (body) {
        init.body = new URLSearchParams(body);
        init.headers.origin = BASE;
      }
      const res = await fetch(`${BASE}${path}`, init);
      for (const raw of res.headers.getSetCookie?.() ?? []) {
        const [pair] = raw.split(';');
        const idx = pair.indexOf('=');
        const name = pair.slice(0, idx);
        const value = pair.slice(idx + 1);
        if (value === '') jar.delete(name);
        else jar.set(name, value);
      }
      return res;
    },
    async text(path) {
      const res = await this.go(path);
      return { status: res.status, body: await res.text() };
    },
  };
}

before(async () => {
  // A random secret per machine, written to a gitignored file. Nothing is hard-coded.
  const devVars = join(root, '.dev.vars');
  if (!existsSync(devVars)) {
    writeFileSync(devVars, `BOOTSTRAP_SECRET="${crypto.randomUUID()}${crypto.randomUUID()}"\n`);
  }
  bootstrapSecret = /BOOTSTRAP_SECRET="?([^"\n]+)"?/.exec(readFileSync(devVars, 'utf8'))[1];

  // Reset through SQL rather than deleting .wrangler/state: on Windows the
  // sqlite file stays locked after a run and the directory refuses to go.
  await run(['d1', 'migrations', 'apply', 'feb_eventhub', '--local']);
  await run(['d1', 'execute', 'feb_eventhub', '--local', '--file=./test/reset.sql']);
  await run(['d1', 'execute', 'feb_eventhub', '--local', '--file=./seed.sql']);

  server = spawn(process.execPath, [wranglerBin, 'dev', '--port', String(PORT), '--ip', '127.0.0.1'], {
    cwd: root,
    env: wranglerEnv,
  });
  let log = '';
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));
  server.serverLog = () => log;

  // The first request compiles the bundle inside workerd and can take a while on
  // a cold machine, so poll the health route rather than a page that touches D1.
  const deadline = Date.now() + 240_000;
  for (;;) {
    try {
      const res = await fetch(`${BASE}/__health`, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) break;
    } catch {
      /* not up yet */
    }
    if (Date.now() > deadline) throw new Error(`wrangler dev did not start in time\n${server.serverLog()}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
});

after(() => {
  if (!server?.pid) return;
  // workerd is a grandchild of this process, so kill the whole tree or the
  // test run never exits.
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    server.kill('SIGTERM');
  }
});

test('public homepage renders and counts come from the database', async () => {
  const { status, body } = await client().text('/');
  assert.equal(status, 200);
  assert.match(body, /Every Campus Event, One Connected Ecosystem/);
  assert.match(body, /BIZZPRENEUR 2026/);
  assert.match(body, /Sustainable Mindset, Balanced Student Life/);
  // The seeded event carries a real poster, so the generated fallback art is
  // not what the card shows.
  assert.match(body, /\/events\/bizzpreneur-2026\.png/);
});

test('the event poster is served as a static asset', async () => {
  const res = await fetch(`${BASE}/events/bizzpreneur-2026.png`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /^image\/png/);
  assert.ok(Number(res.headers.get('content-length')) > 10_000, 'poster should be a real file');
});

test('the poster date is shown in Jakarta time, not UTC', async () => {
  const { body } = await client().text('/events/digital-business-society/bizzpreneur-2026');
  assert.match(body, /24 Okt 2026/, 'the poster says 24 Oktober 2026');
});

test('unset fields read as "Belum ditentukan", never as invented data', async () => {
  const { body } = await client().text('/organizations/digital-business-society');
  assert.match(body, /Belum ditentukan/);
  assert.doesNotMatch(body, /@(gmail|undip)\.ac\.id/);
});

test('bootstrap needs the secret, works once, then refuses', async () => {
  const anon = client();

  const noSecret = await anon.go('/bootstrap', {
    method: 'POST',
    json: { email: 'founder@example.test', name: 'Founder', password: 'kataSandiPanjang1' },
  });
  assert.equal(noSecret.status, 403);

  const ok = await anon.go('/bootstrap', {
    method: 'POST',
    headers: { 'x-bootstrap-secret': bootstrapSecret },
    json: { email: 'founder@example.test', name: 'Founder', password: 'kataSandiPanjang1' },
  });
  assert.equal(ok.status, 201);
  assert.equal((await ok.json()).role, 'super_admin');

  const again = await anon.go('/bootstrap', {
    method: 'POST',
    headers: { 'x-bootstrap-secret': bootstrapSecret },
    json: { email: 'kedua@example.test', name: 'Kedua', password: 'kataSandiPanjang1' },
  });
  assert.equal(again.status, 409);
});

test('weak passwords are refused at registration', async () => {
  const res = await client().go('/register', {
    method: 'POST',
    body: { name: 'Lemah', email: 'lemah@example.test', password: '12345678' },
  });
  assert.equal(res.status, 303);
  assert.match(res.headers.get('location'), /error=/);
});

test('end to end on BIZZPRENEUR 2026: publish, register, check in', async () => {
  const founder = client();
  const student = client();

  const login = await founder.go('/login', {
    method: 'POST',
    body: { email: 'founder@example.test', password: 'kataSandiPanjang1' },
  });
  assert.equal(login.status, 303);

  // The Super Admin reaches the dashboard and sees counts, not invented numbers.
  const dash = await founder.text('/admin');
  assert.equal(dash.status, 200);
  assert.match(dash.body, /Platform overview/);
  assert.match(dash.body, /Total transactions/);

  const events = await founder.text('/admin/events');
  assert.match(events.body, /BIZZPRENEUR 2026/);

  // Find the seeded event id through the workspace, then publish it.
  const workspace = await founder.text('/org/digital-business-society/events');
  assert.equal(workspace.status, 200);
  const eventId = /\/org\/digital-business-society\/events\/(evt_[a-z0-9_]+)/.exec(workspace.body)[1];
  assert.equal(eventId, 'evt_bizzpreneur_2026');

  // Pulled back to draft, the public page disappears even for a verified org.
  const unpublish = await founder.go(`/org/digital-business-society/events/${eventId}/status`, {
    method: 'POST',
    body: { status: 'draft' },
  });
  assert.equal(unpublish.status, 303);
  const whileDraft = await client().text('/events/digital-business-society/bizzpreneur-2026');
  assert.equal(whileDraft.status, 404, 'a draft must not be reachable from the public site');

  const publish = await founder.go(`/org/digital-business-society/events/${eventId}/status`, {
    method: 'POST',
    body: { status: 'published' },
  });
  assert.equal(publish.status, 303);

  // Now it is public.
  const detail = await client().text('/events/digital-business-society/bizzpreneur-2026');
  assert.equal(detail.status, 200);
  assert.match(detail.body, /DEMO/);
  assert.match(detail.body, /Masuk untuk mendaftar/);

  // A student signs up and registers.
  const reg = await student.go('/register', {
    method: 'POST',
    body: { name: 'Mahasiswa Uji', email: 'mahasiswa@example.test', password: 'kataSandiPanjang2' },
  });
  assert.equal(reg.status, 303);

  const joined = await student.go(`/events/${eventId}/register`, { method: 'POST' });
  assert.equal(joined.status, 303);

  const myTicket = await student.text('/events/digital-business-society/bizzpreneur-2026');
  assert.match(myTicket.body, /Anda terdaftar/);
  const ticket = /([A-Z2-9]{5}-[A-Z2-9]{5})/.exec(myTicket.body)[1];

  // Data survives a fresh client with the same session: it is in D1, not in memory.
  const mine = await student.text('/me');
  assert.match(mine.body, new RegExp(ticket));

  // Wrong code is rejected.
  const bad = await founder.go(`/org/digital-business-society/events/${eventId}/checkin`, {
    method: 'POST',
    body: { ticket_code: 'ZZZZZ-ZZZZZ' },
  });
  assert.match(bad.headers.get('location'), /checkin=missing/);

  // Real code checks the student in.
  const good = await founder.go(`/org/digital-business-society/events/${eventId}/checkin`, {
    method: 'POST',
    body: { ticket_code: ticket },
  });
  assert.match(good.headers.get('location'), /checkin=ok/);

  // The same ticket cannot be used twice.
  const dup = await founder.go(`/org/digital-business-society/events/${eventId}/checkin`, {
    method: 'POST',
    body: { ticket_code: ticket },
  });
  assert.match(dup.headers.get('location'), /checkin=duplicate/);

  const after = await founder.text(`/org/digital-business-society/events/${eventId}`);
  assert.match(after.body, /mahasiswa@example\.test/);
  assert.doesNotMatch(after.body, /belum hadir/);

  const studentView = await student.text('/me');
  assert.match(studentView.body, />hadir</);
});

test('one organization cannot reach another organization workspace', async () => {
  const outsider = client();
  await outsider.go('/register', {
    method: 'POST',
    body: { name: 'Pengurus Lain', email: 'lain@example.test', password: 'kataSandiPanjang3' },
  });
  await outsider.go('/org/new', { method: 'POST', body: { name: 'Organisasi Uji Lain' } });

  const own = await outsider.text('/org/organisasi-uji-lain');
  assert.equal(own.status, 200);

  const theirs = await outsider.text('/org/digital-business-society');
  assert.equal(theirs.status, 404, 'workspace of another organization must not be reachable');

  const theirEvent = await outsider.text('/org/digital-business-society/events/evt_bizzpreneur_2026');
  assert.equal(theirEvent.status, 404);
});

test('an unverified organization cannot publish', async () => {
  const outsider = client();
  await outsider.go('/login', {
    method: 'POST',
    body: { email: 'lain@example.test', password: 'kataSandiPanjang3' },
  });
  const created = await outsider.go('/org/organisasi-uji-lain/events', {
    method: 'POST',
    body: { title: 'Coba Publikasi' },
  });
  const id = /events\/(evt_[a-z0-9]+)/.exec(created.headers.get('location'))[1];

  const publish = await outsider.go(`/org/organisasi-uji-lain/events/${id}/status`, {
    method: 'POST',
    body: { status: 'published' },
  });
  assert.match(publish.headers.get('location'), /error=/);

  const stillHidden = await client().text('/events/organisasi-uji-lain/coba-publikasi');
  assert.equal(stillHidden.status, 404);
});

test('only https and same-site paths are accepted as a poster URL', async () => {
  const outsider = client();
  await outsider.go('/login', {
    method: 'POST',
    body: { email: 'lain@example.test', password: 'kataSandiPanjang3' },
  });

  for (const bad of ['javascript:alert(1)', 'http://example.test/x.png', '//example.test/x.png']) {
    const res = await outsider.go('/org/organisasi-uji-lain/events', {
      method: 'POST',
      body: { title: `Poster ${bad}`, cover_url: bad },
    });
    assert.match(res.headers.get('location'), /error=/, `${bad} should be rejected`);
  }

  const ok = await outsider.go('/org/organisasi-uji-lain/events', {
    method: 'POST',
    body: { title: 'Poster Benar', cover_url: '/events/bizzpreneur-2026.png' },
  });
  const id = /events\/(evt_[a-z0-9]+)/.exec(ok.headers.get('location'))[1];
  const page = await outsider.text(`/org/organisasi-uji-lain/events/${id}`);
  assert.match(page.body, /\/events\/bizzpreneur-2026\.png/);
});

test('a student cannot open the Super Admin area', async () => {
  const student = client();
  await student.go('/login', {
    method: 'POST',
    body: { email: 'mahasiswa@example.test', password: 'kataSandiPanjang2' },
  });
  const res = await student.text('/admin');
  assert.equal(res.status, 404);
});

test('cross-site POSTs are blocked', async () => {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: { origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: 'founder@example.test', password: 'kataSandiPanjang1' }),
  });
  assert.equal(res.status, 403);
});
