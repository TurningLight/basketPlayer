# Court Atlas · NBA 战绩分析

比较 NBA 30 支球队的赛季战绩走势，查看主队未来十场胜率与球员表现。首页默认湖人，左上角设置可以更改主队，浏览器会保存选择。

## 本地运行

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory project
```

打开 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)。原生 HTML、CSS 和 JavaScript，无需前端构建或预测服务器；赛果、预测、字体和队徽随项目提供。球员照片和外部来源链接需要联网，照片加载失败时显示姓名首字母。

## 页面与导航

首页是全屏冠军主题3D视觉入口，保留「我的主队」「赛事总览」两个透明按钮。背景为2025年雷霆共同举杯现场高清实拍（Kyle Terada/Imagn Images，Thunder Wire/Yahoo Sports），原件8640×5760，桌面派生4K纹理，手机单独1920纹理。Depth Anything V2 Small估计相对深度驱动约9.9万顶点的2.5D表面，保留真实照片内容，可拖动、缩放和键盘浏览。没有生成式人物/背景补绘；不是完整多视角或360度重建。减少动态效果偏好会静止场景，WebGL不可用时保留图像和普通入口链接。

| 模块 | 路径 | 功能 |
| --- | --- | --- |
| 入口 | `project/index.html` | 全屏3D场景、两个透明入口 |
| 我的主队：战绩走势 | `project/my-team.html` | 原有30队积分折线、球队图例、赛程与历史战绩 |
| 我的主队：主队球员 | `project/players.html` | 原有主队名单、赛段切换、赛季统计及球员详情链接 |
| 我的主队：球员数据 | `project/player.html` | 原有基础指标、On-Off、BPM、生涯记录与投篮回放 |
| 我的主队：战绩预测 | `project/forecast.html` | 原有十场胜率、预期战绩、区间与模型验证 |
| 赛事总览 | `project/events.html` | 全联盟真实赛程、比分、待赛；按日期、球队、赛段和赛况筛选 |

我的主队模块保留四项独立页面导航，顶部品牌返回入口。链接通过 `team`、`season`、`stage`、`player` 参数保留上下文，支持复制、直接访问、刷新和浏览器返回。主队默认湖人；入口会恢复已保存主队。球员不属于当前名单时回退至有效球员，空名单显示空状态。

统计界面继续使用暗黑深色主题。战绩积分每胜一场+1、每负一场−1，不是NBA官方排名；实线是赛果，虚线是概率期望。

修改共用分析页面结构时编辑 `project/src/build-pages.py`；入口结构在 `project/src/portal.html`，执行 `python3 project/src/build-pages.py` 生成全部成品页面。入口样式、链接与3D场景分别在 `portal.css`、`portal-entry.js`、`portal-scene.js`。Three.js 0.187.0 已随项目保存，无需运行时外部CDN。素材与提示词见 [入口素材与动效说明](proof-material/M4-入口素材与动效说明.md)。

## 数据与预测

数据窗口为 **2010–11 至 2026–27**。2026 年 12 月 6 日刷新当前赛季公开归档，最新已结束常规赛日期为 **2026 年 12 月 4 日**，共 327 场；页面显示本地快照，不能当作实时比分。当前共有 10,006 条常规赛球员—球队—赛季记录、21,720 场赛程及 3,579,650 次投篮记录。

常规赛 On-Off 全覆盖：9,529 条直接匹配 Basketball-Reference，477 条为同场统计估算。估算来源与参与计算的场次在档案中标明；季后赛三条零在场进攻回合记录保留缺失。

模型比较逻辑回归、梯度提升树和随机森林。用 2010–11 至 2023–24 训练、2024–25 验证选型，2025–26 作为独立测试；之后以截至快照的全部 19,445 场已结束常规赛重训。逻辑回归验证集 Log loss 最低，独立测试单场胜负准确率 69.2%，Log loss 0.595；固定主场胜率基线为 55.4%、0.688。

预测使用赛前 Elo、赛季和近十场胜率/净胜分、主客场及休息日。未来阶段冻结球队实力和近期状态，只更新赛程已知的主客场和休息日，不假造未来赛果。期望积分为 `当前积分 + Σ(2p − 1)`；80% 区间使用独立伯努利赛果的 Poisson-binomial 分布。未建模伤病、交易、轮休、赛果相关性和参数不确定性。

具体证据见 [预测与核验说明](proof-material/M4-战绩分析改版与预测核验.md)、[模型评估原始结果](proof-material/M4-战绩预测与时间验证.json)。早期 M1–M4 材料保留当时版本的范围和核验记录。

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
| `proof-material/` | 课程阶段材料、模型评估和改版核验记录 |

NBA 数据来自 NBA Stats 公开归档、Basketball-Reference；字体 IBM Plex Sans 遵循随附 OFL 许可。Actual EPM 保留发布方链接。
