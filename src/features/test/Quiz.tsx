/** Das Quiz: eine Frage pro Bildschirm, Antworten zählen auf die Dimensionen ein. */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, X } from 'lucide-react';
import { QUIZ, SEASONS } from '@/content';
import type { Answer, Question } from '@/content/schemas';
import { t } from '@/i18n';
import { Button, IconButton, Progress, cx } from '@/components/ui';
import { updateProfile, useSelfiePhoto } from '@/data/store';
import { useApp } from '@/app/context';
import { UNSURE, computeType } from '@/domain/typing/scoring';
import { selfieEvidence } from '@/domain/face/analysis';
import { getSessionSelfie } from '@/lib/session';

export default function Quiz() {
  const nav = useNavigate();
  const { profile, ready } = useApp();
  const stored = useSelfiePhoto();
  const [index, setIndex] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const questions = QUIZ.questions;

  // Fortsetzen, wo man aufgehört hat
  useEffect(() => {
    if (!ready || index !== null) return;
    setAnswers(profile.answers);
    const first = questions.findIndex((q) => !profile.answers[q.id]);
    setIndex(first === -1 ? 0 : first);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const photoUrl = useMemo(() => getSessionSelfie() ?? (stored ? URL.createObjectURL(stored) : null), [stored]);

  if (index === null) return null;
  const q = questions[index];

  const choose = async (answerId: string) => {
    const next = { ...answers, [q.id]: answerId };
    setAnswers(next);
    await updateProfile({ answers: next });
    if (index < questions.length - 1) {
      setTimeout(() => setIndex(index + 1), 180);
    } else {
      const extra = profile.selfie ? selfieEvidence(profile.selfie, { whiteBalanced: profile.selfie.whiteBalanced }) : [];
      const r = computeType(QUIZ, SEASONS, next, extra);
      await updateProfile({ seasonId: r.top.id, source: 'quiz', testedAt: Date.now() });
      nav('/test/ergebnis', { replace: true });
    }
  };

  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pt-[max(env(safe-area-inset-top),0.75rem)] safe-bottom">
      <div className="flex items-center gap-2">
        <IconButton label={t('nav.back')} className="-ml-3" onClick={() => (index > 0 ? setIndex(index - 1) : nav(-1))}>
          <ChevronLeft className="size-6" />
        </IconButton>
        <div className="flex-1"><Progress value={((index + 1) / questions.length) * 100} label={t('test.question', { n: index + 1, total: questions.length })} /></div>
        <IconButton label={t('nav.close')} className="-mr-3" onClick={() => nav('/typ')}>
          <X className="size-5" />
        </IconButton>
      </div>

      <div key={q.id} className="flex flex-1 flex-col animate-rise">
        <p className="mt-6 text-sm font-medium text-muted" aria-live="polite">{t('test.question', { n: index + 1, total: questions.length })}</p>
        <h1 className="mt-2 text-[2rem] font-medium leading-tight">{q.title}</h1>
        {q.help && <p className="mt-3 text-[15px] leading-relaxed text-muted">{q.help}</p>}

        <div className="mt-6">
          {q.kind === 'compare' ? (
            <CompareAnswers q={q} photoUrl={photoUrl} selected={answers[q.id]} onChoose={choose} />
          ) : (
            <ChoiceAnswers q={q} selected={answers[q.id]} onChoose={choose} />
          )}
        </div>

        <div className="mt-auto pt-6 text-center">
          <Button variant="ghost" onClick={() => choose(UNSURE)} aria-pressed={answers[q.id] === UNSURE}>
            {t('common.unsure')}
          </Button>
        </div>
      </div>
    </main>
  );
}

function ChoiceAnswers({ q, selected, onChoose }: { q: Question; selected?: string; onChoose: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label={q.title} className="grid gap-2.5">
      {q.answers.map((a) => (
        <button
          key={a.id}
          role="radio"
          aria-checked={selected === a.id}
          onClick={() => onChoose(a.id)}
          className={cx(
            'flex min-h-16 items-center gap-4 rounded-2xl px-4 py-3 text-left text-[16px] font-medium transition active:scale-[0.99]',
            selected === a.id ? 'bg-ink text-white' : 'bg-card shadow-card hover:bg-sand',
          )}
        >
          <AnswerSwatch a={a} />
          <span className="flex-1">{a.label}</span>
        </button>
      ))}
    </div>
  );
}

function AnswerSwatch({ a }: { a: Answer }) {
  if (a.swatches) {
    return (
      <span className="flex shrink-0 -space-x-2" aria-hidden>
        {a.swatches.map((s) => <span key={s} className="size-8 rounded-full ring-2 ring-white" style={{ background: s }} />)}
      </span>
    );
  }
  if (a.swatch) return <span className="size-10 shrink-0 rounded-full ring-1 ring-inset ring-black/10" style={{ background: a.swatch }} aria-hidden />;
  return null;
}

function CompareAnswers({ q, photoUrl, selected, onChoose }: { q: Question; photoUrl: string | null; selected?: string; onChoose: (id: string) => void }) {
  return (
    <>
      <p className="mb-3 text-sm text-muted">{photoUrl ? t('test.compareWithPhoto') : t('test.compareHint')}</p>
      <div role="radiogroup" aria-label={q.title} className="grid grid-cols-2 gap-3">
        {q.answers.map((a) => (
          <button
            key={a.id}
            role="radio"
            aria-checked={selected === a.id}
            onClick={() => onChoose(a.id)}
            className={cx('rounded-card p-2 pb-4 text-center transition active:scale-[0.98]', selected === a.id ? 'bg-ink text-white' : 'bg-card shadow-card')}
          >
            <span className="relative block aspect-[3/4] overflow-hidden rounded-[1.4rem]" style={{ background: a.color }}>
              {photoUrl && (
                <img src={photoUrl} alt="" className="absolute inset-[14%] h-[72%] w-[72%] rounded-[1rem] object-cover" />
              )}
              <span className="absolute inset-0 rounded-[1.4rem] ring-1 ring-inset ring-black/10" />
            </span>
            <span className="mt-3 block font-medium">{a.label}</span>
            <span className={cx('block font-mono text-[11px]', selected === a.id ? 'text-white/70' : 'text-muted')}>{a.color}</span>
          </button>
        ))}
      </div>
    </>
  );
}
