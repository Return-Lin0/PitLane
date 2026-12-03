# AI Agent 开发任务 Prompt

> 配套 [PRD-v1.0.md](PRD-v1.0.md) 第 8.1 节开发计划。每份 Prompt 自包含，可直接交给 AI Agent（如 DSH subagent、Cursor、Claude Code、Codex 等）在 `D:\yan\formula1` 下执行。
> 用法：让 Agent 的工作目录为项目根目录；若用 DSH subagent，把 Prompt 正文粘给 subagent 即可（子代理不共享本会话上下文，Prompt 已含全部必要背景）。
> 阶段拆分：Prompt A 先做（P0 收尾），完成后再做 Prompt B（P1 动线）。

---

## Prompt A：P0 收尾（本地部署验证 + CI + sync_log + 定时同步）

```
你是资深全栈工程师，负责「PitLane / F1 中文数据站」的 P0 基建收尾开发。工作目录 D:\yan\formula1。

## 项目背景
- 后端：Go 1.26，net/http + pgx，代码在 api/；数据库迁移在 api/migrations/；同步命令 api/cmd/sync；HTTP 服务 api/cmd/server（端口 8080）。
- 前端：React 19 + Vite + TypeScript + Tailwind v4 + TanStack Query + React Router v7，代码在 web/（端口 5173，开发代理 /api 到 8080）。
- 数据库：本机 PostgreSQL 18.7，数据目录 D:\yan\postgres，库名 formula1；连接串在 api/.env（已被 gitignore，模板见 api/.env.example）。
- 规划：docs/PRD.md 是 v0.1 历史存档；docs/PRD-v1.0.md 是 v1.0 执行版，以它为准。
- 启动：根目录 start.ps1 同时起 API + Web；stop.ps1 停止。
- 远端：https://github.com/Return-Lin0/PitLane（main 已推送 v1.0，commit a80d0f4）。

## 任务（只做以下 4 项，不要扩展功能）

### 1. 本地部署验证
- 按 README 从零启动全链路：Postgres → 执行迁移 → go run ./cmd/sync 同步一次 → 起 API → 起 Web → 浏览器验证首页/赛历/赛果/积分榜。
- 修复过程中发现的启动问题（脚本路径、端口占用、环境变量、迁移缺失等），保持改动最小。
- 把验证过的"运行"步骤与常见故障更新进 README 的「运行」章节。

### 2. CI（GitHub Actions）
- 新建 .github/workflows/ci.yml，在 push / pull_request 到 main 时触发：
  - api 任务（working-directory: api）：go vet ./... 与 go test ./...
  - web 任务（working-directory: web）：npm ci（用 package-lock.json）、npx tsc --noEmit、npm run build
- 设置 Go 与 Node 版本（Go 1.26、Node 22），启用 go mod 与 npm 缓存。
- 不引入部署步骤（部署方案后续讨论）。

### 3. sync_log
- 新建迁移 api/migrations/0003_sync_log.sql：表 sync_log（id bigserial 主键，started_at timestamptz，finished_at timestamptz，season int，source text，rows_written int，error text）。
- 修改 api/cmd/sync：每次同步开始插入一行，结束更新 finished_at / rows_written / error。
- 跑一次同步后查询表验证有记录。

### 4. 本地定时同步
- 新增 scripts/sync-daily.ps1：读取 api/.env 的数据库连接，执行 go run ./cmd/sync，日志写到 logs/ 下按日期命名。
- README 写明注册 Windows 计划任务的方法（schtasks 或任务计划程序），并验证：同一天重跑两次，数据不重复插入（幂等）。

## 约束
- 不修改现有页面行为（除修复启动问题）；不引入新第三方依赖。
- 不改 docs/PRD.md 与 docs/PRD-v1.0.md。
- 提交用 git，信息前缀 feat/fix/chore；只本地提交，不 push（推送由用户决定）。
- 完成后必须跑 go test ./... 与 npx tsc --noEmit 验证。

## 交付格式
1. 改动文件清单（带完整路径）
2. 验证命令与结果（启动链路、CI 配置自检、sync_log 记录截图或查询输出、幂等测试）
3. 未完成/待确认项
4. 遇到的坑与解决

若卡死（如数据库连不上、CI 语法不确定），先诊断并报告具体错误，不要盲目重试或猜。
```

---

## Prompt B：P1「动线」（F-01/F-02/F-03/F-06/F-09）

```
你是资深全栈工程师，负责「PitLane / F1 中文数据站」v1.0 P1「动线」迭代。工作目录 D:\yan\formula1。

## 项目背景（自包含）
- Go API 在 api/（端口 8080），React SPA 在 web/（Vite 端口 5173，开发代理 /api）。
- 先读 docs/PRD-v1.0.md 的 4.1、5.1–5.6 节；本次只做 F-01、F-02、F-03、F-06、F-09，不做其他。
- 数据模型在 api/migrations/；circuits 表当前没有 timezone 字段，需要新增迁移补上。
- 假定 P0 已完成：sync_log 表与迁移 0003 已存在；若不存在，先补 0003（参照 PRD）。
- 中文文案字典在 web/src/lib/format.ts（本批不动；F-16 后端 i18n 是后续阶段）。

## 任务

### F-01 赛果独立入口
- web/src/components/Layout.tsx：顶部导航增加"赛果"（放在 赛历 之后）。
- web/src/App.tsx：/results 路由支持 ?year=&round=&session= 参数。
- web/src/pages/Results.tsx：默认跳转到最近已完赛分站（按 races 中已结束且最近的场次），修复"直接打开 /results 显示第一站"的问题；保留 URL 参数可分享。
- 验收：从任意页 1 次点击能看到最近赛果；直接输入 /results 自动落到最近完赛站。

### F-02 双时区
- 新迁移 api/migrations/0004_add_circuit_timezone.sql：ALTER TABLE circuits ADD COLUMN timezone text NOT NULL DEFAULT ''；在迁移里用 UPDATE 回填 2026 全部赛道 IANA 时区（如 Australia/Melbourne、Asia/Shanghai、Europe/Rome、America/New_York 等；逐站核对，DST 正确）。
- API（api/internal/httpapi 与 store）：circuits 查询返回 timezone 字段。
- 前端 web/src/pages/RaceDetail.tsx：节次表增加"赛道当地时间"列，与"我的时间"并列，并标注时区名（如 CET/UTC+8）。
- 前端 web/src/pages/Home.tsx：Hero 区显示下一节次的"赛道当地时间 / 我的时间"。
- 启用 web/src/lib/format.ts 中已写好但未用的 formatInZone。
- 验收：DST 切换周（如 3 月欧洲、10 月澳洲）两种时间都正确；375px 宽不溢出。

### F-03 数据新鲜度
- 前端页头或页脚显示"数据更新于 X 分钟前"（取 API meta.updatedAt 或 sync_log 最新成功记录）。
- 超过 24 小时用警示色显示"数据可能过期"。
- 涉及 Layout 或 Feedback 组件 + api.ts 的 meta 类型。

### F-06 剩余赛历
- web/src/pages/Home.tsx：赛历横条改为"从下一站开始"横向滚动（按当前时间与节次时间判断），不要再 slice(0, 6)。
- 验收：赛季任意时间点，首页首屏赛历都是未来信息。

### F-09 空态与错误态统一
- 404 页、接口失败（重试按钮/提示文案）、无数据状态统一到 web/src/components/Feedback.tsx 的组件。
- 断网或 API 关闭时不白屏，给出可操作提示。

## 约束
- 只做增量改动，不整页重写；保持现有中文文案、样式变量与路由结构。
- 不引入新第三方依赖（图表、日期库已有 date-fns-tz）。
- 不改 docs/PRD.md；新行为以本文档验收为准。
- 本地 git 提交，信息前缀 feat/fix；不 push。

## 交付格式
1. 改动文件清单（完整路径）
2. 每项功能的验证方式与结果（手工走查 375px + 桌面）
3. go test ./...、tsc --noEmit、vite build 结果
4. 遗留问题与对后续阶段（P2）的影响

测试数据：本机数据库已入 2026 赛季数据（23 站、115 节次、616 正赛/冲刺成绩）；若数据被清空，先跑 api/cmd/sync 重建。
```

---

## 验收检查单（开发完成后逐项打勾）

**P0**
- [ ] 从零启动链路成功，README 运行章节可复制执行
- [ ] push 后 GitHub Actions 绿（go test / tsc / vite build）
- [ ] sync_log 表有本次同步记录，About/接口可读到
- [ ] 定时同步脚本重跑两次数据不重复

**P1**
- [ ] 导航出现"赛果"，/results 直达最近完赛站
- [ ] 分站页/首页双时区显示正确（抽查 3 个不同时区赛道）
- [ ] 页脚显示数据更新时间，过期有警示
- [ ] 首页赛历从下一站起，不再出现前 6 站
- [ ] 断 API 时页面不白屏，有空态/错误态
- [ ] 375px 无横向溢出；go test 与 tsc 通过
