import { useEffect, useRef, useState } from 'react';
import { Download, Share2, Link2, Check } from 'lucide-react';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { Button, ButtonLink, Note, Page, PageHeader } from '@/components/ui';
import { drawPassCard, shareUrl } from '@/lib/passcard';
import { canvasToBlob } from '@/lib/image';

export default function PassCard() {
  const { season } = useApp();
  const ref = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const link = season ? shareUrl(season.id) : '';

  useEffect(() => {
    if (season && ref.current) drawPassCard(ref.current, season, window.location.origin + window.location.pathname);
  }, [season]);

  if (!season) return <Page><PageHeader back title={t('pass.title')} /><ButtonLink to="/test">{t('onboarding.startTest')}</ButtonLink></Page>;

  const fileName = `farbpass-${season.id}.png`;
  const download = async () => {
    const blob = await canvasToBlob(ref.current!, 'image/png');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const share = async () => {
    const blob = await canvasToBlob(ref.current!, 'image/png');
    const file = new File([blob], fileName, { type: 'image/png' });
    const data = { title: t('pass.title'), text: t('pass.shareText', { name: season.name }), url: link };
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ ...data, files: [file] }).catch(() => undefined);
    else if (navigator.share) await navigator.share(data).catch(() => undefined);
    else download();
  };
  const copy = async () => {
    await navigator.clipboard?.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Page>
      <PageHeader back title={t('pass.title')}>{t('pass.intro')}</PageHeader>
      <div className="mx-auto max-w-xs overflow-hidden rounded-[1.6rem] shadow-float">
        <canvas ref={ref} className="block h-auto w-full" role="img" aria-label={`${t('pass.cardTitle')}: ${season.name}. ${season.palette.core.slice(0, 20).map((c) => c.name).join(', ')}`} />
      </div>
      <div className="mt-6 grid gap-3">
        <Button size="lg" onClick={share}><Share2 className="size-5" aria-hidden /> {t('pass.share')}</Button>
        <Button size="lg" variant="secondary" onClick={download}><Download className="size-5" aria-hidden /> {t('pass.download')}</Button>
        <Button variant="ghost" onClick={copy}>{copied ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />} {copied ? t('common.copied') : t('pass.copyLink')}</Button>
      </div>
      <Note className="mt-6">{t('pass.linkInfo')}</Note>
    </Page>
  );
}
