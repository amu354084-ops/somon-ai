# SOMON AI SUPERAPP — локальный веб-сервер без установки (только встроенный PowerShell Windows).
# Нужен для офлайн-распознавания речи и текста на фото: браузер не запускает их с file://.
param([int]$Port = 8080, [switch]$NoBrowser)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Types = @{
  ".html" = "text/html; charset=utf-8"; ".js" = "text/javascript; charset=utf-8"; ".css" = "text/css; charset=utf-8";
  ".json" = "application/json"; ".webmanifest" = "application/manifest+json"; ".svg" = "image/svg+xml"; ".png" = "image/png";
  ".jpg" = "image/jpeg"; ".ico" = "image/x-icon"; ".woff2" = "font/woff2"; ".wasm" = "application/wasm";
  ".gz" = "application/octet-stream"; ".md" = "text/markdown; charset=utf-8"; ".txt" = "text/plain; charset=utf-8"
}

$Listener = $null
for ($p = $Port; $p -lt $Port + 20; $p++) {
  try {
    $Listener = New-Object System.Net.HttpListener
    $Listener.Prefixes.Add("http://localhost:$p/")
    $Listener.Start()
    $Port = $p
    break
  } catch { $Listener = $null }
}
if (-not $Listener) { Write-Host "Не удалось открыть порт. Закройте другие серверы и попробуйте снова."; Read-Host; exit 1 }

$Url = "http://localhost:$Port/"
Write-Host ""
Write-Host "  SOMON AI SUPERAPP запущен: $Url" -ForegroundColor Green
Write-Host "  Работает без интернета. Чтобы остановить — закройте это окно."
Write-Host ""
if (-not $NoBrowser) { Start-Process $Url }

while ($Listener.IsListening) {
  try { $Ctx = $Listener.GetContext() } catch { break }
  $Req = $Ctx.Request; $Res = $Ctx.Response
  try {
    $Path = [Uri]::UnescapeDataString($Req.Url.AbsolutePath).TrimStart("/")
    if ($Path -eq "") { $Path = "index.html" }
    $Full = [IO.Path]::GetFullPath((Join-Path $Root $Path))
    if (-not $Full.StartsWith($Root) -or -not (Test-Path $Full -PathType Leaf)) {
      $Res.StatusCode = 404
      $Bytes = [Text.Encoding]::UTF8.GetBytes("404")
    } else {
      $Ext = [IO.Path]::GetExtension($Full).ToLower()
      $Res.ContentType = if ($Types.ContainsKey($Ext)) { $Types[$Ext] } else { "application/octet-stream" }
      $Res.Headers.Add("Cache-Control", "no-cache")
      $Bytes = if ($Req.HttpMethod -eq "HEAD") { @() } else { [IO.File]::ReadAllBytes($Full) }
      if ($Req.HttpMethod -eq "HEAD") { $Res.ContentLength64 = (Get-Item $Full).Length }
    }
    if ($Bytes.Length) { $Res.ContentLength64 = $Bytes.Length; $Res.OutputStream.Write($Bytes, 0, $Bytes.Length) }
  } catch { try { $Res.StatusCode = 500 } catch {} }
  finally { try { $Res.OutputStream.Close() } catch {} }
}
