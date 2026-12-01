# F1 中文数据站 一键启动：PostgreSQL -> API(8080) -> 前端(5173)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$PgStart = 'D:\yan\postgres\scripts\pg-start.ps1'
$ApiDir = Join-Path $Root 'api'
$WebDir = Join-Path $Root 'web'
$TmpDir = Join-Path $Root '.tmp'
$ApiPort = 8080
$WebPort = 5173

if (-not (Test-Path $TmpDir)) { New-Item -ItemType Directory -Path $TmpDir | Out-Null }

function Test-Port {
    param([string]$HostName, [int]$Port)
    try {
        $client = [System.Net.Sockets.TcpClient]::new($HostName, $Port)
        $client.Close()
        return $true
    } catch { return $false }
}

function Wait-Port {
    param([int]$Port, [int]$TimeoutSec = 90)
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        if ((Test-Port -HostName '127.0.0.1' -Port $Port) -or (Test-Port -HostName '::1' -Port $Port)) {
            return $true
        }
        Start-Sleep -Milliseconds 400
    }
    return $false
}

# 1. PostgreSQL
if (-not (Test-Path $PgStart)) { throw "找不到 $PgStart" }
& $PgStart
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL 启动失败' }

# 2. API
if (Wait-Port -Port $ApiPort -TimeoutSec 3) {
    Write-Host "API 已在运行：http://localhost:$ApiPort"
} else {
    $envLines = Get-Content (Join-Path $ApiDir '.env') -Encoding UTF8
    $dbUrl = ($envLines | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1) -replace '^DATABASE_URL=', ''
    if ([string]::IsNullOrWhiteSpace($dbUrl)) { throw 'api/.env 缺少 DATABASE_URL' }
    $env:DATABASE_URL = $dbUrl
    $env:PORT = "$ApiPort"
    $env:CORS_ORIGINS = "http://localhost:$WebPort"
    $env:GOPATH = Join-Path $Root '.gopath'
    $env:GOMODCACHE = Join-Path $Root '.gomodcache'
    $env:GOCACHE = Join-Path $Root '.gocache'
    Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "go run ./cmd/server > `"$TmpDir\api.log`" 2>&1") -WorkingDirectory $ApiDir -WindowStyle Hidden
    if (Wait-Port -Port $ApiPort) {
        Write-Host "API 已启动：http://localhost:$ApiPort"
    } else {
        throw "API 启动超时，查看 $TmpDir\api.log"
    }
}

# 3. 前端
if (Wait-Port -Port $WebPort -TimeoutSec 3) {
    Write-Host "前端已在运行：http://localhost:$WebPort"
} else {
    Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "npm run dev > `"$TmpDir\web.log`" 2>&1") -WorkingDirectory $WebDir -WindowStyle Hidden
    if (Wait-Port -Port $WebPort) {
        Write-Host "前端已启动：http://localhost:$WebPort"
    } else {
        throw "前端启动超时，查看 $TmpDir\web.log"
    }
}

Write-Host ''
Write-Host '全部服务已就绪：'
Write-Host '  PostgreSQL  postgres://127.0.0.1:5432/formula1'
Write-Host "  API         http://localhost:$ApiPort"
Write-Host "  前端        http://localhost:$WebPort"