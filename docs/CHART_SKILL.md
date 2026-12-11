# 专业绘图 Skill 接入

2026-12-09 已接入应用里的千问执行器，无需新的 API Key、空间或绘图服务。刷新 `voice.html` 或 `analysis.html` 即可使用。

## 选型与来源

采用 [Microsoft Flint](https://github.com/microsoft/flint-chart) 的 [chart-author skill](https://github.com/microsoft/flint-chart/blob/main/agent-skills/flint-chart-author/SKILL.md) 方法，使用本地 `flint-chart@1.2.1` 语义编译器，加上本项目的篮球统计与视觉适配层。它能将语义图表规格编译为现有的 ECharts，数据不需发送给额外绘图服务。

| 对比方案 | 本项目的取舍 |
| --- | --- |
| Microsoft Flint chart-author | 首选：模型负责意图和设计，本地编译器与工具负责确定性执行 |
| [AntV chart-visualization-skills](https://github.com/antvis/chart-visualization-skills) | `chart-visualization` 通过远端服务生成静态图，不适合当前点选及连续高亮；其 G2 路线需要迁移渲染与交互层 |
| [Dreambase ECharts skill](https://github.com/DreambaseAI/skills/tree/main/skills/dreambase-echarts) | ECharts 编写指南有用，但宿主生命周期不同，也不提供相同语义编译层 |

这次没有只把 skill 安装到 Codex 的个人目录：应用内千问模型会在规划时读取仓库自己的技能上下文。官方技能的审阅快照与 MIT 许可保存在 `project/src/backend/skills/court-chart-author/upstream/`，固定来源为 Microsoft 仓库提交 `26fb044f2250dfe284cda0095176af321a4f67b9`。运行时使用针对本项目工具协议适配的简短技能，而非将上游所有说明不加区分地放入提示词。

## 实际调用链

```text
现有千问 ASR → 千问 Plus / Max + 按需加载绘图 skill
                         ↓
               受控 Plan（查询、图形、design）
                         ↓
             校验 → SQLite 查询、参照统计
                         ↓
             宿主转换 ChartAssemblyInput
                         ↓
         本地 Flint 编译 → ECharts 视觉与交互适配
                         ↓
           当前页面绘制、追问、撤销、恢复
```

| 位置 | 职责 |
| --- | --- |
| `backend/chart_skill.py` | 缓存加载主技能；当前图或指令涉及雷达/能力画像/百分位时追加领域规范，无新增固定模型调用 |
| `backend/skills/court-chart-author/SKILL.md` | 运行时图形选择、设计与连续调整指令，`references/radar.md` 提供领域规则 |
| `backend/semantics.py` 的 `ChartDesign` | 白名单设计字段，不允许任意代码、HTML、SQL 或远程图片地址 |
| `backend/agent.py` | 将设计、指定对象样式和查询分开处理；复合要求可在一次操作中完成 |
| `backend/chart_design.py` | 工具计算参照、百分位、中位线及缺失信息，模型不编造数值 |
| `charts/flint-entry.js` | 真实数据转换、语义编译、编译缓存，以及宿主设计适配 |
| `analysis-view.js` | 保留稳定ID、排序、点选、框选、独立对象颜色、原值提示与响应式布局 |

上述代码路径均相对 `project/src/`。编译后仍由宿主绑定工具验证过的数值与ID，避免图形模板二次聚合改变数据含义。

当前编译覆盖散点、柱、线、面积、饼/环、雷达和热图；宿主已分箱的直方图编译为柱图。已算好五数概括的箱线图与表格继续使用本地渲染。**本次未直接开放 Flint 在所有后端的全部图类。**

版本核验发现：当前 npm 包的 ECharts assembler 不会应用 `theme_spec`。本项目的三套主题由受控设计适配层提供，没有宣称接入 Flint 全部主题。浏览器继续使用现有 ECharts 6.0.0；编译包不包含第二套 ECharts、Vega、Plotly 或 Chart.js。

## 可说的要求

```text
为哈登绘制2025赛季五维雷达图，用场均得分、篮板、助攻、三分命中率和真实命中率，显示联盟数值百分位及参照中位线
加入东契奇比较，采用蓝橙配色
把网格改成圆形，取消填充，轮廓加粗到3，把哈登高亮为橙色
把东契奇高亮成蓝色，并放大一点、调亮一些，保留哈登的颜色
切回原始值的独立轴，保留联盟参照
展示场均得分前20名，用水平柱图、柔和金色和数值标签
撤销
```

`2025` 是数据库中的赛季结束年，即 2024–25 赛季。技能不会擅自增加出场门槛、更换赛季或补出数据库没有的指标。

| design 字段 | 可选值 | 用途 |
| --- | --- | --- |
| `theme` | `court` / `editorial` / `colorblind` | 深色球场配色 / 金蓝刊物风格 / 蓝橙及符号线型区分 |
| `radar_scale` | `reference` / `percentile` | 独立原值轴 / 数值百分位0–100 |
| `radar_scope` | `league` / `query` | 同范围联盟参照 / 当前查询群体参照 |
| `radar_shape` | `polygon` / `circle` | 多边形或圆形网格 |
| `show_reference` | boolean | 参照中位线 |
| `area_opacity` | 0–0.5 | 填充，0表示无填充 |
| `line_type` | `solid` / `dashed` / `dotted` | 线型 |

`colors`、`color`、`line_width`、`labels`、`legend`、`font_size`、`background` 等沿用已有字段，用户明确样式优先于主题。附图可以有独立 `design`，继承全局未覆盖的部分。

## 雷达统计口径

- 能力比较建议3–6维、数值百分位；指定原值时用独立轴。上限8维，兼容历史两维图。
- 联盟参照保留赛季/赛段、数据集、粒度、聚合/派生规则及明确数值筛选，移除姓名/球队、排序与前N截断；查询群体参照只移除排序与前N截断。记录数、粒度与筛选保留在API元数据中，未自动剔除低出场球员。按用户要求，成图不显示大段说明，底部只留简短数据来源。
- 原值轴按参照群体最值取整并包含负值，高亮不会用选中球员的最大值重设尺度。
- 百分位按各维非缺失值计算，公式 `100 × (平均秩−1)/(有效样本数−1)`；并列取中位秩，单样本为50。它是数值排序，不是综合能力，外圈不总表示更优秀。
- 原值仍在悬浮提示与明细中。缺失不补零，不完整记录不画虚假轮廓，完整数量保留在元数据；全部不完整则拒绝绘制、保留原图。中位线不是球员，不分配真实记录ID。
- 交易合并、On-Off/BPM不可直接跨队平均等原规则有效；同名分队/跨季图例补充球队与赛季，避免平均合并。

## 首次部署与验收

以下步骤适用于 macOS/Linux。使用 Python 3.11+；编译时建议 Node.js 22/24 LTS 和 npm。本机核验环境为 Python 3.14、Node.js 24。普通运行已有编译产物时无需 Node.js。

1. 克隆完整仓库，进入根目录。`project/data/` 原始快照也必须保留；SQLite和本机 `.env` 不在Git中。

   ```bash
   git clone https://github.com/TurningLight/basketPlayer.git
   cd basketPlayer
   python3 -m venv .venv
   .venv/bin/python -m pip install -r project/src/backend/requirements-lock.txt
   test -f .env || cp .env.example .env
   chmod 600 .env
   ```

2. 本地编辑 `.env`，配置 `DASHSCOPE_API_KEY`、`QWEN_BASE_URL`、`QWEN_ASR_WS_URL`；同一百炼业务空间开通模板中三个模型的调用权限。参见 [API获取与配置](API_SETUP.md)。skill不需要新增变量；不要把已有 `.env` 用模板覆盖，也不要提交真实凭证。

3. 完整仓库已带编译产物，可直接启动：

   ```bash
   PYTHONPATH=project/src .venv/bin/python -m backend
   ```

   启动程序在 `database/` 自动从本地源快照建立数据与会话库。保持终端服务运行，打开 `http://127.0.0.1:8000/analysis.html`；语音入口为 `/voice.html`。同一个8000端口只运行一个服务。

4. 在文字分析输入“为哈登绘制2025赛季五维雷达图，维度为场均得分、场均篮板、场均助攻、三分命中率、真实命中率，使用联盟百分位”。继续输入“加入东契奇比较，蓝橙配色”，再输入“网格改为圆形，取消填充，把哈登高亮为橙色”。确认图形、原值明细与后续修改生效。这些自由指令需要云端模型；`AGENT_MODE=local` 仅有有限规则。

5. 浏览器开发者工具中，图表容器的 `data-chart-compiler="flint-chart@1.2.1"` 表示使用本地编译适配；箱线概括走 `native-summary`，表格走本地DOM。`/api/health` 只能确认配置存在与服务运行，不能单独证明云模型鉴权成功。验收请求会按百炼账户额度或计费规则消耗用量。

### 部署文件清单与排障

保留整个 `project/`，包含后端Python、`backend/skills/court-chart-author/` 的Markdown与MIT许可、前端HTML/JS/CSS、vendor编译产物与许可证、字体和真实数据；保留仓库根目录 `package.json`、`package-lock.json` 供后续重建。不要把该应用skill只装到 `~/.codex/skills`，应用不会从个人目录读取它。

| 现象 | 处理 |
| --- | --- |
| 找不到 `SKILL.md` 或参考文件 | 恢复完整 `project/src/backend/skills/court-chart-author/`，重启后端 |
| “专业绘图组件未加载”或编译脚本404 | 检查vendor产物、HTML加载顺序；必要时按下文重建，刷新缓存 |
| `npm ci` 或构建失败 | 确认从仓库根目录执行、Node/npm可用且可访问npm registry；保留锁文件，不用全局Flint替代 |
| npm提示esbuild安装脚本待审核 | 若构建成功可直接继续；若报esbuild原生程序缺失，检查该锁定包后运行 `npm approve-scripts esbuild`（支持此命令的npm），重新运行 `npm ci` 和构建 |
| 401/403/模型不可用 | 检查同一百炼地域、空间、Key、模型权限/额度；与skill本身无额外账户关系 |
| 8000端口占用 | 停止重复进程，或在 `.env` 设置 `COURT_ATLAS_PORT` 并使用对应URL |
| 更新技能后模型行为未变化 | 重启后端清除技能文件缓存；前端更新另需刷新页面 |
| 只有静态页面、API 404 | 使用Python后端启动，不能用静态文件服务器替代完整服务 |
| 远程访问时麦克风不可用 | 远程网页使用HTTPS，反向代理同时转发 `/api/asr` WebSocket；localhost可本地测试 |

默认服务只绑定 `127.0.0.1`。如果部署到服务器，按已有运维方式让进程常驻、将完整站点与 `/api/` 代理到该后端；远程麦克风要求HTTPS。仓库当前没有用户认证层，外网公开访问前应配置访问控制，避免共享Key被公开调用。

## 构建、启动与维护

编译产物、MIT许可、构建脚本与 npm 锁文件已随仓库保存。普通启动无需先执行 Node 构建。改适配层或升级依赖时运行：

```bash
npm ci
npm run build:charts
npm run test:charts
PYTHONPATH=project/src .venv/bin/python -m unittest discover -s project/src/backend/tests
PYTHONPATH=project/src .venv/bin/python -m backend
```

构建脚本检查不打包渲染引擎，生成 `project/src/vendor/flint-LICENSE.txt`。当前增量约347 KiB，gzip约113 KiB；服务未配置传输压缩，gzip仅表示可压缩体积。运行时不访问 CDN/MCP/额外绘图服务。

改后端技能、协议或 `.env` 后重启后端，改JS后刷新页面。升级需一起检查包版本、技能快照、Plan映射、构建及图形回归，不能假定最新上游文档与当前协议相同。

正常请求不因skill增加模型往返；结构化输出无效时纠正一次，仍失败保留页面并报错。原有数据/实体校验修正及30秒总超时保留。当前验证边界见 [M3](../proof-material/M3-原型与数据核验.md)；部署后按本文验收步骤复测，图形回归测试位于 `tests/analysis-view.test.cjs`。
