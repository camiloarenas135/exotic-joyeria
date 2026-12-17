// Worker de exoticjoyeria.lat: delante de los archivos estáticos (binding ASSETS).
//  * www.exoticjoyeria.lat -> https://exoticjoyeria.lat (301, conserva ruta y query)
//  * /categoria/:slug -> /coleccion/:slug (301; la app conserva la misma redirección como respaldo)
//  * /admin y /mayoristas/* (acceso, pedidos…): X-Robots-Tag noindex. Para que Google vea el noindex NO se bloquean en robots.txt.
// La landing pública /mayoristas sí se indexa.
//  * /fotos/* -> fotos públicas de Supabase Storage guardadas en la caché de Cloudflare, para no gastar
//    la cuota de tráfico de Supabase en cada visita (el 16-dic-2026 esa cuota tumbó la tienda).
const APEX = 'exoticjoyeria.lat';
const NOINDEX = /^\/(admin(\/|$)|mayoristas\/)/;
const LEGACY_CATEGORY = /^\/categoria\/([^/]+)\/?$/;

const PHOTO = /^\/fotos\/((?:products|hero)\/[\w.-]+\.(?:webp|jpe?g|png))$/i;
const STORAGE = 'https://bimkpnteulwsqxxdfopx.supabase.co/storage/v1/object/public/product-images/';

function photoError(status) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function servePhoto(request, url, ctx) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return photoError(405);
  const match = url.pathname.match(PHOTO);
  if (!match) return photoError(404);

  // Clave sin query: ?x=1, ?x=2… no pueden forzar descargas repetidas desde Supabase
  const key = new Request(`https://${APEX}${url.pathname}`);
  let photo = await caches.default.match(key);
  if (!photo) {
    let origin;
    try {
      origin = await fetch(STORAGE + match[1]);
    } catch {
      return photoError(502);
    }
    const type = origin.headers.get('Content-Type') || '';
    if (!origin.ok || !type.startsWith('image/')) {
      await origin.body?.cancel();
      // Los errores (p. ej. 402 por cuota) nunca se guardan en caché
      return photoError(origin.status === 404 || origin.status === 400 ? 404 : 502);
    }
    photo = new Response(origin.body, {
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.hostname === `www.${APEX}`) {
      url.hostname = APEX;
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    if (url.pathname.startsWith('/fotos/')) return servePhoto(request, url, ctx);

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
