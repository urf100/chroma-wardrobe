/** Lese- und Schreibfunktionen plus React-Hooks für die lokalen Daten. */
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_PROFILE, type Profile, type SavedEntry } from './db';
import type { WardrobeItem } from '@/domain/wardrobe';

export async function getProfile(): Promise<Profile> {
  const row = await db.kv.get('profile');
  return { ...DEFAULT_PROFILE, ...((row?.value as Partial<Profile>) ?? {}) };
}

export async function updateProfile(patch: Partial<Profile>): Promise<Profile> {
  const next = { ...(await getProfile()), ...patch };
  await db.kv.put({ key: 'profile', value: next });
  return next;
}

/** undefined = lädt noch. */
export function useProfile(): Profile | undefined {
  return useLiveQuery(getProfile, []);
}

export function useItems(): WardrobeItem[] | undefined {
  return useLiveQuery(() => db.items.orderBy('createdAt').reverse().toArray(), []);
}

export const saveItem = (item: WardrobeItem) => db.items.put(item);
export const deleteItem = (id: string) => db.items.delete(id);

export function useSaved(kind?: SavedEntry['kind']): SavedEntry[] | undefined {
  return useLiveQuery(
    () => (kind ? db.saved.where('kind').equals(kind).reverse().sortBy('createdAt') : db.saved.orderBy('createdAt').reverse().toArray()),
    [kind],
  );
}

export function useIsSaved(id: string): boolean {
  return !!useLiveQuery(() => db.saved.get(id), [id]);
}

export async function toggleSaved(entry: Omit<SavedEntry, 'createdAt'>): Promise<boolean> {
  const exists = await db.saved.get(entry.id);
  if (exists) {
    await db.saved.delete(entry.id);
    return false;
  }
  await db.saved.put({ ...entry, createdAt: Date.now() });
  return true;
}

export function useSelfiePhoto(): Blob | null | undefined {
  return useLiveQuery(async () => (await db.photos.get('selfie'))?.blob ?? null, []);
}

export const saveSelfiePhoto = (blob: Blob) => db.photos.put({ id: 'selfie', blob });
export const deleteSelfiePhoto = () => db.photos.delete('selfie');

export async function resetAll() {
  await Promise.all([db.kv.clear(), db.items.clear(), db.saved.clear(), db.photos.clear()]);
}
