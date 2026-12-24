"""Instagram über Metas offizielle Graph API.

Grenzen der Schnittstelle (nicht dieses Programms):
* Kommentartexte gibt es nur zu Beiträgen des eigenen Business- oder Creator-Kontos.
* Zu fremden Profi-Konten liefert "Business Discovery" nur Beitragsdaten (Zugang über Facebook-Login).
* Die Hashtag-Suche liefert Beiträge der letzten 24 Stunden ohne Kommentare und ohne Kontonamen,
  höchstens 30 Hashtags je 7 Tage; sie braucht eine Freischaltung durch Meta.
"""
import datetime as dt
import re
import time

import requests

from ..db import jetzt
from .basis import ApiFehler, Plattform, Seite

HOSTS = {"instagram": "https://graph.instagram.com", "facebook": "https://graph.facebook.com"}
BEITRAG = "id,caption,permalink,timestamp,like_count,comments_count"
ANTWORT = "id,text,timestamp,username,like_count"
KOMMENTAR = ANTWORT + ",replies.limit(50){" + ANTWORT + "}"
_LINK = re.compile(r"instagram\.com/(?:[\w.]+/)?(?:p|reel|reels|tv)/([\w-]+)(?:/c/(\d+))?(?:/r/(\d+))?", re.I)


def zerlege_link(link: str) -> tuple[str, str | None, str | None] | None:
    m = _LINK.search(link or "")
    return m.groups() if m else None


def kommentar_link(beitrag_link: str, kommentar: str, antwort: str | None = None) -> str:
    """Direktlink nach Instagrams Webschema. Meta sichert dieses Schema nicht zu."""
    if not beitrag_link or not str(kommentar).isdigit():
        return beitrag_link or ""
    return beitrag_link.split("?")[0].rstrip("/") + f"/c/{kommentar}/" + (f"r/{antwort}/" if antwort else "")


def zeit(s):
    if not s:
        return None
    return dt.datetime.strptime(s.replace("Z", "+0000"), "%Y-%m-%dT%H:%M:%S%z").astimezone(
        dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class Instagram(Plattform):
    name = "Instagram"
    arten = {"eigene": ("Kommentare unter eigenen Beiträgen", True),
             "kanal": ("Beiträge eines fremden Profi-Kontos (ohne Kommentare)", False),
             "hashtag": ("Beiträge zu einem Hashtag (ohne Kommentare)", False)}
    hosts = HOSTS

    def __init__(self, projekt):
        super().__init__(projekt)
        self.e = projekt.hole("instagram")
        self.sitzung = requests.Session()

    def pruefe_auftrag(self, a):
        if a.get("art") not in self.arten:
            raise ValueError("Unbekannte Auftragsart.")
        a = {k: v.strip() if isinstance(v, str) else v for k, v in a.items()}
        if a.get("beitrag") and not zerlege_link(a["beitrag"]):
            raise ValueError("Das ist kein Link zu einem Instagram-Beitrag.")
        if a["art"] == "kanal":
            a["kanal"] = a.get("kanal", "").lstrip("@").lower()
            if not re.fullmatch(r"[a-z0-9._]{1,30}", a["kanal"]):
                raise ValueError("Bitte einen gültigen Kontonamen eingeben.")
        if a["art"] == "hashtag":
            a["hashtag"] = a.get("hashtag", "").lstrip("#").lower()
            if not re.fullmatch(r"\w+", a["hashtag"]):
                raise ValueError("Bitte genau einen Hashtag ohne Leerzeichen eingeben.")
        return a

    # ---------- Netz ----------
    def hole(self, pfad, **parameter):
        if not self.e["token"]:
            raise ApiFehler("Es ist noch kein Instagram-Zugang hinterlegt (Einstellungen).", "zugang")
        url = f"{self.hosts[self.e['zugang']]}/{self.e['version']}/{pfad}" if pfad != "refresh_access_token" \
            else f"{self.hosts['instagram']}/refresh_access_token"
        try:
            r = self.sitzung.get(url, params={**parameter, "access_token": self.e["token"]}, timeout=60)
        except requests.RequestException as e:
            # Fehlertext der Bibliothek enthält die URL samt Token und wird deshalb nicht weitergegeben
            raise ApiFehler(f"Instagram ist nicht erreichbar ({type(e).__name__}).", "netz") from None
        try:
            d = r.json()
        except ValueError:
            raise ApiFehler(f"Unerwartete Antwort von Instagram (HTTP {r.status_code}).",
                            "netz" if r.status_code >= 500 else "anfrage") from None
        if isinstance(d, dict) and "error" in d:
            f = d["error"]
            code, text = f.get("code"), str(f.get("message", ""))[:300].replace(self.e["token"], "…")
            if code in (4, 17, 32, 613) or 80000 <= (code or 0) <= 80014 or r.status_code == 429:
                raise ApiFehler("Metas Anfragelimit ist erreicht.", "limit", 60)
            if code in (190, 102):
                raise ApiFehler("Der Instagram-Zugang ist abgelaufen oder ungültig. Bitte neuen Schlüssel hinterlegen.", "zugang")
            if code in (10, 3) or 200 <= (code or 0) <= 299:
                raise ApiFehler(f"Dem Zugang fehlt eine Berechtigung: {text}", "zugang")
            if f.get("is_transient") or code in (1, 2) or r.status_code >= 500:
                raise ApiFehler(f"Vorübergehender Fehler bei Instagram: {text}", "netz")
            raise ApiFehler(f"Instagram meldet: {text} (Code {code})")
        return d

    def vorbereiten(self):
        """Erneuert langlebige Schlüssel des Instagram-Logins rechtzeitig (sie gelten 60 Tage)."""
        z = self.e.get("token_zeit")
        if self.e["zugang"] != "instagram" or not z or not self.e["token"]:
            return
        alter = dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(z.replace("Z", "+00:00"))
        if alter.days >= 30:
            d = self.hole("refresh_access_token", grant_type="ig_refresh_token")
            self.e.update(token=d["access_token"], token_zeit=jetzt())
            self.p.setze("instagram", self.e)

    def pruefe_zugang(self) -> dict:
        d = self.hole(self.e["konto_id"] or "me", fields="id,username")
        if self.e["konto_id"] != str(d["id"]) and not self.e["konto_id"]:
            self.e["konto_id"] = str(d["id"])
            self.p.setze("instagram", self.e)
        return {"konto": d.get("username", ""), "id": d["id"]}

    def _konto(self):
        return self.e["konto_id"] or "me"

    @staticmethod
    def _weiter(d):
        s = d.get("paging") or {}
        return (s.get("cursors") or {}).get("after") if s.get("next") else None

    # ---------- Beiträge ----------
    def beitraege(self, a, cursor):
        if a["art"] == "eigene":
            p = {"fields": BEITRAG + ",username", "limit": 50}
            if cursor:
                p["after"] = cursor
            d = self.hole(f"{self._konto()}/media", **p)
            liste, weiter = d.get("data", []), self._weiter(d)
        else:
            if self.e["zugang"] != "facebook":
                raise ApiFehler("Fremde Konten und Hashtags gehen nur mit einem Zugang über den Facebook-Login.", "zugang")
            if not self.e["konto_id"]:
                raise ApiFehler("Dafür muss die Instagram-Konto-ID in den Einstellungen stehen.", "zugang")
            if a["art"] == "kanal":
                nach = f".after({cursor})" if cursor else ""
                d = self.hole(self.e["konto_id"], fields=f"business_discovery.username({a['kanal']}){{media{nach}.limit(50){{{BEITRAG}}}}}")
                m = (d.get("business_discovery") or {}).get("media") or {}
                liste = m.get("data", [])
                # Business Discovery liefert Cursor, aber nicht verlässlich einen "next"-Link
                weiter = ((m.get("paging") or {}).get("cursors") or {}).get("after") if len(liste) else None
                if weiter == cursor:
                    weiter = None
            else:
                h = self.hole("ig_hashtag_search", user_id=self.e["konto_id"], q=a["hashtag"])["data"][0]["id"]
                p = {"user_id": self.e["konto_id"], "fields": BEITRAG, "limit": 50}
                if cursor:
                    p["after"] = cursor
                d = self.hole(f"{h}/recent_media", **p)
                liste, weiter = d.get("data", []), self._weiter(d)
        return Seite([{"extern": b["id"], "link": b.get("permalink", ""), "kanal": b.get("username") or a.get("kanal", ""),
                       "text": b.get("caption", ""), "zeit": zeit(b.get("timestamp")), "likes": b.get("like_count"),
                       "kommentarzahl": b.get("comments_count")} for b in liste], weiter)

    # ---------- Kommentare ----------
    def kommentare(self, aufgabe, cursor):
        antworten = aufgabe["typ"] == "antworten"
        p = {"fields": ANTWORT if antworten else KOMMENTAR, "limit": 50}
        if cursor:
            p["after"] = cursor
        d = self.hole(f"{aufgabe['id']}/{'replies' if antworten else 'comments'}", **p)
        aus, nach = [], []
        for k in d.get("data", []):
            aus.append(self._kommentar(k, aufgabe["link"], aufgabe["id"] if antworten else None))
            r = k.get("replies") or {}
            aus += [self._kommentar(x, aufgabe["link"], k["id"]) for x in r.get("data", [])]
            if self._weiter(r):
                nach.append({"typ": "antworten", "id": k["id"], "link": aufgabe["link"], "cursor": self._weiter(r)})
        return Seite(aus, self._weiter(d), nach)

    @staticmethod
    def _kommentar(k, link, eltern):
        return {"extern": k["id"], "text": k.get("text", ""), "verfasser": k.get("username") or (k.get("from") or {}).get("username", ""),
                "zeit": zeit(k.get("timestamp")), "likes": k.get("like_count"), "eltern": eltern,
                "link": kommentar_link(link, eltern or k["id"], k["id"] if eltern else None)}


def mit_wiederholung(f, pause=2.0, versuche=3):
    for i in range(versuche):
        try:
            return f()
        except ApiFehler as e:
            if e.art != "netz" or i == versuche - 1:
                raise
            time.sleep(pause * 2 ** i)
