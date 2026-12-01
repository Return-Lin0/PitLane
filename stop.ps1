# F1 中文数据站 一键停止：前端(5173) -> API(8080) -> PostgreSQL
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$PgStop = 'D:\yan\postgres\scripts\pg-stop.ps1'
$PgIsReady = 'D:\yan\postgres\binaries\bin\pg_isready.exe'

function Stop-Port {
    param([int]$Port)
    $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if (-not $connections) {
        Write-Host "端口 $Port 没有进程在监听"
        return
    }
    $killed = @{}
    foreach ($conn in $connections) {
        $procId = $conn.OwningProcess
        if ($killed.ContainsKey($procId)) { continue }
        $killed[$procId] = $true
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($proc) {
            Write-Host "停止端口 $Port：$($proc.ProcessName) (PID $procId)"
            Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        }
    }
}

Stop-Port -Port 5173
Stop-Port -Port 8080
Start-Sleep -Seconds 1

if (Test-Path $PgIsReady) {
    & $PgIsReady -h 127.0.0.1 -p 5432 -q
    if ($LASTEXITCODE -eq 0) {
        & $PgStop
    } else {
        Write-Host 'PostgreSQL 未在运行'
    }
} else {
    Write-Host "找不到 pg_isready：$PgIsReady"
}

Write-Host '全部服务已停止'