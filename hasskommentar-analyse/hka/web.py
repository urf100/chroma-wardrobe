"""Weboberfläche, nur auf 127.0.0.1 erreichbar."""
import io
import os
import secrets
import threading
import time
from pathlib import Path

from cryptography.exceptions import InvalidTag
from flask import Flask, Response, abort, jsonify, request, send_file

from . import (DEFINITIONEN, KATEGORIEN, KONSENS, MARKER, SCHWEREGRADE, VERSION, auswerten, belege, demo, diagramme, export,
               ki, krypto, pruefen, regeln, sammeln, text)
from .db import Projekt, jetzt, kid, liste, lokal_text
from .quellen import PLATTFORMEN, ApiFehler, datei
from .quellen.instagram import Instagram

PROJEKTE = {"forschung": "Forschungsprojekt", "demo": "Übungsprojekt mit erfundenen Daten"}


class App:
    def __init__(self, wurzel, beenden=None):
        self.wurzel, self.beenden = Path(wurzel), beenden
        self.p: Projekt | None = None
        self.name = None
        self.marke = None
        self.planer = None
        self.ki, self.ki_faden = {"laeuft": False}, None
        self.ablage = {}  # kurzlebige Vorschauen (Import, externe KI)
        self.schloss = threading.Lock()

    def lege_ab(self, wert) -> str:
        self.ablage = {k: v for k, v in self.ablage.items() if time.time() - v[0] < 3600}
        k = secrets.token_urlsafe(16)
        self.ablage[k] = (time.time(), wert)
        return k

    def nimm(self, k, entfernen=True):
        v = self.ablage.pop(k, None) if entfernen else self.ablage.get(k)
        if not v or time.time() - v[0] > 3600:
            raise ValueError("Die Vorschau ist abgelaufen. Bitte neu erstellen.")
        return v[1]

    def oeffne(self, name, passwort, neu):
        ordner = self.wurzel / name
        self.sperre()
        p = Projekt.erstellen(ordner, passwort) if neu else Projekt.oeffnen(ordner, passwort)
        if neu and name == "demo":
            demo.lade(p)
        self.p, self.name, self.marke = p, name, secrets.token_urlsafe(32)
        if name == "forschung":
            self.planer = sammeln.Planer(p, danach=self.nach_abruf)
            self.planer.start()

    def nach_abruf(self):
        k = self.p.hole("ki")
        if k["nach_abruf_lokal"] and k["ollama_modell"]:
            nrn = ki.offene(self.p, "verdacht")
            if nrn:
                self.starte_ki(nrn=nrn)

    def starte_ki(self, **k):
        with self.schloss:
            if self.ki.get("laeuft"):
                raise ValueError("Es läuft schon eine KI-Klassifikation.")
            self.ki = {"laeuft": True, "fertig": 0, "gesamt": 0, "fehler": 0, "extern": "paket" in k}
            self.ki_faden = threading.Thread(target=ki.lauf, args=(self.p, self.ki), kwargs=k, daemon=True)
            self.ki_faden.start()

    def sperre(self):
        if self.planer:
            self.planer.beenden()
        if self.ki_faden and self.ki_faden.is_alive():
            self.ki["stopp"] = True
            self.ki_faden.join(timeout=130)
        if self.p:
            self.p.schliessen()
        self.p = self.planer = self.marke = self.name = None
        self.ablage.clear()


def erzeuge(wurzel, beenden=None) -> Flask:
    f = Flask(__name__, static_folder="static", static_url_path="/static")
    f.config["MAX_CONTENT_LENGTH"] = 64 * 1024 * 1024
    f.json.ensure_ascii = False
    f.json.sort_keys = False
    a = App(wurzel, beenden)
    f.hka = a

    @f.before_request
    def schutz():
        # Fremde Webseiten dürfen weder über DNS-Tricks noch über Formulare zugreifen
        if request.host.rsplit(":", 1)[0] not in ("127.0.0.1", "localhost"):
            abort(403)
        if request.method not in ("GET", "HEAD") and request.headers.get("X-HKA") != "1":
            abort(403)
        if not request.path.startswith("/api/") or request.path in ("/api/zustand", "/api/entsperren"):
            return
        if not a.p or not secrets.compare_digest(request.cookies.get("hka", ""), a.marke or "-"):
            abort(401)
        wer = request.headers.get("X-Codierer", "")
        from urllib.parse import unquote
        a.p.wer.name = unquote(wer)[:60] or None

    @f.after_request
    def kopf(r):
        r.headers["Content-Security-Policy"] = ("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; "
                                                "connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'")
        r.headers["X-Content-Type-Options"] = "nosniff"
        r.headers["Referrer-Policy"] = "no-referrer"
        r.headers["Cache-Control"] = "no-store"
        return r

    @f.errorhandler(Exception)
    def fehler(e):
        from werkzeug.exceptions import HTTPException
        if isinstance(e, HTTPException):
            t = {401: "Das Projekt ist gesperrt.", 403: "Zugriff verweigert.", 404: "Nicht gefunden.", 413: "Die Datei ist zu groß."}
            return jsonify(fehler=t.get(e.code, e.description)), e.code
        if isinstance(e, KeyError):
            return jsonify(fehler=str(e.args[0]) if e.args and " " in str(e.args[0]) else f"Angabe fehlt: {e}"), 404
        if isinstance(e, (ValueError, PermissionError, ApiFehler, ki.KiFehler, krypto.FalschesPasswort)):
            return jsonify(fehler=str(e)), 400
        if isinstance(e, InvalidTag):
            return jsonify(fehler="Die Datei im Archiv ist beschädigt oder wurde verändert."), 500
        f.logger.exception("Fehler")
        return jsonify(fehler=f"Unerwarteter Fehler: {type(e).__name__}: {e}"), 500

    def d():
        return request.get_json(force=True)

    def aus(daten, name, mime, laden=True):
        return send_file(io.BytesIO(daten), mimetype=mime, as_attachment=laden, download_name=name)

    @f.get("/")
    def start():
        return f.send_static_file("index.html")

    # ---------- Projekt ----------
    @f.get("/api/zustand")
    def zustand():
        offen = bool(a.p) and secrets.compare_digest(request.cookies.get("hka", ""), a.marke or "-")
        return jsonify(app="hka", version=VERSION, offen=offen, projekt=a.name if offen else None, ordner=str(a.wurzel),
                       wolke=any(w in str(a.wurzel).lower() for w in ("onedrive", "dropbox", "icloud", "google drive", "nextcloud", "mobile documents")),
                       projekte=[{"name": k, "titel": t, "vorhanden": Projekt.existiert(a.wurzel / k)} for k, t in PROJEKTE.items()],
                       kategorien=KATEGORIEN, definitionen=DEFINITIONEN, schweregrade=SCHWEREGRADE, marker=MARKER, konsens=KONSENS)

    @f.post("/api/entsperren")
    def entsperren():
        x = d()
        if x["projekt"] not in PROJEKTE:
            raise ValueError("Unbekanntes Projekt.")
        a.oeffne(x["projekt"], x["passwort"], bool(x.get("neu")))
        r = jsonify(ok=True)
        r.set_cookie("hka", a.marke, httponly=True, samesite="Strict")
        return r

    @f.post("/api/sperren")
    def sperren():
        a.sperre()
        if request.args.get("beenden") and a.beenden:
            threading.Timer(.5, a.beenden).start()
        return jsonify(ok=True)

    @f.get("/api/uebersicht")
    def uebersicht():
        df = auswerten.daten(a.p)
        i = a.p.hole("instagram")
        return jsonify(kennzahlen=auswerten.kennzahlen(a.p, df), beginn=a.p.hole("beginn"), frage=a.p.hole("forschungsfrage"),
                       zugang=bool(i["token"]), stichproben=pruefen.stichproben(a.p), beitraege_gesamt=a.p.wert("SELECT count(*) FROM beitraege"),
                       ki_urteile=a.p.wert("SELECT count(*) FROM automatik WHERE quelle='ki' AND aktiv=1"),
                       ohne_screenshot=a.p.wert("SELECT count(*) FROM ergebnis e WHERE hass=1 AND NOT EXISTS(SELECT 1 FROM anhaenge x WHERE x.kommentar=e.kommentar)"),
                       laeufe=[dict(r) for r in a.p.alle("SELECT nr,auftrag,status,start,neu,meldung FROM laeufe ORDER BY nr DESC LIMIT 5")])

    @f.get("/api/einstellungen")
    def einstellungen():
        i, k = a.p.hole("instagram"), a.p.hole("ki")
        i["token"], k["extern_schluessel"] = bool(i["token"]), bool(k["extern_schluessel"])
        return jsonify(forschungsfrage=a.p.hole("forschungsfrage"), beginn=a.p.hole("beginn"), codierer=a.p.hole("codierer"),
                       namensliste=a.p.hole("namensliste"), instagram=i, ki=k)

    @f.post("/api/einstellungen")
    def einstellungen_setzen():
        x, p = d(), a.p
        with p.tx():
            for k in ("forschungsfrage", "beginn"):
                if k in x:
                    p.setze(k, str(x[k]))
            for k in ("codierer", "namensliste"):
                if k in x:
                    p.setze(k, list(dict.fromkeys(s.strip()[:60] for s in x[k] if s.strip() and s.strip() != KONSENS)))
            if not p.hole("codierer"):
                raise ValueError("Bitte mindestens eine codierende Person eintragen.")
            if "instagram" in x:
                i = p.hole("instagram")
                n = x["instagram"]
                if n.get("zugang", i["zugang"]) not in ("instagram", "facebook"):
                    raise ValueError("Unbekannte Zugangsart.")
                import re
                if n.get("version") and not re.fullmatch(r"v\d{1,2}\.\d", n["version"]):
                    raise ValueError("Die API-Version hat die Form v26.0.")
                if n.get("konto_id") and not n["konto_id"].isdigit():
                    raise ValueError("Die Konto-ID besteht nur aus Ziffern.")
                for k in ("zugang", "konto_id", "version"):
                    if k in n:
                        i[k] = n[k]
                if n.get("token"):
                    i.update(token=n["token"].strip(), token_zeit=jetzt())
                if n.get("token_loeschen"):
                    i.update(token="", token_zeit=None)
                p.setze("instagram", i)
            if "ki" in x:
                k = p.hole("ki")
                for s in ("ollama_url", "ollama_modell", "extern_modell", "nach_abruf_lokal"):
                    if s in x["ki"]:
                        k[s] = x["ki"][s]
                if x["ki"].get("extern_schluessel"):
                    k["extern_schluessel"] = x["ki"]["extern_schluessel"].strip()
                if x["ki"].get("schluessel_loeschen"):
                    k["extern_schluessel"] = ""
                p.setze("ki", k)
                ki._ollama_url(p)
            p.protokoll("einstellungen_geaendert", None, {"felder": ", ".join(x)})
        return jsonify(ok=True)

    @f.post("/api/passwort")
    def passwort():
        a.p.passwort_aendern(d()["alt"], d()["neu"])
        return jsonify(ok=True)

    @f.post("/api/instagram/pruefen")
    def instagram_pruefen():
        return jsonify(Instagram(a.p).pruefe_zugang())

    # ---------- Sammeln ----------
    @f.get("/api/auftraege")
    def auftraege():
        aus_ = []
        for r in a.p.alle("SELECT nr FROM auftraege ORDER BY nr DESC"):
            x = sammeln.auftrag(a.p, r["nr"])
            l = a.p.eins("SELECT * FROM laeufe WHERE auftrag=? ORDER BY nr DESC LIMIT 1", (r["nr"],))
            x["lauf"] = {k: l[k] for k in l.keys() if k != "stand"} if l else None
            x["wartend"] = bool(a.planer and r["nr"] in a.planer.warteschlange)
            aus_.append(x)
        fremd = [{**dict(r), "erfasst": r["erfasst"]} for r in a.p.alle(
            "SELECT b.nr, b.zeit, b.kommentarzahl, m.kanal, m.link, m.text, (SELECT count(*) FROM kommentare k WHERE k.beitrag=b.nr AND k.geloescht=0) erfasst "
            "FROM beitraege b JOIN mem.beitrag m USING(nr) ORDER BY b.zeit DESC LIMIT 200")]
        return jsonify(auftraege=aus_, beitraege=fremd, arten={k: v[0] for k, v in PLATTFORMEN["instagram"].arten.items()}, demo=a.name == "demo")

    @f.post("/api/auftraege")
    def auftrag_neu():
        if a.name == "demo":
            raise ValueError("Im Übungsprojekt gibt es keine echten Abrufe.")
        x = d()
        nr = sammeln.lege_auftrag_an(a.p, x.get("plattform", "instagram"), x.get("name", ""), x["inhalt"], int(x.get("minuten") or 0))
        a.planer.anfordern(nr)
        return jsonify(nr=nr)

    @f.post("/api/auftraege/<int:nr>/<aktion>")
    def auftrag_aktion(nr, aktion):
        sammeln.auftrag(a.p, nr)
        if aktion == "start":
            a.planer.anfordern(nr)
        elif aktion == "stopp":
            a.planer.stopp_lauf.add(nr)
        elif aktion in ("an", "aus"):
            with a.p.tx() as c:
                c.execute("UPDATE auftraege SET aktiv=? WHERE nr=?", (aktion == "an", nr))
        elif aktion == "entfernen":
            if a.p.wert("SELECT status FROM laeufe WHERE auftrag=? ORDER BY nr DESC LIMIT 1", (nr,)) == "läuft":
                raise ValueError("Bitte den Lauf zuerst anhalten.")
            with a.p.tx() as c:
                c.execute("DELETE FROM auftraege WHERE nr=?", (nr,))
                a.p.protokoll("auftrag_entfernt", None, {"auftrag": nr})
        else:
            abort(404)
        return jsonify(ok=True)

    @f.post("/api/import/vorschau")
    def import_vorschau():
        h = request.files["datei"]
        spalten, zeilen = datei.lies(h.filename or "", h.read())
        return jsonify(schluessel=a.lege_ab(zeilen), spalten=spalten, anzahl=len(zeilen), zuordnung=datei.zuordnung(spalten),
                       felder=list(datei.FELDER), beispiel=[{k: str(v)[:120] for k, v in z.items() if v is not None} for z in zeilen[:4]])

    @f.post("/api/import")
    def import_():
        x = d()
        r = datei.importiere(a.p, a.nimm(x["schluessel"], False), x["zuordnung"], "Import", x.get("kanal", ""), x.get("beitrag_link", ""))
        a.ablage.pop(x["schluessel"], None)
        return jsonify(r)

    @f.post("/api/kopie/vorschau")
    def kopie_vorschau():
        return jsonify(zeilen=datei.zerlege_kopie(d()["text"]))

    @f.post("/api/kopie")
    def kopie():
        x = d()
        return jsonify(datei.handerfassung(a.p, x["zeilen"], x.get("beitrag_link", ""), x.get("kanal", ""), x.get("beitrag_text", "")))

    # ---------- Prüfen ----------
    def filter_sql(q):
        w, args = ["k.geloescht=0"], []

        def und(s, *x):
            w.append(s)
            args.extend(x)
        for wort in q.get("suche", "").split():
            if len(wort) >= 3:
                und("k.nr IN (SELECT rowid FROM mem.suche WHERE suche MATCH ?)", '"' + wort.replace('"', '""') + '"')
            else:
                und("m.text LIKE ? ESCAPE '\\'", "%" + wort.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%")
        s = q.get("status")
        if s == "offen":
            und("NOT EXISTS(SELECT 1 FROM codierungen c WHERE c.kommentar=k.nr)")
        elif s == "geprueft":
            und("e.quelle='geprüft'")
        elif s == "uneinig":
            und("e.uneinig=1")
        u = q.get("urteil")
        if u in ("hass", "kein", "verdacht"):
            und({"hass": "e.hass=1", "kein": "e.hass=0 AND e.verdacht=0", "verdacht": "e.verdacht=1"}[u])
        if q.get("kategorie") in KATEGORIEN:
            und("e.kategorien LIKE ?", f"%,{q['kategorie']},%")
        if q.get("schwere"):
            und("e.schwere>=?", int(q["schwere"]))
        if q.get("marker") in MARKER:
            und(f"e.{q['marker']}=1")
        if q.get("quelle") in ("KI", "Regeln", "geprüft"):
            und("e.quelle=?", q["quelle"])
        if q.get("bild") in ("mit", "ohne"):
            und(("" if q["bild"] == "mit" else "NOT ") + "EXISTS(SELECT 1 FROM anhaenge x WHERE x.kommentar=k.nr AND x.art='screenshot')")
        if q.get("beitrag"):
            und("k.beitrag=?", int(q["beitrag"]))
        from .db import tag_zu_utc
        if q.get("von"):
            und("k.zeit>=?", tag_zu_utc(q["von"]))
        if q.get("bis"):
            und("k.zeit<=?", tag_zu_utc(q["bis"], ende=True))
        if q.get("regel"):
            und("EXISTS(SELECT 1 FROM treffer t WHERE t.kommentar=k.nr AND t.regel=?)", int(q["regel"]))
        ordnung = {"neu": "k.zeit DESC, k.nr DESC", "alt": "k.zeit, k.nr", "schwere": "e.schwere DESC, e.sicherheit DESC, k.nr",
                   "unsicher": "abs(e.sicherheit-0.5), k.nr"}.get(q.get("ordnung"), "k.zeit DESC, k.nr DESC")
        return " FROM kommentare k JOIN mem.klar m ON m.nr=k.nr LEFT JOIN ergebnis e ON e.kommentar=k.nr ", " AND ".join(w), args, ordnung

    @f.get("/api/kommentare")
    def kommentare():
        q = request.args
        wer = q.get("codierer", "")
        if q.get("stichprobe"):
            s = int(q["stichprobe"])
            von = " FROM stichprobe_faelle f JOIN kommentare k ON k.nr=f.kommentar JOIN mem.klar m ON m.nr=k.nr LEFT JOIN ergebnis e ON e.kommentar=k.nr "
            wo, args, ordnung = "f.stichprobe=?", [s], "f.folge"
        else:
            von, wo, args, ordnung = filter_sql(q)
        n = a.p.wert("SELECT count(*)" + von + "WHERE " + wo, args)
        zeilen = a.p.alle("SELECT k.nr, k.person, k.zeit, k.likes, k.eltern, substr(m.text,1,240) text, e.*, "
                          "(SELECT count(*) FROM anhaenge x WHERE x.kommentar=k.nr) bilder, "
                          "EXISTS(SELECT 1 FROM codierungen c WHERE c.kommentar=k.nr AND c.codierer=?) von_mir, "
                          "EXISTS(SELECT 1 FROM stichprobe_faelle g WHERE g.kommentar=k.nr) in_probe" + von +
                          "WHERE " + wo + " ORDER BY " + ordnung + " LIMIT 100 OFFSET ?", [wer, *args, int(q.get("ab") or 0)])
        aus_ = []
        for r in zeilen:
            z = {"nr": r["nr"], "id": kid(r["nr"]), "person": r["person"], "zeit": lokal_text(r["zeit"]), "likes": r["likes"],
                 "antwort": bool(r["eltern"]), "text": r["text"], "bilder": r["bilder"], "von_mir": r["von_mir"]}
            if (r["in_probe"] and not r["von_mir"]) or q.get("stichprobe"):
                z["blind"] = True
            else:
                z.update({s: r[s] for s in ("quelle", "hass", "verdacht", "schwere", "uneinig", *MARKER)}, kategorien=liste(r["kategorien"]))
            aus_.append(z)
        return jsonify(anzahl=n, zeilen=aus_)

    @f.get("/api/kommentare/<int:nr>")
    def kommentar(nr):
        p, q = a.p, request.args
        wer = q.get("codierer", "")
        b = p.beleg(nr)
        k = p.eins("SELECT * FROM kommentare WHERE nr=?", (nr,))
        klar = q.get("klar") == "1"

        def kurz(r):
            return {"nr": r["nr"], "id": kid(r["nr"]), "text": r["text"], "person": "@" + r["verfasser"] if klar and r["verfasser"] else r["person"], "zeit": lokal_text(r["zeit"])}
        faden = "SELECT k.nr, k.person, k.zeit, m.text, m.verfasser FROM kommentare k JOIN mem.klar m USING(nr) WHERE "
        eltern = p.eins(faden + "k.nr=?", (k["eltern"],)) if k["eltern"] else None
        bt = p.eins("SELECT m.*, b.zeit, b.likes, b.kommentarzahl FROM beitraege b JOIN mem.beitrag m USING(nr) WHERE b.nr=?", (k["beitrag"],))
        blind = pruefen.ist_blind(p, nr, wer) or bool(q.get("stichprobe"))
        r = {"nr": nr, "id": kid(nr), "text": b["text"], "person": "@" + b["verfasser"] if klar and b["verfasser"] else k["person"],
             "link": b["link"], "zeit": lokal_text(k["zeit"]), "zeit_ungenau": k["zeit_ungenau"], "likes": k["likes"], "abgerufen": lokal_text(k["abgerufen"]), "weg": k["weg"], "sha256": k["sha256"],
             "beitrag": {**{s: bt[s] for s in ("nr", "text", "link", "kanal", "likes", "kommentarzahl")}, "zeit": lokal_text(bt["zeit"])} if bt else None,
             "eltern": kurz(eltern) if eltern else None,
             "antworten": [kurz(x) for x in p.alle(faden + "k.eltern=? ORDER BY k.zeit LIMIT 50", (nr,))],
             "bilder": [dict(x) for x in p.alle("SELECT * FROM anhaenge WHERE kommentar=? ORDER BY nr", (nr,))], "blind": blind}
        cod = p.alle("SELECT * FROM codierungen WHERE kommentar=? ORDER BY zeit, rowid", (nr,))

        def c(x):
            return {**{s: x[s] for s in ("codierer", "hass", "schwere", "blind", *MARKER)}, "kategorien": liste(x["kategorien"]),
                    "notiz": p.tresor.auf_json(x["notiz"], "notiz") if x["notiz"] else ""}
        r["eigene"] = next((c(x) for x in cod if x["codierer"] == wer), None)
        if not blind:
            r["codierungen"] = [c(x) for x in cod]
            r["automatik"] = [{**{s: x[s] for s in ("quelle", "modell", "version", "hass", "schwere", "sicherheit", *MARKER)}, "kategorien": liste(x["kategorien"]),
                               "begruendung": p.tresor.auf_json(x["begruendung"], "begruendung")} for x in
                              p.alle("SELECT * FROM automatik WHERE kommentar=? AND aktiv=1 ORDER BY quelle", (nr,))]
            r["funde"] = regeln.fundstellen(p, b["text"])
        return jsonify(r)

    @f.post("/api/kommentare/<int:nr>/codierung")
    def codierung(nr):
        x = d()
        pruefen.codiere(a.p, nr, x["codierer"], x, pruefen.ist_blind(a.p, nr, x["codierer"]))
        return jsonify(ok=True)

    @f.delete("/api/kommentare/<int:nr>/codierung")
    def codierung_weg(nr):
        pruefen.entferne_codierung(a.p, nr, request.args["codierer"])
        return jsonify(ok=True)

    @f.post("/api/kommentare/<int:nr>/loeschen")
    def loeschen(nr):
        grund = d().get("grund", "").strip()
        if not grund:
            raise ValueError("Bitte einen Grund angeben.")
        a.p.beleg(nr)
        a.p.loesche_kommentar(nr, grund[:200])
        return jsonify(ok=True)

    @f.post("/api/kommentare/<int:nr>/screenshot")
    def screenshot(nr):
        return jsonify(nr=belege.screenshot(a.p, nr, request.files["datei"].read(), request.form.get("vollstaendig") == "1"))

    @f.get("/api/anhaenge/<int:nr>")
    def anhang(nr):
        daten, r = belege.anhang(a.p, nr)
        k = kid(r["kommentar"])
        return aus(daten, f"{k}_{r['art']}_{nr}.{r['mime'].split('/')[1]}", r["mime"], bool(request.args.get("laden")))

    @f.delete("/api/anhaenge/<int:nr>")
    def anhang_weg(nr):
        belege.entferne_anhang(a.p, nr)
        return jsonify(ok=True)

    @f.post("/api/anhaenge/<int:nr>/schwaerzen")
    def schwaerzen(nr):
        return jsonify(nr=belege.schwaerze(a.p, nr, d()["felder"]))

    @f.get("/api/stichproben")
    def stichproben():
        return jsonify(pruefen.stichproben(a.p))

    @f.post("/api/stichproben")
    def stichprobe_neu():
        x = d()
        return jsonify(nr=pruefen.ziehe_stichprobe(a.p, x.get("name"), int(x["umfang"]), x["zweck"], x["methode"]))

    @f.get("/api/stichproben/<int:nr>/bogen")
    def bogen(nr):
        return aus(export.codierbogen(a.p, nr), f"Codierbogen_{nr}.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    @f.post("/api/bogen")
    def bogen_lesen():
        return jsonify(export.lies_codierbogen(a.p, request.files["datei"].read(), request.form["codierer"]))

    @f.get("/api/kappa")
    def kappa():
        return jsonify(pruefen.uebereinstimmung(a.p, request.args["a"], request.args["b"]))

    @f.get("/api/guete/<int:nr>")
    def guete(nr):
        return jsonify(pruefen.guete(a.p, nr))

    # ---------- Regeln und KI ----------
    @f.get("/api/regeln")
    def regeln_():
        z = {r[0]: (r[1], r[2], r[3]) for r in a.p.alle(
            "SELECT t.regel, count(*), sum(e.quelle='geprüft'), sum(e.quelle='geprüft' AND e.hass) FROM treffer t JOIN ergebnis e ON e.kommentar=t.kommentar GROUP BY 1")}
        return jsonify(version=regeln.version(a.p), arten=regeln.ARTEN, regeln=[
            {**dict(r), "kategorien": liste(r["kategorien"]), "treffer": z.get(r["nr"], (0, 0, 0))} for r in a.p.alle("SELECT * FROM regeln ORDER BY nr DESC")],
            staende=[dict(r) for r in a.p.alle("SELECT version, zeit, grund FROM regelstaende ORDER BY version DESC LIMIT 20")])

    @f.post("/api/regeln")
    def regel_speichern():
        x = d()
        return jsonify(nr=regeln.speichere(a.p, x, x.get("nr")))

    @f.post("/api/regeln/testen")
    def regel_testen():
        t = d()["text"]
        e = regeln.analysiere(t, regeln.aktive(a.p))
        return jsonify(hass=e["hass"], sicherheit=e["sicherheit"], schwere=e["schwere"], kategorien=[k for k in KATEGORIEN if k in e["kategorien"]],
                       marker=[m for m in MARKER if e[m]], funde=regeln.fundstellen(a.p, t))

    @f.get("/api/vorschlaege")
    def vorschlaege():
        return jsonify(pruefen.verbesserungen(a.p))

    @f.post("/api/vorschlaege")
    def vorschlaege_uebernehmen():
        return jsonify(pruefen.uebernehme(a.p, d()))

    @f.get("/api/ki")
    def ki_status():
        k = a.p.hole("ki")
        v = ki.prompt(a.p)
        return jsonify(zustand=a.ki, lokal=k["ollama_modell"], modelle=ki.ollama_modelle(a.p) if request.args.get("modelle") else None,
                       extern_modell=k["extern_modell"], extern_schluessel=bool(k["extern_schluessel"]), prompt=v, preise=list(ki.PREISE),
                       offen=len(ki.offene(a.p)), verdacht=len(ki.offene(a.p, "verdacht")),
                       freigaben=[dict(r) for r in a.p.alle("SELECT * FROM freigaben ORDER BY nr DESC LIMIT 10")])

    @f.post("/api/ki/lokal")
    def ki_lokal():
        a.starte_ki(nrn=ki.offene(a.p, d().get("umfang", "offen")))
        return jsonify(ok=True)

    @f.post("/api/ki/extern/vorschau")
    def ki_vorschau():
        x = d()
        v = ki.bereite_extern_vor(a.p, x.get("umfang", "offen"), min(2000, max(1, int(x.get("hoechstens") or 100))))
        if not v["paket"]["faelle"]:
            raise ValueError("Es gibt keine offenen Kommentare.")
        return jsonify(schluessel=a.lege_ab(v), anzahl=len(v["paket"]["faelle"]), offen=v["insgesamt_offen"], tokens=v["tokens"], kosten=v["kosten"],
                       modell=v["paket"]["modell"], system=v["paket"]["system"], faelle=[{"id": kid(x["nr"]), "inhalt": x["inhalt"]} for x in v["paket"]["faelle"]])

    @f.post("/api/ki/extern/start")
    def ki_extern():
        x = d()
        if x.get("zustimmung") is not True:
            raise PermissionError("Ohne Zustimmung wird nichts gesendet.")
        if a.ki.get("laeuft"):
            raise ValueError("Es läuft schon eine KI-Klassifikation.")
        client = ki.externer_client(a.p)
        v = a.nimm(x["schluessel"])
        a.starte_ki(paket=v["paket"], freigabe_nr=ki.freigabe(a.p, v, a.p.wer.name or "unbekannt"), client=client)
        return jsonify(ok=True)

    @f.post("/api/ki/stopp")
    def ki_stopp():
        a.ki["stopp"] = True
        return jsonify(ok=True)

    @f.post("/api/ki/prompt")
    def ki_prompt():
        x = d()
        alt = ki.prompt(a.p)
        bsp = [b for b in alt["beispiele"] if b["nr"] not in x.get("ohne_beispiele", [])]
        return jsonify(version=ki.neuer_prompt(a.p, x["anweisung"], bsp, x.get("grund") or "von Hand geändert"))

    # ---------- Auswerten ----------
    def tab(df):
        return {"spalten": [str(c) for c in df.columns], "zeilen": [[None if x != x or x is None else x for x in z] for z in df.astype(object).values.tolist()]}

    @f.get("/api/auswertung")
    def auswertung():
        df = auswerten.daten(a.p, request.args.get("basis", "alle"))
        t = auswerten.themen(a.p, df)
        v = auswerten.verlauf(df).reset_index()
        if len(v):
            v["Beginn"] = v["Beginn"].dt.strftime("%d.%m.%Y")
            v["anteil"] = v["anteil"].round(1)
            v = v.rename(columns={"alle": "Alle", "hass": "Hass", "anteil": "Anteil (%)", **KATEGORIEN})
        k = auswerten.kreuztabelle(df).reset_index(names="Kategorie")
        g = auswerten.netz(a.p, df)
        import pandas as pd
        kanten = pd.DataFrame(sorted(((x, y, z["gemeinsam"], z["pmi"]) for x, y, z in g.edges(data=True)), key=lambda x: -x[2])[:60], columns=["Begriff A", "Begriff B", "gemeinsam", "PMI"])
        th = pd.DataFrame([(i, x["anzahl"], ", ".join(w for w, _ in x["begriffe"]), ", ".join(x["beispiele"])) for i, x in enumerate(t["themen"], 1)],
                          columns=["Thema", "Kommentare", "Begriffe", "Beispiele"])
        h = df[df["hass"] == 1]
        sg = pd.DataFrame([(f"{s}: {n}", int((h["schwere"] == s).sum())) for s, n in SCHWEREGRADE.items()], columns=["Schweregrad", "Anzahl"])
        return jsonify(kennzahlen=auswerten.kennzahlen(a.p, df), themen_hinweis=t["hinweis"],
                       bilder=[{"name": n, "titel": ti} for n, (ti, _) in diagramme.BILDER.items()],
                       tabellen={"kategorien": tab(auswerten.haeufigkeiten(df)), "schwere": tab(sg), "kreuz": tab(k), "verlauf": tab(v), "verlauf_kategorien": tab(v),
                                 "begriffe": tab(auswerten.begriffstabelle(a.p, df)), "netz": tab(kanten), "themen": tab(th)})

    MIMES = {"svg": "image/svg+xml", "png": "image/png", "pdf": "application/pdf"}

    @f.get("/api/bild/<name>.<fmt>")
    def bild(name, fmt):
        if fmt not in MIMES:
            abort(404)
        if name == "guete":
            b = diagramme.zeichne(diagramme.bild_guete, pruefen.guete(a.p, int(request.args["stichprobe"])), format=fmt)
        elif name in diagramme.BILDER:
            b = diagramme.zeichne(diagramme.BILDER[name][1], a.p, auswerten.daten(a.p, request.args.get("basis", "alle")), format=fmt)
        else:
            abort(404)
        if b is None:
            return Response(status=204)
        return aus(b, f"{name}.{fmt}", MIMES[fmt], bool(request.args.get("laden")))

    # ---------- Belegen und Export ----------
    @f.get("/api/export/paket")
    def export_paket():
        q = request.args
        return aus(export.paket(a.p, q.get("basis", "alle"), q.get("text", "1") == "1"), f"Export_{jetzt()[:10]}.zip", "application/zip")

    @f.get("/api/export/methodenteil")
    def methodenteil():
        if request.args.get("vorschau"):
            return jsonify(export.methodenteil(a.p))
        return aus(export.methodenteil_docx(a.p), "Methodenteil_Entwurf.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")

    @f.get("/api/export/quellenbericht")
    def quellenbericht():
        import re
        nrn = [int(x.upper().lstrip("K")) for x in re.split(r"[,;\s]+", request.args["ids"].strip()) if re.fullmatch(r"[Kk]?\d{1,9}", x)]
        for n in nrn:
            a.p.beleg(n)
        if len(nrn) > 200:
            raise ValueError("Bitte höchstens 200 Kommentare auf einmal.")
        return aus(belege.quellenbericht(a.p, nrn), f"Quellenbericht_{kid(nrn[0]) if nrn else ''}{'_ua' if len(nrn) > 1 else ''}.pdf", "application/pdf")

    @f.post("/api/abbildung/<int:nr>.<fmt>")
    def abbildung(nr, fmt):
        if fmt not in MIMES:
            abort(404)
        x = d()
        return aus(belege.abbildung(a.p, nr, x.get("pseudonym"), x.get("wortlaut"), fmt), f"Abbildung_{kid(nr)}.{fmt}", MIMES[fmt], False)

    @f.post("/api/archiv/pruefen")
    def archiv_pruefen():
        return jsonify(belege.pruefe_archiv(a.p))

    @f.get("/api/protokoll")
    def protokoll():
        import json
        return jsonify([{**{s: r[s] for s in ("nr", "wer", "aktion")}, "zeit": lokal_text(r["zeit"]), "id": kid(r["kommentar"]) if r["kommentar"] else "",
                         "details": belege._details(r["aktion"], r["details"]) if json.loads(r["details"]) else ""}
                        for r in a.p.alle("SELECT * FROM protokoll ORDER BY nr DESC LIMIT 200")])

    @f.get("/api/sicherung")
    def sicherung():
        ziel = a.wurzel / f"Sicherung_{a.name}_{time.strftime('%Y-%m-%d_%H-%M-%S')}.zip"
        a.p.sicherung(ziel)
        return jsonify(datei=str(ziel), groesse=os.path.getsize(ziel))

    return f
