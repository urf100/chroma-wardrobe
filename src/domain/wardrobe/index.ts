/**
 * Kleiderschrank-Logik: Bewertung einzelner Teile und Capsule-Analyse
 * (Wie gut ist der Schrank mit Basics, Neutraltönen und Akzenten abgedeckt?)
 */
import type { Category, GarmentType, Season, Swatch } from '@/content/schemas';
import { deltaE, isNeutral, paletteFit, type FitRating } from '../color';
import { TYPE_CATEGORY } from '../garments';
import { suggestedColors } from '../shop';

export type WearSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export interface WardrobeItem {
  id: string;
  type: GarmentType;
  category: Category;
  hex: string;
  colorName: string;
  name?: string;
  material?: string;
  wearSeasons?: WearSeason[];
  photo?: Blob;
  favorite?: boolean;
  createdAt: number;
}

export function rateItem(item: Pick<WardrobeItem, 'hex'>, season: Season): FitRating {
  return paletteFit(item.hex, season.palette).rating;
}

export type ColorRole = 'neutral' | 'accent' | 'base';

/** Rolle einer Farbe im Schrank: Neutralton, Akzent oder Grundfarbe. */
export function colorRole(hex: string, season: Season): ColorRole {
  const near = (list: Swatch[]) => list.some((c) => deltaE(hex, c.hex) < 8);
  if (near(season.palette.neutrals) || isNeutral(hex)) return 'neutral';
  if (near(season.palette.accents)) return 'accent';
  return 'base';
}

export interface CapsuleTarget {
  id: string;
  category: Category;
  role: ColorRole | 'any';
  target: number;
  /** Wichtigkeit: höhere Werte werden zuerst empfohlen. */
  priority: number;
}

/** Eine kleine, vielseitige Grundgarderobe. Werte bei Bedarf anpassen. */
export const CAPSULE_TARGETS: CapsuleTarget[] = [
  { id: 'neutral-tops', category: 'top', role: 'neutral', target: 3, priority: 5 },
  { id: 'neutral-bottoms', category: 'bottom', role: 'neutral', target: 2, priority: 5 },
  { id: 'neutral-jacket', category: 'jacket', role: 'neutral', target: 1, priority: 4 },
  { id: 'neutral-shoes', category: 'shoes', role: 'neutral', target: 1, priority: 4 },
  { id: 'accent-tops', category: 'top', role: 'accent', target: 2, priority: 3 },
  { id: 'base-tops', category: 'top', role: 'base', target: 2, priority: 2 },
  { id: 'accent-accessory', category: 'accessory', role: 'accent', target: 1, priority: 1 },
];

export interface CapsuleGroup {
  target: CapsuleTarget;
  have: number;
  missing: number;
  suggestions: Swatch[];
}

export interface CapsuleAnalysis {
  groups: CapsuleGroup[];
  /** 0–100 % Abdeckung der Grundgarderobe. */
  coverage: number;
  /** Lücken sortiert nach Nutzen. */
  gaps: CapsuleGroup[];
  counts: { perfect: number; ok: number; no: number };
}

export function analyzeCapsule(items: WardrobeItem[], season: Season): CapsuleAnalysis {
  const rated = items.map((i) => ({ i, r: rateItem(i, season), role: colorRole(i.hex, season) }));
  const usable = rated.filter((x) => x.r !== 'no');
  const counts = { perfect: 0, ok: 0, no: 0 };
  rated.forEach((x) => counts[x.r]++);
  const groups = CAPSULE_TARGETS.map((t) => {
    const have = usable.filter((x) => (x.i.category === t.category || (t.category === 'top' && x.i.category === 'dress' && t.role !== 'neutral')) && (t.role === 'any' || x.role === t.role)).length;
    const missing = Math.max(0, t.target - have);
    const pool = t.role === 'neutral' ? season.palette.neutrals : t.role === 'accent' ? season.palette.accents : suggestedColors(season, t.category);
    // Farben vorschlagen, die noch nicht im Schrank sind
    const suggestions = pool.filter((c) => !usable.some((x) => x.i.category === t.category && deltaE(x.i.hex, c.hex) < 8)).slice(0, 4);
    return { target: t, have, missing, suggestions };
  });
  const total = groups.reduce((s, g) => s + g.target.target, 0);
  const covered = groups.reduce((s, g) => s + Math.min(g.have, g.target.target), 0);
  const gaps = groups.filter((g) => g.missing > 0).sort((a, b) => b.target.priority - a.target.priority || b.missing - a.missing);
  return { groups, coverage: Math.round((covered / total) * 100), gaps, counts };
}

export const categoryOfType = (t: GarmentType) => TYPE_CATEGORY[t];
