/**
 * Drapier-Test am Bildschirm: Das eigene Foto mit wechselnden Farbrändern.
 * Wie beim Drapieren mit Tüchern sieht man selbst, welche Farben das Gesicht
 * frisch wirken lassen.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Camera, Play, Pause } from 'lucide-react';
import { SEASON_BY_ID } from '@/content';
import type { Swatch } from '@/content/schemas';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { Button, ButtonLink, IconButton, Note, Page, PageHeader, Segmented } from '@/components/ui';
import { saveSelfiePhoto, useSelfiePhoto } from '@/data/store';
import { shrinkPhoto } from '@/lib/image';
import { readableOn } from '@/domain/color';

type Set = 'mine' | 'neighbor' | 'avoid';

export default function Drape() {
  const { season, result } = useApp();
  const photo = useSelfiePhoto();
  const [set, setSet] = useState<Set>('mine');
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const url = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const neighborId = result?.top.id === season?.id ? result?.neighbor.id : season?.neighbors[0];
  const neighbor = neighborId ? SEASON_BY_ID[neighborId] : undefined;
  const colors: Swatch[] = !season ? [] : set === 'mine' ? [...season.palette.accents, ...season.palette.neutrals] : set === 'neighbor' && neighbor ? [...neighbor.palette.accents, ...neighbor.palette.neutrals] : season.palette.avoid;
  const c = colors[i % Math.max(1, colors.length)];

  useEffect(() => { setI(0); }, [set]);
  useEffect(() => {
    if (!auto || !colors.length) return;
    const id = setInterval(() => setI((x) => (x + 1) % colors.length), 2200);
    return () => clearInterval(id);
  }, [auto, colors.length]);

  if (!season) return <Page><PageHeader back title={t('drape.title')} /><ButtonLink to="/test">{t('onboarding.startTest')}</ButtonLink></Page>;

  const upload = async (f?: File) => { if (f) await saveSelfiePhoto(await shrinkPhoto(f, 1000)); };

  return (
    <Page>
      <PageHeader back title={t('drape.title')}>{t('drape.intro')}</PageHeader>
      {!url ? (
        <div className="rounded-card bg-card p-6 text-center shadow-card">
          <p className="text-[15px] text-muted">{t('drape.noPhoto')}</p>
          <Button className="mt-5" onClick={() => input.current?.click()}><Camera className="size-5" aria-hidden /> {t('selfie.takePhoto')}</Button>
        </div>
      ) : (
        <>
          <Segmented<Set>
            label={t('drape.title')}
            value={set}
            onChange={setSet}
            className="mb-4 w-full [&>button]:flex-1"
            options={[
              { value: 'mine', label: t('drape.set_mine') },
              ...(neighbor ? [{ value: 'neighbor' as Set, label: neighbor.name }] : []),
              { value: 'avoid', label: t('drape.set_avoid') },
            ]}
          />
          <div className="relative overflow-hidden rounded-[2.2rem] p-[12%] transition-colors duration-500" style={{ background: c?.hex }}>
            <img src={url} alt="" className="aspect-[3/4] w-full rounded-[1.4rem] object-cover shadow-lg" />
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <IconButton label={t('drape.prev')} className="bg-card shadow-card" onClick={() => setI((x) => (x - 1 + colors.length) % colors.length)}><ChevronLeft className="size-5" /></IconButton>
            <div className="min-w-0 flex-1 text-center" aria-live="polite">
              <p className="truncate font-semibold">{c?.name}</p>
              <p className="font-mono text-xs text-muted">{c?.hex} · {(i % colors.length) + 1}/{colors.length}</p>
            </div>
            <IconButton label={t('drape.next')} className="bg-card shadow-card" onClick={() => setI((x) => (x + 1) % colors.length)}><ChevronRight className="size-5" /></IconButton>
          </div>
          <div className="mt-3 flex justify-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setAuto(!auto)} aria-pressed={auto}>
              {auto ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />} {t('drape.autoplay')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => input.current?.click()}><Camera className="size-4" aria-hidden /> {t('common.retry')}</Button>
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-1.5" aria-hidden>
            {colors.map((col, k) => (
              <button key={k} tabIndex={-1} onClick={() => setI(k)} className="size-7 rounded-full ring-1 ring-inset ring-black/10 transition" style={{ background: col.hex, outline: k === i % colors.length ? `2px solid ${readableOn('#FAF7F2')}` : undefined, outlineOffset: 2 }} />
            ))}
          </div>
        </>
      )}
      <Note className="mt-6">{t('drape.screenTip')}</Note>
      <input ref={input} type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => upload(e.target.files?.[0])} />
    </Page>
  );
}
