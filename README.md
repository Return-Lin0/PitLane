# PitLane · F1 中文数据站

> 中文车迷的 F1 赛事助手：赛前看发车时间，赛后 30 秒看懂发生了什么，平时看清积分差距。
>
> *A Chinese-language F1 companion for race schedules, results and standings.*

[简体中文](#简体中文) · [English](#english)

---

## 简体中文

### 简介

PitLane 是一个面向中文 F1 车迷的数据站：汇总赛历、赛果、积分榜、车手/车队/赛道档案，支持站内对比、分享卡片和日历导出。项目为个人作品，非 F1 官方产品。

### 主要功能

- **首页 Paddock**：下一站信息与倒计时、双时区时间、2D 赛道图、最近赛果、积分领先者与赛季进度。
- **赛历与赛道**：赛历列表 / 月历视图；分站详情展示当地时间与本地时间节次；赛道档案包含轮廓（Sector / DRS / 纯净模式）、基础数据、2026 分站与历届冠军（2000–2026）。
- **赛果**：按场次查看正赛、排位、冲刺赛、冲刺排位与练习赛成绩，支持 Q1/Q2/Q3 分段与练习赛最快圈。
- **积分榜**：车手 / 车队积分榜，支持搜索、排序、关注置顶与“仅看关注”。
- **车手与车队**：赛季数据、详情档案、最近比赛结果与关注状态（保存在本地浏览器）。
- **站内对比**：车手（9 项指标）/ 车队（6 项指标）对比，附最近 5 场积分柱图，支持 URL 分享；默认不预选。
- **分享与导出**：赛果正赛 P1–P3、车手积分榜 Top 5 生成 1200×630 PNG 分享图（浏览器本地 Canvas 生成）；赛历、首页和分站页导出 `.ics` 日历文件（全季 / 未来 3 站 / 本站，正赛 + 排位）。
- **数据更新**：API 启动后自动检查最近同步时间，超过阈值时后台同步当前赛季；前端轮询 `/api/v1/meta` 并自动刷新数据。
- **体验**：全站深色「转播」视觉、响应式布局、键盘可操作弹层与可访问性细节、Anime.js 动效，并尊重 `prefers-reduced-motion`。

### 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 19 · TypeScript 5.7 · Vite 6 · Tailwind CSS 4 · React Router 7 · TanStack Query 5 · date-fns / date-fns-tz · Anime.js 4 |
| 前端测试 | Vitest 3 · React Testing Library · MSW 2 · Playwright 1.66（Chromium，桌面 + 移动视口） |
| 后端 | Go 1.26 · net/http · pgx/v5 · REST `/api/v1/*` |
| 数据库 | PostgreSQL 18 |
| 数据来源 | [Jolpica](https://github.com/jolpica/jolpica-f1)（赛历 / 成绩 / 积分榜 / 历史）、[OpenF1](https://openf1.org/)（练习 / 排位数据）、F1 官方 CDN（车手头像与车队标识） |

### 仓库结构

```text
.
├─ api/                 # Go 后端：cmd/server、cmd/sync、internal、migrations
├─ web/                 # React 前端：src、e2e（Playwright）、public
├─ scripts/             # 每日同步脚本（PowerShell）
├─ .github/workflows/   # CI：api、web、web-e2e
└─ README.md
```

### 快速开始

环境要求：Go 1.26+、Node.js 20+（CI 使用 22）、PostgreSQL 18。

1. **准备数据库与 API**

```bash
cd api
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
# 编辑 .env，填写 DATABASE_URL（例如 postgres://postgres:postgres@localhost:5432/formula1?sslmode=disable）
```

创建数据库 `formula1` 后，按编号顺序执行 `api/migrations/` 中的 SQL（`0001`–`0006`）。

```bash
go run ./cmd/server
```

API 默认监听 `http://localhost:8080`，健康检查为 `GET /healthz`。`.env` 中的 `DATABASE_URL` 留空时，API 可使用内存中的示例数据以 demo 模式启动。

2. **启动前端**

```bash
cd web
npm ci
npm run dev
```

打开 `http://localhost:5173`。

3. **同步数据**（数据库模式需要）

```bash
cd api
go run ./cmd/sync -season 2026 -openf1   # 当前赛季：赛历 / 成绩 / 积分榜 + 练习 / 排位
go run ./cmd/sync -history -from 2019    # 赛道历届冠军（Jolpica 有请求限流）
```

API 内置自动同步默认开启：启动时检查最近成功同步时间，超过 `AUTO_SYNC_INTERVAL`（默认 `24h`）或无同步记录时，在后台同步当前赛季；之后每 10 分钟检查一次。可通过环境变量调整：

| 环境变量 | 默认值 | 说明 |
|---|---|---|
| `DATABASE_URL` | — | PostgreSQL 连接串；留空使用内存 demo 模式 |
| `PORT` | `8080` | API 监听端口 |
| `CORS_ORIGINS` | `http://localhost:5173` | 允许的前端来源 |
| `AUTO_SYNC` | `1` | 设为 `0` 关闭后台自动同步 |
| `AUTO_SYNC_INTERVAL` | `24h` | 数据过期阈值 |
| `AUTO_SYNC_OPENF1` | `1` | 设为 `0` 时仅同步 Jolpica |

也可以使用每日脚本 `scripts/sync-daily.ps1`（需 API 目录下存在 `.env`），日志写入 `logs/`。

### 测试与检查

```bash
# API
cd api
go vet ./...
go test ./...

# 前端
cd web
npm run test:unit          # Vitest + RTL + MSW
npm run typecheck
npm run build
npx playwright install chromium   # 首次运行 E2E 前
npm run test:e2e           # Playwright：桌面 1440×1000 + 移动 375×812
```

CI 配置在 `.github/workflows/ci.yml`：`api`（go vet/test）、`web`（unit/typecheck/build）和 `web-e2e`（Playwright）三个 job。

### API 概览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/healthz` | 健康检查 |
| GET | `/api/v1/meta` | 数据更新时间与元信息 |
| GET | `/api/v1/seasons` | 可用赛季 |
| GET | `/api/v1/seasons/{year}/races` | 赛季赛历 |
| GET | `/api/v1/races/{year}/{round}` | 分站详情 |
| GET | `/api/v1/races/{year}/{round}/results` | 分站成绩（`session` 选择节次） |
| GET | `/api/v1/standings/drivers` | 车手积分榜 |
| GET | `/api/v1/standings/constructors` | 车队积分榜 |
| GET | `/api/v1/drivers`、`/api/v1/drivers/{id}` | 车手列表 / 详情 |
| GET | `/api/v1/constructors`、`/api/v1/constructors/{id}` | 车队列表 / 详情 |
| GET | `/api/v1/circuits/{id}/history` | 赛道历届冠军 |
| GET | `/api/v1/compare/drivers`、`/api/v1/compare/teams` | 车手 / 车队对比 |

完整参数与返回结构可参考 `api/internal/httpapi/` 与 `web/src/lib/api.ts`。

### 免责声明

数据来自 Jolpica/Ergast、OpenF1 等公开非官方数据源，本项目为个人作品，不保证数据的准确性与时效性。F1、车队名称、车手头像及相关标识归其权利人所有。当前项目为本地开发形态，尚无正式线上部署。

---

## English

### Overview

PitLane is a Chinese-language F1 data companion: schedules, race results, standings, driver / team / circuit profiles, head-to-head comparisons, shareable result cards and calendar export. It is a personal project and is not affiliated with Formula 1.

### Features

- **Paddock home**: next race countdown, dual-timezone times, 2D circuit map, latest result, championship leaders and season progress.
- **Calendar & circuits**: list and monthly calendar views; race details with local and venue-local session times; circuit profiles with track outline (Sector / DRS / clean modes), circuit facts, 2026 host race and past winners (2000–2026).
- **Results**: race, qualifying, sprint, sprint qualifying and practice sessions, with Q1/Q2/Q3 splits and practice fastest laps.
- **Standings**: driver and constructor tables with search, sorting, pinned favourites and “followed only” filtering.
- **Drivers & teams**: season statistics, profiles, recent results and favourites stored in the browser.
- **Comparison**: driver (9 metrics) and team (6 metrics) comparisons with a recent-five-round points chart and shareable URLs; nothing is pre-selected by default.
- **Sharing & export**: 1200×630 PNG share cards for race podiums and the top five drivers (generated locally with Canvas); `.ics` calendar export from the calendar, home and race pages (full season / next 3 races / current race, race + qualifying).
- **Data freshness**: the API checks the latest successful sync on startup and syncs the current season in the background when data is stale; the web app polls `/api/v1/meta` and refreshes automatically.
- **Experience**: dark broadcast-style design, responsive layout, keyboard-accessible dialogs, Anime.js motion and `prefers-reduced-motion` support.

### Tech Stack

| Layer | Stack |
|---|---|
| Frontend | React 19 · TypeScript 5.7 · Vite 6 · Tailwind CSS 4 · React Router 7 · TanStack Query 5 · date-fns / date-fns-tz · Anime.js 4 |
| Frontend testing | Vitest 3 · React Testing Library · MSW 2 · Playwright 1.66 (Chromium, desktop + mobile viewports) |
| Backend | Go 1.26 · net/http · pgx/v5 · REST `/api/v1/*` |
| Database | PostgreSQL 18 |
| Data sources | [Jolpica](https://github.com/jolpica/jolpica-f1) (schedule / results / standings / history), [OpenF1](https://openf1.org/) (practice / qualifying data), Formula 1 official CDN (driver headshots and team marks) |

### Repository Layout

```text
.
├─ api/                 # Go API: cmd/server, cmd/sync, internal, migrations
├─ web/                 # React app: src, e2e (Playwright), public
├─ scripts/             # Daily sync script (PowerShell)
├─ .github/workflows/   # CI: api, web, web-e2e
└─ README.md
```

### Getting Started

Requirements: Go 1.26+, Node.js 20+ (CI uses 22), PostgreSQL 18.

1. **Database and API**

```bash
cd api
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
# Set DATABASE_URL, e.g. postgres://postgres:postgres@localhost:5432/formula1?sslmode=disable
```

Create the `formula1` database, then run the SQL files in `api/migrations/` in numeric order (`0001`–`0006`).

```bash
go run ./cmd/server
```

The API listens on `http://localhost:8080` by default; `GET /healthz` is the health endpoint. Leave `DATABASE_URL` empty to run the API in demo mode with in-memory sample data.

2. **Web app**

```bash
cd web
npm ci
npm run dev
```

Open `http://localhost:5173`.

3. **Sync data** (database mode)

```bash
cd api
go run ./cmd/sync -season 2026 -openf1   # current season: schedule / results / standings + practice / qualifying
go run ./cmd/sync -history -from 2019    # past circuit winners (Jolpica rate limits apply)
```

Auto-sync is enabled by default: on startup the API checks the last successful sync and, if data is older than `AUTO_SYNC_INTERVAL` (default `24h`) or no sync exists, syncs the current season in the background; it then checks every 10 minutes. Environment variables:

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | — | PostgreSQL connection string; empty runs the in-memory demo mode |
| `PORT` | `8080` | API port |
| `CORS_ORIGINS` | `http://localhost:5173` | Allowed frontend origin |
| `AUTO_SYNC` | `1` | `0` disables background auto-sync |
| `AUTO_SYNC_INTERVAL` | `24h` | Freshness threshold |
| `AUTO_SYNC_OPENF1` | `1` | `0` syncs Jolpica only |

For scheduled daily sync, use `scripts/sync-daily.ps1` (requires `.env` in `api/`); logs are written to `logs/`.

### Tests & Checks

```bash
# API
cd api
go vet ./...
go test ./...

# Web
cd web
npm run test:unit          # Vitest + RTL + MSW
npm run typecheck
npm run build
npx playwright install chromium   # first time only
npm run test:e2e           # Playwright: desktop 1440×1000 + mobile 375×812
```

CI (`.github/workflows/ci.yml`) runs three jobs: `api` (go vet/test), `web` (unit/typecheck/build) and `web-e2e` (Playwright).

### API Overview

| Method | Path | Description |
|---|---|---|
| GET | `/healthz` | Health check |
| GET | `/api/v1/meta` | Data freshness and metadata |
| GET | `/api/v1/seasons` | Available seasons |
| GET | `/api/v1/seasons/{year}/races` | Season calendar |
| GET | `/api/v1/races/{year}/{round}` | Race details |
| GET | `/api/v1/races/{year}/{round}/results` | Session results (`session` selects the session) |
| GET | `/api/v1/standings/drivers` | Driver standings |
| GET | `/api/v1/standings/constructors` | Constructor standings |
| GET | `/api/v1/drivers`, `/api/v1/drivers/{id}` | Driver list / profile |
| GET | `/api/v1/constructors`, `/api/v1/constructors/{id}` | Team list / profile |
| GET | `/api/v1/circuits/{id}/history` | Circuit past winners |
| GET | `/api/v1/compare/drivers`, `/api/v1/compare/teams` | Driver / team comparison |

See `api/internal/httpapi/` and `web/src/lib/api.ts` for parameters and response shapes.

### Disclaimer

Data comes from public, unofficial sources such as Jolpica/Ergast and OpenF1. This is a personal project and does not guarantee accuracy or timeliness. Formula 1, team names, driver headshots and related marks belong to their respective owners. The project is currently developed and run locally; there is no production deployment yet.
