/**
 * Farbproben aus Bilddaten.
 * - Ausgewertet wird immer ein Bereich, nie ein einzelner Pixel.
 * - Glanzlichter und Schatten werden verworfen (getrimmter Mittelwert).
 * - Gemittelt wird in linearem RGB, so wie sich Licht physikalisch mischt.
 */
import { rgbToHex, type Hex } from '../color';

export interface PixelSource {
  data: Uint8ClampedArray | number[];
  width: number;
  height: number;
}

export interface Point { x: number; y: number }

const toLinear = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const toSrgb = (l: number) => 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);

export interface SampleOptions {
  /** Anteil der hellsten Pixel, die verworfen werden (Glanzlichter). */
  trimHigh?: number;
  /** Anteil der dunkelsten Pixel, die verworfen werden (Schatten, Wimpern). */
  trimLow?: number;
  /** Innerer Radius (für Ringe, z. B. Iris ohne Pupille). */
  innerRadius?: number;
}

export interface Sample {
  hex: Hex;
  linear: [number, number, number];
  count: number;
  /** Anteil über- oder unterbelichteter Pixel (0–1). */
  clipped: number;
}

export function sampleCircle(img: PixelSource, c: Point, radius: number, opts: SampleOptions = {}): Sample | null {
  const { trimHigh = 0.15, trimLow = 0.15, innerRadius = 0 } = opts;
  const px: [number, number, number, number][] = [];
  let clipped = 0;
  const r2 = radius * radius;
  const i2 = innerRadius * innerRadius;
  const x0 = Math.max(0, Math.floor(c.x - radius));
  const x1 = Math.min(img.width - 1, Math.ceil(c.x + radius));
  const y0 = Math.max(0, Math.floor(c.y - radius));
  const y1 = Math.min(img.height - 1, Math.ceil(c.y + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d2 = (x - c.x) ** 2 + (y - c.y) ** 2;
      if (d2 > r2 || d2 < i2) continue;
      const i = (y * img.width + x) * 4;
      const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
      if (Math.max(r, g, b) >= 252 || Math.max(r, g, b) <= 6) clipped++;
      const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b);
      px.push([lr, lg, lb, 0.2126 * lr + 0.7152 * lg + 0.0722 * lb]);
    }
  }
  if (!px.length) return null;
  px.sort((a, b) => a[3] - b[3]);
  const lo = Math.floor(px.length * trimLow);
  const hi = Math.max(lo + 1, Math.ceil(px.length * (1 - trimHigh)));
  const kept = px.slice(lo, hi);
  const sum = kept.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]);
  const lin: [number, number, number] = [sum[0] / kept.length, sum[1] / kept.length, sum[2] / kept.length];
  return { hex: rgbToHex(toSrgb(lin[0]), toSrgb(lin[1]), toSrgb(lin[2])), linear: lin, count: px.length, clipped: clipped / px.length };
}

/** Mittelt mehrere Proben (in linearem RGB). */
export function mergeSamples(samples: (Sample | null)[]): Sample | null {
  const s = samples.filter((x): x is Sample => !!x);
  if (!s.length) return null;
  const n = s.reduce((a, b) => a + b.count, 0);
  const lin = [0, 1, 2].map((k) => s.reduce((a, b) => a + b.linear[k] * b.count, 0) / n) as [number, number, number];
  return {
    hex: rgbToHex(toSrgb(lin[0]), toSrgb(lin[1]), toSrgb(lin[2])),
    linear: lin,
    count: n,
    clipped: s.reduce((a, b) => a + b.clipped * b.count, 0) / n,
  };
}

/**
 * Weißabgleich: Das weiße Blatt Papier wird rechnerisch neutral gemacht,
 * derselbe Faktor gilt für alle anderen Farben im Bild.
 */
export interface WhiteBalance { gains: [number, number, number] }

export function whiteBalanceFrom(paper: Sample): WhiteBalance {
  const [r, g, b] = paper.linear;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Ziel: neutrales Weiß mit gleicher Helligkeit wie das Papier → Belichtung bleibt
  const gains = [r, g, b].map((c) => (c > 0.001 ? y / c : 1)) as [number, number, number];
  return { gains };
}

export function applyWhiteBalance(hexOrSample: Sample, wb: WhiteBalance | null): Hex {
  if (!wb) return hexOrSample.hex;
  const out = hexOrSample.linear.map((c, i) => Math.min(1, c * wb.gains[i]));
  return rgbToHex(toSrgb(out[0]), toSrgb(out[1]), toSrgb(out[2]));
}
