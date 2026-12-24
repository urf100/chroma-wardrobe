"""Projektdatenbank.

Auf der Festplatte liegen Texte, Namen, Links, IDs, Begründungen und Zugangsschlüssel nur
verschlüsselt. Nach dem Entsperren hält eine reine Arbeitsspeicher-Datenbank ("mem")
die Klartexte für Anzeige und Volltextsuche; beim Sperren ist sie weg.
"""
import datetime as dt
import json
import os
import sqlite3
import tempfile
import threading
import zipfile
from contextlib import contextmanager
from pathlib import Path

from . import krypto

SCHEMA = """
CREATE TABLE meta(k TEXT PRIMARY KEY, v BLOB);
CREATE TABLE einstellungen(k TEXT PRIMARY KEY, v BLOB);
CREATE TABLE beitraege(
  nr INTEGER PRIMARY KEY, schluessel TEXT UNIQUE, plattform TEXT, inhalt BLOB, zeit TEXT,
  likes INTEGER, kommentarzahl INTEGER, stand_kommentarzahl INTEGER, abgerufen TEXT, weg TEXT);
CREATE TABLE kommentare(
  nr INTEGER PRIMARY KEY, schluessel TEXT UNIQUE, beitrag INTEGER REFERENCES beitraege(nr),
  eltern INTEGER, eltern_schluessel TEXT, plattform TEXT, person TEXT, inhalt BLOB, zeit TEXT,
  zeit_ungenau INTEGER DEFAULT 0, likes INTEGER, abgerufen TEXT, weg TEXT, lauf INTEGER,
  sha256 TEXT, geloescht INTEGER DEFAULT 0);
CREATE INDEX i_k_beitrag ON kommentare(beitrag);
CREATE INDEX i_k_eltern ON kommentare(eltern_schluessel);
CREATE INDEX i_k_zeit ON kommentare(zeit);
CREATE TABLE automatik(
  nr INTEGER PRIMARY KEY, kommentar INTEGER, quelle TEXT, version INTEGER, modell TEXT,
  hass INTEGER, kategorien TEXT, schwere INTEGER, sicherheit REAL, begruendung BLOB,
  gegenrede INTEGER, zitat INTEGER, ironie INTEGER, zeit TEXT, aktiv INTEGER DEFAULT 1);
CREATE INDEX i_a ON automatik(kommentar, quelle, aktiv);
CREATE TABLE treffer(kommentar INTEGER, regel INTEGER, PRIMARY KEY(kommentar, regel));
CREATE TABLE codierungen(
  kommentar INTEGER, codierer TEXT, hass INTEGER, kategorien TEXT, schwere INTEGER,
  gegenrede INTEGER, zitat INTEGER, ironie INTEGER, notiz BLOB, blind INTEGER, zeit TEXT,
  PRIMARY KEY(kommentar, codierer));
CREATE TABLE ergebnis(
  kommentar INTEGER PRIMARY KEY, quelle TEXT, hass INTEGER, verdacht INTEGER, kategorien TEXT,
  schwere INTEGER, sicherheit REAL, gegenrede INTEGER, zitat INTEGER, ironie INTEGER, uneinig INTEGER);
CREATE TABLE stichproben(
  nr INTEGER PRIMARY KEY, name TEXT, zweck TEXT, methode TEXT, startwert INTEGER,
  grundgesamtheit INTEGER, vorab_geprueft INTEGER, zeit TEXT);
CREATE TABLE stichprobe_faelle(
  stichprobe INTEGER, kommentar INTEGER, folge INTEGER, schicht TEXT, gewicht REAL,
  PRIMARY KEY(stichprobe, kommentar));
CREATE TABLE regeln(
  nr INTEGER PRIMARY KEY, art TEXT, muster TEXT, kategorien TEXT, marker TEXT, schwere INTEGER,
  sicherheit REAL, aktiv INTEGER, notiz TEXT, herkunft TEXT);
CREATE TABLE regelstaende(version INTEGER PRIMARY KEY, zeit TEXT, grund TEXT, inhalt TEXT);
CREATE TABLE prompts(version INTEGER PRIMARY KEY, zeit TEXT, grund TEXT, inhalt BLOB);
CREATE TABLE auftraege(
  nr INTEGER PRIMARY KEY, plattform TEXT, name TEXT, inhalt BLOB, minuten INTEGER, aktiv INTEGER,
  naechster TEXT, erstellt TEXT);
CREATE TABLE laeufe(
  nr INTEGER PRIMARY KEY, auftrag INTEGER, status TEXT, stand BLOB, start TEXT, ende TEXT,
  fortsetzen_ab TEXT, neu INTEGER DEFAULT 0, bekannt INTEGER DEFAULT 0, gefiltert INTEGER DEFAULT 0,
  beitraege INTEGER DEFAULT 0, versuche INTEGER DEFAULT 0, meldung TEXT);
CREATE TABLE anhaenge(
  nr INTEGER PRIMARY KEY, kommentar INTEGER, art TEXT, mime TEXT, sha256 TEXT, breite INTEGER,
  hoehe INTEGER, vollstaendig INTEGER, zeit TEXT, original INTEGER);
CREATE TABLE freigaben(
  nr INTEGER PRIMARY KEY, zeit TEXT, wer TEXT, anbieter TEXT, modell TEXT, anzahl INTEGER,
  sha256 TEXT, gesendet INTEGER DEFAULT 0);
CREATE TABLE protokoll(
  nr INTEGER PRIMARY KEY, zeit TEXT, wer TEXT, aktion TEXT, kommentar INTEGER, details TEXT,
  vorher TEXT, hash TEXT);
CREATE INDEX i_p ON protokoll(kommentar);
CREATE TRIGGER protokoll_fest_u BEFORE UPDATE ON protokoll
  BEGIN SELECT RAISE(ABORT, 'Protokoll ist unveränderlich'); END;
CREATE TRIGGER protokoll_fest_d BEFORE DELETE ON protokoll
  BEGIN SELECT RAISE(ABORT, 'Protokoll ist unveränderlich'); END;
"""
MEM = """
CREATE TABLE mem.beitrag(nr INTEGER PRIMARY KEY, extern TEXT, link TEXT, kanal TEXT, text TEXT);
CREATE TABLE mem.klar(nr INTEGER PRIMARY KEY, extern TEXT, link TEXT, verfasser TEXT, text TEXT);
CREATE VIRTUAL TABLE mem.suche USING fts5(text, tokenize='trigram');
"""
VORGABEN = {
    "forschungsfrage": "Ausmaß und Formen: Wie häufig sind Hasskommentare auf Instagram, und welche "
                       "Kategorien und Schweregrade treten auf?",
    "beginn": None,
    "ende": None,
    "codierer": ["Codierer 1", "Codierer 2"],
    "namensliste": [],
    "instagram": {"zugang": "instagram", "token": "", "konto_id": "", "version": "v26.0", "token_zeit": None},
    "ki": {"ollama_url": "http://127.0.0.1:11434", "ollama_modell": "", "extern_modell": "claude-opus-5-6",
           "extern_schluessel": "", "nach_abruf_lokal": False},
}


def jetzt() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def lokal(zeit: str | None) -> dt.datetime | None:
    if not zeit:
        return None
    return dt.datetime.strptime(zeit, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc).astimezone()


def lokal_text(zeit: str | None) -> str:
    z = lokal(zeit)
    return z.strftime("%d.%m.%Y %H:%M") if z else "unbekannt"


def tag_zu_utc(tag: str | None, ende=False) -> str | None:
    """'2026-12-24' (Ortszeit) -> UTC-Zeitstempel vom Tagesbeginn bzw. Tagesende."""
    if not tag:
        return None
    d = dt.datetime.strptime(tag[:10], "%Y-%m-%d")
    d = d.replace(hour=23, minute=59, second=59) if ende else d
    return d.astimezone().astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def kid(nr: int) -> str:
    return f"K{nr:06d}"


def liste(s: str | None) -> list[str]:
    return [x for x in (s or "").split(",") if x]


def verkette(kats) -> str:
    from . import KATEGORIEN
    menge = set(kats or [])
    kats = [k for k in KATEGORIEN if k in menge]
    return "," + ",".join(kats) + "," if kats else ""


class Projekt:
    def __init__(self, ordner: Path, tresor: krypto.Tresor, con: sqlite3.Connection):
        self.ordner, self.tresor, self.con = Path(ordner), tresor, con
        self.schloss = threading.RLock()
        self._tiefe = 0
        self.wer = threading.local()

    # ---------- Öffnen und Schließen ----------
    @staticmethod
    def existiert(ordner) -> bool:
        return (Path(ordner) / "projekt.db").exists()

    @staticmethod
    def _verbinden(ordner):
        con = sqlite3.connect(Path(ordner) / "projekt.db", check_same_thread=False, isolation_level=None)
        con.row_factory = sqlite3.Row
        con.execute("PRAGMA journal_mode=WAL")
        con.execute("PRAGMA secure_delete=ON")
        con.execute("PRAGMA temp_store=MEMORY")
        return con

    @classmethod
    def erstellen(cls, ordner, passwort: str) -> "Projekt":
        if len(passwort) < 10:
            raise ValueError("Das Passwort braucht mindestens 10 Zeichen.")
        if cls.existiert(ordner):
            raise ValueError("In diesem Ordner gibt es schon ein Projekt.")
        Path(ordner).mkdir(parents=True, exist_ok=True)
        (Path(ordner) / "archiv").mkdir(exist_ok=True)
        tresor, salz, paket = krypto.neuer_tresor(passwort)
        con = cls._verbinden(ordner)
        con.executescript("BEGIN;" + SCHEMA + "COMMIT;")
        con.executemany("INSERT INTO meta VALUES(?,?)",
                        [("salz", salz), ("paket", paket), ("schema", "1"), ("erstellt", jetzt())])
        p = cls(ordner, tresor, con)
        p._mem()
        p.setze("beginn", dt.date.today().isoformat())
        from . import ki, regeln
        regeln.startregeln(p)
        ki.startprompt(p)
        p.protokoll("projekt_erstellt")
        return p

    @classmethod
    def oeffnen(cls, ordner, passwort: str) -> "Projekt":
        if not cls.existiert(ordner):
            raise ValueError("Projekt nicht gefunden.")
        con = cls._verbinden(ordner)
        try:
            m = dict(con.execute("SELECT k,v FROM meta").fetchall())
            tresor = krypto.oeffne_tresor(passwort, m["salz"], m["paket"])
        except Exception:
            con.close()
            raise
        p = cls(ordner, tresor, con)
        p._mem()
        con.execute("UPDATE laeufe SET status='unterbrochen', meldung='Programm wurde beendet' "
                    "WHERE status='läuft'")
        return p

    def _mem(self):
        self.con.execute("ATTACH DATABASE ':memory:' AS mem")
        self.con.executescript(MEM)
        with self.tx():
            for r in self.con.execute("SELECT nr, inhalt FROM beitraege").fetchall():
                self._mem_beitrag(r["nr"], self.tresor.auf_json(r["inhalt"], "beitrag"))
            for r in self.con.execute("SELECT nr, inhalt FROM kommentare WHERE geloescht=0").fetchall():
                self._mem_kommentar(r["nr"], self.tresor.auf_json(r["inhalt"], "kommentar"))

    def schliessen(self):
        with self.schloss:
            self.con.close()

    def passwort_aendern(self, alt: str, neu: str):
        if len(neu) < 10:
            raise ValueError("Das Passwort braucht mindestens 10 Zeichen.")
        m = dict(self.con.execute("SELECT k,v FROM meta").fetchall())
        krypto.oeffne_tresor(alt, m["salz"], m["paket"])
        salz, paket = krypto.verpacke(self.tresor.haupt, neu)
        with self.tx():
            self.con.execute("UPDATE meta SET v=? WHERE k='salz'", (salz,))
            self.con.execute("UPDATE meta SET v=? WHERE k='paket'", (paket,))
            self.protokoll("passwort_geaendert")

    # ---------- Zugriff ----------
    @contextmanager
    def tx(self):
        """Transaktion; verschachtelbar. Bei Fehlern wird alles zurückgenommen."""
        with self.schloss:
            if self._tiefe == 0:
                self.con.execute("BEGIN IMMEDIATE")
            self._tiefe += 1
            try:
                yield self.con
            except BaseException:
                self._tiefe -= 1
                if self._tiefe == 0:
                    self.con.execute("ROLLBACK")
                raise
            self._tiefe -= 1
            if self._tiefe == 0:
                self.con.execute("COMMIT")

    def alle(self, sql, args=()):
        with self.schloss:
            return self.con.execute(sql, args).fetchall()

    def eins(self, sql, args=()):
        with self.schloss:
            return self.con.execute(sql, args).fetchone()

    def wert(self, sql, args=()):
        r = self.eins(sql, args)
        return r[0] if r else None

    # ---------- Einstellungen ----------
    def hole(self, k):
        r = self.eins("SELECT v FROM einstellungen WHERE k=?", (k,))
        vor = VORGABEN.get(k)
        if not r:
            return json.loads(json.dumps(vor))
        v = self.tresor.auf_json(r["v"], "einstellung")
        return {**vor, **v} if isinstance(vor, dict) else v

    def setze(self, k, v):
        with self.tx():
            self.con.execute("INSERT OR REPLACE INTO einstellungen VALUES(?,?)",
                             (k, self.tresor.zu_json(v, "einstellung")))

    # ---------- Änderungsprotokoll ----------
    def protokoll(self, aktion: str, kommentar: int | None = None, details: dict | None = None):
        """Jeder Eintrag bindet per HMAC den vorherigen ein; Texte und Namen stehen nie darin."""
        with self.tx():
            letzter = self.con.execute("SELECT nr, hash FROM protokoll ORDER BY nr DESC LIMIT 1").fetchone()
            nr, vorher = (letzter["nr"] + 1, letzter["hash"]) if letzter else (1, "0" * 64)
            zeit, wer = jetzt(), getattr(self.wer, "name", None) or "System"
            d = json.dumps(details or {}, ensure_ascii=False, sort_keys=True)
            h = self.tresor.mac("protokoll", str(nr), zeit, wer, aktion, str(kommentar or ""), d, vorher)
            self.con.execute("INSERT INTO protokoll VALUES(?,?,?,?,?,?,?,?)",
                             (nr, zeit, wer, aktion, kommentar, d, vorher, h))
            self.con.execute("INSERT OR REPLACE INTO meta VALUES('protokollstand',?)",
                             (self.tresor.zu(f"{nr}:{h}".encode(), "stand"),))

    def pruefe_protokoll(self) -> dict:
        vorher, n = "0" * 64, 0
        for r in self.alle("SELECT * FROM protokoll ORDER BY nr"):
            n += 1
            h = self.tresor.mac("protokoll", str(r["nr"]), r["zeit"], r["wer"], r["aktion"],
                                str(r["kommentar"] or ""), r["details"], r["vorher"])
            if r["nr"] != n or r["vorher"] != vorher or h != r["hash"]:
                return {"ok": False, "eintraege": n, "meldung": f"Eintrag {r['nr']} passt nicht zur Kette."}
            vorher = h
        stand = self.wert("SELECT v FROM meta WHERE k='protokollstand'")
        if stand and self.tresor.auf(stand, "stand").decode() != f"{n}:{vorher}":
            return {"ok": False, "eintraege": n, "meldung": "Am Ende des Protokolls fehlen Einträge."}
        return {"ok": True, "eintraege": n, "meldung": f"{n} Einträge, Kette unversehrt."}

    # ---------- Beiträge und Kommentare ----------
    def _mem_beitrag(self, nr, i):
        self.con.execute("INSERT OR REPLACE INTO mem.beitrag VALUES(?,?,?,?,?)",
                         (nr, i.get("extern"), i.get("link"), i.get("kanal"), i.get("text")))

    def _mem_kommentar(self, nr, i):
        self.con.execute("INSERT INTO mem.klar VALUES(?,?,?,?,?)",
                         (nr, i.get("extern"), i.get("link"), i.get("verfasser"), i["text"]))
        self.con.execute("INSERT INTO mem.suche(rowid, text) VALUES(?,?)", (nr, i["text"]))

    def speichere_beitrag(self, b: dict, weg: str, plattform="instagram") -> int:
        """b: extern, link, kanal, text, zeit, likes, kommentarzahl. Ergänzt oder aktualisiert."""
        s = self.tresor.mac("beitrag", plattform, b["extern"])
        with self.tx() as c:
            alt = c.execute("SELECT * FROM beitraege WHERE schluessel=?", (s,)).fetchone()
            inhalt = {k: b.get(k) for k in ("extern", "link", "kanal", "text")}
            if alt:
                vorher = self.tresor.auf_json(alt["inhalt"], "beitrag")
                inhalt = {k: inhalt[k] or vorher.get(k) for k in inhalt}
                if inhalt["text"] != vorher.get("text"):
                    inhalt["frueher"] = (vorher.get("frueher") or []) + \
                        [{"text": vorher.get("text"), "bis": jetzt()}]
                elif vorher.get("frueher"):
                    inhalt["frueher"] = vorher["frueher"]
                c.execute("UPDATE beitraege SET inhalt=?, zeit=coalesce(?,zeit), likes=coalesce(?,likes), "
                          "kommentarzahl=coalesce(?,kommentarzahl), abgerufen=? WHERE nr=?",
                          (self.tresor.zu_json(inhalt, "beitrag"), b.get("zeit"), b.get("likes"),
                           b.get("kommentarzahl"), jetzt(), alt["nr"]))
                nr = alt["nr"]
            else:
                nr = c.execute("INSERT INTO beitraege(schluessel,plattform,inhalt,zeit,likes,kommentarzahl,"
                               "abgerufen,weg) VALUES(?,?,?,?,?,?,?,?)",
                               (s, plattform, self.tresor.zu_json(inhalt, "beitrag"), b.get("zeit"),
                                b.get("likes"), b.get("kommentarzahl"), jetzt(), weg)).lastrowid
            self._mem_beitrag(nr, inhalt)
            return nr

    def speichere_kommentar(self, k: dict, beitrag: int | None, weg: str, lauf=None,
                            plattform="instagram") -> tuple[int, bool]:
        """k: extern, text, verfasser, zeit, likes, link, eltern (extern). Rückgabe: (nr, ist_neu)."""
        t = self.tresor
        s = t.mac("kommentar", plattform, k["extern"])
        es = t.mac("kommentar", plattform, k["eltern"]) if k.get("eltern") else None
        with self.tx() as c:
            alt = c.execute("SELECT * FROM kommentare WHERE schluessel=?", (s,)).fetchone()
            if alt:
                if not alt["geloescht"]:
                    if k.get("likes") is not None and k["likes"] != alt["likes"]:
                        c.execute("UPDATE kommentare SET likes=? WHERE nr=?", (k["likes"], alt["nr"]))
                        self.protokoll("likes_aktualisiert", alt["nr"], {"von": alt["likes"], "auf": k["likes"]})
                    if k["text"] != c.execute("SELECT text FROM mem.klar WHERE nr=?", (alt["nr"],)).fetchone()[0]:
                        self.protokoll("abweichender_text_beim_erneuten_abruf", alt["nr"],
                                       {"sha256_neuer_text": krypto.sha256(k["text"].encode())})
                return alt["nr"], False
            abruf = jetzt()
            beleg = {"extern": k["extern"], "text": k["text"], "verfasser": k.get("verfasser") or "",
                     "zeit": k.get("zeit"), "link": k.get("link") or "", "abgerufen": abruf,
                     "eltern": k.get("eltern"), "plattform": plattform, "weg": weg,
                     "likes_bei_abruf": k.get("likes")}
            h = krypto.sha256(krypto.kanonisch(beleg))
            eltern = c.execute("SELECT nr FROM kommentare WHERE schluessel=?", (es,)).fetchone() if es else None
            nr = c.execute(
                "INSERT INTO kommentare(schluessel,beitrag,eltern,eltern_schluessel,plattform,person,inhalt,"
                "zeit,zeit_ungenau,likes,abgerufen,weg,lauf,sha256) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (s, beitrag, eltern["nr"] if eltern else None, es, plattform, t.pseudonym(k.get("verfasser")),
                 t.zu_json(beleg, "kommentar"), k.get("zeit"), int(bool(k.get("zeit_ungenau"))),
                 k.get("likes"), abruf, weg, lauf, h)).lastrowid
            c.execute("UPDATE kommentare SET eltern=? WHERE eltern_schluessel=? AND eltern IS NULL", (nr, s))
            self._mem_kommentar(nr, beleg)
            self.protokoll("erfasst", nr, {"weg": weg, "sha256": h, "lauf": lauf})
            from . import regeln
            regeln.bewerte(self, nr)
            return nr, True

    def beleg(self, nr: int) -> dict:
        r = self.eins("SELECT inhalt FROM kommentare WHERE nr=? AND geloescht=0", (nr,))
        if not r:
            raise KeyError("Kommentar nicht gefunden")
        return self.tresor.auf_json(r["inhalt"], "kommentar")

    def pruefe_kommentar(self, nr: int) -> bool:
        soll = self.wert("SELECT sha256 FROM kommentare WHERE nr=?", (nr,))
        return krypto.sha256(krypto.kanonisch(self.beleg(nr))) == soll

    def loesche_kommentar(self, nr: int, grund: str):
        """Entfernt Inhalt, Codierungen und Anhänge. Es bleibt ein leerer Platzhalter mit Protokolleintrag."""
        with self.tx() as c:
            anh = [r["nr"] for r in c.execute("SELECT nr FROM anhaenge WHERE kommentar=?", (nr,))]
            c.execute("UPDATE kommentare SET inhalt=NULL, person='gelöscht', geloescht=1, likes=NULL WHERE nr=?", (nr,))
            for tab in ("automatik", "treffer", "codierungen", "ergebnis", "anhaenge", "stichprobe_faelle"):
                c.execute(f"DELETE FROM {tab} WHERE kommentar=?", (nr,))
            c.execute("DELETE FROM mem.klar WHERE nr=?", (nr,))
            c.execute("DELETE FROM mem.suche WHERE rowid=?", (nr,))
            self.protokoll("geloescht", nr, {"grund": grund})
        for a in anh:
            (self.ordner / "archiv" / f"{a}.hka").unlink(missing_ok=True)

    # ---------- Sicherung ----------
    def sicherung(self, ziel):
        """Schreibt eine weiterhin verschlüsselte Kopie des Projekts als ZIP."""
        with tempfile.TemporaryDirectory(dir=self.ordner) as tmp, self.schloss:
            kopie = sqlite3.connect(os.path.join(tmp, "projekt.db"))
            self.con.backup(kopie, name="main")
            kopie.close()
            with zipfile.ZipFile(ziel, "w", zipfile.ZIP_STORED) as z:
                z.write(os.path.join(tmp, "projekt.db"), "projekt.db")
                for f in sorted((self.ordner / "archiv").glob("*.hka")):
                    z.write(f, f"archiv/{f.name}")
