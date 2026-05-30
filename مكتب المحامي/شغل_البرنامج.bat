@echo off
:: Kill any process on port 8000 to ensure we start fresh
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8000 " ^| findstr "LISTENING"') do (
    taskkill /f /pid %%a >nul 2>&1
)
timeout /t 1 >nul

:: Start server
start "" powershell -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0server.ps1"
timeout /t 2 >nul

:: Start app in Edge
start msedge --app="http://127.0.0.1:8000/index.html" --user-data-dir="%APPDATA%\SmartLawyerOffice"
exit
