"""Plattform-Module. Eine neue Plattform = eine neue Datei mit einer Unterklasse von Plattform
und ein Eintrag in PLATTFORMEN."""
from .basis import ApiFehler, Plattform, Seite  # noqa: F401
from .instagram import Instagram

PLATTFORMEN = {"instagram": Instagram}
