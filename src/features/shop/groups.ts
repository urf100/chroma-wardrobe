import type { Category, GarmentType } from '@/content/schemas';

/** Einkaufs-Kategorien, wie man sie im Laden sucht. */
export const SHOP_GROUPS: { id: string; types: GarmentType[]; category: Category; icon: GarmentType }[] = [
  { id: 'jacket', types: ['jacket', 'blazer', 'vest'], category: 'jacket', icon: 'jacket' },
  { id: 'coat', types: ['coat'], category: 'jacket', icon: 'coat' },
  { id: 'sweater', types: ['sweater', 'hoodie', 'cardigan'], category: 'top', icon: 'sweater' },
  { id: 't-shirt', types: ['t-shirt', 'polo'], category: 'top', icon: 't-shirt' },
  { id: 'shirt', types: ['shirt', 'blouse'], category: 'top', icon: 'shirt' },
  { id: 'pants', types: ['pants', 'chinos', 'shorts'], category: 'bottom', icon: 'pants' },
  { id: 'jeans', types: ['jeans'], category: 'bottom', icon: 'jeans' },
  { id: 'dress', types: ['dress'], category: 'dress', icon: 'dress' },
  { id: 'skirt', types: ['skirt'], category: 'bottom', icon: 'skirt' },
  { id: 'shoes', types: ['sneakers', 'boots', 'shoes'], category: 'shoes', icon: 'sneakers' },
  { id: 'accessory', types: ['scarf', 'beanie', 'cap', 'bag', 'belt'], category: 'accessory', icon: 'bag' },
];

export const groupOfType = (t: GarmentType) => SHOP_GROUPS.find((g) => g.types.includes(t));
export const groupOfCategory = (c: Category) => SHOP_GROUPS.find((g) => g.category === c);
