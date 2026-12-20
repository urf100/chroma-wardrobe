/**
 * Backup als JSON-Datei (z. B. für einen Gerätewechsel).
 * Enthält Profil, Kleiderschrank (inkl. Fotos als Data-URL) und Gemerktes.
 * Selfies werden bewusst NICHT exportiert.
 */
import { z } from 'zod';
import { db, DEFAULT_PROFILE, type Profile } from './db';
import { categorySchema, garmentTypeSchema, genderSchema, hexSchema, seasonIdSchema } from '@/content/schemas';
import type { WardrobeItem } from '@/domain/wardrobe';

export const BACKUP_VERSION = 1;

const itemSchema = z.object({
  id: z.string(),
  type: garmentTypeSchema,
  category: categorySchema,
  hex: hexSchema,
  colorName: z.string(),
  name: z.string().optional(),
  material: z.string().optional(),
  wearSeasons: z.array(z.enum(['spring', 'summer', 'autumn', 'winter'])).optional(),
  favorite: z.boolean().optional(),
  createdAt: z.number(),
  photo: z.string().startsWith('data:image/').optional(),
});

export const backupSchema = z.object({
  app: z.literal('farbtyp'),
  version: z.number().int().max(BACKUP_VERSION),
  exportedAt: z.string(),
  profile: z.object({
    seasonId: seasonIdSchema.nullable(),
    source: z.enum(['quiz', 'manual', 'shared']).nullable(),
    gender: z.union([genderSchema, z.literal('all')]),
    onboarded: z.boolean(),
    answers: z.record(z.string(), z.string()),
    selfie: z.object({ skin: hexSchema, eyes: hexSchema.nullable(), hair: hexSchema.nullable(), whiteBalanced: z.boolean() }).nullable(),
    testedAt: z.number().nullable(),
  }),
  items: z.array(itemSchema),
  saved: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['look', 'product', 'outfit']),
      itemIds: z.array(z.string()).optional(),
      missing: z.object({ category: z.string(), hex: z.string(), name: z.string() }).nullable().optional(),
      createdAt: z.number(),
    }),
  ),
});
export type Backup = z.infer<typeof backupSchema>;

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

const dataUrlToBlob = async (url: string) => (await fetch(url)).blob();

export async function createBackup(): Promise<Backup> {
  const profile = { ...DEFAULT_PROFILE, ...(((await db.kv.get('profile'))?.value as Profile) ?? {}) };
  const items = await db.items.toArray();
  return {
    app: 'farbtyp',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    profile,
    items: await Promise.all(
      items.map(async ({ photo, ...rest }) => ({ ...rest, ...(photo ? { photo: await blobToDataUrl(photo) } : {}) })),
    ),
    saved: await db.saved.toArray(),
  };
}

export function parseBackup(json: unknown): Backup {
  return backupSchema.parse(json);
}

export async function restoreBackup(b: Backup): Promise<number> {
  const items: WardrobeItem[] = await Promise.all(
    b.items.map(async ({ photo, ...rest }) => ({ ...rest, ...(photo ? { photo: await dataUrlToBlob(photo) } : {}) })),
  );
  await db.transaction('rw', db.kv, db.items, db.saved, async () => {
    await Promise.all([db.kv.clear(), db.items.clear(), db.saved.clear()]);
    await db.kv.put({ key: 'profile', value: b.profile });
    await db.items.bulkPut(items);
    await db.saved.bulkPut(b.saved);
  });
  return items.length;
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
