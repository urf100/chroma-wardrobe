"""Prüfentscheidungen, Zweitcodierung, Stichproben, Gütemaße und Verbesserungsvorschläge."""
import collections
import random

import numpy as np

from . import KATEGORIEN, KONSENS, MARKER, regeln, text
from .db import jetzt, kid, liste, verkette

SPALTEN = ("hass", "kategorien", "schwere", "gegenrede", "zitat", "ironie")


# ---------- Ergebnis je Kommentar ----------
def gold(codierungen) -> tuple[dict | None, bool]:
    """Maßgebliche Handcodierung: Konsens vor Erstcodierung. Zweiter Wert: Codierer uneinig."""
    if not codierungen:
        return None, False
    for c in codierungen:
        if c["codierer"] == KONSENS:
            return c, False
    erst = codierungen[0]
    uneinig = any(c["hass"] != erst["hass"] or c["kategorien"] != erst["kategorien"] for c in codierungen[1:])
    return erst, uneinig


def _codierungen(p, nr):
    return [dict(r) for r in p.alle("SELECT * FROM codierungen WHERE kommentar=? ORDER BY zeit, rowid", (nr,))]


def aktualisiere(p, nr: int):
    """Schreibt das geltende Ergebnis: Handcodierung vor KI vor Regeln."""
    auto = {r["quelle"]: r for r in p.alle("SELECT * FROM automatik WHERE kommentar=? AND aktiv=1", (nr,))}
    g, uneinig = gold(_codierungen(p, nr))
    regel = auto.get("regel")
    verdacht = int(bool(regel and not regel["hass"] and liste(regel["kategorien"])))
    q = g or auto.get("ki") or regel
    if not q:
        return
    quelle = "geprüft" if g else ("KI" if "ki" in auto else "Regeln")
    with p.tx() as c:
        c.execute("INSERT OR REPLACE INTO ergebnis VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                  (nr, quelle, q["hass"], verdacht if quelle == "Regeln" else 0,
                   q["kategorien"] if q["hass"] else "", q["schwere"] if q["hass"] else 0,
                   1.0 if g else q["sicherheit"], q["gegenrede"], q["zitat"], q["ironie"], int(uneinig)))


def ist_blind(p, nr, codierer) -> bool:
    """Kommentare aus Stichproben zeigen Automatik und fremde Codierungen erst nach der eigenen Codierung."""
    return bool(p.wert("SELECT 1 FROM stichprobe_faelle WHERE kommentar=?", (nr,))) and \
        not p.wert("SELECT 1 FROM codierungen WHERE kommentar=? AND codierer=?", (nr, codierer))


def codiere(p, nr: int, codierer: str, d: dict, blind: bool):
    if codierer != KONSENS and codierer not in p.hole("codierer"):
        raise ValueError("Unbekannte codierende Person.")
    if not p.wert("SELECT 1 FROM kommentare WHERE nr=? AND geloescht=0", (nr,)):
        raise KeyError("Kommentar nicht gefunden")
    hass = int(bool(d.get("hass")))
    kats = verkette(d.get("kategorien")) if hass else ""
    schwere = int(d.get("schwere") or 0) if hass else 0
    if hass and not 1 <= schwere <= 5:
        raise ValueError("Bitte einen Schweregrad von 1 bis 5 wählen.")
    neu = {"hass": hass, "kategorien": kats, "schwere": schwere,
           **{m: int(bool(d.get(m))) for m in MARKER}}
    with p.tx() as c:
        alt = c.execute("SELECT * FROM codierungen WHERE kommentar=? AND codierer=?", (nr, codierer)).fetchone()
        blind = bool(alt["blind"]) if alt else blind
        zeit = alt["zeit"] if alt else jetzt()
        notiz = p.tresor.zu_json(d.get("notiz") or "", "notiz")
        c.execute("INSERT INTO codierungen VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(kommentar,codierer) DO UPDATE "
                  "SET hass=excluded.hass, kategorien=excluded.kategorien, schwere=excluded.schwere, "
                  "gegenrede=excluded.gegenrede, zitat=excluded.zitat, ironie=excluded.ironie, notiz=excluded.notiz",
                  (nr, codierer, hass, kats, schwere, neu["gegenrede"], neu["zitat"], neu["ironie"], notiz,
                   int(blind), zeit))
        p.protokoll("codierung_geaendert" if alt else "codiert", nr,
                    {"codierer": codierer, "neu": neu, "blind": bool(blind),
                     **({"alt": {s: alt[s] for s in SPALTEN}} if alt else {})})
        aktualisiere(p, nr)


def entferne_codierung(p, nr, codierer):
    with p.tx() as c:
        alt = c.execute("SELECT * FROM codierungen WHERE kommentar=? AND codierer=?", (nr, codierer)).fetchone()
        if alt:
            c.execute("DELETE FROM codierungen WHERE kommentar=? AND codierer=?", (nr, codierer))
            p.protokoll("codierung_entfernt", nr, {"codierer": codierer, "alt": {s: alt[s] for s in SPALTEN}})
            aktualisiere(p, nr)


# ---------- Stichproben ----------
def ziehe_stichprobe(p, name, umfang: int, zweck="test", methode="geschichtet", startwert=None) -> int:
    """Zieht eine Zufallsstichprobe. 'geschichtet': je zur Hälfte aus auffälligen und unauffälligen
    Kommentaren; Gewichte gleichen die ungleiche Auswahlwahrscheinlichkeit wieder aus."""
    if zweck not in ("test", "zweitcodierung") or methode not in ("einfach", "geschichtet"):
        raise ValueError("Unbekannter Zweck oder unbekannte Methode.")
    if umfang < 1:
        raise ValueError("Der Umfang muss mindestens 1 sein.")
    startwert = startwert if startwert is not None else random.SystemRandom().randrange(1, 10**6)
    rng = random.Random(startwert)
    if zweck == "zweitcodierung":
        alle = p.alle("SELECT e.kommentar nr, (e.hass OR e.verdacht) auf FROM ergebnis e WHERE EXISTS("
                      "SELECT 1 FROM codierungen c WHERE c.kommentar=e.kommentar AND c.codierer<>?) ORDER BY 1", (KONSENS,))
        if not alle:
            raise ValueError("Für die Zweitcodierung muss es schon Erstcodierungen geben.")
    else:
        alle = p.alle("SELECT kommentar nr, (hass OR verdacht) auf FROM ergebnis ORDER BY 1")
        if not alle:
            raise ValueError("Es sind noch keine Kommentare vorhanden.")
    n = min(umfang, len(alle))
    if methode == "einfach":
        schichten = {"alle": ([r["nr"] for r in alle], n)}
    else:
        auf = [r["nr"] for r in alle if r["auf"]]
        rest = [r["nr"] for r in alle if not r["auf"]]
        na = min(len(auf), n // 2)
        nr_ = min(len(rest), n - na)
        na = min(len(auf), n - nr_)
        # Jede vorhandene Schicht braucht mindestens einen Fall, sonst fehlt sie in der Hochrechnung
        if auf and not na:
            na, nr_ = 1, max(nr_ - 1, 0)
        schichten = {"auffällig": (auf, na), "unauffällig": (rest, nr_)}
    faelle = []
    for schicht, (menge, k) in schichten.items():
        for nr in rng.sample(menge, k):
            faelle.append((nr, schicht, len(menge) / k))
    rng.shuffle(faelle)
    vorab = sum(bool(p.wert("SELECT 1 FROM codierungen WHERE kommentar=?", (f[0],))) for f in faelle)
    with p.tx() as c:
        s = c.execute("INSERT INTO stichproben(name,zweck,methode,startwert,grundgesamtheit,vorab_geprueft,zeit) "
                      "VALUES(?,?,?,?,?,?,?)",
                      (name or "Stichprobe", zweck, methode, startwert, len(alle), vorab, jetzt())).lastrowid
        c.executemany("INSERT INTO stichprobe_faelle VALUES(?,?,?,?,?)",
                      [(s, nr, i, sch, g) for i, (nr, sch, g) in enumerate(faelle, 1)])
        p.protokoll("stichprobe_gezogen", None, {"nr": s, "zweck": zweck, "methode": methode, "umfang": len(faelle),
                                                 "startwert": startwert, "grundgesamtheit": len(alle)})
    return s


def stichproben(p):
    aus = []
    for s in p.alle("SELECT * FROM stichproben ORDER BY nr DESC"):
        d = dict(s)
        d["umfang"] = p.wert("SELECT count(*) FROM stichprobe_faelle WHERE stichprobe=?", (s["nr"],))
        d["fortschritt"] = {r[0]: r[1] for r in p.alle(
            "SELECT c.codierer, count(*) FROM stichprobe_faelle f JOIN codierungen c ON c.kommentar=f.kommentar "
            "WHERE f.stichprobe=? GROUP BY 1", (s["nr"],))}
        aus.append(d)
    return aus


# ---------- Übereinstimmung ----------
def cohens_kappa(a, b, gewicht=None) -> dict:
    a, b = list(a), list(b)
    n = len(a)
    if not n:
        return {"n": 0, "kappa": None, "uebereinstimmung": None, "ki": None}
    werte = sorted(set(a) | set(b))
    k = len(werte)
    idx = {w: i for i, w in enumerate(werte)}
    m = np.zeros((k, k))
    for x, y in zip(a, b):
        m[idx[x], idx[y]] += 1
    m /= n
    if gewicht == "quadratisch" and k > 1:
        v = np.array(werte, float)
        w = 1 - (v[:, None] - v[None, :]) ** 2 / (v.max() - v.min()) ** 2
    else:
        w = np.eye(k)
    po = float((m * w).sum())
    pe = float((np.outer(m.sum(1), m.sum(0)) * w).sum())
    roh = float(np.trace(m))
    if 1 - pe < 1e-12:  # beide nutzen nur einen Wert: Kappa ist nicht definiert
        return {"n": n, "kappa": None, "uebereinstimmung": roh, "ki": None}
    kappa = (po - pe) / (1 - pe)
    ki = None
    if gewicht is None:
        se = (po * (1 - po) / (n * (1 - pe) ** 2)) ** 0.5
        ki = [max(-1.0, kappa - 1.96 * se), min(1.0, kappa + 1.96 * se)]
    return {"n": n, "kappa": kappa, "uebereinstimmung": roh, "ki": ki}


def deutung(k):
    if k is None:
        return "nicht berechenbar"
    for g, t in ((0, "schlechter als Zufall"), (.2, "sehr gering"), (.4, "ausreichend"), (.6, "mittelmäßig"),
                 (.8, "substanziell"), (1.01, "fast vollkommen")):
        if k <= g:
            return t


def uebereinstimmung(p, a: str, b: str) -> dict:
    paare = p.alle("SELECT x.*, y.hass h2, y.kategorien k2, y.schwere s2, y.gegenrede g2, y.zitat z2, y.ironie i2, "
                   "y.blind b2 FROM codierungen x JOIN codierungen y ON x.kommentar=y.kommentar "
                   "WHERE x.codierer=? AND y.codierer=? ORDER BY x.kommentar", (a, b))
    zeilen = [("Hasskommentar ja/nein", cohens_kappa([r["hass"] for r in paare], [r["h2"] for r in paare]))]
    for k, name in KATEGORIEN.items():
        zeilen.append((name, cohens_kappa([k in liste(r["kategorien"]) for r in paare],
                                          [k in liste(r["k2"]) for r in paare])))
    beide = [r for r in paare if r["hass"] and r["h2"]]
    zeilen.append(("Schweregrad (gewichtet, beide „ja“)", cohens_kappa(
        [r["schwere"] for r in beide], [r["s2"] for r in beide], "quadratisch")))
    for m, x in (("gegenrede", "g2"), ("zitat", "z2"), ("ironie", "i2")):
        zeilen.append((MARKER[m], cohens_kappa([r[m] for r in paare], [r[x] for r in paare])))
    for _, z in zeilen:
        z["deutung"] = deutung(z["kappa"])
    uneinig = [r["kommentar"] for r in paare if r["hass"] != r["h2"] or r["kategorien"] != r["k2"]]
    konsens = {r[0] for r in p.alle("SELECT kommentar FROM codierungen WHERE codierer=?", (KONSENS,))}
    return {"a": a, "b": b, "n": len(paare), "blind": sum(bool(r["b2"] or r["blind"]) for r in paare),
            "zeilen": [{"merkmal": m, **z} for m, z in zeilen],
            "uneinig": [{"nr": n, "id": kid(n), "geklaert": n in konsens} for n in uneinig]}


# ---------- Gütemaße ----------
def _prf(y, v, w):
    tp, fp, fn = (w * y * v).sum(-1), (w * (1 - y) * v).sum(-1), (w * y * (1 - v)).sum(-1)
    with np.errstate(divide="ignore", invalid="ignore"):
        return tp / (tp + fp), tp / (tp + fn), 2 * tp / (2 * tp + fp + fn)


def guete_werte(y, v, w, schicht, wdh=1000, startwert=1) -> dict:
    """Gewichtete Precision, Recall und F1 mit 95-%-Bootstrap-Intervall (je Schicht gezogen)."""
    y, v, w = (np.asarray(x, float) for x in (y, v, w))
    aus = dict(zip(("precision", "recall", "f1"), (None if np.isnan(x) else float(x) for x in _prf(y, v, w))))
    rng = np.random.default_rng(startwert)
    schicht = np.asarray(schicht)
    zieh = np.concatenate([rng.choice(i, (wdh, len(i))) for i in
                           (np.flatnonzero(schicht == s) for s in sorted(set(schicht)))], axis=1)
    for name, reihe in zip(("precision", "recall", "f1"), _prf(y[zieh], v[zieh], w[zieh])):
        reihe = reihe[~np.isnan(reihe)]
        aus[name + "_ki"] = [float(x) for x in np.percentile(reihe, [2.5, 97.5])] \
            if aus[name] is not None and len(reihe) > wdh / 2 else None
    aus.update(tp=int((y * v).sum()), fp=int(((1 - y) * v).sum()), fn=int((y * (1 - v)).sum()),
               tn=int(((1 - y) * (1 - v)).sum()))
    return aus


def guete(p, stichprobe: int) -> dict:
    s = p.eins("SELECT * FROM stichproben WHERE nr=?", (stichprobe,))
    if not s:
        raise KeyError("Stichprobe nicht gefunden")
    faelle, offen, sehend = [], 0, 0
    for f in p.alle("SELECT * FROM stichprobe_faelle WHERE stichprobe=? ORDER BY folge", (stichprobe,)):
        cod = _codierungen(p, f["kommentar"])
        g, _ = gold(cod)
        if not g:
            offen += 1
            continue
        sehend += not any(c["blind"] for c in cod)
        auto = {r["quelle"]: r for r in p.alle("SELECT * FROM automatik WHERE kommentar=? AND aktiv=1",
                                               (f["kommentar"],))}
        faelle.append((f, g, auto))
    aus = {"stichprobe": dict(s), "n": len(faelle), "offen": offen, "nicht_blind": sehend, "verfahren": []}
    if not faelle:
        return aus
    w = np.array([f["gewicht"] for f, _, _ in faelle])
    # Unvollständig codierte Schichten auf ihren vollen Umfang hochrechnen
    schicht = [f["schicht"] for f, _, _ in faelle]
    soll = {r[0]: r[1] for r in p.alle("SELECT schicht, sum(gewicht) FROM stichprobe_faelle WHERE stichprobe=? "
                                       "GROUP BY 1", (stichprobe,))}
    for sch in set(schicht):
        maske = np.array([x == sch for x in schicht])
        w[maske] *= soll[sch] / w[maske].sum()
    aus["schicht_fehlt"] = sorted(set(soll) - set(schicht))
    y = np.array([g["hass"] for _, g, _ in faelle], float)
    aus["praevalenz"] = _praevalenz(y, w, schicht)

    def kombi(a):
        return a.get("ki") or a.get("regel")
    for name, wahl in (("Regeln", lambda a: a.get("regel")), ("KI", lambda a: a.get("ki")),
                       ("Gesamt (KI, sonst Regeln)", kombi)):
        i = [j for j, (_, _, a) in enumerate(faelle) if wahl(a)]
        if not i or (name.startswith("Gesamt") and not any(a.get("ki") for _, _, a in faelle)):
            continue
        a = [wahl(faelle[j][2]) for j in i]
        g = [faelle[j][1] for j in i]
        wi, si = w[i], [schicht[j] for j in i]
        zeilen = [{"merkmal": "Hasskommentar", **guete_werte([x["hass"] for x in g], [x["hass"] for x in a], wi, si)}]
        for k, kn in KATEGORIEN.items():
            zeilen.append({"merkmal": kn, **guete_werte(
                [k in liste(x["kategorien"]) and x["hass"] for x in g],
                [k in liste(x["kategorien"]) and x["hass"] for x in a], wi, si)})
        f1 = [z["f1"] for z in zeilen[1:] if z["tp"] + z["fn"]]
        aus["verfahren"].append({"name": name, "n": len(i), "zeilen": zeilen,
                                 "versionen": sorted({f"{x['modell']} (Stand {x['version']})" for x in a}),
                                 "macro_f1": sum(f1) / len(f1) if f1 else None})
    return aus


def _praevalenz(y, w, schicht):
    """Hochgerechneter Anteil an Hasskommentaren mit 95-%-Bootstrap-Intervall."""
    rng = np.random.default_rng(1)
    schicht = np.asarray(schicht)
    i = np.concatenate([rng.choice(x, (2000, len(x))) for x in
                        (np.flatnonzero(schicht == s) for s in sorted(set(schicht)))], axis=1)
    b = (y[i] * w[i]).sum(1) / w[i].sum(1)
    return {"anteil": float((y * w).sum() / w.sum()), "ki": [float(x) for x in np.percentile(b, [2.5, 97.5])]}


# ---------- Aus Entscheidungen lernen ----------
def _lernfaelle(p):
    """Geprüfte Kommentare ohne Teststichproben, damit die Gütemessung unabhängig bleibt."""
    test = {r[0] for r in p.alle("SELECT f.kommentar FROM stichprobe_faelle f JOIN stichproben s ON s.nr=f.stichprobe "
                                 "WHERE s.zweck='test'")}
    je = collections.defaultdict(list)
    for r in p.alle("SELECT * FROM codierungen ORDER BY zeit, rowid"):
        if r["kommentar"] not in test:
            je[r["kommentar"]].append(dict(r))
    return {nr: gold(c)[0] for nr, c in je.items()}, len(test)


def verbesserungen(p) -> dict:
    faelle, test = _lernfaelle(p)
    anon = text.Anonymisierer(p)
    texte = {nr: anon(p.wert("SELECT text FROM mem.klar WHERE nr=?", (nr,))) for nr in faelle}
    # 1. Trefferquote je Regel
    je_regel = collections.defaultdict(list)
    for r in p.alle("SELECT * FROM treffer"):
        if r["kommentar"] in faelle:
            je_regel[r["regel"]].append(faelle[r["kommentar"]])
    regel_v = []
    for r in p.alle("SELECT * FROM regeln WHERE art<>'marker' AND aktiv=1 ORDER BY nr"):
        g = je_regel.get(r["nr"], [])
        if len(g) < 3:
            continue
        gut = sum(x["hass"] and bool(set(liste(x["kategorien"])) & set(liste(r["kategorien"]))) for x in g)
        neu = round((gut + 2 * r["sicherheit"]) / (len(g) + 2), 2)  # vorsichtig: Startwert zählt wie 2 Fälle
        aktion = "abschalten" if len(g) >= 5 and gut / len(g) < 0.2 else \
            ("sicherheit" if abs(neu - r["sicherheit"]) >= 0.1 else None)
        if aktion:
            regel_v.append({"nr": r["nr"], "muster": r["muster"], "geprueft": len(g), "richtig": gut,
                            "sicherheit": r["sicherheit"], "neu": neu, "aktion": aktion})
    # 2. Neue Begriffe aus übersehenen Hasskommentaren
    in_hass, sonst, kat = collections.Counter(), collections.Counter(), collections.defaultdict(collections.Counter)
    schwer = collections.defaultdict(list)
    n_h = n_s = 0
    for nr, g in faelle.items():
        w = set(text.begriffe(texte[nr]))
        if g["hass"]:
            n_h += 1
            verpasst = not p.wert("SELECT hass FROM automatik WHERE kommentar=? AND quelle='regel'", (nr,))
            for x in w:
                in_hass[x] += 1
                if verpasst:
                    kat[x].update(liste(g["kategorien"]))
                    schwer[x].append(g["schwere"])
        else:
            n_s += 1
            sonst.update(w)
    begriffe = []
    for x, verp in schwer.items():
        if in_hass[x] < 2 or not kat[x]:
            continue
        verh = ((in_hass[x] + .5) / (n_h + 1)) / ((sonst[x] + .5) / (n_s + 1))
        if verh < 3:
            continue
        begriffe.append({"begriff": x, "hass": in_hass[x], "ohne": sonst[x], "uebersehen": len(verp),
                         "kategorien": [k for k, n in kat[x].most_common() if n * 2 >= len(verp)] or
                                       [kat[x].most_common(1)[0][0]],
                         "schwere": round(sum(verp) / len(verp)),
                         "sicherheit": round(in_hass[x] / (in_hass[x] + sonst[x] + 1), 2)})
    begriffe.sort(key=lambda b: (-b["uebersehen"], b["ohne"], b["begriff"]))
    # 3. Beispiele für den KI-Prompt: von der Prüfung korrigierte Automatik-Urteile
    beispiele = []
    for nr, g in faelle.items():
        a = p.eins("SELECT * FROM automatik WHERE kommentar=? AND aktiv=1 ORDER BY quelle='ki' DESC", (nr,))
        if a and (a["hass"] != g["hass"] or a["kategorien"] != g["kategorien"]):
            beispiele.append({"nr": nr, "id": kid(nr), "text": texte[nr], "quelle": "KI" if a["quelle"] == "ki" else "Regeln",
                              "richtig": {"hass": bool(g["hass"]), "kategorien": liste(g["kategorien"]),
                                          "schweregrad": g["schwere"], **{m: bool(g[m]) for m in MARKER}}})
    return {"geprueft": len(faelle), "test_ausgeschlossen": test, "regeln": regel_v, "begriffe": begriffe[:30],
            "beispiele": beispiele[:40]}


def uebernehme(p, auswahl: dict) -> dict:
    """Übernimmt ausgewählte Vorschläge und bewertet danach alle Kommentare einmal neu."""
    v = verbesserungen(p)
    n = 0
    with p.tx() as c:
        for r in v["regeln"]:
            if r["nr"] in auswahl.get("regeln", []):
                if r["aktion"] == "abschalten":
                    c.execute("UPDATE regeln SET aktiv=0 WHERE nr=?", (r["nr"],))
                else:
                    c.execute("UPDATE regeln SET sicherheit=? WHERE nr=?", (r["neu"], r["nr"]))
                n += 1
        for b in v["begriffe"]:
            if b["begriff"] in auswahl.get("begriffe", []):
                emoji = bool(text.EMOJI.search(b["begriff"]))
                d = regeln.pruefe_eingabe({"art": "emoji" if emoji else "stichwort", "muster": b["begriff"],
                                           "kategorien": b["kategorien"], "schwere": b["schwere"],
                                           "sicherheit": b["sicherheit"],
                                           "notiz": f"{b['hass']} von {b['hass'] + b['ohne']} geprüften Fällen waren Hass"})
                d["herkunft"] = "aus Prüfung"
                c.execute(f"INSERT INTO regeln({','.join(d)}) VALUES({','.join('?' * len(d))})", tuple(d.values()))
                n += 1
        if n:
            regeln.neuer_stand(p, f"{n} Vorschläge aus der Prüfung übernommen")
            regeln.bewerte_alle(p)
        bsp = [b for b in v["beispiele"] if b["nr"] in auswahl.get("beispiele", [])]
        if bsp:
            from . import ki
            ki.ergaenze_beispiele(p, bsp)
    return {"regeln": n, "beispiele": len(bsp)}
