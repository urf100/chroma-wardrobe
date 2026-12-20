/**
 * Farbtyp-Berechnung
 * ==================
 * 1. Jede Quiz-Antwort (und optional das Selfie) liefert Hinweise ("Evidenz")
 *    auf vier Dimensionen: Unterton, Helligkeit, Intensität, Kontrast.
 *    Skala jeweils −2 … +2, dazu ein Gewicht (wie aussagekräftig ist der Hinweis?).
 * 2. Pro Dimension wird ein gewichteter Mittelwert gebildet. Wenige Hinweise
 *    werden Richtung 0 ("neutral") gezogen, damit eine einzelne Antwort nicht
 *    alles entscheidet.
 * 3. Jeder der 12 Typen hat ein Profil auf denselben Dimensionen
 *    (content/seasons/*.json → "dimensions"). Der Abstand zum Profil ergibt
 *    über eine Softmax-Funktion eine Wahrscheinlichkeit pro Typ.
 *    Die Hauptdimension eines Typs zählt doppelt.
 */
import type { Dimension, Quiz, Season, SeasonId } from '@/content/schemas';
import { dimensionKeys } from '@/content/constants';

export type QuizAnswers = Record<string, string>; // Frage-ID → Antwort-ID ("unsure" = weiß nicht)
export const UNSURE = 'unsure';

export interface Evidence {
  dimension: Dimension;
  value: number;
  weight: number;
  source: 'quiz' | 'selfie';
  /** Halbsatz für die Begründung, z. B. „dir Gold besser steht als Silber“. */
  reason: string;
}

export interface DimensionEstimate {
  value: number; // −2 … +2
  /** 0 … 1: wie viel Information vorliegt. */
  certainty: number;
  evidence: Evidence[];
}

export type Estimates = Record<Dimension, DimensionEstimate>;

export interface TypeScore {
  id: SeasonId;
  probability: number;
  distance: number;
}

export interface TypingResult {
  estimates: Estimates;
  ranking: TypeScore[];
  top: TypeScore;
  neighbor: TypeScore;
  confidence: 'high' | 'medium' | 'low';
  answeredCount: number;
}

/** Wie stark wenige Hinweise Richtung "neutral" gezogen werden. */
export const PRIOR_WEIGHT = 1;
/** "Temperatur" der Softmax: kleiner = eindeutigere Prozentwerte. */
export const SOFTMAX_TEMPERATURE = 0.45;

const clamp = (v: number, lo = -2, hi = 2) => Math.max(lo, Math.min(hi, v));

/** Sammelt die Evidenz aus den Quiz-Antworten. */
export function quizEvidence(quiz: Quiz, answers: QuizAnswers): Evidence[] {
  const out: Evidence[] = [];
  const levels: Partial<Record<'skin' | 'hair' | 'eyes', number>> = {};
  for (const q of quiz.questions) {
    const aId = answers[q.id];
    if (!aId || aId === UNSURE) continue;
    const a = q.answers.find((x) => x.id === aId);
    if (!a) continue;
    for (const dim of dimensionKeys) {
      const v = a.effects[dim];
      if (v === undefined) continue;
      out.push({ dimension: dim, value: v, weight: q.weight, source: 'quiz', reason: a.reason });
    }
    if (q.levelKey && a.level !== undefined) levels[q.levelKey] = a.level;
  }
  // Kontrast aus der Helligkeit von Haut, Haar und Augen
  if (levels.skin !== undefined && (levels.hair !== undefined || levels.eyes !== undefined)) {
    const { lowDiff, highDiff, weight } = quiz.contrastFromLevels;
    const diffs = [levels.hair, levels.eyes].filter((x): x is number => x !== undefined).map((x) => Math.abs(levels.skin! - x));
    // Haar zählt stärker als Augen
    const diff = diffs.length === 2 ? diffs[0] * 0.65 + diffs[1] * 0.35 : diffs[0];
    const value = clamp(((diff - lowDiff) / (highDiff - lowDiff)) * 4 - 2);
    const word = value > 0.7 ? 'stark' : value < -0.7 ? 'wenig' : 'mittel';
    out.push({
      dimension: 'contrast',
      value,
      weight,
      source: 'quiz',
      reason:
        word === 'mittel'
          ? 'sich Haar, Augen und Haut mittelstark voneinander abheben'
          : `sich Haar, Augen und Haut ${word} voneinander abheben`,
    });
  }
  return out;
}

export function estimate(evidence: Evidence[]): Estimates {
  const est = {} as Estimates;
  for (const dim of dimensionKeys) {
    const ev = evidence.filter((e) => e.dimension === dim);
    const w = ev.reduce((s, e) => s + e.weight, 0);
    const sum = ev.reduce((s, e) => s + e.weight * e.value, 0);
    est[dim] = {
      value: clamp(sum / (w + PRIOR_WEIGHT)),
      certainty: w / (w + PRIOR_WEIGHT),
      evidence: ev,
    };
  }
  return est;
}

export function typeDistance(est: Estimates, season: Season): number {
  let d = 0;
  for (const dim of dimensionKeys) {
    const k = dim === season.primaryDimension ? 2 : 1;
    // Unsichere Dimensionen zählen weniger
    const info = 0.25 + 0.75 * est[dim].certainty;
    d += k * info * (est[dim].value - season.dimensions[dim]) ** 2;
  }
  return d;
}

export function rank(est: Estimates, seasons: Season[]): TypeScore[] {
  const ds = seasons.map((s) => ({ id: s.id, distance: typeDistance(est, s) }));
  const min = Math.min(...ds.map((d) => d.distance));
  const exps = ds.map((d) => Math.exp(-(d.distance - min) / SOFTMAX_TEMPERATURE / 4));
  const total = exps.reduce((a, b) => a + b, 0);
  return ds
    .map((d, i) => ({ ...d, probability: exps[i] / total }))
    .sort((a, b) => a.distance - b.distance);
}

export function computeType(
  quiz: Quiz,
  seasons: Season[],
  answers: QuizAnswers,
  extraEvidence: Evidence[] = [],
): TypingResult {
  const evidence = [...quizEvidence(quiz, answers), ...extraEvidence];
  const estimates = estimate(evidence);
  const ranking = rank(estimates, seasons);
  const top = ranking[0];
  // Nachbartyp: der nächstbeste Typ (meist eine direkte Nachbarin im Farbkreis)
  const neighbor = ranking[1];
  const avgCertainty = dimensionKeys.reduce((s, d) => s + estimates[d].certainty, 0) / 4;
  const gap = top.probability - neighbor.probability;
  const confidence = avgCertainty > 0.7 && gap > 0.15 ? 'high' : avgCertainty > 0.5 && gap > 0.05 ? 'medium' : 'low';
  const answeredCount = Object.values(answers).filter((a) => a && a !== UNSURE).length;
  return { estimates, ranking, top, neighbor, confidence, answeredCount };
}

/** Sprachliche Einordnung einer Dimension. */
export type Tendency = 'positive' | 'negative' | 'neutral';
export function tendency(value: number, threshold = 0.35): Tendency {
  return value > threshold ? 'positive' : value < -threshold ? 'negative' : 'neutral';
}

/**
 * Die wichtigsten Gründe für eine Dimension: Hinweise, die in die erkannte
 * Richtung zeigen, sortiert nach ihrem Einfluss.
 */
export function topReasons(est: DimensionEstimate, max = 2): string[] {
  const dir = Math.sign(est.value);
  const seen = new Set<string>();
  return est.evidence
    .filter((e) => (dir === 0 ? Math.abs(e.value) < 0.5 : Math.sign(e.value) === dir))
    .sort((a, b) => Math.abs(b.value * b.weight) - Math.abs(a.value * a.weight))
    .filter((e) => (seen.has(e.reason) ? false : (seen.add(e.reason), true)))
    .slice(0, max)
    .map((e) => e.reason);
}

export function joinReasons(reasons: string[]): string {
  if (reasons.length <= 1) return reasons[0] ?? '';
  return reasons.slice(0, -1).join(', ') + ' und ' + reasons[reasons.length - 1];
}
