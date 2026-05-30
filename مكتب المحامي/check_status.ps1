$serverStatus = "NOT RUNNING"
try {
    $r = Invoke-WebRequest "http://127.0.0.1:8000/heartbeat" -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -eq 200) { $serverStatus = "RUNNING OK" }
} catch {}

$listStatus = "FAIL"
try {
    $r2 = Invoke-WebRequest "http://127.0.0.1:8000/library/list" -UseBasicParsing -TimeoutSec 3
    if ($r2.StatusCode -eq 200) { $listStatus = "OK - " + $r2.Content }
} catch { $listStatus = "FAIL: " + $_.Exception.Message }

Write-Host "Server: $serverStatus"
Write-Host "Library API: $listStatus"
Write-Host "app.js: $((Get-Item '.\app.js').Length) bytes"
Write-Host "index.html: $((Get-Item '.\index.html').Length) bytes"
Write-Host "style.css: $((Get-Item '.\style.css').Length) bytes"
