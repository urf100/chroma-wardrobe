/** Bausteine für die Anzeige des Farbtyp-Ergebnisses. */
import type { Dimension } from '@/content/schemas';
import { t } from '@/i18n';
import { joinReasons, tendency, topReasons, type DimensionEstimate } from '@/domain/typing/scoring';

export function dimensionSentence(dim: Dimension, est: DimensionEstimate): string {
  const tend = tendency(est.value);
  const key = tend === 'positive' ? 'w_pos' : tend === 'negative' ? 'w_neg' : 'w_neutral';
  const word = t(`dimensions.${dim}.${key}`);
  const reasons = topReasons(est);
  if (!reasons.length) return t('dimensions.sentenceNoReason', { label: t(`dimensions.${dim}.label`), word });
  return t(`dimensions.${dim}.sentence`, { word, reasons: joinReasons(reasons) });
}

/** Skala von −2 bis +2 mit Markierung. */
export function DimensionScale({ dim, value, compact }: { dim: Dimension; value: number; compact?: boolean }) {
  const pos = ((value + 2) / 4) * 100;
  const tend = tendency(value);
  const word = t(`dimensions.${dim}.${tend === 'positive' ? 'pos' : tend === 'negative' ? 'neg' : 'neutral'}`);
  const gradients: Record<Dimension, string> = {
    undertone: 'linear-gradient(90deg,#9FB7DA,#E9E2E7,#F0C48F)',
    lightness: 'linear-gradient(90deg,#2E2925,#9C948B,#F6F0E6)',
    intensity: 'linear-gradient(90deg,#A69A9E,#C08A8F,#E2385F)',
    contrast: 'linear-gradient(90deg,#C9BFB4,#8C7F73,#1A1714)',
  };
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold">{t(`dimensions.${dim}.label`)}</span>
        <span className="text-muted">{word}</span>
      </div>
      <div
        className={compact ? 'relative mt-2 h-2 rounded-full' : 'relative mt-2 h-3 rounded-full'}
        style={{ background: gradients[dim] }}
        role="img"
        aria-label={`${t(`dimensions.${dim}.label`)}: ${word}`}
      >
        <span className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-ink shadow-md" style={{ left: `${pos}%` }} />
      </div>
      {!compact && (
        <div className="mt-1 flex justify-between text-[11px] uppercase tracking-wide text-muted">
          <span>{t(`dimensions.${dim}.neg`)}</span>
          <span>{t(`dimensions.${dim}.pos`)}</span>
        </div>
      )}
    </div>
  );
}
