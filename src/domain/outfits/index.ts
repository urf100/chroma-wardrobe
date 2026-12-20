/**
 * Outfit-Generator
 * ================
 * Baut aus den Teilen im Kleiderschrank Outfits (Oberteil + Unterteil oder
 * Kleid, optional Jacke, Schuhe, Accessoire) und bewertet sie nach den
 * Kombinationsregeln:
 *   - Ton in Ton: alle Farben haben (fast) denselben Farbton
 *   - Analog: Nachbarfarben im Farbkreis
 *   - Komplementär: gegenüberliegende Farben, ausgeglichen durch Neutrales
 *   - Neutral + Akzent: ruhige Basis mit einem Farbtupfer
 * Fehlt ein Teil (z. B. keine Schuhe im Schrank), wird ein passendes Teil aus
 * der Palette vorgeschlagen, das man im Shop finden kann.
 */
import type { Category, CombinationRule, Season, Swatch } from '@/content/schemas';
import { hueDistance, isNeutral, oklch, paletteFit } from '../color';
import { OCCASION_EXCLUDE, type Occasion } from '../garments';
import { suggestedColors } from '../shop';
import type { WardrobeItem, WearSeason } from '../wardrobe';

export interface MissingPiece { category: Category; color: Swatch }

export interface OutfitSuggestion {
  key: string;
  items: WardrobeItem[];
  missing: MissingPiece | null;
  rule: CombinationRule;
  score: number;
}

export interface OutfitFilter {
  occasion?: Occasion;
  wearSeason?: WearSeason;
  anchorId?: string;
}

/** Erkennt die Kombinationsregel einer Farbgruppe. */
export function classifyColors(hexes: string[]): { rule: CombinationRule; harmony: number } {
  const chroma = hexes.filter((h) => !isNeutral(h));
  const neutrals = hexes.length - chroma.length;
  if (chroma.length === 0) return { rule: 'tonal', harmony: 0.85 };
  if (chroma.length === 1) return { rule: 'neutralAccent', harmony: neutrals >= 1 ? 1 : 0.7 };
  let maxHue = 0;
  let minHue = 180;
  for (let i = 0; i < chroma.length; i++)
    for (let j = i + 1; j < chroma.length; j++) {
      const d = hueDistance(chroma[i], chroma[j]);
      maxHue = Math.max(maxHue, d);
      minHue = Math.min(minHue, d);
    }
  if (maxHue <= 25) return { rule: 'tonal', harmony: 1 };
  if (maxHue <= 70) return { rule: 'analog', harmony: 0.9 };
  if (maxHue >= 140 && chroma.length === 2) return { rule: 'complementary', harmony: neutrals >= 1 ? 0.95 : 0.75 };
  // drei oder mehr bunte Farben quer durch den Farbkreis: unruhig
  return { rule: 'complementary', harmony: chroma.length > 2 ? 0.35 : 0.6 };
}

/** Helligkeitsspanne passend zum persönlichen Kontrast? (0–1) */
export function contrastFit(hexes: string[], season: Season): number {
  const ls = hexes.map((h) => oklch(h).l);
  const spread = Math.max(...ls) - Math.min(...ls); // 0 … ~1
  const ideal = 0.25 + (season.dimensions.contrast + 2) * 0.1; // 0.25 (niedrig) … 0.65 (hoch)
  return Math.max(0, 1 - Math.abs(spread - ideal) * 1.6);
}

const fitScore = (hex: string, season: Season) => {
  const r = paletteFit(hex, season.palette).rating;
  return r === 'perfect' ? 1 : r === 'ok' ? 0.6 : 0.15;
};

export function scoreOutfit(hexes: string[], season: Season): { rule: CombinationRule; score: number } {
  const { rule, harmony } = classifyColors(hexes);
  const fit = hexes.reduce((s, h) => s + fitScore(h, season), 0) / hexes.length;
  const contrast = contrastFit(hexes, season);
  return { rule, score: harmony * 0.45 + fit * 0.35 + contrast * 0.2 };
}

function allowed(i: WardrobeItem, f: OutfitFilter): boolean {
  if (f.occasion && OCCASION_EXCLUDE[f.occasion].includes(i.type)) return false;
  if (f.wearSeason && i.wearSeasons?.length && !i.wearSeasons.includes(f.wearSeason)) return false;
  return true;
}

export function generateOutfits(items: WardrobeItem[], season: Season, f: OutfitFilter = {}, max = 12): OutfitSuggestion[] {
  const pool = items.filter((i) => allowed(i, f) || i.id === f.anchorId);
  const by = (c: Category) => pool.filter((i) => i.category === c);
  const tops = by('top'), bottoms = by('bottom'), dresses = by('dress'), jackets = by('jacket'), shoes = by('shoes'), acc = by('accessory');
  const wantJacket = f.wearSeason === 'autumn' || f.wearSeason === 'winter' || f.occasion === 'office';

  // Grundgerüste: Oberteil + Unterteil oder Kleid
  type Base = { items: WardrobeItem[]; missing: MissingPiece | null };
  const bases: Base[] = [];
  for (const t of tops) for (const b of bottoms) bases.push({ items: [t, b], missing: null });
  for (const d of dresses) bases.push({ items: [d], missing: null });
  // Fehlt ein Unterteil oder Oberteil: mit Vorschlag aus der Palette ergänzen
  if (!bottoms.length && tops.length) for (const t of tops) bases.push({ items: [t], missing: { category: 'bottom', color: pickMissing(season, 'bottom', [t.hex]) } });
  if (!tops.length && bottoms.length && !dresses.length) for (const b of bottoms) bases.push({ items: [b], missing: { category: 'top', color: pickMissing(season, 'top', [b.hex]) } });

  const results: OutfitSuggestion[] = [];
  for (const base of bases) {
    const jacketOpts: (WardrobeItem | null)[] = wantJacket && jackets.length ? jackets : [null, ...jackets.slice(0, 3)];
    const shoeOpts: (WardrobeItem | null)[] = shoes.length ? shoes : [null];
    for (const j of jacketOpts) for (const s of shoeOpts) {
      const its = [...base.items, ...(j ? [j] : []), ...(s ? [s] : [])];
      let missing = base.missing;
      if (!missing && !s) missing = { category: 'shoes', color: pickMissing(season, 'shoes', its.map((i) => i.hex)) };
      if (f.anchorId && !its.some((i) => i.id === f.anchorId)) continue;
      const hexes = [...its.map((i) => i.hex), ...(missing ? [missing.color.hex] : [])];
      const { rule, score } = scoreOutfit(hexes, season);
      // Accessoire als Farbtupfer, wenn es die Wertung verbessert
      let final = its;
      let finalScore = score;
      let finalRule = rule;
      for (const a of acc) {
        const r = scoreOutfit([...hexes, a.hex], season);
        if (r.score > finalScore) { final = [...its, a]; finalScore = r.score; finalRule = r.rule; }
      }
      results.push({ key: final.map((i) => i.id).sort().join('+') + (missing ? `+?${missing.category}` : ''), items: final, missing, rule: finalRule, score: finalScore - (missing ? 0.05 : 0) });
    }
  }
  // Beste zuerst, ohne Dubletten, und jedes Teil nicht zu oft
  results.sort((a, b) => b.score - a.score);
  const out: OutfitSuggestion[] = [];
  const uses = new Map<string, number>();
  for (const r of results) {
    if (out.some((o) => o.key === r.key)) continue;
    if (r.items.some((i) => i.id !== f.anchorId && (uses.get(i.id) ?? 0) >= 3)) continue;
    out.push(r);
    r.items.forEach((i) => uses.set(i.id, (uses.get(i.id) ?? 0) + 1));
    if (out.length >= max) break;
  }
  return out;
}

/** Sucht die Palettenfarbe, die ein Outfit am besten ergänzt. */
export function pickMissing(season: Season, category: Category, existing: string[]): Swatch {
  const options = suggestedColors(season, category, 10);
  let best = options[0];
  let bestScore = -1;
  for (const o of options) {
    const s = scoreOutfit([...existing, o.hex], season).score;
    if (s > bestScore) { best = o; bestScore = s; }
  }
  return best;
}
