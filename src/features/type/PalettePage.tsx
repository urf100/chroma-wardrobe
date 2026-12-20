import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import type { Season } from '@/content/schemas';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { Note, Page, PageHeader, Segmented, Swatch } from '@/components/ui';

type Tab = 'core' | 'neutrals' | 'accents' | 'avoid';

export function PaletteGrid({ season }: { season: Season }) {
  const [tab, setTab] = useState<Tab>('core');
  const list = season.palette[tab];
  return (
    <>
      <Segmented<Tab>
        label={t('type.coreTitle')}
        value={tab}
        onChange={setTab}
        className="w-full overflow-x-auto no-scrollbar [&>button]:flex-1 [&>button]:whitespace-nowrap"
        options={[
          { value: 'core', label: t('common.all') },
          { value: 'neutrals', label: t('type.neutralsTitle') },
          { value: 'accents', label: t('type.accentsTitle') },
          { value: 'avoid', label: t('type.avoidTitle') },
        ]}
      />
      <p className="mt-4 text-sm text-muted">{tab === 'avoid' ? season.palette.avoid.length && t('fit.no_long') : t('type.paletteHint')}</p>
      <div className="mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5">
        {list.map((c) => (
          <div key={c.hex + c.name}>
            <Swatch hex={c.hex} name={c.name} copy />
            {'why' in c && <p className="mt-1 text-[12px] leading-snug text-muted">{(c as { why: string }).why}</p>}
          </div>
        ))}
      </div>
      <p className="mt-6 text-xs text-muted">{t('type.tapToCopy')}</p>
    </>
  );
}

export default function PalettePage() {
  const { season, ready } = useApp();
  if (!ready) return null;
  if (!season) return <Navigate to="/typ" replace />;
  return (
    <Page>
      <PageHeader back title={t('type.coreTitle')} kicker={season.name} />
      <PaletteGrid season={season} />
      <Note className="mt-8">{t('app.disclaimer')}</Note>
    </Page>
  );
}
