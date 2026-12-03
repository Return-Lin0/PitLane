# 每日同步：Jolpica + OpenF1 -> 本地 PostgreSQL
# 手动运行：powershell -NoProfile -ExecutionPolicy Bypass -File scripts\sync-daily.ps1
# 计划任务：见 README「定时同步」
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$ApiDir = Join-Path $Root 'api'
$LogDir = Join-Path $Root 'logs'
if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir | Out-Null }
$LogFile = Join-Path $LogDir ("sync-" + (Get-Date -Format 'yyyy-MM-dd') + ".log")

$envLines = Get-Content (Join-Path $ApiDir '.env') -Encoding UTF8
$dbUrl = ($envLines | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1) -replace '^DATABASE_URL=', ''
if ([string]::IsNullOrWhiteSpace($dbUrl)) { throw 'api/.env 缺少 DATABASE_URL' }

$env:DATABASE_URL = $dbUrl
$env:GOPATH = Join-Path $Root '.gopath'
$env:GOMODCACHE = Join-Path $Root '.gomodcache'
$env:GOCACHE = Join-Path $Root '.gocache'

$season = (Get-Date).Year
$stamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
Add-Content -Path $LogFile -Value "[$stamp] 开始同步 $season 赛季（Jolpica + OpenF1）" -Encoding UTF8

Push-Location $ApiDir
try {
    go run ./cmd/sync -season $season -openf1 *>&1 | Tee-Object -FilePath $LogFile -Append
    $code = $LASTEXITCODE
} finally {
    Pop-Location
}

$stamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
if ($code -eq 0) {
    Add-Content -Path $LogFile -Value "[$stamp] 同步成功，退出码 0" -Encoding UTF8
    exit 0
}
Add-Content -Path $LogFile -Value "[$stamp] 同步失败，退出码 $code" -Encoding UTF8
exit $code