import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { SEASON_BY_ID } from '@/content';
import { dimensionKeys } from '@/content/constants';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { Button, ButtonLink, Card, Note, Page, PageHeader, Section } from '@/components/ui';
import { SeasonHero } from '@/components/season';
import { DimensionScale, dimensionSentence } from '@/components/typing';
import { updateProfile } from '@/data/store';

export default function Result() {
  const { result, ready } = useApp();
  const nav = useNavigate();
  if (!ready) return null;
  if (!result) {
    return (
      <Page>
        <PageHeader back title={t('result.title')} />
        <ButtonLink to="/test">{t('onboarding.startTest')}</ButtonLink>
      </Page>
    );
  }
  const top = SEASON_BY_ID[result.top.id];
  const neighbor = SEASON_BY_ID[result.neighbor.id];
  const pct = (p: number) => Math.round(p * 100);

  return (
    <Page>
      <PageHeader back="/typ" title={t('result.title')} />
      <SeasonHero season={top} kicker={t('result.youAre')}>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-semibold text-ink">{t('result.match', { n: pct(result.top.probability) })}</span>
          <span className="rounded-full bg-black/25 px-3 py-1 text-sm text-white backdrop-blur">{t(`result.confidence.${result.confidence}`)}</span>
        </div>
      </SeasonHero>

      <div className="mt-6 grid gap-3">
        <Button size="lg" variant="accent" onClick={() => nav('/typ')}>
          {t('result.accept')} <ArrowRight className="size-5" aria-hidden />
        </Button>
        <ButtonLink to="/typ/drapieren" variant="secondary" size="lg">{t('result.drape')}</ButtonLink>
      </div>

      <Section title={t('result.why')}>
        <Card className="divide-y divide-line">
          {dimensionKeys.map((d) => (
            <div key={d} className="p-5">
              <DimensionScale dim={d} value={result.estimates[d].value} />
              <p className="mt-3 text-[15px] leading-relaxed">{dimensionSentence(d, result.estimates[d])}</p>
            </div>
          ))}
        </Card>
      </Section>

      <Section title={t('result.neighbor', { name: neighbor.name })}>
        <Link to={`/typ/info/${neighbor.id}`} className="flex items-center gap-4 rounded-card bg-card p-4 shadow-card">
          <span className="flex h-14 w-20 shrink-0 overflow-hidden rounded-2xl" aria-hidden>
            {neighbor.palette.accents.slice(0, 4).map((c) => <span key={c.hex} className="flex-1" style={{ background: c.hex }} />)}
          </span>
          <span className="flex-1">
            <span className="block font-semibold">{neighbor.name} · {pct(result.neighbor.probability)} %</span>
            <span className="block text-sm text-muted">{t('result.neighborText')}</span>
          </span>
        </Link>
      </Section>

      <Section title={t('result.otherTypes')}>
        <Card className="p-5">
          <ul className="space-y-3">
            {result.ranking.slice(0, 5).map((r) => (
              <li key={r.id}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{SEASON_BY_ID[r.id].name}</span>
                  <span className="tabular-nums text-muted">{pct(r.probability)} %</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-sand" aria-hidden>
                  <div className="h-full rounded-full" style={{ width: `${Math.max(2, pct(r.probability))}%`, background: SEASON_BY_ID[r.id].palette.accents[0].hex }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink to="/typ/alle" variant="secondary">{t('result.change')}</ButtonLink>
        <Button variant="ghost" onClick={async () => { await updateProfile({ answers: {} }); nav('/test'); }}>
          <RotateCcw className="size-4" aria-hidden /> {t('result.redo')}
        </Button>
      </div>
      <Note className="mt-8">{t('app.disclaimer')}</Note>
    </Page>
  );
}
