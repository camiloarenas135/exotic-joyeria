// Fotos de producto en alta calidad: al subir se guardan DOS archivos.
//   products/hq-<id>.webp        -> grande (modal de detalle, zoom en celular)
//   products/hq-<id>-thumb.webp  -> miniatura (tarjetas del catálogo)
// Las fotos viejas (sin prefijo "hq-") no tienen miniatura y se muestran tal cual.

/** Configuración de la foto grande: nítida en pantallas retina. */
export const FULL_IMAGE_OPTIONS = {
  maxSizeMB: 1.2,
  maxWidthOrHeight: 1800,
  initialQuality: 0.92,
  fileType: 'image/webp',
  useWebWorker: false, // el worker descarga código de jsdelivr y la CSP lo bloquea
} as const;

/** Configuración de la miniatura: la tarjeta mide ~400px, 800px cubre retina 2x. */
export const THUMB_IMAGE_OPTIONS = {
  maxSizeMB: 0.3,
  maxWidthOrHeight: 800,
  initialQuality: 0.88,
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

/** Rutas de Storage a borrar para una lista de URLs (incluye miniaturas). */
export function storagePathsFor(urls: string[]): string[] {
  return urls
    .filter((url) => url.includes('product-images/'))
    .flatMap((url) => {
      const thumb = thumbUrl(url);
      return thumb !== url ? [url, thumb] : [url];
    })
    .map((url) => url.split('product-images/')[1])
    .filter(Boolean);
}
