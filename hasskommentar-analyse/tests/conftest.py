import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))
from hka.db import Projekt  # noqa: E402

PW = "ein-langes-Testpasswort"


@pytest.fixture
def p(tmp_path):
    p = Projekt.erstellen(tmp_path / "projekt", PW)
    yield p
    p.schliessen()


@pytest.fixture
def neu(p):
    zaehler = iter(range(1, 10**6))

    def f(text, verfasser="test.konto", eltern=None, **k):
        n = next(zaehler)
        b = p.speichere_beitrag({"extern": "P1", "link": "https://www.instagram.com/p/ABC/", "kanal": "zeitung_x",
                                 "text": "Beitrag zum Thema", "zeit": "2026-12-24T08:00:00Z"}, "test")
        return p.speichere_kommentar({"extern": f"E{n}", "text": text, "verfasser": verfasser, "eltern": eltern,
                                      "zeit": f"2026-12-{24 + n // 50 % 7:02d}T10:00:00Z", "likes": n % 7,
                                      "link": f"https://www.instagram.com/p/ABC/c/{n}/", **k}, b, "test")[0]
    return f
