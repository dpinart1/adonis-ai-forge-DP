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
REM Liegt dieses Paket im Installationsordner, wuerde es sich beim Ersetzen selbst loeschen.
echo %QUELLE%| findstr /i /b /c:"%ZIEL%\" >nul
if not errorlevel 1 (
  echo Dieses Paket liegt im Installationsordner %ZIEL%. Bitte an einem anderen Ort entpacken und von dort installieren.
  pause
  exit /b 1
)
REM Eine Konfiguration aus einer frueheren Installation zieht in den Benutzerordner um.
if exist "%ZIEL%\werkbank.config.json" if not exist "%USERPROFILE%\.bpmn-werkbank\werkbank.config.json" (
  if not exist "%USERPROFILE%\.bpmn-werkbank" mkdir "%USERPROFILE%\.bpmn-werkbank"
  copy /y "%ZIEL%\werkbank.config.json" "%USERPROFILE%\.bpmn-werkbank\werkbank.config.json" >nul
)
REM Erst vollstaendig kopieren, dann tauschen: scheitert das Kopieren, bleibt die alte Installation stehen.
if exist "%ZIEL%.neu" rmdir /s /q "%ZIEL%.neu"
xcopy "%QUELLE%*" "%ZIEL%.neu\" /e /i /q /y >nul
if errorlevel 1 (
  echo Kopieren nach %ZIEL% fehlgeschlagen. Die bisherige Installation ist unveraendert.
  pause
  exit /b 1
)
if exist "%ZIEL%" rmdir /s /q "%ZIEL%"
move "%ZIEL%.neu" "%ZIEL%" >nul
if errorlevel 1 (
  echo Ersetzen von %ZIEL% fehlgeschlagen. Laeuft die Werkbank noch? Der neue Stand liegt in %ZIEL%.neu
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
