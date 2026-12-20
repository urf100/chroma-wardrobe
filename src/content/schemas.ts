/**
 * Schemas für alle pflegbaren Inhalte in /content.
 * Sie prüfen die JSON-Dateien in den Tests (npm test) und erzeugen die
 * JSON-Schema-Dateien in content/schemas/ für Editor-Hilfe (npm run schemas).
 */
import { z } from 'zod';

export const hexSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Hex-Farbe im Format #RRGGBB');
import { dimensionKeys, seasonIds } from './constants';
export { dimensionKeys, seasonIds };
export const dimensionSchema = z.enum(dimensionKeys);
const dimValue = z.number().min(-2).max(2);
export const effectsSchema = z.object({
  undertone: dimValue.optional(),
  lightness: dimValue.optional(),
  intensity: dimValue.optional(),
  contrast: dimValue.optional(),
});

export const seasonIdSchema = z.enum(seasonIds);

export const swatchSchema = z.object({ name: z.string().min(1), hex: hexSchema });
export const metalSchema = z.enum(['gold', 'silver', 'rosegold']);
export const combinationRuleSchema = z.enum(['tonal', 'analog', 'complementary', 'neutralAccent']);

export const seasonSchema = z.object({
  $schema: z.string().optional(),
  id: seasonIdSchema,
  family: z.enum(['spring', 'summer', 'autumn', 'winter']),
  name: z.string(),
  tagline: z.string(),
  description: z.string(),
  nature: z.array(z.string()).min(1),
  dimensions: z.object({ undertone: dimValue, lightness: dimValue, intensity: dimValue, contrast: dimValue }),
  primaryDimension: dimensionSchema,
  neighbors: z.array(seasonIdSchema),
  palette: z.object({
    core: z.array(swatchSchema).min(20).max(32),
    neutrals: z.array(swatchSchema).min(3),
    accents: z.array(swatchSchema).min(3),
    avoid: z.array(swatchSchema.extend({ why: z.string() })).min(3),
  }),
  metals: z.object({ best: z.array(metalSchema), ok: z.array(metalSchema), avoid: z.array(metalSchema), tip: z.string() }),
  contrast: z.object({ level: z.string(), tip: z.string() }),
  makeup: z.string(),
  hair: z.string(),
  combinations: z.array(z.object({ rule: combinationRuleSchema, colors: z.array(z.string()).min(2), example: z.string() })),
});

export const answerSchema = z.object({
  id: z.string(),
  label: z.string(),
  swatch: hexSchema.optional(),
  swatches: z.array(hexSchema).optional(),
  color: hexSchema.optional(),
  level: z.number().min(0).max(100).optional(),
  effects: effectsSchema,
  reason: z.string(),
});

export const questionSchema = z.object({
  id: z.string(),
  kind: z.enum(['choice', 'compare']),
  title: z.string(),
  help: z.string().optional(),
  weight: z.number().min(0).max(3),
  levelKey: z.enum(['skin', 'hair', 'eyes']).optional(),
  answers: z.array(answerSchema).min(2),
});

export const quizSchema = z.object({
  $schema: z.string().optional(),
  _info: z.string().optional(),
  contrastFromLevels: z.object({ weight: z.number(), lowDiff: z.number(), highDiff: z.number() }),
  questions: z.array(questionSchema).min(3),
});

export const genderSchema = z.enum(['women', 'men', 'unisex']);
export const categorySchema = z.enum(['top', 'bottom', 'dress', 'jacket', 'shoes', 'accessory']);
export const garmentTypeSchema = z.enum([
  't-shirt', 'shirt', 'blouse', 'polo', 'sweater', 'hoodie', 'cardigan',
  'pants', 'jeans', 'chinos', 'shorts', 'skirt',
  'dress',
  'jacket', 'coat', 'blazer', 'vest',
  'sneakers', 'boots', 'shoes',
  'scarf', 'beanie', 'cap', 'bag', 'belt',
]);

export const productSchema = z.object({
  id: z.string(),
  brand: z.string(),
  name: z.string(),
  category: categorySchema,
  type: garmentTypeSchema,
  gender: genderSchema,
  colorName: z.string(),
  hex: hexSchema,
  url: z.string().url(),
  priceEUR: z.number().nonnegative(),
  tags: z.array(z.string()),
  seasonTypes: z.array(seasonIdSchema),
  image: z.string().url().optional(),
  placeholder: z.object({ hex: z.boolean(), url: z.boolean(), price: z.boolean().optional() }).optional(),
});

export const productsSchema = z.object({
  $schema: z.string().optional(),
  _info: z.string().optional(),
  products: z.array(productSchema),
});

export const brandSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  homepage: z.string().url(),
  /** Suchseite der Marke, {q} wird durch den Suchbegriff ersetzt. */
  searchUrl: z.string().includes('{q}'),
  /** Optional: Affiliate-Vorlage, {url} = Produktlink (URL-kodiert). Leer = kein Affiliate. */
  affiliateTemplate: z.string().optional(),
  tags: z.array(z.string()),
  placeholder: z.boolean().optional(),
});

export const brandsSchema = z.object({
  $schema: z.string().optional(),
  _info: z.string().optional(),
  brands: z.array(brandSchema),
});

export const lookItemSchema = z.object({ type: garmentTypeSchema, colorName: z.string(), hex: hexSchema });
export const lookSchema = z.object({
  id: z.string(),
  season: seasonIdSchema,
  gender: genderSchema,
  occasion: z.enum(['casual', 'office', 'evening']),
  title: z.string(),
  description: z.string(),
  rule: combinationRuleSchema,
  items: z.array(lookItemSchema).min(2),
  photo: z
    .object({
      url: z.string().url(),
      alt: z.string(),
      credit: z.string(),
      source: z.string().url(),
      license: z.string(),
    })
    .optional(),
});
export const looksSchema = z.object({
  $schema: z.string().optional(),
  _info: z.string().optional(),
  looks: z.array(lookSchema),
});

export type Season = z.infer<typeof seasonSchema>;
export type SeasonId = z.infer<typeof seasonIdSchema>;
export type Swatch = z.infer<typeof swatchSchema>;
export type Dimension = z.infer<typeof dimensionSchema>;
export type Effects = z.infer<typeof effectsSchema>;
export type Quiz = z.infer<typeof quizSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Answer = z.infer<typeof answerSchema>;
export type Product = z.infer<typeof productSchema>;
export type Brand = z.infer<typeof brandSchema>;
export type Category = z.infer<typeof categorySchema>;
export type GarmentType = z.infer<typeof garmentTypeSchema>;
export type Gender = z.infer<typeof genderSchema>;
export type Look = z.infer<typeof lookSchema>;
export type LookItem = z.infer<typeof lookItemSchema>;
export type CombinationRule = z.infer<typeof combinationRuleSchema>;
export type Metal = z.infer<typeof metalSchema>;
