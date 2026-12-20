import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { LOOKS } from '@/content';
import type { Gender } from '@/content/schemas';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { ButtonLink, Chip, EmptyState, Page, PageHeader, Section, Segmented, cx } from '@/components/ui';
import { LookCard, SaveButton, FlatLay, softBackground } from '@/components/look';
import { GarmentIcon } from '@/components/GarmentIcon';
import { updateProfile, useItems, useSaved } from '@/data/store';
import { matchesGender } from '@/domain/shop';
import { generateOutfits, type OutfitSuggestion } from '@/domain/outfits';
import type { Occasion } from '@/domain/garments';
import type { WardrobeItem, WearSeason } from '@/domain/wardrobe';
import { groupOfCategory } from '@/features/shop/groups';

type Tab = 'looks' | 'wardrobe' | 'saved';
const OCCASIONS: Occasion[] = ['casual', 'office', 'evening'];
const WEAR: WearSeason[] = ['spring', 'summer', 'autumn', 'winter'];

export default function Outfits() {
  const { season, profile } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) ?? 'looks';
  const setTab = (v: Tab) => setParams({ tab: v }, { replace: true });

  if (!season) {
    return (
      <Page>
        <PageHeader title={t('outfits.title')} />
        <EmptyState title={t('type.none_title')} text={t('type.none_text')} action={<ButtonLink to="/test">{t('onboarding.startTest')}</ButtonLink>} />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader title={t('outfits.title')} kicker={season.name} />
      <Segmented<Tab>
        label={t('outfits.title')}
        value={tab}
        onChange={setTab}
        className="w-full [&>button]:flex-1"
        options={[{ value: 'looks', label: t('outfits.tab_looks') }, { value: 'wardrobe', label: t('outfits.tab_wardrobe') }, { value: 'saved', label: t('outfits.tab_saved') }]}
      />
      {tab === 'looks' && <LooksTab gender={profile.gender} seasonId={season.id} />}
      {tab === 'wardrobe' && <WardrobeTab />}
      {tab === 'saved' && <SavedTab />}
    </Page>
  );
}

function LooksTab({ gender, seasonId }: { gender: Gender | 'all'; seasonId: string }) {
  const [occ, setOcc] = useState<Occasion | null>(null);
  const looks = LOOKS.filter((l) => l.season === seasonId && matchesGender(l, gender) && (!occ || l.occasion === occ));
  return (
    <>
      <p className="mt-5 text-[15px] text-muted">{t('outfits.looksIntro')}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Segmented<Gender | 'all'>
          label={t('gender.label')}
          value={gender}
          onChange={(g) => updateProfile({ gender: g })}
          options={[{ value: 'women', label: t('gender.women') }, { value: 'men', label: t('gender.men') }, { value: 'all', label: t('common.all') }]}
        />
      </div>
      <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 no-scrollbar">
        <Chip active={!occ} onClick={() => setOcc(null)}>{t('common.all')}</Chip>
        {OCCASIONS.map((o) => <Chip key={o} active={occ === o} onClick={() => setOcc(o)}>{t(`occasions.${o}`)}</Chip>)}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {looks.map((l) => <LookCard key={l.id} look={l} />)}
      </div>
    </>
  );
}

function WardrobeTab() {
  const { season } = useApp();
  const items = useItems();
  const [occasion, setOccasion] = useState<Occasion | undefined>();
  const [wear, setWear] = useState<WearSeason | undefined>();
  const [anchor, setAnchor] = useState<string | undefined>();
  const outfits = useMemo(() => (season && items ? generateOutfits(items, season, { occasion, wearSeason: wear, anchorId: anchor }) : []), [items, season, occasion, wear, anchor]);

  if (!items) return null;
  if (items.length === 0) {
    return <div className="mt-6"><EmptyState title={t('wardrobe.empty')} text={t('outfits.noItems')} action={<ButtonLink to="/schrank/neu">{t('wardrobe.add')}</ButtonLink>} /></div>;
  }
  return (
    <>
      <div className="mt-6 space-y-4">
        <FilterRow label={t('outfits.occasion')}>
          <Chip active={!occasion} onClick={() => setOccasion(undefined)}>{t('common.all')}</Chip>
          {OCCASIONS.map((o) => <Chip key={o} active={occasion === o} onClick={() => setOccasion(o)}>{t(`occasions.${o}`)}</Chip>)}
        </FilterRow>
        <FilterRow label={t('outfits.season')}>
          <Chip active={!wear} onClick={() => setWear(undefined)}>{t('common.all')}</Chip>
          {WEAR.map((w) => <Chip key={w} active={wear === w} onClick={() => setWear(w)}>{t(`wearSeasons.${w}`)}</Chip>)}
        </FilterRow>
        <FilterRow label={t('outfits.anchor')}>
          <Chip active={!anchor} onClick={() => setAnchor(undefined)}>{t('outfits.anchorNone')}</Chip>
          {items.map((i) => (
            <Chip key={i.id} active={anchor === i.id} onClick={() => setAnchor(i.id)} className="pl-1.5">
              <GarmentIcon type={i.type} hex={i.hex} className="size-7" />
              {i.name || t(`types.${i.type}`)}
            </Chip>
          ))}
        </FilterRow>
      </div>
      <div className="mt-6 grid gap-4">
        {outfits.length ? outfits.map((o) => <OutfitCard key={o.key} outfit={o} />) : <EmptyState title={t('outfits.noResults')} />}
      </div>
    </>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-sm font-semibold">{label}</p>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">{children}</div>
    </div>
  );
}

export function OutfitCard({ outfit }: { outfit: OutfitSuggestion }) {
  const flat = [
    ...outfit.items.map((i) => ({ type: i.type, hex: i.hex, colorName: i.colorName })),
    ...(outfit.missing ? [{ type: missingType(outfit.missing.category), hex: outfit.missing.color.hex, colorName: outfit.missing.color.name }] : []),
  ];
  const id = `outfit:${outfit.key}`;
  return (
    <article className="overflow-hidden rounded-card bg-card shadow-card">
      <div className="relative">
        <FlatLay items={flat} background={softBackground(flat[0].hex)} className="aspect-[16/10]" label={flat.map((f) => `${t(`types.${f.type}`)} ${f.colorName}`).join(', ')} />
        <SaveButton id={id} kind="outfit" className="absolute right-3 top-3" extra={{ itemIds: outfit.items.map((i) => i.id), missing: outfit.missing ? { category: outfit.missing.category, hex: outfit.missing.color.hex, name: outfit.missing.color.name } : null }} />
      </div>
      <div className="p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t(`rules.${outfit.rule}.title`)}</p>
        <ul className="mt-2 space-y-1 text-[15px]">
          {outfit.items.map((i) => (
            <li key={i.id} className="flex items-center gap-2">
              <span className="size-3.5 rounded-full ring-1 ring-inset ring-black/10" style={{ background: i.hex }} aria-hidden />
              {i.name || t(`types.${i.type}`)} <span className="text-muted">· {i.colorName}</span>
            </li>
          ))}
        </ul>
        {outfit.missing && (
          <Link
            to={`/shop?g=${groupOfCategory(outfit.missing.category)?.id ?? ''}&c=${outfit.missing.color.hex.slice(1)}`}
            className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-sm"
          >
            <span>
              <span className="block font-semibold">{t('outfits.missing', { item: t(`categories.${outfit.missing.category}`), color: outfit.missing.color.name })}</span>
              <span className="text-muted">{t('outfits.findMissing')}</span>
            </span>
            <ArrowRight className="size-5 shrink-0" aria-hidden />
          </Link>
        )}
      </div>
    </article>
  );
}

function missingType(c: string) {
  return (({ top: 't-shirt', bottom: 'pants', shoes: 'sneakers', jacket: 'jacket', accessory: 'bag', dress: 'dress' }) as const)[c as 'top'] ?? 't-shirt';
}

function SavedTab() {
  const saved = useSaved();
  const items = useItems();
  const looks = (saved ?? []).filter((s) => s.kind === 'look').map((s) => LOOKS.find((l) => `look:${l.id}` === s.id)).filter(Boolean);
  const outfits: OutfitSuggestion[] = (saved ?? [])
    .filter((s) => s.kind === 'outfit' && s.itemIds)
    .map((s) => {
      const its = s.itemIds!.map((id) => items?.find((i) => i.id === id)).filter((x): x is WardrobeItem => !!x);
      return { key: s.id.replace('outfit:', ''), items: its, missing: s.missing ? { category: s.missing.category as never, color: { name: s.missing.name, hex: s.missing.hex } } : null, rule: 'neutralAccent' as const, score: 0 };
    })
    .filter((o) => o.items.length);
  if (!looks.length && !outfits.length) return <div className="mt-6"><EmptyState title={t('outfits.savedEmpty')} /></div>;
  return (
    <>
      {looks.length > 0 && (
        <Section title={t('outfits.tab_looks')} className="mt-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{looks.map((l) => <LookCard key={l!.id} look={l!} />)}</div>
        </Section>
      )}
      {outfits.length > 0 && (
        <Section title={t('outfits.tab_wardrobe')}>
          <div className={cx('grid gap-4')}>{outfits.map((o) => <OutfitCard key={o.key} outfit={o} />)}</div>
        </Section>
      )}
    </>
  );
}
