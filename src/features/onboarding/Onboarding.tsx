/** Einführung in maximal drei Bildschirmen. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListChecks, Camera, ShoppingBag, ShieldCheck } from 'lucide-react';
import { t, tx } from '@/i18n';
import { Button, ColorMesh, cx } from '@/components/ui';
import { updateProfile } from '@/data/store';
import { useApp } from '@/app/context';
import type { Gender } from '@/content/schemas';

const HERO = ['#F2A27E', '#9DB8D9', '#C9B37E', '#B65C7A', '#F4E3D3'];
const ICONS = [ListChecks, Camera, ShoppingBag];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const { profile } = useApp();
  const [gender, setGender] = useState<Gender | 'all'>(profile.gender);
  const nav = useNavigate();
  const steps = tx<{ title: string; text: string }[]>('onboarding.s2_steps');

  const finish = async (to: string) => {
    await updateProfile({ onboarded: true, gender });
    nav(to);
  };

  return (
    <main id="main" className="relative flex min-h-dvh flex-col overflow-hidden">
      {step === 0 && <ColorMesh colors={HERO} animated className="opacity-90" />}
      <div className={cx('relative mx-auto flex w-full max-w-lg flex-1 flex-col px-6 pt-[max(env(safe-area-inset-top),1.5rem)] safe-bottom')}>
        <div className="flex items-center justify-between py-2">
          <span className="font-display text-xl font-semibold">{t('app.name')}</span>
          <span className="text-sm text-ink/70">{t('onboarding.step', { n: step + 1 })}</span>
        </div>

        {step === 0 && (
          <div key="s1" className="mt-auto pb-6 animate-rise">
            <h1 className="text-[3.4rem] font-medium leading-[0.95] sm:text-7xl">{t('onboarding.s1_title')}</h1>
            <p className="mt-5 max-w-sm text-lg leading-relaxed text-ink/80">{t('onboarding.s1_text')}</p>
          </div>
        )}

        {step === 1 && (
          <div key="s2" className="mt-10 animate-rise">
            <h1 className="text-5xl font-medium">{t('onboarding.s2_title')}</h1>
            <ol className="mt-8 space-y-4">
              {steps.map((s, i) => {
                const Icon = ICONS[i];
                return (
                  <li key={i} className="flex gap-4 rounded-card bg-card p-5 shadow-card">
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sand"><Icon className="size-6" aria-hidden /></span>
                    <div>
                      <p className="font-semibold">{s.title}</p>
                      <p className="mt-1 text-[15px] leading-snug text-muted">{s.text}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="mt-6 flex gap-3 text-sm leading-relaxed text-muted">
              <ShieldCheck className="size-5 shrink-0 text-good" aria-hidden />
              {t('app.privacy')}
            </p>
          </div>
        )}

        {step === 2 && (
          <div key="s3" className="mt-10 animate-rise">
            <h1 className="text-5xl font-medium">{t('onboarding.s3_title')}</h1>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">{t('onboarding.s3_text')}</p>
            <div role="radiogroup" aria-label={t('gender.label')} className="mt-8 grid gap-3">
              {(['women', 'men', 'all'] as const).map((g) => (
                <button
                  key={g}
                  role="radio"
                  aria-checked={gender === g}
                  onClick={() => setGender(g)}
                  className={cx(
                    'flex h-16 items-center justify-between rounded-2xl px-5 text-lg font-medium transition',
                    gender === g ? 'bg-ink text-white' : 'bg-card shadow-card hover:bg-sand',
                  )}
                >
                  {t(`gender.${g}`)}
                  <span className={cx('size-5 rounded-full border-2', gender === g ? 'border-white bg-white' : 'border-line')} aria-hidden />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-col gap-3 pt-8">
          {step < 2 ? (
            <>
              <Button size="lg" onClick={() => setStep(step + 1)}>{t('common.continue')}</Button>
              {step === 0 && (
                <Button size="lg" variant="ghost" onClick={() => finish('/typ/alle')}>{t('onboarding.knowType')}</Button>
              )}
            </>
          ) : (
            <>
              <Button size="lg" onClick={() => finish('/test')}>{t('onboarding.startTest')}</Button>
              <Button size="lg" variant="ghost" onClick={() => finish('/typ/alle')}>{t('onboarding.knowType')}</Button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
