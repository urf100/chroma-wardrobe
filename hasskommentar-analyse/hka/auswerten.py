"""Kennzahlen, Zeitverläufe, Themen und Begriffsnetz."""
import collections
import datetime as dt
import itertools
import math

import networkx as nx
import numpy as np
import pandas as pd

from . import KATEGORIEN, MARKER, text
from .db import kid, liste, lokal


def daten(p, basis="alle", mit_text=False) -> pd.DataFrame:
    """Eine Zeile je Kommentar, ohne Namen, Links und Plattform-IDs. basis: 'alle' oder 'geprueft'."""
    sql = ("SELECT k.nr, k.beitrag, k.eltern, k.person, k.zeit, k.zeit_ungenau, k.likes, k.abgerufen, k.weg, "
           "e.quelle, e.hass, e.verdacht, e.kategorien, e.schwere, e.sicherheit, e.gegenrede, e.zitat, e.ironie, e.uneinig "
           "FROM kommentare k JOIN ergebnis e ON e.kommentar=k.nr WHERE k.geloescht=0")
    if basis == "geprueft":
        sql += " AND e.quelle='geprüft'"
    zeilen = []
    texte = dict(p.alle("SELECT nr, text FROM mem.klar")) if mit_text else {}
    anon = text.Anonymisierer(p) if mit_text else None
    for r in p.alle(sql + " ORDER BY k.nr"):
        z = lokal(r["zeit"])
        kats = liste(r["kategorien"])
        d = {"id": kid(r["nr"]), "nr": r["nr"], "beitrag": f"B{r['beitrag']:05d}" if r["beitrag"] else "",
             "antwort_auf": kid(r["eltern"]) if r["eltern"] else "", "person": r["person"],
             "zeit": z.replace(tzinfo=None) if z else pd.NaT, "zeit_ungenau": r["zeit_ungenau"],
             "abgerufen": lokal(r["abgerufen"]).replace(tzinfo=None), "erhebungsweg": r["weg"],
             "likes": r["likes"], "quelle": r["quelle"], "hass": r["hass"], "verdacht": r["verdacht"],
             "schwere": r["schwere"], "sicherheit": r["sicherheit"],
             **{k: int(k in kats) for k in KATEGORIEN}, **{m: r[m] for m in MARKER}, "uneinig": r["uneinig"]}
        if mit_text:
            d["text"] = anon(texte[r["nr"]])
        zeilen.append(d)
    spalten = ["id", "nr", "beitrag", "antwort_auf", "person", "zeit", "zeit_ungenau", "abgerufen", "erhebungsweg", "likes",
               "quelle", "hass", "verdacht", "schwere", "sicherheit", *KATEGORIEN, *MARKER, "uneinig"] + (["text"] if mit_text else [])
    df = pd.DataFrame(zeilen, columns=spalten)
    df["zeit"] = pd.to_datetime(df["zeit"])
    df["likes"] = pd.to_numeric(df["likes"]).astype("Float64")
    return df


def wilson(k, n):
    if not n:
        return None
    z, a = 1.96, k / n
    m = (a + z * z / (2 * n)) / (1 + z * z / n)
    h = z * math.sqrt(a * (1 - a) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return [max(0.0, m - h), min(1.0, m + h)]


def kennzahlen(p, df) -> dict:
    n, h = len(df), int(df["hass"].sum())
    return {"kommentare": n, "hass": h, "anteil": h / n if n else None, "anteil_ki": wilson(h, n),
            "verdacht": int(df["verdacht"].sum()), "geprueft": int((df["quelle"] == "geprüft").sum()),
            "uneinig": int(df["uneinig"].sum()), "beitraege": int(df.loc[df["beitrag"] != "", "beitrag"].nunique()),
            "personen": int(df.loc[df["person"] != "unbekannt", "person"].nunique()),
            "ohne_zeit": int(df["zeit"].isna().sum()), "marker": {m: int(df[m].sum()) for m in MARKER},
            "von": df["zeit"].min().strftime("%d.%m.%Y") if df["zeit"].notna().any() else None,
            "bis": df["zeit"].max().strftime("%d.%m.%Y") if df["zeit"].notna().any() else None}


def haeufigkeiten(df) -> pd.DataFrame:
    h = df[df["hass"] == 1]
    z = [{"Kategorie": n, "Anzahl": int(h[k].sum()), "Anteil an Hasskommentaren (%)": round(100 * h[k].mean(), 1) if len(h) else 0.0,
          "Anteil an allen (%)": round(100 * h[k].sum() / len(df), 2) if len(df) else 0.0,
          "Mittlerer Schweregrad": round(h.loc[h[k] == 1, "schwere"].mean(), 2) if h[k].sum() else None}
         for k, n in KATEGORIEN.items()]
    ohne = int((h[list(KATEGORIEN)].sum(axis=1) == 0).sum())
    if ohne:
        z.append({"Kategorie": "ohne Kategorie", "Anzahl": ohne, "Anteil an Hasskommentaren (%)": round(100 * ohne / len(h), 1),
                  "Anteil an allen (%)": round(100 * ohne / len(df), 2), "Mittlerer Schweregrad": None})
    return pd.DataFrame(z)


def kreuztabelle(df) -> pd.DataFrame:
    h = df[df["hass"] == 1]
    return pd.DataFrame({n: [int(((h[k] == 1) & (h["schwere"] == s)).sum()) for s in range(1, 6)] for k, n in KATEGORIEN.items()},
                        index=pd.Index(range(1, 6), name="Schweregrad")).T


def takt(df) -> str:
    z = df["zeit"].dropna()
    tage = (z.max() - z.min()).days if len(z) else 0
    return "D" if tage <= 45 else "W" if tage <= 400 else "M"


def verlauf(df, t=None) -> pd.DataFrame:
    """Je Zeitabschnitt: alle, Hass, Anteil und Kategorien. Leere Abschnitte bleiben als 0 stehen."""
    t = t or takt(df)
    d = df[df["zeit"].notna()].copy()
    if d.empty:
        return pd.DataFrame(columns=["alle", "hass", "anteil", *KATEGORIEN])
    d["_p"] = d["zeit"].dt.to_period({"D": "D", "W": "W-SUN", "M": "M"}[t])
    for k in KATEGORIEN:
        d[k] = d[k] * d["hass"]
    g = d.groupby("_p")[["hass", *KATEGORIEN]].sum()
    g.insert(0, "alle", d.groupby("_p").size())
    g = g.reindex(pd.period_range(g.index.min(), g.index.max(), freq=g.index.freq), fill_value=0)
    g.insert(2, "anteil", (g["hass"] / g["alle"].where(g["alle"] > 0) * 100).astype(float))
    g.index = g.index.to_timestamp()
    g.index.name = "Beginn"
    return g


def _begriffe(p, df, nur_hass=True):
    nrn = set(df.loc[df["hass"] == 1, "nr"] if nur_hass else df["nr"])
    anon = text.Anonymisierer(p)
    return {r["nr"]: text.begriffe(anon(r["text"])) for r in p.alle("SELECT nr, text FROM mem.klar ORDER BY nr") if r["nr"] in nrn}


def begriffstabelle(p, df, n=25) -> pd.DataFrame:
    """Häufige Begriffe in Hasskommentaren, gezählt nach Kommentaren, mit Vergleich zu den übrigen."""
    alle = _begriffe(p, df, False)
    hass = set(df.loc[df["hass"] == 1, "nr"])
    a, b = collections.Counter(), collections.Counter()
    for nr, w in alle.items():
        (a if nr in hass else b).update(set(w))
    nh, ns = len(hass), len(alle) - len(hass)
    z = [{"Begriff": w, "Hasskommentare": k, "übrige Kommentare": b[w],
          "Verhältnis der Anteile": round(((k + .5) / (nh + 1)) / ((b[w] + .5) / (ns + 1)), 2)} for w, k in a.items() if k >= 2]
    df2 = pd.DataFrame(z, columns=["Begriff", "Hasskommentare", "übrige Kommentare", "Verhältnis der Anteile"])
    return df2.sort_values(["Hasskommentare", "Begriff"], ascending=[False, True]).head(n).reset_index(drop=True)


def netz(p, df, knoten=40, min_gemeinsam=2) -> nx.Graph:
    """Kante = Begriffe stehen in mindestens n Hasskommentaren gemeinsam und häufiger als zufällig (PMI > 0)."""
    texte = [set(w) for w in _begriffe(p, df).values()]
    h = collections.Counter(w for t in texte for w in t)
    top = {w for w, k in sorted(h.items(), key=lambda x: (-x[1], x[0]))[:knoten] if k >= 2}
    paare = collections.Counter(x for t in texte for x in itertools.combinations(sorted(t & top), 2))
    g = nx.Graph()
    for (a, b), k in sorted(paare.items()):
        pmi = math.log2(k * len(texte) / (h[a] * h[b]))
        if k >= min_gemeinsam and pmi > 0:
            g.add_edge(a, b, gemeinsam=k, pmi=round(pmi, 3))
    for w in g:
        g.nodes[w]["anzahl"] = h[w]
    return g


def themen(p, df, k=5, worte=6, startwert=1) -> dict:
    """Themen per nicht-negativer Matrixfaktorisierung (NMF) auf TF-IDF-Werten der Hasskommentare."""
    b = {nr: w for nr, w in _begriffe(p, df).items() if len(set(w)) >= 2}
    df_ = collections.Counter(w for t in b.values() for w in set(t))
    vok = [w for w, n in sorted(df_.items(), key=lambda x: (-x[1], x[0]))[:1000] if 2 <= n <= max(2, .6 * len(b))]
    k = min(k, len(vok) // 3, len(b) // 5)
    if k < 2:
        return {"themen": [], "hinweis": "Für Themen braucht es mehr Hasskommentare (Richtwert: mindestens 50)."}
    i = {w: j for j, w in enumerate(vok)}
    nrn = list(b)
    x = np.zeros((len(b), len(vok)), np.float32)
    for z, nr in enumerate(nrn):
        for w in b[nr]:
            if w in i:
                x[z, i[w]] += 1
    x = np.log1p(x) * np.log(len(b) / np.array([df_[w] for w in vok], np.float32) + 1)
    norm = np.linalg.norm(x, axis=1)
    x, nrn = x[norm > 0] / norm[norm > 0, None], [n for n, v in zip(nrn, norm) if v > 0]
    rng = np.random.default_rng(startwert)
    w_, h_ = rng.random((len(nrn), k), np.float32) + .01, rng.random((k, len(vok)), np.float32) + .01
    for _ in range(200):
        h_ *= (w_.T @ x) / (w_.T @ w_ @ h_ + 1e-9)
        w_ *= (x @ h_.T) / (w_ @ (h_ @ h_.T) + 1e-9)
    staerke = w_ * h_.sum(1)
    zu = staerke.argmax(1)
    aus = []
    for t in range(k):
        o = [j for j in np.argsort(-h_[t])[:worte] if h_[t, j] > .05 * h_[t].max()]
        bsp = [nrn[j] for j in np.argsort(-staerke[:, t])[:3] if zu[j] == t]
        aus.append({"anzahl": int((zu == t).sum()), "begriffe": [(vok[j], round(float(h_[t, j] / h_[t].max()), 3)) for j in o],
                    "beispiele": [kid(n) for n in bsp]})
    aus.sort(key=lambda t: -t["anzahl"])
    return {"themen": aus, "hinweis": f"{len(nrn)} Hasskommentare mit mindestens zwei auswertbaren Begriffen; Startwert {startwert}."}


def heute():
    return dt.date.today().strftime("%d.%m.%Y")
