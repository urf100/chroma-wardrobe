import io
import re
import zipfile

import numpy as np
import pandas as pd
import pyreadstat
import pytest
from openpyxl import load_workbook
from PIL import Image
from pypdf import PdfReader

from hka import KATEGORIEN, auswerten, belege, demo, diagramme, export, pruefen


def png(farbe="white", groesse=(400, 200)):
    b = io.BytesIO()
    Image.new("RGB", groesse, farbe).save(b, "PNG")
    return b.getvalue()


@pytest.fixture
def voll(p):
    demo.lade(p)
    return p


def test_kennzahlen_verlauf_kreuztabelle(p, neu):
    neu("Hallo", zeit="2026-12-01T10:00:00Z")
    neu("Ausländer raus", zeit="2026-12-03T10:00:00Z")
    neu("ohne Zeit", zeit=None)
    df = auswerten.daten(p)
    k = auswerten.kennzahlen(p, df)
    assert (k["kommentare"], k["hass"], k["ohne_zeit"]) == (3, 1, 1)
    v = auswerten.verlauf(df)
    assert list(v["alle"]) == [1, 0, 1] and list(v["hass"]) == [0, 0, 1] and np.isnan(v["anteil"].iloc[1])
    assert auswerten.kreuztabelle(df).loc["Rassismus", 3] == 1
    assert auswerten.wilson(1, 2) == pytest.approx([.0945, .9055], abs=1e-3)


def test_themen_trennen_wortfelder(p, neu):
    for i in range(30):
        neu("Ausländer raus Flüchtlingsheim Grenze" if i % 2 else "Abschaum Regierung Steuern Bonzen")
    t = auswerten.themen(p, auswerten.daten(p), 2)["themen"]
    a, b = ({w for w, _ in x["begriffe"]} for x in t)
    assert len(t) == 2 and not a & b


@pytest.mark.parametrize("name", list(diagramme.BILDER))
def test_diagramme(voll, name):
    df = auswerten.daten(voll)
    f = diagramme.BILDER[name][1]
    b = diagramme.zeichne(f, voll, df, format="png")
    im = Image.open(io.BytesIO(b))
    assert im.info["dpi"][0] == pytest.approx(300, abs=1) and im.width > 1500
    assert diagramme.zeichne(f, voll, df, format="pdf")[:4] == b"%PDF"
    assert diagramme.zeichne(f, voll, df.head(0)) is None


def test_export_anonym_und_lesbar(voll, tmp_path):
    nr = voll.speichere_kommentar({"extern": "f", "text": "=1+1 böse 😍\x07 @geheim", "verfasser": "klar_name", "link": "https://www.instagram.com/p/Z/c/5/"}, None, "Import")[0]
    z = zipfile.ZipFile(io.BytesIO(export.paket(voll)))
    csv = z.read("kommentare.csv").decode("utf-8-sig")
    wb = load_workbook(io.BytesIO(z.read("auswertung.xlsx")))
    alles = csv + "".join(str(c) for ws in wb for r in ws.iter_rows(values_only=True) for c in r)
    for weg in ("klar_name", "geheim", "instagram.com", "demo_konto", "demo_zeitung", "demo_freund"):
        assert weg not in alles
    d = pd.read_csv(io.StringIO(csv), sep=";")
    assert len(d) == 321 and d["text"].iloc[-1].startswith("'=1+1")
    ws = wb["Kommentare"]
    assert ws.max_row == 322 and ws.cell(322, ws.max_column).data_type == "s"
    (tmp_path / "a.sav").write_bytes(z.read("kommentare.sav"))
    s, m = pyreadstat.read_sav(tmp_path / "a.sav")
    assert len(s) == 321 and m.column_names_to_labels["hass"] == "Hasskommentar" and m.variable_value_labels["schwere"][5].startswith("Gewalt")
    assert s["hass"].sum() == d["hass"].sum() and s["zeit"].notna().sum() == 320
    assert s["text"].iloc[-1].startswith("=1+1 böse 😍") and nr


def test_leerer_export(p):
    assert export.paket(p) and export.methodenteil_docx(p)


def test_codierbogen_hin_und_zurueck(voll):
    s = pruefen.ziehe_stichprobe(voll, "Z", 6)
    b = export.codierbogen(voll, s)
    wb = load_workbook(io.BytesIO(b))
    ws = wb["Codierung"]
    ws["E2"], ws["F2"], ws["M2"], ws["N2"] = "ja", "x", 4, "x"
    ws["E3"] = "nein"
    ws["E4"] = "ja"  # Schweregrad fehlt
    aus = io.BytesIO()
    wb.save(aus)
    r = export.lies_codierbogen(voll, aus.getvalue(), "Codierer 2")
    assert r["uebernommen"] == 2 and r["leer"] == 3 and "Schweregrad" in r["fehler"][0]
    c = voll.eins("SELECT * FROM codierungen WHERE kommentar=?", (int(ws["A2"].value[1:]),))
    assert (c["kategorien"], c["schwere"], c["gegenrede"], c["blind"]) == (",rassismus,", 4, 1, 1)


def test_methodenteil_nennt_echte_zahlen(voll):
    t = "\n".join(str(i) for _, i in export.methodenteil(voll))
    assert "320 Kommentare" in t and "Zweitcodierung fehlt" in t and "Güte wurde noch nicht" in t
    s = pruefen.ziehe_stichprobe(voll, "T", 30)
    for f in voll.alle("SELECT kommentar FROM stichprobe_faelle WHERE stichprobe=?", (s,)):
        for c in ("Codierer 1", "Codierer 2"):
            pruefen.codiere(voll, f[0], c, {"hass": f[0] % 3 == 0, "kategorien": ["drohung"], "schwere": 5}, True)
    t = "\n".join(str(i) for _, i in export.methodenteil(voll))
    assert "Cohens Kappa 1,00" in t and "Precision" in t and "None" not in t and not re.search(r"\bnan\b", t)


def test_screenshot_schwaerzen_und_bericht(p, neu):
    e = neu("Der Ausgangskommentar", verfasser="frager")
    nr = neu("So ein <b>Abschaum</b> & Co 🧃😍 日本", verfasser="taeter_77", eltern="E1")
    original = png("red")
    a = belege.screenshot(p, nr, original, True)
    assert original not in (p.ordner / "archiv" / f"{a}.hka").read_bytes()
    with pytest.raises(ValueError):
        belege.screenshot(p, nr, original, True)
    with pytest.raises(ValueError):
        belege.screenshot(p, nr, b"<svg/>", True)
    s = belege.schwaerze(p, a, [{"x": 0, "y": 0, "w": .5, "h": 1}])
    im = Image.open(io.BytesIO(belege.anhang(p, s)[0]))
    assert im.getpixel((10, 100)) == (58, 58, 58) and im.getpixel((390, 100)) == (255, 0, 0)
    r = PdfReader(io.BytesIO(belege.quellenbericht(p, [nr, e])))
    t = re.sub(r"\s+", "", "".join(s.extract_text() for s in r.pages))
    for soll in ("QuellenberichtK000002", "taeter_77", "<b>Abschaum</b>&Co", "/c/2/", "stimmtüberein", "Vertraulich", "K000001", "[U+65E5]", p.eins("SELECT sha256 FROM anhaenge")[0]):
        assert re.sub(r"\s+", "", soll) in t, soll
    assert "ABWEICHUNG" not in t and len(r.pages[0].images) == 1
    assert belege.pruefe_archiv(p)["ok"]
    f = p.ordner / "archiv" / f"{a}.hka"
    f.write_bytes(f.read_bytes()[:-1] + b"x")
    assert not belege.pruefe_archiv(p)["ok"]
    p.loesche_kommentar(nr, "Antrag")
    assert not list((p.ordner / "archiv").iterdir()) and belege.pruefe_archiv(p)["ok"]


def test_abbildung(p, neu):
    nr = neu("Text von $x$ @wer")
    assert belege.abbildung(p, nr)[:4] == b"\x89PNG" and KATEGORIEN
