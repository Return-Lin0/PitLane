# Task Prompt：阶段八 · 赛道档案页（2026 先行）

## 背景

项目 `D:\yan\formula1`，前端 `web/`（React 19 + TS + Vite 6 + Tailwind v4 + react-router 7 + @tanstack/react-query 5）。
当前进度见 `docs/DEV-LOG.md`：阶段七 Paddock 首页已提交（`45325d0`），2026 赛季 23 站数据已入库。

用户决策：

- 赛道档案页按「**2026 赛道档案先行**、历届冠军数据第二轮」拆分
- 一次只做一个功能，改完验收再下一个
- 风格延续深色 + 细线 + tabular 数字，红色只做强调

## 目标（本轮只做 2026）

### 1. `/circuits` 赛道列表页

- 数据来源：`api.races(2026)` 按 `circuit.id` 去重（无需新增后端接口）
- 卡片网格（2/3 列响应式）：
  - 小号 `TrackMap2D` 缩略图（`mode="clean"`，不播放入场动画更稳）
  - 中文赛道名 + 城市/国家
  - 长度（`LENGTH_KM_BY_CIRCUIT`，缺失显示 —）、圈数（`LAPS_BY_CIRCUIT`，缺失 —）
  - 该站 2026 轮次与状态；点击进 `/circuits/:id`
- 顶部标题、年份切换占位（本轮固定 2026，显示"2026 赛季"）

### 2. `/circuits/:id` 赛道详情页

- 头部：中文赛道名、英文名、城市/国家、长度/圈数/弯道（弯道缺数据则 —，不编造）
- 中部：大号 `TrackMap2D`（复用 sector/drs 模式切换，`?mode=` 可分享）
- 2026 入口：该站分站详情链接 `/races/2026/:round`、「查看该站正赛成绩」→ `/results?year=2026&round=:round&session=race`；若该站未开赛显示"尚未开赛"
- 底部：历届冠军区块先留空占位，说明"历史数据第二轮接入"（不要写死假数据）

### 3. 导航

- `web/src/components/Layout.tsx` 导航加「赛道」（放在 赛历 之后）
- `web/src/App.tsx` 加两条路由：`/circuits`、`/circuits/:id`
- 404：不存在的 id 显示 NotFound

## 技术约束

- 只改前端：`web/src/pages/Circuits.tsx`（新增）、`web/src/pages/CircuitDetail.tsx`（新增）、`web/src/App.tsx`、`web/src/components/Layout.tsx`；如需小改 `web/src/lib/trackLayouts.ts` 只加常量，不改现有导出
- 不新增依赖、不改后端、不改 `api.ts`/`types.ts`（`api.races` 已含 circuit 字段）
- 复用 `TrackMap2D`、`format.ts` 的中文函数、`Feedback` 的 Loading/ErrorBox/NotFound、`useSearchParams` 模式逻辑（参考 Home.tsx 的 `MODES`/`selectMode`）
- 页面必须处理：加载中、接口错误可重试、无该赛道（404）、赛道缺长度/弯道数据
- 响应式：1440 / 768 / 375 无横向溢出；375 下卡片单列、地图不溢出
- 字体与 token 用现有 `--color-*` / `.kicker` / `.hairline`

## 交付顺序

1. 新增 `/circuits` 列表 + 路由 + 导航，`npm run typecheck`
2. 新增 `/circuits/:id` 详情（地图 + 2026 入口），`npm run typecheck`
3. 截图 1440 / 375 验收；断 API 验证错误态
4. 完成后在 `docs/DEV-LOG.md` 末尾追加记录（目标/改动文件/验证/遗留），不要自行 git push

## 验收清单

- [ ] `/circuits` 显示 23 条 2026 赛道（去重后与赛历一致），无重复
- [ ] 点击任一卡片进入详情，标题/国家/长度/圈数正确
- [ ] 详情地图三模式切换正常，`?mode=drs` 直入可用
- [ ] 「查看该站成绩」跳转 Results 且 URL 正确
- [ ] 不存在的 id 显示 404 页
- [ ] 断 API（停 8080）时列表/详情有错误态与重试，不白屏
- [ ] 375px 无横向溢出；`tsc`、`vite build` 通过
- [ ] 其他路由（首页/赛历/赛果/积分榜/车手/车队）不受影响

## 第二轮（暂不在本轮）

- 历届冠军：Jolpica 历史赛季（建议 2010–2025）→ 新增 `circuit_winners` 表或按 results 聚合 → 详情页时间线
- 赛道静态数据补全：弯道数、单圈纪录、长度（数据源核验后再展示，不编造）
