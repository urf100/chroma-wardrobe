"""Anonymisierte Exporte (CSV, Excel, SPSS, R), Codierbögen und Entwurf des Methodenteils."""
import io
import re
import zipfile

import pandas as pd

from . import DEFINITIONEN, KATEGORIEN, KONSENS, MARKER, SCHWEREGRADE, VERSION, auswerten, ki, pruefen, regeln, text
from .db import kid, liste

_STEUER = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
BESCHRIFTUNG = {
    "id": "Kommentar-ID (Schlüssel zum Quellenarchiv)", "beitrag": "Beitrags-ID", "antwort_auf": "Antwort auf Kommentar-ID",
    "person": "Pseudonym der verfassenden Person", "zeit": "Verfasst am (Ortszeit)", "zeit_ungenau": "Zeit nur ungefähr bekannt",
    "abgerufen": "Abgerufen am (Ortszeit)", "erhebungsweg": "Erhebungsweg", "likes": "Likes", "quelle": "Herkunft des Urteils",
    "hass": "Hasskommentar", "verdacht": "Schwacher Regeltreffer (Verdacht)", "schwere": "Schweregrad (0 = kein Hasskommentar)",
    "sicherheit": "Sicherheit des Urteils (0-1; geprüft = 1)", **{k: "Kategorie " + n for k, n in KATEGORIEN.items()},
    **{k: "Marker " + n for k, n in MARKER.items()}, "uneinig": "Codierer uneinig, ohne Konsens", "text": "Kommentar, anonymisiert"}
JANEIN = {0: "nein", 1: "ja"}
BINAER = ["zeit_ungenau", "hass", "verdacht", *KATEGORIEN, *MARKER, "uneinig"]


def tabelle(p, basis="alle", mit_text=True) -> pd.DataFrame:
    df = auswerten.daten(p, basis, mit_text).drop(columns="nr")
    if mit_text:
        df["text"] = df["text"].map(lambda t: _STEUER.sub("", t))
    return df


def csv(df) -> bytes:
    d = df.copy()
    if "text" in d:
        # Excel würde Zellen mit = + - @ am Anfang als Formel ausführen
        d["text"] = d["text"].map(lambda t: "'" + t if t[:1] in "=+-@\t\r" else t)
    return d.to_csv(index=False, sep=";", date_format="%Y-%m-%d %H:%M:%S", lineterminator="\r\n").encode("utf-8-sig")


def _blatt(wb, titel, df):
    from openpyxl.styles import Alignment, Font
    from openpyxl.utils import get_column_letter
    ws = wb.create_sheet(titel)
    ws.append([str(c) for c in df.columns])
    for z in df.itertuples(index=False):
        ws.append([None if pd.isna(x) else x.to_pydatetime() if isinstance(x, pd.Timestamp) else
                   x.item() if hasattr(x, "item") else x for x in z])
    for zeile in ws.iter_rows(min_row=2):
        for c in zeile:
            if c.data_type == "f":
                c.data_type = "s"  # Text, der mit "=" beginnt, bleibt Text
    for c in ws[1]:
        c.font = Font(bold=True)
    ws.freeze_panes = "A2"
    if len(df):
        ws.auto_filter.ref = ws.dimensions
    for i, s in enumerate(df.columns, 1):
        w = max([len(str(s))] + [len(str(v)) for v in df[s].head(200)])
        ws.column_dimensions[get_column_letter(i)].width = min(70, w + 3)
        if s in ("text", "Text", "Beitrag", "Vorkommentar"):
            for c in ws[get_column_letter(i)][1:]:
                c.alignment = Alignment(wrap_text=True, vertical="top")
    return ws


def excel(p, basis="alle", mit_text=True) -> bytes:
    from openpyxl import Workbook
    df = tabelle(p, basis, mit_text)
    roh = auswerten.daten(p, basis)
    wb = Workbook()
    wb.remove(wb.active)
    k = auswerten.kennzahlen(p, roh)
    _blatt(wb, "Kennzahlen", pd.DataFrame([
        ("Kommentare", k["kommentare"]), ("davon Hasskommentare", k["hass"]),
        ("Anteil in %", round(100 * k["anteil"], 2) if k["anteil"] is not None else None), ("davon von Hand geprüft", k["geprueft"]),
        ("Verdachtsfälle", k["verdacht"]), ("Beiträge", k["beitraege"]), ("Pseudonyme", k["personen"]),
        *[(MARKER[m], n) for m, n in k["marker"].items()], ("frühester Kommentar", k["von"]), ("spätester Kommentar", k["bis"])],
        columns=["Kennzahl", "Wert"]))
    _blatt(wb, "Kommentare", df)
    _blatt(wb, "Kategorien", auswerten.haeufigkeiten(roh))
    _blatt(wb, "Kategorie x Grad", auswerten.kreuztabelle(roh).reset_index(names="Kategorie"))
    _blatt(wb, "Zeitverlauf", auswerten.verlauf(roh).reset_index())
    _blatt(wb, "Begriffe", auswerten.begriffstabelle(p, roh, 200))
    _blatt(wb, "Variablen", variablen(df))
    b = io.BytesIO()
    wb.save(b)
    return b.getvalue()


def variablen(df):
    def werte(s):
        if s in BINAER:
            return "0 = nein, 1 = ja"
        if s == "schwere":
            return "0 = kein Hasskommentar; " + "; ".join(f"{k} = {v}" for k, v in SCHWEREGRADE.items())
        return DEFINITIONEN.get(s, "")
    return pd.DataFrame([(s, BESCHRIFTUNG[s], werte(s)) for s in df.columns], columns=["Variable", "Bedeutung", "Werte"])


def spss(df) -> bytes:
    import os
    import tempfile

    import pyreadstat
    d = df.copy()
    for s in ("zeit", "abgerufen"):
        d[s] = pd.to_datetime(d[s])
    d["likes"] = d["likes"].astype(float)
    if "text" in d:  # SPSS erlaubt 32767 Byte je Textfeld
        d["text"] = d["text"].map(lambda t: t.encode()[:32000].decode(errors="ignore"))
    werte = {s: JANEIN for s in BINAER}
    werte["schwere"] = {0: "kein Hasskommentar", **{k: v[:120] for k, v in SCHWEREGRADE.items()}}
    with tempfile.TemporaryDirectory() as t:
        f = os.path.join(t, "kommentare.sav")
        pyreadstat.write_sav(d, f, column_labels=[BESCHRIFTUNG[s] for s in d.columns], variable_value_labels=werte,
                             variable_measure={**{s: "nominal" for s in BINAER}, "schwere": "ordinal"})
        with open(f, "rb") as h:
            return h.read()


R = '''# Einlesen der exportierten Kommentare in R (Basis-R, keine Pakete nötig)
# Diese Datei und kommentare.csv in denselben Ordner legen, Ordner als Arbeitsverzeichnis setzen.
d <- read.csv("kommentare.csv", sep = ";", dec = ".", fileEncoding = "UTF-8-BOM",
              stringsAsFactors = FALSE, na.strings = "")
d$zeit <- as.POSIXct(d$zeit, format = "%Y-%m-%d %H:%M:%S")
d$abgerufen <- as.POSIXct(d$abgerufen, format = "%Y-%m-%d %H:%M:%S")
ja_nein <- c({ja_nein})
d[ja_nein] <- lapply(d[ja_nein], factor, levels = 0:1, labels = c("nein", "ja"))
d$schwere <- factor(d$schwere, levels = 0:5, ordered = TRUE)

# Erste Übersicht
print(table(d$hass))
print(prop.table(table(d$hass)))
kategorien <- c({kategorien})
print(sapply(d[kategorien], function(x) sum(x == "ja")))
print(table(d$schwere[d$hass == "ja"], useNA = "ifany"))
'''


def paket(p, basis="alle", mit_text=True) -> bytes:
    """ZIP mit allen Formaten und Variablenliste."""
    df = tabelle(p, basis, mit_text)

    def q(x):
        return ", ".join(f'"{s}"' for s in x)
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("kommentare.csv", csv(df))
        z.writestr("auswertung.xlsx", excel(p, basis, mit_text))
        z.writestr("kommentare.sav", spss(df))
        z.writestr("einlesen.R", R.replace("{ja_nein}", q(BINAER)).replace("{kategorien}", q(KATEGORIEN)))
        z.writestr("variablen.csv", variablen(df).to_csv(index=False, sep=";").encode("utf-8-sig"))
        z.writestr("LIESMICH.txt", (
            f"Export vom {auswerten.heute()}, Version {VERSION}, Umfang: {'nur geprüfte' if basis == 'geprueft' else 'alle'} Kommentare\r\n\r\n"
            "Enthält keine Namen, Links oder Plattform-IDs. Erkannte Namen im Text sind ersetzt, einzelne können übersehen sein.\r\n"
            "Wörtliche Kommentare lassen sich über Suchmaschinen wiederfinden: vor Weitergabe prüfen.\r\n"
            "In der CSV steht vor Texten, die mit = + - @ beginnen, ein Apostroph als Schutz vor Excel-Formeln.\r\n").encode("utf-8-sig"))
    p.protokoll("export", None, {"umfang": basis, "zeilen": len(df), "mit_text": mit_text})
    return b.getvalue()


# ---------- Codierbogen für eine zweite Person ohne Programm ----------
_BOGEN = ["ID", "Beitrag", "Vorkommentar", "Text", "Hass (ja/nein)", *KATEGORIEN.values(), "Schweregrad (1-5)", *MARKER.values(), "Notiz"]


def codierbogen(p, stichprobe: int) -> bytes:
    from openpyxl import Workbook
    from openpyxl.worksheet.datavalidation import DataValidation
    anon = text.Anonymisierer(p)
    z = []
    for r in p.alle("SELECT f.kommentar nr, m.text, e.text eltern, b.text beitrag FROM stichprobe_faelle f JOIN mem.klar m ON m.nr=f.kommentar "
                    "JOIN kommentare k ON k.nr=f.kommentar LEFT JOIN mem.klar e ON e.nr=k.eltern LEFT JOIN mem.beitrag b ON b.nr=k.beitrag "
                    "WHERE f.stichprobe=? ORDER BY f.folge", (stichprobe,)):
        z.append([kid(r["nr"]), *(_STEUER.sub("", anon(r[s] or "")) for s in ("beitrag", "eltern", "text"))] + [None] * (len(_BOGEN) - 4))
    if not z:
        raise KeyError("Stichprobe nicht gefunden")
    wb = Workbook()
    wb.remove(wb.active)
    ws = _blatt(wb, "Codierung", pd.DataFrame(z, columns=_BOGEN))
    ende = len(z) + 1
    for formel, sp in (('"ja,nein"', "E"), ('"x"', "F"), ('"1,2,3,4,5"', "M"), ('"x"', "N")):
        v = DataValidation(type="list", formula1=formel, allow_blank=True, showErrorMessage=True)
        ws.add_data_validation(v)
        bis = {"F": "L", "N": "P"}.get(sp, sp)
        v.add(f"{sp}2:{bis}{ende}")
    for s in "FGHIJKLMNOP":
        ws.column_dimensions[s].width = 14
    _blatt(wb, "Codebuch", pd.DataFrame(
        [("Hass", "Abwertung, Ausgrenzung, Bedrohung oder Entmenschlichung; Verbreitung rechtsextremer Ideologie")] +
        [(KATEGORIEN[k], d) for k, d in DEFINITIONEN.items()] + [(f"Schweregrad {k}", d) for k, d in SCHWEREGRADE.items()] +
        [("Gegenrede", "widerspricht Hass oder schützt Betroffene"), ("Zitat", "gibt Hassrede wieder, ohne sie sich zu eigen zu machen"),
         ("Ironie", "erkennbar ironisch oder satirisch"), ("Ausfüllen", "Hass: ja/nein. Kategorien und Marker: x. Schweregrad nur bei „ja“.")],
        columns=["Merkmal", "Definition"]))
    b = io.BytesIO()
    wb.save(b)
    return b.getvalue()


def lies_codierbogen(p, daten: bytes, codierer: str) -> dict:
    from openpyxl import load_workbook
    try:
        ws = load_workbook(io.BytesIO(daten), read_only=True, data_only=True)["Codierung"]
    except Exception as e:
        raise ValueError("Das ist kein Codierbogen aus diesem Programm.") from e
    zeilen = list(ws.iter_rows(values_only=True))
    if not zeilen or list(zeilen[0][:len(_BOGEN)]) != _BOGEN:
        raise ValueError("Die Spalten des Codierbogens wurden verändert.")
    n, leer, fehler = 0, 0, []
    for z in zeilen[1:]:
        if not z[0]:
            continue
        d = dict(zip(_BOGEN, z))
        h = str(d["Hass (ja/nein)"] or "").strip().lower()
        if not h:
            leer += 1
            continue
        try:
            if h not in ("ja", "nein"):
                raise ValueError("Bei „Hass“ steht weder ja noch nein.")
            nr = int(str(z[0])[1:])
            def x(name):
                return bool(str(d[name] or "").strip())
            pruefen.codiere(p, nr, codierer, {"hass": h == "ja", "kategorien": [k for k, na in KATEGORIEN.items() if x(na)],
                                              "schwere": d["Schweregrad (1-5)"] or 0, "notiz": str(d["Notiz"] or ""),
                                              **{m: x(na) for m, na in MARKER.items()}}, True)
            n += 1
        except (ValueError, KeyError) as e:
            fehler.append(f"{z[0]}: {e}")
    return {"uebernommen": n, "leer": leer, "fehler": fehler}


# ---------- Methodenteil ----------
def _z(x, s=2):
    return "nicht berechenbar" if x is None else f"{x:.{s}f}".replace(".", ",")


def _intervall(k):
    return f" (95-%-KI {_z(k[0])} bis {_z(k[1])})" if k else ""


def methodenteil(p) -> list[tuple[str, str | list]]:
    """Abschnitte als (Art, Inhalt); Art: h, p, offen, tabelle. Alle Zahlen stammen aus dem Projekt."""
    df = auswerten.daten(p)
    k = auswerten.kennzahlen(p, df)
    a = []
    offen = lambda t: a.append(("offen", t))  # noqa: E731
    ab = lambda t: a.append(("p", t))  # noqa: E731
    a.append(("h", "Datengrundlage und Erhebung"))
    ab(f"Untersucht wurde die Frage: „{p.hole('forschungsfrage')}“ Grundlage sind {k['kommentare']} Kommentare zu {k['beitraege']} "
       f"Instagram-Beiträgen" + (f", verfasst zwischen dem {k['von']} und dem {k['bis']}" if k["von"] else "") +
       f". Die Erhebung läuft seit dem {'.'.join(reversed((p.hole('beginn') or '').split('-')))}; dieser Entwurf gibt den Stand vom {auswerten.heute()} wieder.")
    wege = dict(p.alle("SELECT weg, count(*) FROM kommentare WHERE geloescht=0 GROUP BY 1"))
    texte = {"API": "über die offizielle Graph API von Meta", "Handerfassung": "durch Handerfassung im Browser",
             "Import": "durch Import vorhandener Dateien", "Demo": "als erfundene Übungsdaten (nicht verwenden!)"}
    if wege:
        ab("Die Kommentare wurden erfasst: " + "; ".join(f"{texte.get(w, w)} (n = {n})" for w, n in sorted(wege.items())) + ".")
    ab("Metas Schnittstelle gibt Kommentartexte nur zu Beiträgen des eigenen Profi-Kontos aus. Kommentare unter fremden Beiträgen wurden daher von "
       "Hand erfasst." if wege.get("Handerfassung") else "Metas Schnittstelle gibt Kommentartexte nur zu Beiträgen des eigenen Profi-Kontos aus.")
    offen("Begründen Sie die Auswahl der Konten und Beiträge sowie den Zeitraum. Beschreiben Sie, nach welcher Regel bei der Handerfassung "
          "Kommentare aufgenommen wurden (z. B. alle Kommentare eines Beitrags). Wurden nur auffällige Kommentare erfasst, ist kein Anteil berechenbar.")
    laeufe = p.eins("SELECT count(*) n, sum(gefiltert) g FROM laeufe WHERE status='fertig'")
    if laeufe["n"]:
        ab(f"Es wurden {laeufe['n']} automatische Abrufe abgeschlossen. Bereits bekannte Kommentare wurden nicht erneut aufgenommen."
           + (f" {laeufe['g']} Kommentare lagen außerhalb der eingestellten Stichwörter oder des Zeitraums, waren leer und wurden nicht gespeichert."
              .replace("Zeitraums, waren leer", "Zeitraums oder waren leer") if laeufe["g"] else ""))
    ungenau = int(df["zeit_ungenau"].sum()) if len(df) else 0
    if ungenau or k["ohne_zeit"]:
        ab(f"Bei {ungenau} Kommentaren ist der Zeitpunkt nur ungefähr bekannt, bei {k['ohne_zeit']} fehlt er; Letztere sind im Zeitverlauf nicht enthalten.")
    a.append(("h", "Kategoriensystem"))
    ab("Als Hasskommentar gilt eine Äußerung, die Menschen wegen einer zugeschriebenen Gruppenzugehörigkeit abwertet, ausgrenzt, bedroht oder entmenschlicht, "
       "oder die rechtsextreme Ideologie verbreitet. Drohungen und Entmenschlichung zählen auch ohne Gruppenbezug. Mehrere Kategorien je Kommentar waren möglich.")
    a.append(("tabelle", [["Kategorie", "Definition"]] + [[KATEGORIEN[x], d] for x, d in DEFINITIONEN.items()]))
    ab("Der Schweregrad wurde fünfstufig erfasst: " + "; ".join(f"{n} = {d}" for n, d in SCHWEREGRADE.items()) + ". Gegenrede, Zitat und Ironie wurden gesondert markiert.")
    offen("Leiten Sie Definition und Kategorien aus der Fachliteratur her und belegen Sie sie.")
    a.append(("h", "Automatische Erkennung"))
    nr = p.eins("SELECT sum(art='stichwort') s, sum(art='regex') r, sum(art='emoji') e, sum(art='code') c, sum(art='marker') m, count(*) n FROM regeln WHERE aktiv=1")
    ab(f"Im ersten Schritt kam ein Regelwerk zum Einsatz (Stand {regeln.version(p)}, {nr['n']} aktive Regeln: {nr['s'] or 0} Stichwörter, {nr['r'] or 0} reguläre Ausdrücke, "
       f"{nr['e'] or 0} Emojis, {nr['c'] or 0} Codes, {nr['m'] or 0} Kontextmarker). Stichwörter wurden auch in abweichender Schreibung erkannt, etwa mit Ziffern statt Buchstaben, "
       "gesperrt oder mit Sternchen. Jede Regel trägt einen Sicherheitswert; ab einem Gesamtwert von 0,5 gilt ein Kommentar als Hasskommentar, darunter als Verdachtsfall.")
    modelle = p.alle("SELECT modell, version, count(*) n FROM automatik WHERE quelle='ki' AND aktiv=1 GROUP BY 1,2 ORDER BY 3 DESC")
    if modelle:
        extern = p.wert("SELECT sum(gesendet) FROM freigaben") or 0
        ab("Im zweiten Schritt ordnete ein Sprachmodell die Kommentare nach demselben Codebuch ein: " +
           "; ".join(f"{m['modell']} mit Anweisung Stand {m['version']} (n = {m['n']})" for m in modelle) +
           ". Es gab Kategorien, Schweregrad, Sicherheit und eine kurze Begründung aus. Liegt ein KI-Urteil vor, geht es dem Regelurteil vor. " +
           ("Texte gingen erst nach ausdrücklicher Freigabe und nach Entfernen von Kontonamen, Links und erkannten Personennamen an den externen Anbieter."
            if extern else "Die Klassifikation lief ausschließlich auf dem eigenen Rechner."))
        ab(f"Die Anweisung an das Modell enthielt {len(ki.prompt(p)['beispiele'])} geprüfte Beispiele aus dem Material (aktueller Stand {ki.prompt(p)['version']}).")
        gemischt = len(modelle) > 1
        if gemischt:
            offen("Es liegen Urteile verschiedener Modelle oder Anweisungsstände vor. Für die Endauswertung sollten alle Kommentare mit demselben Stand klassifiziert sein.")
    else:
        ab("Eine Klassifikation durch ein Sprachmodell wurde nicht vorgenommen.")
    a.append(("h", "Handcodierung und Übereinstimmung"))
    ab(f"{k['geprueft']} von {k['kommentare']} Kommentaren wurden von Hand geprüft. Für diese gilt das Urteil der Handcodierung, für alle übrigen das automatische.")
    cod = [r[0] for r in p.alle("SELECT codierer FROM codierungen WHERE codierer<>? GROUP BY 1 ORDER BY count(*) DESC", (KONSENS,))]
    if len(cod) >= 2:
        u = pruefen.uebereinstimmung(p, cod[0], cod[1])
        if u["n"]:
            h = u["zeilen"][0]
            ab(f"{u['n']} Kommentare wurden von zwei Personen unabhängig codiert. Die Übereinstimmung bei der Entscheidung „Hasskommentar ja/nein“ beträgt "
               f"{_z(100 * h['uebereinstimmung'], 1)} Prozent, Cohens Kappa {_z(h['kappa'])}{_intervall(h['ki'])}. "
               f"{len(u['uneinig'])} Kommentare wurden abweichend codiert, davon {sum(x['geklaert'] for x in u['uneinig'])} im Konsens entschieden.")
            a.append(("tabelle", [["Merkmal", "n", "Übereinstimmung", "Cohens Kappa"]] +
                      [[z["merkmal"], str(z["n"]), "–" if z["uebereinstimmung"] is None else _z(100 * z["uebereinstimmung"], 1) + " %", _z(z["kappa"])] for z in u["zeilen"]]))
            if u["blind"] < u["n"]:
                offen(f"Nur {u['blind']} von {u['n']} Doppelcodierungen entstanden nachweislich ohne Kenntnis des automatischen Urteils. Das ist als Einschränkung zu nennen.")
        else:
            offen("Es gibt noch keine doppelt codierten Kommentare.")
    else:
        offen("Eine Zweitcodierung fehlt noch. Ohne sie lässt sich die Zuverlässigkeit der Codierung nicht belegen.")
    a.append(("h", "Güte der automatischen Erkennung"))
    s = p.wert("SELECT nr FROM stichproben WHERE zweck='test' ORDER BY nr DESC LIMIT 1")
    g = pruefen.guete(p, s) if s else None
    if g and g["n"]:
        st = g["stichprobe"]
        ab(f"Zur Gütemessung wurde eine {'geschichtete' if st['methode'] == 'geschichtet' else 'einfache'} Zufallsstichprobe von {g['n'] + g['offen']} aus {st['grundgesamtheit']} "
           f"Kommentaren gezogen (Startwert {st['startwert']})" + (", je zur Hälfte aus automatisch auffälligen und unauffälligen Kommentaren, soweit vorhanden. "
           "Die ungleichen Auswahlwahrscheinlichkeiten sind durch Gewichte ausgeglichen" if st["methode"] == "geschichtet" else "") +
           ". Fälle dieser Stichprobe flossen nicht in die Verbesserung von Regeln oder Anweisung ein. Die Intervalle stammen aus 1000 Bootstrap-Ziehungen.")
        t = [["Verfahren", "n", "Precision", "Recall", "F1", "Makro-F1 der Kategorien"]]
        for v in g["verfahren"]:
            z = v["zeilen"][0]
            t.append([v["name"], str(v["n"]), *(_z(z[x]) + _intervall(z[x + "_ki"]).replace("95-%-KI ", "") for x in ("precision", "recall", "f1")), _z(v["macro_f1"])])
        a.append(("tabelle", t))
        ab(f"Hochgerechnet auf die Grundgesamtheit liegt der Anteil der Hasskommentare bei {_z(100 * g['praevalenz']['anteil'], 1)} Prozent "
           f"(95-%-KI {_z(100 * g['praevalenz']['ki'][0], 1)} bis {_z(100 * g['praevalenz']['ki'][1], 1)}).")
        if g["offen"]:
            offen(f"{g['offen']} Fälle der Stichprobe sind noch nicht codiert. Die Werte sind vorläufig.")
        if g["nicht_blind"]:
            offen(f"{g['nicht_blind']} Fälle wurden mit Kenntnis des automatischen Urteils geprüft. Das kann die Werte schönen.")
    else:
        offen("Die Güte wurde noch nicht gemessen. Bitte eine Teststichprobe ziehen und codieren.")
    a.append(("h", "Auswertung"))
    ab("Ausgewertet wurden Häufigkeiten, Zeitverlauf, Begriffe und Themen. Begriffe wurden je Kommentar einmal gezählt. Das Begriffsnetz verbindet Begriffe, die in mindestens zwei "
       "Hasskommentaren gemeinsam und häufiger als zufällig erwartet auftreten (positive punktweise Transinformation). Themen wurden mit nicht-negativer Matrixfaktorisierung auf "
       "TF-IDF-Werten bestimmt. Grundformen wurden nicht gebildet.")
    a.append(("h", "Datenschutz und Forschungsethik"))
    ab("Erhoben wurden nur die Kommentare und ihr unmittelbarer Zusammenhang. Zu den verfassenden Personen wurde nicht weiter recherchiert. Texte, Namen, Links und Screenshots liegen "
       "verschlüsselt (AES-256) auf einem lokalen Rechner; für die Auswertung wurden Namen durch Pseudonyme ersetzt. Jeder Beleg trägt eine SHA-256-Prüfsumme, jede Änderung steht in "
       "einem verketteten Protokoll.")
    offen("Ergänzen Sie Rechtsgrundlage (in Deutschland z. B. Art. 9 Abs. 2 lit. j DSGVO mit § 27 BDSG), Votum der Ethikkommission oder Datenschutzstelle, Löschfrist und "
          "Umgang mit wörtlichen Zitaten. Dies ist keine Rechtsberatung.")
    a.append(("h", "Grenzen"))
    ab("Gelöschte, verborgene oder von Instagram gefilterte Kommentare fehlen. Kommentare unter demselben Beitrag sind nicht unabhängig voneinander; einfache Konfidenzintervalle "
       "unterschätzen daher die Unsicherheit. Ironie, neue Codes und Andeutungen erkennen automatische Verfahren nur begrenzt.")
    a.append(("p", f"Software: Hasskommentar-Analyse, Version {VERSION}."))
    return a


def methodenteil_docx(p) -> bytes:
    from docx import Document
    from docx.enum.text import WD_COLOR_INDEX
    from docx.shared import Pt
    d = Document()
    d.styles["Normal"].font.name = "Calibri"
    d.styles["Normal"].font.size = Pt(11)
    d.add_heading("Methodisches Vorgehen (Entwurf)", 0)
    d.add_paragraph("Automatisch aus den Projektdaten erzeugt. Gelb markierte Stellen bitte selbst ergänzen.").runs[0].italic = True
    for art, i in methodenteil(p):
        if art == "h":
            d.add_heading(i, 1)
        elif art == "tabelle":
            t = d.add_table(len(i), len(i[0]), style="Light Grid Accent 1")
            for z, reihe in enumerate(i):
                for s, w in enumerate(reihe):
                    t.cell(z, s).text = w
            d.add_paragraph()
        else:
            r = d.add_paragraph().add_run(("[Ergänzen: " + i + "]") if art == "offen" else i)
            if art == "offen":
                r.font.highlight_color = WD_COLOR_INDEX.YELLOW
    b = io.BytesIO()
    d.save(b)
    return b.getvalue()
