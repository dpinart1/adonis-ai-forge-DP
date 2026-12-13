@echo off
REM Betriebsart home fuer diesen Rechner einrichten (Windows). Nur auf DP Home ausfuehren.
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Die Betriebsart home braucht Node.js 20 oder neuer.
  pause
  exit /b 1
)
node server\einrichten.mjs
pause
