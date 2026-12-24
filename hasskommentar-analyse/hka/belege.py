"""Quellenarchiv: Screenshots, Schwärzung, Prüfung der Unversehrtheit und PDF-Quellenberichte."""
import datetime as dt
import io
import json
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image, ImageDraw, ImageOps, UnidentifiedImageError
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image as Bild
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from . import KATEGORIEN, MARKER, VERSION, krypto, text
from .db import jetzt, kid, liste, lokal_text

MAX_BYTES = 25 * 1024 * 1024
AKTIONEN = {"erfasst": "Erfasst", "likes_aktualisiert": "Likes aktualisiert", "codiert": "Codiert",
            "codierung_geaendert": "Codierung geändert", "codierung_entfernt": "Codierung entfernt",
            "ki_klassifiziert": "KI-Klassifikation", "screenshot_zugeordnet": "Screenshot zugeordnet",
            "anhang_entfernt": "Bild entfernt", "anonyme_fassung": "Geschwärzte Fassung erstellt",
            "quellenbericht": "Quellenbericht erstellt", "geloescht": "Gelöscht",
            "abweichender_text_beim_erneuten_abruf": "Abweichender Text beim erneuten Abruf"}


def _pfad(p, nr):
    return p.ordner / "archiv" / f"{int(nr)}.hka"


def _lies_bild(daten: bytes) -> Image.Image:
    if len(daten) > MAX_BYTES:
        raise ValueError("Das Bild ist größer als 25 MB.")
    try:
        b = Image.open(io.BytesIO(daten))
        if b.format not in ("PNG", "JPEG", "WEBP"):
            raise ValueError("Bitte PNG, JPEG oder WebP verwenden.")
        b.load()
        return b
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as e:
        raise ValueError("Die Datei ist kein lesbares Bild.") from e


def _ablegen(p, kommentar, art, daten, bild, vollstaendig=0, original=None) -> int:
    with p.tx() as c:
        if not c.execute("SELECT 1 FROM kommentare WHERE nr=? AND geloescht=0", (kommentar,)).fetchone():
            raise KeyError("Kommentar nicht gefunden")
        h = krypto.sha256(daten)
        nr = c.execute("INSERT INTO anhaenge(kommentar,art,mime,sha256,breite,hoehe,vollstaendig,zeit,original) "
                       "VALUES(?,?,?,?,?,?,?,?,?)", (kommentar, art, Image.MIME[bild.format or "PNG"], h, *bild.size,
                                                     vollstaendig, jetzt(), original)).lastrowid
        tmp = _pfad(p, nr).with_suffix(".tmp")
        tmp.write_bytes(p.tresor.zu(daten, f"anhang{nr}"))
        tmp.replace(_pfad(p, nr))
        p.protokoll("screenshot_zugeordnet" if art == "screenshot" else "anonyme_fassung", kommentar,
                    {"anhang": nr, "sha256": h, "vollstaendig": bool(vollstaendig)})
        return nr


def screenshot(p, kommentar: int, daten: bytes, vollstaendig: bool) -> int:
    """Speichert die Originaldatei unverändert (Hash über genau diese Bytes)."""
    bild = _lies_bild(daten)
    doppelt = p.eins("SELECT kommentar FROM anhaenge WHERE sha256=? AND art='screenshot' AND kommentar=?",
                     (krypto.sha256(daten), kommentar))
    if doppelt:
        raise ValueError("Dieser Screenshot ist dem Kommentar schon zugeordnet.")
    return _ablegen(p, kommentar, "screenshot", daten, bild, int(vollstaendig))


def anhang(p, nr: int) -> tuple[bytes, dict]:
    r = p.eins("SELECT * FROM anhaenge WHERE nr=?", (nr,))
    if not r:
        raise KeyError("Bild nicht gefunden")
    return p.tresor.auf(_pfad(p, nr).read_bytes(), f"anhang{nr}"), dict(r)


def entferne_anhang(p, nr: int):
    with p.tx() as c:
        r = c.execute("SELECT * FROM anhaenge WHERE nr=?", (nr,)).fetchone()
        if not r:
            raise KeyError("Bild nicht gefunden")
        c.execute("DELETE FROM anhaenge WHERE nr=?", (nr,))
        p.protokoll("anhang_entfernt", r["kommentar"], {"anhang": nr, "sha256": r["sha256"]})
    _pfad(p, nr).unlink(missing_ok=True)


def schwaerze(p, nr: int, felder: list[dict]) -> int:
    """Erzeugt eine neue Bilddatei mit deckenden Flächen; Metadaten entfallen. Angaben relativ (0 bis 1)."""
    daten, r = anhang(p, nr)
    if not felder:
        raise ValueError("Bitte zuerst Name und Profilbild überdecken.")
    b = ImageOps.exif_transpose(_lies_bild(daten)).convert("RGB")
    neu = Image.new("RGB", b.size)
    neu.paste(b)
    z = ImageDraw.Draw(neu)
    for f in felder:
        x, y, w, h = (min(1.0, max(0.0, float(f[k]))) for k in ("x", "y", "w", "h"))
        z.rectangle((int(x * b.width), int(y * b.height), int((x + w) * b.width) + 1, int((y + h) * b.height) + 1), fill="#3a3a3a")
    puffer = io.BytesIO()
    neu.save(puffer, "PNG", dpi=(300, 300))
    neu.format = "PNG"
    return _ablegen(p, r["kommentar"], "anonym", puffer.getvalue(), neu, original=nr)


def pruefe_archiv(p) -> dict:
    """Rechnet alle Prüfsummen nach."""
    fehler, n, m = [], 0, 0
    for r in p.alle("SELECT nr FROM kommentare WHERE geloescht=0"):
        n += 1
        try:
            ok = p.pruefe_kommentar(r["nr"])
        except Exception:
            ok = False
        if not ok:
            fehler.append(f"{kid(r['nr'])}: Inhalt passt nicht zur Prüfsumme")
    for r in p.alle("SELECT * FROM anhaenge"):
        m += 1
        try:
            if krypto.sha256(anhang(p, r["nr"])[0]) != r["sha256"]:
                raise ValueError
        except Exception:
            fehler.append(f"{kid(r['kommentar'])}: Bild {r['nr']} fehlt oder ist beschädigt")
    pr = p.pruefe_protokoll()
    if not pr["ok"]:
        fehler.append("Änderungsprotokoll: " + pr["meldung"])
    return {"ok": not fehler, "kommentare": n, "bilder": m, "protokoll": pr["meldung"], "fehler": fehler}


# ---------- PDF ----------
def _schriften():
    if "HKA" in pdfmetrics.getRegisteredFontNames():
        return
    import matplotlib
    ttf = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
    pdfmetrics.registerFont(TTFont("HKA", ttf / "DejaVuSans.ttf"))
    pdfmetrics.registerFont(TTFont("HKA-Fett", ttf / "DejaVuSans-Bold.ttf"))
    pdfmetrics.registerFont(TTFont("HKA-Mono", ttf / "DejaVuSansMono.ttf"))
    pdfmetrics.registerFont(TTFont("HKA-Emoji", Path(__file__).parent / "schriften" / "NotoEmoji.ttf"))


def _satz(t: str) -> str:
    """Maskiert Sonderzeichen und schaltet je Zeichen auf die Emoji-Schrift um, wenn nötig."""
    grund = pdfmetrics.getFont("HKA").face.charToGlyph
    emoji = pdfmetrics.getFont("HKA-Emoji").face.charToGlyph
    aus = []
    for z in t:
        if z in "\ufe0f\u200d":
            continue
        if z == "\n":
            aus.append("<br/>")
        elif ord(z) in emoji and (ord(z) > 0x2BFF or ord(z) not in grund):
            aus.append(f'<font name="HKA-Emoji">{z}</font>')
        elif ord(z) in grund:
            aus.append(escape(z))
        else:
            aus.append(f"[U+{ord(z):04X}]")
    return "".join(aus)


def _details(aktion, d):
    d = json.loads(d)
    if aktion in ("codiert", "codierung_geaendert"):
        def kurz(x):
            if not x["hass"]:
                m = "kein Hass"
            else:
                m = "Hass, Grad " + str(x["schwere"]) + ": " + (", ".join(KATEGORIEN[k] for k in liste(x["kategorien"])) or "ohne Kategorie")
            return m + "".join(f", {MARKER[k]}" for k in MARKER if x[k])
        return f"{d['codierer']}: " + (kurz(d["alt"]) + " → " if "alt" in d else "") + kurz(d["neu"]) + (" (blind)" if d.get("blind") else "")
    if aktion == "ki_klassifiziert":
        return f"{d['modell']}, {d['anbieter']}: " + (", ".join(KATEGORIEN[k] for k in liste(d["kategorien"])) if d["hass"] else "kein Hass")
    if aktion == "likes_aktualisiert":
        return f"{d['von']} → {d['auf']}"
    return ", ".join(f"{k}: {v}" for k, v in d.items() if v not in (None, "", False))


def quellenbericht(p, nrn: list[int]) -> bytes:
    """Interner Beleg mit Klarnamen: ein Abschnitt je Kommentar-ID."""
    if not nrn:
        raise ValueError("Bitte mindestens einen Kommentar wählen.")
    _schriften()
    n = ParagraphStyle("n", fontName="HKA", fontSize=9, leading=13, alignment=TA_LEFT, wordWrap="CJK")
    klein = ParagraphStyle("k", parent=n, fontSize=7.5, leading=10)
    mono = ParagraphStyle("m", parent=klein, fontName="HKA-Mono", fontSize=7)
    h1 = ParagraphStyle("h1", parent=n, fontName="HKA-Fett", fontSize=16, leading=22, spaceAfter=6)
    h2 = ParagraphStyle("h2", parent=n, fontName="HKA-Fett", fontSize=10.5, leading=15, spaceBefore=12, spaceAfter=5)
    zitat = ParagraphStyle("z", parent=n, fontSize=10.5, leading=15, leftIndent=8, borderPadding=6, backColor=colors.HexColor("#f4f4f4"))
    fluss, breite = [], A4[0] - 4 * cm

    def tab(zeilen, breiten, stil=()):
        t = Table(zeilen, colWidths=breiten, repeatRows=0)
        t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), .4, colors.HexColor("#dedede")),
                               ("LEFTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 3), *stil]))
        return t
    for i, nr in enumerate(nrn):
        if i:
            fluss.append(PageBreak())
        b = p.beleg(nr)
        k = p.eins("SELECT * FROM kommentare WHERE nr=?", (nr,))
        bt = p.eins("SELECT m.*, b.zeit, b.abgerufen FROM beitraege b JOIN mem.beitrag m ON m.nr=b.nr WHERE b.nr=?", (k["beitrag"],))
        ok = p.pruefe_kommentar(nr)
        fluss += [Paragraph(f"Quellenbericht {kid(nr)}", h1)]
        link = b["link"] or "nicht vorhanden"
        zeilen = [("Kommentar-ID", kid(nr)), ("ID der Plattform", "keine (Prüfwert aus Inhalt)" if b["extern"].startswith("h-") else b["extern"]),
                  ("Plattform", b["plattform"].capitalize()), ("Link", link), ("Verfasst von", "@" + b["verfasser"] if b["verfasser"] else "nicht erfasst"),
                  ("Verfasst am", lokal_text(b["zeit"]) + (" (ungefähr, aus relativer Angabe)" if k["zeit_ungenau"] else "")),
                  ("Abgerufen am", lokal_text(b["abgerufen"])), ("Erhebungsweg", b["weg"]),
                  ("Likes beim Abruf", "nicht erfasst" if b["likes_bei_abruf"] is None else str(b["likes_bei_abruf"]))]
        inhalt = []
        for a, w in zeilen:
            w = _satz(w)
            if a == "Link" and link.startswith("https://"):
                w = f'<link href="{escape(link, {chr(34): "&quot;"})}" color="#1b64be">{w}</link>'
            inhalt.append([Paragraph(a, klein), Paragraph(w, n)])
        fluss.append(tab(inhalt, [3.6 * cm, breite - 3.6 * cm]))
        fluss += [Paragraph("Wortlaut", h2), Paragraph(_satz(b["text"]), zitat)]
        if bt or k["eltern"]:
            fluss.append(Paragraph("Zusammenhang", h2))
            if bt:
                fluss.append(Paragraph(f"<b>Beitrag</b> von {_satz('@' + bt['kanal']) if bt['kanal'] else 'unbekannt'}, {lokal_text(bt['zeit']) if bt['zeit'] else 'Zeitpunkt unbekannt'}: "
                                       f"{_satz((bt['text'] or 'ohne Text')[:1200])}<br/>{_satz(bt['link'] or '')}", klein))
            if k["eltern"]:
                try:
                    e = p.beleg(k["eltern"])
                    fluss += [Spacer(1, 4), Paragraph(f"<b>Antwort auf {kid(k['eltern'])}</b> (@{_satz(e['verfasser'])}): {_satz(e['text'][:1200])}", klein)]
                except KeyError:
                    fluss.append(Paragraph(f"Antwort auf {kid(k['eltern'])} (gelöscht)", klein))
        for a in p.alle("SELECT * FROM anhaenge WHERE kommentar=? AND art='screenshot' ORDER BY nr", (nr,)):
            d, _ = anhang(p, a["nr"])
            bild = ImageOps.exif_transpose(_lies_bild(d)).convert("RGB")
            f = min(breite / bild.width, 11 * cm / bild.height, .75)
            puffer = io.BytesIO()
            bild.save(puffer, "JPEG", quality=92)
            puffer.seek(0)
            fluss += [Paragraph(f"Screenshot {a['nr']}", h2), Bild(puffer, bild.width * f, bild.height * f, hAlign="LEFT"),
                      Paragraph(f"Zugeordnet am {lokal_text(a['zeit'])}. " + ("Name und Profilbild sichtbar (laut Angabe beim Zuordnen)."
                                if a["vollstaendig"] else "Ohne Bestätigung, dass Name und Profilbild sichtbar sind."), klein),
                      Paragraph(f"SHA-256 der Originaldatei: {a['sha256']}<br/>Nachgerechnet: "
                                f"{'stimmt überein' if krypto.sha256(d) == a['sha256'] else 'ABWEICHUNG'}", mono)]
        fluss += [Paragraph("Prüfsumme des Datensatzes", h2),
                  Paragraph(f"SHA-256: {k['sha256']}<br/>Nachgerechnet: {'stimmt überein' if ok else 'ABWEICHUNG'}", mono),
                  Paragraph("Änderungsprotokoll", h2)]
        prot = [[Paragraph(f"<b>{x}</b>", klein) for x in ("Zeit", "Wer", "Was", "Einzelheiten")]]
        for r in p.alle("SELECT * FROM protokoll WHERE kommentar=? ORDER BY nr", (nr,)):
            prot.append([Paragraph(_satz(x), klein) for x in (lokal_text(r["zeit"]), r["wer"], AKTIONEN.get(r["aktion"], r["aktion"]),
                                                              _details(r["aktion"], r["details"]))])
        fluss.append(tab(prot, [2.9 * cm, 2.5 * cm, 3.6 * cm, breite - 9 * cm]))
        p.protokoll("quellenbericht", nr)
    erstellt = dt.datetime.now().strftime("%d.%m.%Y %H:%M")

    def fuss(c, doc):
        c.saveState()
        c.setFont("HKA", 7)
        c.setFillColor(colors.HexColor("#666666"))
        c.drawString(2 * cm, 1.2 * cm, "Vertraulich: enthält personenbezogene Daten. Nicht in die Arbeit übernehmen.")
        c.drawRightString(A4[0] - 2 * cm, 1.2 * cm, f"Erstellt am {erstellt} · Version {VERSION} · Seite {doc.page}")
        c.restoreState()
    aus = io.BytesIO()
    SimpleDocTemplate(aus, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=1.8 * cm, bottomMargin=2 * cm,
                      title="Quellenbericht " + ", ".join(kid(x) for x in nrn[:5])).build(fluss, onFirstPage=fuss, onLaterPages=fuss)
    return aus.getvalue()


def abbildung(p, nr: int, pseudonym="Person A", wortlaut=None, format="png") -> bytes:
    from . import diagramme
    k = p.eins("SELECT zeit, likes FROM kommentare WHERE nr=? AND geloescht=0", (nr,))
    if not k:
        raise KeyError("Kommentar nicht gefunden")
    t = text.Anonymisierer(p)(wortlaut or p.beleg(nr)["text"])
    from .db import lokal
    z = lokal(k["zeit"])
    return diagramme.karte(t, pseudonym or "Person A", z.strftime("%m/%Y") if z else "ohne Datum", None, format)
