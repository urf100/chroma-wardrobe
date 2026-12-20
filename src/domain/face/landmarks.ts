/**
 * Wo im Gesicht Farbproben genommen werden.
 * Die Nummern sind Punkte des MediaPipe Face Mesh (478 Punkte inkl. Iris).
 */
import { mergeSamples, sampleCircle, type PixelSource, type Point, type Sample } from './sampling';

export const LM = {
  leftCheek: 50,
  rightCheek: 280,
  forehead: 151,
  foreheadTop: 10,
  chin: 152,
  faceLeft: 234,
  faceRight: 454,
  leftIrisCenter: 468,
  leftIrisEdge: 469,
  rightIrisCenter: 473,
  rightIrisEdge: 474,
} as const;

export interface SampleRegion {
  key: 'skin' | 'eyes' | 'hair';
  center: Point;
  radius: number;
  inner?: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Berechnet die Messbereiche in Pixelkoordinaten. */
export function regionsFromLandmarks(lm: Point[], width: number, height: number): SampleRegion[] {
  const P = (i: number): Point => ({ x: lm[i].x * width, y: lm[i].y * height });
  const faceW = dist(P(LM.faceLeft), P(LM.faceRight));
  const top = P(LM.foreheadTop);
  const chin = P(LM.chin);
  const faceH = dist(top, chin);
  const up = { x: (top.x - chin.x) / faceH, y: (top.y - chin.y) / faceH };
  const side = { x: -up.y, y: up.x };
  const skinR = faceW * 0.045;
  const regions: SampleRegion[] = [
    { key: 'skin', center: P(LM.leftCheek), radius: skinR },
    { key: 'skin', center: P(LM.rightCheek), radius: skinR },
    { key: 'skin', center: P(LM.forehead), radius: skinR * 0.9 },
  ];
  if (lm.length > LM.rightIrisEdge) {
    for (const [c, e] of [[LM.leftIrisCenter, LM.leftIrisEdge], [LM.rightIrisCenter, LM.rightIrisEdge]] as const) {
      const r = dist(P(c), P(e));
      regions.push({ key: 'eyes', center: P(c), radius: r * 0.85, inner: r * 0.35 });
    }
  }
  // Haar: knapp oberhalb des Haaransatzes, mittig und leicht seitlich
  const hairBase = { x: top.x + up.x * faceH * 0.13, y: top.y + up.y * faceH * 0.13 };
  const hairR = faceW * 0.05;
  for (const s of [-0.18, 0, 0.18]) {
    regions.push({ key: 'hair', center: { x: hairBase.x + side.x * faceW * s, y: hairBase.y + side.y * faceW * s }, radius: hairR });
  }
  return regions.filter((r) => r.center.x >= 0 && r.center.y >= 0 && r.center.x < width && r.center.y < height);
}

export interface FaceSamples { skin: Sample | null; eyes: Sample | null; hair: Sample | null }

export function sampleFace(img: PixelSource, regions: SampleRegion[]): FaceSamples {
  const get = (key: SampleRegion['key'], opts: Parameters<typeof sampleCircle>[3]) =>
    mergeSamples(regions.filter((r) => r.key === key).map((r) => sampleCircle(img, r.center, r.radius, { ...opts, innerRadius: r.inner })));
  return {
    skin: get('skin', { trimHigh: 0.2, trimLow: 0.2 }),
    // Iris: Glanzlichter und Wimpern/Pupille großzügig verwerfen
    eyes: get('eyes', { trimHigh: 0.3, trimLow: 0.3 }),
    hair: get('hair', { trimHigh: 0.2, trimLow: 0.1 }),
  };
}
