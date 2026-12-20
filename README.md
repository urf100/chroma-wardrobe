# Farbtyp – Farben, die dir stehen

Mobile Web-App (PWA), mit der Menschen ohne Vorwissen

1. ihren **Farbtyp** bestimmen (12-Typen-System, per Quiz und optionalem Selfie),
2. **Looks, Farbpalette und Kombinationen** in ihren Farben sehen,
3. im **Shop** gezielt passende Teile finden („Ich suche eine Jacke“) – mit Vorschlägen von Colorful Standard, Armedangels und Uniqlo,
4. optional ihren **Kleiderschrank** erfassen und daraus **Outfits** zusammenstellen lassen.

Kein Konto, kein Server, kein Tracking. Alle Daten bleiben im Browser (IndexedDB), Fotos verlassen nie das Gerät.

**Online:** https://urf100.github.io/chroma-wardrobe/ (siehe [Deployment](#deployment))

---

## Inhalt

- [Schnellstart](#schnellstart)
- [Inhalte pflegen (ohne Programmierkenntnisse)](#inhalte-pflegen-ohne-programmierkenntnisse)
- [Funktionen](#funktionen)
- [Wie der Farbtyp berechnet wird](#wie-der-farbtyp-berechnet-wird)
- [Deployment](#deployment)
- [Projektstruktur](#projektstruktur)
- [Tests & Qualität](#tests--qualität)
- [Offene Punkte](#offene-punkte)

## Schnellstart

Voraussetzung: **Node.js ≥ 20.19** (empfohlen 22, siehe `.nvmrc`).

```bash
npm install      # installiert alles und kopiert die Gesichtserkennung nach public/mediapipe
npm run dev      # Entwicklungsserver auf http://localhost:5173
```

| Befehl | Zweck |
| --- | --- |
| `npm run build` | Typprüfung + Produktionsbuild nach `dist/` |
| `npm run preview` | Produktionsbuild lokal ansehen (inkl. PWA/Offline) |
| `npm test` | Unit-Tests (Vitest): Farbtyp-Berechnung, Farb-Matching, Selfie-Auswertung, Outfits, Inhalte |
| `npm run test:e2e` | End-to-End- und Barrierefreiheitstests (Playwright + axe, mobil & Desktop) |
| `npm run check-links` | Prüft alle Produkt- und Markenlinks auf Erreichbarkeit |
| `npm run schemas` | Erzeugt die JSON-Schemas in `content/schemas/` neu (nach Änderungen an `src/content/schemas.ts`) |

Kamera und Selfie funktionieren nur über **HTTPS** oder `localhost`.

## Inhalte pflegen (ohne Programmierkenntnisse)

Alle Inhalte liegen als JSON im Ordner **`content/`** – getrennt vom Code. Wenn du die Dateien in **VS Code** öffnest, zeigt der Editor dank der Schemas automatisch Hilfe und Fehler an (Einstellung liegt in `.vscode/settings.json`). `npm test` prüft zusätzlich alle Dateien und meldet genau, was nicht stimmt.

| Datei | Inhalt |
| --- | --- |
| `content/seasons/*.json` | Die 12 Farbtypen: Beschreibung, Naturbeispiele, Palette (24–30 Farben), Neutraltöne, Akzente, Meiden-Farben (mit Begründung), Metalle, Kontrast, Make-up, Haarfarbe, Kombinationsbeispiele |
| `content/quiz.json` | Quizfragen, Antworten und ihre Gewichtung |
| `content/products.json` | Produktvorschläge |
| `content/brands.json` | Marken, Suchlinks, Affiliate-Vorlagen |
| `content/looks.json` | Beispiel-Looks je Typ (Damen/Herren × Alltag/Büro/Abend), optional mit Foto |
| `src/i18n/de.json` | Alle Texte der Oberfläche |

### Farbtyp anpassen (`content/seasons/<id>.json`)

- `palette.core`: die ganze Palette (24–30 Farben, je `name` + `hex`).
- `palette.neutrals` / `palette.accents`: Basis- und Akzentfarben (dürfen in `core` vorkommen).
- `palette.avoid`: Farben zum Meiden, mit `why` (Begründung in einfachen Worten).
- `dimensions`: Profil des Typs auf den vier Achsen von −2 bis +2 (siehe unten). `primaryDimension` zählt bei der Berechnung doppelt.
- `combinations`: Beispiele je Regel (`tonal`, `analog`, `complementary`, `neutralAccent`). Die Farbnamen müssen in der Palette vorkommen.

### Quiz anpassen (`content/quiz.json`)

Jede Antwort hat `effects` auf die Dimensionen:

| Dimension | + bedeutet | − bedeutet |
| --- | --- | --- |
| `undertone` (Unterton) | warm | kühl |
| `lightness` (Helligkeit) | hell | dunkel |
| `intensity` (Intensität) | klar | gedämpft |
| `contrast` (Kontrast) | hoch | niedrig |

- `weight` der Frage = wie wichtig sie ist (Vergleichsfragen am Gesicht zählen mehr als Merkmalsfragen).
- `reason` vervollständigt den Satz auf der Ergebnisseite: „Dein Unterton wirkt eher warm, weil **dir Gold besser steht als Silber**“.
- `level` (0–100) bei Haut-, Haar- und Augenfragen: daraus wird der Kontrast berechnet (`contrastFromLevels`).
- `kind: "compare"` zeigt zwei große Farbflächen (mit Selfie: das eigene Foto mit Farbrand).

### Produkte & Marken

**⚠ Alle Produktdaten sind Beispieldaten.** Hex-Werte, Preise und Links sind Platzhalter (`"placeholder": { "hex": true, "url": true, "price": true }`). Bitte mit den echten Produktseiten abgleichen und das Feld danach entfernen. Aktuell zeigen die Produktlinks auf die Suchseite der jeweiligen Marke.

Schema eines Produkts:

```json
{
  "id": "uq-ultra-light-down-jacke-herren-navy-blue",
  "brand": "uniqlo",
  "name": "Ultra Light Down Jacke",
  "category": "jacket",
  "type": "jacket",
  "gender": "men",
  "colorName": "Navy Blue",
  "hex": "#2B3450",
  "url": "https://www.uniqlo.com/de/de/…",
  "priceEUR": 80,
  "tags": ["basic", "leicht"],
  "seasonTypes": ["deep-winter", "cool-winter"],
  "image": "https://… (optional)"
}
```

- `category`: `top`, `bottom`, `dress`, `jacket`, `shoes`, `accessory`; `type` ist die genauere Art (z. B. `coat`, `jeans`, `sneakers`).
- `gender`: `women`, `men` oder `unisex`.
- `seasonTypes`: Typen, für die das Produkt kuratiert empfohlen wird (wird zuerst angezeigt). Zusätzlich prüft die App jedes Produkt selbst über den Farbabstand zur Palette – auch ohne Eintrag hier.

**Affiliate-Links ohne Codeänderung:** In `content/brands.json` bei der Marke `affiliateTemplate` setzen, z. B.

```json
"affiliateTemplate": "https://partner.example.com/click?u={url}"
```

`{url}` wird durch den (URL-kodierten) Produkt- bzw. Suchlink ersetzt. Leer lassen = normale Links.

**Links prüfen:** `npm run check-links` (auf einem Rechner mit normaler Internetverbindung). Ergebnis je Link: ✓ OK, ⚠ blockiert (Shop wehrt automatische Abfragen ab – im Browser prüfen), ✗ kaputt. Bei kaputten Links endet das Skript mit Fehlercode 1 (praktisch für CI).

### Fotos für Looks

In `content/looks.json` kann jeder Look ein `photo` bekommen:

```json
"photo": {
  "url": "https://images.unsplash.com/photo-…?w=800&q=70&auto=format",
  "alt": "Kurze Bildbeschreibung für Screenreader",
  "credit": "Name der Fotografin / des Fotografen",
  "source": "https://unsplash.com/photos/…",
  "license": "Unsplash-Lizenz"
}
```

Nur frei lizenzierte Fotos verwenden (z. B. Unsplash) und die Quelle angeben. Ohne Foto zeigt die App ein „Flat Lay“ aus Silhouetten in den echten Farben.

## Funktionen

**Mein Typ**
- Onboarding in drei Bildschirmen (inkl. „Für wen suchen wir?“ – Damen, Herren oder beides).
- Quiz mit 13 bebilderten Fragen, „Weiß ich nicht“ ist immer möglich.
- Optionales Selfie: Hinweise vorab, Gesichtserkennung (MediaPipe Face Landmarker) komplett im Browser, Farbproben an Wangen/Stirn (Haut), Iris (Augen) und über der Stirn (Haare), Weißabgleich per weißem Papier, Korrektur jeder erkannten Farbe (im Foto antippen, Voreinstellungen, Farbwähler).
- Ergebnis: Wahrscheinlichkeit pro Typ, Haupt- und Nachbartyp, Begründung je Dimension, Sicherheit.
- Drapier-Test am Bildschirm (eigenes Foto mit wechselnden Farbrändern: eigene Farben, Nachbartyp, Meiden-Farben).
- Palette mit Name + Hex (antippen kopiert), Kombinationsregeln mit Beispielen, Metalle, Make-up, Haarfarbe, Kontrast.
- Typ jederzeit manuell änderbar; alle 12 Typen zum Stöbern.
- Die Oberfläche übernimmt dezent eine Akzentfarbe aus der eigenen Palette.

**Shop**
- Freitextsuche („grüne Jacke“, „Pullover“) oder Kategorien.
- „Farben, nach denen du suchen kannst“ je Kategorie + direkte Suchlinks zu den Marken.
- Nur Produkte in den eigenen Farben (ΔE2000), Filter nach Damen/Herren, Marke, Preis; Merkliste.
- Lücken im Kleiderschrank führen direkt zu passenden Vorschlägen.

**Outfits**
- „Für dich“: 6 Beispiel-Looks je Typ (Damen/Herren × Alltag/Büro/Abend); jedes Teil lässt sich nachshoppen.
- „Mein Schrank“: Outfit-Generator nach den Kombinationsregeln, Filter nach Anlass, Jahreszeit und Lieblingsteil, Vorschlag für fehlende Teile mit Link zum Shop.
- Favoriten.

**Schrank**
- Teile anlegen (Kategorie, Art, Farbe per Palette / Farbwähler / Foto antippen, Foto, Material, Saison).
- Bewertung „passt perfekt / okay / eher nicht“ über ΔE2000 zur nächsten Palettenfarbe, mit Tipps, wie man unpassende Teile trotzdem trägt.
- Capsule-Analyse: Abdeckung der Grundgarderobe (Basics, Neutraltöne, Akzente) und was als Nächstes am meisten bringt.

**Extras**
- Farbpass als Bild im Story-Format (1080 × 1920) zum Speichern/Teilen + Link mit `?typ=<id>` (keine persönlichen Daten).
- Einkaufsmodus: Kamera aufs Kleidungsstück halten → sofortige Bewertung.
- Lernbereich: Farbkreis, warm/kühl, Kontrast, Helligkeit & Intensität, die 12 Typen, kleines Lexikon.
- Backup: Export/Import als JSON-Datei (inkl. Kleidungsfotos, ohne Selfies), mit Prüfung beim Import.
- PWA: installierbar, offlinefähig (die Gesichtserkennung wird beim ersten Gebrauch geladen und dann offline gespeichert).

## Wie der Farbtyp berechnet wird

Kurz (Details als Kommentare in `src/domain/typing/scoring.ts` und `src/domain/face/analysis.ts`):

1. Jede Quiz-Antwort und – falls vorhanden – das Selfie liefern Hinweise auf die vier Dimensionen (−2 … +2) mit einem Gewicht.
2. Pro Dimension entsteht ein gewichteter Mittelwert. Wenige Hinweise werden Richtung „neutral“ gezogen.
3. Jeder Typ hat ein Profil auf denselben Achsen. Aus dem Abstand (Hauptdimension doppelt) entsteht per Softmax eine Wahrscheinlichkeit pro Typ.
4. Die Begründung nennt pro Dimension die zwei Hinweise mit dem größten Einfluss.

Selfie: Umrechnung der Farbproben in CIELAB. Unterton aus dem Farbton der Haut (gelblicher = wärmer, rosiger = kühler) plus Buntheit der Haare; Helligkeit aus Haut, Haaren und Augen; Kontrast aus dem Helligkeitsunterschied Haut ↔ Haare/Augen; Intensität (schwacher Hinweis) aus der Buntheit der Iris. Ohne Weißabgleich zählen Selfie-Hinweise weniger. Kalibrierwerte stehen gesammelt in `FACE_CALIBRATION`.

Farbbewertung: ΔE2000 zur nächsten Palettenfarbe – bis 7 „passt perfekt“, bis 13 „okay“, darüber „eher nicht“ (Grenzen in `FIT_THRESHOLDS`, `src/domain/color`).

> Die Farbanalyse ist eine Orientierung und keine exakte Wissenschaft. Licht, Kamera und Bildschirm beeinflussen das Ergebnis – das sagt die App auch deutlich.

## Deployment

Der Build in `dist/` ist rein statisch. Dank Hash-Routing und `base: './'` braucht es keine Server-Konfiguration und die App läuft in jedem Unterordner. HTTPS ist Pflicht für Kamera und Installation (bieten alle drei Anbieter automatisch).

### GitHub Pages (eingerichtet)

1. Einmalig: Repository → **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.
2. Jeder Push auf `main` (oder den Arbeits-Branch, siehe `.github/workflows/deploy-pages.yml`) baut, testet und veröffentlicht automatisch.
3. Adresse: `https://<nutzer>.github.io/<repository>/`

### Netlify

1. Auf netlify.com „Add new site → Import an existing project“ und das Repository wählen.
2. Build-Einstellungen kommen aus `netlify.toml` (Befehl `npm run build`, Ordner `dist`). Fertig.

### Vercel

1. Auf vercel.com „Add New → Project“ und das Repository importieren.
2. Einstellungen kommen aus `vercel.json` (Framework Vite, Ausgabe `dist`). Fertig.

### Manuell

`npm run build` und den Inhalt von `dist/` auf einen beliebigen statischen Webspace (HTTPS) hochladen.

## Projektstruktur

```
content/                 ← Inhalte als JSON (ohne Programmierkenntnisse pflegbar)
  seasons/*.json         12 Farbtypen
  quiz.json  products.json  brands.json  looks.json
  schemas/*.schema.json  Editor-Hilfe (generiert)
src/
  content/               Laden & Prüfen der Inhalte (zod-Schemas)
  domain/                reine Logik ohne Oberfläche (komplett getestet)
    color/               culori: CIELAB, OKLCH, ΔE2000, Paletten-Abgleich, Kontrast
    typing/              Quiz + Selfie → Dimensionen → Wahrscheinlichkeit pro Typ
    face/                Gesichtspunkte → Farbproben, Weißabgleich, Selfie-Auswertung
    wardrobe/            Bewertung, Capsule-Analyse
    outfits/             Outfit-Generator
    shop/                Produktauswahl, Suchlinks, Affiliate
  data/                  IndexedDB (Dexie), Backup
  features/              Bildschirme: onboarding, test, type, shop, outfits, wardrobe, scan, learn, settings
  components/            UI-Bausteine, Kleidungs-Silhouetten, Looks, Produkte
  i18n/de.json           alle Texte (für Englisch: en.json ergänzen, siehe src/i18n/index.ts)
  lib/                   Bilder, MediaPipe, Farbpass
public/models/           Face-Landmarker-Modell (lokal ausgeliefert, kein CDN)
scripts/                 check-links, copy-mediapipe, generate-schemas
e2e/                     Playwright-Tests inkl. axe-Barrierefreiheitsprüfung
```

Technik: Vite, React, TypeScript, Tailwind CSS, vite-plugin-pwa, Dexie, culori, MediaPipe Tasks Vision, zod, Vitest, Playwright.

## Tests & Qualität

- **Unit-Tests** (`npm test`): Farbtyp-Berechnung (jedes Typprofil führt zu seinem Typ, typische Antwortmuster, Selfie-Einfluss, Begründungen), Farb-Matching (ΔE2000, Palettenbewertung, Gegensätze), Selfie-Auswertung (Farbproben, Weißabgleich, Kontrast), Outfit-Generator, Capsule-Analyse, Shop-Filter, Affiliate-Links, Backup, Gültigkeit aller Inhalte.
- **End-to-End** (`npm run test:e2e`): Quiz → Ergebnis → Looks, Shop-Suche, Kleiderschrank, geteilter Link, Gesichtserkennung lädt lokal ohne fremde Server, axe-Prüfung (WCAG 2 AA) auf allen Hauptseiten – mobil und Desktop.
- **Barrierefreiheit**: Jede Farbe zeigt Name und Hex-Wert, Bewertungen haben Text + Symbol (nicht nur Farbe), Kontraste geprüft, Bedienung per Tastatur und Screenreader (Landmarks, Labels, Live-Regionen), „Zum Inhalt springen“, reduzierte Bewegung wird respektiert.

## Offene Punkte

- Produktdaten (Hex, Preise, Links) mit den echten Shops abgleichen und `placeholder` entfernen.
- Fotos für die Beispiel-Looks ergänzen (siehe oben).
- Englische Übersetzung (`src/i18n/en.json` + englische Inhalte).
- Selfie-Kalibrierung (`FACE_CALIBRATION`) mit echten Testfotos feinjustieren.
