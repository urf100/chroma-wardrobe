"""Gemeinsame Schnittstelle aller Plattform-Module."""
from dataclasses import dataclass, field


class ApiFehler(Exception):
    """art: 'zugang' (Mensch muss handeln), 'limit' (später weiter), 'netz' (gleich nochmal), 'anfrage'."""
    def __init__(self, meldung, art="anfrage", warte_minuten=None):
        super().__init__(meldung)
        self.art, self.warte_minuten = art, warte_minuten


@dataclass
class Seite:
    eintraege: list
    weiter: str | None = None      # Cursor der nächsten Seite
    nachladen: list = field(default_factory=list)  # weitere Aufgaben, z. B. lange Antwortlisten


class Plattform:
    name = ""
    # Auftragsarten: Schlüssel -> (Bezeichnung, liefert Kommentartexte?)
    arten: dict[str, tuple[str, bool]] = {}

    def __init__(self, projekt):
        self.p = projekt

    def pruefe_auftrag(self, auftrag: dict) -> dict:
        raise NotImplementedError

    def vorbereiten(self):
        """Vor jedem Lauf, z. B. Zugang erneuern."""

    def beitraege(self, auftrag: dict, cursor) -> Seite:
        """Eintrag: extern, link, kanal, text, zeit, likes, kommentarzahl."""
        raise NotImplementedError

    def kommentare(self, aufgabe: dict, cursor) -> Seite:
        """Eintrag: extern, text, verfasser, zeit, likes, link, eltern."""
        raise NotImplementedError
