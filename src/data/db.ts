/**
 * Lokale Datenbank (IndexedDB über Dexie). Nichts verlässt das Gerät.
 */
import Dexie, { type Table } from 'dexie';
import type { Gender, SeasonId } from '@/content/schemas';
import type { QuizAnswers } from '@/domain/typing/scoring';
import type { WardrobeItem } from '@/domain/wardrobe';

export interface SelfieColors {
  skin: string;
  eyes: string | null;
  hair: string | null;
  whiteBalanced: boolean;
}

export interface Profile {
  /** Aktueller Farbtyp (aus dem Test oder selbst gewählt). */
  seasonId: SeasonId | null;
  source: 'quiz' | 'manual' | 'shared' | null;
  gender: Gender | 'all';
  onboarded: boolean;
  answers: QuizAnswers;
  selfie: SelfieColors | null;
  testedAt: number | null;
}

export const DEFAULT_PROFILE: Profile = {
  seasonId: null,
  source: null,
  gender: 'all',
  onboarded: false,
  answers: {},
  selfie: null,
  testedAt: null,
};

export interface SavedEntry {
  id: string; // z. B. "look:warm-autumn-men-casual", "product:uq-…", "outfit:i1+i2"
  kind: 'look' | 'product' | 'outfit';
  /** Für Outfits aus dem Schrank: die IDs der Teile. */
  itemIds?: string[];
  missing?: { category: string; hex: string; name: string } | null;
  createdAt: number;
}

export interface KV { key: string; value: unknown }
export interface PhotoEntry { id: string; blob: Blob }

class FarbtypDB extends Dexie {
  kv!: Table<KV, string>;
  items!: Table<WardrobeItem, string>;
  saved!: Table<SavedEntry, string>;
  photos!: Table<PhotoEntry, string>;

  constructor() {
    super('farbtyp');
    this.version(1).stores({
      kv: 'key',
      items: 'id, category, createdAt',
      saved: 'id, kind, createdAt',
      photos: 'id',
    });
  }
}

export const db = new FarbtypDB();

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
