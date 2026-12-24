@echo off
chcp 65001 >nul
rem Startet die Hasskommentar-Analyse. Beim ersten Mal werden die Pakete in den Unterordner .venv geladen.
cd /d "%~dp0"
set "V=.venv\Scripts\python.exe"
if exist "%V%" "%V%" -c "" >nul 2>nul && goto pakete
if exist .venv rmdir /s /q .venv
set "PY="
py -3 -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul && set "PY=py -3"
if defined PY goto umgebung
python -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul && set "PY=python"
if defined PY goto umgebung
echo Es fehlt Python 3.11 oder neuer. Bitte von https://www.python.org/downloads/ installieren und danach erneut starten.
goto fehler
:umgebung
%PY% -m venv .venv
if errorlevel 1 goto fehler
:pakete
fc /b requirements.txt .venv\installiert.txt >nul 2>nul && goto los
echo Pakete werden eingerichtet. Das dauert beim ersten Mal einige Minuten.
"%V%" -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 (
  echo Die Pakete liessen sich nicht laden. Besteht eine Internetverbindung?
  goto fehler
)
copy /y requirements.txt .venv\installiert.txt >nul
:los
"%V%" -m hka %*
if errorlevel 1 goto fehler
exit /b 0
:fehler
echo.
pause
exit /b 1
