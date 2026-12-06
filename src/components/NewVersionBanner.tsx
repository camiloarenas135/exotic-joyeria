import { useEffect, useState } from 'react';

// Avisa cuando se publicó una versión nueva de la página mientras el panel seguía abierto.
// Sin esto, una pestaña (o el celular) que quedó abierta sigue usando el código viejo,
// por ejemplo para subir fotos con la compresión anterior.

const SCRIPT_RE = /\/assets\/index-[\w-]+\.js/;

function currentBundle(): string | null {
  const el = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]');
  return el?.src.match(SCRIPT_RE)?.[0] ?? null;
}

async function liveBundle(): Promise<string | null> {
  try {
    const res = await fetch(`/?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.text()).match(SCRIPT_RE)?.[0] ?? null;
  } catch {
    return null;
  }
}

export default function NewVersionBanner() {
  const [outdated, setOutdated] = useState(false);

  useEffect(() => {
    const mine = currentBundle();
    if (!mine) return; // modo desarrollo: no hay bundle con hash
    let stopped = false;

    const check = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      const live = await liveBundle();
      if (!stopped && live && live !== mine) setOutdated(true);
    };

    check();
    const timer = window.setInterval(check, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);

  if (!outdated) return null;

  return (
    <div role="alert" className="mb-6 border border-amber-400 bg-amber-50 text-amber-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <p className="text-sm">
        Hay una versión nueva del panel. Recarga antes de subir fotos o editar productos.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="bg-black text-white px-4 min-h-11 text-xs uppercase tracking-wider hover:bg-gold transition-colors"
      >
        Recargar ahora
      </button>
    </div>
  );
}
