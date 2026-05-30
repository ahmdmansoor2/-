# Force kill all powershell processes listening on port 8000
$conns = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
foreach ($c in $conns) {
    $pid = $c.OwningProcess
    if ($pid -and $pid -ne 0) {
        Write-Host "Killing process $pid on port 8000"
        Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
    }
}
Start-Sleep -Seconds 2

# Also try: kill all hidden powershell that might be the server
Get-Process powershell -ErrorAction SilentlyContinue | Where-Object {
    $_.Id -ne $PID -and $_.MainWindowHandle -eq 0
} | ForEach-Object {
    Write-Host "Killing hidden powershell PID $($_.Id)"
    Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Seconds 1

# Start fresh server
$serverPath = Join-Path $PSScriptRoot "server.ps1"
Write-Host "Starting server from: $serverPath"
Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$serverPath`"" -WindowStyle Hidden
Start-Sleep -Seconds 4

# Verify
try {
    $r = Invoke-WebRequest "http://127.0.0.1:8000/heartbeat" -UseBasicParsing -TimeoutSec 5
    Write-Host "Server: OK ($($r.Content))"
} catch {
    Write-Host "Server: FAILED - $($_.Exception.Message)"
    # Check error log
    $logPath = Join-Path $PSScriptRoot "server_error.log"
    if (Test-Path $logPath) {
        Write-Host "Error log:"
        Get-Content $logPath
    }
}
