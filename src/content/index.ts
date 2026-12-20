/**
 * Lädt alle Inhalte aus /content. Die Dateien werden beim Bauen eingebunden;
 * ihre Gültigkeit prüft src/content/content.test.ts.
 */
import quizJson from '../../content/quiz.json';
import productsJson from '../../content/products.json';
import brandsJson from '../../content/brands.json';
import looksJson from '../../content/looks.json';
import type { Brand, Look, Product, Quiz, Season, SeasonId } from './schemas';
import { seasonIds } from './constants';

const seasonModules = import.meta.glob<Season>('../../content/seasons/*.json', { eager: true, import: 'default' });

/** Alle 12 Farbtypen in fester Reihenfolge (Frühling → Winter). */
export const SEASONS: Season[] = seasonIds.map((id) => {
  const s = Object.values(seasonModules).find((m) => m.id === id);
  if (!s) throw new Error(`Farbtyp fehlt: content/seasons/${id}.json`);
  return s;
});

export const SEASON_BY_ID = Object.fromEntries(SEASONS.map((s) => [s.id, s])) as Record<SeasonId, Season>;
export const getSeason = (id: string | null | undefined): Season | undefined =>
  id ? SEASON_BY_ID[id as SeasonId] : undefined;
export const isSeasonId = (v: unknown): v is SeasonId => typeof v === 'string' && (seasonIds as readonly string[]).includes(v);

export const QUIZ = quizJson as Quiz;
export const PRODUCTS = (productsJson as { products: Product[] }).products;
export const BRANDS = (brandsJson as { brands: Brand[] }).brands;
export const LOOKS = (looksJson as { looks: Look[] }).looks;

export type * from './schemas';
export { dimensionKeys, seasonIds } from './constants';
