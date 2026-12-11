# Court Atlas · NBA 战绩分析

比较 NBA 30 支球队的赛季战绩走势，查看主队未来十场胜率与球员表现。首页默认湖人，左上角设置可以更改主队，浏览器会保存选择。

## 本地运行

运行完整前端与动态分析后端：

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r project/src/backend/requirements.txt
PYTHONPATH=project/src .venv/bin/python -m backend
```

打开 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)。原生 HTML、CSS 和 JavaScript，普通启动无需前端构建；Flint 图表编译产物已随仓库保存，修改编译适配层时执行 `npm ci && npm run build:charts`。后端启动时自动建立并更新 `database/` 中的 SQLite 数据库和 [数据清单](database/README.md)。只浏览原有静态分析页仍可用 `python3 -m http.server 8000 --bind 127.0.0.1 --directory project`，但不能使用新的分析 API。

动态分析入口为 [analysis.html](http://127.0.0.1:8000/analysis.html)，支持全联盟 On-Off 查询、高亮、框选、样式调整、撤销和版本恢复。无 Key 时明确使用有限的本地规则；云端千问和 ASR 的获取、配置与验证见 [API 接入文档](docs/API_SETUP.md)，架构及范围见 [On-Off 框架说明](docs/ANALYSIS_ARCHITECTURE.md)。真实云调用需自行填写 `.env`，不要把 Key 写进文档或前端。

## 绘图 Skill 部署教程

本项目选择 **Microsoft Flint chart-author + 本地 ECharts 编译器**，并适配篮球雷达的参照、百分位及连续高亮。skill 随仓库部署，由应用中的千问读取；不需要安装到个人 Codex/Claude 技能目录，不需要另开绘图模型、Flint 账号或 MCP 服务。

首次部署（macOS/Linux，所有命令在仓库根目录执行；Python 3.11+，重建图表时建议 Node.js 22/24 LTS 和 npm）：

```bash
git clone https://github.com/TurningLight/basketPlayer.git
cd basketPlayer
python3 -m venv .venv
.venv/bin/python -m pip install -r project/src/backend/requirements-lock.txt
# 已有 .env 时保留它；只在首次部署时创建配置文件。
test -f .env || cp .env.example .env
chmod 600 .env
```

在本机编辑 `.env`，按 [API 配置教程](docs/API_SETUP.md) 填入同一百炼业务空间的 `DASHSCOPE_API_KEY`、`QWEN_BASE_URL`、`QWEN_ASR_WS_URL`，保留配置模板中的 Plus/Max/ASR 模型ID。只填 Key 不等于模型权限已开通；不要提交真实配置。已有配置无需新增任何 skill 专用变量。

仓库已包含可用的 `project/src/vendor/flint-compiler.min.js`，直接启动即可：

```bash
PYTHONPATH=project/src .venv/bin/python -m backend
```

打开 [语音助手](http://127.0.0.1:8000/voice.html) 或 [文字分析](http://127.0.0.1:8000/analysis.html)。首次启动自动从 `project/data/` 重建本地数据库，无需下载本机的 SQLite 文件。示例：“为哈登绘制2025赛季五维雷达图，使用场均得分、篮板、助攻、三分命中率、真实命中率，显示联盟百分位”，再追问“加入东契奇，蓝橙配色，取消填充”。没有云配置时仅支持有限本地规则，不具备完整自由意图理解。

如需修改或重新构建绘图适配层：

```bash
npm ci
npm run build:charts
npm run test:charts
PYTHONPATH=project/src .venv/bin/python -m unittest discover -s project/src/backend/tests
```

`npm ci` 按锁文件安装 `flint-chart@1.2.1` 和构建依赖，无需全局安装 Flint。部署时保留完整 `project/`、`package*.json`、后端 skill 的 Markdown 文件及许可证。更改技能/后端后重启服务，更改前端后刷新浏览器。详细目录、验收方法及故障处理见 [绘图 Skill 部署说明](docs/CHART_SKILL.md#首次部署与验收)。

## 页面与导航

首页是全屏冠军主题3D视觉入口，首行是「我的主队」「赛事总览」，下方是透明线框、手写艺术字「Say what you wanna」语音入口。背景为2025年雷霆共同举杯现场高清实拍（Kyle Terada/Imagn Images，Thunder Wire/Yahoo Sports），原件8640×5760，桌面派生4K纹理，手机单独1920纹理。Depth Anything V2 Small估计相对深度驱动约9.9万顶点的2.5D表面，保留真实照片内容，可拖动、缩放和键盘浏览。没有生成式人物/背景补绘；不是完整多视角或360度重建。减少动态效果偏好会静止场景，WebGL不可用时保留图像和普通入口链接。

| 模块 | 路径 | 功能 |
| --- | --- | --- |
| 入口 | `project/index.html` | 冠军主题场景、我的主队 / 语音助手 / 赛事总览三个入口 |
| 语音助手 | `project/voice.html` | 动态粒子与麦克风；配置 ASR 后录音并进入动态分析 |
| 动态分析 | `project/analysis.html` | 数据库查询、按需图表、连续追问、高亮、框选、版本恢复 |
| 我的主队：战绩走势 | `project/my-team.html` | 默认仅主队实际积分走势，可切换30队；球队图例、赛程与历史战绩 |
| 我的主队：主队球员 | `project/players.html` | 原有主队名单、赛段切换、赛季统计及球员详情链接 |
| 我的主队：球员数据 | `project/player.html` | 原有基础指标、On-Off、BPM、生涯记录与投篮回放 |
| 我的主队：战绩预测 | `project/forecast.html` | 十场胜率、预期战绩、预测区间与横向对阵阵容 |
| 赛事总览 | `project/events.html` | 全联盟真实赛程、比分、待赛；按日期、球队、赛段和赛况筛选 |

首页语音入口带篮球游戏式金属切片入场转场，随后衔接球场粒子场景；支持键盘进入、Esc在跳转前取消及系统减少动态效果。实现位于 `project/src/arena-transition.js` 和同名CSS，不新增构建依赖，也不会自动录音。

赛事总览目前只保留每日赛程；原球队对比、球员散点和主场地图的统计及坐标已迁入后端表与语义视图，不再以固定功能显示在赛事页面。

我的主队模块保留四项独立页面导航，顶部品牌返回入口。链接通过 `team`、`season`、`stage`、`player` 参数保留上下文，支持复制、直接访问、刷新和浏览器返回。主队默认湖人；入口会恢复已保存主队。球员不属于当前名单时回退至有效球员，空名单显示空状态。

统计界面继续使用暗黑深色主题。战绩积分每胜一场+1、每负一场−1，不是NBA官方排名；实线是赛果，虚线是概率期望。

修改共用分析页面结构时编辑 `project/src/build-pages.py`；入口结构在 `project/src/portal.html`，执行 `python3 project/src/build-pages.py` 生成全部成品页面。入口样式、链接与3D场景分别在 `portal.css`、`portal-entry.js`、`portal-scene.js`。Three.js 0.187.0 已随项目保存，无需运行时外部CDN。素材来源与处理元数据见 [入口素材目录](project/assets/portal/)，当前原型说明见 [M3](proof-material/M3-原型与数据核验.md)。

非首页页面采用统一的层次灰色玻璃，语音助手使用更明亮的银灰背景与粒子。战绩预测页点击左侧比赛可切换横向对阵图；图中为按场均出场时间选取的主要轮换五人，并非实际首发，角标为场均得分。球员页在球员选择框后提供“投篮回放”按钮，点击后按需加载到页内适中弹窗，关闭即停止动画。

## 数据与预测

数据窗口为 **2010–11 至 2026–27**。2026 年 12 月 6 日刷新当前赛季公开归档，最新已结束常规赛日期为 **2026 年 12 月 4 日**，共 327 场；页面显示本地快照，不能当作实时比分。当前共有 10,006 条常规赛球员—球队—赛季记录、21,720 场赛程及 3,579,650 次投篮记录。

常规赛 On-Off 全覆盖：9,529 条直接匹配 Basketball-Reference，477 条为同场统计估算。估算来源与参与计算的场次在档案中标明；季后赛三条零在场进攻回合记录保留缺失。

模型比较逻辑回归、梯度提升树和随机森林。用 2010–11 至 2023–24 训练、2024–25 验证选型，2025–26 作为独立测试；之后以截至快照的全部 19,445 场已结束常规赛重训。逻辑回归验证集 Log loss 最低，独立测试单场胜负准确率 69.2%，Log loss 0.595；固定主场胜率基线为 55.4%、0.688。

预测使用赛前 Elo、赛季和近十场胜率/净胜分、主客场及休息日。未来阶段冻结球队实力和近期状态，只更新赛程已知的主客场和休息日，不假造未来赛果。期望积分为 `当前积分 + Σ(2p − 1)`；80% 区间使用独立伯努利赛果的 Poisson-binomial 分布。未建模伤病、交易、轮休、赛果相关性和参数不确定性。

当前项目材料整理为 [M1 选题提案](proof-material/M1-Proposal.md)、[M2 任务清单与三套设计草图](proof-material/M2-任务清单与方案列表.md) 和 [M3 原型与数据核验](proof-material/M3-原型与数据核验.md)。预测训练与评估实现见 [训练脚本](project/src/train-forecast.py)，数据来源及缺口见 [来源指南](database/SOURCES.md)。

## 数据重建与检查

Python 依赖用于更新数据和训练；浏览器浏览不需要安装。

```bash
python3 -m venv other/M3/venv
other/M3/venv/bin/python -m pip install -r project/src/requirements.txt
other/M3/venv/bin/python project/src/collect-nba.py other/M3/nba --refresh-current
other/M3/venv/bin/python project/src/build-data.py other/M3
other/M3/venv/bin/python project/src/train-forecast.py
node project/src/check-standings.cjs
node project/src/check-onoff.cjs
```

采集器保留历史缓存，`--refresh-current` 重新获取 2026–27 赛季。数据构建和预测必须一起运行，日期不一致的预测不会展示。静态托管更新后需同步修改 `index.html` 与数据加载器的缓存版本。

## 目录

| 路径 | 内容 |
| --- | --- |
| `project/*.html` | 四个独立前端页面 |
| `project/src/` | 交互、图表、动画、采集与训练脚本、核验脚本 |
| `project/data/` | 赛季、球员、投篮及未来十场预测 |
| `project/assets/` | NBA 队徽、页面字体及字体许可 |
| `proof-material/` | M1 提案、M2 任务与设计草图、M3 原型与数据核验 |

NBA 数据来自 NBA Stats 公开归档、Basketball-Reference；字体 IBM Plex Sans、Caveat 遵循随附 OFL 许可。Actual EPM 保留发布方链接。


### 通用语音分析

已接入 Microsoft Flint 专业绘图 skill 与本地编译器，支持受控主题、雷达联盟参照/数值百分位、原值提示、中位线及连续个性化调整，无需新增 API Key。选型、实现路径、示例和维护见 [专业绘图接入](docs/CHART_SKILL.md)。

语音助手支持对10类本地历史数据进行条件筛选、前N排序、跨季比较、分组统计及实时图形组合；可继续语音调整姓名高亮、颜色、图例、标签、方向等。示例：“场均得分前20名”“比较东契奇与塔图姆的历年得分”“出场至少20场的BPM排名”。配置复用现有千问ASR/Plus/Max，详见 [API接入](docs/API_SETUP.md) 与 [通用分析架构](docs/ANALYSIS_ARCHITECTURE.md)。
