@echo off
:: Kill any process on port 8000
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8000 " ^| findstr "LISTENING"') do (
    taskkill /f /pid %%a >nul 2>&1
)
timeout /t 2 /nobreak >nul

:: Start server
start "" powershell -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0server.ps1"
timeout /t 4 /nobreak >nul

:: Verify
powershell -NoProfile -Command "try { $r = Invoke-WebRequest http://127.0.0.1:8000/heartbeat -UseBasicParsing -TimeoutSec 5; Write-Host 'Server: OK' } catch { Write-Host 'Server: FAIL' }"
