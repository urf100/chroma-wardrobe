"""Lokales Analyse-Werkzeug für Hasskommentare in wissenschaftlichen Arbeiten."""
VERSION = "1.0.0"

KATEGORIEN = {
    "rassismus": "Rassismus",
    "rechtsextremismus": "Rechtsextremismus",
    "antisemitismus": "Antisemitismus",
    "frauenfeindlichkeit": "Frauenfeindlichkeit",
    "queerfeindlichkeit": "Queerfeindlichkeit",
    "drohung": "Drohung",
    "entmenschlichung": "Entmenschlichung",
}
DEFINITIONEN = {
    "rassismus": "Abwertung, Ausgrenzung oder Pauschalurteile wegen Herkunft, Hautfarbe, "
                 "zugeschriebener Ethnie oder (auch antimuslimisch) Religion.",
    "rechtsextremismus": "Verherrlichung oder Verharmlosung des Nationalsozialismus, völkische Ideologie, "
                         "einschlägige Parolen, Zahlencodes und Symbole.",
    "antisemitismus": "Feindschaft gegen Jüdinnen und Juden, Verschwörungserzählungen, Chiffren, "
                      "Leugnung oder Relativierung der Shoah.",
    "frauenfeindlichkeit": "Abwertung, Sexualisierung oder Einschüchterung von Frauen, weil sie Frauen sind.",
    "queerfeindlichkeit": "Abwertung wegen sexueller Orientierung, geschlechtlicher Identität oder "
                          "entsprechender Zuschreibung.",
    "drohung": "Ankündigung, Wunsch oder Aufforderung zu Gewalt oder anderen erheblichen Nachteilen.",
    "entmenschlichung": "Gleichsetzung von Menschen mit Tieren, Ungeziefer, Krankheiten, Müll oder Sachen.",
}
SCHWEREGRADE = {
    1: "Stereotyp oder abwertende Andeutung",
    2: "Offene Beleidigung oder pauschale Abwertung",
    3: "Massive Herabwürdigung oder Forderung nach Ausgrenzung",
    4: "Entmenschlichung, Verherrlichung von Gewalt oder NS-Verbrechen",
    5: "Gewaltdrohung, Aufruf zu Gewalt oder Vernichtungswunsch",
}
MARKER = {"gegenrede": "Gegenrede", "zitat": "Zitat", "ironie": "Ironie"}
KONSENS = "Konsens"
