"""Start: python -m hka"""
import argparse
import json
import os
import socket
import threading
import urllib.request
import webbrowser
from pathlib import Path


def frei(port):
    with socket.socket() as s:
        try:
            s.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def laeuft_schon(port):
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(f"http://127.0.0.1:{port}/api/zustand", timeout=2) as r:
            return json.load(r).get("app") == "hka"
    except (OSError, ValueError):
        return False


def main():
    a = argparse.ArgumentParser(prog="hka", description="Hasskommentar-Analyse")
    a.add_argument("--ordner", default=os.environ.get("HKA_ORDNER") or Path.home() / "Hasskommentar-Daten", help="Datenordner")
    a.add_argument("--port", type=int, default=8765)
    a.add_argument("--kein-browser", action="store_true")
    a = a.parse_args()
    port = a.port
    while not frei(port):
        if laeuft_schon(port):
            print("Das Programm läuft schon.")
            webbrowser.open(f"http://127.0.0.1:{port}/")
            return
        port += 1
        if port > a.port + 20:
            raise SystemExit("Kein freier Port gefunden.")
    print("Hasskommentar-Analyse startet …")
    from waitress import serve

    from .web import erzeuge
    Path(a.ordner).mkdir(parents=True, exist_ok=True)
    app = erzeuge(a.ordner, beenden=lambda: os._exit(0))
    url = f"http://127.0.0.1:{port}/"
    print(f"Bereit: {url}\nDieses Fenster offen lassen. Beenden: im Programm auf „Beenden“ klicken oder hier Strg+C drücken.")
    if not a.kein_browser:
        threading.Timer(1, webbrowser.open, (url,)).start()
    serve(app, host="127.0.0.1", port=port, threads=8)
    app.hka.sperre()


if __name__ == "__main__":
    main()
