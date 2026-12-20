import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { SEASONS } from '@/content';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { Page, PageHeader } from '@/components/ui';
import { familyLabel } from '@/components/season';

export default function AllTypes() {
  const { season } = useApp();
  const families = ['spring', 'summer', 'autumn', 'winter'] as const;
  return (
    <Page>
      <PageHeader back title={t('type.chooseTitle')}>{t('type.chooseText')}</PageHeader>
      {families.map((f) => (
        <section key={f} className="mt-8" aria-labelledby={`fam-${f}`}>
          <h2 id={`fam-${f}`} className="mb-3 text-2xl font-medium">{t(`families.${f}`)}</h2>
          <div className="grid gap-3">
            {SEASONS.filter((s) => s.family === f).map((s) => (
              <Link key={s.id} to={`/typ/info/${s.id}`} className="flex items-center gap-4 overflow-hidden rounded-card bg-card p-3 shadow-card transition active:scale-[0.99]">
                <span className="grid h-20 w-24 shrink-0 grid-cols-3 overflow-hidden rounded-2xl" aria-hidden>
                  {[...s.palette.accents.slice(0, 3), ...s.palette.core.slice(0, 3)].map((c, i) => <span key={i} style={{ background: c.hex }} />)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl">{s.name}</span>
                  <span className="block text-sm text-muted">{s.tagline}</span>
                  <span className="sr-only">{familyLabel(s)}</span>
                </span>
                {season?.id === s.id && <span className="mr-2 grid size-8 place-items-center rounded-full bg-accent text-accent-ink" aria-label={t('type.isMine')}><Check className="size-4" /></span>}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </Page>
  );
}
