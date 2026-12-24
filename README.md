# 2KRatings — NBA 2K27 全量球员数据

数据来源：<https://www.2kratings.com/>（2026-12-24 抓取快照，站点时区无关，按抓取时刻为准）。

## Web 产品：SCOUT27 球探工作台

`web/` 目录是基于本数据集构建的纯前端产品（React + TypeScript + Vite，无后端）；1,601 位球员全部提供中文名 + 英文名双语显示（映射见 [data/player_names_zh.json](data/player_names_zh.json)）。默认展示现役 528 人，支持范围/球队/位置/OVR/35 项属性/徽章/身体条件筛选、中英文模糊搜索、排序、列设置、球员球探报告（雷达图 / 属性 / 徽章 / 热区半场图）、最多 4 人对比、自定义表格列显示与列顺序（球队、位置、OVR、属性、徽章均可显示/隐藏、拖拽/上下移动并本地持久化）、姓名悬浮显示身高/臂展/体重、徽章悬浮显示各等级徽章个数与移动端适配（固定表头、禁止页面缩放、列设置底部抽屉）；**默认白天浅色主题，可一键切换深色夜间模式并持久化**。首屏提供带阶段与百分比的加载界面，完整数据集（2,294 个球员版本）首次加载后写入 IndexedDB 本地缓存，关闭浏览器重开（即使断网）仍可直接读取数据。应用当前版本为 **v1.0.2**，支持前端或数据更新检测：发现新版本时显示更新按钮，点击获取最新前端与球员数据并自动切换显示新版本。产品还包含：**多阵容管理**（人数上限、90/80/70 三档目标平均分默认 95/85/75、超分实时提示、球员可同时加入多个阵容、详情显示所在阵容与快捷加入）、**收藏夹**（独立视图、快速收藏），以及阵容与收藏夹的**固定球员 ID 字符串拼接导入导出**。

- 本地预览：<http://127.0.0.1:4173/>
- 说明与截图：[web/README.md](web/README.md)
- 重建前端数据：`python3 crawl/build_web_data.py`；中英对照词典：[crawl/web_i18n.py](crawl/web_i18n.py)

范围：**NBA 2K27 全量，不含 WNBA**（按追加要求剔除）。包含现役 NBA、自由球员、All-Time、Classic、All-Decade，以及 G League / FIBA / 全明星球队名单中出现的球员版本页。

明确排除：**历史评分表（Ratings Over the Years）**、**其它版本关系（Other Versions）**、队友关系。`raw/html` 中的原始页面归档为网页原样副本，仅作回溯；`data/` 下的解析与导出结果不包含这些字段。

## 1. 数据规模

| 指标 | 数量 |
|---|---:|
| 唯一球员版本页（player versions） | **2,294** |
| 去重后的球员姓名 | 1,601 |
| 球队 / 名单页 | 166 |
| 球队名单行（team roster rows） | 2,164（对应 2,039 个球员版本页） |
| 发现页复核（lists + countries） | 248 个页面，未发现额外漏页 |

球员版本类型（`page_type`）：

| page_type | 含义 | 页面数 | 唯一姓名 |
|---|---|---:|---:|
| `current` | 现役 / 当前版本（含 G League 等现役名单出现的 base slug） | 528 | 528 |
| `free_agent` | 自由球员页 | 154 | 154 |
| `all_time` | All-Time 球队版本 | 457 | 384 |
| `classic` | 经典年份球队版本 | 1,067 | 793 |
| `all_decade` | All-Decade 版本 | 88 | 80 |
| **合计** | | **2,294** | **1,601** |

球队类型分布：`current` 30、`classic` 66、`all_time` 30、`all_decade` 6、`g_league` 30、`all_star` 2、`fiba` 1、`free_agency` 1，共 166。

逐项行数：

| 表 / 文件 | 行数 | 说明 |
|---|---:|---|
| `players` | 2,294 | 每行一个球员版本页 |
| `player_attributes` | 80,290 | 2,294 × 35 个属性格；非空数值 72,278 |
| `player_category_ratings` | 20,407 | 6 大评分 + Intangibles + Potential + Total Attributes |
| `player_badges` | 21,878 | 1,757 个页面有徽章；53 种徽章名 |
| `player_hot_zones` | 9,548 | 682 个页面 × 14 个热区；其余页面站点未发布热区 |
| `teams` | 166 | |
| `team_rosters` | 2,164 | 球队页名单表（含队伍版本、OVR、3PT、DNK、名单属性 data-*） |

## 2. 交付文件

```text
nba2k27-data/
├── README.md
├── data/
│   ├── nba2k27.sqlite          # 推荐主库；24 MB，7 张表 + 索引
│   ├── players.jsonl           # 每行一个球员版本（嵌套结构），16 MB
│   ├── teams.jsonl             # 166 个球队页
│   ├── team_rosters.jsonl      # 2,164 条名单行（含 roster_attributes）
│   ├── validation_report.json  # 机器可读校验报告
│   └── csv/
│       ├── players.csv         # 宽表：bio/评分/类别/徽章计数/热区计数 + 35 属性及其 delta
│       ├── attributes.csv      # 长表：每球员 × 属性一行
│       ├── category_ratings.csv
│       ├── badges.csv
│       ├── hotzones.csv
│       ├── teams.csv
│       └── team_rosters.csv
├── raw/
│   ├── html/                   # 2,460 个 gzip HTML：2,294 球员页 + 166 球队页（已剔除 WNBA）
│   ├── discovery_html/         # 248 个 lists/countries 页面，用于漏页复核
│   ├── sitemaps/               # 原始 sitemap XML（NBA 相关）
│   └── discovery/              # 分类索引页快照
├── crawl/                      # 抓取、解析、导出、校验脚本
└── .state/                     # 内部进度/解析报告（可删除）
```

## 3. JSONL 球员记录字段

每条 `data/players.jsonl` 记录包含：

- 标识：`key`（URL path 生成的稳定键，如 `jayson-tatum`）、`url`、`site_player_id`（来自 Compare 按钮的 WordPress ID，缺失为 `null`）、`name`、`title`。
- 分类：`league`（均为 `NBA`）、`page_type`、`version_label`（如 `Current Boston Celtics` / `2012-13 Miami Heat` / `All-Time Los Angeles Clippers`）、`team_name`、`team_slug`。
- 资料：`nationality`、`jersey`、`positions`（数组，如 `["PF","SF"]`）、`archetype`、`height_display`/`height_cm`、`weight_display`/`weight_lbs`/`weight_kg`、`wingspan_display`/`wingspan_cm`、`years_in_league`、`years_in_league_label`、`birthdate`、`birthdate_iso`、`hometown`、`prior_to`。
- 总评：`overall`、`rating_available`、`overall_delta`（站点最新评分更新说明里的 OVR 变化；无该说明则为 `null`，不是历史评分序列）。
- 属性：
  - `categories`：`outside_scoring` / `athleticism` / `inside_scoring` / `playmaking` / `defense` / `rebounding` / `intangibles` / `potential` / `total_attributes`，各含 `category`、`grade`、`grade_numeric`（能转数值时）、`delta`。
  - `attributes`：固定 35 个键，值为 `{label, value, delta, category}`；站点显示 `--` 时 `value` 为 `null`。
- 徽章：`badge_counts`（`legendary` / `hall_of_fame` / `gold` / `silver` / `bronze` / `total`）；`badges` 为数组 `{name, category, tier, description}`，保留站点的名次顺序；若站点把同名徽章列在两个等级，按原样保留两条（共 7 组，总数与站点汇总一致）。
- 热区：`hot_zones` 为 14 个固定区域的字典（`under_the_basket`、`close_left`、…、`three_right`），值为 `hot` / `neutral` / `cold`；站点未发布热区的版本为 `null`。

属性键（35 个）：
`three_point_shot`, `mid_range_shot`, `close_shot`, `free_throw`, `offensive_consistency`, `shot_iq`, `speed`, `strength`, `agility`, `vertical`, `hustle`, `stamina`, `overall_durability`, `layup`, `driving_dunk`, `standing_dunk`, `post_hook`, `post_fade`, `post_control`, `draw_foul`, `hands`, `ball_handle`, `speed_with_ball`, `pass_accuracy`, `pass_vision`, `pass_iq`, `block`, `steal`, `pass_perception`, `interior_defense`, `perimeter_defense`, `defensive_consistency`, `help_defense_iq`, `defensive_rebound`, `offensive_rebound`。

## 4. SQLite 模式（`data/nba2k27.sqlite`）

- `meta(key, value)`：来源、范围、排除项、生成时间、计数。
- `teams(key, slug, url, name, title, league, team_type, roster_count, best_overall)`
- `players(...)`：每版本一行，含 bio、team、`overall`、`rating_available`、`overall_delta`、徽章各等级计数、热区计数、`extra_json`。
- `team_rosters(team_key, player_key, ..., roster_attributes_json)`：球队页名单原始属性值（`data-*`，用于交叉校验）。
- `player_category_ratings(player_key, category_order, category_key, category, grade_text, grade_numeric, delta)`
- `player_attributes(player_key, attr_order, attribute_key, attribute, category, value, delta)`
- `player_badges(player_key, badge_order, name, category, tier, description)`
- `player_hot_zones(player_key, zone_order, zone, status)`

外键与 `integrity_check=ok`、`foreign_key_check` 0 违规已校验通过。

## 5. 数据质量与边界情况

- **抓取**：2,294 / 2,294 球员页、166 / 166 球队页、248 / 248 复核页全部抓取成功，0 失败。
- **来源去重**：sitemap 提供 2,272 个 NBA 球员页；球队名单额外发现 22 个 sitemap 未收录版本页，合并为 2,294。lists/countries 额外扫描未新增页面。
- **站点本身缺评分**：232 个页面（classic 227、all_time 5）的 OVR 显示 `Rating Unavailable` / `--`，已保留为 `overall=null`、`rating_available=false`；其中 4 个页面站点仍给出部分数值属性（1 个仅 9 项、3 个 34 项），按其原始发布保留。
- **个别属性单元格缺失**：2062 个可评级页面中 2059 个 35 项全有数值，3 个页面站点把 `Agility` 显示为 `--`（`andre-iguodala-2015-16-golden-state-warriors`、`andre-iguodala-2016-17-golden-state-warriors`、`bill-russell-all-time-boston-celtics`）。
- **Potential 缺失**：7 个可评级页面站点未给出 Potential 卡片（andre-iguodala 两版、bill-russell、dick-barnett 两版、jeff-ayres、lamar-odom）。
- **资料字段缺失**（站点本身没有该行）：Weight 210 页、Wingspan 295 页、Nationality 3 页、Jersey 2 页；`team_name` 均有值（`marjon-beauchamp` 页无 Team 行，用 Compare 按钮 `data-team` 回填为 `Free Agent`）。
- **热区**：仅 `current`（528）和 `free_agent`（154）页面发布，共 682 页、9,548 个区域状态；其余类型为 `null`，不是丢失。
- **历史/关系字段**：解析结果不包含 `rating_history`、`other_versions`、`teammates`。
- **徽章等级识别**：图标文件名带 `-gold/-silver/-bronze/-hof` 后缀；无后缀图标（如 `50-unpluckable.png`）对应 Legendary 等级（67 个页面逐一与站点汇总 `Legendary Badges` 数量核对一致）。最终徽章分等级计数全部与站点汇总一致（0 mismatch）。

## 6. 独立校验结果（`data/validation_report.json`）

- `errors: 0`，`warnings: 0`。
- SQLite：`integrity_check=ok`，`foreign_key_check=0`，7 张表行数与 JSONL 全部一致。
- 徽章：22,878 条明细的页面总数、各等级数量全部与站点页面汇总一致。
- 热区：682 个页面全部恰好 14 个有效状态。
- **球队名单 ↔ 球员详情页交叉核对**（名单行内嵌的 `data-*` 属性与球员页解析值对比）：
  - `overall`：2,164 / 2,164 一致
  - `three_point` / `driving_dunk`：各 2,164 / 2,164 一致
  - 35 项属性逐值比对：**75,737 个值全部一致**
  - `potential`：2,157 个有值项全部一致；`intangibles`：2,164 / 2,164 一致。

## 7. 复现

抓取依赖本机 Google Chrome（有界面、隔离 user-data-dir、远程调试端口 9334，通过 CDP 驱动；无头模式会卡在 Cloudflare 验证）。主要步骤：

```bash
python3 crawl/build_queues.py          # 生成 NBA 球队/球员种子队列（不含 WNBA）
node crawl/crawl.mjs --manifest .state/team_queue.jsonl   --status .state/team_status.jsonl   --workers 3
python3 crawl/parse_teams.py           # 球队页 -> teams/team_rosters
python3 crawl/merge_rosters.py         # sitemap ∪ 球队名单 -> player_queue.jsonl
node crawl/crawl.mjs --manifest .state/player_queue.jsonl --status .state/player_status.jsonl --workers 4
python3 crawl/parse_players.py --workers 6
python3 crawl/export.py
python3 crawl/validate.py
```

速率提示：抓取页面的 Chrome 标签结束时应由脚本正常关闭；若中途强杀进程，旧标签可能残留占用 CPU，清理本轮专用 Chrome 进程后断点续跑即可（状态按页写入 `.state/*_status.jsonl`）。

## 8. GitHub 仓库说明

本仓库包含完整抓取/解析脚本（`crawl/`）、结构化数据集（`data/`，含 SQLite、JSONL、CSV 与中文名映射）、前端源码与文档（`web/`）、当前版本 **v1.0.2**。

以下内容不纳入 Git，保留在本地或可通过构建/抓取脚本重新生成：`web/node_modules/`、`web/dist/` 生产构建、`web/docs/screenshots/` 截图、`.state/` 抓取内部进度与日志、`raw/html/`、`raw/discovery_html/`、`raw/discovery/`、`raw/sitemaps/` 等大型原始抓取归档；轻量参考词典 `raw/reference/` 已保留。部署前在 `web/` 运行 `pnpm install && pnpm run build` 生成 `dist/`；截图可通过 `pnpm run test:e2e:all` 重新生成。
