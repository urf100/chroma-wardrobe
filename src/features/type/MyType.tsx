import { Link } from 'react-router-dom';
import { Settings, Sparkles, ScanLine, BookOpen, IdCard, Images, ChevronRight, ArrowRight } from 'lucide-react';
import { LOOKS, SEASONS } from '@/content';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { ButtonLink, ColorMesh, Note, Page, Section, Swatch } from '@/components/ui';
import { SeasonHero } from '@/components/season';
import { LookCard } from '@/components/look';
import { matchesGender } from '@/domain/shop';
import { CombinationList, SeasonDetails } from './parts';

export default function MyType() {
  const { season, profile, result, ready } = useApp();
  if (!ready) return null;
  const settings = (
    <Link to="/einstellungen" aria-label={t('nav.settings')} className="grid size-11 place-items-center rounded-full hover:bg-ink/5">
      <Settings className="size-[22px]" strokeWidth={1.8} />
    </Link>
  );

  if (!season) {
    const mesh = SEASONS.map((s) => s.palette.accents[0].hex);
    return (
      <Page>
        <div className="flex justify-end">{settings}</div>
        <section className="relative isolate mt-2 overflow-hidden rounded-[2rem] shadow-card">
          <ColorMesh colors={[mesh[0], mesh[4], mesh[7], mesh[10], '#F6EEE3']} animated />
          <div className="relative px-6 pb-7 pt-32">
            <h1 className="text-5xl font-medium leading-[0.95]">{t('type.none_title')}</h1>
            <p className="mt-4 max-w-sm text-[16px] leading-relaxed text-ink/80">{t('type.none_text')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink to="/test" size="lg">{t('onboarding.startTest')} <ArrowRight className="size-5" aria-hidden /></ButtonLink>
            </div>
          </div>
        </section>
        <Section title={t('type.browse')} action={<Link to="/typ/alle" className="text-sm font-semibold underline-offset-4 hover:underline">{t('common.showAll')}</Link>}>
          <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 no-scrollbar snap-row">
            {SEASONS.map((s) => (
              <Link key={s.id} to={`/typ/info/${s.id}`} className="w-36 shrink-0 overflow-hidden rounded-3xl bg-card shadow-card">
                <span className="flex h-20" aria-hidden>{s.palette.accents.slice(0, 4).map((c) => <span key={c.hex} className="flex-1" style={{ background: c.hex }} />)}</span>
                <span className="block p-3 text-sm font-semibold">{s.name}</span>
              </Link>
            ))}
          </div>
        </Section>
        <Note className="mt-10">{t('app.disclaimer')}</Note>
      </Page>
    );
  }

  const looks = LOOKS.filter((l) => l.season === season.id && matchesGender(l, profile.gender));
  const prob = result && result.top.id === season.id ? Math.round(result.top.probability * 100) : null;
  const tools = [
    { to: '/typ/drapieren', Icon: Images, title: t('type.drape'), text: t('type.drapeText') },
    { to: '/typ/pass', Icon: IdCard, title: t('type.pass'), text: t('type.passText') },
    { to: '/einkaufen', Icon: ScanLine, title: t('type.scan'), text: t('type.scanText') },
    { to: '/lernen', Icon: BookOpen, title: t('type.learn'), text: t('type.learnText') },
  ];

  return (
    <Page>
      <div className="flex items-center justify-between">
        <span className="font-display text-xl font-semibold">{t('app.name')}</span>
        {settings}
      </div>
      <SeasonHero season={season} kicker={t('type.yourType')} className="mt-3">
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-white/90 px-3 py-1 font-semibold text-ink">
            {profile.source ? t(`type.source_${profile.source}`) : ''}{prob ? ` · ${prob} %` : ''}
          </span>
          {result && result.top.id === season.id && (
            <Link to="/test/ergebnis" className="rounded-full bg-black/25 px-3 py-1 text-white backdrop-blur">{t('result.why')} →</Link>
          )}
        </div>
      </SeasonHero>

      <p className="mt-6 text-[17px] leading-relaxed">{season.description}</p>

      <Section
        title={t('type.looksTitle')}
        action={<Link to="/outfits" className="text-sm font-semibold underline-offset-4 hover:underline">{t('type.looksMore')}</Link>}
      >
        <div className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-3 no-scrollbar snap-row">
          {looks.map((l) => <LookCard key={l.id} look={l} className="w-[68%] max-w-[260px] shrink-0" />)}
        </div>
      </Section>

      <Section
        title={t('type.paletteTitle')}
        action={<Link to="/typ/palette" className="text-sm font-semibold underline-offset-4 hover:underline">{t('type.paletteMore')}</Link>}
      >
        <div className="grid grid-cols-4 gap-x-3 gap-y-4 sm:grid-cols-6">
          {season.palette.core.slice(0, 12).map((c) => <Swatch key={c.hex} hex={c.hex} name={c.name} size="sm" />)}
        </div>
        <Link to="/shop" className="mt-5 flex items-center justify-between rounded-card bg-accent px-5 py-4 text-accent-ink shadow-card">
          <span className="font-semibold">{t('shop.title')}</span>
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      </Section>

      <Section title={t('type.combineTitle')}>
        <CombinationList season={season} />
      </Section>

      <Section title={t('type.detailsTitle')}>
        <SeasonDetails season={season} />
      </Section>

      <Section title={t('type.tools')}>
        <div className="grid grid-cols-2 gap-3">
          {tools.map(({ to, Icon, title, text }) => (
            <Link key={to} to={to} className="rounded-card bg-card p-4 shadow-card transition active:scale-[0.98]">
              <span className="grid size-11 place-items-center rounded-2xl bg-accent-soft"><Icon className="size-5" aria-hidden /></span>
              <span className="mt-3 block font-semibold">{title}</span>
              <span className="block text-sm leading-snug text-muted">{text}</span>
            </Link>
          ))}
        </div>
      </Section>

      <div className="mt-10 flex flex-wrap gap-3">
        <ButtonLink to="/test" variant="secondary"><Sparkles className="size-4" aria-hidden /> {t('type.redo')}</ButtonLink>
        <ButtonLink to="/typ/alle" variant="ghost">{t('type.change')}</ButtonLink>
      </div>
      <Note className="mt-8">{t('app.disclaimer')}</Note>
    </Page>
  );
}

