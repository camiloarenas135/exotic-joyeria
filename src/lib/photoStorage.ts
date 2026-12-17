import { supabase } from './supabase';

// Las fotos se guardan en Cloudflare R2 a través del Worker (worker/index.js, ruta /fotos/*).
// El Worker comprueba con Supabase que la sesión sea de un administrador antes de escribir o borrar.
const PUBLIC_BASE = 'https://exoticjoyeria.lat/fotos/';

async function adminHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Tu sesión se venció. Vuelve a iniciar sesión.');
  return { Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '' };
}

function uploadErrorMessage(status: number): string {
  if (status === 401 || status === 403) return 'Tu sesión no tiene permiso para subir fotos. Vuelve a iniciar sesión.';
  if (status === 413) return 'La foto pesa demasiado. Usa una más liviana.';
  if (status === 415) return 'El archivo no es una imagen válida.';
  return 'No se pudo subir la foto. Inténtalo de nuevo.';
}

/** Sube una foto .webp y devuelve la URL pública que se guarda en la base de datos. */
export async function uploadPhoto(path: string, file: Blob): Promise<string> {
  const res = await fetch(`/fotos/${path}`, {
    method: 'PUT',
    headers: { ...(await adminHeaders()), 'Content-Type': 'image/webp' },
    body: file,
  });
  if (!res.ok) throw new Error(uploadErrorMessage(res.status));
  return PUBLIC_BASE + path;
}

/** Borra fotos. Devuelve false si alguna no se pudo borrar (no bloquea el guardado del producto). */
export async function removePhotos(paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true;
  try {
    // Primero Supabase: si quedara la copia vieja, el Worker la volvería a traer a R2
    const { error } = await supabase.storage.from('product-images').remove(paths);
    let ok = !error;
    const headers = await adminHeaders();
    for (let i = 0; i < paths.length; i += 6) {
      const results = await Promise.all(paths.slice(i, i + 6).map((p) => fetch(`/fotos/${p}`, { method: 'DELETE', headers })));
      ok = ok && results.every((r) => r.ok);
    }
    return ok;
  } catch (error) {
    console.warn('No se pudieron borrar fotos:', error);
    return false;
  }
}
