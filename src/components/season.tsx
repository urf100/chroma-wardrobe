import type { ReactNode } from 'react';
import type { Season } from '@/content/schemas';
import { t } from '@/i18n';
import { ColorMesh, cx } from './ui';

/** Hero-Karte mit fließendem Verlauf aus den eigenen Farben. */
export function SeasonHero({ season, kicker, children, className }: { season: Season; kicker?: ReactNode; children?: ReactNode; className?: string }) {
  const colors = [season.palette.accents[0], season.palette.accents[2] ?? season.palette.accents[1], season.palette.core[4], season.palette.accents[4] ?? season.palette.core[8], season.palette.neutrals[0]].map((c) => c.hex);
  return (
    <section className={cx('relative isolate overflow-hidden rounded-[2rem] shadow-card', className)}>
      <ColorMesh colors={colors} animated />
      <div className="relative bg-gradient-to-t from-black/45 via-black/10 to-transparent px-6 pb-6 pt-28 text-white">
        {kicker && <p className="text-sm font-medium text-white/85">{kicker}</p>}
        <h2 className="mt-1 text-[2.8rem] font-medium leading-[0.95] drop-shadow-sm sm:text-6xl">{season.name}</h2>
        <p className="mt-2 text-lg text-white/90">{season.tagline}</p>
        {children}
      </div>
    </section>
  );
}

/** Streifen der wichtigsten Palettenfarben (dekorativ, mit Textalternative). */
export function PaletteStrip({ season, count = 10, className }: { season: Season; count?: number; className?: string }) {
  const cols = season.palette.core.slice(0, count);
  return (
    <div className={cx('flex h-10 overflow-hidden rounded-full ring-1 ring-black/5', className)} role="img" aria-label={`${t('type.paletteTitle')}: ${cols.map((c) => c.name).join(', ')}`}>
      {cols.map((c) => <span key={c.hex} className="flex-1" style={{ background: c.hex }} />)}
    </div>
  );
}

export function familyLabel(s: Season) {
  return t(`families.${s.family}`);
}
