/**
 * Übersetzungen. Alle UI-Texte stehen in de.json.
 * Für Englisch später: en.json mit denselben Schlüsseln anlegen und hier eintragen.
 */
import de from './de.json';

type Dict = typeof de;
const dictionaries: Record<string, Dict> = { de };
let current: Dict = de;

export function setLanguage(lang: string) {
  current = dictionaries[lang] ?? de;
}

function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), current);
}

/** Text holen, z. B. t('shop.results', { n: 5 }). */
export function t(key: string, vars?: Record<string, string | number>): string {
  const v = lookup(key);
  if (typeof v !== 'string') {
    if (import.meta.env.DEV) console.warn(`[i18n] Fehlender Text: ${key}`);
    return key;
  }
  return vars ? v.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : v;
}

/** Strukturierte Inhalte (Listen, Objekte) aus der Übersetzung. */
export function tx<T>(key: string): T {
  return lookup(key) as T;
}

export const dict = () => current;
