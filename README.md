# F1 中文数据站

面向中文车迷的 F1 赛事信息站：赛历、赛果、积分榜、车手/车队档案。前后端分离，个人项目。

> 产品需求见 [docs/PRD.md](docs/PRD.md)。

## 目录结构

```
formula1/
├─ docs/PRD.md      产品需求文档
├─ api/             Go 后端（net/http + pgx + PostgreSQL）
│  ├─ cmd/server/   服务入口
│  ├─ cmd/sync/     Jolpica 数据同步命令
│  ├─ internal/     config / httpapi / store / model / jolpica / ingest
│  ├─ testdata/     离线解析用样本 JSON
│  └─ migrations/   建表 SQL
└─ web/             React 前端（Vite + TS + Tailwind）
   └─ src/          pages / components / lib
```

## 一键脚本（Windows）

项目根目录的 `start.ps1` / `stop.ps1` 按顺序管理三个服务：

```powershell
# 启动：PostgreSQL(5432) → API(8080) → 前端(5173)
.\start.ps1

# 停止：前端 → API → PostgreSQL
.\stop.ps1
```

- 启动时会跳过已在运行的服务；API 日志写入 `.tmp\api.log`，前端日志写入 `.tmp\web.log`
- 如果提示「禁止运行脚本」，改用 `powershell -ExecutionPolicy Bypass -File .\start.ps1`，或先执行 `Set-ExecutionPolicy -Scope Process Bypass`

## 从零运行（全新环境）

换机器、数据库丢失或首次搭建时，按下面顺序执行：

```powershell
# 1. 启动 PostgreSQL（绿色版；首次需 initdb，见 D:\yan\postgres\scripts）
D:\yan\postgres\scripts\pg-start.ps1

# 2. 建库 + 执行全部迁移（0001–0003，全部 IF NOT EXISTS，可重复执行）
$psql = 'D:\yan\postgres\binaries\bin\psql.exe'
& $psql -h 127.0.0.1 -U postgres -c "CREATE DATABASE formula1;"   # 已存在会报错，可忽略
Get-ChildItem api\migrations\*.sql | Sort-Object Name | ForEach-Object {
    & $psql -h 127.0.0.1 -U postgres -d formula1 -v ON_ERROR_STOP=1 -f $_.FullName
}

# 3. 配置连接串（密码文件：D:\yan\postgres\postgres-password.txt）
if (-not (Test-Path api\.env)) { Copy-Item api\.env.example api\.env }

# 4. 同步 2026 赛季数据（Jolpica + OpenF1，约 4 分钟）
cd api
$env:DATABASE_URL = "postgres://postgres:<密码>@127.0.0.1:5432/formula1?sslmode=disable"
go run ./cmd/sync -season 2026 -openf1
cd ..

# 5. 启动 API + 前端
.\start.ps1
```

打开 http://localhost:5173 验证首页、赛历、赛果、积分榜。

常见故障：

| 现象 | 原因 | 处理 |
|---|---|---|
| 5432 连接被拒 | PostgreSQL 未启动 | 先跑 `D:\yan\postgres\scripts\pg-start.ps1` |
| API 接口 500 / 缺表 | 迁移未执行 | 按第 2 步重跑全部迁移 |
| `go run` 报缺少连接串 | 未设置 DATABASE_URL | 设置环境变量或 `api/.env` |
| 5173 打不开、8080 正常 | 前端未启动或端口被占 | 检查 5173 占用，或重启 `.\start.ps1` |
| 脚本提示「禁止运行」 | PowerShell 执行策略 | `powershell -ExecutionPolicy Bypass -File .\start.ps1` |
| 数据不更新 | 同步失败 | 看 `logs\sync-*.log` 与 `sync_log` 表 |

## 快速开始

### 1. 后端（demo 模式，无需数据库）

```powershell
cd api
go run ./cmd/server
```

不设置 `DATABASE_URL` 时自动使用内存示例数据（3 个分站、4 位车手、4 支车队），默认端口 `8080`。

验证：

```powershell
curl http://localhost:8080/healthz
curl http://localhost:8080/api/v1/seasons
curl http://localhost:8080/api/v1/seasons/2026/races
```

### 2. 前端

```powershell
cd web
npm install
npm run dev
```

打开 http://localhost:5173 ，Vite 会把 `/api` 代理到 `http://localhost:8080`。

## 使用真实数据库

本机已安装 PostgreSQL 18.7（EDB 绿色版）：

- 程序：`D:\yan\postgres\binaries`，数据：`D:\yan\postgres\data`，日志：`D:\yan\postgres\logs`
- 端口 `5432`，仅监听 `127.0.0.1`，本地 trust 免密；超级用户密码见 `D:\yan\postgres\postgres-password.txt`
- 库 `formula1` 已创建，迁移 `0001`～`0003` 已执行（重建数据库见「从零运行」）

```powershell
# 启动 / 停止 / 查看状态
D:\yan\postgres\scripts\pg-start.ps1
D:\yan\postgres\scripts\pg-stop.ps1
D:\yan\postgres\scripts\pg-status.ps1

# 带连接串启动（密码见 api/.env）
$env:DATABASE_URL="postgres://postgres:<密码>@127.0.0.1:5432/formula1?sslmode=disable"
go run ./cmd/server
```

`psql` 不在 PATH 时用完整路径：`D:\yan\postgres\binaries\bin\psql.exe`。

## 同步数据（Jolpica + OpenF1）

赛历、正赛/冲刺成绩、积分榜来自 [Jolpica-F1](https://github.com/jolpica/jolpica-f1)（Ergast 兼容 API）；一练/二练/三练、排位赛、冲刺排位成绩来自 [OpenF1](https://openf1.org/) 公开 API。同步命令在 `api/cmd/sync`。

```powershell
cd api

# 只看统计、不写库（用于检查网络与数据完整性）
go run ./cmd/sync -season 2026 -dry-run

# 写入 PostgreSQL（含 OpenF1 补全；先启动 D:\yan\postgres\scripts\pg-start.ps1）
$env:DATABASE_URL="postgres://postgres:<密码>@127.0.0.1:5432/formula1?sslmode=disable"
go run ./cmd/sync -season 2026 -openf1

# 只同步 Jolpica（赛历/正赛/冲刺/积分榜）
go run ./cmd/sync -season 2026

# 同步 2024 至今
go run ./cmd/sync -all

# 离线解析本地 JSON，不联网
go run ./cmd/sync -file testdata/races2026.json
```

- 同步内容：赛道、车队、车手、分站与各节时间（FP1–FP3、冲刺排位、冲刺、排位、正赛）、正赛/冲刺成绩、逐轮车手/车队积分榜。全部按主键 upsert，可重复执行。
- OpenF1 按「国家 + 比赛日」匹配 Jolpica 分站（允许 ±1 天时区误差）；未来还没开跑的节次会返回 404，自动跳过；每个节次先删后插，幂等。
- 限流：Jolpica 遇 HTTP 429 按 `Retry-After` 退避重试，最多 5 次。2026 赛季 Jolpica 约 51 次请求 30–60 秒；OpenF1 81 次请求（间隔 2 秒）约 3 分钟，补全 81 节、1757 条成绩。

## 定时同步（每日）

`scripts/sync-daily.ps1` 读取 `api/.env` 的连接串，执行 `go run ./cmd/sync -season <当年> -openf1`，输出追加到 `logs\sync-YYYY-MM-DD.log`。

```powershell
# 手动跑一次
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\sync-daily.ps1

# 注册 Windows 计划任务（每天 06:00，使用当前用户账户）
schtasks /Create /SC DAILY /TN "PitLane sync" /TR "powershell -NoProfile -ExecutionPolicy Bypass -File D:\yan\formula1\scripts\sync-daily.ps1" /ST 06:00
```

- 查看/删除任务：`schtasks /Query /TN "PitLane sync"`、`schtasks /Delete /TN "PitLane sync" /F`
- 同步全部按主键 upsert，同一天重跑两次不会重复插入；每次运行在 `sync_log` 表新增一行（`started_at` / `finished_at` / `rows_written` / `error`）
- 查询最近同步记录：

```powershell
$psql = 'D:\yan\postgres\binaries\bin\psql.exe'
& $psql -h 127.0.0.1 -U postgres -d formula1 -c "SELECT id, season, source, rows_written, error, finished_at FROM sync_log ORDER BY id DESC LIMIT 5;"
```

## API

| 方法 | 路径 |
|---|---|
| GET | `/api/v1/seasons` |
| GET | `/api/v1/seasons/{year}/races` |
| GET | `/api/v1/races/{year}/{round}` |
| GET | `/api/v1/races/{year}/{round}/results?session=race\|qualifying\|sprint\|sprint_qualifying\|fp1\|fp2\|fp3` |
| GET | `/api/v1/standings/drivers?season=2026` |
| GET | `/api/v1/standings/constructors?season=2026` |
| GET | `/api/v1/drivers?season=2026` / `/api/v1/drivers/{id}` |
| GET | `/api/v1/constructors?season=2026` / `/api/v1/constructors/{id}` |
| GET | `/healthz` |

响应格式：`{ "data": ..., "meta": { "updatedAt": "..." } }`。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `DATABASE_URL` | 空 | 空则 demo 模式（内存数据） |
| `PORT` | `8080` | 后端端口 |
| `CORS_ORIGINS` | `http://localhost:5173` | 允许的前端域名，逗号分隔 |
| `VITE_API_BASE` | `/api` | 前端 API 前缀 |
| `VITE_PROXY_TARGET` | `http://localhost:8080` | Vite 开发代理目标 |

## 已完成 / 未完成

已完成：

- `docs/PRD.md`：完整需求文档（去观赛指南、个人项目定位、前后端分离 + Go 后端）
- `api/`：可编译、可运行的 Go 服务，demo 模式有示例数据，健康检查与全部只读接口可用
- `api/cmd/sync`：Jolpica 同步（`-season`、`-all`、`-dry-run`、`-file`）+ OpenF1 补全（`-openf1`）
- `web/`：React 路由与 9 个页面，`tsc --noEmit` 与 `vite build` 通过
- 后端单元测试：分页、成绩/冲刺成绩字段、节次时间还原、OpenF1 解析/匹配（`go test ./...` 通过）
- 本机 PostgreSQL 18.7 安装于 `D:\yan\postgres`（含启停脚本与密码文件）；2026 赛季已入库：23 站、115 节次、616 条正赛/冲刺成绩、81 节 1757 条练习赛/排位/冲刺排位成绩、25 轮积分榜
- 成绩页展示个人最快圈「圈速」列；正赛/冲刺另加「时间 / 差距」列（冠军显示总耗时，其余显示与冠军差距，被套圈显示 +N 圈）
- 车手官方头像 + 车队图标：车手列表/详情、赛果表、领奖台均有头像；车队列表/详情/赛果表有图标（图源为 F1 官网媒体 CDN，无官方图的车手退化为姓名首字）
- 赛果页 tab 按该站实际节次动态显示：没有冲刺赛/冲刺排位赛的分站不会出现对应 tab
- 全站汉化：分站、赛道、车手、车队、国籍、成绩状态、节次名；Results 页支持正赛/排位/冲刺/冲刺排位/一练/二练/三练 7 个 tab
- 本地部署验证：Postgres → 迁移 → sync → API → Web 全链路按 README 可复现；`start.ps1` / `stop.ps1` 一键启停
- CI：`.github/workflows/ci.yml`（api：`go vet ./...` + `go test ./...`；web：`npm ci` + `tsc --noEmit` + `vite build`）
- `sync_log`：迁移 `0003_sync_log.sql`，`cmd/sync` 每赛季写入一行（开始插入、结束回填 `rows_written` / `error`）
- 每日定时同步：`scripts/sync-daily.ps1`（日志写 `logs\sync-YYYY-MM-DD.log`），README 含 `schtasks` 注册方法
- P1 动线：导航新增「赛果」并默认定位最近完赛站；赛道时区（迁移 `0004_add_circuit_timezone.sql`），分站详情与首页 Hero 双时区（赛道当地 + 本地）；页脚显示「数据更新于 X 分钟前」，超 24 小时转警示色（`/api/v1/meta` 取最近一次成功同步时间）；首页赛历从下一站开始横向滚动；404 页与接口失败重试按钮

未完成：

- GitHub Actions cron 每日同步（当前用本机计划任务）
- 成绩表暂未展示每节最快圈的历史明细（`time_ms` / `best_lap_ms` 已入库，可按需加）
- 赛道详情页、加日历（.ics）、深色模式、Dockerfile、自动化测试

## 数据来源

[Jolpica-F1](https://github.com/jolpica/jolpica-f1)（Ergast 兼容）、[OpenF1](https://openf1.org/)。均为非官方来源。本站为个人项目，不保证数据准确性与时效性。
