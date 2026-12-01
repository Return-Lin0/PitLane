# F1 中文数据站 · 产品需求文档（PRD）

- 版本：v0.1
- 日期：2026-11-30
- 项目类型：个人业余项目（单人维护，无商业化，无 SLA）
- 架构：前后端分离（React SPA + Go REST API + PostgreSQL）

---

## 1. 项目概述

### 1.1 背景

中文车迷查 F1 信息有三个摩擦点：

1. 官方站 [formula1.com](https://www.formula1.com/) 数据最全，但全英文，且不按北京时间排布赛程；
2. 聚合站（Sofascore、Flashscore 等）数据可读，但 F1 只是其中一个品类，赛道/车队维度很浅；
3. 中文媒体以资讯为主，缺少结构化的赛历、赛果、积分查询。

### 1.2 定位

**一句话**：一个中文的 F1 赛事数据库——查赛历、看赛果、追积分、认车手车队，时间一律换算成用户本地时区。

### 1.3 目标用户

- 主要：中文 F1 车迷，赛前查「下一场几点开跑」，赛后查「这站发生了什么」。
- 次要：新入坑观众，需要认识车手/车队、看懂积分规则。

### 1.4 明确的非目标（本版本不做）

| 不做 | 原因 |
|---|---|
| 观赛指南（赛道地址、看台分区、交通住宿、票务、入场须知） | 个人项目无法持续维护实地信息，且内容易过期；后续如需再加，作为独立模块 |
| 实时遥测 / Live Timing | 需要付费或反爬，个人项目不碰；只提供官方 Live Timing 外链 |
| 用户系统（登录、收藏、评论） | 纯只读站，砍掉后无需鉴权与写接口 |
| 多语言 i18n | 只做中文，省一半工作量 |
| 移动 App / 小程序 | 响应式 Web 覆盖 |
| 商业化（广告、会员） | 个人项目 |

### 1.5 差异化

1. **中文 + 本地时区**：所有时间双显示（赛道当地时间 + 用户本地时间），这是中文站最缺的。
2. **赛前倒计时**：首页、分站页有明确的截止倒计时。
3. **干净的信息密度**：不堆资讯流，先给数据。
4. **数据可溯源**：每页标注数据来源与非官方声明。

---

## 2. 竞品与参考

| 参考对象 | 借鉴点 | 不借鉴 |
|---|---|---|
| [formula1.com](https://www.formula1.com/) | 一级导航 Schedule / Results / Standings / Teams / Drivers；赛事卡片用「Round + 国家 + 日期区间」 | 全英文、重资讯 |
| [Sofascore](https://www.sofascore.com/) | 「列表 → 单场详情」两级结构；详情页时间线 + 数据面板 | 覆盖项目太杂 |
| [jolpica-f1](https://github.com/jolpica/jolpica-f1) | Ergast 兼容 API，数据层首选，字段稳定 | — |
| [OpenF1](https://openf1.org/) | 练习赛/排位赛/冲刺排位成绩（M1 已接入，补 Jolpica 缺失的节次成绩） | 实时数据（P2） |
| GitHub 同类项目（f1-site-web / F1-Stats-FullStack 等） | 页面清单：赛历、车手、车队、积分榜四件套 | 代码为练手项目，无生产复用价值 |

---

## 3. 信息架构与站点地图

| 路由 | 页面 | 优先级 | 渲染方式 |
|---|---|---|---|
| `/` | 首页：下一站倒计时 + 最近赛果 + 积分榜 Top5 | P0 | CSR（数据来自 API） |
| `/races` | 赛历，按年切换 | P0 | CSR |
| `/races/:year/:round` | 分站详情：时间表、赛果入口 | P0 | CSR |
| `/results?year=&round=` | 赛果：正赛 / 排位 / 冲刺 / 冲刺排位 / 一练 / 二练 / 三练 | P0 | CSR |
| `/standings` | 积分榜：车手/车队 × 赛季 | P0 | CSR |
| `/drivers` | 车手列表 | P0 | CSR |
| `/drivers/:id` | 车手档案 + 赛季成绩 | P0 | CSR |
| `/teams` | 车队列表 | P0 | CSR |
| `/teams/:id` | 车队档案 + 赛季成绩 | P0 | CSR |
| `/circuits/:id` | 赛道基本信息（地图外链、长度、弯数、历史分站） | P1 | CSR |
| `/compare` | 车手/车队对比 | P2 | CSR |
| `/about` | 数据来源与免责声明 | P1 | 静态 |

**取舍**：不设 `/circuits` 列表页，赛道信息从分站页与车手页进入；P1 再做独立页。

---

## 4. 功能需求

### 4.1 P0（MVP 必须）

| 编号 | 功能 | 描述 | 验收标准 |
|---|---|---|---|
| FR-01 | 赛历列表 | 按赛季列出全部分站：轮次、大奖赛名、赛道、国家/城市、日期区间、状态（已结束/进行中/待开赛） | 切换 2024–2026 赛季无错；状态按当前时间正确判定；每行可点进分站详情 |
| FR-02 | 分站详情 | 该站全部节次（FP1–FP3、冲刺排位、冲刺、排位、正赛）的**当地时间 + 用户本地时间**、状态、倒计时；领奖台与成绩入口 | 时间换算误差 ≤1 分钟（含夏令时切换周）；无数据显示「暂无」不报错 |
| FR-03 | 赛果 | 正赛/排位/冲刺/冲刺排位/一练/二练/三练成绩表：名次、车手、车队、发车位（仅正赛/冲刺）、圈数、状态或退赛原因、最快圈 | 退赛行标记 DNF；未跑完显示 `+N Lap(s)`；空态有文案 |
| FR-04 | 积分榜 | 车手榜与车队榜，按赛季切换；显示名次、车手/车队、积分、胜场/领奖台 | 与 Jolpica 官方数据一致（抽样 1 赛季核对） |
| FR-05 | 车手库 | 车手列表（当前/历史赛季）与详情：号码、国籍、车队、生涯统计（参赛、胜场、领奖台、杆位、积分） | 详情页可跳到该车手当季成绩 |
| FR-06 | 车队库 | 车队列表与详情：国籍、当前车手、历史胜场、当季积分 | 车队详情可跳到车手页 |
| FR-07 | 下一站与倒计时 | 首页展示最近一场未开始分站，倒计时到最近一个节次开始；分站页各节次倒计时 | 倒计时每秒刷新；页面切后台回来时间正确 |
| FR-08 | 直播/观赛时间 | 分站页列出该站各节次的北京时间与官方直播渠道外链（静态配置） | 外链可点，标注「官方渠道」 |
| FR-09 | 数据同步 | Jolpica 拉取赛历/正赛/冲刺/积分榜，OpenF1 补全练习赛/排位赛/冲刺排位成绩（`cmd/sync -openf1`），赛果/积分自动更新 | 比赛结束后 2 小时内榜单更新 |
| FR-10 | 免责与来源 | 页脚标注数据来源、非官方、更新时间 | 每页可见 |

### 4.2 P1（MVP 后 2 周内）

| 编号 | 功能 | 说明 |
|---|---|---|
| FR-11 | 加日历 | 分站页导出 `.ics`（各节次事件），可导入系统日历 |
| FR-12 | 赛道详情 | 长度、弯数、单圈纪录、历届冠军、Google Maps 外链（仅信息，不做观赛指南） |
| FR-13 | 赛季对比 | 车手同赛季积分走势、车队积分走势（Recharts 折线） |
| FR-14 | 深色模式 | 跟随系统 + 手动切换 |
| FR-15 | 分享卡片 | 赛果/积分榜生成可复制文本或 OG 图 |

### 4.3 P2 / 明确不做

- 站内搜索（数据量小，先靠导航）
- 资讯流（转外链）
- 实时圈速、Live Timing（外链官方）
- 用户体系、观赛指南、票务

---

## 5. 页面规格

### 5.1 首页 `/`

模块顺序：

1. **下一站 Hero**：大奖赛名、赛道、城市、状态、距下一节次倒计时、「查看分站」按钮。
2. **最近赛果卡**：上一站前三名 + 最快圈 + 「完整成绩」入口。
3. **积分榜速览**：车手 Top 5、车队 Top 3，可切换。
4. **赛历横条**：当季剩余分站横向滚动。

状态：loading 用骨架屏；API 失败展示「数据加载失败，稍后重试」+ 重试按钮。

### 5.2 赛历 `/races`

- 顶部：赛季选择器（年份下拉）。
- 列表：每个分站一张卡片或一行，含轮次、国旗/国家、赛道名、日期区间、状态标签。
- 交互：点击进入 `/races/:year/:round`；已结束的在卡片上显示冠军车手。

### 5.3 分站详情 `/races/:year/:round`

- 头部：站名、轮次、赛道、日期、状态。
- 节次表：列 = 节次 / 当地日期时间 / 我的时间 / 状态 / 倒计时；未开始的节次高亮下一场。
- 领奖台 / 正赛结果摘要 + 「完整成绩」。
- 直播信息：官方渠道外链。
- 赛道信息卡（P1）：长度、弯数、圈数、单圈纪录。

### 5.4 赛果 `/results`

- Tab：正赛 / 排位 / 冲刺（无冲刺数据隐藏）。
- 表格列：Pos、No、Driver、Team、Grid、Laps、Time/Status、Pts、Fastest Lap。
- 行内点击跳车手页；表头可排序（名次、积分）。

### 5.5 积分榜 `/standings`

- Tab：车手 / 车队；赛季选择器。
- 车手榜列：Pos、Driver、Team、Wins、Podiums、Pts；行内迷你条形图表示积分占比。
- 车队榜列：Pos、Team、Wins、Pts。

### 5.6 车手 / 车队详情

- 头部：姓名/队名、号码、国籍、当前车队（或车手）、照片位（可先占位）。
- 当季：积分、名次、胜场、领奖台。
- 生涯：参赛、胜、杆、最快圈、积分。
- 最近成绩表。

---

## 6. 数据模型

PostgreSQL；DDL 见 `api/migrations/0001_init.sql`。

| 表 | 关键字段 | 说明 |
|---|---|---|
| `seasons` | year | 赛季 |
| `constructors` | id, name, nationality, url | 车队 |
| `drivers` | id, code, first_name, last_name, number, nationality, dob, url | 车手 |
| `circuits` | id, name, locality, country, lat, lng, url, length_km, corners | 赛道 |
| `races` | id, season, round, name, circuit_id, date, time, url | 分站 |
| `sessions` | id, race_id, kind(fp1..race), starts_at_utc, status | 节次时间，统一存 UTC |
| `results` | race_id, session_kind, driver_id, constructor_id, position, grid, laps, status, points, fastest_lap, time_ms | 成绩 |
| `driver_standings` | season, round, driver_id, position, points, wins | 积分榜快照（按 round） |
| `constructor_standings` | season, round, constructor_id, position, points, wins | 同上 |

约定：

- 时间戳一律 `timestamptz` 存 UTC，前端负责换算到用户时区。
- 主键沿用 Jolpica 的字符串 id（如 `max_verstappen`、`red_bull`），便于增量同步。
- 同步幂等：`INSERT ... ON CONFLICT DO UPDATE`。

---

## 7. API 设计

### 7.1 约定

- Base：`/api/v1`
- 响应包：`{ "data": ..., "meta": { "updatedAt": "..." } }`；错误：`{ "error": { "code": "...", "message": "..." } }`
- 只读接口，全部 `GET`；无鉴权。
- 缓存：`Cache-Control: public, max-age=60`（赛果/积分），静态资料 `max-age=3600`。

### 7.2 端点

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/seasons` | 有数据的赛季列表 |
| GET | `/seasons/:year/races` | 某赛季赛历（含 circuit 概要、状态） |
| GET | `/races/:year/:round` | 分站详情（节次、赛道、领奖台） |
| GET | `/races/:year/:round/results?session=race\|qualifying\|sprint` | 成绩表 |
| GET | `/standings/drivers?season=2026` | 车手积分榜 |
| GET | `/standings/constructors?season=2026` | 车队积分榜 |
| GET | `/drivers?season=2026` | 车手列表 |
| GET | `/drivers/:id` | 车手详情 + 生涯统计 |
| GET | `/constructors?season=2026` | 车队列表 |
| GET | `/constructors/:id` | 车队详情 |
| GET | `/circuits/:id` | 赛道详情（P1） |
| GET | `/healthz` | 健康检查 |

### 7.3 示例：分站详情

```json
{
  "data": {
    "season": 2026,
    "round": 1,
    "name": "Australian Grand Prix",
    "circuit": { "id": "albert_park", "name": "Albert Park Grand Prix Circuit", "locality": "Melbourne", "country": "Australia" },
    "date": "2026-03-08",
    "status": "finished",
    "sessions": [
      { "kind": "fp1", "startsAt": "2026-03-06T01:30:00Z", "status": "finished" },
      { "kind": "race", "startsAt": "2026-03-08T04:00:00Z", "status": "finished" }
    ],
    "podium": [
      { "position": 1, "driverId": "george_russell", "name": "George Russell", "team": "Mercedes" }
    ]
  },
  "meta": { "updatedAt": "2026-03-08T06:10:00Z" }
}
```

---

## 8. 技术方案

### 8.1 架构

```
浏览器（React SPA, Vite）
        │  HTTPS / JSON
        ▼
Go API（net/http + pgx）  ──►  PostgreSQL
        ▲
        │ 定时写入（GitHub Actions cron）
   Jolpica-F1 API
```

### 8.2 前端

- React 19 + Vite + TypeScript
- React Router v7：路由
- TanStack Query：请求缓存与重试
- Tailwind CSS v4 + shadcn/ui 风格组件（骨架阶段手写轻量组件，避免引入过重依赖）
- date-fns + date-fns-tz：时区换算（**必须用**，禁止手写偏移）
- Recharts：P1 走势图

选择 SPA 而非 SSR：个人项目优先开发速度；SEO 通过页面 title/meta + 后续预渲染补。若日后在意 SEO，可把前端换成 Next.js，**后端 API 不受影响**——这正是前后端分离的收益。

### 8.3 后端（Go）

- Go 1.26，标准库 `net/http`（Go 1.22+ 路由支持 `GET /path/{id}`），不引入 Web 框架，减少依赖
- `github.com/jackc/pgx/v5/pgxpool` 连接池
- 分层：`cmd/server` → `internal/httpapi`（路由/处理器）→ `internal/store`（SQL）→ `internal/model`
- 配置走环境变量，`internal/config`
- 日志：`log/slog`（结构化）
- 中间件：请求日志、CORS、panic 恢复、超时

### 8.4 数据库

PostgreSQL 16+；本地用 Docker 或 Neon/Supabase 免费层。迁移用纯 SQL 文件，启动时可选自动执行（`MIGRATE=1`）。

### 8.5 数据同步

- 独立命令 `cmd/sync`：从 Jolpica 拉赛历、正赛/冲刺成绩、积分榜 → upsert；加 `-openf1` 时从 OpenF1 按「国家 + 比赛日（±1 天）」匹配分站，补全练习赛/排位赛/冲刺排位成绩（每节先删后插）。
- 触发：GitHub Actions `schedule`（比赛日每小时，平日每天一次），或服务器 cron。
- 幂等、可重跑；失败只记日志，不影响已有数据。

### 8.6 时区策略

1. 存储一律 UTC（`timestamptz`）。
2. API 返回 ISO 8601 带 `Z`。
3. 前端按 `Intl.DateTimeFormat().resolvedOptions().timeZone` 换算并显示；同时保留赛道当地时间（由赛道的 IANA 时区字段计算，P1 补 `circuits.timezone`）。
4. 夏令时由 tz 数据库处理，不手写。

### 8.7 部署

| 组件 | 方式 |
|---|---|
| 前端 | Cloudflare Pages / Vercel（静态） |
| 后端 | Fly.io / Railway / 1 台 2C2G VPS（Docker） |
| 数据库 | Neon / Supabase 免费层 |
| 同步 | GitHub Actions cron（自建 VPS 时也可用系统 cron） |

### 8.8 环境变量

| 变量 | 说明 |
|---|---|
| `DATABASE_URL` | PostgreSQL 连接串 |
| `PORT` | 后端端口，默认 8080 |
| `CORS_ORIGINS` | 允许的前端域名，逗号分隔 |
| `SYNC_CRON` | 内置定时同步开关（可选） |

---

## 9. 非功能需求

- **性能**：首页 LCP < 2.5s（4G）；API P95 < 300ms（本地库）。
- **可用性**：单实例即可；API 不可用时前端显示上次缓存数据（TanStack Query `staleTime`）。
- **可访问性**：语义化标签、对比度 ≥ 4.5:1、键盘可操作 Tab。
- **SEO**：每页 title/description；赛历与赛果页后续加预渲染。个人项目不追求排名。
- **数据合规**：页脚署名 Jolpica / Ergast、OpenF1，声明非官方、不保证准确性。
- **维护成本**：单人可维护，依赖越少越好；不为小功能引入服务。

---

## 10. 里程碑

| 阶段 | 内容 | 预估 |
|---|---|---|
| M0 | 骨架：前端路由 + 后端 API + 数据库表 + 同步命令 | 2 天 |
| M1 | 赛历 + 分站详情 + 倒计时 | 3 天 |
| M2 | 赛果 + 积分榜 + 车手/车队库 | 3 天 |
| M3 | 打磨：空态/错误态、响应式、深色模式、部署 | 2 天 |

总计约 10 个工作日（业余时间）。

---

## 11. 风险与兜底

| 风险 | 影响 | 兜底 |
|---|---|---|
| Jolpica 限流/故障 | 数据不更新 | 保留上次快照；前端显示 `updatedAt`；降级为只读缓存 |
| 字段变更 | 同步失败 | 同步用宽松解析 + 告警日志 |
| 免费层冷启动 | 首屏慢 | 后端加 keep-alive 定时 ping，或接受 |
| 个人精力中断 | 项目烂尾 | 控制范围：MVP 只做 P0；数据全自动同步，无需人工录入 |
| 时区/DST 算错 | 时间误导用户 | 统一用 tz 库，禁止手写偏移；测试覆盖 DST 周 |

---

## 12. 附录：数据源端点映射

| 本站数据 | 端点 |
|---|---|
| 赛季列表 | `/ergast/f1/seasons.json` |
| 赛历 | `/ergast/f1/{year}/races.json` |
| 分站详情 | `/ergast/f1/{year}/{round}/races.json` |
| 正赛成绩 | `/ergast/f1/{year}/{round}/results.json` |
| 排位成绩 | `/ergast/f1/{year}/{round}/qualifying.json` |
| 冲刺成绩 | `/ergast/f1/{year}/{round}/sprint.json` |
| 车手榜 | `/ergast/f1/{year}/driverStandings.json` |
| 车队榜 | `/ergast/f1/{year}/constructorStandings.json` |
| 车手资料 | `/ergast/f1/drivers/{id}.json` |
| 车队资料 | `/ergast/f1/constructors/{id}.json` |
| 赛道资料 | `/ergast/f1/circuits/{id}.json` |
| 练习赛/排位/冲刺排位成绩 | OpenF1 `/v1/session_result?session_key={key}` |
| 分站节次列表 | OpenF1 `/v1/sessions?year={year}` |

注：Jolpica 没有练习赛/排位赛/冲刺排位成绩接口（`sprint/qualifying` 实测 404），这些节次成绩由 OpenF1 `/v1/sessions?year=` 与 `/v1/session_result?session_key=` 补全（M1 已完成）。比赛日与 Jolpica 赛历按日期匹配，允许 ±1 天时区误差。
