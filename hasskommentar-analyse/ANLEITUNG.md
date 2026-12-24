# Anleitung: Hasskommentar-Analyse

Diese Anleitung setzt keine Programmierkenntnisse voraus. Lies zuerst Abschnitt 1. Er entscheidet, wie du an deine Daten kommst.

**Inhalt**

1. [Was Instagram erlaubt und was nicht](#1-was-instagram-erlaubt-und-was-nicht)
2. [Installieren und starten](#2-installieren-und-starten)
3. [In zehn Minuten ausprobieren](#3-in-zehn-minuten-ausprobieren)
4. [Instagram-Schlüssel einrichten](#4-instagram-schlüssel-einrichten)
5. [Kommentare sammeln](#5-kommentare-sammeln)
6. [Empfohlener Ablauf für die Arbeit](#6-empfohlener-ablauf-für-die-arbeit)
7. [Prüfen und Belege ablegen](#7-prüfen-und-belege-ablegen)
8. [Regeln und KI](#8-regeln-und-ki)
9. [Auswerten und exportieren](#9-auswerten-und-exportieren)
10. [Sicherung, Passwort, Datenschutz](#10-sicherung-passwort-datenschutz)
11. [Wenn etwas nicht klappt](#11-wenn-etwas-nicht-klappt)

---

## 1. Was Instagram erlaubt und was nicht

Kommentartexte gibt Metas offizielle Schnittstelle **nur zu Beiträgen des eigenen Business- oder Creator-Kontos** heraus. Für fremde Konten, etwa die einer Zeitung oder Partei, gibt es sie nicht. Das ist eine Vorgabe von Meta, die auch dieses Programm nicht umgeht.

| Weg | Liefert | Geeignet für |
|---|---|---|
| Automatischer Abruf | Alle abrufbaren Kommentare und Antworten unter **eigenen** Beiträgen | eigenes Profi-Konto oder ein Konto, dessen Betreiber mitmacht |
| Handerfassung | Kommentare, die du im Browser kopierst | fremde öffentliche Beiträge, kleinere Mengen |
| CSV-/JSON-Import | alles, was dir als Datei vorliegt | Daten anderer Forschender, Exporte von Kontobetreibern |
| Suche nach Konto oder Hashtag | nur **Beiträge**, keine Kommentare | Arbeitsliste für die Handerfassung |

**Zwei Wege, die sich zu prüfen lohnen:**

- **Mit einem Konto zusammenarbeiten.** Eine Redaktion oder Organisation richtet den Schlüssel aus Abschnitt 4 für ihr eigenes Konto ein. Dann läuft der Abruf vollautomatisch.
- **Meta Content Library.** Das ist Metas Forschungszugang für Hochschulen, mit Antragsverfahren. Frag deine Betreuung, ob ein Antrag infrage kommt. Ob du Kommentare daraus exportieren darfst, musst du dort klären.

## 2. Installieren und starten

### Herunterladen

1. Öffne die Projektseite auf GitHub, klicke auf **Code** und dann auf **Download ZIP**.
2. Entpacke die Datei. Unter Windows: Rechtsklick, **Alle extrahieren**. Aus dem ZIP heraus lässt sich das Programm nicht starten.
3. Verschiebe den Ordner `hasskommentar-analyse` an einen festen Platz, zum Beispiel in „Dokumente“.

### Python installieren (einmalig)

Du brauchst Python 3.11 oder neuer von [python.org/downloads](https://www.python.org/downloads/). Setze unter Windows im ersten Fenster den Haken bei **Add python.exe to PATH**.

### Starten

| System | So startest du |
|---|---|
| Windows | Doppelklick auf `start.bat`. Warnt Windows, klicke auf **Weitere Informationen** und **Trotzdem ausführen**. |
| macOS | Doppelklick auf `start.command`. Sperrt macOS die Datei: **Systemeinstellungen → Datenschutz & Sicherheit → Dennoch öffnen**. |
| Linux | Im Terminal in den Ordner wechseln und `./start.sh` eingeben. |

Beim ersten Start werden einige Minuten lang Pakete geladen. Dafür brauchst du Internet. Danach öffnet sich das Programm im Browser. Lass das schwarze Fenster offen, solange du arbeitest. Zum Schluss klickst du oben rechts auf **Beenden**.

## 3. In zehn Minuten ausprobieren

Auf der Startseite gibt es zwei Projekte: das **Forschungsprojekt** für deine echten Daten und das **Übungsprojekt** mit 320 erfundenen Kommentaren.

1. Vergib im Übungsprojekt ein Passwort und lege es an.
2. Klicke auf **Prüfen**. Links steht die Liste, rechts der Kommentar mit dem Vorschlag des Programms.
3. Drücke `H` für Hass oder `N` für kein Hass und dann `Enter`. Alle Tasten zeigt dir `?`.
4. Zieh irgendein Bild auf das gestrichelte Feld und probiere **Schwärzen** aus.
5. Sieh dir **Auswerten** an.

Übungsdaten und echte Daten sind getrennt.

## 4. Instagram-Schlüssel einrichten

Das brauchst du nur für den automatischen Abruf. Voraussetzung ist ein **Business- oder Creator-Konto**. Umstellen kannst du es kostenlos in den Instagram-Einstellungen. Meta benennt Menüpunkte gelegentlich um; suche dann nach ähnlichen Begriffen.

1. Melde dich auf [developers.facebook.com](https://developers.facebook.com/) mit einem Facebook-Konto an und registriere dich dort als Entwickler.
2. Lege unter **Meine Apps** eine neue App an und wähle den Anwendungsfall für **Instagram**.
3. Öffne links **Instagram → API-Einrichtung mit Instagram Business Login**.
4. Füge dein Instagram-Konto hinzu, klicke daneben auf **Token generieren** und melde dich an. Erlaube den Zugriff auf Profil und **Kommentare** (`instagram_business_basic` und `instagram_business_manage_comments`).
5. Kopiere den Schlüssel, eine lange Zeichenfolge.
6. Füge ihn im Programm unter **Einstellungen → Instagram-Zugang** ein, klicke auf **Speichern** und dann auf **Verbindung testen**.

Der Schlüssel gilt 60 Tage. Das Programm verlängert ihn bei einem Abruf, sobald er 30 Tage alt ist. Bleibt es länger als 60 Tage geschlossen, erzeugst du einen neuen.

> Behandle den Schlüssel wie ein Passwort. Er wird verschlüsselt gespeichert.

**Fremde Konten und Hashtags** (nur Beiträge, keine Kommentare) brauchen den Zugang „Facebook-Login“, ein mit einer Facebook-Seite verknüpftes Instagram-Konto und die Instagram-Konto-ID. Die Hashtag-Suche muss Meta zusätzlich freischalten. Sie zeigt nur Beiträge der letzten 24 Stunden und erlaubt 30 verschiedene Hashtags in 7 Tagen. Für die meisten Arbeiten lohnt sich dieser Aufwand nicht.

## 5. Kommentare sammeln

### Automatisch (eigenes Konto)

Unter **Sammeln → Automatisch abrufen** wählst du Zeitraum und Häufigkeit und klickst auf **Anlegen und starten**.

- Geplante Läufe starten nur, **solange das Programm geöffnet und entsperrt ist**. Verpasste Läufe holt es beim nächsten Öffnen nach.
- Nach einem Abbruch macht es dort weiter, wo es aufgehört hat. Bekannte Kommentare werden nicht doppelt gespeichert.
- **Lass das Feld „Stichwörter“ leer**, wenn du sagen willst, *wie häufig* Hass ist. Sonst fehlen die übrigen Kommentare als Vergleich.

### Von Hand (fremde Konten)

1. Öffne den Beitrag im Browser am Computer und klappe alle Kommentare und Antworten auf.
2. Markiere sie mit der Maus und kopiere sie mit `Strg+C` (Mac: `Cmd+C`).
3. Füge im Programm unter **Von Hand erfassen** den Link zum Beitrag und die Kommentare ein. Klicke auf **Vorschau**.
4. **Vergleiche die Vorschau mit dem Original.** Instagram ändert den Aufbau seiner Seite, dann kann die Erkennung danebenliegen. Korrigiere falsche Felder.
5. Setze bei Antworten den Haken **Antwort**, damit der Gesprächsverlauf erhalten bleibt.
6. Klicke auf **Speichern**.

Den Direktlink eines Kommentars bekommst du, indem du auf seine Zeitangabe klickst und die Adresse kopierst. Trage ihn wenigstens bei den Hasskommentaren ein. Ohne ihn führt „Original öffnen“ nur zum Beitrag.

> **Erfasse je Beitrag alle Kommentare** oder eine vorher festgelegte Auswahl, zum Beispiel die ersten 100. Wer nur Hasskommentare sammelt, kann keinen Anteil berechnen.

### Aus einer Datei

Unter **CSV oder JSON importieren** wählst du die Datei aus und prüfst, welche Spalte was bedeutet. Pflicht ist nur der Kommentartext. Excel-Tabellen speicherst du vorher als „CSV UTF-8“.

## 6. Empfohlener Ablauf für die Arbeit

Die Reihenfolge ist wichtig, vor allem Schritt 3.

1. **Auswahl festlegen:** welche Konten, welche Beiträge, welcher Zeitraum. Schreib die Begründung gleich auf.
2. **Sammeln**, bis genug Material da ist.
3. **Teststichprobe ziehen, bevor du mit dem Prüfen beginnst:** Prüfen → **Stichproben und Übereinstimmung** → Zweck „Güte messen“, 200 oder mehr Kommentare. Sie misst, wie gut die Automatik ist. Ihre Fälle fließen deshalb nie in Verbesserungsvorschläge ein.
4. **Stichprobe codieren.** Das Urteil der Automatik ist dabei ausgeblendet, damit es dich nicht beeinflusst.
5. **Zweite Person dieselbe Stichprobe codieren lassen.** Entweder wählt sie oben rechts ihren Namen, oder du gibst ihr den **Excel-Bogen** und liest ihn danach wieder ein. Der Bogen enthält die Kommentartexte unverschlüsselt.
6. **Cohens Kappa berechnen** und Abweichungen gemeinsam klären. Wähle dafür oben rechts „Konsens (gemeinsam)“.
7. **Restliche Kommentare prüfen**, vor allem Hass- und Verdachtsfälle, und Screenshots ablegen.
8. **Regeln und KI verbessern** (Abschnitt 8). Willst du danach die Güte neu berichten, zieh eine **neue** Teststichprobe.
9. **Auswerten, exportieren, Methodenteil überarbeiten.**

## 7. Prüfen und Belege ablegen

| Taste | Wirkung | Taste | Wirkung |
|---|---|---|---|
| `H` / `N` | Hass: ja / nein | `Enter` | speichern und weiter |
| `1` bis `7` | Kategorie an oder aus | `J` / `K` | nächster / voriger |
| `Q W E R T` | Schweregrad 1 bis 5 | `L` | Original öffnen |
| `G` / `Z` / `I` | Gegenrede / Zitat / Ironie | `/` | zur Suche |

**Screenshot zuordnen:** Mach einen Screenshot des Kommentars mit Name und Profilbild (Windows: `Win+Umschalt+S`, Mac: `Cmd+Umschalt+4`). Zieh ihn auf das gestrichelte Feld oder füge ihn mit `Strg+V` ein. Mach das zeitnah, denn Kommentare werden oft gelöscht.

**Für die Arbeit schwärzen:** Klicke unter dem Bild auf **Schwärzen** und überdecke Namen und Profilbilder, auch in Antworten und Erwähnungen. Das Original bleibt unverändert im Archiv.

Das Programm vergibt jedem Kommentar eine feste ID wie `K000123`. In der Arbeit zitierst du nur diese ID.

> Nach den Verfassern der Kommentare wird nicht recherchiert. Halte dich auch selbst daran: keine Profile aufrufen, keine Zusatzinformationen notieren.

## 8. Regeln und KI

**Regeln** arbeiten sofort und ohne Internet. Sie erkennen Stichwörter auch in abweichender Schreibweise (`4bsch4um`), dazu Emojis und Codes. Die mitgelieferte Liste ist ein Startpunkt und kein wissenschaftlich geprüftes Lexikon. Passe sie an dein Material an.

**Lokale KI (empfohlen).** Sie versteht Zusammenhänge besser, und nichts verlässt deinen Rechner.

1. Installiere Ollama von [ollama.com](https://ollama.com/) und starte es.
2. Lade im Terminal ein Modell, das deutsch versteht, zum Beispiel mit `ollama pull gemma3:4b`. Das sind einige Gigabyte. Größere Modelle urteilen meist besser, brauchen aber mehr Arbeitsspeicher.
3. Lade die Seite **Regeln und KI** neu, wähle das Modell und klicke auf **Lokal klassifizieren**.

**Externe KI (Claude-API).** Sie kostet Geld und schickt Texte an Anthropic in den USA. Du brauchst einen Schlüssel von [platform.claude.com](https://platform.claude.com/). Gesendet wird erst, nachdem du die genauen, von Namen bereinigten Texte gesehen und ausdrücklich zugestimmt hast.

- Die Namenserkennung ist nicht perfekt. **Lies die Vorschau.** Übersehene Namen trägst du unter **Einstellungen → Namensliste** ein.
- Das voreingestellte Modell setzt voraus, dass Anthropic Anfragen 30 Tage speichert. Kläre vorher, ob dein Datenschutzkonzept das zulässt.

**Aus Prüfungen lernen.** Unter **Regeln und KI** schlägt das Programm Änderungen vor, die sich aus deinen Korrekturen ergeben: unzuverlässige Regeln abschwächen, neue Stichwörter, Beispiele für die KI. Übernommen wird nur, was du ankreuzt. Frühere Stände bleiben nachvollziehbar.

Es zählt immer: deine Prüfung vor KI vor Regeln.

## 9. Auswerten und exportieren

**Auswerten** zeigt Zeitverlauf, Kategorien, Schweregrade, Themen, häufige Begriffe und ein Netz gemeinsam auftretender Begriffe. Jedes Diagramm gibt es als PNG (300 dpi), PDF und SVG.

- **Precision:** Wie viele der gemeldeten Kommentare sind wirklich Hass?
- **Recall:** Wie viele der wirklichen Hasskommentare wurden gefunden?
- **F1:** Mittelwert aus beiden.
- **Anteil (Rohwert)** enthält die Fehler der Automatik. Für die Arbeit eignet sich der **hochgerechnete Anteil** aus der Teststichprobe samt 95-%-Intervall.

**Belege und Export** bietet:

| Ausgabe | Inhalt | In die Arbeit? |
|---|---|---|
| Daten für die Arbeit (ZIP) | CSV, Excel, SPSS (`.sav`), R-Skript, Variablenliste; Namen ersetzt | ja, nach Durchsicht |
| Anonyme Abbildung (unter Prüfen) | Kommentar ohne Name und Profilbild | ja |
| Quellenbericht (PDF) | alle Belege einer ID **mit Klarnamen** | **nein**, nur für Prüfende |
| Entwurf für den Methodenteil (Word) | Text mit deinen echten Zahlen, Lücken sind markiert | als Rohfassung |

Wörtliche Zitate lassen sich über Suchmaschinen manchmal zurückverfolgen. Kürze oder umschreibe sie, wenn das ein Problem ist, oder exportiere ohne Kommentartexte.

## 10. Sicherung, Passwort, Datenschutz

**Wo liegen die Daten?** Im Ordner `Hasskommentar-Daten` in deinem Benutzerordner. Texte, Namen, Links und Bilder sind verschlüsselt. Unverschlüsselt bleiben Angaben ohne Kommentartext: Zeitpunkte, Likes, Kategorien, Personen-Kennungen wie `Person-82269837`, die Regeln und das Änderungsprotokoll mit den Namen der Codierenden.

> **Das Passwort lässt sich nicht zurücksetzen. Ohne Passwort sind die Daten verloren.** Bewahre es getrennt vom Rechner auf, zum Beispiel in einem Passwortmanager.

**Sichern:** Unter **Belege und Export → Sicherung anlegen**, am besten wöchentlich. Kopiere die Datei auf einen USB-Stick oder eine externe Festplatte. Lege den Datenordner nicht in OneDrive, iCloud oder Dropbox.

**Wiederherstellen:** Programm beenden. Den Ordner `forschung` in `Hasskommentar-Daten` umbenennen, zum Beispiel in `forschung-alt`. Einen neuen Ordner `forschung` anlegen und die Sicherung dort hinein entpacken, sodass `projekt.db` direkt darin liegt. Es gilt das Passwort vom Zeitpunkt der Sicherung.

**Dateien, die du herunterlädst, sind nicht mehr verschlüsselt.** Das gilt vor allem für Quellenberichte. Lösche sie, wenn du sie nicht mehr brauchst.

**Vor dem Sammeln klären** (diese Liste ist keine Rechtsberatung):

- Hasskommentare enthalten personenbezogene Daten, oft auch zu politischer Meinung oder Religion. Sprich mit der oder dem Datenschutzbeauftragten deiner Hochschule und, falls vorhanden, mit der Ethikkommission.
- Halte fest, auf welcher Rechtsgrundlage du arbeitest, wer Zugriff hat und wann du löschst.
- Prüfe, ob die Nutzungsbedingungen von Instagram zu deinem Vorgehen passen.
- Bei konkreten Drohungen: Überlege vorab mit deiner Betreuung, wann ihr Anzeige erstattet oder eine Meldestelle einschaltet.

**Achte auf dich.** Viele Hasskommentare am Stück zu lesen belastet. Plane Pausen und kurze Einheiten ein und sprich mit anderen darüber.

## 11. Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| „Es fehlt Python“, obwohl es installiert ist | Python neu installieren und den Haken bei **Add python.exe to PATH** setzen, dann den Rechner neu starten. |
| „Die Pakete ließen sich nicht laden“ | Internetverbindung prüfen. In Hochschulnetzen hilft oft ein anderes WLAN. |
| Der Browser öffnet sich nicht | Die Adresse aus dem schwarzen Fenster in den Browser kopieren, meist `http://127.0.0.1:8765/`. |
| „Der Instagram-Zugang ist abgelaufen“ | Neuen Schlüssel erzeugen (Abschnitt 4, ab Schritt 4). |
| „Dem Zugang fehlt eine Berechtigung“ | Schlüssel neu erzeugen und dabei den Zugriff auf Kommentare erlauben. |
| „Kommentare laut Instagram“ ist deutlich höher als „Erfasst“ | Verborgene und gelöschte Kommentare liefert Meta nicht mit. Fehlen fast alle, prüfe im Meta-Portal die Berechtigungen und ob die App veröffentlicht sein muss. Notiere die Lücke im Methodenteil. |
| „Metas Anfragelimit ist erreicht“ | Nichts tun. Das Programm macht später weiter, solange es geöffnet ist. |
| Kein Ollama-Modell in der Liste | Prüfen, ob Ollama läuft, und die Seite neu laden. |
| Auswahl der Themen wirkt beliebig | Die Themen brauchen mehr Material. Unter etwa 100 Hasskommentaren sind sie nur ein erster Eindruck. |

### Eine weitere Plattform ergänzen

Dafür braucht es etwas Python. Lege in `hka/quellen/` eine Datei nach dem Vorbild von `instagram.py` an und trage sie in `hka/quellen/__init__.py` ein. Der CSV-/JSON-Import nimmt auch jetzt schon Daten anderer Plattformen an, speichert sie aber als Instagram-Kommentare.
