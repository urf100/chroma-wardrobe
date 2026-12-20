/**
 * Dezente Akzente aus der eigenen Palette: Sobald der Farbtyp feststeht,
 * übernimmt die Oberfläche eine Akzentfarbe (lesbar gemacht) und einen
 * sehr hellen Ton für Flächen.
 */
import type { Season } from '@/content/schemas';
import { contrastRatio, ensureContrast, oklch, oklchToHex, readableOn } from '@/domain/color';

const PAPER = '#FAF7F2';

export function accentFor(season: Season) {
  // Die kräftigste Akzentfarbe mittlerer Helligkeit wirkt am schönsten
  const raw = [...season.palette.accents].sort((a, b) => {
    const A = oklch(a.hex), B = oklch(b.hex);
    return B.c - Math.abs(B.l - 0.55) * 0.3 - (A.c - Math.abs(A.l - 0.55) * 0.3);
  })[0].hex;
  const accent = ensureContrast(raw, PAPER, 4.5);
  const r = oklch(raw);
  const soft = oklchToHex({ l: 0.95, c: Math.min(r.c, 0.04), h: r.h });
  return { raw, accent, soft, ink: readableOn(accent) };
}

export function applyAccent(season: Season | undefined) {
  const root = document.documentElement.style;
  if (!season) {
    ['--accent', '--accent-soft', '--accent-raw', '--accent-ink'].forEach((v) => root.removeProperty(v));
    return;
  }
  const a = accentFor(season);
  root.setProperty('--accent', a.accent);
  root.setProperty('--accent-soft', a.soft);
  root.setProperty('--accent-raw', a.raw);
  root.setProperty('--accent-ink', contrastRatio(a.accent, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#1A1714');
}
