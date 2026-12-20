/**
 * Einkaufsmodus: Kamera auf ein Kleidungsstück halten → sofortige Bewertung.
 * Das Kamerabild wird nur lokal ausgewertet und nirgends gespeichert.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Camera, Pause, Play, ImageUp } from 'lucide-react';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { Button, ButtonLink, FitBadge, IconButton, cx } from '@/components/ui';
import { paletteFit, type PaletteFit } from '@/domain/color';
import { sampleCircle } from '@/domain/face/sampling';
import { loadImage } from '@/lib/image';

export default function ShoppingMode() {
  const { season } = useApp();
  const nav = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const work = useRef<HTMLCanvasElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [running, setRunning] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [error, setError] = useState('');
  const [hex, setHex] = useState<string | null>(null);
  const [fit, setFit] = useState<PaletteFit | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const stop = () => {
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    setRunning(false);
  };
  useEffect(() => stop, []);

  const start = async () => {
    setError('');
    setPhotoUrl(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play();
      }
      setRunning(true);
      setFrozen(false);
    } catch {
      setError(t('scan.noCamera'));
    }
  };

  const measure = (src: CanvasImageSource, w: number, h: number) => {
    if (!season) return;
    const size = 160;
    const c = (work.current ??= document.createElement('canvas'));
    c.width = size; c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    const crop = Math.min(w, h) * 0.18;
    ctx.drawImage(src, w / 2 - crop / 2, h / 2 - crop / 2, crop, crop, 0, 0, size, size);
    const s = sampleCircle(ctx.getImageData(0, 0, size, size), { x: size / 2, y: size / 2 }, size / 2 - 2, { trimHigh: 0.2, trimLow: 0.2 });
    if (s) { setHex(s.hex); setFit(paletteFit(s.hex, season.palette)); }
  };

  useEffect(() => {
    if (!running || frozen) return;
    const id = setInterval(() => {
      const v = video.current;
      if (v && v.videoWidth) measure(v, v.videoWidth, v.videoHeight);
    }, 350);
    return () => clearInterval(id);
  }, [running, frozen, season]); // eslint-disable-line react-hooks/exhaustive-deps

  const onFile = async (f?: File) => {
    if (!f) return;
    stop();
    const img = await loadImage(f, 1000);
    setPhotoUrl(img.canvas.toDataURL('image/jpeg', 0.8));
    measure(img.canvas, img.width, img.height);
  };

  if (!season) {
    return (
      <main id="main" className="grid min-h-dvh place-items-center px-6 text-center">
        <div><p className="font-display text-2xl">{t('scan.needType')}</p><ButtonLink to="/test" className="mt-4">{t('onboarding.startTest')}</ButtonLink></div>
      </main>
    );
  }

  const active = running || photoUrl;
  return (
    <main id="main" className="relative min-h-dvh bg-ink text-white">
      <div className="absolute inset-0 overflow-hidden">
        <video ref={video} playsInline muted className={cx('size-full object-cover', !running && 'hidden')} />
        {photoUrl && <img src={photoUrl} alt="" className="size-full object-cover" />}
      </div>
      <div className="relative flex min-h-dvh flex-col px-5 pt-[max(env(safe-area-inset-top),0.75rem)] safe-bottom">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-medium drop-shadow">{t('scan.title')}</h1>
          <IconButton label={t('nav.close')} className="bg-black/30 text-white backdrop-blur hover:bg-black/40" onClick={() => { stop(); nav(-1); }}><X className="size-5" /></IconButton>
        </div>

        {active ? (
          <div className="pointer-events-none absolute left-1/2 top-[42%] size-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]" aria-hidden />
        ) : (
          <div className="my-auto max-w-sm">
            <p className="text-lg leading-relaxed text-white/85">{t('scan.intro')}</p>
            {error && <p role="alert" className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-sm">{error}</p>}
          </div>
        )}

        <div className="mt-auto">
          {hex && fit && (
            <div className="mb-4 rounded-card bg-card p-4 text-ink shadow-float animate-rise" aria-live="polite">
              <div className="flex items-center gap-4">
                <span className="size-16 shrink-0 rounded-2xl ring-1 ring-inset ring-black/10" style={{ background: hex }} />
                <div className="min-w-0 flex-1">
                  <FitBadge rating={fit.rating} />
                  <p className="mt-1 truncate font-semibold">{t('fit.closest', { name: fit.closest.name })}</p>
                  <p className="font-mono text-xs text-muted">{hex} · ΔE {fit.distance.toFixed(1)}</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-muted">{t(`fit.${fit.rating}_long`)}</p>
            </div>
          )}
          {active && <p className="mb-3 text-center text-sm text-white/80">{running ? t('scan.aim') : ''}</p>}
          <div className="grid gap-2">
            {running ? (
              <div className="flex gap-2">
                <Button size="lg" variant="secondary" className="flex-1" onClick={() => setFrozen(!frozen)}>
                  {frozen ? <Play className="size-5" aria-hidden /> : <Pause className="size-5" aria-hidden />} {frozen ? t('scan.unfreeze') : t('scan.freeze')}
                </Button>
                <Button size="lg" variant="ghost" className="text-white hover:bg-white/10" onClick={stop}>{t('scan.stop')}</Button>
              </div>
            ) : (
              <Button size="lg" variant="secondary" onClick={start}><Camera className="size-5" aria-hidden /> {t('scan.start')}</Button>
            )}
            <Button variant="ghost" className="text-white hover:bg-white/10" onClick={() => fileRef.current?.click()}><ImageUp className="size-4" aria-hidden /> {t('scan.upload')}</Button>
          </div>
          <p className="mt-3 text-center text-xs text-white/60">{t('scan.lightTip')}</p>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onFile(e.target.files?.[0])} />
    </main>
  );
}
