import { useNavigate, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { getSeason, LOOKS } from '@/content';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { Button, Page, PageHeader, Section } from '@/components/ui';
import { SeasonHero } from '@/components/season';
import { LookCard } from '@/components/look';
import { updateProfile } from '@/data/store';
import { matchesGender } from '@/domain/shop';
import { PaletteGrid } from './PalettePage';
import { CombinationList, SeasonDetails } from './parts';

export default function TypeDetail() {
  const { id } = useParams();
  const s = getSeason(id);
  const { season, profile } = useApp();
  const nav = useNavigate();
  if (!s) return <Page><PageHeader back title={t('errors.notFound')} /></Page>;
  const mine = season?.id === s.id;
  const looks = LOOKS.filter((l) => l.season === s.id && matchesGender(l, profile.gender));
  return (
    <Page>
      <PageHeader back title="" />
      <SeasonHero season={s} kicker={t(`families.${s.family}`)} className="-mt-8" />
      <div className="mt-5">
        {mine ? (
          <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-4 py-2 font-semibold"><Check className="size-4" aria-hidden /> {t('type.isMine')}</p>
        ) : (
          <Button size="lg" className="w-full" onClick={async () => { await updateProfile({ seasonId: s.id, source: 'manual', onboarded: true }); nav('/typ'); }}>
            {t('type.setMine')}
          </Button>
        )}
      </div>
      <p className="mt-6 text-[17px] leading-relaxed">{s.description}</p>
      <Section title={t('type.coreTitle')}><PaletteGrid season={s} /></Section>
      <Section title={t('type.looksTitle')}>
        <div className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-3 no-scrollbar snap-row">
          {looks.map((l) => <LookCard key={l.id} look={l} className="w-[68%] max-w-[260px] shrink-0" />)}
        </div>
      </Section>
      <Section title={t('type.combineTitle')}><CombinationList season={s} /></Section>
      <Section title={t('type.detailsTitle')}><SeasonDetails season={s} /></Section>
    </Page>
  );
}
