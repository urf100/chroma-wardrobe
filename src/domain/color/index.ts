/**
 * Farbmathematik auf Basis von culori.
 * - CIELAB / OKLCH für Helligkeit, Buntheit und Farbton
 * - ΔE2000 (CIEDE2000) als Farbabstand, wie das Auge ihn wahrnimmt
 */
import {
  useMode, modeRgb, modeLab65, modeOklch, modeOklab, modeLrgb,
  converter, differenceCiede2000, formatHex, wcagContrast, clampChroma,
} from 'culori/fn';

// Nur die benötigten Farbräume laden (kleineres Bundle)
useMode(modeRgb);
useMode(modeLrgb);
useMode(modeLab65);
useMode(modeOklab);
useMode(modeOklch);
import type { Swatch } from '@/content/schemas';

const toLab = converter('lab65');
const toOklch = converter('oklch');
const deltaE2000 = differenceCiede2000();

export type Hex = string;

export interface Lab { l: number; a: number; b: number }
export interface Oklch { l: number; c: number; h: number }

export function normalizeHex(input: string): Hex | null {
  const s = input.trim().replace(/^#?/, '#');
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return ('#' + s.slice(1).split('').map((c) => c + c).join('')).toUpperCase();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  return null;
}

export function lab(hex: Hex): Lab {
  const c = toLab(hex);
  if (!c) throw new Error(`Ungültige Farbe: ${hex}`);
  return { l: c.l, a: c.a, b: c.b };
}

export function oklch(hex: Hex): Oklch {
  const c = toOklch(hex);
  if (!c) throw new Error(`Ungültige Farbe: ${hex}`);
  return { l: c.l, c: c.c, h: c.h ?? 0 };
}

export function labToHex(v: Lab): Hex {
  return formatHex(clampChroma({ mode: 'lab65', l: v.l, a: v.a, b: v.b }, 'lab65'))!.toUpperCase();
}

export function oklchToHex(v: Oklch): Hex {
  return formatHex(clampChroma({ mode: 'oklch', l: v.l, c: v.c, h: v.h }, 'oklch'))!.toUpperCase();
}

export function rgbToHex(r: number, g: number, b: number): Hex {
  const h = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

/** Wahrgenommener Farbabstand (ΔE2000). ~1 kaum sichtbar, ~10 deutlich anders. */
export function deltaE(a: Hex, b: Hex): number {
  return deltaE2000(a, b);
}

export function nearest<T extends { hex: Hex }>(hex: Hex, list: readonly T[]): { item: T; distance: number } | null {
  let best: { item: T; distance: number } | null = null;
  for (const item of list) {
    const d = deltaE(hex, item.hex);
    if (!best || d < best.distance) best = { item, distance: d };
  }
  return best;
}

/** Bewertung, wie gut eine Farbe zur Palette passt. */
export type FitRating = 'perfect' | 'ok' | 'no';

/** Grenzwerte für ΔE2000 zur nächsten Palettenfarbe. */
export const FIT_THRESHOLDS = { perfect: 7, ok: 13 } as const;

export function rateDistance(distance: number): FitRating {
  if (distance <= FIT_THRESHOLDS.perfect) return 'perfect';
  if (distance <= FIT_THRESHOLDS.ok) return 'ok';
  return 'no';
}

export interface PaletteFit {
  rating: FitRating;
  distance: number;
  closest: Swatch;
  /** Liegt die Farbe näher an einer „Meiden“-Farbe als an der Palette? */
  nearAvoid: Swatch | null;
}

export function paletteFit(hex: Hex, palette: { core: Swatch[]; avoid: Swatch[] }): PaletteFit {
  const n = nearest(hex, palette.core)!;
  const a = nearest(hex, palette.avoid);
  const nearAvoid = a && a.distance < n.distance && a.distance < FIT_THRESHOLDS.perfect ? a.item : null;
  let rating = rateDistance(n.distance);
  if (nearAvoid) rating = 'no';
  return { rating, distance: n.distance, closest: n.item, nearAvoid };
}

export function contrastRatio(a: Hex, b: Hex): number {
  return wcagContrast(a, b);
}

/** Schwarz oder Weiß – je nachdem, was auf der Farbe besser lesbar ist. */
export function readableOn(bg: Hex): '#1A1714' | '#FFFFFF' {
  return contrastRatio(bg, '#1A1714') >= contrastRatio(bg, '#FFFFFF') ? '#1A1714' : '#FFFFFF';
}

/**
 * Dunkelt eine Farbe so weit ab, bis sie auf hellem Grund lesbar ist
 * (Kontrast ≥ minRatio). Für Akzentfarben der Oberfläche.
 */
export function ensureContrast(hex: Hex, bg: Hex, minRatio = 4.5): Hex {
  const c = oklch(hex);
  let l = c.l;
  let out = hex;
  for (let i = 0; i < 40 && contrastRatio(out, bg) < minRatio; i++) {
    l -= 0.02;
    out = oklchToHex({ l, c: c.c, h: c.h });
  }
  return out;
}

export function isNeutral(hex: Hex): boolean {
  return oklch(hex).c < 0.045;
}

export function isWarm(hex: Hex): boolean {
  const { h, c } = oklch(hex);
  return c >= 0.03 && (h < 105 || h > 340);
}

/** Farbtonabstand in Grad (0–180). */
export function hueDistance(a: Hex, b: Hex): number {
  const d = Math.abs(oklch(a).h - oklch(b).h) % 360;
  return d > 180 ? 360 - d : d;
}
