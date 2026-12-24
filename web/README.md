# SCOUT27 · NBA 2K27 球探工作台

纯前端产品（React 19 + TypeScript + Vite 8，无后端、无运行时外部请求）。数据来自上一级目录的 `data/nba2k27.sqlite`，在构建前编译成一份紧凑 JSON，随静态站点一起发布。

**当前运行地址：<http://127.0.0.1:4173/>**

![首页](docs/screenshots/01-home.png)

## 已实现功能

### 数据范围（默认现役）
- 默认展示 **现役 NBA 528 人**，按 OVR 降序。
- 可多选范围：现役 528 / 自由球员 154 / 队史最佳 457 / 经典球队 1,067 / 年代最佳 88，合计 2,294 个球员版本页。
- 题目范围仅 NBA 2K27，不含 WNBA。

### 搜索与中文化
- **所有 35 项属性**在侧栏筛选、表头、详情页均显示「中文名 / English」，例如 `三分投篮 / Three-Point Shot`、`整体耐久 / Overall Durability`。
- **9 项综合评分**（6 大类 + 无形属性 / 潜力 / 属性总和）中英文显示。
- **53 个徽章**全部有中文名、中文说明、英文原名、英文原名说明与类别，等级显示「传奇 / Legendary、名人堂 / Hall of Fame、金 / Gold、银 / Silver、铜 / Bronze」。
- 位置显示中文释义 + 英文缩写（控卫 PG / 控球后卫 / Point Guard）；30 支现役球队、历史经典队、G League 队中文名，并保留英文原名。
- 属性搜索支持**中文、英文、缩写**，忽略大小写/空格/标点/重音，例如：`三分`、`three`、`Three-Point Shot`、`3PT`、`speed`、`SPD`、`横向模糊子串`。
- 徽章搜索支持中英文与类别，例如：`神射` → 神射手 Deadeye，`隔扣` → 隔扣达人 Posterizer，`Dimer`。
- **全量球员中文名（1,601 / 1,601）**：每位球员现在都有 `nameZh`，列表、收藏夹、阵容、选择器、对比与详情统一显示「中文名 + 英文名」——中文名为主标题、英文名在下方/后方辅助显示。译名来源：124 位常用球星使用工作台人工标准译名，453 位沿用虎扑 NBA 经 NBA-Watch 同步的译名，6 位来自 NBA-Watch 历史表，26 位特殊姓名/现役缺口/父子同名人工校正（如加里·佩顿二世、小蒂姆·哈达威），其余 992 位历史角色球员由带 NBA 上下文的人名音译生成并做直译修正。映射文件：[`../data/player_names_zh.json`](../data/player_names_zh.json)（每位包含 `zh` 与 `source`）。机器音译可能与其他媒体惯用译名略有差异。
- 球员搜索：中文译名、英文名规范化模糊匹配（大小写/标点/重音不敏感，如 `文班亚马`、`库里`、`lbj`、`wembanyama`），并保留 **124 条常见球星别名/缩写**（老詹、字母哥、乔丹、科比、姚明、SGA、KD 等）；同时可按球队中文名/英文名、位置中文/英文/缩写命中。

### 筛选与排序
- 范围多选、球员搜索、球队（随范围联动）、位置多选、OVR 双滑块 + 90/85/80/75+ 快捷条件。
- **35 项属性全部可筛选**：按 6 大类折叠 + 中英文搜索，展开后双滑块 min–max；生效后自动固定对应表格列。
- **徽章筛选**：中英文搜索添加、最低等级门槛（铜/银/金/名人堂/传奇）、支持全部满足 AND / 任一满足 OR；同名徽章取最高等级判定。
- **身体与资历**：身高、臂展、体重、球龄双滑块。
- 任意组合（例如：现役 + 控卫 + 三分≥85 + 金+ Deadeye），全部即时计算。
- 排序：OVR、姓名、球队、位置、徽章总数、任一属性列；重复点击切换升降序，缺失值永远排最后。
- 列设置与列顺序：**可设置的数据列包括「球队」「位置」「综合评分 OVR」、全部 35 项属性列与徽章总数**；固定列仅保留收藏、对比、序号、球员。设置面板上半部分为「已显示列 · 表格顺序」有序列表，可拖动左侧手柄排序，或使用每行的 ↑ / ↓ 按钮上移/下移，也可随时隐藏；隐藏列在下方「添加更多列」按分组勾选后追加到末尾（球队/位置/OVR 归入「基础列」分组，属性按类别分组，徽章单独显示）。顺序实时反映到表头与数据单元格，并以有序数组写入 `localStorage` 的 `scout27.columns.v2`，刷新后保持；「恢复默认」恢复默认顺序：`球员 → 球队 → 位置 → OVR → 三分投篮 → 中距离投篮 → 突破扣篮 → 速度 → 控球 → 外线防守 → 徽章`。旧版 `scout27.columns.v1`（仅属性/徽章）首次加载自动迁移到 v2，并把此前始终可见的球队/位置/OVR 补到顺序最前。激活未显示的属性筛选时该属性会自动追加到列顺序末尾。移动端也在列设置中显示/隐藏及排序球队、位置、OVR 与属性列，不再用 CSS 强制隐藏球队/位置。桌面端为锚定弹层，**移动端为全宽底部抽屉**（带遮罩层、顶部手柄、44px 排序项、34px 上下移动/隐藏按钮、底部「已显示 N 个数据列 · 顺序已保存」与「完成」按钮，打开时锁定背景滚动）。
- 列顺序截图：[桌面列设置](docs/screenshots/25-column-ordering-desktop.png) · [移动端列设置](docs/screenshots/26-column-ordering-mobile.png)

### 结果表格
- 收藏 ⭐、加入对比 ＋、排名、头像字母徽章、球员名/打法原型、球队、位置、OVR 与涨跌箭头、可选属性列、徽章总数与金+数量。
- OVR 分级配色（95+ / 90+ / 85+ / 80+），属性值分级配色，无评分历史版本显示「无评分」。
- 统计条：平均 OVR、最高 OVR 及其球员。
- 空结果状态带一键清除筛选；当前筛选以 chip 展示并可单项移除。
- 所有筛选/排序/选中球员同步到 URL，刷新或复制链接可复现。

### 球探报告抽屉
点击任意行打开右侧抽屉（移动端全屏），包含四个标签：

1. **概览 Overview**：OVR 环形图与涨跌、中文名 + 英文名、常用别名、球队中英文、范围/位置/球衣标签、SVG 六维雷达图、6 大类评分卡、无形属性/潜力/属性总和、打法原型、基础资料（身高/体重/臂展/球龄/生日/国籍/家乡/进入 NBA 前）。
2. **属性 Attributes**：6 大类、35 项属性的中文名/English、进度条、数值与涨跌；`--` 缺失显示为 `—`。
3. **徽章 Badges**：等级数量总览、类别筛选（终结/投篮/组织/防守/篮板/身体）、徽章卡（中文名 + English、中文说明 + 英文说明、等级、类别）。
4. **热区 Hot Zones**：SVG 半场示意图，14 个区域按热/普通/冷着色并统计数量；历史版本没有热区时给出解释而非报错。

![球员概览](docs/screenshots/02-player-overview.png)
![属性详情](docs/screenshots/03-player-attributes.png)

### 收藏 / 对比
- **收藏**：行内 ☆ 或详情「快速收藏」，localStorage 持久化；工具栏「收藏」一键只看收藏；完整收藏夹视图、导入导出见下文。
- **对比**：最多选择 4 位球员，并排对比 OVR、属性总和、徽章、基础资料、9 项综合评分、35 项属性、徽章矩阵（取最高等级）；更优项高亮，缺失值不参与比较。
- **移动端防放大**：viewport 设置 `maximum-scale=1.0, user-scalable=no, viewport-fit=cover`；根文档 `touch-action: manipulation` 防双击放大；`gesturestart/change/end` 与多指 `touchmove` 阻断双指捏合缩放；输入框/下拉/文本域统一 16px 避免 iOS 聚焦自动放大；页面宽度不超出视口。筛选栏为左侧抽屉，表格优先显示球员/OVR/属性列，详情全屏展示。
- **移动端表格固定表头**：表格容器使用 `calc(100dvh - 316px - env(safe-area-inset-bottom))` 的独立纵向滚动区域（底部导航上方留空）；所有可见 `thead th` 均为 `position: sticky; top: 0`，纵向滚动 420px 后表头位置保持不变；排序列/普通表头使用不透明背景，滚动行不会透出文字；横向滚动仍正常。截图：[移动端表头吸顶](docs/screenshots/24-mobile-sticky-header.png)。
- 球员库工具栏不提供 CSV 导出；仅保留阵容与收藏夹的固定 ID 字符串导入导出。

![球员对比](docs/screenshots/06-compare.png)


### 阵容管理（可创建多个阵容）
- 顶部导航新增 **阵容 / Lineups**，可创建任意多个阵容，每个阵容独立保存 **阵容名称、人数上限、三档目标平均分、球员列表**；默认人数上限 **10**，默认目标平均分 **95 / 85 / 75**，存在浏览器 localStorage。
- **档位与平均分规则**：
  - 90分档：OVR 90–99，默认目标平均分 95
  - 80分档：OVR 80–89，默认目标平均分 85
  - 70分档：OVR 70–79，默认目标平均分 75
  - 每档单独计算实际平均分；**实际平均分 > 设定目标平均分** 时立即显示醒目提示，并在阵容卡片、编辑器顶部横幅、档位卡片与状态徽标中标注「超出 +x.x」。
  - 目标平均分可在 90–99 / 80–89 / 70–79 范围内调整（支持 0.5 步进），每档可一键恢复默认；调整后提示即时更新。
  - OVR 低于 70 或无评分的球员计入阵容人数上限，但不参与三档平均分计算，在「未计入档位均值的球员」中单独列出。
- **人数上限**：可修改 1–99 人；达到上限时「添加球员」停用、选择器内未选球员的按钮禁用并提示已满；若把上限调到低于当前人数，会显示人数超出提示并禁止继续添加。
- **添加球员**：阵容编辑器内点击「添加球员」打开搜索选择器，支持中英文球员搜索、全部 / 现役 / 自由球员 / 历史版本范围切换，并实时显示 OVR、位置、球队、是否已在阵容或人数已满。
- **阵容首页**：卡片显示整体平均 OVR、当前人数 / 上限、三档实际平均分与是否超出、超限提醒、球员头像堆叠；支持导出单个阵容、导出全部阵容（多行字符串）、新建与导入。

![阵容详情与超分提示](docs/screenshots/11-lineup-detail-warnings.png)
![阵容首页](docs/screenshots/12-lineups-home.png)

### 球员详情：快速收藏 & 当前所在阵容
- 详情顶部新增两个明确的快捷按钮：**快速收藏 / 已收藏**、**加入阵容**。
- **加入阵容** 下拉菜单列出所有阵容：已加入的勾选显示，可同时在多个阵容中；点击即可加入或移出；人数已满的阵容禁用并标注「人数已满」；菜单底部可「新建阵容并加入」当前球员。
- 详情头部始终显示 **当前所在阵容** 区域：列出包含当前球员的所有阵容（名称 + 当前人数/上限），未加入任何阵容时显示「尚未加入任何阵容」。无论切换概览/属性/徽章/热区标签都可见。
- 从详情快速收藏后，顶部导航「收藏夹」数量即时 +1，刷新保持。

![详情中的快速收藏与多阵容](docs/screenshots/13-player-lineups.png)

### 收藏夹
- 顶部导航新增 **收藏夹 / Favorites** 视图：卡片式展示所有收藏球员（字母头像、中英文名、球队、位置、OVR 与涨跌、徽章数、关键属性），点击卡片打开球探报告，可单独「移出收藏」。
- 球员列表行内 ☆、详情「快速收藏」均可收藏；工具栏「收藏」可一键仅看收藏并在球员库继续筛选。
- 收藏夹支持 **导出收藏**、**导入收藏**；导入解析后会展示有效 ID 数、忽略的未知 ID、去重数量，可选择 **合并到收藏夹**（保留原收藏）或 **替换收藏夹**（用导入列表覆盖）。

![收藏夹](docs/screenshots/15-favorites.png)

### 固定球员 ID 与导入导出字符串格式
每个球员版本页都有一个固定的公开 **球员 ID**：`id` = 数据源 URL path 的 slug（与原有 `key` 相同），例如 `victor-wembanyama`、`stephen-curry`、`luka-doncic`；前端数据 `public/data/nba2k27.json` 的每位球员都带 `id` 字段，构建脚本会校验其为小写字母/数字/连字符。

**阵容导出（`SCOUT27-LINEUP`，8 段以 `|` 拼接，球员 ID 以 `,` 拼接）**

```text
SCOUT27-LINEUP|1|<URL编码的阵容名称>|<人数上限>|<90档目标>|<80档目标>|<70档目标>|<id1>,<id2>,...
```

示例（名称「三分大队」URL 编码为 `%E4%B8%89%E5%88%86%E5%A4%A7%E9%98%9F`）：

```text
SCOUT27-LINEUP|1|%E4%B8%89%E5%88%86%E5%A4%A7%E9%98%9F|10|96|85|75|victor-wembanyama,luka-doncic,stephen-curry,nikola-jokic
```

- 导出单个阵容：在阵容编辑器点「导出阵容」，弹窗展示字符串，支持 **复制到剪贴板** 与 **下载 .txt**。
- 导出全部阵容：在阵容首页点「导出全部」，**每个阵容一行**；导入支持粘贴多行，一次预览并导入多个阵容。
- 导入阵容：**阵容首页与阵容编辑器工具栏都提供「导入阵容」按钮**；解析校验格式/版本/名称/人数/目标范围；显示预览（名称、人数、三档目标、有效球员数、忽略的未知 ID 数、去重 ID 数）。未知 ID 与重复 ID 会被跳过并给出提示；导入是 **新增阵容**，不会覆盖已有阵容。
- `V1` 格式版本保留未来扩展空间；所有内部状态字段如 ID/容量/目标均通过解析函数严格验证。

**收藏夹导出（`SCOUT27-FAV`，3 段以 `|` 拼接）**

```text
SCOUT27-FAV|1|<id1>,<id2>,...
```

示例：`SCOUT27-FAV|1|victor-wembanyama,stephen-curry,luka-doncic`

- 导入校验前缀/版本与每个 ID；未知 ID 忽略、重复 ID 去重；合并保留现有收藏并追加新球员，替换用导入列表覆盖。
- 解析/编码函数在 [`src/lineups.ts`](src/lineups.ts)（`encodeLineup` / `parseLineupCode` / `encodeFavorites` / `parseFavoritesCode` 等）。

### 白天 / 夜间双主题（默认白天）
- **默认白天模式（Daylight / light）**：浅灰蓝背景 `#f3f6fb`、白色卡片、深色文字与暖橙主色；列表、球员详情、对比、收藏夹、阵容、所有弹窗与移动端均已适配。
- 页头右上角提供 **夜间模式 / 白天模式** 切换按钮（移动端保留图标按钮）；夜间模式为深海军蓝球探风格。
- 主题写入 `localStorage` 的 `scout27.theme.v1`（`light` / `dark`），刷新后保持；首次访问或存储异常时默认 `light`。
- 同时更新 `<meta name="theme-color">`、`color-scheme` 与 `data-theme` 属性；CSS 变量 + `html[data-theme="light"]` 完整覆盖，无第三方主题库。
- 截图：[白天首页](docs/screenshots/01-home.png) · [夜间首页](docs/screenshots/22-dark-home.png) · [白天球员详情](docs/screenshots/02-player-overview.png) · [白天阵容详情](docs/screenshots/11-lineup-detail-warnings.png)

### 列表悬浮信息（姓名体测 / 徽章分布）
- **鼠标经过球员姓名**：弹出体测悬浮卡（显示中文名 + 英文名），并列出：
  - 身高：`cm` 数值 + 英尺英寸（如 `224 cm / 7'4"`）
  - 臂展：`cm` 数值 + 英尺英寸（如 `244 cm / 8'0"`）
  - 体重：`kg` 数值 + 磅（如 `106 kg / 235lbs`）
  - 数据缺失时对应项显示 `—` / `暂无数据`；鼠标离开、点击姓名打开详情、页面/表格滚动或窗口尺寸变化时悬浮卡自动关闭。
- **鼠标经过徽章列**：弹出「徽章分布」悬浮卡，显示该球员**各等级具体徽章个数**：传奇 Legendary、名人堂 Hall of Fame、金 Gold、银 Silver、铜 Bronze 以及总计 Total Badges（示例文班亚马：0 / 6 / 9 / 9 / 9 / 33），徽章等级颜色取自数据 `meta.tiers`，计数对应 `player.bc` 与 `meta.badgeCountOrder`。
- 悬浮卡通过 React Portal 挂载到 `body`，`position: fixed` 自动避开视口边缘并优先显示在目标上方，z-index 135 不会被表格滚动容器裁剪；浅色/夜间主题分别适配。
- 截图：[姓名体测悬浮卡](docs/screenshots/29-hover-player.png) · [徽章分布悬浮卡](docs/screenshots/30-hover-badges.png)

### 初始加载与本地缓存
- **独立内联加载界面**：`index.html` 内置 `#boot-splash`（关键 CSS 内联，JS/CSS 包到达前即可显示），包含品牌 Logo、当前阶段、百分比、进度条、数据量说明与「首次加载后自动缓存到本地 · 再次访问离线可用」提示；夜间模式也有对应配色。
- **真实加载进度**：启动 → 检查 IndexedDB 本地缓存 → 下载球员数据（按已接收字节显示 MB）→ 解析校验 → 写入本地缓存 → 加载字体/界面资源 → 整理球探数据 → 全部就绪 100% → 才挂载 React 首页。至少展示约 0.9 秒，避免闪屏；失败时显示错误原因与「重新加载」按钮。
- **本地缓存（IndexedDB）**：数据库 `scout27-local-cache` / 对象仓库 `datasets` / 记录 `nba2k27`；保存完整 `players` 数组（2,294 个版本）、`meta`（筛选/属性/徽章/球队/别名等元数据）、`snapshot`、`count`、`savedAt`。首次在线加载完成后必须写入缓存成功才进入首页（浏览器禁用 IndexedDB 时尝试 localStorage 回退）。
- **再次进入缓存优先**：关闭浏览器重开后先读取 IndexedDB 缓存，不等待网络下载；即使数据接口不可用（断网）仍能显示完整首页。首页挂载后在后台静默请求最新数据，仅在 `generatedAt` / `snapshot` / 球员数量变化时更新缓存供下次访问使用；网络失败静默忽略，不清空已有缓存。
- 页头标识更新为「纯前端 · 本地缓存」。主题、收藏、阵容、对比、列设置仍在各自的 localStorage 键中持久化。
- 截图：[加载界面](docs/screenshots/23-boot-loading.png) · [缓存后首页](docs/screenshots/01-home.png)

### 版本与在线更新（当前版本 v1.0.2）
- **版本号**：应用版本来源为 [`app-version.json`](app-version.json)（当前 `version: "1.0.2"`、`frontendVersion: "1.0.2"`、`dataVersion: "1.0.1"`；v1.0.2 为前端功能更新，数据版本保持 1.0.1）；页头右侧始终显示当前前端版本 `v1.0.2`（移动端也可见）。
- **构建元数据**：`pnpm run build` 在 Vite 构建后由 [`scripts/write-build-meta.mjs`](scripts/write-build-meta.mjs) 生成 `dist/version.json`，包含 `version / frontendVersion / frontendHash / dataVersion / dataHash / buildId / builtAt / notes`。`frontendHash` 由 `index.html + src/** + app-version.json` 内容计算，`dataHash` 由 `public/data/nba2k27.json` 计算；运行时通过 Vite `define` 注入相同的版本与哈希常量（[`scripts/version-utils.mjs`](scripts/version-utils.mjs)）。
- **更新检测**：首页稳定后首次检查（约 1.1s），之后每 60 秒检查一次，并在窗口重新聚焦、页面回到前台、网络恢复在线时立即检查。请求 `version.json?_t=...`（`cache: no-store`），与当前 `__APP_VERSION__ / __APP_FRONTEND_HASH__ / __APP_DATA_VERSION__ / __APP_DATA_HASH__ / __APP_BUILD_ID__` 比较：
  - 前端变化：`version` 或 `frontendVersion` / `frontendHash` 不同 → 原因「前端更新」
  - 数据变化：`dataVersion` 或 `dataHash` 不同 → 原因「数据更新」
- **更新按钮**：检测到任一更新时，右下角显示悬浮按钮「发现新版本 vX.Y.Z」+「当前 v1.0.2 · 更新原因」+「立即更新」；移动端悬浮在底部导航上方。
- **点击更新流程**：重新获取最新 `version.json` → 绕过缓存下载最新 `data/nba2k27.json`（显示进度）→ 写入 IndexedDB 最新缓存 → 获取新版 `index.html` 并预取其中引用的新哈希 JS/CSS 资源 → 100% 后以新 `buildId` 作为 `__update` 查询参数刷新页面 → 加载新版前端并读取最新数据缓存，页头显示新版本号。更新过程中按钮显示目标版本与百分比；失败显示原因并可点击重试；原有收藏/阵容/主题等 localStorage 数据保留。
- **发布新版本**：修改 `app-version.json` 的 `version`（及需要时 `frontendVersion` / `dataVersion` / `updatedAt` / `notes`）→ `pnpm run build` 生成新的前端哈希与 `dist/version.json` → 部署新的 `dist` 目录。已打开的页面会自动检测到并出现更新按钮。
- **离线/容错**：`version.json` 请求失败（如离线）静默忽略，不影响当前使用；更新下载失败时保留当前版本与旧缓存；数据接口更新后仍会写入 IndexedDB。
- 截图：[发现新版本按钮](docs/screenshots/27-update-available.png) · [更新完成下一版本](docs/screenshots/28-update-complete-next.png)

## 运行

```bash
cd web
pnpm install
pnpm run dev        # 开发：http://127.0.0.1:5173
pnpm run build      # 类型检查 + 产出 dist/
pnpm run preview    # 预览构建产物：http://127.0.0.1:4173
```

### 重新生成前端数据

当 `../data/players.jsonl` / `../data/teams.jsonl` 更新后：

```bash
python3 ../crawl/build_web_data.py
# 产出 public/data/nba2k27.json（约 3.0 MB；2294 位球员 + 中英文词典 + 别名 + 属性元数据）
```

中英对照词典、球队/徽章/属性译名与球星中文别名位于 [`../crawl/web_i18n.py`](../crawl/web_i18n.py)；全量球员中文名映射由 [`../crawl/build_player_zh.py`](../crawl/build_player_zh.py) 生成到 [`../data/player_names_zh.json`](../data/player_names_zh.json)，构建前端数据时自动写入每位球员的 `nameZh`。

## 端到端验证

```bash
# 终端 A：先构建并启动预览
pnpm run build && pnpm run preview
# 终端 B
pnpm run test:e2e
```

`pnpm run test:e2e:all` 会依次运行两套 Playwright + 本机 Chrome 测试（需先启动 `pnpm run preview`）：

- [`scripts/e2e.mjs`](scripts/e2e.mjs)：**104 个断言** — 首屏 528 人、列表显示中文名（维克托·文班亚马 + Victor Wembanyama）、直接中文名搜索「文班亚马」、属性中英文搜索、双滑块筛选结果、中文别名/英文模糊搜索、URL 刷新复现、范围/位置/OVR/徽章/身高筛选、列设置、**列顺序与基础列设置（默认：球员 → 球队 → 位置 → OVR → 属性/徽章；10 项有序列表；隐藏/重新添加球队与位置；上下移动位置到球队之前；上移速度；拖拽徽章到第一列；刷新保持；scout27.columns.v2 有序数组；恢复默认；v1→v2 自动迁移；移动端 44px 10 项排序列表）**、**悬浮信息（姓名悬浮卡显示身高 224cm/7'4"、臂展 244cm/8'0"、体重 106kg/235lbs；离开消失；徽章悬浮卡显示传奇0/名人堂6/金9/银9/铜9/总计33；离开消失）**、详情中文/英文名与四个标签、收藏、4 人对比上限与高亮、**导出 CSV 入口已彻底移除**、无评分历史页；**主题默认 light、浅色背景/白色页头、点击切 dark、color-scheme、localStorage 持久化、刷新恢复、切回 light、移动端主题按钮可见**；移动端验证 viewport 禁止缩放、touch-action、输入框 16px、页面无横向撑大、**表格内部滚动 + 表头 sticky + 不透明排序表头 + 滚动 420px 后全部可见表头仍固定在顶部**、列设置底部抽屉（全宽贴底/遮罩/手柄/22px 复选框/44px 行高/完成关闭）、筛选抽屉、详情全屏；结果见 [`docs/e2e-result.json`](docs/e2e-result.json)。
- [`scripts/e2e-features.mjs`](scripts/e2e-features.mjs)：**76 个断言** — 导航与空阵容、新建阵容（默认 10 人 / 目标 95·85·75）、人数上限满员禁用、90/80/70 三档实际平均与超分提示（+1.5 / +0.5 / +3 / +4）、自定义目标随时消除/触发提示、70 分以下未计档、低人数超限提示、球员详情快速收藏、多阵容所在显示（同一球员同时在 2 个阵容）、从详情新建阵容并加入、快速加入已有阵容、阵容导出格式 8 段/固定 ID、刷新持久化、导入预览（未知 ID / 重复 ID 处理）、导入恢复目标、导出全部多行、收藏夹导出/合并导入/替换/持久化/移除。结果见 [`docs/features-e2e-result.json`](docs/features-e2e-result.json)。
- [`scripts/e2e-cache.mjs`](scripts/e2e-cache.mjs)：**20 个断言** — 独立加载界面可见、加载中显示阶段/百分比/详情/进度条、未完成时不显示首页、首次加载缓存写入 IndexedDB 完整 2,294 个版本 + 元数据 + 快照 + 时间戳、页头显示本地缓存；**关闭浏览器后重新打开并阻断数据接口**时，加载界面走本地缓存阶段、离线仍渲染 528 位现役球员、复用同一份缓存无需重新下载、缓存路径快于首次下载、无脚本错误。结果见 [`docs/cache-e2e-result.json`](docs/cache-e2e-result.json)。
- [`scripts/e2e-update.mjs`](scripts/e2e-update.mjs)：**21 个断言** — 动态读取当前 `app-version.json` 版本并真实构建两个 dist（当前 **v1.0.2** 与下一版本 **v1.0.3**）；当前页头显示 v1.0.2 且无更新时不显示按钮；部署下一版本后显示「发现新版本 v1.0.3」及「当前 v1.0.2 · 前端更新 + 数据更新」；点击后进入进度状态并显示目标版本；验证重新请求 `version.json`、绕过缓存下载数据、获取新版 `index.html` 并预取新 JS/CSS；重载后 URL 含新 buildId、页头显示 **v1.0.3**、528 位现役球员正常渲染、IndexedDB 缓存 `savedAt` 更新且 2,294 个版本完整、收藏保留、不再显示更新按钮、无控制台错误；测试结束后最终 `dist` 自动恢复为当前 v1.0.2。结果见 [`docs/update-e2e-result.json`](docs/update-e2e-result.json)。
- 四套测试同时监听 console error / pageerror / 请求失败 / HTTP≥400（离线缓存测试仅允许被阻断的数据请求失败）：**221 项断言全部通过，0 脚本错误**。

## 目录

```text
web/
├── index.html
├── public/
│   ├── data/nba2k27.json       # 编译后的前端数据包
│   └── favicon.svg
├── src/
│   ├── App.tsx                 # 数据加载、筛选状态、URL 同步、收藏/对比/导出
│   ├── filters.ts              # 纯函数筛选/排序/模糊搜索/URL 编解码
│   ├── lineups.ts              # 阵容计算、档位均值/超限判断、固定 ID 导入导出编解码
│   ├── dataCache.ts            # 数据集 IndexedDB 缓存、网络下载进度、后台刷新
│   ├── updater.ts              # 版本清单获取/比较、最新数据与前端资源预取、更新切换
│   ├── useAppUpdate.ts         # 定时/聚焦更新检查与更新进度状态 Hook
│   ├── types.ts
│   ├── icons.tsx
│   ├── index.css               # 全套设计系统与响应式样式
│   └── components/
│       ├── Sidebar.tsx         # 筛选侧栏
│       ├── ResultsTable.tsx    # 结果区、工具栏、列设置、筛选 chips
│       ├── PlayerDrawer.tsx    # 球探报告（概览/属性/徽章/热区）
│       ├── CompareModal.tsx    # 4 人对比
│       ├── LineupsView.tsx     # 阵容首页 + 阵容编辑器（三档目标/均值/提示）
│       ├── FavoritesView.tsx   # 收藏夹卡片视图
│       ├── Dialogs.tsx         # 新建阵容/导出字符串/导入解析/球员选择器
│       ├── RangeSlider.tsx     # 双滑块
│       └── Bits.tsx            # 头像/OVR/等级/空状态等
├── scripts/
│   ├── e2e.mjs                 # 原有功能 + 移动端优化 + 主题 + 固定表头 + 列设置 + 悬浮信息 104 项端到端测试
│   ├── e2e-features.mjs        # 阵容/收藏夹/导入导出 76 项端到端测试
│   ├── e2e-cache.mjs           # 启动加载界面与 IndexedDB 跨浏览器会话缓存 20 项测试
│   ├── e2e-update.mjs          # 当前版本 → 下一版本 双构建在线更新 21 项测试
│   └── smoke.mjs               # 首屏冒烟测试
├── docs/                       # 截图与 e2e 结果
└── dist/                       # 最新构建产物（可直接静态托管）
```

## 设计说明

- **白天（默认）/ 夜间双主题「球探工作台」**：白天为浅灰蓝背景 + 白色卡片 + 深色文字，夜间为深海军蓝；暖橙主色 + 冰蓝数据色，OVR、徽章等级、涨跌箭头均有语义颜色；纯 CSS/SVG 实现，无图片 Logo 依赖。
- 数据全部来自本地 `public/data/nba2k27.json`，不请求 2kratings.com 或任何第三方服务；静态 `dist/` 可部署到任意静态托管。
- 本地持久化键：`scout27.theme.v1`（`light` 默认 / `dark`）、`scout27.favorites.v1`（收藏）、`scout27.lineups.v1`（阵容）、`scout27.compare.v1`、`scout27.columns.v2`（旧 `scout27.columns.v1` 自动迁移）；完整球员数据集缓存在 IndexedDB `scout27-local-cache` / `datasets` / `nba2k27`（禁用 IndexedDB 时回退 `localStorage` 的 `scout27.dataset.fallback.v1`）；可清除浏览器站点数据重置。
- 解析与导出严格遵守数据范围：不包含历史评分、其它版本关系、队友关系；前端也不展示这些模块（仅当前版本的范围标签与可得字段）。
