# 开发进展记录（DEV-LOG）

> 项目：F1 中文数据站（PitLane）· 个人项目
> 仓库：`D:\yan\formula1` · 远端 `github.com/Return-Lin0/PitLane`
> 维护约定：**之后每一次开发改动，都在本文档末尾追加一条记录**（日期、目标、改动文件、验证结果、遗留），供项目经理追踪。

---

## 0. 项目概览

| 项 | 内容 |
|---|---|
| 定位 | 中文 F1 赛事数据站：赛历、分站详情、赛果、积分榜、车手/车队、首页赛道地图 |
| 技术栈 | 前端 React 19 + TypeScript + Vite 6 + Tailwind v4 + React Router 7 + TanStack Query 5；后端 Go 1.26（net/http + pgx/v5）；数据库 PostgreSQL 18.7（D:\yan\postgres 绿色版） |
| 数据源 | Jolpica（赛历/正赛/冲刺/积分榜）、OpenF1（练习赛/排位/冲刺排位）、F1 官网 CDN（车手头像/车队图标） |
| 部署形态 | 前后端分离：`web/` SPA + `api/` REST（`/api/v1/*`）+ 本地 PostgreSQL |

目录结构：

```
api/    Go 后端（cmd/server、cmd/sync、internal/{config,model,store,httpapi,ingest,jolpica,openf1}、migrations）
web/    React 前端（src/{pages,components,lib,data}）
docs/   PRD、开发 prompt、本文档
scripts/ 每日同步脚本
tools/   （2D 改造后已删除）
```

---

## 1. 阶段一：需求与骨架（2026-11-30 ~ 12-02）

**目标**：确定范围、写 PRD、搭前后端骨架、本地跑通。

**改动**

- `docs/PRD.md`（v0.1 → v1.0）：定位「中文 F1 赛事数据库」，明确非目标（观赛指南、Live Timing、用户系统、i18n、App、商业化）；站点地图、P0 需求 FR-01~FR-10、P1 需求 FR-11~FR-15、数据模型、API 设计、技术选型、里程碑、风险。
- `api/`：`cmd/server`（配置加载→DATABASE_URL 为空时 demo 内存模式→优雅关闭）、`internal/config`、`internal/model`、`internal/store`（接口 + Memory 演示数据 + Postgres 实现）、`internal/httpapi`（路由 + 中间件 + 10 个只读 handler）、`migrations/0001_init.sql`（9 张表 + 索引 + seasons 占位）。
- `web/`：React 19 + Vite 6 + Tailwind v4 骨架；9 个页面（首页、赛历、分站详情、赛果、积分榜、车手、车队等）；`lib/{api,types,format}.ts`；代理 `/api` → 8080。
- 根目录：`start.ps1` / `stop.ps1`（一键启停 PG + API + 前端）、`.gitignore`、`README.md`。
- 基础设施：PostgreSQL 18.7 zip 绿色版安装到 `D:\yan\postgres`，trust 免密，密码存 `postgres-password.txt`；建库 `formula1`，执行迁移。

**验证**：`go build/vet` 通过；demo 模式 API 冒烟（seasons/races/standings 200）；`tsc` 通过；Edge headless 截图验证 6 个页面。

**提交**：`1609ba8` Initial commit、`a80d0f4` v1.0。

---

## 2. 阶段二：数据补全与汉化（2026-12-01 ~ 12-02）

**目标**：接入真实数据源，补齐练习赛/排位/冲刺排位、圈速，全站中文。

**改动**

- 数据同步：新增 `internal/jolpica/client.go`（重试/限流/分页）、`internal/ingest/ingest.go`（Fetch→Write 单事务幂等 upsert）、`cmd/sync/main.go`（`-season/-all/-dry-run/-file`）。
  - 踩坑：Jolpica 冲刺成绩字段是 `SprintResults`、冲刺排位是 `SprintQualifying`（2021–22 为 `SprintShootout`）；限流 429 需 500ms 节流 + 退避重试。
- OpenF1 集成：`internal/openf1/client.go`（sessions/session_result、flexInt 容错、404 跳过）、`internal/ingest/openf1.go`（meeting 匹配 ±1 天、按节次删除重写、driver number 映射）。
  - 踩坑：position 可能是字符串 "RT"；Las Vegas 当地日期与 Jolpica 差 1 天；未来站 404。
- 圈速：`migrations/0002_add_best_lap.sql`（results.best_lap_ms）；Jolpica `FastestLap.Time` 只有字符串、无 millis，新增 `ParseLapTime`；OpenF1 用 time_ms。
- 前端汉化：`lib/format.ts` 增加车手/车队/赛道/分站/国籍/国家/状态中文映射；Results 页 7 个 tab（按该站实际节次动态显示）。
- 头像与图标：`lib/images.ts`（F1 媒体 CDN 映射 22 名车手 + 11 队 logo）、`components/Identity.tsx`（首字占位降级）。
- 成绩表：圈速列、正赛/冲刺「时间 / 差距」（冠军总耗时、其余 +gap、套圈 +N 圈）。

**验证**：2026 数据入库（23 站、115 节、2373 条成绩）；`go test ./...`、`tsc`、`vite build` 通过；截图验证各页。

---

## 3. 阶段三：P0 收尾（2026-12-03）

**目标**：部署链路自检、CI、同步可观测、每日同步脚本。

**改动**

- `.github/workflows/ci.yml`：api（go vet + go test）、web（npm ci + tsc + build）。
- `migrations/0003_sync_log.sql` + `internal/ingest/synclog.go`：每轮同步写 `sync_log`（started_at/finished_at/season/source/rows_written/error）。
- `cmd/sync/main.go` 重构：`runSeason` 包 sync_log，成功/失败都回填。
- `scripts/sync-daily.ps1`：读 `api/.env`、跑当日同步、日志写 `logs/sync-YYYY-MM-DD.log`；README 增加「从零运行」「定时同步」。

**验证**：sync_log 3 条记录正确；同日连跑两次行数不变（幂等）；CI 配置本地等价命令全绿。

**提交**：`4e01475` docs、`bd9d299` CI、`5a61278` sync_log。

---

## 4. 阶段四：P1 动线（2026-12-03）

**目标**：补齐赛果入口、双时区、数据新鲜度、剩余赛历、空态统一。

**改动**

- 后端：`migrations/0004_add_circuit_timezone.sql`（circuits.timezone + 23 站回填）；`GET /api/v1/meta`（最新成功同步时间）；`/seasons/{year}/races` 补 sessions（含 startsAt）。
- 前端：
  - F-01 `/results` 无参数时默认最近完赛站，URL 可分享；
  - F-02 分站详情双时区列（赛道当地时间 + 我的时间）、首页 Hero 双时区；
  - F-03 页尾「数据更新于 X 分钟前」，超 24h 警示；
  - F-06 首页赛历从下一站开始横向滚动；
  - F-09 统一 404 页、ErrorBox 重试按钮。

**验证**：`/results` 默认落 R22；R1 显示 `GMT+11`；375px 无溢出；断 API 时错误态可重试。

**提交**：`472868c`、`8f1632d`。

---

## 5. 阶段五：3D 赛道首页（2026-12-04，已废弃）

**目标**：首页 hero 3D 赛道地图。

**结果**：完成 three.js 版本（`TrackScene`/`TrackMap3D`/`TrackLayouts` 等），提交 `aa24840`。但视觉与转播差距大、Sector 发光带三角面缺陷、只有 3 站数据，**已整体删除**，被阶段六的 2D SVG 方案替代。

---

## 6. 阶段六：2D 赛道图重构（2026-12-08，未提交）

**目标**：按 `docs/frontend-2d-redesign-prompt.md` 把 3D 换成 2D SVG，补全所有赛道，全站统一深色。

**改动**

- 删除 3D：`TrackMap3D`/`TrackMapScene`/`TrackScene`/`TrackMapFallback`/`trackTheme`、`web/src/data/`、`tools/`、`docs/track-data.md`；`package.json` 移除 three 三件套；`tsconfig` 回退 `resolveJsonModule`。
- 补赛道：`lib/trackLayouts.ts` 由 23 条补到 25 条（新增 bahrain、jeddah，数据来自 bacinger/f1-circuits GeoJSON，MIT），新增 `DRS_BY_CIRCUIT`（蒙扎/巴库/吉达/阿布扎比）与长度表。
- 新增 `components/home/TrackMap2D.tsx`：原生 SVG，clean/sector/drs 三模式（Sector 三色、DRS 绿带 + 检测线、起点线、入场描边动画）。
- 重写 `Home.tsx`（初版）与全站深色 token：`index.css` 增加 bg/surface/line/ink/muted；`Layout.tsx` 深色导航；12 个页面样式批量替换；404/空态深色。
- 修复：Results 页缺 ErrorBox 导致白屏；`trackLayouts.ts` 注释过期。

**验证**：23/23 站轮廓覆盖（实际 2026 共 23 站，layouts 25 条）；1440/768/375 无横向溢出（CDP 实测 scrollWidth）；三模式截图；全站深色逐页截图；reduced-motion 无动画。

---

## 7. 阶段七：Paddock 首页（2026-12-08，未提交）

**目标**：按 `docs/home-paddock-prompt.md` 落地「方案 A 骨架 + 方案 C 排版」，提升官方 live 感。

**改动**

- `Home.tsx` 重写：100svh 满屏 hero（左 HUD / 中地图 / 右模式+Top5）、底部细线 meta 条、倒计时按 DAYS/HRS/MIN/SEC 分块；下方最近赛果/赛历改细排版。
- `TrackMap2D.tsx`：沿路径新增 5 个切向方向箭头。
- `index.css`：引入 Space Grotesk（英文数字）+ Noto Sans SC（中文），新增 `--font-sans`/`--font-display`、`.kicker`/`.hairline`。
- `Layout.tsx`：首页 header 透明覆盖 + 滚动 >80px 变色（内页保持原样），首页 main 去 padding。
- 修复：hero 高度精确 100svh（桌面）/移动端 min-h 滚动；移动端地图与 HUD 重叠；标题折行；Top5 截断。
- 时间显示：hero 日期行改为**本地时间**（`12月06日 21:00 GMT+8`）；修复「已结束 1 天」恒为 1 的 bug（绝对差取反被 clamp）。

**验证**：`tsc`、`vite build` 通过（412.94 kB / gzip 133.75 kB）；1440×900 首屏 hero 恰好 900、meta 条可见；375×812 无溢出、Top5 完整；`?mode=drs` 直入；内页 header 仍 static；CDP 控制台无报错。

---

## 8. 当前状态（2026-12-08）

| 项 | 状态 |
|---|---|
| 服务 | PostgreSQL 5432、API 8080、前端 5173 均在运行（`start.ps1` / `stop.ps1`） |
| 数据库 | 2026 赛季：23 站、115 节、2373 条成绩；积分榜 325/66；`race_history` 370 条（2000–2019） |
| 提交状态 | 2D 重构 + Paddock 首页已提交 `45325d0`（26 个文件，含 3 个 3D 文件删除、2 个新增），已推送 `origin/main` |
| 文档 | `docs/PRD.md`、`docs/frontend-2d-redesign-prompt.md`、`docs/home-paddock-prompt.md`、本文档 |

**运行方式**

```powershell
# 启动（PG + API + 前端）
D:\yan\formula1\start.ps1
# 停止
D:\yan\formula1\stop.ps1
# 手动同步 2026 数据（Jolpica + OpenF1）
cd api; go run ./cmd/sync -season 2026 -openf1
```

---

## 9. 已知遗留 / 待办

| 优先级 | 事项 | 说明 |
|---|---|---|
| 高 | 2020–2026 历届冠军未入库 | 阶段八第二轮进行中；Jolpica 限流，恢复后执行 `go run ./cmd/sync -history -from 2019`（节流 1.2s）补齐 |
| 中 | 多赛季支持 | 数据库仅同步 2026；2024/2025 为占位，切赛季为空 |
| 中 | 赛道静态数据 | CORNERS、单圈纪录、长度部分缺失（不编造，显示 —） |
| 中 | 分段圈速 | Q1/Q2/Q3 明细、练习赛单圈最快圈未接入 |
| 中 | CI 远端验证 | 工作流未在 GitHub Actions 实际跑过 |
| 低 | 前端测试 | 仅 `pickNearestRace` 有纯函数用例，无 E2E |
| 低 | 字体外部依赖 | Space Grotesk / Noto Sans SC 走 Google Fonts，离线回退系统字体 |
| 低 | 部署 | 无 Dockerfile / 线上部署方案 |

---

## 10. 变更记录规则

1. 每次开发（无论大小）完成后，在文末追加一条：

```
### YYYY-MM-DD · 标题
- 目标：
- 改动文件：
- 验证：
- 遗留：
```

2. 若改动影响「当前状态」「遗留清单」，同步更新第 8、9 节。
3. 提交/推送状态也写入记录（是否已 commit、commit hash）。

---

### 2026-12-09 · 阶段八第二轮：赛道历届冠军（进行中）

- **目标**：`/circuits/:id` 接入「历届分站冠军」（2000–2026），替换占位「历史数据第二轮接入，敬请期待」。
- **改动文件**：
  - `api/migrations/0005_race_history.sql`：新增宽表 `race_history`（circuit_id/season/round/race_name/race_date/winner_driver_id/winner_name/winner_constructor_id/winner_team/pole_name/fastest_lap_name，主键 `circuit_id+season+round`，索引 `circuit_id+season desc`）
  - `api/internal/model/model.go`：新增 `CircuitHistoryEntry`
  - `api/internal/store/store.go`：接口新增 `CircuitHistory`
  - `api/internal/store/postgres.go`：按赛道查历史、赛季倒序
  - `api/internal/store/memory.go`：返回空切片
  - `api/internal/httpapi/handlers.go`：`GET /api/v1/circuits/{id}/history`（未知 id 返回空数组 200，前端好处理）
  - `api/internal/httpapi/router.go`：注册路由
  - `api/internal/ingest/history.go`：新增 `SyncHistory`——Races 取赛历 → 正赛 results 取冠军 → qualifying 取杆位 → `FastestLap.Rank=1` 取最快圈；单站失败记录并跳过；`ON CONFLICT` 幂等；缺失字段留空
  - `api/cmd/sync/main.go`：新增 `-history`、`-from`（默认 2000）；history 分支节流 1.2s；`sync_log` 记 `jolpica-history`
  - `web/src/lib/types.ts`：新增 `CircuitHistoryEntry`
  - `web/src/lib/api.ts`：新增 `circuitHistory(id)`
  - `web/src/pages/CircuitDetail.tsx`：右栏显示最近 3 届 + 底部全宽 6 列表格（桌面）/卡片（窄屏）；冠军显示中文名（有映射时）+ 英文小字；杆位/最快圈缺失显示 `—`；空态与错误重试
- **验证**：
  - 迁移已执行，`\d race_history` 结构正确
  - `go build ./...`、`go vet ./...`、`npm run typecheck` 通过
  - 2026 现有 `races`/`results` 未改动
  - `GET /api/v1/circuits/silverstone/history` 返回 200
  - `go run ./cmd/sync -history -from 2000`：写入 370 条（2000–2019）；2000–2018 完整，杆位/最快圈填充率 100%
- **遗留**：
  - 2020–2026 未入库：Jolpica 触发分钟级限流（429，短暂 403），已把 history 节流调到 1.2s，恢复后执行 `go run ./cmd/sync -history -from 2019` 补齐（需联网 + 完整权限审批）
  - 前端 1440/375 截图、抽样核对（2000/2010/2026）、`go test ./...`、`npm run build` 未做
  - 未 commit

---

### 2026-12-08 · 提交 2D 重构与 Paddock 首页

- 目标：把阶段六/七成果提交并推送到远端
- 改动文件：26 个（2D TrackMap2D 新增、3D 三件删除、Home/Layout/index.css 重写、全站深色、3 份文档）
- 验证：`npm run typecheck`、`npm run build` 通过；1440/768/375 截图与 CDP 控制台检查通过；内页路由不受影响
- 提交：`45325d0` feat(web): 2D track maps, dark theme and paddock home，已推送 `origin/main`
- 备注：本机 git 推送改用 `http.sslBackend=schannel`（Watt Toolkit 本地代理证书配置已失效）

---

### 2026-12-08 · 阶段八（第一轮）：赛道档案 2026

- 目标：按 `docs/circuits-prompt.md` 落地赛道档案第一轮（2026 赛季先行，历届冠军留第二轮）
- 改动文件：
  - 新增 `web/src/pages/Circuits.tsx`、`web/src/pages/CircuitDetail.tsx`
  - 修改 `web/src/App.tsx`（/circuits、/circuits/:id 两条路由）、`web/src/components/Layout.tsx`（导航新增"赛道"）
  - 修改 `web/src/components/home/TrackMap2D.tsx`：移除依赖 rAF 的描边入场动画（无 rAF 环境下主白线不显示），主路径改为纯色 stroke + strokeOpacity；Sector 三色 / DRS / 起点线采样保留
  - 新增 `docs/circuits-prompt.md`（阶段八开发指令）
- 验证：
  - `npm run typecheck`、`npm run build` 通过
  - 1440：/circuits 23 条赛道 3 列、/circuits/shanghai Sector 三色 + 起点线、clean 模式白线完整
  - 375：列表/详情均为单列（headless 最小窗口宽度导致截图右侧裁切，真机需复验）
- 遗留：历届冠军（第二轮，需 Jolpica 2025 及更早数据）；赛道 path 为 80 点折线，大图有轻微折角；未提交


