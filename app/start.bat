@echo off
REM BPMN-Werkbank starten (Windows). Doppelklick genuegt.
REM Nimmt Node.js, sonst Python. Es wird nichts am System veraendert.
setlocal
cd /d "%~dp0"
if "%PORT%"=="" set PORT=4780
title BPMN-Werkbank

if exist "dist\index.html" goto start
where npm >nul 2>&1
if errorlevel 1 (
  echo dist fehlt und Node.js ist nicht installiert. Bitte das fertige Paket verwenden oder Node.js installieren.
  pause
  exit /b 1
)
echo Erster Start: Paket wird gebaut ...
call npm install --no-fund --no-audit
if errorlevel 1 goto baufehler
call npm run build
if errorlevel 1 goto baufehler

:start
start "" "http://127.0.0.1:%PORT%"
where node >nul 2>&1
if not errorlevel 1 (
  node server\server.mjs
  goto ende
)
where python >nul 2>&1
if not errorlevel 1 (
  python server\server.py
  goto ende
)
where py >nul 2>&1
if not errorlevel 1 (
  py -3 server\server.py
  goto ende
)
echo Weder Node.js noch Python 3 gefunden.
pause
exit /b 1

:baufehler
echo Bau fehlgeschlagen.
pause
exit /b 1

:ende
endlocal
