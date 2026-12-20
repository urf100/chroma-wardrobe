/**
 * Zeichnet den Farbpass als Bild im Story-Format (1080 × 1920 px).
 * Keine Fotos, keine persönlichen Daten – nur Typ und Palette.
 */
import type { Season } from '@/content/schemas';
import { readableOn } from '@/domain/color';
import { t } from '@/i18n';

export const PASS_W = 1080;
export const PASS_H = 1920;

export async function drawPassCard(canvas: HTMLCanvasElement, s: Season, url: string) {
  canvas.width = PASS_W;
  canvas.height = PASS_H;
  const ctx = canvas.getContext('2d')!;
  await Promise.all([
    document.fonts.load('500 120px "Fraunces Variable"'),
    document.fonts.load('600 40px "Inter Variable"'),
  ]).catch(() => undefined);

  // Hintergrund: weicher Verlauf aus Palettenfarben
  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(0, 0, PASS_W, PASS_H);
  const blobs = [s.palette.accents[0], s.palette.accents[2] ?? s.palette.accents[1], s.palette.core[4], s.palette.accents[4] ?? s.palette.core[8]];
  const pos = [[150, 180], [930, 260], [200, 700], [950, 760]];
  ctx.filter = 'blur(120px)';
  blobs.forEach((b, i) => {
    ctx.fillStyle = b.hex;
    ctx.beginPath();
    ctx.arc(pos[i][0], pos[i][1], 380, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.filter = 'none';
  const fade = ctx.createLinearGradient(0, 600, 0, 1100);
  fade.addColorStop(0, 'rgba(250,247,242,0)');
  fade.addColorStop(1, 'rgba(250,247,242,1)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 600, PASS_W, 500);
  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(0, 1100, PASS_W, PASS_H - 1100);

  const ink = '#1A1714';
  ctx.fillStyle = ink;
  ctx.font = '600 38px "Inter Variable", system-ui, sans-serif';
  ctx.fillText(t('pass.cardTitle').toUpperCase(), 90, 210);
  ctx.font = '500 150px "Fraunces Variable", Georgia, serif';
  const words = s.name.split(' ');
  ctx.fillText(words[0], 84, 380);
  ctx.fillText(words.slice(1).join(' '), 84, 530);
  ctx.font = '400 46px "Inter Variable", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(26,23,20,0.8)';
  ctx.fillText(s.tagline, 90, 620);

  // Palette: 5 × 4 Farbfelder mit Name und Hex
  const cols = 4, size = 210, gap = 30, x0 = 90, y0 = 760;
  const list = [...s.palette.core].slice(0, 20);
  list.forEach((c, i) => {
    const x = x0 + (i % cols) * (size + gap);
    const y = y0 + Math.floor(i / cols) * (size + 86);
    ctx.fillStyle = c.hex;
    roundRect(ctx, x, y, size, size, 36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.06)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = '600 25px "Inter Variable", system-ui, sans-serif';
    ctx.fillText(truncate(ctx, c.name, size), x, y + size + 36);
    ctx.fillStyle = 'rgba(26,23,20,0.6)';
    ctx.font = '500 21px ui-monospace, Menlo, monospace';
    ctx.fillText(c.hex, x, y + size + 64);
  });

  // Metalle & Fußzeile
  const metalY = 1770;
  ctx.fillStyle = ink;
  ctx.font = '600 30px "Inter Variable", system-ui, sans-serif';
  ctx.fillText(s.metals.best.map((m) => t(`metals.${m}`)).join(' · '), 90, metalY);
  ctx.fillStyle = 'rgba(26,23,20,0.55)';
  ctx.font = '500 26px "Inter Variable", system-ui, sans-serif';
  ctx.fillText(`${t('pass.cardFooter')} · ${url.replace(/^https?:\/\//, '')}`, 90, metalY + 60);
  // Akzentpunkt
  const acc = s.palette.accents[0].hex;
  ctx.fillStyle = acc;
  ctx.beginPath();
  ctx.arc(PASS_W - 130, metalY - 10, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = readableOn(acc);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncate(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s + '…';
}

export function shareUrl(seasonId: string) {
  const base = window.location.origin + window.location.pathname;
  return `${base}?typ=${seasonId}`;
}
