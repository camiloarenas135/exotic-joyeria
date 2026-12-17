// Fotos de producto en alta calidad: al subir se guardan DOS archivos.
//   products/hq-<id>.webp        -> grande (modal de detalle, zoom en celular)
//   products/hq-<id>-thumb.webp  -> miniatura (tarjetas del catálogo)
// Las fotos viejas (sin prefijo "hq-") no tienen miniatura y se muestran tal cual.

/** Configuración de la foto grande: nítida en pantallas retina. */
// alwaysKeepResolution: si la foto pesa más del límite, se baja un poco la compresión
// pero NUNCA se encoge la foto (antes la librería la achicaba y se veía borrosa).
export const FULL_IMAGE_OPTIONS = {
  maxSizeMB: 3,
  maxWidthOrHeight: 2400,
  initialQuality: 0.95,
  alwaysKeepResolution: true,
  fileType: 'image/webp',
  useWebWorker: false, // el worker descarga código de jsdelivr y la CSP lo bloquea
} as const;

/** Configuración de la miniatura: la tarjeta mide ~400px, 1000px cubre celulares 2x-3x. */
export const THUMB_IMAGE_OPTIONS = {
  maxSizeMB: 0.8,
  maxWidthOrHeight: 1000,
  initialQuality: 0.92,
  alwaysKeepResolution: true,
  fileType: 'image/webp',
  useWebWorker: false,
} as const;

/** Rutas en el bucket para una foto nueva (grande + miniatura). */
export function newProductImagePaths(): { full: string; thumb: string } {
  const id = `hq-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  return { full: `products/${id}.webp`, thumb: `products/${id}-thumb.webp` };
}

const HQ_RE = /\/products\/hq-[^/]+?\.webp$/;

/** URL de la miniatura si la foto la tiene; si no, la misma URL. */
export function thumbUrl(url: string | undefined | null): string {
  if (!url) return '';
  return HQ_RE.test(url) && !url.endsWith('-thumb.webp')
    ? url.replace(/\.webp$/, '-thumb.webp')
    : url;
}

// Solo las carpetas públicas de la tienda; debe coincidir con PHOTO en worker/index.js
// Vale para las fotos nuevas (exoticjoyeria.lat/fotos/) y las que se subieron cuando vivían en Supabase.
const STORED_PHOTO_RE = /^https:\/\/(?:exoticjoyeria\.lat\/fotos|[^/]+\.supabase\.co\/storage\/v1\/object\/public\/product-images)\/((?:products|hero)\/[\w.-]+\.(?:webp|jpe?g|png))$/i;

/**
 * URL para MOSTRAR una foto: pasa por /fotos/ de nuestro dominio (Cloudflare R2 + caché) y no gasta
 * la cuota de tráfico de Supabase.
 */
export function photoSrc(url: string | undefined | null): string {
  if (!url) return '';
  const m = url.match(STORED_PHOTO_RE);
  return m ? `/fotos/${m[1]}` : url;
}

/** Igual que photoSrc, pero con la miniatura: usar en todo lo que no sea la foto ampliada. */
export function thumbSrc(url: string | undefined | null): string {
  return photoSrc(thumbUrl(url));
}

/** Foto vieja guardada en nuestro Storage antes del sistema de alta calidad (sin prefijo "hq-"). */
export function isLegacyProductImage(url: string): boolean {
  return url.includes('/product-images/products/') && !url.includes('/products/hq-');
}

/** Rutas de las fotos a borrar para una lista de URLs (incluye miniaturas). */
export function storagePathsFor(urls: string[]): string[] {
  return urls
    .flatMap((url) => {
      const thumb = thumbUrl(url);
      return thumb !== url ? [url, thumb] : [url];
    })
    .map((url) => url.match(STORED_PHOTO_RE)?.[1] ?? '')
    .filter(Boolean);
}
