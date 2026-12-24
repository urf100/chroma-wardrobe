#!/bin/bash
# Startet die Hasskommentar-Analyse. Beim ersten Mal werden die nötigen Pakete in den Unterordner .venv geladen.
cd "$(dirname "$0")" || exit 1
ende() { echo; echo "$1"; [ -t 0 ] && read -r -p "Zum Schließen Enter drücken."; exit 1; }
for k in python3.14 python3.13 python3.12 python3.11 python3 python; do
  if command -v "$k" >/dev/null 2>&1 && "$k" -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null; then PY=$k; break; fi
done
[ -n "$PY" ] || ende "Es fehlt Python 3.11 oder neuer. Bitte von https://www.python.org/downloads/ installieren und danach erneut starten."
V=.venv/bin/python
if ! "$V" -c "" 2>/dev/null; then
  rm -rf .venv
  "$PY" -m venv .venv || { rm -rf .venv; ende "Die Umgebung ließ sich nicht anlegen. Unter Ubuntu/Debian hilft: sudo apt install python3-venv"; }
fi
if ! cmp -s requirements.txt .venv/installiert.txt; then
  echo "Pakete werden eingerichtet. Das dauert beim ersten Mal einige Minuten."
  "$V" -m pip install --disable-pip-version-check -q -r requirements.txt || ende "Die Pakete ließen sich nicht laden. Besteht eine Internetverbindung?"
  cp requirements.txt .venv/installiert.txt
fi
"$V" -m hka "$@" || ende "Das Programm wurde mit einem Fehler beendet."
