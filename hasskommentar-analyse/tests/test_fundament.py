import sqlite3

import pytest
from conftest import PW

from hka import krypto
from hka.db import Projekt


def test_nichts_im_klartext_auf_platte(p, neu, tmp_path):
    neu("GEHEIMTEXT über Verfolgung", verfasser="auffaelliger_name")
    p.setze("instagram", {"token": "IGTOKEN123"})
    p.con.execute("PRAGMA wal_checkpoint(FULL)")
    roh = b"".join(f.read_bytes() for f in (tmp_path / "projekt").rglob("*") if f.is_file())
    for s in (b"GEHEIMTEXT", b"auffaelliger_name", b"IGTOKEN123", b"instagram.com/p", b"zeitung_x"):
        assert s not in roh


def test_oeffnen_und_falsches_passwort(p, neu, tmp_path):
    nr = neu("Hallo Welt")
    p.schliessen()
    with pytest.raises(krypto.FalschesPasswort):
        Projekt.oeffnen(tmp_path / "projekt", "falsches-passwort")
    q = Projekt.oeffnen(tmp_path / "projekt", PW)
    assert q.beleg(nr)["text"] == "Hallo Welt" and q.pruefe_kommentar(nr)
    q.passwort_aendern(PW, "neues-passwort-123")
    q.schliessen()
    q = Projekt.oeffnen(tmp_path / "projekt", "neues-passwort-123")
    assert q.beleg(nr)["text"] == "Hallo Welt"
    p.con = q.con  # Fixture schließt


def test_protokoll_ist_manipulationssicher(p, neu):
    neu("a b c")
    assert p.pruefe_protokoll()["ok"]
    with pytest.raises(sqlite3.IntegrityError):
        p.con.execute("DELETE FROM protokoll")
    p.con.execute("DROP TRIGGER protokoll_fest_u")
    p.con.execute("UPDATE protokoll SET wer='X' WHERE nr=2")
    assert not p.pruefe_protokoll()["ok"]


def test_abgeschnittenes_protokoll_faellt_auf(p, neu):
    neu("a b c")
    p.con.execute("DROP TRIGGER protokoll_fest_d")
    p.con.execute("DELETE FROM protokoll WHERE nr=(SELECT max(nr) FROM protokoll)")
    assert "fehlen" in p.pruefe_protokoll()["meldung"]


def test_rollback_nimmt_alles_zurueck(p, neu):
    with pytest.raises(RuntimeError):
        with p.tx():
            neu("wird verworfen")
            raise RuntimeError
    assert p.wert("SELECT count(*) FROM kommentare") == 0 == p.wert("SELECT count(*) FROM mem.suche")


def test_dublette_loeschen_und_antwort_vor_elternteil(p, neu):
    b = p.speichere_beitrag({"extern": "P9"}, "test")
    kind, _ = p.speichere_kommentar({"extern": "kind", "text": "Antwort", "eltern": "vater"}, b, "test")
    vater, _ = p.speichere_kommentar({"extern": "vater", "text": "Kommentar"}, b, "test")
    assert p.wert("SELECT eltern FROM kommentare WHERE nr=?", (kind,)) == vater
    assert p.speichere_kommentar({"extern": "vater", "text": "Kommentar", "likes": 4}, b, "test") == (vater, False)
    p.loesche_kommentar(vater, "Betroffenenrecht")
    assert p.speichere_kommentar({"extern": "vater", "text": "Kommentar"}, b, "test") == (vater, False)
    assert not p.wert("SELECT count(*) FROM mem.klar WHERE nr=?", (vater,))


def test_sicherung(p, neu, tmp_path):
    import zipfile
    nr = neu("gesichert")
    p.sicherung(tmp_path / "s.zip")
    zipfile.ZipFile(tmp_path / "s.zip").extractall(tmp_path / "kopie")
    q = Projekt.oeffnen(tmp_path / "kopie", PW)
    assert q.beleg(nr)["text"] == "gesichert"
    q.schliessen()
