# Task Prompt：首页 A+C 组合落地（F1 中文数据站）

## 背景

项目 `D:\yan\formula1`，前端 `web/`（React 19 + TS + Vite 6 + Tailwind v4 + react-router 7 + @tanstack/react-query 5）。
当前首页已是 2D 深色版（地图 + 数据），但视觉未达标：官方 live 感不够、信息排布松散。

设计稿已定方向「方案 A + 方案 C 组合」，静态稿在：

- `.tmp/design/home-a.html`（A · LIVE PADDOCK：全屏地图 + 左侧信息 + 右侧模式/积分）
- `.tmp/design/home-c.html`（C · PADDOCK EDITORIAL：大标题、细排版、留白）

用浏览器打开两份稿子对照，**以 A 的布局骨架 + C 的排版气质落地**，不要照抄稿里的演示数据（倒计时 04 12 36 11、赛果等均为 mock）。

## 目标

把 `web/src/pages/Home.tsx` 改造成：

1. **Hero 满屏**
   - 高度约 `100svh`，顶部导航透明覆盖（首页），滚动超过 80px 后渐变深色 + 细线。
   - 地图居中偏右，宽度约 `min(76vh, 760px)`；左侧 HUD（`ROUND 23 / 23`、中文站名、赛道名 + 国家、日期、倒计时、`查看分站详情 →`）。
   - 右侧竖排：`SECTOR / DRS / 纯净` 模式切换；其下车手积分 Top5 细列表（名次 + 中文名 + 车队 + 积分，tabular-nums）。
   - 底部一条细线 meta 条：`TRACK x KM`、`CORNERS`、`LAPS`、时区缩写、数据更新时间（来自 `meta` 查询的 `updatedAt`，相对时间）。
2. **下方内容**（保留但精简、统一细排版，不要卡片阴影/大圆角）
   - 最近赛果：领奖台 3 行 + 完整成绩链接
   - 赛历：从下一站起的横向滚动卡片（现状逻辑）

## 技术约束

- 只改：`web/src/pages/Home.tsx`、`web/src/components/home/TrackMap2D.tsx`、`web/src/index.css`；首页导航透明效果可微调 `web/src/components/Layout.tsx`（仅首页路径分支）。
- 复用现有 `api` / `pickNearestRace` / `trackLayouts` / `TrackMap2D` / `hasDrs` / `Countdown` / `format.ts` 函数，不新增依赖。
- 地图：`TrackMap2D` 保留 `clean / sector / drs` 三种模式、Sector 三色、DRS 绿带、起点线；新增**方向箭头**（沿路径取 5 个点，按切向旋转 90°，白色细箭头，不遮挡主线）。
- 查询逻辑保持不变（seasons → races → race(detail) / standings / meta），错误态用现有 `ErrorBox`/`Loading` 以深色样式呈现。
- 不写死任何赛事数据；空数据/断 API 时页面不能白屏。
- 响应式：≥1024 三栏；768 两栏；≤640 单列（地图在上、信息在下，Top5 可折叠或下移），375px 无横向溢出。
- 字体：`Space Grotesk` 用于英文数字标题，`Noto Sans SC` 中文；颜色只用 `--color-ink / --color-panel / --color-line / --color-f1-red` 等既有 token。

## 交付顺序

1. 先写 Hero 结构与样式（地图 + 左信息 + 右模式/积分 + 底部 meta），跑 `npm run typecheck`
2. 再精修 TrackMap2D（箭头、线宽、透明度），确认三模式切换正常
3. 最后调整下方「最近赛果 / 赛历」为细排版，做 1440 / 375 截图验收
4. 每步完成后 `npm run typecheck`；结束前 `npm run build`（若 esbuild 在沙箱报 TEMP 权限，用工作区临时目录）

## 验收清单

- [ ] `npm run typecheck`、`npm run build` 通过
- [ ] 1440×900：首屏占满，地图为视觉主体，信息不压地图，无横向滚动
- [ ] 375×812：无横向溢出，标题/按钮可点，Top5 不遮挡
- [ ] SECTOR / DRS / 纯净 切换有过渡、URL `?mode=` 保持可分享
- [ ] 地图方向箭头清晰、起点线可见
- [ ] 其他路由（/races、/standings、/drivers、/teams、/results、/circuits）样式与功能不受影响
- [ ] 首页导航透明覆盖、滚动变色，内页导航保持原样
- [ ] 控制台无报错；断 API 时有错误态

## 禁止

- 修改 API 返回结构与 `web/src/lib/api.ts` / `types.ts`
- 引入 UI 组件库或新依赖
- 使用 3D / Canvas（本迭代只做 2D SVG）
- 提交或推送到 GitHub（本地改完由用户验收后再定）
