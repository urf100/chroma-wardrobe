/**
 * Shop: „Ich suche eine Jacke“ → passende Farben + Produkte in diesen Farben
 * von Colorful Standard, Armedangels und Uniqlo. Plus Lücken im Schrank.
 */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, ExternalLink, ArrowRight } from 'lucide-react';
import { BRANDS, PRODUCTS } from '@/content';
import type { Category, Gender, GarmentType } from '@/content/schemas';
import { t, tx } from '@/i18n';
import { useApp } from '@/app/context';
import { Button, ButtonLink, Chip, EmptyState, Note, Page, PageHeader, Section, Segmented, Sheet, cx } from '@/components/ui';
import { GarmentIcon } from '@/components/GarmentIcon';
import { ProductCard } from '@/components/product';
import { updateProfile, useItems, useSaved } from '@/data/store';
import { brandSearchLink, parseQuery, rankProducts, suggestedColors } from '@/domain/shop';
import { analyzeCapsule } from '@/domain/wardrobe';
import { deltaE, nearest } from '@/domain/color';
import { SHOP_GROUPS, groupOfCategory, groupOfType } from './groups';

const PRICE_STEPS = [30, 50, 100, 200];

export default function Shop() {
  const { season, profile } = useApp();
  const [params, setParams] = useSearchParams();
  const items = useItems();
  const savedProducts = useSaved('product');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [brands, setBrands] = useState<string[]>([]);
  const [maxPrice, setMaxPrice] = useState<number | undefined>();
  const [includeOk, setIncludeOk] = useState(false);

  const groupId = params.get('g');
  const colorHex = params.get('c') ? `#${params.get('c')}` : null;
  const group = SHOP_GROUPS.find((g) => g.id === groupId) ?? null;

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) (v === null ? next.delete(k) : next.set(k, v));
    setParams(next, { replace: true });
  };

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const synonyms = tx<Record<string, string[]>>('search.synonyms');
    const colors = tx<Record<string, string>>('search.colors');
    const hit = parseQuery(query, synonyms) as GarmentType | null;
    const g = hit ? groupOfType(hit) ?? groupOfCategory(hit as unknown as Category) : null;
    const word = Object.keys(colors).sort((a, b) => b.length - a.length).find((w) => query.toLowerCase().includes(w));
    let c: string | null = null;
    if (word && season) {
      // Nächste Farbe aus der eigenen Palette zum gesuchten Farbwort
      c = nearest(colors[word], season.palette.core)!.item.hex.slice(1);
    }
    setParam({ g: g?.id ?? groupId, c, q: query || null });
  };

  const gender = profile.gender;
  const results = useMemo(() => {
    if (!season) return [];
    let list = rankProducts(PRODUCTS, season, { gender, brands, maxPrice, includeOk, nearHex: colorHex ?? undefined });
    if (group) list = list.filter((r) => group.types.includes(r.product.type));
    if (colorHex) list = list.filter((r) => deltaE(r.product.hex, colorHex) < 16);
    return list;
  }, [season, gender, brands, maxPrice, includeOk, group, colorHex]);

  const gaps = useMemo(() => (season && items?.length ? analyzeCapsule(items, season).gaps.slice(0, 3) : []), [season, items]);
  const activeFilters = brands.length + (maxPrice ? 1 : 0) + (includeOk ? 1 : 0);

  if (!season) {
    return (
      <Page>
        <PageHeader title={t('shop.title')} />
        <EmptyState title={t('type.none_title')} text={t('shop.needType')} action={<ButtonLink to="/test">{t('onboarding.startTest')}</ButtonLink>} />
      </Page>
    );
  }

  const accent = season.palette.accents[0].hex;
  const groupColors = group ? suggestedColors(season, group.category, 10) : [];
  const colorName = colorHex ? [...season.palette.core, ...season.palette.neutrals, ...season.palette.accents].find((c) => c.hex === colorHex)?.name : null;
  const searchTerm = group ? `${t(`types.${group.types[0]}`)}${colorName ? ' ' + colorName : ''}` : colorName ?? '';

  return (
    <Page>
      <PageHeader title={t('shop.title')} kicker={season.name}>{t('shop.subtitle')}</PageHeader>

      <form onSubmit={onSearch} role="search" className="relative">
        <label htmlFor="shop-search" className="sr-only">{t('shop.searchLabel')}</label>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id="shop-search"
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('shop.searchPlaceholder')}
          className="h-14 w-full rounded-full bg-card pl-12 pr-4 text-[16px] shadow-card outline-none ring-1 ring-line placeholder:text-muted focus:ring-2 focus:ring-ink"
        />
      </form>

      <div className="mt-4 flex items-center justify-between gap-3">
        <Segmented<Gender | 'all'>
          label={t('gender.label')}
          value={gender}
          onChange={(g) => updateProfile({ gender: g })}
          options={[{ value: 'women', label: t('gender.women') }, { value: 'men', label: t('gender.men') }, { value: 'all', label: t('common.all') }]}
        />
        <Button size="sm" variant="secondary" onClick={() => setFiltersOpen(true)} aria-label={t('shop.filters')}>
          <SlidersHorizontal className="size-4" aria-hidden />
          {activeFilters > 0 && <span className="grid size-5 place-items-center rounded-full bg-ink text-[11px] text-white">{activeFilters}</span>}
        </Button>
      </div>

      <nav aria-label={t('shop.categories')} className="-mx-5 mt-5 flex gap-2.5 overflow-x-auto px-5 pb-2 no-scrollbar">
        {SHOP_GROUPS.map((g) => {
          const active = g.id === groupId;
          return (
            <button
              key={g.id}
              aria-pressed={active}
              onClick={() => setParam({ g: active ? null : g.id, c: null })}
              className={cx('flex w-[84px] shrink-0 flex-col items-center gap-1.5 rounded-3xl p-2.5 text-center text-[12px] font-semibold transition', active ? 'bg-ink text-white' : 'bg-card shadow-card')}
            >
              <span className={cx('grid size-14 place-items-center rounded-2xl', active ? 'bg-white/10' : 'bg-accent-soft')}>
                <GarmentIcon type={g.icon} hex={accent} className="size-10" />
              </span>
              <span className="leading-tight">{t(`groups.${g.id}`)}</span>
            </button>
          );
        })}
      </nav>

      {group && (
        <Section title={t('shop.colorsToLook')} className="mt-8">
          <p className="-mt-2 mb-4 text-sm text-muted">{t('shop.colorsToLookText')}</p>
          <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 no-scrollbar">
            {groupColors.map((c) => {
              const active = colorHex === c.hex;
              return (
                <button key={c.hex} aria-pressed={active} onClick={() => setParam({ c: active ? null : c.hex.slice(1) })} className="w-20 shrink-0 text-left">
                  <span className={cx('block h-20 rounded-2xl ring-1 ring-inset ring-black/5 transition', active && 'ring-4 ring-ink ring-offset-2 ring-offset-paper')} style={{ background: c.hex }} />
                  <span className="mt-1.5 block truncate text-[12px] font-medium">{c.name}</span>
                  <span className="block font-mono text-[10px] text-muted">{c.hex}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 rounded-card bg-card p-4 shadow-card">
            <p className="text-sm font-semibold">{t('shop.searchFor', { q: searchTerm })}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {BRANDS.map((b) => (
                <a key={b.id} href={brandSearchLink(b, searchTerm)} target="_blank" rel="noopener noreferrer sponsored" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-sand px-4 text-sm font-medium hover:bg-line">
                  {b.name} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              ))}
            </div>
          </div>
        </Section>
      )}

      {(group || colorHex) ? (
        <Section
          title={colorName ? t('shop.forColor', { name: colorName }) : group ? t(`groups.${group.id}`) : t('shop.picks')}
          action={colorHex && <Button size="sm" variant="ghost" onClick={() => setParam({ c: null })}><X className="size-4" aria-hidden /> {t('shop.clearColor')}</Button>}
        >
          <p className="-mt-2 mb-4 text-sm text-muted" aria-live="polite">{results.length ? t('shop.results', { n: results.length }) : ''}</p>
          {results.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {results.map((r) => <ProductCard key={r.product.id} product={r.product} rating={r.fit.rating} />)}
            </div>
          ) : (
            <EmptyState title={t('shop.resultsNone')} action={!includeOk ? <Button variant="secondary" onClick={() => setIncludeOk(true)}>{t('shop.includeOk')}</Button> : undefined} />
          )}
        </Section>
      ) : (
        <>
          {gaps.length > 0 && (
            <Section title={t('shop.gapsTitle')}>
              <div className="grid gap-3">
                {gaps.map((g) => (
                  <button
                    key={g.target.id}
                    onClick={() => setParam({ g: groupOfCategory(g.target.category)?.id ?? null, c: g.suggestions[0]?.hex.slice(1) ?? null })}
                    className="flex items-center gap-4 rounded-card bg-card p-4 text-left shadow-card"
                  >
                    <span className="flex h-12 w-16 shrink-0 overflow-hidden rounded-xl" aria-hidden>
                      {g.suggestions.slice(0, 3).map((c) => <span key={c.hex} className="flex-1" style={{ background: c.hex }} />)}
                    </span>
                    <span className="flex-1 font-medium">{t(`wardrobe.gap.${g.target.id}`)}</span>
                    <ArrowRight className="size-5 text-muted" aria-hidden />
                  </button>
                ))}
              </div>
            </Section>
          )}
          <Section title={t('shop.picks')}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {pickMix(results).map((r) => <ProductCard key={r.product.id} product={r.product} rating={r.fit.rating} />)}
            </div>
          </Section>
          {!!savedProducts?.length && (
            <Section title={t('shop.savedTitle')}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {savedProducts.map((s) => PRODUCTS.find((p) => `product:${p.id}` === s.id)).filter(Boolean).map((p) => <ProductCard key={p!.id} product={p!} />)}
              </div>
            </Section>
          )}
          <Section title={t('shop.brandsTitle')}>
            <div className="grid gap-3">
              {BRANDS.map((b) => (
                <a key={b.id} href={b.homepage} target="_blank" rel="noopener noreferrer" className="rounded-card bg-card p-4 shadow-card">
                  <span className="flex items-center justify-between font-semibold">{b.name}<ExternalLink className="size-4 text-muted" aria-hidden /></span>
                  <span className="mt-1 block text-sm text-muted">{b.description}</span>
                </a>
              ))}
            </div>
          </Section>
        </>
      )}

      <Note className="mt-10">{t('app.placeholderData')} {t('shop.affiliateNote')}</Note>

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title={t('shop.filters')}>
        <fieldset>
          <legend className="font-semibold">{t('shop.brand')}</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {BRANDS.map((b) => (
              <Chip key={b.id} active={brands.includes(b.id)} onClick={() => setBrands((x) => (x.includes(b.id) ? x.filter((y) => y !== b.id) : [...x, b.id]))}>{b.name}</Chip>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-6">
          <legend className="font-semibold">{t('shop.maxPrice')}</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip active={!maxPrice} onClick={() => setMaxPrice(undefined)}>{t('shop.anyPrice')}</Chip>
            {PRICE_STEPS.map((p) => <Chip key={p} active={maxPrice === p} onClick={() => setMaxPrice(p)}>{p} €</Chip>)}
          </div>
        </fieldset>
        <label className="mt-6 flex items-center gap-3 text-[15px]">
          <input type="checkbox" checked={includeOk} onChange={(e) => setIncludeOk(e.target.checked)} className="size-5 accent-[var(--color-ink)]" />
          {t('shop.includeOk')}
        </label>
        <div className="mt-8 flex gap-3">
          <Button variant="secondary" onClick={() => { setBrands([]); setMaxPrice(undefined); setIncludeOk(false); }}>{t('shop.reset')}</Button>
          <Button className="flex-1" onClick={() => setFiltersOpen(false)}>{t('common.done')}</Button>
        </div>
      </Sheet>
    </Page>
  );
}

/** Mischung aus verschiedenen Kategorien und Marken für die Startansicht. */
function pickMix<T extends { product: { type: string; brand: string } }>(list: T[], max = 12): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const r of list) {
    const k = r.product.type;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

