import { ExternalLink } from 'lucide-react';
import { BRANDS } from '@/content';
import type { Product } from '@/content/schemas';
import { t } from '@/i18n';
import { productLink } from '@/domain/shop';
import type { FitRating } from '@/domain/color';
import { GarmentIcon } from './GarmentIcon';
import { SaveButton, softBackground } from './look';
import { FitBadge, cx } from './ui';

export function ProductCard({ product, rating, className }: { product: Product; rating?: FitRating; className?: string }) {
  const brand = BRANDS.find((b) => b.id === product.brand);
  return (
    <a
      href={productLink(product, brand)}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className={cx('group block overflow-hidden rounded-card bg-card shadow-card transition active:scale-[0.99]', className)}
    >
      <div className="relative grid aspect-square place-items-center" style={{ background: product.image ? undefined : softBackground(product.hex) }}>
        {product.image ? (
          <img src={product.image} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <GarmentIcon type={product.type} hex={product.hex} className="w-[62%] drop-shadow-[0_8px_12px_rgba(0,0,0,0.12)] transition group-hover:scale-105" />
        )}
        <SaveButton id={`product:${product.id}`} kind="product" className="absolute right-2.5 top-2.5" />
        {rating && <FitBadge rating={rating} className="absolute bottom-2.5 left-2.5" />}
      </div>
      <div className="p-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{brand?.name ?? product.brand}</p>
        <p className="mt-0.5 line-clamp-2 text-[15px] font-medium leading-snug">{product.name}</p>
        <p className="mt-1.5 flex items-center gap-1.5 text-[13px]">
          <span className="size-3.5 shrink-0 rounded-full ring-1 ring-inset ring-black/10" style={{ background: product.hex }} aria-hidden />
          <span className="truncate">{product.colorName}</span>
          <span className="font-mono text-[10px] text-muted">{product.hex}</span>
        </p>
        <div className="mt-2 flex items-center justify-between">
          <span className="font-semibold tabular-nums">{product.priceEUR.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })}</span>
          <ExternalLink className="size-4 text-muted" aria-label={t('shop.toShop')} />
        </div>
      </div>
    </a>
  );
}
