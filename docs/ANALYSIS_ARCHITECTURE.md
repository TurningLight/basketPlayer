# 通用数据分析与语音可视化框架

## 已交付范围

- 赛事总览只保留每日赛程及其原筛选器；原球队对比、球员散点、主场地图和底部悬浮导航不再加载。
- 数据迁入 `database/nba.sqlite3`，会话与版本存入 `database/analysis.sqlite3`。
- `database/README.md` 在导入和每次会话写入后原子更新。未来写入入口必须调用 `refresh_inventory()`；绕过程序直接修改 SQLite 后可运行 `PYTHONPATH=project/src .venv/bin/python -m backend.inventory` 刷新清单。
- 动态分析支持散点/气泡、排名柱图、折线、面积、饼图、环图、雷达、热图、直方、箱线、明细表，以及最多主图+4附加图的现场组合。附加图可共享查询或使用独立数据集查询。
- 图表类型及轴可由模型决定，程序只解释经过校验的视图规格。不是每轮让模型生成和执行整页 JavaScript。
- 语音页面待机保留粒子和单个麦克风；停止录音后它们缩小移向左侧，右侧圆角窗口在原页生成结果。同一个会话支持连续语音追问、框选、撤销、明细与 CSV 导出，session 链接支持刷新恢复。

## 借鉴 Data Formulator 的具体部分

参考 [microsoft/data-formulator](https://github.com/microsoft/data-formulator) 的 Data Threads、语义化图表规格、数据变换与视觉展示分离，以及基于当前视图继续修改的方式。此实现为独立编写的轻量框架，不是对该仓库整体移植；尚不具备其完整连接器和任意分析能力。

```mermaid
flowchart LR
    A[语音 / 文字] --> B[千问 ASR]
    B --> C[LangGraph inspect]
    C --> D[Plus 解释 / Max 可选规划]
    S[本地绘图 skill / 雷达规范] --> D
    D --> E[Plan schema 校验]
    E --> F[只读查询与实体解析]
    F --> G[视图规格 / 局部修改]
    G --> K[Flint 本地语义编译 / 设计适配]
    K --> H[ECharts 渲染]
    H --> I[渲染结果与选中记录ID]
    I --> C
    G --> J[SQLite 会话版本与数据清单]
```

## 绘图 Skill 的部署与职责

绘图 skill 随应用部署。后端 `chart_skill.py` 为现有 Plus / Max 的系统上下文注入 `skills/court-chart-author/SKILL.md`，雷达需求按需追加参考；`ChartDesign` 校验受控设计字段，`chart_design.py` 在工具层计算参照分布。前端用 `charts/flint-entry.js` 转成 Flint 语义输入并本地编译；稳定ID、数据绑定、主题、框选/撤销仍由应用负责。它没有增加一个单独的绘图模型或远程绘图服务。

部署需保留完整 `project/`，尤其后端的技能Markdown/许可与前端 `vendor/flint-compiler.min.js`、`flint-LICENSE.txt`。普通运行无需Node构建；修改编译适配层时在仓库根目录执行 `npm ci && npm run build:charts`，随后运行 `npm run test:charts` 与现有Python测试。后端依赖可用 `requirements-lock.txt` 安装，百炼配置沿用 `.env.example`，skill无独立Key。完整首次部署步骤见 [README](../README.md#绘图-skill-部署教程) 和 [专业绘图接入](CHART_SKILL.md#首次部署与验收)。

## 为什么选择 SQLite

当前约 1.4 万条球员统计、2.2 万场赛程，表关联和统计简单；本地部署不需要独立数据库服务。SQLite 原生支持索引、事务、视图和 WAL，便于保存会话版本及完整数据指纹。数据与会话分库，业务快照读连接为只读。将来多人高并发写入可迁移 PostgreSQL；无需现在引入向量库。

## 数据语义

| 表 / 视图 | 内容 |
|---|---|
| teams / team_seasons | 球队名称、队徽、城市、球馆和坐标；含原地图历史坐标修正 |
| players / player_aliases | 稳定球员 ID、英文姓名及首批中文常用别名 |
| player_seasons / player_metrics | 球员×球队×赛季×赛段统计，On-Off、来源与估算参与场数、全部原 extras |
| games / team_metrics | 真实赛程和赛果、原球队对比场均得失分/净胜分/胜率 |
| source_files | 原数据包 SHA-256，支持确定何时需要重新导入 |
| sessions / revisions / messages | 视图规格、查询范围、框选、强调样式、历史和分析指令；不存音频 |

On-Off 是在场/离场每百回合净胜分差，直接来源与估算来源分别展示。交易球员保留多条记录，不直接平均。缺失不补零，默认不设置场次或分钟阈值，不截断前 N 名。柱状图滚动查看全部记录，明细和导出始终完整。

## Agent 工具与状态

`Plan` 支持 `create / highlight / style / select / clear / undo / restore / clarify / navigate`。schema 白名单约束指标、图形、页面、颜色与大小。模型不获得数据库写权限或任意脚本执行权限。

LangGraph 流程：inspect → plan → execute → verify。inspect 读取字段含义、数量、缺失与来源；plan 在空画布直接用 Max（可选；未配置则 Plus），已有视图用 Plus 解析，数据重构 create 可转 Max；execute 调用固定查询和实体工具；校验失败最多修正一次，否则返回澄清。模型适配错误显示为错误，不伪装本地成功；单轮 30 秒上限，失败保留当前已提交的视图。HTTP 客户端复用连接，输入上下文不包含撤销栈和渲染反馈。

相对样式通过 `size_factor` 和 `opacity_delta` 表达，由工具在当前值上计算并限幅。高亮之外的散点降低透明度，柱状图自动滚动到高亮项，表格把高亮记录排在前面。`analysis-view.js` 为两个工作区共用的图表/表格渲染器，语音画布未展开明细时不构建整张表。

每条记录的键为 `season:stage:team_id:player_id`，图形按该键关联，不依赖排序序号或屏幕坐标。鼠标框选转换为记录 ID，返回后端存储；高亮/样式仅修改状态，不重新查询不同范围。前端提交 `expected_revision`，过期操作返回 409。撤销使用独立 undo 栈，避免连续撤销反复跳回撤销记录。

渲染完成后上报点数、版本和错误；正常反馈不新增撤销版本。当前实现验证数据/规格和接收渲染反馈，不承诺模型已通过视觉截图审查。手动框选不产生大批姓名标签，少量选择才显示图上姓名。

## 更新与检查

源数据更新后：

```bash
PYTHONPATH=project/src .venv/bin/python -m backend.database
```

程序按源文件指纹判断是否重新导入，并在事务成功后更新数据库清单。启动后端也会运行这一流程。

```bash
PYTHONPATH=project/src AGENT_MODE=local .venv/bin/python -m unittest discover -s project/src/backend/tests -v
```

测试覆盖原数据逐条对应、来源和缺失、全联盟查询、高亮实体、局部样式、框选ID、撤销、版本冲突、导出和清单更新。真实模型与录音识别已使用本机凭证和合成中文音轨进行浏览器集成测试；不在自动化单测中调用计费服务。`node --test tests/voice-runtime.test.cjs` 覆盖音频缓存、尾包、重复录音、过期事件、静音、权限拒绝和取消后资源清理。真人设备声学效果仍需实际使用验证。

## 通用查询层（2026-12-09扩展）

`catalog.py`为模型提供10类数据的真实字段、单位、粒度、别名和不可计算项。`Query`支持：

- dataset：players、teams、standings、games、forecasts、forecast_teams、venues、shots、model_evaluations、team_history。
- season/seasons/all_seasons，stage，team_queries、player_queries。姓名先由千问进行中英文语义转换，工具再按标准化姓名、去重音、别名和稳定ID唯一解析；未匹配/同名提供候选，不随意猜ID。
- filters：eq/ne/gt/gte/lt/lte/in/contains/not_null；基础筛选在聚合前，派生字段筛选在计算后。
- grain=player_total：按球员/赛季合并交易分队的基础总量，重新计算场均和比率。跨队On-Off/BPM保持缺失，不用平均伪造。
- group_by与sum/avg/min/max/count，derived计算字段，仅字段/常数/加减乘除的AST解释，禁止函数调用、属性、导入或任意SQL/JS。
- sort与limit：用户要求前N/后N时显式排序截取；否则不擅自增加门槛。并列指标按稳定ID确定顺序。
- bin_by：数值分箱，如投篮坐标2英尺网格；所有原始投篮都参与计数与命中率统计。

所有主图/附加图在执行前核验字段、数值类型、缺失与非负份额等条件。计算后字段即使使用ppg/rpg等名字，也按数据目录的语义标签绑定到图表。图表或轴更改保留未指定的旧轴与查询条件；只调颜色等使用局部状态。每条记录可独立保存样式，避免高亮另一个球员时丢失前一人的颜色。

渲染器不再固定On-Off表头/提示，依据查询元数据生成坐标、图例、Tooltip与数据表。折线年份轴使用实际年份范围；密度热图颜色使用真实attempts而非网格行数。排序柱图保留请求的顺序；交易球员同名分队轴不会静默丢项。

查询缓存按数据库/ WAL指纹失效（最多12项）。分箱聚合流式累计，避免同时把全部357万条投篮展开到内存。单次未聚合投篮及单视图最多50000记录，超限明确要求收窄或聚合，不静默截断。模型上下文对大批选中ID和样式做有数量说明的摘要，工具仍操作全部真实选中ID。

## 数据覆盖与边界

全部原页面的数据包均保留；原基础球员数据、投篮、球队历史、球员生涯与预测都已入库。逐次投篮以原始5字节格式存为13751个批次，总计3579650次，按原前端坐标规则解码。career_records为原生涯页快照，和球员赛季行按稳定ID去重合并，不重复计数。

球员与球队历史从2010–11起，不能称为更早年份也完整的职业生涯。BPM/OBPM/DBPM在2011–2026常规赛有覆盖，2027当前快照缺失。投篮包没有比赛日期、节次；数据库没有抢断、盖帽、年龄、伤病等字段。模型会说明缺失并澄清，不拿其他指标冒充，也不擅改用户指定年份。

支持的是经验证的查询、图形和样式规格实时组合；尚不开放模型任意执行代码、任意第三方数据接入、3D任意图形或自由HTML编辑。多图可现场组合，保持受控渲染和版本撤销。

测试与实测见 `proof-material/M7-通用语义分析核验.md`。现有`.env`的ASR、Plus和Max配置可直接复用，无需新增API Key。
