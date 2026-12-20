/** Darstellung von Looks: echtes Foto (falls vorhanden) oder ein „Flat Lay“ aus Silhouetten. */
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import type { GarmentType, Look } from '@/content/schemas';
import { t } from '@/i18n';
import { TYPE_CATEGORY } from '@/domain/garments';
import { oklch, oklchToHex } from '@/domain/color';
import { toggleSaved, useIsSaved } from '@/data/store';
import { GarmentIcon } from './GarmentIcon';
import { cx } from './ui';

interface FlatItem { type: GarmentType; hex: string; colorName: string }

const SLOT_STYLE: Record<string, string> = {
  layer: 'left-[2%] top-[10%] w-[50%] -rotate-6',
  top: 'left-[30%] top-[4%] w-[44%] rotate-2',
  dress: 'left-[28%] top-[4%] w-[46%]',
  bottom: 'left-[34%] top-[44%] w-[38%] -rotate-1',
  shoes: 'right-[4%] bottom-[6%] w-[28%] rotate-[-8deg]',
  accessory: 'right-[5%] top-[40%] w-[22%] rotate-6',
};

function slotOf(type: GarmentType): string {
  const c = TYPE_CATEGORY[type];
  if (c === 'jacket') return 'layer';
  if (c === 'top') return 'top';
  return c;
}

export function FlatLay({ items, background, className, label }: { items: FlatItem[]; background: string; className?: string; label: string }) {
  const used = new Set<string>();
  return (
    <div className={cx('relative aspect-square overflow-hidden', className)} style={{ background }} role="img" aria-label={label}>
      {items.map((it, i) => {
        let slot = slotOf(it.type);
        if (used.has(slot)) slot = slot === 'accessory' ? 'shoes' : 'accessory';
        used.add(slot);
        return (
          <div key={i} className={cx('absolute drop-shadow-[0_6px_10px_rgba(0,0,0,0.12)]', SLOT_STYLE[slot])}>
            <GarmentIcon type={it.type} hex={it.hex} className="h-auto w-full" />
          </div>
        );
      })}
    </div>
  );
}

export function softBackground(hex: string) {
  const c = oklch(hex);
  return oklchToHex({ l: 0.94, c: Math.min(0.025, c.c), h: c.h });
}

export function lookLabel(look: Look) {
  return `${look.title}: ${look.items.map((i) => `${t(`types.${i.type}`)} in ${i.colorName}`).join(', ')}`;
}

export function SaveButton({ id, kind, className, extra }: { id: string; kind: 'look' | 'product' | 'outfit'; className?: string; extra?: object }) {
  const saved = useIsSaved(id);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? t('common.unsave') : t('common.save_item')}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleSaved({ id, kind, ...extra }); }}
      className={cx('grid size-10 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition active:scale-90', className)}
    >
      <Heart className={cx('size-5', saved ? 'fill-[var(--color-bad)] text-bad' : 'text-ink')} strokeWidth={1.8} />
    </button>
  );
}

export function LookCard({ look, className }: { look: Look; className?: string }) {
  const bg = softBackground(look.items[0].hex);
  return (
    <Link to={`/outfits/look/${look.id}`} className={cx('group block overflow-hidden rounded-card bg-card shadow-card transition active:scale-[0.99]', className)}>
      <div className="relative">
        {look.photo ? (
          <img src={look.photo.url} alt={look.photo.alt} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover" />
        ) : (
          <FlatLay items={look.items} background={bg} label={lookLabel(look)} className="aspect-[4/5]" />
        )}
        <SaveButton id={`look:${look.id}`} kind="look" className="absolute right-3 top-3" />
        <div className="absolute bottom-3 left-3 flex -space-x-1.5" aria-hidden>
          {look.items.map((i, k) => <span key={k} className="size-6 rounded-full ring-2 ring-white" style={{ background: i.hex }} />)}
        </div>
      </div>
      <div className="p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t(`occasions.${look.occasion}`)} · {t(`rules.${look.rule}.title`)}</p>
        <p className="mt-1 font-display text-lg leading-snug">{look.title.split(': ')[1] ?? look.title}</p>
      </div>
    </Link>
  );
}
