/** Lernbereich: kurze, interaktive Erklärungen ohne Fachchinesisch. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SEASONS } from '@/content';
import { t, tx } from '@/i18n';
import { Card, Page, PageHeader, Section } from '@/components/ui';
import { oklchToHex } from '@/domain/color';

export default function Learn() {
  return (
    <Page>
      <PageHeader back title={t('learn.title')}>{t('learn.intro')}</PageHeader>
      <ColorWheel />
      <Undertone />
      <ContrastDemo />
      <LightnessGrid />
      <Section title={t('learn.seasons.title')}>
        <p className="text-[15px] leading-relaxed text-muted">{t('learn.seasons.text')}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {SEASONS.map((s) => (
            <Link key={s.id} to={`/typ/info/${s.id}`} className="overflow-hidden rounded-2xl bg-card shadow-card">
              <span className="flex h-10" aria-hidden>{s.palette.accents.slice(0, 4).map((c) => <span key={c.hex} className="flex-1" style={{ background: c.hex }} />)}</span>
              <span className="block p-2 text-[12px] font-semibold leading-tight">{s.name}</span>
            </Link>
          ))}
        </div>
      </Section>
      <Glossary />
    </Page>
  );
}

const hueColor = (h: number, l = 0.68, c = 0.15) => oklchToHex({ l, c, h });

function ColorWheel() {
  const [hue, setHue] = useState(30);
  const n = 12;
  const steps = Array.from({ length: n }, (_, i) => (i * 360) / n);
  const analog = [(hue + 330) % 360, (hue + 30) % 360];
  const comp = (hue + 180) % 360;
  const arc = (i: number) => {
    const a0 = ((i - 0.5) / n) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2;
    const R = 90, r = 48;
    const p = (a: number, rad: number) => `${100 + Math.cos(a) * rad} ${100 + Math.sin(a) * rad}`;
    return `M${p(a0, R)} A${R} ${R} 0 0 1 ${p(a1, R)} L${p(a1, r)} A${r} ${r} 0 0 0 ${p(a0, r)} Z`;
  };
  return (
    <Section title={t('learn.wheel.title')} className="mt-2">
      <p className="text-[15px] leading-relaxed text-muted">{t('learn.wheel.text')}</p>
      <Card className="mt-4 p-5">
        <svg viewBox="0 0 200 200" className="mx-auto w-full max-w-[280px]">
          {steps.map((h, i) => {
            const isPicked = h === hue, isAnalog = analog.includes(h), isComp = h === comp;
            return (
              <path
                key={h}
                d={arc(i)}
                fill={hueColor(h)}
                stroke={isPicked || isAnalog || isComp ? '#1A1714' : '#fff'}
                strokeWidth={isPicked ? 4 : isAnalog || isComp ? 2.5 : 2}
                role="button"
                tabIndex={0}
                aria-label={`${Math.round(h)}°`}
                aria-pressed={isPicked}
                onClick={() => setHue(h)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setHue(h)}
                className="cursor-pointer"
              />
            );
          })}
          <circle cx="100" cy="100" r="40" fill={hueColor(hue)} />
        </svg>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[13px]">
          {[[t('learn.wheel.picked'), [hue]], [t('learn.wheel.analog'), analog], [t('learn.wheel.complement'), [comp]]].map(([label, hs]) => (
            <div key={label as string}>
              <div className="flex h-10 overflow-hidden rounded-xl">{(hs as number[]).map((h) => <span key={h} className="flex-1" style={{ background: hueColor(h) }} />)}</div>
              <p className="mt-1 font-semibold">{label as string}</p>
              <p className="font-mono text-[10px] text-muted">{(hs as number[]).map((h) => hueColor(h)).join(' ')}</p>
            </div>
          ))}
        </div>
      </Card>
    </Section>
  );
}

function Undertone() {
  const [v, setV] = useState(50);
  // Rot von kühl (Himbeere, h≈0) bis warm (Tomate, h≈40)
  const h = 355 + (v / 100) * 50;
  const color = oklchToHex({ l: 0.58, c: 0.18, h: h % 360 });
  return (
    <Section title={t('learn.undertone.title')}>
      <p className="text-[15px] leading-relaxed text-muted">{t('learn.undertone.text')}</p>
      <Card className="mt-4 p-5">
        <div className="flex items-center gap-4">
          <span className="h-24 flex-1 rounded-2xl transition-colors" style={{ background: color }} />
          <span className="font-mono text-sm">{color}</span>
        </div>
        <label className="mt-4 block">
          <span className="sr-only">{t('learn.undertone.slider')}</span>
          <input type="range" min={0} max={100} value={v} onChange={(e) => setV(+e.target.value)} className="w-full accent-[var(--color-ink)]" />
        </label>
        <div className="flex justify-between text-xs font-semibold uppercase tracking-wide text-muted">
          <span>{t('learn.undertone.cool')}</span><span>{t('learn.undertone.warm')}</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 text-center text-sm">
          <div className="rounded-2xl p-4" style={{ background: 'linear-gradient(135deg,#C0C4CA,#F2F3F5,#A9AEB6)' }}>{t('metals.silver')} · {t('learn.undertone.cool')}</div>
          <div className="rounded-2xl p-4" style={{ background: 'linear-gradient(135deg,#D4AF37,#F5E6A8,#B8922A)' }}>{t('metals.gold')} · {t('learn.undertone.warm')}</div>
        </div>
      </Card>
    </Section>
  );
}

function ContrastDemo() {
  const [hair, setHair] = useState(20);
  const [skin, setSkin] = useState(80);
  const hairHex = oklchToHex({ l: 0.18 + hair / 130, c: 0.04, h: 60 });
  const skinHex = oklchToHex({ l: 0.42 + skin / 220, c: 0.05, h: 60 });
  const diff = Math.abs(hair - skin);
  const level = diff > 55 ? 'high' : diff > 25 ? 'medium' : 'low';
  return (
    <Section title={t('learn.contrast.title')}>
      <p className="text-[15px] leading-relaxed text-muted">{t('learn.contrast.text')}</p>
      <Card className="mt-4 p-5">
        <svg viewBox="0 0 200 160" className="mx-auto w-48" role="img" aria-label={t('learn.contrast.level', { level: t(`learn.contrast.${level}`) })}>
          <path d="M40 90 C40 20 160 20 160 90 L160 150 L40 150 Z" fill={hairHex} />
          <ellipse cx="100" cy="88" rx="42" ry="52" fill={skinHex} />
          <circle cx="84" cy="84" r="4" fill={hairHex} />
          <circle cx="116" cy="84" r="4" fill={hairHex} />
        </svg>
        <p className="mt-3 text-center font-semibold" aria-live="polite">{t('learn.contrast.level', { level: t(`learn.contrast.${level}`) })}</p>
        <label className="mt-4 block text-sm font-medium">{t('learn.contrast.hair')}
          <input type="range" min={0} max={100} value={hair} onChange={(e) => setHair(+e.target.value)} className="mt-1 w-full accent-[var(--color-ink)]" />
        </label>
        <label className="mt-3 block text-sm font-medium">{t('learn.contrast.skin')}
          <input type="range" min={0} max={100} value={skin} onChange={(e) => setSkin(+e.target.value)} className="mt-1 w-full accent-[var(--color-ink)]" />
        </label>
      </Card>
    </Section>
  );
}

function LightnessGrid() {
  const ls = [0.85, 0.65, 0.42];
  const cs = [0.16, 0.05];
  return (
    <Section title={t('learn.lightness.title')}>
      <p className="text-[15px] leading-relaxed text-muted">{t('learn.lightness.text')}</p>
      <Card className="mt-4 p-5">
        <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 text-center text-xs">
          <span />
          <span className="font-semibold uppercase tracking-wide text-muted">{t('learn.lightness.clear')}</span>
          <span className="font-semibold uppercase tracking-wide text-muted">{t('learn.lightness.muted')}</span>
          {ls.map((l, i) => (
            <div key={l} className="contents">
              <span className="pr-2 text-left font-semibold uppercase tracking-wide text-muted">{i === 0 ? t('learn.lightness.light') : i === 2 ? t('learn.lightness.dark') : ''}</span>
              {cs.map((c) => {
                const hex = oklchToHex({ l, c, h: 160 });
                return <div key={c}><span className="block h-14 rounded-xl" style={{ background: hex }} /><span className="font-mono text-[10px] text-muted">{hex}</span></div>;
              })}
            </div>
          ))}
        </div>
      </Card>
    </Section>
  );
}

function Glossary() {
  const items = tx<{ term: string; text: string }[]>('learn.glossary.items');
  return (
    <Section title={t('learn.glossary.title')}>
      <Card className="divide-y divide-line">
        {items.map((i) => (
          <details key={i.term} className="group p-5">
            <summary className="cursor-pointer list-none font-semibold marker:hidden">
              <span className="flex items-center justify-between">{i.term}<span className="text-muted transition group-open:rotate-45" aria-hidden>+</span></span>
            </summary>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">{i.text}</p>
          </details>
        ))}
      </Card>
    </Section>
  );
}
