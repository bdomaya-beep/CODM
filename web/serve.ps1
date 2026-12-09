param(
    [int]$Port = 8080,
    [string]$Root = $PSScriptRoot,
    [switch]$Open
)

$ErrorActionPreference = 'Stop'

$resolvedRoot = [System.IO.Path]::GetFullPath($Root)
if (-not $resolvedRoot.EndsWith([System.IO.Path]::DirectorySeparatorChar)) {
    $resolvedRoot = $resolvedRoot + [System.IO.Path]::DirectorySeparatorChar
}

$mimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.gif'  = 'image/gif'
    '.svg'  = 'image/svg+xml'
    '.webp' = 'image/webp'
    '.ico'  = 'image/x-icon'
    '.glb'  = 'model/gltf-binary'
    '.gltf' = 'model/gltf+json'
    '.bin'  = 'application/octet-stream'
    '.wav'  = 'audio/wav'
    '.mp3'  = 'audio/mpeg'
    '.ogg'  = 'audio/ogg'
    '.wasm' = 'application/wasm'
    '.txt'  = 'text/plain; charset=utf-8'
}

$listener = $null
$boundPort = $Port
$prefix = ""
$maxAttempts = 30

for ($attempt = 0; $attempt -lt $maxAttempts; $attempt++) {
    $tryPort = $Port + $attempt
    $tryPrefix = "http://127.0.0.1:$tryPort/"
    $candidate = New-Object System.Net.HttpListener
    $candidate.Prefixes.Add($tryPrefix)
    try {
        $candidate.Start()
        $listener = $candidate
        $boundPort = $tryPort
        $prefix = $tryPrefix
        break
    } catch {
        try { $candidate.Close() } catch {}
    }
}

if ($null -eq $listener) {
    Write-Host "[ERROR] Could not bind HTTP server on ports $Port..$($Port + $maxAttempts - 1)." -ForegroundColor Red
    exit 1
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  MINI-CODM // PIXEL OPS - Local Static Server (PowerShell)" -ForegroundColor White
Write-Host "  URL : $prefix" -ForegroundColor Green
Write-Host "  Root: $resolvedRoot" -ForegroundColor Gray
Write-Host "  Press Ctrl+C or close this window to stop the server." -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

if ($Open) {
    Start-Process $prefix
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        try {
            $rawPath = $request.Url.AbsolutePath
            $decodedPath = [System.Uri]::UnescapeDataString($rawPath)
            $relativePath = $decodedPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)

            if ([string]::IsNullOrWhiteSpace($relativePath)) {
                $relativePath = 'index.html'
            }

            $candidatePath = [System.IO.Path]::GetFullPath((Join-Path $resolvedRoot $relativePath))

            # Prevent directory traversal outside $resolvedRoot
            if (-not $candidatePath.StartsWith($resolvedRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
                $response.StatusCode = 403
                $bytes = [System.Text.Encoding]::UTF8.GetBytes('403 Forbidden')
                $response.ContentType = 'text/plain; charset=utf-8'
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
                $response.OutputStream.Close()
                continue
            }

            if (Test-Path -LiteralPath $candidatePath -PathType Container) {
                $candidatePath = Join-Path $candidatePath 'index.html'
            }

            if (-not (Test-Path -LiteralPath $candidatePath -PathType Leaf)) {
                $response.StatusCode = 404
                $bytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $decodedPath")
                $response.ContentType = 'text/plain; charset=utf-8'
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
                $response.OutputStream.Close()
                Write-Host ("[404] " + $request.HttpMethod + " " + $decodedPath) -ForegroundColor DarkYellow
                continue
            }

            $ext = [System.IO.Path]::GetExtension($candidatePath).ToLowerInvariant()
            if ($mimeTypes.ContainsKey($ext)) {
                $response.ContentType = $mimeTypes[$ext]
            } else {
                $response.ContentType = 'application/octet-stream'
            }

            $response.Headers.Add('Cache-Control', 'no-cache')
            $bytes = [System.IO.File]::ReadAllBytes($candidatePath)
            $response.StatusCode = 200
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            $response.OutputStream.Close()
        } catch {
            try {
                $response.StatusCode = 500
                $response.OutputStream.Close()
            } catch {
                # Ignore stream close errors on aborted client connections
            }
        }
    }
} finally {
    if ($listener.IsListening) {
        $listener.Stop()
    }
    $listener.Close()
}
