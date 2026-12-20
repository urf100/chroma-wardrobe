/**
 * Erzeugt content/schemas/*.schema.json aus src/content/schemas.ts.
 * Damit zeigen Editoren wie VS Code beim Bearbeiten der JSON-Dateien
 * Hilfe und Fehler an. Aufruf: npm run schemas
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { z } from 'zod';
import { brandsSchema, looksSchema, productsSchema, quizSchema, seasonSchema } from '../src/content/schemas';

const out = new URL('../content/schemas/', import.meta.url);
mkdirSync(out, { recursive: true });
const all = { season: seasonSchema, quiz: quizSchema, products: productsSchema, brands: brandsSchema, looks: looksSchema };
for (const [name, schema] of Object.entries(all)) {
  writeFileSync(new URL(`${name}.schema.json`, out), JSON.stringify(z.toJSONSchema(schema, { io: 'input' }), null, 2) + '\n');
  console.log(`content/schemas/${name}.schema.json`);
}
