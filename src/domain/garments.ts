/** Kleidungsarten und ihre Oberkategorien. Beschriftungen stehen in i18n/de.json. */
import type { Category, GarmentType } from '@/content/schemas';

export const CATEGORIES: Category[] = ['top', 'bottom', 'dress', 'jacket', 'shoes', 'accessory'];

export const TYPE_CATEGORY: Record<GarmentType, Category> = {
  't-shirt': 'top', shirt: 'top', blouse: 'top', polo: 'top', sweater: 'top', hoodie: 'top', cardigan: 'top',
  pants: 'bottom', jeans: 'bottom', chinos: 'bottom', shorts: 'bottom', skirt: 'bottom',
  dress: 'dress',
  jacket: 'jacket', coat: 'jacket', blazer: 'jacket', vest: 'jacket',
  sneakers: 'shoes', boots: 'shoes', shoes: 'shoes',
  scarf: 'accessory', beanie: 'accessory', cap: 'accessory', bag: 'accessory', belt: 'accessory',
};

export const TYPES_BY_CATEGORY: Record<Category, GarmentType[]> = Object.entries(TYPE_CATEGORY).reduce(
  (acc, [t, c]) => ((acc[c] ??= []).push(t as GarmentType), acc),
  {} as Record<Category, GarmentType[]>,
);

/** Welche Teile sitzen nah am Gesicht? (Dort wirkt die Farbe am stärksten.) */
export const NEAR_FACE: Category[] = ['top', 'dress', 'jacket'];
export const isNearFace = (t: GarmentType) => NEAR_FACE.includes(TYPE_CATEGORY[t]) || t === 'scarf';

export type Occasion = 'casual' | 'office' | 'evening';
/** Teile, die für einen Anlass eher nicht passen. */
export const OCCASION_EXCLUDE: Record<Occasion, GarmentType[]> = {
  casual: ['blazer'],
  office: ['hoodie', 'shorts', 'cap', 'beanie'],
  evening: ['hoodie', 'shorts', 'cap', 'beanie', 'polo'],
};
