import { QUIZ, SEASONS } from '@/content';
import { computeType, estimate, rank, topReasons, UNSURE, type Evidence, type QuizAnswers } from './scoring';
import { dimensionKeys } from '@/content/constants';

const run = (answers: QuizAnswers, extra: Evidence[] = []) => computeType(QUIZ, SEASONS, answers, extra);

describe('Farbtyp-Berechnung', () => {
  it('jedes Typ-Profil führt zu genau diesem Typ', () => {
    for (const s of SEASONS) {
      const ev: Evidence[] = dimensionKeys.map((d) => ({ dimension: d, value: s.dimensions[d], weight: 50, source: 'quiz', reason: '' }));
      const r = rank(estimate(ev), SEASONS);
      expect(r[0].id, s.id).toBe(s.id);
    }
  });

  it('Wahrscheinlichkeiten summieren sich zu 1', () => {
    const r = run({ metal: 'gold' });
    const sum = r.ranking.reduce((s, x) => s + x.probability, 0);
    expect(sum).toBeCloseTo(1, 6);
  });

  it('ohne Antworten ist die Sicherheit niedrig', () => {
    const r = run({});
    expect(r.confidence).toBe('low');
    expect(r.answeredCount).toBe(0);
  });

  it('„Weiß ich nicht“ zählt nicht', () => {
    const r = run({ metal: UNSURE, white: UNSURE });
    expect(r.answeredCount).toBe(0);
    expect(r.estimates.undertone.evidence).toHaveLength(0);
  });

  it('typischer Warmer Herbst', () => {
    const r = run({
      skin: 'medium', hair: 'red', eyes: 'light-brown', 'eye-clarity': 'soft', veins: 'green', sun: 'golden',
      metal: 'gold', white: 'cream', 'peach-rose': 'peach', 'clear-muted': 'smoke', 'light-dark': 'dark', black: 'harsh', compliments: 'earth',
    });
    expect(['warm-autumn', 'soft-autumn']).toContain(r.top.id);
    expect(r.estimates.undertone.value).toBeGreaterThan(1);
  });

  it('typischer Heller Sommer', () => {
    const r = run({
      skin: 'very-light', hair: 'ash-blond', eyes: 'light-blue', 'eye-clarity': 'soft', veins: 'blue', sun: 'burns',
      metal: 'silver', white: 'pure', 'peach-rose': 'rose', 'clear-muted': 'smoke', 'light-dark': 'light', black: 'harsh', compliments: 'pastel',
    });
    expect(r.top.id).toBe('light-summer');
    expect(r.confidence).not.toBe('low');
  });

  it('typischer Klarer Winter', () => {
    const r = run({
      skin: 'light', hair: 'black', eyes: 'bright-blue', 'eye-clarity': 'clear', veins: 'blue', sun: 'red-then-tan',
      metal: 'silver', white: 'pure', 'peach-rose': 'rose', 'clear-muted': 'cobalt', 'light-dark': 'dark', black: 'great', compliments: 'bright',
    });
    expect(['clear-winter', 'cool-winter']).toContain(r.top.id);
    expect(r.estimates.contrast.value).toBeGreaterThan(0.8);
  });

  it('typischer Dunkler Herbst bei dunkler Haut', () => {
    const r = run({
      skin: 'dark', hair: 'black', eyes: 'black-brown', 'eye-clarity': 'soft', veins: UNSURE, sun: 'rarely-changes',
      metal: 'gold', white: 'cream', 'peach-rose': 'peach', 'clear-muted': 'smoke', 'light-dark': 'dark', black: 'ok', compliments: 'deep',
    });
    expect(['deep-autumn', 'warm-autumn']).toContain(r.top.id);
  });

  it('Selfie-Evidenz verschiebt das Ergebnis', () => {
    const base = run({ metal: 'gold' });
    const withSelfie = run({ metal: 'gold' }, [
      { dimension: 'lightness', value: -2, weight: 3, source: 'selfie', reason: 'x' },
      { dimension: 'contrast', value: 1.5, weight: 3, source: 'selfie', reason: 'y' },
    ]);
    expect(withSelfie.estimates.lightness.value).toBeLessThan(base.estimates.lightness.value);
  });

  it('Nachbartyp ist ein anderer Typ', () => {
    const r = run({ metal: 'silver', 'light-dark': 'light' });
    expect(r.neighbor.id).not.toBe(r.top.id);
  });

  it('liefert Gründe in die erkannte Richtung', () => {
    const r = run({ metal: 'gold', veins: 'green', white: 'cream' });
    const reasons = topReasons(r.estimates.undertone);
    expect(reasons.length).toBe(2);
    expect(reasons.join(' ')).not.toMatch(/Silber besser/);
  });
});
