import { applyWhiteBalance, mergeSamples, sampleCircle, whiteBalanceFrom, type PixelSource } from './sampling';
import { faceMetrics, selfieEvidence } from './analysis';
import { regionsFromLandmarks } from './landmarks';
import { lab } from '../color';

function solid(w: number, h: number, rgb: [number, number, number]): PixelSource {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4);
  return { data, width: w, height: h };
}

describe('Farbproben', () => {
  it('misst einfarbige Flächen exakt', () => {
    const s = sampleCircle(solid(20, 20, [200, 120, 90]), { x: 10, y: 10 }, 5)!;
    expect(s.hex).toBe('#C8785A');
  });

  it('verwirft Glanzlichter', () => {
    const img = solid(20, 20, [120, 80, 60]);
    // ein paar weiße Pixel (Spiegelung)
    for (const p of [[10, 10], [11, 10], [10, 11]]) (img.data as Uint8ClampedArray).set([255, 255, 255, 255], (p[1] * 20 + p[0]) * 4);
    const s = sampleCircle(img, { x: 10, y: 10 }, 5)!;
    expect(s.hex).toBe('#78503C');
  });

  it('Weißabgleich neutralisiert einen Farbstich', () => {
    // Bild mit gelbem Licht: Papier erscheint gelblich
    const paper = sampleCircle(solid(10, 10, [250, 235, 190]), { x: 5, y: 5 }, 3)!;
    const wb = whiteBalanceFrom(paper);
    const corrected = applyWhiteBalance(paper, wb);
    const l = lab(corrected);
    expect(Math.abs(l.a)).toBeLessThan(1.5);
    expect(Math.abs(l.b)).toBeLessThan(1.5);
  });

  it('mittelt mehrere Proben', () => {
    const a = sampleCircle(solid(10, 10, [0, 0, 0]), { x: 5, y: 5 }, 3, { trimHigh: 0, trimLow: 0 });
    const b = sampleCircle(solid(10, 10, [255, 255, 255]), { x: 5, y: 5 }, 3, { trimHigh: 0, trimLow: 0 });
    expect(mergeSamples([a, b])!.hex).toBe('#BCBCBC'); // lineares Mittel, nicht #808080
  });
});

describe('Messbereiche im Gesicht', () => {
  it('liegen innerhalb des Bildes und decken Haut, Augen und Haar ab', () => {
    const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    lm[10] = { x: 0.5, y: 0.3 }; lm[152] = { x: 0.5, y: 0.8 };
    lm[234] = { x: 0.3, y: 0.55 }; lm[454] = { x: 0.7, y: 0.55 };
    lm[50] = { x: 0.38, y: 0.6 }; lm[280] = { x: 0.62, y: 0.6 }; lm[151] = { x: 0.5, y: 0.36 };
    lm[468] = { x: 0.42, y: 0.5 }; lm[469] = { x: 0.43, y: 0.5 }; lm[473] = { x: 0.58, y: 0.5 }; lm[474] = { x: 0.59, y: 0.5 };
    const r = regionsFromLandmarks(lm, 1000, 1000);
    expect(new Set(r.map((x) => x.key))).toEqual(new Set(['skin', 'eyes', 'hair']));
    const hair = r.filter((x) => x.key === 'hair');
    for (const h of hair) expect(h.center.y).toBeLessThan(300);
  });
});

describe('Selfie-Auswertung', () => {
  it('warme, helle Haut mit goldenem Haar → warm und hell', () => {
    const ev = selfieEvidence({ skin: '#F0C8A0', hair: '#C8954A', eyes: '#6A8FB0' }, { whiteBalanced: true });
    expect(ev.find((e) => e.dimension === 'undertone')!.value).toBeGreaterThan(0.3);
    expect(ev.find((e) => e.dimension === 'lightness')!.value).toBeGreaterThan(0.3);
  });

  it('rosige Haut mit aschigem Haar → kühl', () => {
    const ev = selfieEvidence({ skin: '#E8B8B0', hair: '#8A8178', eyes: '#7F8C99' }, { whiteBalanced: true });
    expect(ev.find((e) => e.dimension === 'undertone')!.value).toBeLessThan(-0.3);
  });

  it('helle Haut mit schwarzem Haar → hoher Kontrast', () => {
    const ev = selfieEvidence({ skin: '#F2D5C4', hair: '#1A1614', eyes: '#2A1D16' }, { whiteBalanced: true });
    expect(ev.find((e) => e.dimension === 'contrast')!.value).toBeGreaterThan(1);
    expect(faceMetrics({ skin: '#F2D5C4', hair: '#1A1614', eyes: null }).contrastDiff).toBeGreaterThan(50);
  });

  it('ohne Weißabgleich zählen die Hinweise weniger', () => {
    const a = selfieEvidence({ skin: '#F0C8A0', hair: null, eyes: null }, { whiteBalanced: true });
    const b = selfieEvidence({ skin: '#F0C8A0', hair: null, eyes: null }, { whiteBalanced: false });
    expect(b[0].weight).toBeLessThan(a[0].weight);
  });
});
