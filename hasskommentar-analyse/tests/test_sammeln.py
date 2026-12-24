"""Sammeln gegen einen nachgebauten Graph-API-Server (echte HTTP-Anfragen, keine echten Meta-Daten)."""
import http.server
import json
import threading
import time
from urllib.parse import parse_qs, urlparse

import pytest

from hka import sammeln
from hka.quellen import datei
from hka.quellen.instagram import Instagram


class Meta:
    def __init__(self):
        self.medien = {str(100 + i): {"caption": f"Beitrag {i} #thema", "n": 0, "k": []} for i in range(1, 6)}
        self.anfragen, self.stoerung = [], {}
        self.nr = 17000

    def kommentar(self, medium, text, eltern=None, zeit="2026-12-24T12:00:00+0000"):
        self.nr += 1
        k = {"id": str(self.nr), "text": text, "timestamp": zeit, "username": f"nutzer_{self.nr}", "like_count": 1, "r": []}
        (next(x for x in self.medien[medium]["k"] if x["id"] == eltern)["r"] if eltern else self.medien[medium]["k"]).insert(0, k)
        return k["id"]

    def seite(self, liste, q, groesse, f):
        a = int(q.get("after", ["0"])[0])
        d = {"data": [f(x) for x in liste[a:a + groesse]], "paging": {"cursors": {"after": str(a + groesse)}}}
        if a + groesse < len(liste):
            d["paging"]["next"] = "https://…"
        return d

    def antwort(self, pfad, q):
        self.anfragen.append((pfad, q))
        if (s := self.stoerung.get(len(self.anfragen))):
            return s
        if q["access_token"] != ["TOKEN"]:
            return 400, {"error": {"code": 190, "message": "bad TOKEN"}}
        t = pfad.strip("/").split("/")[1:]
        blank = lambda k: {x: k[x] for x in ("id", "text", "timestamp", "username", "like_count")}
        med = lambda i: {"id": i, "caption": self.medien[i]["caption"], "permalink": f"https://www.instagram.com/p/C{i}/",
                         "timestamp": "2026-12-20T10:00:00+0000", "username": "mein_konto", "like_count": 9,
                         "comments_count": sum(1 + len(k["r"]) for k in self.medien[i]["k"])}
        if t == ["me", "media"]:
            return 200, self.seite(list(self.medien), q, 2, med)
        if t[-1] == "comments":
            return 200, self.seite(self.medien[t[0]]["k"], q, 3, lambda k: {**blank(k), **({"replies": self.seite(k["r"], {}, 2, blank)} if k["r"] else {})})
        if t[-1] == "replies":
            k = next(k for m in self.medien.values() for k in m["k"] if k["id"] == t[0])
            return 200, self.seite(k["r"], q, 2, blank)
        if "business_discovery" in q.get("fields", [""])[0]:
            f = q["fields"][0]
            a = f.split("after(")[1].split(")")[0] if "after(" in f else "0"
            s = self.seite(list(self.medien), {"after": [a]}, 2, med)
            s["paging"].pop("next", None)
            return 200, {"business_discovery": {"media": s}}
        if t == ["ig_hashtag_search"]:
            return 200, {"data": [{"id": "55"}]}
        if t == ["55", "recent_media"]:
            return 200, self.seite(["101"], q, 50, med)
        return 404, {"error": {"code": 100, "message": "unbekannt"}}


@pytest.fixture
def meta(monkeypatch, p):
    m = Meta()

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            u = urlparse(self.path)
            status, d = m.antwort(u.path, parse_qs(u.query))
            b = json.dumps(d).encode()
            self.send_response(status)
            self.send_header("content-length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def log_message(self, *a):
            pass
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{s.server_port}"
    monkeypatch.setattr(Instagram, "hosts", {"instagram": url, "facebook": url})
    p.setze("instagram", {"zugang": "instagram", "token": "TOKEN"})
    yield m
    s.shutdown()


def auftrag(p, **a):
    return sammeln.lege_auftrag_an(p, "instagram", "Test", {"art": "eigene", **a}, 0)


def lauf(p, a):
    n = sammeln.starte(p, a)
    sammeln.fuehre_aus(p, n, pause=0)
    return dict(p.eins("SELECT * FROM laeufe WHERE nr=?", (n,)))


def fuelle(m):
    for i in range(7):
        k = m.kommentar("101", f"Kommentar {i}")
    for i in range(5):
        m.kommentar("101", f"Antwort {i}", eltern=k)
    m.kommentar("104", "Einzelner Kommentar")


def test_vollstaendig_und_nur_neues(p, meta):
    fuelle(meta)
    a = auftrag(p)
    r = lauf(p, a)
    assert (r["status"], r["neu"], r["beitraege"]) == ("fertig", 13, 5), r
    kind = p.eins("SELECT k.*, m.link FROM kommentare k JOIN mem.klar m USING(nr) WHERE m.text='Antwort 0'")
    assert p.beleg(kind["eltern"])["text"] == "Kommentar 6" and "/p/C101/c/" in kind["link"] and "/r/" in kind["link"]
    n = len(meta.anfragen)
    assert lauf(p, a)["neu"] == 0
    assert not any("comments" in x[0] for x in meta.anfragen[n:]), "unveränderte Beiträge dürfen nicht erneut geladen werden"
    meta.kommentar("104", "Nachzügler")
    n = len(meta.anfragen)
    assert lauf(p, a)["neu"] == 1
    assert sum("comments" in x[0] for x in meta.anfragen[n:]) == 1


@pytest.mark.parametrize("bei", range(1, 11))
def test_fortsetzen_nach_abbruch_an_jeder_stelle(p, meta, bei):
    fuelle(meta)
    a = auftrag(p)
    meta.stoerung[bei] = 400, {"error": {"code": 4, "message": "limit"}}
    r = lauf(p, a)
    if r["status"] == "wartet":
        assert r["fortsetzen_ab"]
        n = r["nr"]
        r = lauf(p, a)
        assert r["nr"] == n
    assert r["status"] == "fertig" and r["neu"] == 13 == p.wert("SELECT count(*) FROM kommentare")


def test_programmabsturz(p, meta, tmp_path):
    from conftest import PW

    from hka.db import Projekt
    fuelle(meta)
    a = auftrag(p)
    n = sammeln.starte(p, a)
    zaehler = iter(range(100))
    with pytest.raises(KeyboardInterrupt):
        def stopp():
            if next(zaehler) == 5:
                raise KeyboardInterrupt
        sammeln.fuehre_aus(p, n, stopp, 0)
    q = Projekt.oeffnen(tmp_path / "projekt", PW)
    assert q.wert("SELECT status FROM laeufe WHERE nr=?", (n,)) == "unterbrochen"
    assert 0 < q.wert("SELECT count(*) FROM kommentare") < 13
    assert lauf(q, a)["nr"] == n and q.wert("SELECT count(*) FROM kommentare") == 13
    q.schliessen()


def test_netzfehler_wird_wiederholt_und_zugang_gemeldet(p, meta):
    fuelle(meta)
    meta.stoerung[2] = 500, {"error": {"code": 2, "message": "x", "is_transient": True}}
    assert lauf(p, auftrag(p))["status"] == "fertig"
    p.setze("instagram", {"zugang": "instagram", "token": "FALSCH"})
    r = lauf(p, auftrag(p))
    assert r["status"] == "unterbrochen" and "abgelaufen" in r["meldung"] and "FALSCH" not in r["meldung"]


def test_filter(p, meta):
    k = meta.kommentar("102", "Grüße aus Köln")
    meta.kommentar("102", "Schönes GRUESSE Bild", eltern=k)
    e = meta.kommentar("102", "irgendwas")
    meta.kommentar("102", "auch Grüße", eltern=e)
    meta.kommentar("102", "unpassend")
    meta.kommentar("102", "Grüße zu alt", zeit="2026-01-01T00:00:00+0000")
    meta.kommentar("103", "Grüße anderer Beitrag")
    r = lauf(p, auftrag(p, stichwort="grüße", von="2026-12-24", beitrag="https://www.instagram.com/p/C102/?x=1"))
    assert (r["neu"], r["gefiltert"], r["beitraege"]) == (4, 2, 1)


def test_fremder_kanal_und_hashtag(p, meta):
    assert "Facebook" in lauf(p, auftrag(p, art="kanal", kanal="@zeitung"))["meldung"]
    p.setze("instagram", {"zugang": "facebook", "token": "TOKEN", "konto_id": "9"})
    r = lauf(p, auftrag(p, art="kanal", kanal="@zeitung"))
    assert (r["status"], r["beitraege"], r["neu"]) == ("fertig", 5, 0), r
    assert lauf(p, auftrag(p, art="hashtag", hashtag="#thema"))["beitraege"] == 1


def test_planer_holt_verpasstes_nach(p, meta):
    fuelle(meta)
    a = sammeln.lege_auftrag_an(p, "instagram", "stündlich", {"art": "eigene"}, 60)
    pl = sammeln.Planer(p, takt=.05)
    pl.start()
    time.sleep(.3)
    assert not p.wert("SELECT count(*) FROM laeufe")
    p.con.execute("UPDATE auftraege SET naechster='2026-01-01T00:00:00Z' WHERE nr=?", (a,))
    for _ in range(100):
        time.sleep(.05)
        if p.wert("SELECT status FROM laeufe") == "fertig":
            break
    pl.beenden()
    assert p.wert("SELECT count(*) FROM laeufe") == 1 and p.wert("SELECT count(*) FROM kommentare") == 13


def test_token_erneuerung(p, meta, monkeypatch):
    p.setze("instagram", {"zugang": "instagram", "token": "TOKEN", "token_zeit": "2026-11-01T00:00:00Z"})
    meta.stoerung[1] = 200, {"access_token": "NEU", "expires_in": 5184000}
    Instagram(p).vorbereiten()
    assert meta.anfragen[0][0] == "/refresh_access_token" and p.hole("instagram")["token"] == "NEU"


CSV = "Kommentar;Username;Datum;Likes;Post_URL\nHallo; @anna.a;24.12.2026 10:00;1.200;https://www.instagram.com/p/XY/\n" \
      ";leer;;;\nTest;b;31.13.2026;;\n\"Zeile\neins; zwei\";c;2026-12-24T10:00:00+01:00;;\n"


@pytest.mark.parametrize("kod", ["utf-8", "utf-8-sig", "cp1252", "utf-16"])
def test_csv(p, kod):
    sp, z = datei.lies("a.csv", CSV.encode(kod))
    r = datei.importiere(p, z, datei.zuordnung(sp))
    assert r["neu"] == 2 and len(r["fehler"]) == 2 and "31.13.2026" in r["fehler"][1]
    assert datei.importiere(p, z, datei.zuordnung(sp))["bekannt"] == 2
    b = p.beleg(r["nrn"][0])
    assert b["verfasser"] == "anna.a" and b["likes_bei_abruf"] == 1200
    assert p.beleg(r["nrn"][1])["zeit"] == "2026-12-24T09:00:00Z"


def test_json_mit_antworten(p):
    d = {"data": [{"id": "1", "text": "A", "timestamp": "2026-12-24T10:00:00+0000", "username": "x",
                   "replies": {"data": [{"id": "2", "text": "B", "username": "y"}]}}]}
    sp, z = datei.lies("a.json", json.dumps(d).encode())
    assert datei.importiere(p, z, datei.zuordnung(sp))["neu"] == 2
    assert p.wert("SELECT eltern FROM kommentare WHERE nr=2") == 1


def test_kopierter_text(p):
    t = """max.muster
Profilbild von max.muster
max.muster
3 Tage
Das ist ein Kommentar
über zwei Zeilen
Gefällt 12 Mal
Antworten
Alle 2 Antworten ansehen
lena_01
5 Std.
Antworten sind wichtig!
Antworten
jan 2 Wo.
Kurz
Gefällt 1 Mal
Antworten"""
    z = datei.zerlege_kopie(t)
    assert [(x["verfasser"], x["text"], x["likes"]) for x in z] == [
        ("max.muster", "Das ist ein Kommentar\nüber zwei Zeilen", "12"), ("lena_01", "Antworten sind wichtig!", ""), ("jan", "Kurz", "1")]
    r = datei.handerfassung(p, z, "https://www.instagram.com/p/XY/", "@zeitung", "Text des Beitrags")
    assert r["neu"] == 3 and p.wert("SELECT sum(zeit_ungenau) FROM kommentare") == 3
    assert datei.handerfassung(p, datei.zerlege_kopie(t), "https://www.instagram.com/p/XY/", "zeitung", "")["bekannt"] == 3
    z = [{"text": "Hauptkommentar", "verfasser": "a"}, {"text": "Antwort 1", "verfasser": "b", "antwort": True},
         {"text": "Antwort 2", "verfasser": "c", "antwort": True}, {"text": "Neuer Strang", "verfasser": "d"}]
    n = datei.handerfassung(p, z, "https://www.instagram.com/p/XZ/", "zeitung", "")["nrn"]
    assert [p.wert("SELECT eltern FROM kommentare WHERE nr=?", (x,)) for x in n] == [None, n[0], n[0], None]
    with pytest.raises(ValueError):
        datei.handerfassung(p, z, "https://example.org", "", "")
