import React, { useState } from 'react';
import { ShoppingBag, ImageOff } from 'lucide-react';
import { type Product } from '../context/AppContext';
import { formatCOP, discountLabel, applyDiscount, wholesaleSavings } from '../lib/pricing';
import { whatsappLink } from '../lib/config';
import { useVariantStockMode } from '../lib/stock';
import { photoSrc, thumbSrc } from '../lib/images';

interface Props {
  product: Product;
  index: number;
  onSelect: (p: Product) => void;
  onAddToCart: (p: Product) => void;
}

const ProductCard: React.FC<Props> = ({ product, index, onSelect, onAddToCart }) => {
  const [hover, setHover] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const images = product.images && product.images.length > 0 ? product.images : [product.image];
  const current = hover && images[1] ? images[1] : images[0];
  const shownFull = photoSrc(current);
  // Miniatura liviana para el catálogo; si no existe, la foto grande
  const shown = thumbFailed ? shownFull : thumbSrc(current);
  const soldOut = product.stock <= 0;
  const hasVariants = (product.variants?.length ?? 0) > 0;
  const byVariant = useVariantStockMode();
  const cheapest = hasVariants ? cheapestVariant(product, byVariant) : null;
  const shownBase = cheapest ? cheapest.base : product.priceCop;
  const shownFinal = cheapest ? cheapest.final : product.effectivePriceCop;
  const wholesale = product.channel === 'wholesale';
  // Mayorista: sin promociones; se muestra el detal de referencia tachado y el ahorro
  const retailRef = wholesale ? (cheapest?.ref ?? product.retailRefCop ?? null) : null;
  const savings = wholesale ? wholesaleSavings(retailRef, shownFinal) : null;
  const hasPromo = !wholesale && shownFinal < shownBase;
  // Sin precio al detal (p. ej. solo para mayoristas): nunca mostrar $0
  const noPrice = !wholesale && shownBase <= 0;
  const priority = index < 4;

  return (
    <article
      className="group flex flex-col h-full"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="relative block w-full aspect-[4/5] overflow-hidden bg-surface mb-3 text-left"
        aria-label={`Ver ${product.name}`}
      >
        {shown && !imgFailed ? (
          <img
            src={shown}
            alt={product.name}
            width={400}
            height={500}
            loading={priority ? 'eager' : 'lazy'}
            {...{ fetchPriority: priority ? 'high' : 'auto' }}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => (shown !== shownFull ? setThumbFailed(true) : setImgFailed(true))}
            className={`w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03] ${soldOut ? 'opacity-60' : ''}`}
          />
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center text-black/65">
            <ImageOff size={28} strokeWidth={1.5} />
            <span className="text-[10px] mt-2 uppercase tracking-widest">Sin imagen</span>
          </span>
        )}
        {hasPromo && !soldOut && (
          <span className="absolute top-2 left-2 bg-ink text-gold text-[11px] font-semibold tracking-wider px-2 py-1">
            {discountLabel(shownBase, shownFinal)}
          </span>
        )}
        {soldOut && (
          <span className="absolute top-2 left-2 bg-ivory text-ink border border-ink text-[11px] font-semibold uppercase tracking-widest px-2 py-1">
            Agotado
          </span>
        )}
      </button>

      <div className="text-center px-1 flex flex-col grow">
        <h3 className="font-serif text-sm sm:text-base text-ink mb-1 line-clamp-2 min-h-[2.5rem] sm:min-h-[3rem]">{product.name}</h3>
        <p className="font-sans text-sm mb-3">
          {hasVariants && !noPrice && <span className="text-black/65 text-xs mr-1">Desde</span>}
          {noPrice ? (
            <span className="text-gold-dark font-medium">Precio por consultar</span>
          ) : (
            <span className="text-gold-dark font-semibold">{formatCOP(shownFinal)}</span>
          )}
          {hasPromo && !hasVariants && (
            <span className="ml-2 text-black/65 line-through text-xs">{formatCOP(product.priceCop)}</span>
          )}
        </p>
        {wholesale && retailRef !== null && retailRef > shownFinal && (
          <p className="-mt-2 mb-3 text-xs" data-testid="retail-ref">
            <span className="text-black/65 line-through">Detal {formatCOP(retailRef)}</span>
            {savings && <span className="block text-green-800">Ahorras {formatCOP(savings.cop)} ({savings.pct}%)</span>}
          </p>
        )}
        {soldOut ? (
          <a
            href={whatsappLink(`Hola, me interesa "${product.name}" cuando vuelva a estar disponible.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-auto w-full border border-ink text-ink py-3 min-h-11 flex items-center justify-center text-xs uppercase tracking-widest font-semibold hover:bg-ink hover:text-ivory transition-colors"
          >
            Avísame por WhatsApp
          </a>
        ) : noPrice ? (
          <a
            href={whatsappLink(`Hola, quiero consultar el precio de "${product.name}".`)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-auto w-full border border-ink text-ink py-3 min-h-11 flex items-center justify-center text-xs uppercase tracking-widest font-semibold hover:bg-ink hover:text-ivory transition-colors"
          >
            Consultar precio
          </a>
        ) : (
          <button
            type="button"
            onClick={() => (hasVariants || wholesale ? onSelect(product) : onAddToCart(product))}
            className="mt-auto w-full bg-ink text-ivory py-3 min-h-11 flex items-center justify-center gap-2 transition-colors duration-200 hover:bg-gold-dark"
          >
            <ShoppingBag size={14} />
            <span className="text-xs uppercase tracking-widest font-semibold">{wholesale ? 'Elegir cantidades' : hasVariants ? 'Elegir opción' : 'Añadir'}</span>
          </button>
        )}
      </div>
    </article>
  );
};

export default ProductCard;

/** Variante con el precio final más bajo; usa el precio efectivo del servidor cuando viene. */
function cheapestVariant(product: Product, byVariant: boolean): { base: number; final: number; ref: number | null } {
  const all = (product.variants ?? []).filter((v) => (v.price_cop ?? 0) > 0);
  // Con stock por variante, "Desde" ignora las variantes agotadas (si todas lo están, se muestra la más barata igual)
  const inStock = byVariant ? all.filter((v) => (v.stock ?? 1) > 0) : all;
  const list = (inStock.length > 0 ? inStock : all)
    .map((v) => {
      const base = v.price_cop as number;
      const final = typeof v.effective_price_cop === 'number' ? v.effective_price_cop : applyDiscount(base, product.promoKind, product.promoValue);
      const ref = v.retail_effective_price_cop ?? v.retail_price_cop ?? null;
      return { base, final, ref };
    });
  if (list.length === 0) return { base: product.priceCop, final: product.effectivePriceCop, ref: product.retailRefCop ?? null };
  return list.reduce((m, x) => (x.final < m.final ? x : m));
}
