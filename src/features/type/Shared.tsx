import { useNavigate, useParams } from 'react-router-dom';
import { getSeason } from '@/content';
import { t } from '@/i18n';
import { Button, Note, Page, PageHeader, Section, Swatch } from '@/components/ui';
import { SeasonHero } from '@/components/season';
import { updateProfile } from '@/data/store';

export default function Shared() {
  const { id } = useParams();
  const s = getSeason(id);
  const nav = useNavigate();
  if (!s) return <Page><PageHeader title={t('errors.notFound')} /></Page>;
  return (
    <Page>
      <PageHeader title={t('shared.title')}>{t('shared.intro')}</PageHeader>
      <SeasonHero season={s} kicker={t(`families.${s.family}`)} />
      <p className="mt-6 text-[17px] leading-relaxed">{s.description}</p>
      <div className="mt-6 grid gap-3">
        <Button size="lg" onClick={async () => { await updateProfile({ onboarded: true }); nav('/test'); }}>{t('shared.doTest')}</Button>
        <Button size="lg" variant="secondary" onClick={async () => { await updateProfile({ seasonId: s.id, source: 'shared', onboarded: true }); nav('/typ'); }}>{t('shared.takeOver')}</Button>
      </div>
      <Section title={t('type.paletteTitle')}>
        <div className="grid grid-cols-4 gap-x-3 gap-y-4">
          {s.palette.core.slice(0, 16).map((c) => <Swatch key={c.hex} hex={c.hex} name={c.name} size="sm" />)}
        </div>
      </Section>
      <Note className="mt-8">{t('app.disclaimer')}</Note>
    </Page>
  );
}
