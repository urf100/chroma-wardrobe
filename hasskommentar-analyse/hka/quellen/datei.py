"""Import aus CSV und JSON sowie Handerfassung (kopierter Text aus Instagram)."""
import csv
import datetime as dt
import io
import json
import re

from .. import krypto
from .instagram import zerlege_link

FELDER = {
    "text": ("text", "kommentar", "comment", "comment_text", "commenttext", "inhalt", "message", "body", "content"),
    "extern": ("id", "kommentar_id", "comment_id", "commentid", "extern"),
    "verfasser": ("verfasser", "username", "user", "author", "nutzer", "name", "ownerusername", "autor", "profile_name"),
    "zeit": ("zeit", "timestamp", "date", "datum", "created_at", "created_time", "created_utc", "createdat", "zeitstempel", "time"),
    "likes": ("likes", "like_count", "likecount", "gefaellt", "gefällt", "likescount", "score"),
    "link": ("link", "url", "permalink", "comment_url", "commenturl", "kommentar_link"),
    "eltern": ("eltern", "parent_id", "parentid", "antwort_auf", "reply_to", "parent", "parent_comment_id"),
    "beitrag_id": ("beitrag_id", "post_id", "media_id", "postid", "shortcode"),
    "beitrag_link": ("beitrag_link", "post_url", "posturl", "media_url", "post_link"),
    "beitrag_text": ("beitrag_text", "caption", "post_text", "ursprungspost"),
    "kanal": ("kanal", "channel", "account", "konto", "page", "seite", "post_author"),
}


def lies_zeit(s) -> str | None:
    """Versteht ISO, deutsches Datum und Unix-Zeit. Ohne Zeitzone gilt die Ortszeit dieses Rechners."""
    if s is None or str(s).strip() == "":
        return None
    s = str(s).strip()
    if re.fullmatch(r"\d{9,10}(\.\d+)?|\d{13}", s):
        z = dt.datetime.fromtimestamp(float(s) / (1000 if len(s) == 13 else 1), dt.timezone.utc)
    else:
        z = None
        try:
            z = dt.datetime.fromisoformat(re.sub(r"([+-]\d{2})(\d{2})$", r"\1:\2", s.replace("Z", "+00:00")))
        except ValueError:
            for f in ("%d.%m.%Y %H:%M:%S", "%d.%m.%Y %H:%M", "%d.%m.%Y, %H:%M", "%d.%m.%Y", "%d.%m.%y %H:%M", "%d.%m.%y"):
                try:
                    z = dt.datetime.strptime(s, f)
                    break
                except ValueError:
                    pass
        if z is None:
            raise ValueError(f"Datum „{s[:40]}“ nicht erkannt")
        z = z.astimezone(dt.timezone.utc)
    return z.strftime("%Y-%m-%dT%H:%M:%SZ")


def _flach(eintraege, eltern=None):
    for e in eintraege:
        if not isinstance(e, dict):
            raise ValueError("JSON: Erwartet wird eine Liste von Objekten.")
        antworten = e.get("replies")
        z = {k: v for k, v in e.items() if not isinstance(v, (dict, list))}
        if eltern and not z.get("parent_id"):
            z["parent_id"] = eltern
        yield z
        if isinstance(antworten, dict):
            antworten = antworten.get("data")
        if isinstance(antworten, list):
            yield from _flach(antworten, e.get("id"))


def lies(name: str, daten: bytes) -> tuple[list[str], list[dict]]:
    """Rückgabe: Spalten und Zeilen."""
    for kod in ("utf-8-sig", "utf-16", "cp1252") if daten[:2] in (b"\xff\xfe", b"\xfe\xff") else ("utf-8-sig", "cp1252"):
        try:
            t = daten.decode(kod)
            break
        except UnicodeError:
            continue
    else:
        raise ValueError("Zeichenkodierung nicht erkannt. Bitte als UTF-8 speichern.")
    if name.lower().endswith((".json", ".jsonl", ".ndjson")) or t.lstrip()[:1] in "[{":
        try:
            d = json.loads(t)
        except ValueError:
            try:
                d = [json.loads(z) for z in t.splitlines() if z.strip()]
            except ValueError as e:
                raise ValueError(f"Die JSON-Datei ist fehlerhaft: {e}") from e
        if isinstance(d, dict):
            d = next((d[k] for k in ("data", "comments", "kommentare", "items") if isinstance(d.get(k), list)), [d])
        zeilen = list(_flach(d))
    else:
        kopf = t.splitlines()[0] if t.strip() else ""
        trenner = max(";,\t|", key=kopf.count)
        zeilen = [{(k or "").strip(): v for k, v in z.items() if k is not None}
                  for z in csv.DictReader(io.StringIO(t, newline=""), delimiter=trenner)]
    if not zeilen:
        raise ValueError("Die Datei enthält keine Zeilen.")
    return list(dict.fromkeys(k for z in zeilen for k in z)), zeilen


def zuordnung(spalten) -> dict:
    aus, frei = {}, {s.lower().strip().replace(" ", "_"): s for s in spalten}
    for feld, namen in FELDER.items():
        for n in namen:
            if n in frei:
                aus[feld] = frei.pop(n)
                break
    return aus


def importiere(p, zeilen, zu: dict, weg="Import", kanal="", beitrag_link="") -> dict:
    """Übernimmt Zeilen. Fehlerhafte Zeilen werden gezählt und gemeldet, nicht still ausgelassen."""
    if not zu.get("text"):
        raise ValueError("Bitte die Spalte mit dem Kommentartext zuordnen.")
    neu, bekannt, fehler, nrn, haupt = 0, 0, [], [], None
    with p.tx():
        for i, z in enumerate(zeilen, 2):
            try:
                w = {f: (str(z.get(s)).strip() if z.get(s) is not None else "") for f, s in zu.items() if s}
                if not w.get("text"):
                    raise ValueError("kein Kommentartext")
                blink = w.get("beitrag_link") or beitrag_link
                teile = zerlege_link(w.get("link")) or zerlege_link(blink)
                if not blink and teile:
                    blink = f"https://www.instagram.com/p/{teile[0]}/"
                likes = re.sub(r"[.\s]", "", w.get("likes") or "")
                k = {"text": w["text"], "verfasser": w.get("verfasser", "").lstrip("@"), "zeit": lies_zeit(w.get("zeit")),
                     "zeit_ungenau": z.get("_zeit_ungenau"), "likes": int(float(likes)) if likes else None,
                     "link": w.get("link") or blink, "eltern": w.get("eltern") or None}
                direkt = teile and (teile[2] or teile[1])
                k["extern"] = w.get("extern") or direkt or "h-" + krypto.sha256(krypto.kanonisch(
                    [blink, k["verfasser"], k["text"], None if k["zeit_ungenau"] else k["zeit"]]))[:32]
                if z.get("antwort"):
                    k["eltern"] = haupt
                else:
                    haupt = k["extern"]
                b_id = w.get("beitrag_id") or (teile and teile[0]) or blink
                b = None
                if b_id or w.get("beitrag_text"):
                    b = p.speichere_beitrag({"extern": b_id or "h-" + krypto.sha256(w["beitrag_text"].encode())[:32],
                                             "link": blink, "text": w.get("beitrag_text"), "kanal": w.get("kanal") or kanal}, weg)
                nr, ist_neu = p.speichere_kommentar(k, b, weg)
                nrn.append(nr)
                neu, bekannt = neu + ist_neu, bekannt + (not ist_neu)
            except (ValueError, OverflowError, OSError) as e:
                fehler.append(f"Zeile {i}: {e}")
        p.protokoll("import", None, {"weg": weg, "neu": neu, "bekannt": bekannt, "fehler": len(fehler)})
    return {"neu": neu, "bekannt": bekannt, "fehler": fehler, "nrn": nrn}


# ---------- Kopierter Text aus der Instagram-Webseite ----------
_ZEIT = re.compile(r"^(?:vor\s+)?(\d+)\s*(sek|s|min|m|std|h|t|d|tage?n?|tag|w|wo|wochen?|monate?n?|jahre?n?|j|y)\b\.?$", re.I)
_LIKES = re.compile(r"^(?:gefällt\s+)?([\d.]+)\s*(?:mal|„gefällt mir“-angaben?|„gefällt mir“-angabe|likes?)$", re.I)
_ENDE = re.compile(r"^(?:antworten|reply)$", re.I)
_MUELL = re.compile(r"^(?:profilbild von .+|.+s profile picture|verifiziert|verified|bearbeitet|edited|übersetzung anzeigen|see translation|"
                    r"gefällt mir|like|[•·]|(?:alle\s+)?(?:\d+\s+)?antworten (?:ansehen|anzeigen|verbergen|ausblenden).*|"
                    r"(?:view|hide) (?:all )?(?:\d+ )?repl(?:y|ies).*|kommentar-optionen|mehr|more)$", re.I)
_KONTO = re.compile(r"^@?[a-z0-9._]{1,30}$")
_MIN = {"s": 1 / 60, "m": 1, "h": 60, "d": 1440, "w": 10080, "M": 43200, "y": 525600}


def _alter(m) -> int:
    n, e = int(m[1]), m[2].lower()
    k = {"sek": "s", "s": "s", "min": "m", "m": "m", "std": "h", "h": "h", "w": "w", "wo": "w", "j": "y", "y": "y"}.get(e)
    k = k or ("w" if e.startswith("woche") else "M" if e.startswith("monat") else "y" if e.startswith("jahr") else "d")
    return int(n * _MIN[k])


def zerlege_kopie(t: str) -> list[dict]:
    """Zerlegt mit Strg+C kopierte Kommentare. Heuristik: Das Ergebnis wird vor dem Speichern angezeigt."""
    zeilen = [z.strip() for z in t.splitlines()]
    jetzt_ = dt.datetime.now(dt.timezone.utc)
    aus, akt = [], None
    for i, z in enumerate(zeilen):
        if not z:
            continue
        # "konto 3 Tage" in einer Zeile oder Kontoname gefolgt von Zeitangabe
        einzeilig = re.match(r"^(@?[a-z0-9._]{1,30})\s+(\d+\s*[^\W\d]+\.?)$", z)
        folgend = next((x for x in zeilen[i + 1:i + 6] if x and not _MUELL.match(x) and x != z), "")
        if (einzeilig and _ZEIT.match(einzeilig[2])) or (_KONTO.match(z) and _ZEIT.match(folgend)):
            if akt and akt["verfasser"] == z.lstrip("@") and not akt["text"]:
                continue
            akt = {"verfasser": (einzeilig[1] if einzeilig else z).lstrip("@"), "text": "", "zeit": "", "likes": ""}
            aus.append(akt)
            z = einzeilig[2] if einzeilig else ""
        if not akt or not z or _MUELL.match(z):
            continue
        if m := _ZEIT.match(z):
            if not akt["zeit"]:
                akt["zeit"] = (jetzt_ - dt.timedelta(minutes=_alter(m))).strftime("%Y-%m-%dT%H:%M:%SZ")
                akt["_zeit_ungenau"] = 1
                continue
        if (m := _LIKES.match(z)) and akt["text"]:
            akt["likes"] = m[1].replace(".", "")
        elif _ENDE.match(z):
            akt = None
        else:
            akt["text"] += ("\n" if akt["text"] else "") + z
    return [a for a in aus if a["text"]]


def handerfassung(p, zeilen: list[dict], beitrag_link: str, kanal: str, beitrag_text: str) -> dict:
    if not zerlege_link(beitrag_link):
        raise ValueError("Bitte den Link zum Instagram-Beitrag angeben (…instagram.com/p/…).")
    z = [{**x, "beitrag_text": beitrag_text} for x in zeilen]
    return importiere(p, z, {f: f for f in ("text", "verfasser", "zeit", "likes", "link", "beitrag_text")},
                      "Handerfassung", kanal.strip().lstrip("@"), beitrag_link.strip())
