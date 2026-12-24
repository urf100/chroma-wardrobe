"""Druckfertige Diagramme (PNG 300 dpi, PDF und SVG mit eingebetteten Schriften)."""
import io
import logging
import threading
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.dates as mdates  # noqa: E402
import networkx as nx  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib import font_manager  # noqa: E402
from matplotlib.colors import LinearSegmentedColormap  # noqa: E402
from matplotlib.figure import Figure  # noqa: E402
from matplotlib.patches import FancyBboxPatch  # noqa: E402
from matplotlib.ticker import MaxNLocator  # noqa: E402

from . import KATEGORIEN, auswerten  # noqa: E402

logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)  # Emoji-Schrift hat keinen Fettschnitt
font_manager.fontManager.addfont(Path(__file__).parent / "schriften" / "NotoEmoji.ttf")
BLAU, ORANGE, TUERKIS = "#257de0", "#f47230", "#00b894"
TINTE, GRAU, LINIE = "#191919", "#666666", "#dedede"
RAMPE = LinearSegmentedColormap.from_list("blau", ["#f3f8fe", "#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"])
STIL = {"font.family": ["DejaVu Sans", "Noto Emoji"], "font.size": 9, "axes.edgecolor": LINIE, "axes.labelcolor": GRAU,
        "xtick.color": GRAU, "ytick.color": GRAU, "text.color": TINTE, "axes.spines.top": False, "axes.spines.right": False,
        "axes.spines.left": False, "axes.grid": True, "axes.grid.axis": "y", "grid.color": "#ebebeb", "grid.linewidth": .8,
        "axes.axisbelow": True, "xtick.major.size": 0, "ytick.major.size": 0, "svg.fonttype": "path", "pdf.fonttype": 42,
        "axes.titlesize": 10, "axes.titleweight": "bold", "axes.titlelocation": "left", "figure.dpi": 100}
BREITE = 6.3  # Zoll = 16 cm, Satzspiegel einer A4-Seite
_schloss = threading.Lock()


def _zahl(n):
    return f"{n:,.0f}".replace(",", ".")


def _prozent(x):
    return f"{x:.1f}".replace(".", ",") + " %"


def _achse(ax, y=True):
    ax.yaxis.set_major_locator(MaxNLocator(5, integer=True))
    ax.yaxis.set_major_formatter(lambda v, _: _zahl(v))


def _balken_h(ax, namen, werte, beschriftung=None, farbe=BLAU):
    y = np.arange(len(namen))[::-1]
    ax.barh(y, werte, height=.56, color=farbe)
    ax.set_yticks(y, namen, color=TINTE)
    ax.grid(False)
    ax.set_xticks([])
    ax.spines["bottom"].set_visible(False)
    m = max(max(werte, default=0), 1)
    for yy, w, t in zip(y, werte, beschriftung or [_zahl(w) for w in werte]):
        ax.text(w + m * .012, yy, t, va="center", color=TINTE)
    ax.set_xlim(0, m * 1.12)


def _zeitachse(ax, idx):
    if len(idx) <= 8:
        ax.set_xticks(idx, [d.strftime("%d.%m.%y") for d in idx])
    else:
        lok = mdates.AutoDateLocator(minticks=4, maxticks=8)
        ax.xaxis.set_major_locator(lok)
        ax.xaxis.set_major_formatter(mdates.DateFormatter("%m/%Y" if (idx[-1] - idx[0]).days > 400 else "%d.%m.%y"))


def _breite_tage(v):
    return .62 * (np.diff(mdates.date2num(v.index)).min() if len(v) > 1 else 1)


def bild_verlauf(p, df):
    v = auswerten.verlauf(df)
    if v.empty:
        return None
    t = {"D": "Tag", "W": "Woche", "M": "Monat"}[auswerten.takt(df)]
    f = Figure((BREITE, 4.4), layout="constrained")
    a, b = f.subplots(2, 1, sharex=True)
    a.bar(v.index, v["hass"], width=_breite_tage(v), color=BLAU)
    a.set_title(f"Hasskommentare je {t}")
    _achse(a)
    b.plot(v.index, v["anteil"], color=BLAU, lw=2, marker="o", ms=5, mec="white", mew=1.2, solid_capstyle="round")
    b.set_title(f"Anteil an allen Kommentaren je {t} (%)")
    b.set_ylim(0, min(104, max(5, np.nanmax(v["anteil"]) * 1.2)))
    _zeitachse(b, v.index)
    return f


def bild_verlauf_kategorien(p, df):
    v = auswerten.verlauf(df)
    if v.empty:
        return None
    f = Figure((BREITE, 6), layout="constrained")
    achsen = f.subplots(4, 2, sharex=True, sharey=True).ravel()
    for ax, (k, n) in zip(achsen, KATEGORIEN.items()):
        ax.bar(v.index, v[k], width=_breite_tage(v), color=BLAU)
        ax.set_title(n, fontsize=9)
        _achse(ax)
        _zeitachse(ax, v.index)
        ax.tick_params(axis="x", rotation=35, labelsize=7.5, labelbottom=ax is achsen[5] or ax is achsen[6])
    achsen[7].set_visible(False)
    return f


def bild_kategorien(p, df):
    h = auswerten.haeufigkeiten(df).sort_values("Anzahl", ascending=False, kind="stable")
    if not h["Anzahl"].sum():
        return None
    f = Figure((BREITE, 2.9), layout="constrained")
    ax = f.subplots()
    _balken_h(ax, list(h["Kategorie"]), list(h["Anzahl"]))
    ax.set_title("Hasskommentare nach Kategorie")
    f.supxlabel("Mehrfachzuordnung möglich", fontsize=8, color=GRAU)
    return f


def bild_schwere(p, df):
    h = df[df["hass"] == 1]
    if h.empty:
        return None
    w = [int((h["schwere"] == s).sum()) for s in range(1, 6)]
    f = Figure((BREITE, 2.9), layout="constrained")
    ax = f.subplots()
    ax.bar(range(1, 6), w, width=.5, color=["#84b9f3", "#519ced", "#257de0", "#1b64be", "#0e3d7e"])
    for x, y in enumerate(w, 1):
        ax.text(x, y + max(w) * .02, _zahl(y), ha="center", va="bottom")
    ax.set_xticks(range(1, 6), ["1\nAndeutung", "2\nBeleidigung", "3\nHerabwürdigung", "4\nEntmenschlichung", "5\nGewaltdrohung"], color=TINTE)
    ax.set_yticks([])
    ax.grid(False)
    ax.set_ylim(0, max(w) * 1.12)
    ax.set_title("Hasskommentare nach Schweregrad")
    return f


def bild_kreuz(p, df):
    k = auswerten.kreuztabelle(df)
    if not k.values.sum():
        return None
    f = Figure((BREITE, 3.4), layout="constrained")
    ax = f.subplots()
    ax.imshow(k.values, cmap=RAMPE, aspect="auto", vmin=0)
    ax.set_xticks(range(5), range(1, 6))
    ax.set_yticks(range(len(k)), k.index, color=TINTE)
    ax.set_xlabel("Schweregrad")
    ax.grid(False)
    ax.set_xticks(np.arange(-.5, 5), minor=True)
    ax.set_yticks(np.arange(-.5, len(k)), minor=True)
    ax.grid(which="minor", color="white", linewidth=2)
    ax.tick_params(which="minor", length=0)
    ax.spines[:].set_visible(False)
    for (i, j), v in np.ndenumerate(k.values):
        ax.text(j, i, _zahl(v), ha="center", va="center", color="white" if v > k.values.max() * .5 else TINTE)
    ax.set_title("Anzahl nach Kategorie und Schweregrad")
    return f


def bild_begriffe(p, df):
    t = auswerten.begriffstabelle(p, df, 20)
    if t.empty:
        return None
    f = Figure((BREITE, .6 + .23 * len(t)), layout="constrained")
    ax = f.subplots()
    _balken_h(ax, list(t["Begriff"]), list(t["Hasskommentare"]))
    ax.set_title("Häufigste Begriffe (Anzahl Hasskommentare)")
    return f


def bild_netz(p, df):
    g = auswerten.netz(p, df)
    if g.number_of_edges() < 2:
        return None
    pos = _anordnung(g)
    f = Figure((BREITE, 5.4), layout="constrained")
    ax = f.subplots()
    ax.axis("off")
    mk = max(d["gemeinsam"] for *_, d in g.edges(data=True))
    for a, b, d in g.edges(data=True):
        ax.plot(*zip(pos[a], pos[b]), color="#c4c4c4", lw=.6 + 2.6 * d["gemeinsam"] / mk, zorder=1, solid_capstyle="round")
    n = np.array([g.nodes[w]["anzahl"] for w in g])
    ax.scatter(*np.array([pos[w] for w in g]).T, s=30 + 220 * n / n.max(), color=BLAU, edgecolor="white", linewidth=1.5, zorder=2)
    texte = [ax.annotate(w, pos[w], (0, 5 + 7 * np.sqrt(g.nodes[w]["anzahl"] / n.max())), textcoords="offset points",
                         ha="center", va="bottom", fontsize=7.5, zorder=3,
                         bbox={"boxstyle": "round,pad=.1", "fc": "white", "ec": "none", "alpha": .75}) for w in g]
    ax.margins(.09)
    _entzerre(f, texte)
    ax.set_title("Gemeinsam auftretende Begriffe in Hasskommentaren")
    return f


def _anordnung(g):
    """Ordnet jede zusammenhängende Gruppe für sich an und setzt die Gruppen zeilenweise nebeneinander."""
    teile = sorted((sorted(c) for c in nx.connected_components(g)), key=lambda c: (-len(c), c))
    seiten = [np.sqrt(len(c)) + .35 for c in teile]
    breite = max(max(seiten), np.sqrt(sum(s * s for s in seiten)) * 1.15)
    pos, x, y, zeile = {}, 0.0, 0.0, 0.0
    for c, s in zip(teile, seiten):
        if x and x + s > breite + 1e-9:
            x, y, zeile = 0.0, y - zeile, 0.0
        lage = nx.spring_layout(g.subgraph(c), seed=1, weight=None, k=1.6 / np.sqrt(len(c)), iterations=300)
        for w, (a, b) in lage.items():
            pos[w] = (x + s / 2 + a * (s - .9) / 2, y - s / 2 + b * (s - .9) / 2)
        x, zeile = x + s, max(zeile, s)
    return pos


def _entzerre(f, texte, runden=60):
    """Schiebt überlappende Beschriftungen senkrecht auseinander."""
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    r = FigureCanvasAgg(f).get_renderer()
    f.draw_without_rendering()
    for _ in range(runden):
        ruhig = True
        k = [t.get_window_extent(r) for t in texte]
        for i in range(len(texte)):
            for j in range(i):
                if k[i].overlaps(k[j]):
                    ruhig = False
                    o, u = (i, j) if k[i].y0 >= k[j].y0 else (j, i)
                    texte[o].xyann = (texte[o].xyann[0], texte[o].xyann[1] + 1.5)
                    texte[u].xyann = (texte[u].xyann[0], texte[u].xyann[1] - 1.5)
        if ruhig:
            break


def bild_themen(p, df):
    t = auswerten.themen(p, df)["themen"]
    if not t:
        return None
    zeilen = (len(t) + 1) // 2
    f = Figure((BREITE, 1.75 * zeilen + .2), layout="constrained")
    achsen = np.atleast_1d(f.subplots(zeilen, 2)).ravel()
    for i, (ax, th) in enumerate(zip(achsen, t), 1):
        _balken_h(ax, [w for w, _ in th["begriffe"]], [g for _, g in th["begriffe"]], [""] * len(th["begriffe"]))
        ax.set_ylim(len(th["begriffe"]) - 6.5, len(th["begriffe"]) - .5)
        ax.set_title(f"Thema {i} ({_zahl(th['anzahl'])} Kommentare)", fontsize=9)
    for ax in achsen[len(t):]:
        ax.set_visible(False)
    f.supxlabel("Relatives Gewicht des Begriffs im Thema", fontsize=8, color=GRAU)
    return f


def bild_guete(g):
    """Precision, Recall und F1 mit 95-%-Intervall, je Verfahren eine Farbe."""
    if not g.get("verfahren"):
        return None
    farben = dict(zip(("Regeln", "KI", "Gesamt (KI, sonst Regeln)"), (BLAU, ORANGE, TUERKIS)))
    merkmale = [z["merkmal"] for z in g["verfahren"][0]["zeilen"]]
    f = Figure((BREITE, 3.8), layout="constrained")
    achsen = f.subplots(1, 3, sharey=True)
    for ax, (k, n) in zip(achsen, (("precision", "Precision"), ("recall", "Recall"), ("f1", "F1"))):
        for vi, v in enumerate(g["verfahren"]):
            versatz = (vi - (len(g["verfahren"]) - 1) / 2) * .24
            for i, z in enumerate(v["zeilen"]):
                if z[k] is None:
                    continue
                y = len(merkmale) - 1 - i - versatz
                if z[k + "_ki"]:
                    ax.plot(z[k + "_ki"], [y, y], color=farben[v["name"]], lw=2, alpha=.45, solid_capstyle="round")
                ax.plot(z[k], y, "o", ms=6.5, color=farben[v["name"]], mec="white", mew=1.2, label=v["name"] if i == 0 else None)
        ax.set_xlim(-.03, 1.03)
        ax.set_xticks([0, .5, 1], ["0", "0,5", "1"])
        ax.set_title(n)
        ax.grid(axis="x")
    achsen[0].set_yticks(range(len(merkmale)), merkmale[::-1], color=TINTE)
    if len(g["verfahren"]) > 1:
        f.legend(*achsen[2].get_legend_handles_labels(), loc="outside lower center", ncols=3, frameon=False)
    return f


BILDER = {"verlauf": ("Zeitverlauf", bild_verlauf), "verlauf_kategorien": ("Zeitverlauf je Kategorie", bild_verlauf_kategorien),
          "kategorien": ("Kategorien", bild_kategorien), "schwere": ("Schweregrade", bild_schwere),
          "kreuz": ("Kategorie und Schweregrad", bild_kreuz), "begriffe": ("Häufige Begriffe", bild_begriffe),
          "netz": ("Begriffsnetz", bild_netz), "themen": ("Themen", bild_themen)}


def zeichne(funktion, *args, format="svg") -> bytes | None:
    with _schloss, matplotlib.rc_context(STIL):
        f = funktion(*args)
        if f is None:
            return None
        b = io.BytesIO()
        f.savefig(b, format=format, dpi=300, facecolor="white", metadata={"Date": None} if format == "svg" else None)
        return b.getvalue()


def karte(text_: str, pseudonym: str, zeit: str, likes=None, format="png") -> bytes:
    """Nachgestellte, anonyme Abbildung eines Kommentars."""
    import textwrap
    zeilen = [z for a in text_.splitlines() for z in (textwrap.wrap(a, 62) or [""])]
    with _schloss, matplotlib.rc_context(STIL):
        hoehe = .95 + .22 * len(zeilen)
        f = Figure((BREITE, hoehe))
        ax = f.add_axes((0, 0, 1, 1))
        ax.set_xlim(0, BREITE)
        ax.set_ylim(0, hoehe)
        ax.axis("off")
        ax.add_patch(FancyBboxPatch((.08, .08), BREITE - .16, hoehe - .16, boxstyle="round,pad=0,rounding_size=.1", fc="white", ec="#c4c4c4", lw=1))
        ax.add_patch(matplotlib.patches.Circle((.45, hoehe - .42), .19, fc="#dedede", ec="none"))
        o = hoehe - .33
        ax.text(.78, o, pseudonym, fontsize=9.5, weight="bold", va="center", parse_math=False)
        ax.text(.78, o - .19, zeit + (f" · {likes} „Gefällt mir“" if likes is not None else ""), fontsize=7.5, color=GRAU, va="center")
        for i, z in enumerate(zeilen):
            ax.text(.78, o - .46 - .22 * i, z, fontsize=10, va="center", parse_math=False)
        ax.text(BREITE - .2, .19, "nachgestellte Darstellung, anonymisiert", fontsize=6, color=GRAU, ha="right", va="center")
        b = io.BytesIO()
        f.savefig(b, format=format, dpi=300, facecolor="white")
        return b.getvalue()
