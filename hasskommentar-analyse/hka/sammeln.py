"""Aufträge ausführen: seitenweise, mit gespeichertem Stand, fortsetzbar und nach Zeitplan."""
import datetime as dt
import re
import threading

from . import text
from .db import jetzt, tag_zu_utc
from .quellen import PLATTFORMEN, ApiFehler
from .quellen.instagram import mit_wiederholung, zerlege_link


def in_minuten(n):
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=n)).strftime("%Y-%m-%dT%H:%M:%SZ")


def lege_auftrag_an(p, plattform, name, a: dict, minuten: int) -> int:
    a = PLATTFORMEN[plattform](p).pruefe_auftrag(a)
    for k in ("von", "bis", "beitraege_ab"):
        tag_zu_utc(a.get(k) or None)
    if a.get("von") and a.get("bis") and a["von"] > a["bis"]:
        raise ValueError("Der Beginn liegt nach dem Ende.")
    if minuten and minuten < 15:
        raise ValueError("Der kleinste Abstand zwischen Läufen beträgt 15 Minuten.")
    with p.tx() as c:
        nr = c.execute("INSERT INTO auftraege(plattform,name,inhalt,minuten,aktiv,naechster,erstellt) VALUES(?,?,?,?,1,?,?)",
                       (plattform, name.strip() or "Auftrag", p.tresor.zu_json(a, "auftrag"), minuten,
                        in_minuten(minuten) if minuten else None, jetzt())).lastrowid
        p.protokoll("auftrag_angelegt", None, {"auftrag": nr, "art": a["art"], "minuten": minuten})
    return nr


def auftrag(p, nr) -> dict:
    r = p.eins("SELECT * FROM auftraege WHERE nr=?", (nr,))
    if not r:
        raise KeyError("Auftrag nicht gefunden")
    return {**dict(r), "inhalt": p.tresor.auf_json(r["inhalt"], "auftrag")}


def starte(p, auftrag_nr) -> int:
    """Neuer Lauf oder Fortsetzung des unterbrochenen."""
    with p.tx() as c:
        alt = c.execute("SELECT * FROM laeufe WHERE auftrag=? ORDER BY nr DESC LIMIT 1", (auftrag_nr,)).fetchone()
        if alt and alt["status"] == "läuft":
            raise ValueError("Dieser Auftrag läuft schon.")
        if alt and alt["status"] in ("unterbrochen", "wartet") and alt["stand"]:
            c.execute("UPDATE laeufe SET status='läuft', meldung='wird fortgesetzt', fortsetzen_ab=NULL WHERE nr=?", (alt["nr"],))
            return alt["nr"]
        stand = {"phase": "beitraege", "cursor": None, "aufgaben": []}
        nr = c.execute("INSERT INTO laeufe(auftrag,status,stand,start) VALUES(?,'läuft',?,?)",
                       (auftrag_nr, p.tresor.zu_json(stand, "stand"), jetzt())).lastrowid
        p.protokoll("lauf_gestartet", None, {"lauf": nr, "auftrag": auftrag_nr})
        return nr


def _passt(worte, t):
    if not worte:
        return True
    f = text.falte(t or "")
    return any(text.falte(w) in f for w in worte)


def fuehre_aus(p, lauf_nr, stopp=lambda: False, pause=2.0):
    """Arbeitet einen Lauf ab. Daten und Stand jeder Seite werden in einer Transaktion gespeichert:
    Nach einem Abbruch geht es genau an der letzten vollständigen Seite weiter."""
    l = p.eins("SELECT * FROM laeufe WHERE nr=?", (lauf_nr,))
    au = auftrag(p, l["auftrag"])
    a, stand = au["inhalt"], p.tresor.auf_json(l["stand"], "stand")
    pf = PLATTFORMEN[au["plattform"]](p)
    mit_texten = pf.arten[a["art"]][1]
    worte = [w.strip() for w in re.split(r"[,\n]", a.get("stichwort") or "") if w.strip()]
    von, bis = tag_zu_utc(a.get("von")), tag_zu_utc(a.get("bis"), ende=True)
    ab = tag_zu_utc(a.get("beitraege_ab"))
    if not mit_texten:
        ab = von
    ziel = zerlege_link(a.get("beitrag") or "")

    def im_zeitraum(z):
        return not z or ((not von or z >= von) and (not bis or z <= bis))

    def ende(status, meldung="", fortsetzen=None):
        with p.tx() as c:
            c.execute("UPDATE laeufe SET status=?, meldung=?, ende=?, fortsetzen_ab=?, stand=CASE WHEN ? THEN NULL ELSE stand END WHERE nr=?",
                      (status, meldung, jetzt(), fortsetzen, status == "fertig", lauf_nr))
            p.protokoll("lauf_status", None, {"lauf": lauf_nr, "status": status})
        return status

    def sichere(c, **plus):
        c.execute("UPDATE laeufe SET stand=?, versuche=0, " + ",".join(f"{k}={k}+?" for k in plus) + " WHERE nr=?",
                  (p.tresor.zu_json(stand, "stand"), *plus.values(), lauf_nr))

    try:
        mit_wiederholung(pf.vorbereiten, pause)
        while stand["phase"] == "beitraege":
            if stopp():
                return ende("unterbrochen", "Angehalten")
            s = mit_wiederholung(lambda: pf.beitraege(a, stand["cursor"]), pause)
            with p.tx() as c:
                n, zu_alt = 0, False
                for b in s.eintraege:
                    if ziel and (zerlege_link(b["link"]) or [None])[0] != ziel[0]:
                        continue
                    if ab and b["zeit"] and b["zeit"] < ab:
                        # Vereinzelt stehen angeheftete, ältere Beiträge vorn; deshalb zählt der letzte der Seite
                        zu_alt = b is s.eintraege[-1]
                        continue
                    if not mit_texten and (not _passt(worte, b["text"]) or not im_zeitraum(b["zeit"])):
                        continue
                    nr = p.speichere_beitrag(b, "API", au["plattform"])
                    n += 1
                    if mit_texten and b["kommentarzahl"] != 0:
                        gesehen = p.wert("SELECT stand_kommentarzahl FROM beitraege WHERE nr=?", (nr,))
                        if a.get("vollabgleich") or b["kommentarzahl"] is None or gesehen != b["kommentarzahl"]:
                            stand["aufgaben"].append({"typ": "kommentare", "id": b["extern"], "link": b["link"], "beitrag": nr,
                                                      "cursor": None, "zahl": b["kommentarzahl"]})
                if ziel and n:
                    zu_alt = True
                stand["cursor"] = s.weiter
                if not s.weiter or zu_alt:
                    stand["phase"] = "kommentare"
                sichere(c, beitraege=n)
        while stand["aufgaben"]:
            if stopp():
                return ende("unterbrochen", "Angehalten")
            t = stand["aufgaben"][0]
            try:
                s = mit_wiederholung(lambda: pf.kommentare(t, t["cursor"]), pause)
            except ApiFehler as e:
                if e.art != "anfrage":
                    raise
                if t["cursor"] and not t.get("neustart"):  # Cursor abgelaufen: diesen Beitrag von vorn
                    t.update(cursor=None, neustart=True)
                    continue
                with p.tx() as c:  # z. B. Beitrag inzwischen gelöscht: vermerken und weitermachen
                    stand["aufgaben"].pop(0)
                    stand.setdefault("uebersprungen", []).append(str(e)[:150])
                    sichere(c, neu=0)
                continue
            with p.tx() as c:
                neu = bekannt = gefiltert = 0
                # Elternkommentare passender Antworten bleiben für den Zusammenhang erhalten
                eltern = {k["eltern"] for k in s.eintraege if k["eltern"] and _passt(worte, k["text"]) and im_zeitraum(k["zeit"])}
                for k in s.eintraege:
                    if not k["text"].strip():
                        gefiltert += 1
                        continue
                    if not (_passt(worte, k["text"]) and im_zeitraum(k["zeit"])) and k["extern"] not in eltern:
                        gefiltert += 1
                        continue
                    _, ist_neu = p.speichere_kommentar(k, t["beitrag"], "API", lauf_nr, au["plattform"])
                    neu, bekannt = neu + ist_neu, bekannt + (not ist_neu)
                stand["aufgaben"][1:1] = [{**x, "beitrag": t["beitrag"]} for x in s.nachladen]
                t["cursor"] = s.weiter
                if not s.weiter:
                    stand["aufgaben"].pop(0)
                    if t["typ"] == "kommentare" and not s.nachladen:
                        c.execute("UPDATE beitraege SET stand_kommentarzahl=? WHERE nr=?", (t["zahl"], t["beitrag"]))
                sichere(c, neu=neu, bekannt=bekannt, gefiltert=gefiltert)
        u = stand.get("uebersprungen")
        if ziel and not p.wert("SELECT beitraege FROM laeufe WHERE nr=?", (lauf_nr,)):
            return ende("fertig", "Der angegebene Beitrag wurde auf diesem Konto nicht gefunden.")
        return ende("fertig", f"{len(u)} Beiträge übersprungen: {u[0]}" if u else "")
    except ApiFehler as e:
        if e.art == "limit":
            return ende("wartet", f"{e} Fortsetzung automatisch.", in_minuten(e.warte_minuten or 60))
        if e.art == "netz":
            with p.tx() as c:
                c.execute("UPDATE laeufe SET versuche=versuche+1 WHERE nr=?", (lauf_nr,))
            n = p.wert("SELECT versuche FROM laeufe WHERE nr=?", (lauf_nr,))
            return ende("unterbrochen", str(e), in_minuten(min(240, 10 * 2 ** (n - 1))))
        # Zugangsproblem: Stand behalten, aber erst auf Knopfdruck weiter
        return ende("unterbrochen" if e.art == "zugang" else "fehler", str(e))


class Planer(threading.Thread):
    """Startet fällige Aufträge, solange das Projekt entsperrt ist. Verpasste Läufe werden nachgeholt."""
    def __init__(self, p, danach=None, takt=15):
        super().__init__(daemon=True)
        self.p, self.danach, self.takt = p, danach, takt
        self.halt, self.weck, self.stopp_lauf = threading.Event(), threading.Event(), set()
        self.warteschlange = []

    def anfordern(self, auftrag_nr):
        self.stopp_lauf.discard(auftrag_nr)
        if auftrag_nr not in self.warteschlange:
            self.warteschlange.append(auftrag_nr)
        self.weck.set()

    def faellig(self):
        j = jetzt()
        wartend = [r[0] for r in self.p.alle(
            "SELECT l.auftrag FROM laeufe l JOIN auftraege a ON a.nr=l.auftrag WHERE a.aktiv=1 AND l.status IN "
            "('wartet','unterbrochen') AND l.fortsetzen_ab<=? AND l.nr=(SELECT max(nr) FROM laeufe WHERE auftrag=a.nr)", (j,))]
        return wartend + [r[0] for r in self.p.alle(
            "SELECT nr FROM auftraege WHERE aktiv=1 AND minuten>0 AND naechster<=? ORDER BY naechster", (j,))]

    def runde(self):
        faellig = self.warteschlange + self.faellig()
        self.warteschlange = []
        for nr in dict.fromkeys(faellig):
            if self.halt.is_set():
                return
            minuten = self.p.wert("SELECT minuten FROM auftraege WHERE nr=?", (nr,))
            with self.p.tx() as c:
                if minuten:
                    c.execute("UPDATE auftraege SET naechster=? WHERE nr=?", (in_minuten(minuten), nr))
            lauf = starte(self.p, nr)
            try:
                fuehre_aus(self.p, lauf, lambda: self.halt.is_set() or nr in self.stopp_lauf)
            except Exception as e:
                with self.p.tx() as c:
                    c.execute("UPDATE laeufe SET status='fehler', ende=?, meldung=? WHERE nr=?",
                              (jetzt(), f"Unerwarteter Fehler: {type(e).__name__}: {e}"[:300], lauf))
            self.stopp_lauf.discard(nr)
            if self.danach:
                self.danach()

    def run(self):
        while not self.halt.is_set():
            try:
                self.runde()
            except Exception as e:
                if not self.halt.is_set():
                    print("Planer:", type(e).__name__, e)
            self.weck.wait(self.takt)
            self.weck.clear()

    def beenden(self):
        self.halt.set()
        self.weck.set()
        self.join(timeout=70)
