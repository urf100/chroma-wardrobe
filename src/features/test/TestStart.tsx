import { useNavigate } from 'react-router-dom';
import { Camera, ListChecks, ShieldCheck, ArrowRight } from 'lucide-react';
import { t } from '@/i18n';
import { Page, PageHeader, Note } from '@/components/ui';
import { updateProfile } from '@/data/store';
import { setSessionSelfie } from '@/lib/session';

export default function TestStart() {
  const nav = useNavigate();
  const start = async (withSelfie: boolean) => {
    await updateProfile({ answers: {}, ...(withSelfie ? {} : { selfie: null }) });
    if (!withSelfie) setSessionSelfie(null);
    nav(withSelfie ? '/test/selfie' : '/test/quiz');
  };
  return (
    <Page>
      <PageHeader back title={t('test.title')}>{t('test.intro')}</PageHeader>
      <div className="grid gap-4">
        <button onClick={() => start(true)} className="group relative overflow-hidden rounded-card bg-ink p-6 text-left text-white shadow-float transition active:scale-[0.99]">
          <div className="flex items-center gap-3">
            <Camera className="size-6" aria-hidden />
            <ListChecks className="size-6 opacity-70" aria-hidden />
          </div>
          <p className="mt-6 font-display text-3xl">{t('test.withSelfie')}</p>
          <p className="mt-2 text-white/75">{t('test.selfieText')} {t('test.quizText')}</p>
          <ArrowRight className="absolute bottom-6 right-6 size-6 transition group-hover:translate-x-1" aria-hidden />
        </button>
        <button onClick={() => start(false)} className="group relative rounded-card bg-card p-6 text-left shadow-card transition active:scale-[0.99]">
          <ListChecks className="size-6" aria-hidden />
          <p className="mt-6 font-display text-3xl">{t('test.quizOnly')}</p>
          <p className="mt-2 text-muted">{t('test.quizText')}</p>
          <ArrowRight className="absolute bottom-6 right-6 size-6 transition group-hover:translate-x-1" aria-hidden />
        </button>
      </div>
      <p className="mt-6 flex gap-3 text-sm leading-relaxed text-muted">
        <ShieldCheck className="size-5 shrink-0 text-good" aria-hidden />
        {t('app.privacy')}
      </p>
      <Note className="mt-4">{t('app.disclaimer')}</Note>
    </Page>
  );
}
