# 数据来源与补齐指南

这里说明现有数据从哪里来，以及如何补齐。自动生成的 [README.md](README.md) 会持续更新记录数、缺失覆盖、字段结构和来源文件 SHA-256；本指南保留操作说明，不会被刷新覆盖。所有命令从仓库根目录执行。

## 1. 先区分数据缺失的位置

```text
NBA Stats / Basketball-Reference
  → other/M3/nba/ 原始 Parquet / HTML 缓存
  → project/src/build-data.py
  → project/data/ 的浏览器数据包
  → backend.database + backend.extended_data
  → database/nba.sqlite3
  → catalog + query_engine → 语音助手 / 图表

真实赛程和赛果 → train-forecast.py → forecast.js → 预测表
```

后端启动时只检查本地数据包指纹、重建数据库，不会自动联网采集。只运行 `backend.database` 不能补出原包没有的值；应先更新上游缓存和数据包。SQLite 文件不随 Git 提交，新机器从已提交的数据包重建。

## 2. 来源、地址和落库映射

| 数据 | 原始来源 / 获取入口 | 本项目中间文件与最终位置 |
|---|---|---|
| 基础技术统计、球员/球队ID、赛程与赛果 | [NBA Stats](https://www.nba.com/stats)；本项目实际使用 [llimllib/nba_data](https://github.com/llimllib/nba_data) 的公开归档和[字段字典](https://github.com/llimllib/nba_data/blob/main/docs/DATA_DICTIONARY.md) | 缓存 `player_game_logs`、`team_game_logs`、`player_seasons`、`team_seasons`、`games`、`schedule` → `NBA-<年>.js`、`NBA-career.js`、`NBA-history.js` → `players`、`player_seasons`、`games`、`team_seasons`、`career_records`、`team_history` |
| 逐次投篮 | 同一归档的 `game_events`；字段含义以归档字典为准 | `game_events-<年>.parquet` → `shots-<年>.js` → `shot_batches`；图表查询时无损解码 |
| BPM、OBPM、DBPM | Basketball-Reference 年度 Advanced 页面，例如 [2025–26 Advanced](https://www.basketball-reference.com/leagues/NBA_2026_advanced.html) | `advanced-<年>.html` → 阵容 extras 的 `bpm/obpm/dbpm` → `player_seasons.extras_json` → 查询层指标 |
| On-Off 直接值 | Basketball-Reference 年度 Play-by-Play 页面，例如 [2025–26 Play-by-Play](https://www.basketball-reference.com/leagues/NBA_2026_play-by-play.html)，构建器读取 `plus_minus_net` 列 | `play-by-play-<年>.html` → extras 的 `onoff` → `player_seasons.onoff`，来源标为 `basketball_reference` |
| On-Off 估算值 | 同场 NBA 球员与球队日志，由本项目按在场/离场回合及净胜分计算 | `build-data.py:on_off_from_games()` → extras 的 `onoff/onoffGames` → `onoff_source=estimated`；不是发布方直接值 |
| 场均、命中率、TS%、eFG%、球队积分/胜率 | 从上述基础计数计算，公式在 [query_engine.py](../project/src/backend/query_engine.py) | 查询层动态计算；累计积分定义为胜场减负场，不是 NBA 官方排名积分 |
| 场馆位置、中文球队名 | 仓库维护的 [venues.tsv](../project/src/venues.tsv)；历季场馆名主要取赛程的主场馆字段 | `catalog.js` → `teams/team_seasons`；历史迁馆修正在 [database.py](../project/src/backend/database.py) |
| 预测概率、预测区间、验证/测试结果 | 本项目 [train-forecast.py](../project/src/train-forecast.py) 训练与计算；原料是上述真实赛程/赛果 | `forecast.js` → `forecast_games`、`forecast_teams`、`model_evaluations`；这些是模型输出，不是实际赛果 |
| 姓名别名、对话与视图 | 本地维护别名；用户指令和执行器保存的状态 | `player_aliases`、[query_engine.py](../project/src/backend/query_engine.py) 的 `ALIASES`；会话写入 `analysis.sqlite3`，不存录音 |

当前场馆坐标没有逐行记录可核验的外部出处，不能将其称为官方地理数据。补齐或修订时应同时保存球队/场馆官网链接、适用年份、查询日期与坐标取得方式。

公开归档下载模式（把 `<数据集>` 和 `<结束年>` 替换为真实值）：

```text
https://basketball-data.billmill.org/nba/stats/<数据集>/season=<结束年>/data.parquet
https://basketball-data.billmill.org/nba/metadata.json
https://www.basketball-reference.com/leagues/NBA_<结束年>_advanced.html
https://www.basketball-reference.com/leagues/NBA_<结束年>_play-by-play.html
```

例如 `player_game_logs/season=2027/data.parquet` 对应 2026–27 赛季。归档目录和字段可能变化，先核对元数据和字典；保留 NBA ID 为字符串，不把比赛ID转成数值丢掉前导零。

2026-12-09 已核对归档项目说明和数据字典；本次工具未成功读取 Basketball-Reference 示例页面，不能据此确认其当前可抓取性或当前赛季指标是否已经发布。采集器对这些 HTML 来源采用可选获取：失败会提示 `Unavailable`，缺失仍保持缺失。可使用网站提供的导出或获准取得的页面缓存，不承诺一个命令一定能补齐。

## 3. 当前缺口及补齐方式

| 目标 | 当前情况 | 应如何补齐 |
|---|---|---|
| 更新当前赛季赛果/球员数据 | 页面使用本地快照；最新日期及数量见自动清单 | 刷新归档缓存 → 重建全部关联数据包 → 重训预测 → 重建 SQLite |
| 补 2027 的 BPM/OBPM/DBPM | 当前快照缺失，基础统计不能直接代替 BPM；历年分赛段非空数量见自动清单 | 先确认年度 Advanced 表确有数据，再取得 `advanced-2027.html`，按球员和球队匹配后重建；若发布方尚未提供，继续保留缺失 |
| 补季后赛/附加赛高级指标 | 现构建器仅为常规赛匹配 Advanced 值 | 不可把常规赛值复制过去；先取得相应赛段来源，再扩展 `bref()` 和 `nba()` 的赛段映射及校验 |
| 增加 On-Off 直接来源 | 当前部分记录由同场统计估算，少量无可计算值 | 补对应年度/赛段 Play-by-Play 表；直接值须与球员、球队、出场数和分钟一致，来源不符则不覆盖估算 |
| 抢断、盖帽、失误、犯规等新字段 | 目前未写入浏览器包、SQLite字段与语义目录 | 先在原始日志检查字段和覆盖，扩展构建器、数据库映射、目录及查询层；不能只把指标名字加进提示词 |
| 投篮日期、比赛、节次、时间 | 现有5字节紧凑投篮包不保留这些字段 | 从原始 `game_events` 重新读取，并用 `game_id` 关联赛程；新增结构化事件表/数据包，不可从出手顺序猜日期或节次 |
| 2010–11 之前的历史 | 当前只打包结束年2011–2027 | 先确认上游年份覆盖，再扩展采集/构建脚本年份循环和查询层年份约束，重建与核验；不能只改界面年份 |
| 新赛季 | 采集器和构建器年份范围当前硬编码到2027 | 更新 `collect-nba.py` 与 `build-data.py` 年份范围、当前赛季刷新条件；检查 `query_engine.py` 的年份提示与约束、数据清单及预测切分 |
| 中文译名/简称 | 英文标准名覆盖数据库全部球员；部分中文别名本地维护，其余由模型转换后唯一匹配 | 在 `database.py` 的初始别名、`query_engine.py` 的 `ALIASES` 补正确 NBA ID 并加姓名解析测试；只改初始别名时需强制重新导入才更新已有数据库 |

新增伤病、身高年龄、薪资等信息时，先选可追溯来源，再实现新数据集和时间口径；目前没有自动导入任意 CSV/Excel 的功能。

## 4. 更新现有指标的完整步骤

下面命令会更新仓库的数据包和预测快照；执行前保存当前已确认版本。采集/训练依赖独立放在忽略目录 `other/`，不影响运行后端的 `.venv`。

```bash
mkdir -p other/M3/nba
python3 -m venv other/data-venv
other/data-venv/bin/python -m pip install -r project/src/requirements.txt

# 采集器参数是 nba 缓存子目录；当前刷新条件针对结束年2027。
other/data-venv/bin/python project/src/collect-nba.py other/M3/nba --refresh-current

# 构建器参数是包含 nba/ 的父目录，注意与上一条不同。
other/data-venv/bin/python project/src/build-data.py other/M3

# 数据和预测必须同步更新，不能继续使用不同日期的旧预测。
other/data-venv/bin/python project/src/train-forecast.py

# 从更新后的 project/data/ 包导入 SQLite，并刷新数据清单。
PYTHONPATH=project/src .venv/bin/python -m backend.database

node project/src/check-standings.cjs
node project/src/check-onoff.cjs
PYTHONPATH=project/src .venv/bin/python -m unittest discover -s project/src/backend/tests -q
```

完成后重启后端，检查 [本地数据目录](http://127.0.0.1:8000/api/catalog)、数据清单最新赛果日期、缺失数量和几名球员的实际图表。对比差异和来源文件 SHA-256，再提交更新后的数据包及说明；原始缓存和 SQLite 文件保持忽略。

若要替换已经缓存的历史 Parquet/HTML，只移走要重取的对应文件并保留备份，或提供已核验缓存；当前 `--refresh-current` 不会刷新所有历史赛季。

仅修改了别名或导入逻辑、原始数据包指纹没有变化时，可显式强制导入：

```bash
PYTHONPATH=project/src .venv/bin/python -c 'from backend.database import import_snapshots; import_snapshots(force=True)'
```

## 5. 补值格式与一致性要求

`project/data/NBA-<结束年>.js` 是 `window.seasonData=<JSON>;`，阵容按 `roster[赛段][球队ID]` 存放。单条阵容固定顺序为：

```text
[player_id, player_name, games, minutes, points, rebounds, assists,
 fgm, fga, ftm, fta, extras]
```

其中 `minutes/points/rebounds/assists/fgm/fga/ftm/fta` 是该球员该球队该赛段的总量，不能把场均值写进总量列。三分总量在 extras 的 `fg3m/fg3a`；高级值示例仅表示格式，不提供虚构数值：

```json
{
  "bpm": null,
  "obpm": null,
  "dbpm": null,
  "onoff": null
}
```

取得已核验值后才用数值替换 `null`。直接 On-Off 不写 `onoffGames`；同场估算值应保留实际参与估算的 `onoffGames`，导入器据此区分来源。不要为了消除缺失标记写0或删掉估算标签。

推荐修订原始缓存后运行构建器，而不是直接编辑 JS 或 SQLite。`NBA-career.js` 与逐季阵容必须同步；只改单个包会造成生涯页/分析页不一致。原始投篮编码每次5字节：两个小端int16坐标和一个标记字节，查询按 `x/10`、`y/10+5.25` 还原；不能向其中追加日期字段而不修改编码/解码器。

## 6. 新增指标怎样让语音助手真正可用

以补抢断为例，取得有来源的 `stl` 总量后，还需要：

1. 在 [build-data.py](../project/src/build-data.py) 保留原始总量，并同时生成一致的历季/生涯数据；保存新增来源 URL、抓取日期、适用年份和校验值。
2. 在 [database.py](../project/src/backend/database.py) / [extended_data.py](../project/src/backend/extended_data.py) 做数据库迁移和导入映射。可先放 `extras_json`，但查询层仍需显式读取。
3. 在 [query_engine.py](../project/src/backend/query_engine.py) 提取总量、按比赛数计算场均；在 [catalog.py](../project/src/backend/catalog.py) 注册字段、单位、中英文别名和可查询的数据集。
4. 更新相关生涯/明细视图、指标说明，并加入“按抢断前N名”“跨队合计”“空值/零出场”的测试。
5. 重新导入、重启服务，在 `/api/catalog` 确认字段出现，实测语音查询，再提交来源和测试材料。

每个补齐批次至少记录：来源URL、本地原始文件、抓取日期、赛季/赛段、ID匹配方式、单位/计算口径、缺失原因及校验样例。已有本项目快照的逐文件 SHA-256 在 [自动清单](README.md#导入来源指纹)；2026–27原始归档的历史下载记录另见 [当前赛季数据来源](../proof-material/M4-当前赛季数据来源.json)。
