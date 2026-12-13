@echo off
REM BPMN-Werkbank installieren (Windows): kopiert dieses Paket in den Benutzerordner und legt eine Verknuepfung
REM auf den Desktop. Braucht keine Administratorrechte.
setlocal
set "QUELLE=%~dp0"
set "ZIEL=%LOCALAPPDATA%\BPMN-Werkbank"
where node >nul 2>&1
if not errorlevel 1 goto kopieren
where python >nul 2>&1
if not errorlevel 1 goto kopieren
where py >nul 2>&1
if not errorlevel 1 goto kopieren
echo Weder Node.js noch Python 3 gefunden. Bitte eines von beiden installieren und erneut starten.
pause
exit /b 1

:kopieren
if exist "%ZIEL%" rmdir /s /q "%ZIEL%"
xcopy "%QUELLE%*" "%ZIEL%\" /e /i /q /y >nul
if errorlevel 1 (
  echo Kopieren nach %ZIEL% fehlgeschlagen.
  pause
  exit /b 1
)
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\BPMN-Werkbank.lnk'); $s.TargetPath='%ZIEL%\start.bat'; $s.WorkingDirectory='%ZIEL%'; $s.Save()"
if errorlevel 1 echo Verknuepfung konnte nicht angelegt werden. Start ueber %ZIEL%\start.bat
echo Installiert in: %ZIEL%
echo Betriebsart: enterprise (keine Verbindung nach aussen).
echo Nur auf DP Home: danach home-einrichten.bat im Installationsordner ausfuehren.
pause
endlocal
