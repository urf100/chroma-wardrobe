import { deltaE, nearest, normalizeHex, paletteFit, rateDistance, ensureContrast, contrastRatio, isNeutral, lab } from '.';
import { SEASONS } from '@/content';

describe('Farbmathematik', () => {
  it('normalisiert Hex-Eingaben', () => {
    expect(normalizeHex('abc')).toBe('#AABBCC');
    expect(normalizeHex('#a1b2c3')).toBe('#A1B2C3');
    expect(normalizeHex('xyz')).toBeNull();
  });

  it('ΔE2000 ist 0 für gleiche und groß für sehr verschiedene Farben', () => {
    expect(deltaE('#336699', '#336699')).toBeCloseTo(0, 5);
    expect(deltaE('#000000', '#FFFFFF')).toBeGreaterThan(90);
    expect(deltaE('#FF0000', '#FE0101')).toBeLessThan(1);
  });

  it('rechnet in CIELAB um', () => {
    expect(lab('#FFFFFF').l).toBeCloseTo(100, 0);
    expect(lab('#000000').l).toBeCloseTo(0, 0);
  });

  it('findet die nächste Palettenfarbe', () => {
    const r = nearest('#FF0101', [{ hex: '#0000FF' }, { hex: '#FF0000' }]);
    expect(r?.item.hex).toBe('#FF0000');
  });

  it('bewertet Abstände in drei Stufen', () => {
    expect(rateDistance(3)).toBe('perfect');
    expect(rateDistance(10)).toBe('ok');
    expect(rateDistance(25)).toBe('no');
  });

  it('jede Palettenfarbe passt perfekt zum eigenen Typ', () => {
    for (const s of SEASONS) for (const c of s.palette.core) expect(paletteFit(c.hex, s.palette).rating).toBe('perfect');
  });

  it('Meiden-Farben werden mit „eher nicht“ bewertet', () => {
    for (const s of SEASONS) for (const c of s.palette.avoid) {
      const f = paletteFit(c.hex, s.palette);
      expect(f.rating, `${s.id}: ${c.name}`).not.toBe('perfect');
    }
  });

  it('typische Gegensätze werden unterschieden', () => {
    const warmAutumn = SEASONS.find((s) => s.id === 'warm-autumn')!;
    const clearWinter = SEASONS.find((s) => s.id === 'clear-winter')!;
    // Rostrot passt zum Warmen Herbst, nicht zum Klaren Winter
    expect(paletteFit('#A0522D', warmAutumn.palette).rating).not.toBe('no');
    expect(paletteFit('#A0522D', clearWinter.palette).rating).not.toBe('perfect');
    // Fuchsia passt zum Klaren Winter, nicht zum Warmen Herbst
    expect(paletteFit('#E0218A', clearWinter.palette).rating).not.toBe('no');
    expect(paletteFit('#E0218A', warmAutumn.palette).rating).toBe('no');
  });

  it('macht Akzentfarben lesbar', () => {
    const c = ensureContrast('#F4D86B', '#FFFFFF');
    expect(contrastRatio(c, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });

  it('erkennt Neutraltöne', () => {
    expect(isNeutral('#808080')).toBe(true);
    expect(isNeutral('#E0218A')).toBe(false);
  });
});
