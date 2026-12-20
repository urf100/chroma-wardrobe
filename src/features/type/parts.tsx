/** Wiederverwendete Abschnitte der Typ-Seiten. */
import { Gem, Palette as PaletteIcon, Scissors, Contrast, Leaf } from 'lucide-react';
import type { Season } from '@/content/schemas';
import { t } from '@/i18n';
import { Card } from '@/components/ui';

export function CombinationList({ season }: { season: Season }) {
  const all = [...season.palette.core, ...season.palette.neutrals, ...season.palette.accents];
  const hex = (n: string) => all.find((c) => c.name === n)?.hex ?? '#ccc';
  const rules = ['tonal', 'analog', 'complementary', 'neutralAccent'] as const;
  return (
    <div className="grid gap-3">
      {rules.map((r) => {
        const combo = season.combinations.find((c) => c.rule === r);
        if (!combo) return null;
        return (
          <Card key={r} className="flex gap-4 p-4">
            <div className="flex w-16 shrink-0 flex-col overflow-hidden rounded-2xl" aria-hidden>
              {combo.colors.map((n, i) => <span key={i} className="flex-1 min-h-6" style={{ background: hex(n) }} />)}
            </div>
            <div className="min-w-0">
              <p className="font-semibold">{t(`rules.${r}.title`)}</p>
              <p className="mt-0.5 text-sm leading-snug text-muted">{t(`rules.${r}.text`)}</p>
              <p className="mt-2 text-[15px] leading-snug">{combo.example}</p>
              <p className="mt-1 font-mono text-[11px] text-muted">{combo.colors.map((n) => `${n} ${hex(n)}`).join(' · ')}</p>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

export function SeasonDetails({ season }: { season: Season }) {
  const metalColor = { gold: '#D4AF37', silver: '#C0C4CA', rosegold: '#D9A08B' } as const;
  const rows = [
    {
      Icon: Gem, title: t('type.metals'),
      body: (
        <>
          <span className="mb-2 flex flex-wrap gap-2">
            {season.metals.best.map((m) => (
              <span key={m} className="inline-flex items-center gap-2 rounded-full bg-sand py-1 pl-1 pr-3 text-sm font-medium">
                <span className="size-6 rounded-full" style={{ background: `linear-gradient(135deg, ${metalColor[m]}, #fff8, ${metalColor[m]})` }} aria-hidden />
                {t(`metals.${m}`)}
              </span>
            ))}
          </span>
          {season.metals.tip}
        </>
      ),
    },
    { Icon: Contrast, title: `${t('type.contrast')}: ${season.contrast.level}`, body: season.contrast.tip },
    { Icon: PaletteIcon, title: t('type.makeup'), body: season.makeup },
    { Icon: Scissors, title: t('type.hair'), body: season.hair },
    { Icon: Leaf, title: t('type.nature'), body: season.nature.join(' · ') },
  ];
  return (
    <Card className="divide-y divide-line">
      {rows.map(({ Icon, title, body }) => (
        <div key={title} className="flex gap-4 p-5">
          <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">{title}</p>
            <div className="mt-1 text-[15px] leading-relaxed text-muted">{body}</div>
          </div>
        </div>
      ))}
    </Card>
  );
}
