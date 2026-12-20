/**
 * Markenvorschläge: passende Produkte zum Farbtyp, Suchlinks zu den Marken
 * und Affiliate-Links (über brands.json, ohne Codeänderung).
 */
import type { Brand, Category, Gender, GarmentType, Product, Season, Swatch } from '@/content/schemas';
import { oklch, paletteFit, type PaletteFit } from '../color';
import { TYPE_CATEGORY } from '../garments';

export interface ProductFilter {
  category?: Category;
  type?: GarmentType;
  gender?: Gender | 'all';
  brands?: string[];
  maxPrice?: number;
  /** Auch Produkte mit Bewertung „okay“ anzeigen. */
  includeOk?: boolean;
  /** Zielfarbe (z. B. aus einer Lücke): sortiert nach Nähe zu dieser Farbe. */
  nearHex?: string;
}

export interface RankedProduct { product: Product; fit: PaletteFit; curated: boolean }

export function matchesGender(p: { gender: Gender }, g: Gender | 'all' | undefined): boolean {
  return !g || g === 'all' || p.gender === 'unisex' || p.gender === g;
}

export function rankProducts(products: Product[], season: Season, f: ProductFilter = {}): RankedProduct[] {
  return products
    .filter((p) => (!f.category || p.category === f.category) && (!f.type || p.type === f.type))
    .filter((p) => matchesGender(p, f.gender))
    .filter((p) => !f.brands?.length || f.brands.includes(p.brand))
    .filter((p) => f.maxPrice === undefined || p.priceEUR <= f.maxPrice)
    .map((p) => ({ product: p, fit: paletteFit(p.hex, season.palette), curated: p.seasonTypes.includes(season.id) }))
    .filter((r) => r.fit.rating === 'perfect' || (f.includeOk && r.fit.rating === 'ok'))
    .sort((a, b) => {
      if (f.nearHex) {
        return paletteFit(a.product.hex, { core: [{ name: '', hex: f.nearHex }], avoid: [] }).distance -
          paletteFit(b.product.hex, { core: [{ name: '', hex: f.nearHex }], avoid: [] }).distance;
      }
      return Number(b.curated) - Number(a.curated) || a.fit.distance - b.fit.distance;
    });
}

/** Link zum Produkt – mit Affiliate-Vorlage der Marke, falls hinterlegt. */
export function productLink(p: Product, brand: Brand | undefined): string {
  const tpl = brand?.affiliateTemplate?.trim();
  return tpl ? tpl.replace('{url}', encodeURIComponent(p.url)) : p.url;
}

export function brandSearchLink(brand: Brand, query: string): string {
  const url = brand.searchUrl.replace('{q}', encodeURIComponent(query));
  const tpl = brand.affiliateTemplate?.trim();
  return tpl ? tpl.replace('{url}', encodeURIComponent(url)) : url;
}

/**
 * Welche Palettenfarben sind für eine Kleidungsart besonders sinnvoll?
 * Unterteile, Jacken und Schuhe: eher Neutral- und dunklere Töne.
 * Oberteile und Kleider: Akzente und mittlere Töne. Accessoires: Akzente.
 */
export function suggestedColors(season: Season, category: Category, max = 8): Swatch[] {
  const { core, neutrals, accents } = season.palette;
  const uniq = (l: Swatch[]) => l.filter((c, i) => l.findIndex((x) => x.hex === c.hex) === i);
  let list: Swatch[];
  switch (category) {
    case 'bottom':
    case 'shoes':
      list = [...neutrals, ...core.filter((c) => oklch(c.hex).l < 0.62)];
      break;
    case 'jacket':
      list = [...core.filter((c) => oklch(c.hex).l < 0.7 && oklch(c.hex).c < 0.1), ...neutrals, ...accents.slice(0, 2)];
      break;
    case 'accessory':
      list = [...accents, ...neutrals];
      break;
    default:
      list = [...accents, ...core.filter((c) => !neutrals.some((n) => n.hex === c.hex)), ...neutrals];
  }
  return uniq(list).slice(0, max);
}

/** Erkennt Kleidungsarten in einer Freitextsuche („grüne jacke“ → jacket). */
export function parseQuery(q: string, synonyms: Record<string, string[]>): GarmentType | Category | null {
  const s = q.toLowerCase();
  for (const [key, words] of Object.entries(synonyms)) {
    if (words.some((w) => s.includes(w.toLowerCase()))) return key as GarmentType | Category;
  }
  return null;
}

export const categoryOf = (t: GarmentType) => TYPE_CATEGORY[t];
