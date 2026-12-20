/**
 * Flache Kleidungs-Silhouetten, eingefärbt in der echten Farbe.
 * Eine dünne, dunklere Kontur hält auch sehr helle Farben sichtbar.
 */
import type { GarmentType } from '@/content/schemas';
import { oklch, oklchToHex } from '@/domain/color';

const SHORT_SLEEVE = 'M22 8 13 11 4 20l6 8 6-4v34h32V24l6 4 6-8-9-9-9-3c-2 5-6 7-10 7s-8-2-10-7Z';
const LONG_SLEEVE = 'M22 8 12 12 7 22 4 55l8 1 4-26v28h32V30l4 26 8-1-3-33-5-10-10-4c-2 5-6 7-10 7s-8-2-10-7Z';

type Shape = { body: string; details?: string[] };
const SHAPES: Record<GarmentType, Shape> = {
  't-shirt': { body: SHORT_SLEEVE },
  polo: { body: SHORT_SLEEVE, details: ['M24 9l8 9 8-9', 'M32 18v9'] },
  shirt: { body: LONG_SLEEVE, details: ['M22 8l10 11 10-11', 'M32 19v39', 'M30 26h.1M30 34h.1M30 42h.1M30 50h.1'] },
  blouse: { body: LONG_SLEEVE, details: ['M23 8.5 32 22l9-13.5'] },
  sweater: { body: LONG_SLEEVE, details: ['M16 53h32', 'M5 50l7.5 1M59 50l-7.5 1', 'M24 9.5c2 4 5 5.5 8 5.5s6-1.5 8-5.5'] },
  hoodie: { body: LONG_SLEEVE, details: ['M22 8c0-6 4-8 10-8s10 2 10 8', 'M22 42h20v8H22z', 'M29 15v8M35 15v8'] },
  cardigan: { body: LONG_SLEEVE, details: ['M22 8l10 22 10-22', 'M32 30v28', 'M34 36h.1M34 44h.1M34 52h.1'] },
  pants: { body: 'M17 6h30l4 54H37l-5-34-5 34H13Z', details: ['M17 11h30', 'M32 11v12'] },
  chinos: { body: 'M17 6h30l4 54H37l-5-34-5 34H13Z', details: ['M17 11h30', 'M21 11c2 5 5 6 8 6M43 11c-2 5-5 6-8 6'] },
  jeans: { body: 'M17 6h30l4 54H37l-5-34-5 34H13Z', details: ['M17 11h30', 'M20 11c1 6 4 8 9 8M44 11c-1 6-4 8-9 8', 'M32 11v13'] },
  shorts: { body: 'M15 12h34l4 30H37l-5-16-5 16H11Z', details: ['M15 17h34'] },
  skirt: { body: 'M21 10h22l10 46H11Z', details: ['M21 15h22'] },
  dress: { body: 'M24 4l-3 10 5 10-13 36h38L38 24l5-10-3-10h-4c-1 4-7 4-8 0Z', details: ['M22.5 24h19'] },
  jacket: { body: LONG_SLEEVE, details: ['M22 8l6 14v36', 'M42 8l-6 14v36', 'M18 40h8M38 40h8'] },
  coat: { body: 'M22 6 12 10 7 20 4 56l8 1 4-27v32h32V30l4 27 8-1-3-36-5-10-10-4-10 14Z', details: ['M22 6l10 14 10-14', 'M32 20v42', 'M29 30h.1M29 40h.1M29 50h.1'] },
  blazer: { body: LONG_SLEEVE, details: ['M22 8l5 10-4 4 9 14', 'M42 8l-5 10 4 4-9 14', 'M32 36v22', 'M30 44h.1'] },
  vest: { body: 'M22 8 16 12v46h32V12l-6-4c-2 5-6 9-10 9s-8-4-10-9Z', details: ['M32 17v41'] },
  sneakers: { body: 'M5 40c0-6 4-10 10-10h10c4 4 12 6 20 6 8 0 14 4 14 9v4H5Z', details: ['M5 45h54', 'M22 33l3 5M27 32l3 5'] },
  boots: { body: 'M19 8h16v28c8 2 17 4 19 10v6H19Z', details: ['M19 47h35', 'M19 14h16'] },
  shoes: { body: 'M4 44c4-8 16-10 26-8s20 0 28 4l2 6H4Z', details: ['M4 46h56'] },
  scarf: { body: 'M18 6h28v8c0 4-3 6-6 7l2 37h-9l-1-36-5 34h-8l5-35c-4-1-6-3-6-7Z' },
  beanie: { body: 'M14 40c0-18 8-28 18-28s18 10 18 28Z', details: ['M12 40h40v10H12z', 'M32 12V7'] },
  cap: { body: 'M12 38c0-14 9-22 20-22s20 8 20 22Z', details: ['M32 38h26c-2 6-10 7-16 4', 'M32 16v22'] },
  bag: { body: 'M13 24h38l4 34H9Z', details: ['M22 24c0-14 20-14 20 0'] },
  belt: { body: 'M4 28h56v10H4Z', details: ['M40 25h10v16H40z', 'M45 33h-8'] },
};

export function GarmentIcon({ type, hex, className = '', title }: { type: GarmentType; hex: string; className?: string; title?: string }) {
  const shape = SHAPES[type] ?? SHAPES['t-shirt'];
  const c = oklch(hex);
  const stroke = oklchToHex({ l: Math.max(0, c.l - (c.l > 0.85 ? 0.22 : 0.14)), c: c.c * 0.9, h: c.h });
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d={shape.body} fill={hex} stroke={stroke} strokeWidth={1.6} strokeLinejoin="round" />
      {shape.details?.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={stroke} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
      ))}
    </svg>
  );
}
