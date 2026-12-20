/**
 * Selfie-Analyse
 * 1. Hinweise (Licht, kein Make-up, keine Filter, Haare sichtbar)
 * 2. Foto aufnehmen oder auswählen – es bleibt auf dem Gerät
 * 3. Gesichtspunkte erkennen, Farbproben nehmen (Wangen/Stirn, Iris, über der Stirn)
 * 4. Optional Weißabgleich über ein weißes Blatt Papier
 * 5. Erkannte Farben anzeigen und korrigieren lassen
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ImageUp, Sun, Sparkles, Ban, ScanFace, ShieldCheck, Pipette, X } from 'lucide-react';
import { QUIZ } from '@/content';
import { t, tx } from '@/i18n';
import { Button, Card, IconButton, Note, Page, PageHeader, cx } from '@/components/ui';
import { detectFace } from '@/lib/face';
import { canvasToBlob, eventToImagePoint, loadImage, type LoadedImage } from '@/lib/image';
import { regionsFromLandmarks, sampleFace, type SampleRegion } from '@/domain/face/landmarks';
import { applyWhiteBalance, sampleCircle, whiteBalanceFrom, type Sample, type WhiteBalance } from '@/domain/face/sampling';
import { normalizeHex } from '@/domain/color';
import { saveSelfiePhoto, updateProfile } from '@/data/store';
import { setSessionSelfie } from '@/lib/session';

type Part = 'skin' | 'eyes' | 'hair';
type Phase = 'tips' | 'working' | 'review' | 'error';
type PickTarget = Part | 'wb' | null;

interface PartState { sample: Sample | null; manual: string | null }

const TIP_ICONS = [Sun, Ban, Sparkles, ScanFace];
const PARTS: Part[] = ['skin', 'eyes', 'hair'];
const PRESET_QUESTION: Record<Part, string> = { skin: 'skin', eyes: 'eyes', hair: 'hair' };

export default function Selfie() {
  const nav = useNavigate();
  const [phase, setPhase] = useState<Phase>('tips');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [regions, setRegions] = useState<SampleRegion[]>([]);
  const [parts, setParts] = useState<Record<Part, PartState>>({ skin: { sample: null, manual: null }, eyes: { sample: null, manual: null }, hair: { sample: null, manual: null } });
  const [wb, setWb] = useState<WhiteBalance | null>(null);
  const [wbPoint, setWbPoint] = useState<{ x: number; y: number } | null>(null);
  const [pick, setPick] = useState<PickTarget>(null);
  const [editing, setEditing] = useState<Part | null>(null);
  const [keepPhoto, setKeepPhoto] = useState(true);
  const [lowQuality, setLowQuality] = useState(false);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!img || !canvasRef.current) return;
    const c = canvasRef.current;
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d')!.drawImage(img.canvas, 0, 0);
  }, [img, phase]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setPhase('working');
    setStatus(t('selfie.loadingModel'));
    try {
      const loaded = await loadImage(file, 1280);
      setImg(loaded);
      setStatus(t('selfie.analyzing'));
      const lm = await detectFace(loaded.canvas);
      if (!lm) {
        setError(t('selfie.noFace'));
        setPhase('error');
        return;
      }
      const regs = regionsFromLandmarks(lm, loaded.width, loaded.height);
      const s = sampleFace(loaded.data, regs);
      setRegions(regs);
      setParts({ skin: { sample: s.skin, manual: null }, eyes: { sample: s.eyes, manual: null }, hair: { sample: s.hair, manual: null } });
      setLowQuality([s.skin, s.hair].some((x) => x && x.clipped > 0.25));
      setWb(null);
      setWbPoint(null);
      setPhase('review');
    } catch (e) {
      console.error(e);
      setError(t('selfie.error'));
      setPhase('error');
    }
  };

  const colorOf = (p: Part): string | null => {
    const st = parts[p];
    if (st.manual) return st.manual;
    return st.sample ? applyWhiteBalance(st.sample, wb) : null;
  };

  const onPhotoTap = (e: React.MouseEvent<HTMLElement>) => {
    if (!img || !pick) return;
    const pt = eventToImagePoint(e, img.width, img.height);
    const r = Math.max(4, img.width * 0.015);
    const s = sampleCircle(img.data, pt, r, { trimHigh: 0.15, trimLow: 0.15 });
    if (!s) return;
    if (pick === 'wb') {
      setWb(whiteBalanceFrom(s));
      setWbPoint(pt);
    } else {
      setParts((prev) => ({ ...prev, [pick]: { sample: s, manual: null } }));
      setEditing(null);
    }
    setPick(null);
  };

  const finish = async () => {
    const skin = colorOf('skin');
    if (!skin) return;
    await updateProfile({ selfie: { skin, eyes: colorOf('eyes'), hair: colorOf('hair'), whiteBalanced: !!wb } });
    if (img) {
      const blob = await canvasToBlob(img.canvas, 'image/jpeg', 0.85);
      setSessionSelfie(blob);
      if (keepPhoto) await saveSelfiePhoto(blob);
    }
    nav('/test/quiz');
  };

  const fileInputs = (
    <>
      <input ref={cameraInput} type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onFile(e.target.files?.[0])} />
    </>
  );

  if (phase === 'tips' || phase === 'error') {
    const tips = tx<{ title: string; text: string }[]>('selfie.tips');
    return (
      <Page>
        <PageHeader back title={t('selfie.title')} />
        {phase === 'error' && <p role="alert" className="mb-6 rounded-2xl bg-bad-soft px-4 py-3 text-[15px] text-bad">{error}</p>}
        <h2 className="text-2xl font-medium">{t('selfie.tipsTitle')}</h2>
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {tips.map((tip, i) => {
            const Icon = TIP_ICONS[i];
            return (
              <li key={i} className="rounded-card bg-card p-4 shadow-card">
                <Icon className="size-6" aria-hidden />
                <p className="mt-3 font-semibold">{tip.title}</p>
                <p className="mt-1 text-sm leading-snug text-muted">{tip.text}</p>
              </li>
            );
          })}
        </ul>
        <Note className="mt-4">{t('selfie.paperTip')}</Note>
        <p className="mt-4 flex gap-3 text-sm leading-relaxed text-muted">
          <ShieldCheck className="size-5 shrink-0 text-good" aria-hidden />
          {t('app.privacy')}
        </p>
        <div className="mt-8 grid gap-3">
          <Button size="lg" onClick={() => cameraInput.current?.click()}><Camera className="size-5" aria-hidden /> {t('selfie.takePhoto')}</Button>
          <Button size="lg" variant="secondary" onClick={() => fileInput.current?.click()}><ImageUp className="size-5" aria-hidden /> {t('selfie.choosePhoto')}</Button>
          <Button variant="ghost" onClick={() => nav('/test/quiz')}>{t('common.skip')}</Button>
        </div>
        {fileInputs}
      </Page>
    );
  }

  if (phase === 'working') {
    return (
      <main id="main" className="grid min-h-dvh place-items-center px-6 text-center" role="status" aria-live="polite">
        <div>
          <span className="mx-auto block size-12 animate-spin rounded-full border-[3px] border-line border-t-ink" aria-hidden />
          <p className="mt-6 max-w-xs text-[15px] text-muted">{status}</p>
        </div>
      </main>
    );
  }

  // Review
  const presets = (p: Part) => QUIZ.questions.find((q) => q.id === PRESET_QUESTION[p])?.answers.filter((a) => a.swatch).map((a) => ({ hex: a.swatch!, label: a.label })) ?? [];
  return (
    <Page>
      <PageHeader back title={t('selfie.detected')}>{t('selfie.detectedText')}</PageHeader>

      <div className="relative overflow-hidden rounded-card bg-ink shadow-card">
        <div className={cx('relative', pick && 'cursor-crosshair')} onClick={onPhotoTap}>
          <canvas ref={canvasRef} className="block h-auto w-full" role="img" aria-label={t('selfie.markers')} />
          {img && (
            <svg viewBox={`0 0 ${img.width} ${img.height}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
              {regions.map((r, i) => (
                <circle key={i} cx={r.center.x} cy={r.center.y} r={r.radius} fill="none" stroke="white" strokeWidth={Math.max(2, img.width / 300)} strokeDasharray={r.key === 'hair' ? '6 6' : undefined} opacity={0.9} />
              ))}
              {wbPoint && <circle cx={wbPoint.x} cy={wbPoint.y} r={img.width * 0.02} fill="none" stroke="#7CFFB2" strokeWidth={Math.max(3, img.width / 200)} />}
            </svg>
          )}
        </div>
        {pick && (
          <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2 rounded-full bg-black/70 py-1.5 pl-4 pr-1.5 text-sm text-white backdrop-blur" role="status">
            {pick === 'wb' ? t('selfie.whiteBalanceText') : t('selfie.pickTarget', { part: t(`selfie.${pick}`) })}
            <IconButton label={t('common.cancel')} className="size-9 text-white hover:bg-white/10" onClick={() => setPick(null)}><X className="size-4" /></IconButton>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">{t('selfie.markers')}</p>
      {lowQuality && <p className="mt-3 rounded-2xl bg-okay-soft px-4 py-3 text-sm text-okay">{t('selfie.lowQuality')}</p>}

      <div className="mt-5 grid grid-cols-3 gap-3">
        {PARTS.map((p) => {
          const hex = colorOf(p);
          return (
            <button key={p} onClick={() => setEditing(editing === p ? null : p)} aria-expanded={editing === p} className={cx('rounded-card bg-card p-3 text-left shadow-card transition', editing === p && 'ring-2 ring-ink')}>
              <span className="block aspect-square rounded-2xl ring-1 ring-inset ring-black/10" style={{ background: hex ?? '#eee' }} />
              <span className="mt-2 block text-sm font-semibold">{t(`selfie.${p}`)}</span>
              <span className="block font-mono text-[11px] text-muted">{hex ?? '—'}</span>
            </button>
          );
        })}
      </div>

      {editing && (
        <Card className="mt-3 p-4 animate-rise">
          <Button size="sm" variant="secondary" onClick={() => setPick(editing)}><Pipette className="size-4" aria-hidden /> {t('selfie.pickFromPhoto')}</Button>
          <p className="mt-4 text-sm font-medium">{t('selfie.presets')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {presets(editing).map((pr) => (
              <button
                key={pr.hex}
                onClick={() => { setParts((prev) => ({ ...prev, [editing]: { ...prev[editing], manual: pr.hex } })); setEditing(null); }}
                className="flex items-center gap-2 rounded-full bg-sand py-1 pl-1 pr-3 text-sm"
              >
                <span className="size-7 rounded-full ring-1 ring-inset ring-black/10" style={{ background: pr.hex }} aria-hidden />
                {pr.label}
              </button>
            ))}
          </div>
          <label className="mt-4 flex items-center gap-3 text-sm font-medium">
            {t('selfie.custom')}
            <input
              type="color"
              value={colorOf(editing) ?? '#cccccc'}
              onChange={(e) => { const hex = normalizeHex(e.target.value); if (hex) setParts((prev) => ({ ...prev, [editing]: { ...prev[editing], manual: hex } })); }}
              className="h-10 w-16 cursor-pointer rounded-xl border border-line bg-card"
            />
          </label>
        </Card>
      )}

      <Card className="mt-5 p-4">
        <p className="font-semibold">{t('selfie.whiteBalance')}</p>
        <p className="mt-1 text-sm text-muted">{t('selfie.paperTip')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {wb ? (
            <>
              <span className="inline-flex h-9 items-center rounded-full bg-good-soft px-4 text-sm font-semibold text-good">✓ {t('selfie.whiteBalanceOn')}</span>
              <Button size="sm" variant="ghost" onClick={() => { setWb(null); setWbPoint(null); }}>{t('selfie.whiteBalanceReset')}</Button>
            </>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setPick('wb')}><Pipette className="size-4" aria-hidden /> {t('selfie.whiteBalanceStart')}</Button>
          )}
        </div>
      </Card>

      <label className="mt-5 flex items-start gap-3 text-[15px]">
        <input type="checkbox" checked={keepPhoto} onChange={(e) => setKeepPhoto(e.target.checked)} className="mt-1 size-5 accent-[var(--color-ink)]" />
        <span>{t('selfie.keepPhoto')}</span>
      </label>

      <div className="mt-8 grid gap-3">
        <Button size="lg" onClick={finish} disabled={!colorOf('skin')}>{t('selfie.useResult')}</Button>
        <Button variant="ghost" onClick={() => cameraInput.current?.click()}><Camera className="size-4" aria-hidden /> {t('common.retry')}</Button>
      </div>
      {fileInputs}
    </Page>
  );
}
