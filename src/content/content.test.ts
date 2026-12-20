import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brandsSchema, looksSchema, productsSchema, quizSchema, seasonSchema, seasonIds } from './schemas';

const dir = join(process.cwd(), 'content');
const read = (p: string) => JSON.parse(readFileSync(join(dir, p), 'utf8'));
const check = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: unknown[] } } }, data: unknown, file: string) => {
  const r = schema.safeParse(data);
  if (!r.success) throw new Error(`${file} ist ungültig:\n${JSON.stringify(r.error?.issues, null, 2)}`);
};

describe('Inhalte in /content', () => {
  it('alle 12 Farbtypen sind vorhanden und gültig', () => {
    const files = readdirSync(join(dir, 'seasons')).filter((f) => f.endsWith('.json'));
    expect(files.sort()).toEqual(seasonIds.map((id) => `${id}.json`).sort());
    for (const f of files) {
      const s = read(`seasons/${f}`);
      check(seasonSchema, s, f);
      expect(s.id + '.json').toBe(f);
      const names = new Set(s.palette.core.map((c: { name: string }) => c.name));
      const all = new Set([...names, ...s.palette.neutrals.map((c: { name: string }) => c.name), ...s.palette.accents.map((c: { name: string }) => c.name)]);
      for (const combo of s.combinations) for (const n of combo.colors) expect(all.has(n), `${f}: Kombi-Farbe „${n}“ fehlt in der Palette`).toBe(true);
    }
  });

  it('Quiz ist gültig und Antwort-IDs sind eindeutig', () => {
    const q = read('quiz.json');
    check(quizSchema, q, 'quiz.json');
    const ids = q.questions.map((x: { id: string }) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('Produkte, Marken und Looks sind gültig', () => {
    const p = read('products.json');
    const b = read('brands.json');
    const l = read('looks.json');
    check(productsSchema, p, 'products.json');
    check(brandsSchema, b, 'brands.json');
    check(looksSchema, l, 'looks.json');
    const brandIds = new Set(b.brands.map((x: { id: string }) => x.id));
    for (const prod of p.products) expect(brandIds.has(prod.brand), `Marke ${prod.brand} fehlt in brands.json`).toBe(true);
    const pids = p.products.map((x: { id: string }) => x.id);
    expect(new Set(pids).size).toBe(pids.length);
  });
});
