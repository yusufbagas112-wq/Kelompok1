/** Uploaded posters and logos: store them in R2, serve them back safely. */
import { Hono } from 'hono';
import type { Env, Vars } from './index';
import { MAX_UPLOAD_BYTES, newId, sniffImageType } from './auth';

/**
 * Stores one uploaded image and returns the path to reference it by.
 *
 * The declared content type and the filename both come from the client, so
 * neither is used: the first bytes decide the type, and the key is generated
 * here. That keeps an "image" from being served back as something executable
 * and keeps a crafted filename out of the object key.
 */
export async function storeUpload(
  env: Env,
  orgId: string,
  userId: string,
  file: File,
): Promise<{ url: string } | { error: string }> {
  if (file.size === 0) return { error: 'Berkas kosong.' };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: `Ukuran berkas melebihi ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.` };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImageType(bytes);
  if (!sniffed) return { error: 'Berkas harus berupa gambar PNG, JPEG, WebP, atau GIF.' };

  const key = `${newId('med')}.${sniffed.ext}`;
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: sniffed.type } });
  await env.DB.prepare(
    `INSERT INTO media (id, org_id, key, content_type, size_bytes, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(newId('mrow'), orgId, key, sniffed.type, bytes.byteLength, userId, Math.floor(Date.now() / 1000))
    .run();

  return { url: `/media/${key}` };
}

export const mediaRoutes = new Hono<{ Bindings: Env; Variables: Vars }>();

mediaRoutes.get('/media/:key', async (c) => {
  const key = c.req.param('key');
  // The type comes from our own row, never from the request or the object.
  const row = await c.env.DB.prepare('SELECT content_type FROM media WHERE key = ?')
    .bind(key)
    .first<{ content_type: string }>();
  if (!row) return c.notFound();

  const object = await c.env.MEDIA.get(key);
  if (!object) return c.notFound();

  return new Response(object.body, {
    headers: {
      'content-type': row.content_type,
      // Keys are random and a key is never rewritten, so this can cache hard.
      'cache-control': 'public, max-age=31536000, immutable',
      'content-disposition': 'inline',
      'x-content-type-options': 'nosniff',
      etag: object.httpEtag,
    },
  });
});
