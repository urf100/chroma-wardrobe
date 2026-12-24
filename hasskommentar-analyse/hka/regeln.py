"""Regelerkennung: Stichwörter mit Schreibvarianten, reguläre Ausdrücke, Emojis, Codes und Marker."""
import json
import re
from pathlib import Path

from . import MARKER, KATEGORIEN, text
from .db import jetzt, liste, verkette

ARTEN = ("stichwort", "regex", "emoji", "code", "marker")
SCHWELLE = 0.5
_ZITAT = re.compile(r"[\"„“”»«]([^\"„“”»«]{2,})[\"„“”»«]")


class Regel:
    def __init__(self, r):
        self.nr, self.art, self.muster = r["nr"], r["art"], r["muster"].strip()
        self.kategorien, self.marker = liste(r["kategorien"]), r["marker"] or ""
        self.schwere, self.sicherheit = r["schwere"], r["sicherheit"]
        if self.art == "regex":
            self.re = re.compile(self.muster, re.I)
        elif self.art == "emoji":
            self.emoji = self.muster.replace("\ufe0f", "")
        elif self.art == "code":
            self.re = re.compile(r"(?<![\w.,/€])" + re.escape(self.muster) + r"(?![\w/€%])(?!\s*(?:€|euro|prozent|jahre|kg|km|uhr))", re.I) \
                if self.muster[0].isalnum() else re.compile(re.escape(self.muster))
        else:
            self.teile = [self._teil(t) for t in self.muster.split()]

    @staticmethod
    def _teil(t):
        f = text.falte(t)
        return re.compile(".*".join(re.escape(x) for x in f.split("*")) + r"\Z", re.S), f.replace("*", "")

    @staticmethod
    def _passt(wort, teil):
        muster, stamm = teil
        if any(muster.match(x) for x in wort.formen):
            return True
        # Maskierte Schreibweise wie "F***e": muss mit dem Stamm vereinbar sein
        return bool(wort.maske and len(stamm) >= 4 and wort.maske.fullmatch(stamm))

    def finde(self, t, worte, einzel):
        """Fundstellen als (Anfang, Ende) im Originaltext."""
        if self.art in ("regex", "code"):
            return [m.span() for m in self.re.finditer(t) if m.end() > m.start()]
        if self.art == "emoji":
            # Varianten-Selektoren zwischen den Zeichen zulassen
            m = re.compile("\ufe0f?".join(map(re.escape, self.emoji)) + "\ufe0f?")
            return [x.span() for x in m.finditer(t)]
        if len(self.teile) == 1:
            aus = []
            for w in einzel:
                if self._passt(w, self.teile[0]) and not any(a <= w.a and w.e <= e for a, e in aus):
                    aus.append((w.a, w.e))
            return aus
        n = len(self.teile)
        return [(worte[i].a, worte[i + n - 1].e) for i in range(len(worte) - n + 1)
                if all(self._passt(worte[i + j], self.teile[j]) for j in range(n))]


def pruefe_eingabe(r: dict) -> dict:
    art = r.get("art")
    if art not in ARTEN:
        raise ValueError("Unbekannte Regelart.")
    muster = (r.get("muster") or "").strip()
    if not muster:
        raise ValueError("Bitte ein Muster eingeben.")
    kern = muster.replace("*", "").strip()
    if art in ("stichwort", "marker") and len(kern) < 2:
        raise ValueError("Das Stichwort ist zu kurz.")
    if art == "regex":
        try:
            if re.compile(muster).match(""):
                raise ValueError("Dieser Ausdruck passt auf leeren Text und würde alles markieren.")
        except re.error as e:
            raise ValueError(f"Der reguläre Ausdruck ist ungültig: {e}") from e
    kats = [k for k in (r.get("kategorien") or []) if k in KATEGORIEN]
    marker = r.get("marker") or ""
    if art == "marker" and marker not in MARKER:
        raise ValueError("Bitte Gegenrede, Zitat oder Ironie wählen.")
    if art != "marker" and not kats:
        raise ValueError("Bitte mindestens eine Kategorie wählen.")
    return {"art": art, "muster": muster, "kategorien": verkette(kats) if art != "marker" else "",
            "marker": marker if art == "marker" else "",
            "schwere": 0 if art == "marker" else min(5, max(1, int(r.get("schwere") or 2))),
            "sicherheit": min(1.0, max(0.01, float(r.get("sicherheit") or 0.7))),
            "aktiv": int(r.get("aktiv", True)), "notiz": (r.get("notiz") or "")[:500]}


def startregeln(p):
    daten = json.loads((Path(__file__).parent / "startregeln.json").read_text(encoding="utf-8"))
    with p.tx() as c:
        for art, muster, kat, schwere, sicher, notiz in daten["regeln"]:
            m = art == "marker"
            c.execute("INSERT INTO regeln(art,muster,kategorien,marker,schwere,sicherheit,aktiv,notiz,herkunft) "
                      "VALUES(?,?,?,?,?,?,1,?,'Startliste')",
                      (art, muster, "" if m else verkette(kat.split(",")), kat if m else "", schwere, sicher, notiz))
        neuer_stand(p, "Startliste")


def version(p) -> int:
    return p.wert("SELECT max(version) FROM regelstaende") or 0


def neuer_stand(p, grund):
    with p.tx() as c:
        inhalt = [dict(r) for r in c.execute("SELECT * FROM regeln ORDER BY nr")]
        v = version(p) + 1
        c.execute("INSERT INTO regelstaende VALUES(?,?,?,?)",
                  (v, jetzt(), grund, json.dumps(inhalt, ensure_ascii=False)))
        p.protokoll("regelstand", None, {"version": v, "grund": grund})
    p.__dict__.pop("_regeln", None)
    return v


def aktive(p) -> list[Regel]:
    if "_regeln" not in p.__dict__:
        p._regeln = [Regel(r) for r in p.alle("SELECT * FROM regeln WHERE aktiv=1")]
    return p._regeln


def analysiere(t: str, regeln) -> dict:
    worte = text.zerlege(t)
    einzel = worte + [x for w in worte for x in text.teilworte(w)] + text.gesperrte(t)
    funde = []
    for r in regeln:
        s = r.finde(t, worte, einzel)
        if s:
            funde.append((r, s))
    marker = {m: 0 for m in MARKER}
    for r, _ in funde:
        if r.art == "marker":
            marker[r.marker] = 1
    haupt = [(r, s) for r, s in funde if r.art != "marker"]
    if haupt:
        zit = [m.span(1) for m in _ZITAT.finditer(t)]
        if zit and all(any(za <= a and e <= ze + 1 for za, ze in zit) for _, s in haupt for a, e in s):
            marker["zitat"] = 1
    rest = 1.0
    for r, _ in haupt:
        rest *= 1 - r.sicherheit
    sicher = 1 - rest
    if marker["gegenrede"] or marker["zitat"]:
        sicher *= 0.5
    stark = [r for r, _ in haupt if r.sicherheit >= SCHWELLE] or [r for r, _ in haupt]
    kats = {k for r in stark for k in r.kategorien}
    return {"hass": int(sicher >= SCHWELLE), "kategorien": kats,
            "schwere": max((r.schwere for r in stark), default=0), "sicherheit": round(sicher, 3),
            "funde": funde, **marker}


def bewerte(p, nr: int, aktualisieren=True):
    from . import pruefen
    t = p.wert("SELECT text FROM mem.klar WHERE nr=?", (nr,))
    if t is None:
        return
    e = analysiere(t, aktive(p))
    haupt = [f"„{r.muster}“ ({', '.join(KATEGORIEN[k] for k in r.kategorien)})" for r, _ in e["funde"] if r.art != "marker"]
    grund = "Regeltreffer: " + "; ".join(haupt) if haupt else "Kein Regeltreffer"
    if e["gegenrede"] or e["zitat"]:
        grund += ". Sicherheit halbiert wegen " + " und ".join(MARKER[m] for m in ("gegenrede", "zitat") if e[m])
    with p.tx() as c:
        c.execute("DELETE FROM treffer WHERE kommentar=?", (nr,))
        c.executemany("INSERT INTO treffer VALUES(?,?)", [(nr, r.nr) for r, _ in e["funde"]])
        c.execute("DELETE FROM automatik WHERE kommentar=? AND quelle='regel'", (nr,))
        c.execute("INSERT INTO automatik(kommentar,quelle,version,modell,hass,kategorien,schwere,sicherheit,"
                  "begruendung,gegenrede,zitat,ironie,zeit) VALUES(?,'regel',?,'Regeln',?,?,?,?,?,?,?,?,?)",
                  (nr, version(p), e["hass"], verkette(e["kategorien"]), e["schwere"], e["sicherheit"],
                   p.tresor.zu_json(grund, "begruendung"), e["gegenrede"], e["zitat"], e["ironie"], jetzt()))
        if aktualisieren:
            pruefen.aktualisiere(p, nr)


def bewerte_alle(p):
    n = 0
    with p.tx():
        for r in p.alle("SELECT nr FROM mem.klar"):
            bewerte(p, r["nr"])
            n += 1
        p.protokoll("regeln_angewendet", None, {"version": version(p), "kommentare": n})
    return n


def speichere(p, r: dict, nr=None, grund=None, neu_bewerten=True) -> int:
    d = pruefe_eingabe(r)
    with p.tx() as c:
        if nr:
            c.execute("UPDATE regeln SET " + ",".join(f"{k}=?" for k in d) + " WHERE nr=?", (*d.values(), nr))
        else:
            d["herkunft"] = r.get("herkunft") or "eigene"
            nr = c.execute(f"INSERT INTO regeln({','.join(d)}) VALUES({','.join('?' * len(d))})",
                           tuple(d.values())).lastrowid
        neuer_stand(p, grund or f"Regel {nr} gespeichert: {d['muster']}")
        if neu_bewerten:
            bewerte_alle(p)
    return nr


def fundstellen(p, t: str) -> list[dict]:
    return [{"regel": r.nr, "muster": r.muster, "art": r.art, "stellen": s}
            for r, s in analysiere(t, aktive(p))["funde"]]
