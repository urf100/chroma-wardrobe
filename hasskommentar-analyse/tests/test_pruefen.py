import numpy as np
import pytest
from sklearn.metrics import cohen_kappa_score, precision_recall_fscore_support

from hka import KONSENS, ki, pruefen, regeln
from hka.db import liste


def test_kappa_gegen_sklearn():
    rng = np.random.default_rng(3)
    for _ in range(20):
        a = rng.integers(1, 6, 80)
        b = np.where(rng.random(80) < .6, a, rng.integers(1, 6, 80))
        assert pruefen.cohens_kappa(a, b)["kappa"] == pytest.approx(cohen_kappa_score(a, b))
        assert pruefen.cohens_kappa(a, b, "quadratisch")["kappa"] == pytest.approx(cohen_kappa_score(a, b, weights="quadratic"))
    assert pruefen.cohens_kappa([0, 0], [0, 0])["kappa"] is None


def test_guete_gegen_sklearn():
    rng = np.random.default_rng(4)
    y, w = rng.integers(0, 2, 200), rng.random(200) + .1
    v = np.where(rng.random(200) < .8, y, 1 - y)
    g = pruefen.guete_werte(y, v, w, ["a"] * 200)
    assert (g["precision"], g["recall"], g["f1"]) == pytest.approx(
        precision_recall_fscore_support(y, v, average="binary", sample_weight=w)[:3])
    assert g["f1_ki"][0] < g["f1"] < g["f1_ki"][1]


def test_geschichtete_stichprobe_rechnet_hoch(p, neu):
    for i in range(190):
        neu(f"Schönes Wetter a{i}b")
    for i in range(10):
        neu(f"So ein Abschaum {i}")
    s = pruefen.ziehe_stichprobe(p, "Test", 40, startwert=7)
    f = p.alle("SELECT * FROM stichprobe_faelle WHERE stichprobe=?", (s,))
    assert len(f) == 40 and sum(x["gewicht"] for x in f) == pytest.approx(200)
    assert sum(x["schicht"] == "auffällig" for x in f) == 10
    for x in f:
        t = p.beleg(x["kommentar"])["text"]
        pruefen.codiere(p, x["kommentar"], "Codierer 1", {"hass": "Abschaum" in t, "kategorien": ["entmenschlichung"], "schwere": 3}, True)
    g = pruefen.guete(p, s)
    assert g["praevalenz"]["anteil"] == pytest.approx(.05)
    assert g["verfahren"][0]["zeilen"][0]["f1"] == 1 and g["offen"] == 0 == g["nicht_blind"]


def test_konsens_und_uneinigkeit(p, neu):
    nr = neu("Grenzfall")
    pruefen.codiere(p, nr, "Codierer 1", {"hass": True, "kategorien": ["rassismus"], "schwere": 2}, False)
    pruefen.codiere(p, nr, "Codierer 2", {"hass": False}, True)
    e = lambda: p.eins("SELECT * FROM ergebnis WHERE kommentar=?", (nr,))
    assert e()["uneinig"] and e()["hass"]
    u = pruefen.uebereinstimmung(p, "Codierer 1", "Codierer 2")
    assert u["uneinig"][0]["nr"] == nr and not u["uneinig"][0]["geklaert"]
    pruefen.codiere(p, nr, KONSENS, {"hass": False}, False)
    assert not e()["uneinig"] and not e()["hass"]
    with pytest.raises(ValueError):
        pruefen.codiere(p, nr, "Fremd", {"hass": False}, False)
    with pytest.raises(ValueError):
        pruefen.codiere(p, nr, "Codierer 1", {"hass": True, "schwere": 0}, False)


def test_blindheit(p, neu):
    nr = neu("So ein Abschaum")
    assert not pruefen.ist_blind(p, nr, "Codierer 1")
    pruefen.ziehe_stichprobe(p, "T", 1)
    assert pruefen.ist_blind(p, nr, "Codierer 1")
    pruefen.codiere(p, nr, "Codierer 1", {"hass": False}, True)
    assert not pruefen.ist_blind(p, nr, "Codierer 1") and pruefen.ist_blind(p, nr, "Codierer 2")


def test_lernen_ohne_testfaelle(p, neu):
    test = neu("Diese Zappelheinis sind Mist")
    pruefen.ziehe_stichprobe(p, "T", 1)
    hass = {"hass": True, "kategorien": ["rassismus"], "schwere": 3}
    pruefen.codiere(p, test, "Codierer 1", hass, True)
    for i in range(4):
        pruefen.codiere(p, neu(f"Zappelheinis nerven {'a' * i}"), "Codierer 1", hass, False)
    for i in range(6):
        pruefen.codiere(p, neu(f"Schlampe Folge {i} der Serie"), "Codierer 1", {"hass": False}, False)
    v = pruefen.verbesserungen(p)
    assert v["geprueft"] == 10 and v["test_ausgeschlossen"] == 1
    b = next(x for x in v["begriffe"] if x["begriff"] == "zappelheinis")
    assert b["hass"] == 4 and b["kategorien"] == ["rassismus"]
    r = next(x for x in v["regeln"] if x["muster"] == "schlampe*")
    assert r["aktion"] == "abschalten"
    assert test not in [x["nr"] for x in v["beispiele"]] and len(v["beispiele"]) == 10
    pruefen.uebernehme(p, {"regeln": [r["nr"]], "begriffe": ["zappelheinis"], "beispiele": [v["beispiele"][0]["nr"]]})
    neu_ = neu("Immer diese Zappelheinis")
    assert liste(p.wert("SELECT kategorien FROM ergebnis WHERE kommentar=?", (neu_,))) == ["rassismus"]
    assert not regeln.analysiere("Schlampe", regeln.aktive(p))["hass"]
    assert len(ki.prompt(p)["beispiele"]) == 1 and "Zappelheinis" in ki.systemtext(ki.prompt(p))
