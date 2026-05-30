@echo off
rem Start the PowerShell server as a background job
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Job -ScriptBlock { & 'c:\Users\احمد منصور\Desktop\مكتب المحامي\server.ps1' } | Out-Null"
echo Server started as background job.
