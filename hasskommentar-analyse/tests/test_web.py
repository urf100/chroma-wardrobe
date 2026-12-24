import io
import time

import pytest
from conftest import PW
from test_ausgabe import png

from hka import ki, web

K = {"X-HKA": "1", "X-Codierer": "Codierer%201"}


@pytest.fixture
def app(tmp_path):
    a = web.erzeuge(tmp_path)
    yield a
    a.hka.sperre()


@pytest.fixture
def c(app):
    c = app.test_client()
    r = c.post("/api/entsperren", json={"projekt": "demo", "passwort": PW, "neu": True}, headers=K)
    assert r.status_code == 200, r.json
    return c


def test_schutz(app, c):
    fremd = app.test_client()
    assert fremd.get("/api/kommentare").status_code == 401
    assert c.post("/api/sperren").status_code == 403
    assert c.get("/api/kommentare", headers={"Host": "boese.example"}).status_code == 403
    assert "default-src 'none'" in c.get("/").headers["Content-Security-Policy"]
    c.post("/api/einstellungen", json={"instagram": {"token": "GEHEIM"}, "ki": {"extern_schluessel": "sk-GEHEIM"}}, headers=K)
    assert "GEHEIM" not in c.get("/api/einstellungen").text
    assert c.post("/api/einstellungen", json={"ki": {"ollama_url": "http://1.2.3.4"}}, headers=K).status_code == 400
    c.post("/api/sperren", headers=K)
    assert c.get("/api/kommentare").status_code == 401
    assert fremd.post("/api/entsperren", json={"projekt": "demo", "passwort": "x"}, headers=K).json["fehler"] == "Das Passwort ist falsch."


@pytest.mark.parametrize("q,pruefe", [
    ("suche=abschaum", lambda z: "abschaum" in z["text"].lower()), ("suche=%22%27)%20OR", None), ("suche=%25", None), ("urteil=hass", lambda z: z["hass"]),
    ("urteil=verdacht", lambda z: z["verdacht"]), ("kategorie=drohung&schwere=5", lambda z: "drohung" in z["kategorien"]), ("marker=gegenrede", lambda z: z["gegenrede"]),
    ("status=offen&ordnung=unsicher&bild=ohne&von=2020-01-01&bis=2030-01-01&quelle=Regeln&beitrag=1", lambda z: True)])
def test_filter(c, q, pruefe):
    d = c.get("/api/kommentare?" + q).json
    if pruefe:
        assert 0 < len(d["zeilen"]) <= d["anzahl"] < 320 and all(pruefe(z) for z in d["zeilen"])
    else:
        assert d["anzahl"] == 0


def test_blind_ueber_die_schnittstelle(c):
    s = c.post("/api/stichproben", json={"name": "T", "umfang": 5, "zweck": "test", "methode": "geschichtet"}, headers=K).json["nr"]
    z = c.get(f"/api/kommentare?stichprobe={s}&codierer=Codierer 1").json["zeilen"]
    assert len(z) == 5 and all(x["blind"] and "hass" not in x for x in z)
    u = f"/api/kommentare/{z[0]['nr']}"
    d = c.get(u + "?codierer=Codierer 1").json
    assert d["blind"] and not {"automatik", "codierungen", "funde"} & d.keys()
    c.post(u + "/codierung", json={"codierer": "Codierer 1", "hass": False}, headers=K)
    assert "automatik" in c.get(u + "?codierer=Codierer 1").json
    assert "automatik" not in c.get(u + "?codierer=Codierer 2").json


def test_namen_nur_auf_wunsch(c):
    nr = c.get("/api/kommentare").json["zeilen"][0]["nr"]
    assert "demo_konto" not in c.get(f"/api/kommentare/{nr}").text and "demo_konto" in c.get(f"/api/kommentare/{nr}?klar=1").text


def test_belege_und_ausgaben(c):
    r = c.post("/api/kommentare/1/screenshot", data={"datei": (io.BytesIO(png()), "a.png"), "vollstaendig": "1"}, headers=K)
    assert c.get(f"/api/anhaenge/{r.json['nr']}").data == png()
    for u in ("uebersicht", "auftraege", "regeln", "ki", "vorschlaege", "auswertung", "auswertung?basis=geprueft", "bild/verlauf.svg", "export/paket", "export/methodenteil",
              "export/methodenteil?vorschau=1", "export/quellenbericht?ids=K000001,K000002", "protokoll", "sicherung", "kappa?a=Codierer 1&b=Codierer 2"):
        assert c.get("/api/" + u).status_code == 200, u
    assert c.get("/api/bild/verlauf.svg?basis=geprueft").status_code == 204
    assert c.get("/api/export/quellenbericht?ids=K999999").status_code == 404 and c.get("/api/kommentare/999999").status_code == 404
    assert c.post("/api/archiv/pruefen", headers=K).json["ok"]


def test_externe_ki_verlangt_zustimmung(c, app, monkeypatch):
    from test_erkennen import Falle
    f = Falle()
    monkeypatch.setattr(ki, "externer_client", lambda p: f)
    v = c.post("/api/ki/extern/vorschau", json={"hoechstens": 3}, headers=K).json
    assert v["anzahl"] == 3 and not f.anfragen
    assert c.post("/api/ki/extern/start", json={"schluessel": v["schluessel"]}, headers=K).status_code == 400 and not f.anfragen
    assert c.post("/api/ki/extern/start", json={"schluessel": v["schluessel"], "zustimmung": True}, headers=K).status_code == 200
    for _ in range(100):
        if not c.get("/api/ki").json["zustand"]["laeuft"]:
            break
        time.sleep(.05)
    assert [a["messages"][0]["content"] for a in f.anfragen] == [x["inhalt"] for x in v["faelle"]]
    assert c.post("/api/ki/extern/start", json={"schluessel": v["schluessel"], "zustimmung": True}, headers=K).status_code == 400


def test_import_ueber_die_schnittstelle(c):
    v = c.post("/api/import/vorschau", data={"datei": (io.BytesIO("id;text\n1;Hallo\n2;Ausländer raus".encode()), "a.csv")}, headers=K).json
    assert c.post("/api/import", json={"schluessel": v["schluessel"], "zuordnung": v["zuordnung"]}, headers=K).json["neu"] == 2
