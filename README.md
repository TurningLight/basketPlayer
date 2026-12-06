# Court Atlas · 篮球赛事数据可视化系统

Court Atlas 是一个面向 NBA 和 CBA 球迷的可视化课程项目。用户可以从卫星地图选择球队，沿赛程、历史战绩和轮换阵容查看比赛与球员表现。

## 本地运行

```bash
git clone https://github.com/TurningLight/basketPlayer.git
cd basketPlayer
python3 -m http.server 8000 --directory project
```

浏览器打开 [http://localhost:8000](http://localhost:8000)。也可以直接打开 `project/index.html`。前端使用原生 HTML、CSS 和 JavaScript，赛季数据随仓库提供。NBA 球员照片与外部来源页面需要联网。

## 浏览路径

1. 在主场地图切换 NBA 或 CBA，选择赛季和球队。点击聚合点可展开同区域的球队。
2. 在「赛程与战绩」筛选赛段、主客场和日期。选中比赛查看比分和可用的场馆资料，也可展开历年常规赛战绩。
3. 在「轮换阵容」选择球员，查看赛季与生涯数据。有逐次投篮记录的 NBA 球员可查看无声循环的投篮动画，并筛选两分或三分。CBA 球员页按数据可用性展示官方投篮分区汇总。
4. 有建筑轮廓的比赛详情可展开「球馆外观与地址」，拖动控件旋转模型。目前有 Scotiabank Arena、Chase Center 和五棵松体育馆三个场馆样本。

## 数据覆盖

数据窗口为 **2010–11 至 2026–27**，快照日期为 **2026 年 11 月 27 日**。包含 NBA 30 支球队和 CBA 21 支曾参赛球队（含八一队）。轮换名单纳入所选球队、赛季和赛段中有正式出场记录的球员。两联盟共有 15,505 条常规赛球员—球队—赛季记录，NBA 逐次投篮数据约 357 万条。

NBA On-Off 覆盖全部 9,997 条常规赛球员—球队—赛季记录，其中 9,453 条直接对应 Basketball-Reference 的赛季 Play-by-Play 表，544 条为同场统计估算。季后赛覆盖 3,421 / 3,424 条，附加赛覆盖 545 / 545 条；估算值标注来源，无法计算的记录保留缺失。BPM 按可用赛季显示，Actual EPM 提供发布方入口。详见 [On-Off 补齐与核验](proof-material/M4-On-Off补齐与核验.md)。场馆外观由建筑轮廓生成，部分 CBA 比赛的实际馆址及逐场票价仍待补齐。北京北汽对上海久事的历史票档可用于体验预算筛选。

主要来源包括 NBA Stats 数据归档、CBA 联赛数据中心、Basketball-Reference、NASA Blue Marble 和 OpenStreetMap。具体来源、统计口径及核验样例见 [M3 原型与数据核验](proof-material/M3-原型与数据核验.md)。

## 目录

| 路径 | 内容 |
| --- | --- |
| `project/index.html` | 可视化前端入口 |
| `project/src/` | 界面、交互、动画及数据构建脚本 |
| `project/data/` | 前端读取的赛程、阵容、投篮和球馆数据 |
| `project/assets/` | 地图底图与队徽 |
| `proof-material/` | 课程提案、方案草图及阶段核验材料 |
