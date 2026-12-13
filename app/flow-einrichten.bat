@echo off
REM Firmen-KI ueber einen Power-Automate-Flow fuer diesen Rechner einrichten (Windows).
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Die Anbindung eines Flows braucht Node.js 20 oder neuer.
  pause
  exit /b 1
)
node server\einrichten.mjs flow
pause
