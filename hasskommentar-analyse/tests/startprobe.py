"""Startet das Programm über die Startdatei des Betriebssystems und prüft, ob es antwortet."""
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

wurzel = Path(__file__).parent.parent
befehl = ["cmd", "/c", str(wurzel / "start.bat")] if os.name == "nt" else \
    [str(wurzel / ("start.command" if sys.platform == "darwin" else "start.sh"))]
with tempfile.TemporaryDirectory() as t:
    daten = Path(t) / "Daten mit Leerzeichen"
    p = subprocess.Popen([*befehl, "--kein-browser", "--port", "8791", "--ordner", str(daten)], stdin=subprocess.DEVNULL, cwd=t)
    oeffner = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    basis = "http://127.0.0.1:8791/api/"
    for _ in range(400):
        time.sleep(1)
        if p.poll() is not None:
            raise SystemExit(f"Vorzeitig beendet mit {p.returncode}")
        try:
            z = json.load(oeffner.open(basis + "zustand", timeout=5))
            break
        except OSError:
            pass
    else:
        p.kill()
        raise SystemExit("Keine Antwort")
    assert z["app"] == "hka" and daten.exists()
    kopf = {"X-HKA": "1", "Content-Type": "application/json"}
    r = oeffner.open(urllib.request.Request(basis + "entsperren", json.dumps({"projekt": "demo", "passwort": "nur-eine-probe", "neu": True}).encode(), kopf), timeout=60)
    kopf["Cookie"] = r.headers["Set-Cookie"].split(";")[0]
    k = json.load(oeffner.open(urllib.request.Request(basis + "uebersicht", headers=kopf), timeout=60))["kennzahlen"]
    assert k["kommentare"] == 320, k
    oeffner.open(urllib.request.Request(basis + "sperren?beenden=1", b"", kopf), timeout=10).read()
    assert p.wait(20) == 0
print("Startprobe bestanden")
