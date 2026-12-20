import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ArrowRight } from 'lucide-react';
import type { Category } from '@/content/schemas';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { ButtonLink, Card, Chip, EmptyState, FitBadge, Page, PageHeader, Section } from '@/components/ui';
import { GarmentIcon } from '@/components/GarmentIcon';
import { softBackground } from '@/components/look';
import { useItems } from '@/data/store';
import { CATEGORIES } from '@/domain/garments';
import { analyzeCapsule, rateItem, type WardrobeItem } from '@/domain/wardrobe';
import { groupOfCategory } from '@/features/shop/groups';
import { usePhotoUrl } from './usePhotoUrl';

export default function Wardrobe() {
  const { season } = useApp();
  const items = useItems();
  const [cat, setCat] = useState<Category | null>(null);
  const capsule = useMemo(() => (season && items ? analyzeCapsule(items, season) : null), [season, items]);
  if (!items) return null;
  const shown = cat ? items.filter((i) => i.category === cat) : items;

  return (
    <Page>
      <PageHeader title={t('wardrobe.title')} kicker={items.length ? t('wardrobe.count', { n: items.length }) : undefined}
        actions={<Link to="/schrank/neu" aria-label={t('wardrobe.add')} className="grid size-11 place-items-center rounded-full bg-ink text-white"><Plus className="size-5" /></Link>}>
        {t('wardrobe.intro')}
      </PageHeader>

      {!season && <p className="mb-6 rounded-2xl bg-okay-soft px-4 py-3 text-sm text-okay">{t('wardrobe.needType')} <Link to="/test" className="font-semibold underline">{t('onboarding.startTest')}</Link></p>}

      {capsule && (
        <Card className="mb-8 p-5">
          <div className="flex items-center gap-5">
            <Ring value={capsule.coverage} />
            <div>
              <p className="font-display text-xl">{t('wardrobe.capsuleTitle')}</p>
              <p className="mt-1 text-sm text-muted">{t('wardrobe.capsuleText')}</p>
              {items.length > 0 && <p className="mt-1 text-xs text-muted">{t('wardrobe.ratingSummary', capsule.counts)}</p>}
            </div>
          </div>
          {capsule.gaps.length ? (
            <>
              <p className="mt-5 text-sm font-semibold">{t('wardrobe.capsuleNext')}</p>
              <ul className="mt-2 grid gap-2">
                {capsule.gaps.slice(0, 3).map((g) => (
                  <li key={g.target.id}>
                    <Link to={`/shop?g=${groupOfCategory(g.target.category)?.id ?? ''}${g.suggestions[0] ? `&c=${g.suggestions[0].hex.slice(1)}` : ''}`} className="flex items-center gap-3 rounded-2xl bg-sand px-3 py-2.5 text-sm">
                      <span className="flex h-8 w-12 shrink-0 overflow-hidden rounded-lg" aria-hidden>{g.suggestions.slice(0, 3).map((c) => <span key={c.hex} className="flex-1" style={{ background: c.hex }} />)}</span>
                      <span className="flex-1 font-medium">{t(`wardrobe.gap.${g.target.id}`)}</span>
                      <span className="text-xs text-muted">{t('wardrobe.gapHave', { have: g.have, target: g.target.target })}</span>
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="mt-4 font-semibold text-good">{t('wardrobe.capsuleDone')}</p>}
        </Card>
      )}

      {items.length === 0 ? (
        <EmptyState icon={<Plus className="size-6" aria-hidden />} title={t('wardrobe.empty')} text={t('wardrobe.emptyText')} action={<ButtonLink to="/schrank/neu">{t('wardrobe.add')}</ButtonLink>} />
      ) : (
        <Section className="mt-0">
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-4 no-scrollbar">
            <Chip active={!cat} onClick={() => setCat(null)}>{t('common.all')}</Chip>
            {CATEGORIES.filter((c) => items.some((i) => i.category === c)).map((c) => (
              <Chip key={c} active={cat === c} onClick={() => setCat(c)}>{t(`categoriesPlural.${c}`)}</Chip>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {shown.map((i) => <ItemTile key={i.id} item={i} />)}
          </div>
        </Section>
      )}
    </Page>
  );
}

function ItemTile({ item }: { item: WardrobeItem }) {
  const { season } = useApp();
  const url = usePhotoUrl(item.photo);
  return (
    <Link to={`/schrank/${item.id}`} className="overflow-hidden rounded-card bg-card shadow-card transition active:scale-[0.99]">
      <div className="relative grid aspect-square place-items-center" style={{ background: softBackground(item.hex) }}>
        {url ? <img src={url} alt="" className="size-full object-cover" /> : <GarmentIcon type={item.type} hex={item.hex} className="w-[62%]" />}
        {season && <FitBadge rating={rateItem(item, season)} className="absolute bottom-2.5 left-2.5" />}
      </div>
      <div className="p-3">
        <p className="truncate font-medium">{item.name || t(`types.${item.type}`)}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
          <span className="size-3 rounded-full ring-1 ring-inset ring-black/10" style={{ background: item.hex }} aria-hidden />
          <span className="truncate">{item.colorName}</span>
        </p>
      </div>
    </Link>
  );
}

function Ring({ value }: { value: number }) {
  const r = 30, c = 2 * Math.PI * r;
  return (
    <div className="relative size-20 shrink-0" role="img" aria-label={`${value} %`}>
      <svg viewBox="0 0 72 72" className="size-full -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke="var(--color-sand)" strokeWidth="8" />
        <circle cx="36" cy="36" r={r} fill="none" stroke="var(--color-accent)" strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display text-lg">{value}%</span>
    </div>
  );
}
