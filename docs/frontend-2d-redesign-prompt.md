# F1 中文数据站 · 前端去 3D 化改版开发 Prompt

> 适用仓库：`D:\yan\formula1`（前端 `web/`）
> 前置状态：分支含 3D 赛道地图实现（`aa24840`），`web/src/lib/trackLayouts.ts` 已有 23 条 SVG 赛道轮廓。
> 目标：删除全部 3D 代码与依赖，首页改用 2D SVG 赛道图（可切换赛段 / DRS），补齐 2026 赛历全部赛道，全站统一深色极简风格。

---

## 0. 背景

项目 D:\yan\formula1，前端在 web/（React 19 + Vite 6 + TypeScript + Tailwind v4）。

当前状态：

- `web/src/pages/Home.tsx`（312 行）用 three.js 渲染 3D 赛道 hero。
- `web/src/lib/trackLayouts.ts` 已含 23 条 SVG 赛道轮廓（坐标空间 0..1000，闭合 path），另有 `LAPS_BY_CIRCUIT`、`LENGTH_KM_BY_CIRCUIT`、`FALLBACK_PATH`、`trackLayout()`。
- 全站现状是浅色（`body` 为 `bg-zinc-50`），但首页 hero 硬编码深色，存在风格断层。

目标：

1. 删除 3D 相关组件、依赖、数据管线与文档。
2. 首页改为 2D SVG 赛道地图，支持 `clean / sector / drs` 三种模式。
3. 补齐赛历全部赛道（当前缺 `bahrain`、`jeddah`）。
4. 全站统一为深色极简风格。

---

## 1. 删除 3D（先做，删完能跑）

删除文件：

- `web/src/components/home/TrackMap3D.tsx`
- `web/src/components/home/TrackMapScene.tsx`
- `web/src/components/home/TrackScene.tsx`
- `web/src/components/home/TrackMapFallback.tsx`
- `web/src/components/home/trackTheme.ts`
- `web/src/data/tracks/index.ts` 与 `web/src/data/tracks/*.json`（整个 `tracks/` 目录）
- `tools/build-tracks.mjs`、`tools/*.geojson`、`tools/lapviz.json`（`tools/` 整个目录）
- `docs/track-data.md`

改 `web/package.json`：移除 `three`、`@react-three/drei`、`@react-three/fiber`、`@types/three`，然后 `npm install` 更新 lock。

`web/tsconfig.json` 若为 3D 加过 `types` 或 `paths`，用 `git checkout -- web/tsconfig.json` 回退。

保留：`web/src/lib/trackLayouts.ts`、`web/src/lib/nearest.ts`、Home 里的 `pickNearestRace`、`Countdown`、双时区逻辑。

完成后以下命令必须无输出：

```bash
grep -riE "three|@react-three|TrackMap3D|TrackScene" web/src
```

---

## 2. 补全赛道（23 → 25 条，覆盖 2026 全部 24 站）

现有 23 条：`albert_park`、`shanghai`、`suzuka`、`miami`、`villeneuve`、`monaco`、`catalunya`、`red_bull_ring`、`silverstone`、`spa`、`hungaroring`、`zandvoort`、`monza`、`madring`、`baku`、`marina_bay`、`sepang`、`americas`、`rodriguez`、`interlagos`、`vegas`、`losail`、`yas_marina`。

缺失并要补的 2 条：

- `bahrain`（Bahrain International Circuit）→ bacinger 文件 `bh-2002.geojson`
- `jeddah`（Jeddah Corniche Circuit）→ bacinger 文件 `sa-2021.geojson`

（`sepang` 已不在 2026 赛历，保留占位，不影响校验。）

数据来源：`bacinger/f1-circuits`（MIT，GeoJSON `LineString`）。补法（一次性，脚本用完即删）：

1. 写临时 `tools/gen-layout.mjs`：读 GeoJSON `LineString` → 等距投影（`x = Δlon * 111320 * cos(lat0)`，`y = -Δlat * 110540`）→ Chaikin 细分 2 次 → 按 bbox 等比缩放到 0..1000 并居中 → 抽 60–90 点 → 输出 `M x y L x y ... Z` 字符串。
2. 把结果作为 `{ path: "..." }` 写进 `TRACK_LAYOUTS`。
3. 同一脚本输出后删除；原始 GeoJSON 不提交。
4. 补 `LAPS_BY_CIRCUIT.bahrain = 57`、`LAPS_BY_CIRCUIT.jeddah = 50`；`LENGTH_KM_BY_CIRCUIT.bahrain = 5.412`、`LENGTH_KM_BY_CIRCUIT.jeddah = 6.174`。
5. 补 `DRS_BY_CIRCUIT`（见第 3 节），只填能通过公开资料确认的站点，宁缺毋滥。

覆盖率校验（写进验收）：启动后端后调 `GET /api/races?year=2026`，取 `circuit.id` 去重，必须全部命中 `TRACK_LAYOUTS`；输出缺失列表，必须为空。

---

## 3. 2D 地图组件 `web/src/components/home/TrackMap2D.tsx`

```ts
type TrackMode = 'clean' | 'sector' | 'drs'

interface Props {
  path: string
  startAt?: number
  mode: TrackMode
  className?: string
}
```

纯 SVG，零依赖。

层次（viewBox `0 0 1000 1000`，`preserveAspectRatio="xMidYMid meet"`）：

1. 底层：同一 path，`stroke-width 20`，`stroke rgba(255,255,255,0.05)`，`fill none`，`stroke-linejoin round` —— 像一条“路面带”。
2. 主层：`stroke-width 5`，`stroke rgba(255,255,255,0.6)`，`fill none`，`stroke-linejoin round`。
3. 模式叠加层（见下），`stroke-width 5`，默认隐藏时 `opacity 0`。

起点线：

- 用 `ref` 拿 path，`getTotalLength()` 与 `getPointAtLength(startAt * total)`（`startAt` 缺省 0）。
- 在该点画一条宽 28、高 4 的白色短线，旋转角 = 该点前后 1% 弧长的切线角。
- 先判断元素尺寸为 0 时跳过，避免首帧报错。

Sector 模式：

- 采样 240 个点（`getPointAtLength`），按 `[0.33, 0.66]` 切成 3 段（后续可在 `trackLayouts.ts` 加 `sectors?: [number, number]` 覆盖）。
- 三段分别 `stroke #ff3b30 / #2f7bff / #ffd60a`，`opacity 0.9`，`stroke-linecap round`。
- 用 `<polyline points>` 而不是重新生成 path，代码更短。
- 三段接缝处允许 0.5px 重叠，视觉上要连续。

DRS 模式：

- 数据来自 `trackLayouts.ts` 新增的 `export const DRS_BY_CIRCUIT: Record<string, [number, number][]>`（弧长比例区间，0..1，按行驶方向）。
- 每个区间画 `stroke #22c55e`、`stroke-width 9`、`opacity 0.85` 的粗线段。
- 区间起点加白色 12px 短线（检测线）。
- 该站无数据时：按钮置灰 + `title="暂无该站 DRS 数据"`，不显示任何占位文字。
- 第一期只给能确认的站点填数据，例如：
  - `monza`：`[[0.02, 0.10], [0.64, 0.72]]`
  - `baku`：`[[0.02, 0.13], [0.60, 0.70]]`
  - `jeddah`：`[[0.03, 0.12], [0.56, 0.64]]`
  - `yas_marina`：`[[0.02, 0.11], [0.60, 0.70]]`

  比例按轮廓目测微调，不追求精确。

入场动画：

- 只对主层做 `stroke-dasharray: L; stroke-dashoffset: L → 0`，900ms `ease-out`，只播一次。
- `prefers-reduced-motion: reduce` 时直接显示，不播。

不要做：hover 发光、外发光滤镜、渐变描边、3D 透视、标签贴图。

---

## 4. 首页重写 `web/src/pages/Home.tsx`

布局（桌面，`max-w-6xl mx-auto`，`px-5 sm:px-10`）：

```
hero（min-h-[70vh]，深色，无卡片）
  左 5 列：小标签 NEXT RACE / ROUND 24
            中文站名（48–64px，字重 600，-0.02em）
            赛道名 · 城市, 国家（muted）
            状态行：倒计时 / LIVE / 已结束 N 天
            按钮：查看分站详情 → /races/:season/:round
  右 7 列：TrackMap2D（aspect-square，最大 520px）
  地图上方右上：模式切换（SECTOR / DRS / 纯净），三个小号纯文本按钮，当前项红色下划线 1px
hero 底部信息条：TRACK {lengthKm} KM · CORNERS {corners} · LAPS {laps} · {zoneAbbr}
```

- 桌面 hero 两栏；`lg` 以下改为上下堆叠，地图在文字下、宽度 100%。
- 模式状态同步 URL `?mode=sector`，默认 `sector`；非法值回落 `sector`。
- 地图数据：`trackLayout(race.circuit.id).path`；缺省用 `FALLBACK_PATH`（不显示“暂无地图”）。
- 下方模块全部改为深色极简：
  - 最近赛果：标题 + 三行（P1/P2/P3 车手 + 车队），`divide-y divide-line`，不套卡片。
  - 赛历：横向滚动，每站 = 站名 + 日期 + 状态点（红=已结束 / 绿=下一站），无边框卡片。
  - 积分榜 Top5：细线表格（`.th` / `.td`），名次、车手、车队、分数右对齐等宽数字。
- 保留 `Loading` / `ErrorBox`、空数据占位、`useQuery` 逻辑不变。

---

## 5. 全站深色极简（token 化）

`web/src/index.css`：

```css
@theme {
  --color-f1-red: #e10600;
  --color-bg: #0a0a0c;
  --color-surface: #111114;
  --color-line: rgba(255, 255, 255, 0.09);
  --color-ink: #ececee;
  --color-muted: #8b8b93;
}

body { @apply bg-bg text-ink antialiased; }

/* 去掉 shadow-sm 和 rounded-xl */
.card { @apply rounded-lg border border-line bg-surface p-4; }

.th { @apply px-3 py-2 text-left text-[11px] font-medium uppercase tracking-[0.12em] text-muted; }

.td { @apply px-3 py-2 text-sm; }
```

注意 Tailwind v4 的 `@theme` 里定义的颜色会直接生成 `bg-bg` / `text-muted` / `border-line` 等工具类。

改造范围：

- `web/src/components/Layout.tsx`：header / footer 用 `bg-bg` + `border-line`；导航链接 `text-muted hover:text-ink`；当前路由 `text-ink` + 底部 2px `bg-f1-red`；footer 字号 12px、颜色 muted。
- 其他页面里的硬编码浅色：
  - `Races.tsx:26`、`Standings.tsx:39`、`Drivers.tsx:28`、`Teams.tsx:28`、`Results.tsx:101/113` 的 `border-zinc-300 bg-white` → `border-line bg-surface text-ink`
  - `Results.tsx:131`、`Standings.tsx:60` 的 `bg-f1-dark text-white` → `bg-white/10 text-ink`
  - `Standings.tsx:98/120` 的 `bg-zinc-100` → `bg-white/10`
  - `RaceDetail.tsx:126` 的 `bg-f1-dark` → `bg-white/10`
- 字体：标题 `font-weight 600`，正文 400；数字统一 `tabular-nums`。
- 圆角：只允许 `rounded` / `rounded-lg`，禁止 `rounded-2xl`、`rounded-full`（头像圆点除外）。
- 阴影：全站禁用 `shadow-*`。
- 间距：区块 `py-16 sm:py-20`，标题与内容间距 24px。

---

## 6. 验收

1. `cd web && npm run typecheck && npm run build` 通过。
2. `grep -riE "three|@react-three" web/src web/package.json` 为空；`git status` 里无 `tools/`、`web/src/data/`、`docs/track-data.md`。
3. 2026 赛历 24 站全部有轮廓：启动后端后拉 `/api/races?year=2026`，校验脚本输出缺失列表为空。
4. 首页三种模式切换正常；阿布扎比、蒙扎、斯帕、摩纳哥、巴林、吉达六个形状可辨认；无 DRS 数据的站按钮置灰且点击无反应、不报错。
5. 375 / 768 / 1440 三档：无横向溢出，hero 文字与地图不重叠，模式按钮可点。
6. 刷新带 `?mode=drs` 直接进入 DRS 模式；`?mode=xxx` 回落 `sector`。
7. 全站深色：逐页滚动检查，没有残留白底区块；`prefers-reduced-motion` 下地图不播动画。
8. 断网（Chrome DevTools offline）刷新：无外部字体 / CDN 请求，页面可用。

---

## 7. 禁止

- 不新增任何 npm 依赖（2D 用原生 SVG，动画用 CSS）。
- 不引入图片、字体、CDN 资源。
- 不修改 `api/`、`web/src/lib/api.ts`、`web/src/lib/types.ts`、路由表。
- 不编造 DRS 数据；不确定的站留空并禁用按钮。
- 不把 `trackLayouts.ts` 里的 23 条 path 重画或改写；只追加。
- 不要“顺手”改其他页面的功能逻辑，只改样式类。

---

## 8. 交付顺序建议

1. 删 3D + 依赖 + 回退 tsconfig，确认 `npm run build` 通过。
2. 补 `bahrain`、`jeddah` 两条 path 与静态表，跑覆盖率校验。
3. 写 `TrackMap2D.tsx`，先在 Home 里以 `clean` 模式接入，验证形状正确。
4. 接入 `sector` / `drs` 模式与 URL 同步。
5. 重写 Home 下方模块。
6. 全站深色 token 化（Layout → 其他页面硬编码类）。
7. 跑完第 6 节全部验收。
