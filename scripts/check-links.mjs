#!/usr/bin/env node
/**
 * Prüft alle Links in content/products.json und content/brands.json auf Erreichbarkeit.
 * Aufruf: npm run check-links   (Optionen: --only=products|brands  --concurrency=6)
 *
 * Ergebnis je Link:
 *   ✓ OK          – erreichbar (2xx/3xx)
 *   ⚠ BLOCKIERT   – Shop blockiert automatische Abfragen (401/403/429/503). Bitte im Browser prüfen.
 *   ✗ KAPUTT      – 404/410 oder anderer Fehler
 * Exit-Code 1, wenn mindestens ein Link kaputt ist.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const concurrency = Number(args.concurrency ?? 6);
const read = (f) => JSON.parse(readFileSync(join(root, 'content', f), 'utf8'));

const links = [];
if (args.only !== 'brands') for (const p of read('products.json').products) links.push({ label: `${p.brand} · ${p.name} (${p.colorName})`, url: p.url, placeholder: p.placeholder?.url });
if (args.only !== 'products') for (const b of read('brands.json').brands) {
  links.push({ label: `${b.name} · Startseite`, url: b.homepage });
  links.push({ label: `${b.name} · Suche`, url: b.searchUrl.replace('{q}', 'pullover') });
}
// Gleiche URLs nur einmal prüfen
const unique = [...new Map(links.map((l) => [l.url, l])).values()];

const UA = 'Mozilla/5.0 (compatible; Farbtyp-LinkCheck/1.0)';
async function check(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(url, { method, redirect: 'follow', signal: ctrl.signal, headers: { 'user-agent': UA, accept: 'text/html,*/*' } });
      clearTimeout(timer);
      if (res.ok) return { status: 'ok', code: res.status };
      if (method === 'HEAD' && [403, 405, 501].includes(res.status)) continue; // manche Shops erlauben kein HEAD
      if ([401, 403, 429, 503].includes(res.status)) return { status: 'blocked', code: res.status };
      return { status: 'broken', code: res.status };
    } catch (e) {
      if (method === 'HEAD') continue;
      return { status: 'broken', code: e.name === 'AbortError' ? 'Zeitüberschreitung' : e.message };
    }
  }
  return { status: 'broken', code: '?' };
}

const results = [];
let i = 0;
await Promise.all(Array.from({ length: concurrency }, async () => {
  while (i < unique.length) {
    const l = unique[i++];
    const r = await check(l.url);
    results.push({ ...l, ...r });
    const icon = r.status === 'ok' ? '✓' : r.status === 'blocked' ? '⚠' : '✗';
    console.log(`${icon} ${String(r.code).padEnd(5)} ${l.label}${l.placeholder ? ' [Platzhalter]' : ''}\n          ${l.url}`);
  }
}));

const count = (s) => results.filter((r) => r.status === s).length;
console.log(`\n${unique.length} Links geprüft: ${count('ok')} OK · ${count('blocked')} blockiert · ${count('broken')} kaputt`);
const placeholders = links.filter((l) => l.placeholder).length;
if (placeholders) console.log(`Hinweis: ${placeholders} Produktlinks sind noch als Platzhalter markiert (placeholder.url = true).`);
process.exit(count('broken') ? 1 : 0);
