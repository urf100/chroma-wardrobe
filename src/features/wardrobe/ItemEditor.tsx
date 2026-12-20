/**
 * Kleidungsstück anlegen oder bearbeiten.
 * Farbe wählen: aus der Palette, mit dem Farbwähler oder per Antippen im Foto.
 * Die Bewertung (passt perfekt / okay / eher nicht) erscheint sofort.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, Trash2, Info } from 'lucide-react';
import type { Category, GarmentType } from '@/content/schemas';
import { t, tx } from '@/i18n';
import { useApp } from '@/app/context';
import { Button, Card, Chip, FitBadge, Page, PageHeader, Segmented, cx } from '@/components/ui';
import { GarmentIcon } from '@/components/GarmentIcon';
import { softBackground } from '@/components/look';
import { db, uid } from '@/data/db';
import { deleteItem, saveItem } from '@/data/store';
import { CATEGORIES, TYPES_BY_CATEGORY, TYPE_CATEGORY, isNearFace } from '@/domain/garments';
import { nearest, normalizeHex, paletteFit } from '@/domain/color';
import { sampleCircle } from '@/domain/face/sampling';
import type { WardrobeItem, WearSeason } from '@/domain/wardrobe';
import { eventToImagePoint, loadImage, shrinkPhoto, type LoadedImage } from '@/lib/image';
import { usePhotoUrl } from './usePhotoUrl';

type ColorMode = 'palette' | 'picker' | 'photo';
const WEAR: WearSeason[] = ['spring', 'summer', 'autumn', 'winter'];

export default function ItemEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const { season } = useApp();
  const [loaded, setLoaded] = useState(!id);
  const [category, setCategory] = useState<Category>('top');
  const [type, setType] = useState<GarmentType>('t-shirt');
  const [hex, setHex] = useState('#8A8F99');
  const [colorName, setColorName] = useState('');
  const [name, setName] = useState('');
  const [material, setMaterial] = useState('');
  const [wear, setWear] = useState<WearSeason[]>([]);
  const [photo, setPhoto] = useState<Blob | undefined>();
  const [mode, setMode] = useState<ColorMode>('palette');
  const [hexInput, setHexInput] = useState('#8A8F99');
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [createdAt, setCreatedAt] = useState(Date.now());
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const photoUrl = usePhotoUrl(photo);

  useEffect(() => {
    if (!id) return;
    db.items.get(id).then((it) => {
      if (it) {
        setCategory(it.category); setType(it.type); setHex(it.hex); setHexInput(it.hex); setColorName(it.colorName);
        setName(it.name ?? ''); setMaterial(it.material ?? ''); setWear(it.wearSeasons ?? []); setPhoto(it.photo); setCreatedAt(it.createdAt);
        if (it.photo) loadImage(it.photo, 900).then(setImg);
      }
      setLoaded(true);
    });
  }, [id]);

  useEffect(() => {
    if (img && canvasRef.current && mode === 'photo') {
      canvasRef.current.width = img.width;
      canvasRef.current.height = img.height;
      canvasRef.current.getContext('2d')!.drawImage(img.canvas, 0, 0);
    }
  }, [img, mode]);

  const pickColor = (h: string, n?: string) => {
    setHex(h);
    setHexInput(h);
    // Farbname: nächster Name aus der Palette (oder übergebener Name)
    setColorName(n ?? (season ? nearest(h, [...season.palette.core, ...season.palette.avoid])!.item.name : h));
  };

  const onPhoto = async (f?: File) => {
    if (!f) return;
    const small = await shrinkPhoto(f, 900);
    setPhoto(small);
    setImg(await loadImage(small, 900));
    setMode('photo');
  };

  const onPhotoTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!img) return;
    const pt = eventToImagePoint(e, img.width, img.height);
    const s = sampleCircle(img.data, pt, Math.max(5, img.width * 0.03), { trimHigh: 0.2, trimLow: 0.2 });
    if (s) pickColor(s.hex);
  };

  const save = async () => {
    const item: WardrobeItem = {
      id: id ?? uid(), type, category, hex, colorName: colorName || hex,
      name: name.trim() || undefined, material: material.trim() || undefined,
      wearSeasons: wear.length ? wear : undefined, photo, createdAt,
    };
    await saveItem(item);
    nav('/schrank');
  };

  if (!loaded) return null;
  const fit = season ? paletteFit(hex, season.palette) : null;
  const palette = season ? [...season.palette.neutrals, ...season.palette.core.filter((c) => !season.palette.neutrals.some((n) => n.hex === c.hex))] : [];

  return (
    <Page>
      <PageHeader back title={id ? t('editor.titleEdit') : t('editor.titleNew')} />

      {/* Vorschau */}
      <div className="grid aspect-[16/10] place-items-center overflow-hidden rounded-[2rem] shadow-card" style={{ background: softBackground(hex) }}>
        <GarmentIcon type={type} hex={hex} className="h-[78%]" title={`${t(`types.${type}`)}, ${colorName || hex}`} />
      </div>
      {fit && (
        <Card className="mt-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <FitBadge rating={fit.rating} />
            <span className="text-sm text-muted">{t('fit.closest', { name: fit.closest.name })}</span>
            <span className="flex items-center gap-1 text-xs text-muted" title={t('fit.deltaE_explain')}>
              <Info className="size-3.5" aria-hidden /> {t('fit.deltaE', { n: fit.distance.toFixed(1) })}
            </span>
          </div>
          <p className="mt-2 text-[15px] leading-snug">{t(`fit.${fit.rating}_long`)}</p>
          {fit.rating !== 'perfect' && (
            <div className="mt-3 rounded-2xl bg-sand p-3">
              <p className="text-sm font-semibold">{t('fit.howToWear')}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                {tx<string[]>('fit.tips').slice(isNearFace(type) ? 0 : 1).map((tip) => <li key={tip}>{tip}</li>)}
              </ul>
            </div>
          )}
          <p className="mt-2 text-xs text-muted">{t('fit.deltaE_explain')}</p>
        </Card>
      )}

      {/* Art */}
      <fieldset className="mt-8">
        <legend className="text-lg font-semibold">{t('editor.category')}</legend>
        <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 no-scrollbar">
          {CATEGORIES.map((c) => (
            <Chip key={c} active={category === c} onClick={() => { setCategory(c); setType(TYPES_BY_CATEGORY[c][0]); }}>{t(`categories.${c}`)}</Chip>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
          {TYPES_BY_CATEGORY[category].map((ty) => (
            <button key={ty} aria-pressed={type === ty} onClick={() => { setType(ty); setCategory(TYPE_CATEGORY[ty]); }}
              className={cx('flex flex-col items-center gap-1 rounded-2xl p-2 text-[12px] font-medium transition', type === ty ? 'bg-ink text-white' : 'bg-card shadow-card')}>
              <GarmentIcon type={ty} hex={type === ty ? '#FFFFFF' : hex} className="size-10" />
              {t(`types.${ty}`)}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Farbe */}
      <fieldset className="mt-8">
        <legend className="text-lg font-semibold">{t('editor.color')}</legend>
        <Segmented<ColorMode>
          label={t('editor.color')}
          value={mode}
          onChange={setMode}
          className="mt-3 w-full [&>button]:flex-1"
          options={[
            ...(season ? [{ value: 'palette' as ColorMode, label: t('editor.colorPalette') }] : []),
            { value: 'picker', label: t('editor.colorPicker') },
            { value: 'photo', label: t('editor.colorPhoto') },
          ]}
        />
        {mode === 'palette' && season && (
          <div className="mt-4 grid grid-cols-6 gap-2">
            {palette.map((c) => (
              <button key={c.hex} onClick={() => pickColor(c.hex, c.name)} aria-label={`${c.name} ${c.hex}`} aria-pressed={hex === c.hex}
                className={cx('aspect-square rounded-xl ring-1 ring-inset ring-black/10 transition', hex === c.hex && 'ring-4 ring-ink ring-offset-2 ring-offset-paper')} style={{ background: c.hex }} />
            ))}
          </div>
        )}
        {mode === 'picker' && (
          <div className="mt-4 flex items-center gap-3">
            <input type="color" value={hex} onChange={(e) => pickColor(e.target.value.toUpperCase())} aria-label={t('editor.colorPicker')} className="h-14 w-20 cursor-pointer rounded-2xl border border-line bg-card" />
            <label className="flex-1">
              <span className="sr-only">{t('editor.hexInput')}</span>
              <input value={hexInput} onChange={(e) => { setHexInput(e.target.value); const h = normalizeHex(e.target.value); if (h) pickColor(h); }}
                className="h-14 w-full rounded-2xl bg-card px-4 font-mono uppercase ring-1 ring-line outline-none focus:ring-2 focus:ring-ink" />
            </label>
          </div>
        )}
        {mode === 'photo' && (
          <div className="mt-4">
            {img ? (
              <>
                <canvas ref={canvasRef} onClick={onPhotoTap} className="block h-auto w-full cursor-crosshair rounded-2xl" role="img" aria-label={t('editor.photoTap')} />
                <p className="mt-2 text-sm text-muted">{t('editor.photoTap')}</p>
              </>
            ) : (
              <Button variant="secondary" onClick={() => fileRef.current?.click()}><ImagePlus className="size-5" aria-hidden /> {t('editor.addPhoto')}</Button>
            )}
          </div>
        )}
        <label className="mt-4 block">
          <span className="text-sm font-medium">{t('editor.colorName')}</span>
          <input value={colorName} onChange={(e) => setColorName(e.target.value)} className="mt-1 h-12 w-full rounded-2xl bg-card px-4 ring-1 ring-line outline-none focus:ring-2 focus:ring-ink" />
        </label>
      </fieldset>

      {/* Foto */}
      <fieldset className="mt-8">
        <legend className="text-lg font-semibold">{t('editor.photo')} <span className="text-sm font-normal text-muted">({t('common.optional')})</span></legend>
        <div className="mt-3 flex items-center gap-3">
          {photoUrl && <img src={photoUrl} alt="" className="size-20 rounded-2xl object-cover" />}
          <Button variant="secondary" onClick={() => fileRef.current?.click()}><ImagePlus className="size-5" aria-hidden /> {t('editor.addPhoto')}</Button>
          {photo && <Button variant="ghost" onClick={() => { setPhoto(undefined); setImg(null); }}>{t('editor.removePhoto')}</Button>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
      </fieldset>

      {/* Details */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">{t('editor.name')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('editor.namePlaceholder')} className="mt-1 h-12 w-full rounded-2xl bg-card px-4 ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-ink" />
        </label>
        <label className="block">
          <span className="text-sm font-medium">{t('editor.material')}</span>
          <input value={material} onChange={(e) => setMaterial(e.target.value)} placeholder={t('editor.materialPlaceholder')} className="mt-1 h-12 w-full rounded-2xl bg-card px-4 ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-ink" />
        </label>
      </div>
      <fieldset className="mt-6">
        <legend className="text-sm font-medium">{t('editor.wearSeasons')}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {WEAR.map((w) => <Chip key={w} active={wear.includes(w)} onClick={() => setWear((x) => (x.includes(w) ? x.filter((y) => y !== w) : [...x, w]))}>{t(`wearSeasons.${w}`)}</Chip>)}
        </div>
      </fieldset>

      <div className="mt-10 flex gap-3">
        {id && (
          <Button variant="secondary" aria-label={t('common.delete')} onClick={async () => { if (confirm(t('editor.deleteConfirm'))) { await deleteItem(id); nav('/schrank'); } }}>
            <Trash2 className="size-5" aria-hidden />
          </Button>
        )}
        <Button size="lg" className="flex-1" onClick={save}>{t('common.save')}</Button>
      </div>
    </Page>
  );
}
