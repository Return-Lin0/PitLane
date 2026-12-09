# 阶段八第二轮 · 赛道档案：历届冠军数据

> 本文件是给开发会话/开发者的完整任务说明（prompt）。执行前请通读；执行中不要改需求；完成后按 `docs/DEV-LOG.md` 的规则追加记录。

## 0. 任务一句话

为 `/circuits/:id` 赛道详情页接上「历届分站冠军」：补齐 2000–2026 年历史数据（Jolpica 入库），新增只读 API，页面展示冠军/车队/杆位/最快圈，替换现在的「历史数据第二轮接入，敬请期待」占位。

## 1. 项目现状（2026-12-09）

- 仓库：`D:\yan\formula1`；后端 Go 1.26（`api/`），前端 React 19 + Vite 6（`web/`）。
- 数据库：本机 PostgreSQL 18.7（数据目录 `D:\yan\postgres`），库名 `formula1`，连接串在 `api/.env` 的 `DATABASE_URL`。
- 已上线：首页（Paddock 深色）、赛历、赛果、积分榜、车手、车队、赛道列表 `/circuits`、赛道详情 `/circuits/:id`（2026 分站入口已接，历届冠军是占位）。
- 库内数据：2026 赛季 23 站完整（`races`/`sessions`/`results`）；2024、2025 只在 `seasons` 占位，无数据。
- 关键代码：
  - `api/internal/jolpica/client.go`：`Races(ctx, season)`、`Results(ctx, season, round, kind)`、`Drivers`、`Constructors`，内置 500ms 节流、429 重试、自动分页。
  - `api/internal/ingest/ingest.go`：现有 `Fetch`/`Write`，2026 数据入库路径。
  - `api/cmd/sync/main.go`：`go run ./cmd/sync -season 2026 -openf1`；已有 `-all`（2024 至今）。
  - `api/migrations/0001_init.sql`：`races`/`results`/`circuits` 等表结构。
  - `web/src/pages/CircuitDetail.tsx`：右栏「历届冠军」当前是静态占位。
  - `web/src/lib/api.ts`、`web/src/lib/types.ts`：前端 API 封装与类型。

## 2. 需求

1. `GET /api/v1/circuits/{id}/history` 返回该赛道历届分站记录（按赛季倒序）。
2. `/circuits/:id` 的「历届冠军」表格展示：赛季、分站名、冠军车手（中文名 + 英文）、冠军车队、杆位、最快圈。
3. 覆盖 Jolpica 有数据的年份：**默认 2000–2026**（含 2026 已入库站，避免重复时以 `race_history` 为主，不依赖 `races`）。
4. 缺失字段（旧年份无杆位/最快圈）显示 `—`，不得编造。
5. 空数据/加载失败有明确空态与重试；375 宽不横向溢出。

## 3. 数据方案（已定，不要换方案）

**新增宽表 `race_history`**，不动 `races`/`results`，避免为旧年份全量建 `races` 行。

迁移文件 `api/migrations/0005_race_history.sql`：

```sql
CREATE TABLE IF NOT EXISTS race_history (
    circuit_id            TEXT NOT NULL,
    season                INTEGER NOT NULL,
    round                 INTEGER NOT NULL,
    race_name             TEXT NOT NULL,
    race_date             DATE NOT NULL,
    winner_driver_id      TEXT,
    winner_name           TEXT,
    winner_constructor_id TEXT,
    winner_team           TEXT,
    pole_name             TEXT,
    fastest_lap_name      TEXT,
    PRIMARY KEY (circuit_id, season, round)
);
CREATE INDEX IF NOT EXISTS idx_race_history_circuit ON race_history(circuit_id, season DESC);
```

说明：
- `circuit_id` 用 Jolpica `circuitId`；若库内 `circuits` 无该行，先插入最小行（`id/name/locality/country/url`，lat/lng 从 `Location` 解析，解析失败留空），再写历史；否则外键失败。
- 幂等：`ON CONFLICT (circuit_id, season, round) DO UPDATE`，重复跑不产生重复行。
- 2000 年前（1950–1999）不做，减少请求量与旧数据格式坑；如需扩展改 `-from` 参数即可。

## 4. 后端改动清单

### 4.1 同步命令扩展

`api/cmd/sync/main.go` 新增标志：

```
-history        拉取历届分站冠军（配合 -from，默认 2000）
-from int       历史起始年份，默认 2000
```

流程（`api/internal/ingest/history.go` 新建 `SyncHistory`）：
1. 对每个赛季 `client.Races(ctx, year)` 取分站（含 circuitId、raceName、date、round、Location）。
2. 每站 `client.Results(ctx, year, round, "results")` 取 `position == "1"` 的车手（缺 position 时取第一行），写入冠军。
3. 杆位：`Results(..., "qualifying")` 取 position 1 的车手名；失败不影响主流程（记 nil）。
4. 最快圈：从正赛结果里 `FastestLap.Rank == "1"` 的 Driver 取名；没有则 nil。
5. 每站 upsert 一行 `race_history`；打印每年写入条数。
6. `sync_log` 记录一次：`source = 'jolpica-history'`，`rows = 写入条数`。

注意：
- Jolpica 免费实例限流，保持现有 `Throttle=500ms`，不要并发爆炸；2000–2026 约 30–60 秒。
- 旧年份成绩可能没有 `Time`/`FastestLap`，只取名次与姓名，不解析圈速。
- 某站请求失败：记录年份+轮次日志，跳过该站继续，不要整批失败（`race_history` 可后补）。
- 命令必须可重复执行且结果一致（幂等）。

### 4.2 模型 / 存储 / 路由

- `api/internal/model/model.go` 增加：

```go
type CircuitHistoryEntry struct {
    Season          int    `json:"season"`
    Round           int    `json:"round"`
    Name            string `json:"name"`
    Date            string `json:"date"`
    WinnerDriverID  string `json:"winnerDriverId,omitempty"`
    WinnerName      string `json:"winnerName"`
    WinnerTeam      string `json:"winnerTeam,omitempty"`
    WinnerTeamID    string `json:"winnerTeamId,omitempty"`
    PoleName        string `json:"poleName,omitempty"`
    FastestLapName  string `json:"fastestLapName,omitempty"`
}
```

- `api/internal/store/store.go` 接口增加：

```go
CircuitHistory(ctx context.Context, circuitID string) ([]model.CircuitHistoryEntry, error)
```

- `postgres.go` 实现：`SELECT season, round, race_name, race_date, winner_driver_id, winner_name, winner_constructor_id, winner_team, pole_name, fastest_lap_name FROM race_history WHERE circuit_id = $1 ORDER BY season DESC, round DESC`，日期 `2006-01-02`。
- `memory.go` 返回空切片（不报错）。
- `httpapi/handlers.go` 增加 handler：`GET /api/v1/circuits/{id}/history`，`{data: [...], meta: {updatedAt}}`；无记录返回 `data: []` 且 200；未知赛道 id 也返回空数组（不 404，前端好处理）。
- `router.go` 注册路由。

## 5. 前端改动清单

- `web/src/lib/types.ts`：增加 `CircuitHistoryEntry`（字段同 JSON）。
- `web/src/lib/api.ts`：`circuitHistory: (id) => get<CircuitHistoryEntry[]>(`/circuits/${id}/history`)`。
- `web/src/pages/CircuitDetail.tsx`：
  - `useQuery(['circuit-history', id], () => api.circuitHistory(id))`。
  - 右栏「历届冠军」区改为表格（桌面 5 列，窄屏卡片堆叠）：赛季 / 分站名 / 冠军（中文名 + 英文小字）/ 车队 / 杆位 / 最快圈。分站名若该年 `races` 已入库可链接 `/races/:season/:round`；未入库则纯文本（不做坏链）。
  - 空态："暂无历史数据（2000 年起接入中）"；错误：ErrorBox + 重试。
  - 加载中骨架/淡入，不阻塞大图。
  - 保留 2026 分站入口与「正赛成绩」链接。
- `web/src/pages/Circuits.tsx`（可选，低优先）：列表卡片加"已举办 N 届"需要后端计数，本次不做；不加就不动。

## 6. 验证清单（必须逐条勾）

- [ ] `api/migrations/0005_race_history.sql` 已执行，`\d race_history` 结构正确
- [ ] `cd api && go run ./cmd/sync -history -from 2000` 成功，打印每赛季条数；重跑两次 `SELECT count(*) FROM race_history` 不变
- [ ] `go test ./...` 通过；`go vet ./...`（如已有则跑）
- [ ] `curl http://localhost:8080/api/v1/circuits/silverstone/history` 200 且含多条冠军；`/circuits/silverstone` 页面正常
- [ ] 2000、2010、2026 各抽 3 站核对冠军与 Jolpica 网页一致（抽样即可）
- [ ] 无数据赛道（如库内无记录）显示空态；断网显示错误+重试
- [ ] `cd web && npm run typecheck && npm run build` 通过
- [ ] 1440 与 375 截图：表格/卡片不溢出，其他页面不受影响
- [ ] `docs/DEV-LOG.md` 追加记录（目标/改动文件/验证/遗留/commit hash）

## 7. 约束（硬性）

- 不新增第三方依赖；不改 2026 现有 `races`/`results` 数据。
- 不编造杆位/最快圈数据；缺就 `—`。
- 不把历史数据抓取改成外部爬虫；只用现有 `jolpica` 客户端。
- 不 push 远端；只本地 commit（用户会统一验收后推送）。
- 不顺手重构其他页面、不改 PRD。

## 8. 交付顺序（建议）

1. 迁移 0005 + 模型/存储接口 + 路由（后端骨架，先返回空）。
2. `SyncHistory` + sync 命令 `-history/-from`；跑 2000–2026 入库。
3. 前端类型/API/详情页表格与空态。
4. typecheck/build/go test + 截图 + DEV-LOG。
5. 回报：改动文件、数据条数、抽样核对结果、遗留。

## 9. 预计工时

- 后端（迁移/模型/store/路由/sync）：约 1.5 天
- 前端（类型/API/表格/空态/响应式）：约 0.5 天
- 验证与记录：约 0.5 天
