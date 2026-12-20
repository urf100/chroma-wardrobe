/**
 * Aus den gemessenen Farben (Haut, Augen, Haar) werden Hinweise auf die vier
 * Dimensionen abgeleitet. Alle Berechnungen in CIELAB:
 *   L* = Helligkeit (0 schwarz … 100 weiß)
 *   a* = Rot-Grün-Achse, b* = Gelb-Blau-Achse
 *   Farbton h = atan2(b*, a*): Haut mit gelblichem Einschlag (größeres h) wirkt warm,
 *   rosiger Einschlag (kleineres h) wirkt kühl.
 *   Buntheit C* = √(a*² + b*²)
 * Kameras und Licht verfälschen Farben. Die Selfie-Hinweise zählen deshalb
 * gemeinsam mit dem Quiz und nie allein.
 */
import { lab, type Hex } from '../color';
import type { Evidence } from '../typing/scoring';

export interface FaceColors { skin: Hex; eyes: Hex | null; hair: Hex | null }

export interface FaceMetrics {
  skinL: number;
  skinHue: number;
  skinChroma: number;
  hairL: number | null;
  hairChroma: number | null;
  eyeL: number | null;
  eyeChroma: number | null;
  contrastDiff: number | null;
}

const clamp = (v: number, lo = -2, hi = 2) => Math.max(lo, Math.min(hi, v));
const hueOf = (a: number, b: number) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;

export function faceMetrics(c: FaceColors): FaceMetrics {
  const s = lab(c.skin);
  const h = c.hair ? lab(c.hair) : null;
  const e = c.eyes ? lab(c.eyes) : null;
  const diffs: [number, number][] = [];
  if (h) diffs.push([Math.abs(s.l - h.l), 0.65]);
  if (e) diffs.push([Math.abs(s.l - e.l), 0.35]);
  const wsum = diffs.reduce((a, d) => a + d[1], 0);
  return {
    skinL: s.l,
    skinHue: hueOf(s.a, s.b),
    skinChroma: Math.hypot(s.a, s.b),
    hairL: h?.l ?? null,
    hairChroma: h ? Math.hypot(h.a, h.b) : null,
    eyeL: e?.l ?? null,
    eyeChroma: e ? Math.hypot(e.a, e.b) : null,
    contrastDiff: wsum ? diffs.reduce((a, d) => a + d[0] * d[1], 0) / wsum : null,
  };
}

/** Kalibrierung: typische Werte, um die Messwerte auf −2 … +2 abzubilden. */
export const FACE_CALIBRATION = {
  skinHueNeutral: 56, // Grad; darüber eher warm, darunter eher kühl
  skinHuePerStep: 6,
  hairChromaNeutral: 12, // aschiges Haar ist wenig bunt, goldenes/rotes Haar bunter
  hairChromaPerStep: 6,
  skinLNeutral: 63,
  skinLPerStep: 9,
  hairLNeutral: 32,
  hairLPerStep: 14,
  eyeLNeutral: 38,
  eyeLPerStep: 14,
  eyeChromaNeutral: 14,
  eyeChromaPerStep: 7,
  contrastLow: 20,
  contrastHigh: 55,
} as const;

/** Basisgewichte der Selfie-Hinweise (Quiz-Fragen haben 0,5–1,5). */
export const SELFIE_WEIGHTS = { undertone: 1.0, lightness: 1.5, intensity: 0.6, contrast: 1.5 } as const;

export function selfieEvidence(colors: FaceColors, opts: { whiteBalanced: boolean }): Evidence[] {
  const m = faceMetrics(colors);
  const K = FACE_CALIBRATION;
  const q = opts.whiteBalanced ? 1 : 0.7; // ohne Weißabgleich weniger verlässlich
  const out: Evidence[] = [];

  // Unterton: Farbton der Haut, ergänzt durch die Buntheit des Haars
  let u = (m.skinHue - K.skinHueNeutral) / K.skinHuePerStep;
  if (m.hairChroma !== null) u = 0.75 * u + 0.25 * ((m.hairChroma - K.hairChromaNeutral) / K.hairChromaPerStep);
  u = clamp(u);
  out.push({
    dimension: 'undertone', value: u, weight: SELFIE_WEIGHTS.undertone * q, source: 'selfie',
    reason: u > 0.35 ? 'deine Haut auf dem Foto einen goldenen Einschlag zeigt' : u < -0.35 ? 'deine Haut auf dem Foto einen rosigen Einschlag zeigt' : 'deine Haut auf dem Foto neutral wirkt',
  });

  // Helligkeit: Haut, Haar und Augen zusammen
  const parts: [number, number][] = [[(m.skinL - K.skinLNeutral) / K.skinLPerStep, 0.4]];
  if (m.hairL !== null) parts.push([(m.hairL - K.hairLNeutral) / K.hairLPerStep, 0.45]);
  if (m.eyeL !== null) parts.push([(m.eyeL - K.eyeLNeutral) / K.eyeLPerStep, 0.15]);
  const pw = parts.reduce((a, p) => a + p[1], 0);
  const l = clamp(parts.reduce((a, p) => a + p[0] * p[1], 0) / pw);
  out.push({
    dimension: 'lightness', value: l, weight: SELFIE_WEIGHTS.lightness * q, source: 'selfie',
    reason: l > 0.35 ? 'Haut, Haar und Augen auf dem Foto insgesamt hell wirken' : l < -0.35 ? 'Haut, Haar und Augen auf dem Foto insgesamt dunkel wirken' : 'deine Farben auf dem Foto eine mittlere Helligkeit haben',
  });

  // Kontrast: Helligkeitsunterschied Haut ↔ Haar/Augen
  if (m.contrastDiff !== null) {
    const c = clamp(((m.contrastDiff - K.contrastLow) / (K.contrastHigh - K.contrastLow)) * 4 - 2);
    out.push({
      dimension: 'contrast', value: c, weight: SELFIE_WEIGHTS.contrast * q, source: 'selfie',
      reason: c > 0.35 ? 'sich auf dem Foto Haar und Haut deutlich abheben' : c < -0.35 ? 'Haar und Haut auf dem Foto nah beieinander liegen' : 'Haar und Haut auf dem Foto einen mittleren Kontrast haben',
    });
  }

  // Intensität: Leuchtkraft der Augen (schwacher Hinweis)
  if (m.eyeChroma !== null) {
    const i = clamp((m.eyeChroma - K.eyeChromaNeutral) / K.eyeChromaPerStep);
    out.push({
      dimension: 'intensity', value: i, weight: SELFIE_WEIGHTS.intensity * q, source: 'selfie',
      reason: i > 0.35 ? 'deine Augen auf dem Foto kräftig leuchten' : i < -0.35 ? 'deine Augen auf dem Foto weich und gedämpft wirken' : 'deine Augen auf dem Foto mittelkräftig wirken',
    });
  }
  return out;
}
