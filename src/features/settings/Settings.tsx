import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Upload, Trash2, ShieldCheck, Smartphone, BookOpen, RotateCcw, ImageOff, Sparkles } from 'lucide-react';
import type { Gender } from '@/content/schemas';
import { t } from '@/i18n';
import { useApp } from '@/app/context';
import { Button, ButtonLink, Card, Note, Page, PageHeader, Section, Segmented } from '@/components/ui';
import { deleteSelfiePhoto, resetAll, updateProfile, useSelfiePhoto } from '@/data/store';
import { createBackup, downloadJson, parseBackup, restoreBackup } from '@/data/backup';


export default function Settings() {
  const { profile, season } = useApp();
  const selfie = useSelfiePhoto();
  const nav = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const exportBackup = async () => {
    const b = await createBackup();
    downloadJson(b, `farbtyp-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };
  const importBackup = async (f?: File) => {
    if (!f) return;
    try {
      const data = parseBackup(JSON.parse(await f.text()));
      if (!confirm(t('settings.importConfirm'))) return;
      const n = await restoreBackup(data);
      setMsg({ ok: true, text: t('settings.importOk', { n }) });
    } catch {
      setMsg({ ok: false, text: t('settings.importError') });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Page>
      <PageHeader back title={t('settings.title')} />

      <Section title={t('settings.profile')} className="mt-2">
        <Card className="p-5">
          <p className="text-sm font-semibold">{t('gender.label')}</p>
          <Segmented<Gender | 'all'>
            label={t('gender.label')}
            value={profile.gender}
            onChange={(g) => updateProfile({ gender: g })}
            className="mt-3"
            options={[{ value: 'women', label: t('gender.women') }, { value: 'men', label: t('gender.men') }, { value: 'all', label: t('gender.all') }]}
          />
          <div className="mt-5 flex flex-wrap gap-2">
            <ButtonLink to="/typ/alle" variant="secondary" size="sm">{season ? `${t('type.change')} (${season.name})` : t('type.chooseTitle')}</ButtonLink>
            <ButtonLink to="/test" variant="secondary" size="sm"><Sparkles className="size-4" aria-hidden /> {t('type.redo')}</ButtonLink>
          </div>
        </Card>
      </Section>

      <Section title={t('settings.data')}>
        <Card className="divide-y divide-line">
          <div className="p-5">
            <Button variant="secondary" onClick={exportBackup}><Download className="size-4" aria-hidden /> {t('settings.backupExport')}</Button>
            <p className="mt-2 text-sm text-muted">{t('settings.backupExportText')}</p>
          </div>
          <div className="p-5">
            <Button variant="secondary" onClick={() => fileRef.current?.click()}><Upload className="size-4" aria-hidden /> {t('settings.backupImport')}</Button>
            <p className="mt-2 text-sm text-muted">{t('settings.backupImportText')}</p>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => importBackup(e.target.files?.[0])} />
            {msg && <p role="status" className={msg.ok ? 'mt-3 text-sm font-semibold text-good' : 'mt-3 text-sm font-semibold text-bad'}>{msg.text}</p>}
          </div>
          {selfie && (
            <div className="p-5">
              <Button variant="secondary" onClick={() => deleteSelfiePhoto()}><ImageOff className="size-4" aria-hidden /> {t('settings.deleteSelfie')}</Button>
            </div>
          )}
          <div className="p-5">
            <Button variant="ghost" className="text-bad" onClick={async () => { if (confirm(t('settings.resetConfirm'))) { await resetAll(); nav('/start'); } }}>
              <Trash2 className="size-4" aria-hidden /> {t('settings.reset')}
            </Button>
          </div>
        </Card>
      </Section>

      <Section title={t('settings.about')}>
        <Card className="divide-y divide-line">
          <p className="flex gap-3 p-5 text-[15px] leading-relaxed"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />{t('settings.aboutText')} {t('app.privacy')}</p>
          <p className="flex gap-3 p-5 text-[15px] leading-relaxed"><Smartphone className="mt-0.5 size-5 shrink-0" aria-hidden /><span><strong>{t('settings.install')}.</strong> {t('settings.installText')}</span></p>
          <div className="flex flex-wrap gap-2 p-5">
            <ButtonLink to="/lernen" variant="secondary" size="sm"><BookOpen className="size-4" aria-hidden /> {t('learn.title')}</ButtonLink>
            <Button variant="secondary" size="sm" onClick={async () => { await updateProfile({ onboarded: false }); nav('/start'); }}><RotateCcw className="size-4" aria-hidden /> {t('settings.replayOnboarding')}</Button>
          </div>
        </Card>
      </Section>
      <Note className="mt-8">{t('app.disclaimer')}</Note>
      <p className="mt-6 text-center text-xs text-muted">{t('settings.version', { v: __APP_VERSION__ })}</p>
    </Page>
  );
}
