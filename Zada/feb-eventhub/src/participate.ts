/** Student-facing actions on an event: take a seat, give it back. */
import { Hono } from 'hono';
import type { Env, Vars } from './index';
import { newId, newTicketCode, writeAudit } from './auth';

export const participateRoutes = new Hono<{ Bindings: Env; Variables: Vars }>();

async function eventPath(db: D1Database, eventId: string): Promise<string | null> {
  const row = await db
    .prepare('SELECT e.slug, o.slug AS org_slug FROM events e JOIN organizations o ON o.id=e.org_id WHERE e.id=?')
    .bind(eventId)
    .first<{ slug: string; org_slug: string }>();
  return row ? `/events/${row.org_slug}/${row.slug}` : null;
}

participateRoutes.post('/events/:id/register', async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('id');
  const back = await eventPath(c.env.DB, eventId);
  if (!back) return c.notFound();
  if (!user) return c.redirect(`/login?next=${encodeURIComponent(back)}`, 303);

  const event = await c.env.DB.prepare('SELECT id, status, capacity FROM events WHERE id=?')
    .bind(eventId)
    .first<{ id: string; status: string; capacity: number | null }>();
  if (!event) return c.notFound();
  if (event.status !== 'published') return c.redirect(back, 303);

  const existing = await c.env.DB.prepare('SELECT id, status FROM registrations WHERE event_id=? AND user_id=?')
    .bind(eventId, user.id)
    .first<{ id: string; status: string }>();

  // Re-registering after a cancellation reuses the row, so the unique pair still holds.
  if (existing) {
    if (existing.status === 'registered') return c.redirect(back, 303);
    if (!(await hasSeat(c.env.DB, event))) return c.redirect(`${back}?full=1`, 303);
    await c.env.DB.prepare("UPDATE registrations SET status='registered', ticket_code=? WHERE id=?")
      .bind(newTicketCode(), existing.id)
      .run();
    await writeAudit(c.env.DB, user.id, 'registration.rejoin', 'registration', existing.id);
    return c.redirect(back, 303);
  }

  if (!(await hasSeat(c.env.DB, event))) return c.redirect(`${back}?full=1`, 303);

  const id = newId('reg');
  await c.env.DB.prepare(
    `INSERT INTO registrations (id, event_id, user_id, status, ticket_code, created_at)
     VALUES (?, ?, ?, 'registered', ?, ?)`,
  )
    .bind(id, eventId, user.id, newTicketCode(), Math.floor(Date.now() / 1000))
    .run();
  await writeAudit(c.env.DB, user.id, 'registration.create', 'registration', id, eventId);
  return c.redirect(back, 303);
});

participateRoutes.post('/events/:id/unregister', async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('id');
  const back = await eventPath(c.env.DB, eventId);
  if (!back) return c.notFound();
  if (!user) return c.redirect(`/login?next=${encodeURIComponent(back)}`, 303);

  // Cancelling keeps the attendance record if the student already checked in,
  // so a cancellation cannot erase proof that they were there.
  const result = await c.env.DB.prepare(
    "UPDATE registrations SET status='cancelled' WHERE event_id=? AND user_id=? AND status='registered'",
  )
    .bind(eventId, user.id)
    .run();
  if (result.meta.changes) {
    await writeAudit(c.env.DB, user.id, 'registration.cancel', 'event', eventId);
  }
  return c.redirect(back, 303);
});

/**
 * Counts seats right before writing. Two requests in the same instant can still
 * both pass, so a full event may go one or two over its quota.
 * shortcut: no transaction around count-then-insert, move the check into a single
 * conditional INSERT or a Durable Object when quotas must hold exactly.
 */
async function hasSeat(db: D1Database, event: { id: string; capacity: number | null }): Promise<boolean> {
  if (event.capacity === null) return true;
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM registrations WHERE event_id=? AND status='registered'")
    .bind(event.id)
    .first<{ n: number }>();
  return (row?.n ?? 0) < event.capacity;
}
