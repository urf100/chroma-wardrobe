# Hasskommentar-Analyse

Lokales Programm für wissenschaftliche Arbeiten über Hasskommentare auf Instagram: sammeln, erkennen, prüfen, auswerten, belegen. Läuft unter Windows, macOS und Linux.

**Start:** `start.bat` (Windows), `start.command` (macOS) oder `start.sh` (Linux). Nötig ist Python 3.11 oder neuer.

**Alles Weitere steht in der [Anleitung](ANLEITUNG.md).**

- Alle Daten bleiben verschlüsselt auf dem eigenen Rechner, standardmäßig in `~/Hasskommentar-Daten`.
- Dokumentiert werden Kommentare, ohne Zusatzrecherche zu den Verfassern.
- Kommentartexte gibt Metas Schnittstelle nur zu Beiträgen des eigenen Profi-Kontos heraus. Für fremde Konten gibt es Handerfassung und Import.

## Für Entwickler

```
pip install -r requirements-dev.txt
python -m pytest -n auto tests
python tests/startprobe.py                              # Start über die Startdatei
python tests/e2e.py http://127.0.0.1:8765 bilder/       # Rundgang im Browser, Datenordner muss leer sein; braucht Playwright
```

Die Startliste der Regeln (`hka/startregeln.json`) enthält beleidigende Begriffe, weil sie diese erkennen soll.
