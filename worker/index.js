// Worker de exoticjoyeria.lat: delante de los archivos estáticos (binding ASSETS).
//  * www.exoticjoyeria.lat -> https://exoticjoyeria.lat (301, conserva ruta y query)
//  * /categoria/:slug -> /coleccion/:slug (301; la app conserva la misma redirección como respaldo)
//  * /admin y /mayoristas/* (acceso, pedidos…): X-Robots-Tag noindex. Para que Google vea el noindex NO se bloquean en robots.txt.
// La landing pública /mayoristas sí se indexa.
//  * /fotos/* -> fotos de productos y banners guardadas en R2 (binding FOTOS) con caché de Cloudflare. Subir y borrar
//    exige sesión de administrador. No se sirven desde Supabase: su cuota de tráfico tumbó la tienda el 16-dic-2026.
const APEX = 'exoticjoyeria.lat';
const NOINDEX = /^\/(admin(\/|$)|mayoristas\/)/;
const LEGACY_CATEGORY = /^\/categoria\/([^/]+)\/?$/;

const PHOTO = /^\/fotos\/((?:products|hero)\/[\w.-]+\.(?:webp|jpe?g|png))$/i;
const SUPABASE = 'https://bimkpnteulwsqxxdfopx.supabase.co';
const STORAGE = `${SUPABASE}/storage/v1/object/public/product-images/`;
const MAX_UPLOAD = 10 * 1024 * 1024;

/** Respuesta sin cuerpo que nunca se guarda en caché. */
function emptyResponse(status) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Clave sin query: ?x=1, ?x=2… no pueden forzar lecturas repetidas. Cambiar la versión descarta lo ya guardado en caché
const cacheKey = (path) => new Request(`https://${APEX}/fotos/${path}?v=r3`);

async function servePhoto(request, env, ctx, path) {
  const key = cacheKey(path);
  let photo = await caches.default.match(key);
  if (!photo) {
    let body;
    let type;
    const stored = await env.FOTOS.get(path);
    if (stored) {
      body = stored.body;
      type = stored.httpMetadata?.contentType || 'image/webp';
    } else {
      // Foto que aún está solo en Supabase (subida antes de R2): se sirve y queda copiada en R2
      let origin;
      try {
        origin = await fetch(STORAGE + path);
      } catch {
        return emptyResponse(502);
      }
      type = origin.headers.get('Content-Type') || '';
      if (!origin.ok || !type.startsWith('image/')) {
        await origin.body?.cancel();
        // Los errores (p. ej. 402 por cuota) nunca se guardan en caché
        return emptyResponse(origin.status === 404 || origin.status === 400 ? 404 : 502);
      }
      body = await origin.arrayBuffer();
      ctx.waitUntil(env.FOTOS.put(path, body, { httpMetadata: { contentType: type } }));
    }
    photo = new Response(body, {
      headers: {
        'Content-Type': type,
        // Cada foto subida tiene nombre único: se puede guardar un año
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
    ctx.waitUntil(caches.default.put(key, photo.clone()));
  }
  return request.method === 'HEAD' ? new Response(null, photo) : photo;
}

/** La misma regla que protege la base de datos: is_admin() evaluada con la sesión de quien llama. */
async function isAdmin(request) {
  const auth = request.headers.get('Authorization') || '';
  const apikey = request.headers.get('apikey') || '';
  if (!auth.startsWith('Bearer ') || !apikey) return false;
  try {
    const res = await fetch(`${SUPABASE}/rest/v1/rpc/is_admin`, {
      method: 'POST',
      headers: { Authorization: auth, apikey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    return res.ok && (await res.json()) === true;
  } catch {
    return false;
  }
}

/**
 * Tipo real según los primeros bytes. El nombre siempre termina en .webp, pero Safari/iPhone no sabe
 * crear WebP y manda JPEG (o PNG): son válidos y se guardan con su tipo verdadero.
 */
function imageType(bytes) {
  const text = String.fromCharCode(...bytes);
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') return 'image/webp';
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (text.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  return null;
}

async function uploadPhoto(request, env, path) {
  if (!path.endsWith('.webp')) return emptyResponse(415);
  if (Number(request.headers.get('Content-Length')) > MAX_UPLOAD) return emptyResponse(413);
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_UPLOAD) return emptyResponse(413);
  const contentType = imageType(new Uint8Array(body, 0, Math.min(12, body.byteLength)));
  if (!contentType) return emptyResponse(415);
  // Nunca sobrescribe: los nombres son únicos y la foto queda en caché un año
  const saved = await env.FOTOS.put(path, body, {
    httpMetadata: { contentType },
    onlyIf: new Headers({ 'If-None-Match': '*' }),
  });
  return emptyResponse(saved ? 201 : 409);
}

async function handlePhoto(request, env, ctx, url) {
  const path = url.pathname.match(PHOTO)?.[1];
  if (!path) return emptyResponse(404);
  if (request.method === 'GET' || request.method === 'HEAD') return servePhoto(request, env, ctx, path);
  if (request.method !== 'PUT' && request.method !== 'DELETE') return emptyResponse(405);
  if (!(await isAdmin(request))) return emptyResponse(403);
  if (request.method === 'PUT') return uploadPhoto(request, env, path);
  await env.FOTOS.delete(path);
  await caches.default.delete(cacheKey(path));
  return emptyResponse(204);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.hostname === `www.${APEX}`) {
      url.hostname = APEX;
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    if (url.pathname.startsWith('/fotos/')) return handlePhoto(request, env, ctx, url);

    const legacy = url.pathname.match(LEGACY_CATEGORY);
    if (legacy) {
      url.pathname = `/coleccion/${legacy[1]}`;
      return Response.redirect(url.toString(), 301);
    }

    const response = await env.ASSETS.fetch(request);
    if (NOINDEX.test(url.pathname)) {
      const res = new Response(response.body, response);
      res.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return res;
    }
    return response;
  },
};
