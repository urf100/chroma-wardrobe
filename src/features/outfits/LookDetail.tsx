import { Link, useParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { LOOKS, getSeason } from '@/content';
import { t } from '@/i18n';
import { Card, Page, PageHeader, Section } from '@/components/ui';
import { FlatLay, SaveButton, lookLabel, softBackground } from '@/components/look';
import { GarmentIcon } from '@/components/GarmentIcon';
import { groupOfType } from '@/features/shop/groups';

export default function LookDetail() {
  const { id } = useParams();
  const look = LOOKS.find((l) => l.id === id);
  if (!look) return <Page><PageHeader back title={t('errors.notFound')} /></Page>;
  const season = getSeason(look.season)!;
  return (
    <Page>
      <PageHeader back title={look.title.split(': ')[1] ?? look.title} kicker={`${season.name} · ${t(`occasions.${look.occasion}`)}`} actions={<SaveButton id={`look:${look.id}`} kind="look" className="bg-card shadow-card" />} />
      <div className="overflow-hidden rounded-[2rem] shadow-card">
        {look.photo ? (
          <figure>
            <img src={look.photo.url} alt={look.photo.alt} className="aspect-[4/5] w-full object-cover" />
            <figcaption className="bg-card px-4 py-2 text-xs text-muted">
              <a href={look.photo.source} target="_blank" rel="noopener noreferrer" className="underline">{t('outfits.photoCredit', { credit: look.photo.credit, license: look.photo.license })}</a>
            </figcaption>
          </figure>
        ) : (
          <FlatLay items={look.items} background={softBackground(look.items[0].hex)} label={lookLabel(look)} className="aspect-square" />
        )}
      </div>
      <p className="mt-6 text-[17px] leading-relaxed">{look.description}</p>
      <Card className="mt-4 p-4">
        <p className="text-sm font-semibold">{t('outfits.ruleOf', { rule: t(`rules.${look.rule}.title`) })}</p>
        <p className="mt-1 text-sm text-muted">{t(`rules.${look.rule}.text`)}</p>
      </Card>
      <Section title={t('outfits.itemsTitle')}>
        <ul className="grid gap-3">
          {look.items.map((i, k) => (
            <li key={k}>
              <Link to={`/shop?g=${groupOfType(i.type)?.id ?? ''}&c=${i.hex.slice(1)}`} className="flex items-center gap-4 rounded-card bg-card p-3 shadow-card">
                <span className="grid size-16 shrink-0 place-items-center rounded-2xl" style={{ background: softBackground(i.hex) }}>
                  <GarmentIcon type={i.type} hex={i.hex} className="size-12" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(`types.${i.type}`)}</span>
                  <span className="block text-sm text-muted">{i.colorName} <span className="font-mono text-[11px]">{i.hex}</span></span>
                </span>
                <span className="flex items-center gap-1 text-sm font-semibold">{t('outfits.shopItem')} <ArrowRight className="size-4" aria-hidden /></span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </Page>
  );
}
