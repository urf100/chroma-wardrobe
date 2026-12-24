import json

import pytest

from hka import ki, regeln, text


def urteil(p, t):
    return regeln.analysiere(t, regeln.aktive(p))


@pytest.mark.parametrize("t,kat", [
    ("So ein Abschaum", "entmenschlichung"),
    ("ABSCHAUM!!!", "entmenschlichung"),
    ("so ein 4bsch4um hier", "entmenschlichung"),
    ("A b s c h a u m", "entmenschlichung"),
    ("Ab.sch.aum ist das", "entmenschlichung"),
    ("Absch***", "entmenschlichung"),
    ("Abschaaaaum", "entmenschlichung"),
    ("Аbschaum", "entmenschlichung"),  # kyrillisches А
    ("Die Umvolkung läuft", "rechtsextremismus"),
    ("Ausländer raus!", "rassismus"),
    ("an die Wand stellen, alle", "drohung"),
    ("Die sollte man alle erschießen", "drohung"),
    ("1488", "rechtsextremismus"),
    ("die (((Banker))) wieder", "antisemitismus"),
    ("solche Politiker-Schlampen", "frauenfeindlichkeit"),
])
def test_varianten(p, t, kat):
    e = urteil(p, t)
    assert e["hass"] and kat in e["kategorien"], (t, e)


@pytest.mark.parametrize("t", [
    "Schönes Bild, danke!", "Das kostet 88 Euro", "Ich bin 88 Jahre alt", "Er zog nach Berlin", "Mein Hund 🐷 ist süß",
    "Am 18.12. ist Konzert", "Ich finde die Politik der Regierung falsch", "Rasen mähen", "www.seite.de/88",
])
def test_harmlos(p, t):
    assert not urteil(p, t)["hass"], urteil(p, t)


def test_verdacht_code(p):
    e = urteil(p, "Grüße 88")
    assert not e["hass"] and e["kategorien"] == {"rechtsextremismus"}


def test_zitat_und_gegenrede(p):
    assert urteil(p, "Wer „Ausländer raus“ schreit, hat nichts verstanden")["zitat"]
    e = urteil(p, "Wer Menschen Abschaum nennt: Hass ist keine Meinung")
    assert e["gegenrede"] and not e["hass"]


def test_fundstelle_im_original(p):
    t = "Äh, so ein 4bsch4um!"
    (r, s), = urteil(p, t)["funde"]
    assert t[s[0][0]:s[0][1]] == "4bsch4um"


def test_regeleingabe(p):
    for r in ({"art": "regex", "muster": "(", "kategorien": ["drohung"]}, {"art": "regex", "muster": "a*", "kategorien": ["drohung"]},
              {"art": "stichwort", "muster": "test", "kategorien": []}):
        with pytest.raises(ValueError):
            regeln.pruefe_eingabe(r)


def test_neue_regel_bewertet_bestand(p, neu):
    nr = neu("Das ist ein Quatschwort")
    v = regeln.version(p)
    regeln.speichere(p, {"art": "stichwort", "muster": "quatschwort", "kategorien": ["drohung"], "schwere": 5, "sicherheit": .9})
    assert regeln.version(p) == v + 1
    assert p.wert("SELECT hass FROM ergebnis WHERE kommentar=?", (nr,)) == 1


def test_anonymisierung():
    a = text.anonymisiere("@max.muster schau https://x.y/z, Frau Schmidt und Lena Müller, 0171 2345678, a@b.de. "
                          "hallo sonnenblume_77 und Bernd! Omas Liste: Krause", {"sonnenblume_77"}, ["Krause"])
    for weg in ("max", "http", "Schmidt", "Lena", "Müller", "0171", "a@b", "sonnenblume", "Bernd", "Krause"):
        assert weg not in a, a
    assert text.anonymisiere("Ich bin 2015 mit 1488 Leuten 100.000 Schritte gegangen") == \
        "Ich bin 2015 mit 1488 Leuten 100.000 Schritte gegangen"


ANTWORT = {"hass": True, "kategorien": ["drohung", "erfunden"], "schweregrad": 5, "sicherheit": 0.9,
           "begruendung": "Weil.", "gegenrede": False, "zitat": False, "ironie": False}


class Falle:
    """Nimmt Anfragen an die externe KI entgegen, statt sie zu senden."""
    def __init__(self, stop="end_turn"):
        self.anfragen, self.stop = [], stop
        self.beta = self.messages = self

    def create(self, **k):
        self.anfragen.append(k)
        return type("A", (), {"stop_reason": self.stop, "model": k["model"], "content": [
            type("B", (), {"type": "text", "text": json.dumps(ANTWORT)})]})


def test_extern_nur_mit_freigabe_und_ohne_namen(p, neu):
    nr = neu("@opfer.name Dich Lena Müller kriegen wir, frag taeter_99", verfasser="taeter_99")
    v = ki.bereite_extern_vor(p, "offen")
    f, z = Falle(), {}
    ki.lauf(p, z, paket=v["paket"], freigabe_nr=1, client=f)
    assert not f.anfragen and "keine Freigabe" in z["meldung"]
    fr = ki.freigabe(p, v, "Codierer 1")
    anders = json.loads(json.dumps(v["paket"]))
    anders["faelle"][0]["inhalt"] = "untergeschoben"
    ki.lauf(p, z, paket=anders, freigabe_nr=fr, client=f)
    assert not f.anfragen
    ki.lauf(p, z, paket=v["paket"], freigabe_nr=fr, client=f)
    gesendet = json.dumps(f.anfragen, ensure_ascii=False)
    for weg in ("opfer", "Lena", "Müller", "taeter_99", "zeitung_x", "instagram.com"):
        assert weg not in gesendet
    r = p.eins("SELECT * FROM ergebnis WHERE kommentar=?", (nr,))
    assert (r["quelle"], r["kategorien"], r["schwere"]) == ("KI", ",drohung,", 5)
    assert ki.offene(p) == []


def test_extern_ablehnung_bleibt_offen(p, neu):
    neu("Text")
    v = ki.bereite_extern_vor(p, "offen")
    z = {}
    ki.lauf(p, z, paket=v["paket"], freigabe_nr=ki.freigabe(p, v, "x"), client=Falle("refusal"))
    assert z["fehler"] == 1 and len(ki.offene(p)) == 1


def test_sdk_nimmt_anfrage_an(p):
    """Echte SDK gegen lokalen Testserver: Die Parameter müssen zur installierten Version passen."""
    import http.server
    import threading

    import anthropic
    gesehen = {}

    class H(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            gesehen.update(json.loads(self.rfile.read(int(self.headers["content-length"]))), beta=self.headers["anthropic-beta"])
            b = json.dumps({"id": "m", "type": "message", "role": "assistant", "model": "claude-opus-5-6",
                            "content": [{"type": "text", "text": json.dumps(ANTWORT)}], "stop_reason": "end_turn",
                            "stop_sequence": None, "usage": {"input_tokens": 1, "output_tokens": 1}}).encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def log_message(self, *a):
            pass
    s = http.server.HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    try:
        c = anthropic.Anthropic(api_key="x", base_url=f"http://127.0.0.1:{s.server_port}")
        d, m = ki.frage_extern(c, "claude-opus-5-6", "System", "Text")
    finally:
        s.shutdown()
    assert d["hass"] and m == "claude-opus-5-6"
    assert gesehen["output_config"]["format"]["type"] == "json_schema" and gesehen["fallbacks"] == "default"


def test_lokal_nur_auf_diesem_rechner(p):
    p.setze("ki", {**p.hole("ki"), "ollama_url": "http://example.org:11434"})
    with pytest.raises(ki.KiFehler):
        ki.frage_ollama(p, "llama", "s", "t")
    p.setze("ki", {**p.hole("ki"), "ollama_url": "http://127.0.0.1:1"})
    with pytest.raises(ki.KiFehler, match="Cloud"):
        ki.frage_ollama(p, "gpt-oss:120b-cloud", "s", "t")
