import { QUIZ, SEASONS } from '@/content';
import type { Profile } from '@/data/db';
import { selfieEvidence } from '../face/analysis';
import { computeType, UNSURE, type TypingResult } from './scoring';

/** Berechnet das Testergebnis aus den gespeicherten Antworten und Selfie-Farben. */
export function resultFromProfile(p: Pick<Profile, 'answers' | 'selfie'>): TypingResult | null {
  const answered = Object.values(p.answers).filter((a) => a && a !== UNSURE).length;
  if (!answered && !p.selfie) return null;
  const extra = p.selfie ? selfieEvidence(p.selfie, { whiteBalanced: p.selfie.whiteBalanced }) : [];
  return computeType(QUIZ, SEASONS, p.answers, extra);
}
