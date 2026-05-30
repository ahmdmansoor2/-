# تثبيت المسار لمجلد التطبيق
$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if ($appDir) { Set-Location $appDir }

# تحميل مكتبة System.Web للتعامل مع ترميز الـ URL والـ Query String بشكل صحيح
Add-Type -AssemblyName System.Web

$port = 8000
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$port/")
try { $listener.Start() } catch {
    # سجّل الخطأ وخرج
    "[ERROR] $([DateTime]::Now) - $($_.Exception.Message)" | Out-File (Join-Path (Get-Location) "server_error.log") -Encoding UTF8
    exit 1
}

$lastRequestTime = [DateTime]::Now
$timeoutSeconds = 300

# إنشاء مجلد المكتبة القانونية إذا لم يكن موجوداً
$libraryBase = Join-Path (Get-Location) "library"
$categories = @("civil","criminal","commercial","labor","administrative","contracts","other")
if (-not (Test-Path $libraryBase)) { New-Item -ItemType Directory -Path $libraryBase | Out-Null }
foreach ($cat in $categories) {
    $catPath = Join-Path $libraryBase $cat
    if (-not (Test-Path $catPath)) { New-Item -ItemType Directory -Path $catPath | Out-Null }
}

# دالة MIME Type
function Get-MimeType($file) {
    $ext = [System.IO.Path]::GetExtension($file).ToLower()
    switch ($ext) {
        ".html" { return "text/html; charset=utf-8" }
        ".htm"  { return "text/html; charset=utf-8" }
        ".js"   { return "application/javascript; charset=utf-8" }
        ".css"  { return "text/css; charset=utf-8" }
        ".png"  { return "image/png" }
        ".jpg"  { return "image/jpeg" }
        ".jpeg" { return "image/jpeg" }
        ".gif"  { return "image/gif" }
        ".svg"  { return "image/svg+xml" }
        ".json" { return "application/json; charset=utf-8" }
        ".pdf"  { return "application/pdf" }
        ".doc"  { return "application/msword" }
        ".docx" { return "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }
        ".xls"  { return "application/vnd.ms-excel" }
        ".xlsx" { return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }
        default { return "application/octet-stream" }
    }
}

# دالة إرسال JSON
function Send-Json($response, $code, $body) {
    $json  = $body | ConvertTo-Json -Depth 3 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $response.StatusCode      = $code
    $response.ContentType     = "application/json; charset=utf-8"
    $response.ContentLength64 = $bytes.Length
    $response.OutputStream.Write($bytes, 0, $bytes.Length)
    $response.Close()
}

# حلقة الاستماع - النمط الصحيح: BeginGetContext مرة واحدة ثم إعادة الاستدعاء بعد كل طلب
$contextAsync = $listener.BeginGetContext($null, $null)
while ($listener.IsListening) {
    $now = [DateTime]::Now
    if (($now - $lastRequestTime).TotalSeconds -gt $timeoutSeconds) { break }

    if (-not $contextAsync.AsyncWaitHandle.WaitOne(1000)) { continue }

    $context  = $listener.EndGetContext($contextAsync)
    $contextAsync = $listener.BeginGetContext($null, $null)   # ← إعداد الطلب التالي فوراً
    $request  = $context.Request
    $response = $context.Response
    $response.AddHeader("Access-Control-Allow-Origin", "*")
    $lastRequestTime = [DateTime]::Now
    $path   = $request.Url.LocalPath
    $method = $request.HttpMethod

    # ── نبضة القلب ─────────────────────────────────────────────────────────────
    if ($path -eq "/heartbeat") {
        $lastRequestTime = [DateTime]::Now
        $response.StatusCode = 200
        $response.ContentType = "text/plain"
        $bytes = [System.Text.Encoding]::UTF8.GetBytes("OK")
        $response.ContentLength64 = $bytes.Length
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
        $response.Close()
        continue
    }

    # ── النسخ الاحتياطي ─────────────────────────────────────────────────────────
    if ($path -eq "/backup" -and $method -eq "POST") {
        try {
            $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
            $body   = $reader.ReadToEnd(); $reader.Close()
            [System.IO.File]::WriteAllText((Join-Path (Get-Location) "backup.json"), $body, [System.Text.Encoding]::UTF8)
            $response.StatusCode = 200
        } catch { $response.StatusCode = 500 }
        $response.Close(); continue
    }

    # ── قائمة ملفات المكتبة GET /library/list ──────────────────────────────────
    if ($path -eq "/library/list" -and $method -eq "GET") {
        try {
            $files = New-Object System.Collections.ArrayList
            foreach ($cat in $categories) {
                $catDir = Join-Path $libraryBase $cat
                if (Test-Path $catDir) {
                    foreach ($item in (Get-ChildItem -Path $catDir -File)) {
                        $null = $files.Add(@{
                            name     = $item.Name
                            category = $cat
                            path     = "library/$cat/$($item.Name)"
                            size     = $item.Length
                            modified = $item.LastWriteTime.ToString("yyyy-MM-dd")
                        })
                    }
                }
            }
            $json  = if ($files.Count -eq 0) { "[]" } else { $files | ConvertTo-Json -Depth 3 -Compress }
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
            $response.StatusCode      = 200
            $response.ContentType     = "application/json; charset=utf-8"
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            $response.Close()
        } catch {
            Send-Json $response 500 @{ success=$false; error=$_.Exception.Message }
        }
        continue
    }

    # ── رفع ملف POST /library/upload ───────────────────────────────────────────
    if ($path -eq "/library/upload" -and $method -eq "POST") {
        try {
            # استخدام ParseQueryString لتحليل موثوق للمعاملات مع ترميز UTF-8 صريح
            $rawUrl   = $request.RawUrl
            $qIndex   = $rawUrl.IndexOf('?')
            $qs       = if ($qIndex -ge 0) { $rawUrl.Substring($qIndex + 1) } else { "" }
            $parsed   = [System.Web.HttpUtility]::ParseQueryString($qs, [System.Text.Encoding]::UTF8)

            $category = $parsed["category"]
            $fileName = $parsed["name"]

            # التحقق من صحة التصنيف
            if (-not $category -or $category -notin $categories) { $category = "other" }
            if (-not $fileName) { $fileName = "file_" + [DateTime]::Now.Ticks }

            # تنظيف اسم الملف من الأحرف غير المسموح بها
            [System.IO.Path]::GetInvalidFileNameChars() | ForEach-Object { $fileName = $fileName.Replace([string]$_, "_") }

            $destDir  = Join-Path $libraryBase $category
            if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir | Out-Null }
            $destPath = Join-Path $destDir $fileName

            # كتابة محتوى الملف
            $ms = New-Object System.IO.MemoryStream
            $request.InputStream.CopyTo($ms)
            [System.IO.File]::WriteAllBytes($destPath, $ms.ToArray())
            $ms.Dispose()

            $info = Get-Item $destPath
            Send-Json $response 200 @{
                success  = $true
                path     = "library/$category/$fileName"
                name     = $fileName
                category = $category
                size     = [long]$info.Length
            }
        } catch {
            Send-Json $response 500 @{ success=$false; error=$_.Exception.Message }
        }
        continue
    }

    # ── فتح ملف بالتطبيق الافتراضي GET /library/open ───────────────────────────
    if ($path -eq "/library/open" -and $method -eq "GET") {
        try {
            $rawUrl   = $request.RawUrl
            $qIndex   = $rawUrl.IndexOf('?')
            $qs       = if ($qIndex -ge 0) { $rawUrl.Substring($qIndex + 1) } else { "" }
            $parsed   = [System.Web.HttpUtility]::ParseQueryString($qs, [System.Text.Encoding]::UTF8)
            $relPath  = $parsed["path"]

            if (-not $relPath) {
                Send-Json $response 400 @{ success=$false; error="Missing path parameter" }
                continue
            }

            $fullPath = [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $relPath))
            if (Test-Path $fullPath -PathType Leaf) {
                Start-Process $fullPath
                Send-Json $response 200 @{ success=$true }
            } else {
                Send-Json $response 404 @{ success=$false; error="File not found" }
            }
        } catch {
            Send-Json $response 500 @{ success=$false; error=$_.Exception.Message }
        }
        continue
    }

    # ── حذف ملف DELETE/POST /library/delete ─────────────────────────────────────
    if ($path -eq "/library/delete" -and ($method -eq "DELETE" -or $method -eq "POST" -or $method -eq "OPTIONS")) {
        # دعم CORS preflight
        if ($method -eq "OPTIONS") {
            $response.AddHeader("Access-Control-Allow-Methods", "DELETE, POST, OPTIONS")
            $response.AddHeader("Access-Control-Allow-Headers", "Content-Type")
            $response.StatusCode = 204
            $response.Close()
            continue
        }
        try {
            # استخدام RawUrl + ParseQueryString مثل endpoint الرفع
            $rawUrl   = $request.RawUrl
            $qIndex   = $rawUrl.IndexOf('?')
            $qs       = if ($qIndex -ge 0) { $rawUrl.Substring($qIndex + 1) } else { "" }
            $parsed   = [System.Web.HttpUtility]::ParseQueryString($qs, [System.Text.Encoding]::UTF8)
            $relPath  = $parsed["path"]

            if (-not $relPath) {
                "[DELETE INFO] $([DateTime]::Now) - Missing path parameter" | Out-File (Join-Path (Get-Location) "server_error.log") -Append -Encoding UTF8
                Send-Json $response 400 @{ success=$false; error="Missing path parameter" }
                continue
            }

            # بناء المسار الكامل وتطبيعه
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $relPath))
            $libBase  = [System.IO.Path]::GetFullPath($libraryBase)

            # التحقق الأمني: يجب أن يكون الملف داخل مجلد المكتبة فقط
            $isInside = $fullPath.ToLower().StartsWith($libBase.ToLower())
            $exists   = Test-Path $fullPath -PathType Leaf

            if ($isInside -and $exists) {
                Remove-Item -Path $fullPath -Force
                Send-Json $response 200 @{ success=$true }
            } else {
                # تسجيل تفاصيل عدم التطابق أو عدم وجود الملف
                "[DELETE INFO] $([DateTime]::Now) - File delete failed validation. Path: $relPath | FullPath: $fullPath | Inside: $isInside | Exists: $exists" | Out-File (Join-Path (Get-Location) "server_error.log") -Append -Encoding UTF8
                Send-Json $response 404 @{ success=$false; error="File not found on disk" }
            }
        } catch {
            "[DELETE EXCEPTION] $([DateTime]::Now) - $($_.Exception.Message)`n$($_.ScriptStackTrace)" | Out-File (Join-Path (Get-Location) "server_error.log") -Append -Encoding UTF8
            Send-Json $response 500 @{ success=$false; error=$_.Exception.Message }
        }
        continue
    }

    # ── خدمة الملفات الثابتة ────────────────────────────────────────────────────
    if ($path -eq "/") { $path = "/index.html" }
    $localFile = Join-Path (Get-Location) $path.TrimStart('/')

    if (Test-Path $localFile -PathType Leaf) {
        try {
            $bytes = [System.IO.File]::ReadAllBytes($localFile)
            $response.ContentType     = Get-MimeType $localFile
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        } catch { $response.StatusCode = 500 }
    } else {
        $response.StatusCode = 404
    }
    $response.Close()
}

$listener.Stop()
