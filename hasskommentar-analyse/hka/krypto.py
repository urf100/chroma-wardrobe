"""Verschlüsselung (AES-256-GCM), Schlüsselableitung (scrypt) und Prüfsummen."""
import hashlib
import hmac
import json
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF


class FalschesPasswort(Exception):
    pass


def kanonisch(obj) -> bytes:
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def sha256(daten: bytes) -> str:
    return hashlib.sha256(daten).hexdigest()


def _kek(passwort: str, salz: bytes) -> bytes:
    return hashlib.scrypt(passwort.encode("utf-8"), salt=salz, n=2**15, r=8, p=1,
                          dklen=32, maxmem=128 * 1024 * 1024)


def _huelle(schluessel: bytes, klar: bytes, zweck: bytes) -> bytes:
    nonce = os.urandom(12)
    return nonce + AESGCM(schluessel).encrypt(nonce, klar, zweck)


def _oeffnen(schluessel: bytes, daten: bytes, zweck: bytes) -> bytes:
    return AESGCM(schluessel).decrypt(daten[:12], daten[12:], zweck)


def neuer_tresor(passwort: str) -> tuple["Tresor", bytes, bytes]:
    """Erzeugt einen Zufallsschlüssel, der nur mit dem Passwort geöffnet werden kann."""
    haupt = os.urandom(32)
    salz, paket = verpacke(haupt, passwort)
    return Tresor(haupt), salz, paket


def verpacke(haupt: bytes, passwort: str) -> tuple[bytes, bytes]:
    salz = os.urandom(16)
    return salz, _huelle(_kek(passwort, salz), haupt, b"hauptschluessel")


def oeffne_tresor(passwort: str, salz: bytes, paket: bytes) -> "Tresor":
    try:
        return Tresor(_oeffnen(_kek(passwort, salz), paket, b"hauptschluessel"))
    except InvalidTag as e:
        raise FalschesPasswort("Das Passwort ist falsch.") from e


class Tresor:
    def __init__(self, haupt: bytes):
        self.haupt = haupt
        self._enc = self._ableiten(b"verschluesselung")
        self._mac = self._ableiten(b"pruefsumme")
        self._aes = AESGCM(self._enc)

    def _ableiten(self, zweck: bytes) -> bytes:
        return HKDF(hashes.SHA256(), 32, None, b"hka/" + zweck).derive(self.haupt)

    def zu(self, daten: bytes, zweck: str) -> bytes:
        nonce = os.urandom(12)
        return nonce + self._aes.encrypt(nonce, daten, zweck.encode())

    def auf(self, daten: bytes, zweck: str) -> bytes:
        return self._aes.decrypt(daten[:12], daten[12:], zweck.encode())

    def zu_json(self, obj, zweck: str) -> bytes:
        return self.zu(kanonisch(obj), zweck)

    def auf_json(self, daten: bytes, zweck: str):
        return json.loads(self.auf(daten, zweck))

    def mac(self, *teile: str) -> str:
        return hmac.new(self._mac, "\x1f".join(teile).encode("utf-8"), hashlib.sha256).hexdigest()

    def pseudonym(self, name: str) -> str:
        name = (name or "").strip().lstrip("@").lower()
        return "Person-" + self.mac("person", name)[:8] if name else "unbekannt"
