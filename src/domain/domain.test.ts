import { SEASON_BY_ID } from '@/content';
import type { Product } from '@/content/schemas';
import { analyzeCapsule, colorRole, rateItem, type WardrobeItem } from './wardrobe';
import { classifyColors, generateOutfits } from './outfits';
import { brandSearchLink, parseQuery, productLink, rankProducts, suggestedColors } from './shop';
import { TYPE_CATEGORY } from './garments';

const wa = SEASON_BY_ID['warm-autumn'];
let n = 0;
const item = (type: WardrobeItem['type'], hex: string): WardrobeItem => ({ id: `i${n++}`, type, category: TYPE_CATEGORY[type], hex, colorName: hex, createdAt: 0 });

describe('Kleiderschrank', () => {
  it('bewertet Teile über den Abstand zur Palette', () => {
    expect(rateItem({ hex: wa.palette.core[0].hex }, wa)).toBe('perfect');
    expect(rateItem({ hex: '#FF00FF' }, wa)).toBe('no');
  });

  it('erkennt Neutraltöne und Akzente', () => {
    expect(colorRole(wa.palette.neutrals[0].hex, wa)).toBe('neutral');
    expect(colorRole(wa.palette.accents[0].hex, wa)).toBe('accent');
  });

  it('leerer Schrank → 0 % und neutrale Basics zuerst', () => {
    const a = analyzeCapsule([], wa);
    expect(a.coverage).toBe(0);
    expect(a.gaps[0].target.role).toBe('neutral');
    expect(a.gaps[0].suggestions.length).toBeGreaterThan(0);
  });

  it('Abdeckung steigt mit passenden Teilen', () => {
    const items = [item('t-shirt', wa.palette.neutrals[0].hex), item('pants', wa.palette.neutrals[1].hex)];
    expect(analyzeCapsule(items, wa).coverage).toBeGreaterThan(0);
  });
});

describe('Outfit-Generator', () => {
  it('erkennt Kombinationsregeln', () => {
    expect(classifyColors(['#808080', '#EEEEEE', '#C0392B']).rule).toBe('neutralAccent');
    expect(classifyColors(['#1E3A8A', '#3B5BDB', '#A5B4FC']).rule).toBe('tonal');
    expect(classifyColors(['#1E3A8A', '#E67E22', '#DDDDDD']).rule).toBe('complementary');
  });

  it('baut Outfits aus dem Schrank und schlägt fehlende Schuhe vor', () => {
    const items = [item('sweater', '#B7472A'), item('t-shirt', '#E8DCC4'), item('jeans', '#4E5866'), item('chinos', '#A69986')];
    const out = generateOutfits(items, wa);
    expect(out.length).toBeGreaterThan(1);
    expect(out[0].missing?.category).toBe('shoes');
    expect(out[0].score).toBeGreaterThanOrEqual(out[out.length - 1].score);
  });

  it('Lieblingsteil ist in jedem Outfit enthalten', () => {
    const items = [item('sweater', '#B7472A'), item('t-shirt', '#E8DCC4'), item('jeans', '#4E5866'), item('sneakers', '#F2EBDD')];
    const anchor = items[0].id;
    for (const o of generateOutfits(items, wa, { anchorId: anchor })) expect(o.items.some((i) => i.id === anchor)).toBe(true);
  });

  it('Anlass „Büro“ lässt Hoodies weg', () => {
    const items = [item('hoodie', '#6B4F3A'), item('shirt', '#F2EBDD'), item('chinos', '#8F8A62'), item('shoes', '#4A3426')];
    for (const o of generateOutfits(items, wa, { occasion: 'office' })) expect(o.items.some((i) => i.type === 'hoodie')).toBe(false);
  });

  it('ohne Unterteil wird eines vorgeschlagen', () => {
    const out = generateOutfits([item('t-shirt', '#E8DCC4')], wa);
    expect(out[0].missing?.category).toBe('bottom');
  });
});

describe('Shop', () => {
  const p = (hex: string, extra: Partial<Product> = {}): Product => ({
    id: hex, brand: 'b', name: 'x', category: 'jacket', type: 'jacket', gender: 'unisex', colorName: 'x', hex, url: 'https://example.com/p', priceEUR: 50, tags: [], seasonTypes: [], ...extra,
  });

  it('zeigt nur passende Farben, die beste zuerst', () => {
    const r = rankProducts([p('#FF00FF'), p(wa.palette.core[3].hex), p('#9A6B3F')], wa);
    expect(r.map((x) => x.product.hex)).not.toContain('#FF00FF');
    expect(r[0].fit.distance).toBeLessThanOrEqual(r[r.length - 1].fit.distance);
  });

  it('filtert nach Geschlecht, Marke und Preis', () => {
    const list = [p(wa.palette.core[0].hex, { id: 'a', gender: 'women' }), p(wa.palette.core[0].hex, { id: 'b', gender: 'men', priceEUR: 200 })];
    expect(rankProducts(list, wa, { gender: 'men' }).map((x) => x.product.id)).toEqual(['b']);
    expect(rankProducts(list, wa, { maxPrice: 100 }).map((x) => x.product.id)).toEqual(['a']);
    expect(rankProducts(list, wa, { brands: ['zzz'] })).toHaveLength(0);
  });

  it('setzt Affiliate-Links ohne Codeänderung', () => {
    const prod = p('#000000');
    const brand = { id: 'b', name: 'B', description: '', homepage: 'https://b.de', searchUrl: 'https://b.de/s?q={q}', tags: [] };
    expect(productLink(prod, brand)).toBe('https://example.com/p');
    expect(productLink(prod, { ...brand, affiliateTemplate: 'https://aff.example/?u={url}' })).toBe('https://aff.example/?u=https%3A%2F%2Fexample.com%2Fp');
    expect(brandSearchLink(brand, 'grüne jacke')).toBe('https://b.de/s?q=gr%C3%BCne%20jacke');
  });

  it('erkennt Kleidungsarten im Suchtext', () => {
    expect(parseQuery('Ich suche eine Jacke', { jacket: ['jacke'], coat: ['mantel'] })).toBe('jacket');
    expect(parseQuery('nix', { jacket: ['jacke'] })).toBeNull();
  });

  it('schlägt für Hosen eher ruhige Farben vor', () => {
    const cols = suggestedColors(wa, 'bottom');
    expect(cols.length).toBeGreaterThan(3);
  });
});
