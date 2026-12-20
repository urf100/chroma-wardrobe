/** Konstanten ohne Abhängigkeit von zod (für das App-Bundle). */
export const dimensionKeys = ['undertone', 'lightness', 'intensity', 'contrast'] as const;
export const seasonIds = [
  'light-spring', 'warm-spring', 'clear-spring',
  'light-summer', 'cool-summer', 'soft-summer',
  'soft-autumn', 'warm-autumn', 'deep-autumn',
  'deep-winter', 'cool-winter', 'clear-winter',
] as const;
