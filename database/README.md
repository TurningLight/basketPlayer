# 本地数据库数据清单

> 本文件由程序自动生成。数据导入、刷新、会话创建和图表状态写入成功后同步更新；不要手改统计值。

更新时间：2026-12-09T01:13:20+08:00（北京时间）

## 存储与口径

- `nba.sqlite3`：NBA 数据快照，SQLite 关系数据库，查询连接只读。
- `analysis.sqlite3`：分析会话、版本和操作记录，SQLite WAL。
- 数据来源：仓库现有 NBA Stats / Basketball-Reference 快照，不是实时比分。
- 赛季编号使用结束年，例如 `2027` 表示 2026–27。
- 球员统计单位为“球员 × 球队 × 赛季 × 赛段”，交易球员不随意合并。
- On-Off 单位为每百回合净胜分差，保留原始精度。估算值和缺失值单独标记，不用零填充。
- `onoff_source`：`basketball_reference` = 直接匹配来源，`estimated` = 同场统计估算，`missing` = 缺失。
- 原球队对比、球员散点、主场地图页面已移除；数据保留在下列表与视图。
- 已迁入原页面逐次投篮、预测、模型评估、球队历史和生涯记录；原前端数据包保留。
- 逐次投篮按球员赛季批次保存原始5字节编码BLOB，查询按同一坐标规则无损解码；无比赛日期和节次，不补造。

## 当前记录数

| 文件 | 表 / 视图 | 记录数 |
|---|---|---:|
| nba.sqlite3 | teams | 30 |
| nba.sqlite3 | team_seasons | 510 |
| nba.sqlite3 | players | 1,978 |
| nba.sqlite3 | player_aliases | 14 |
| nba.sqlite3 | player_seasons | 13,975 |
| nba.sqlite3 | games | 21,720 |
| nba.sqlite3 | source_files | 38 |
| nba.sqlite3 | player_metrics | 13,975 |
| nba.sqlite3 | team_metrics | 816 |
| nba.sqlite3 | career_records | 13,975 |
| nba.sqlite3 | shot_batches | 13,751 |
| nba.sqlite3 | forecast_games | 300 |
| nba.sqlite3 | forecast_teams | 30 |
| nba.sqlite3 | model_evaluations | 6 |
| nba.sqlite3 | team_history | 510 |
| nba.sqlite3 | shot_batches 内逐次投篮总数 | 3,579,650 |
| analysis.sqlite3 | sessions | 26 |
| analysis.sqlite3 | revisions | 106 |
| analysis.sqlite3 | messages | 146 |

赛程日期范围：2010-10-26 至 2027-04-11；已结束比赛截至 2026-12-04。

## 数据来源与补齐入口

完整下载地址、数据流向、更新命令、补齐格式及新增字段步骤见 [数据来源与补齐指南](SOURCES.md)。本程序启动只从仓库数据包重建 SQLite，不会自动从网上补齐缺失值。

| 本地数据 | 实际来源 | 补齐位置 |
|---|---|---|
| 基础球员数据、赛程、球队历史 | NBA Stats，经 [llimllib/nba_data 公开归档](https://github.com/llimllib/nba_data) 获取；[字段字典](https://github.com/llimllib/nba_data/blob/main/docs/DATA_DICTIONARY.md) | 更新归档缓存，运行 collect-nba.py → build-data.py，生成 project/data/NBA-*.js、NBA-career.js、NBA-history.js |
| BPM / OBPM / DBPM | [Basketball-Reference 年度 Advanced 表（2026示例）](https://www.basketball-reference.com/leagues/NBA_2026_advanced.html) | 缓存 other/M3/nba/advanced-<结束年>.html，构建脚本写入阵容 extras_json；未抓取或未匹配时保持缺失 |
| On-Off | [Basketball-Reference 年度 Play-by-Play 表（2026示例）](https://www.basketball-reference.com/leagues/NBA_2026_play-by-play.html)；缺少直接值时用同场 NBA 日志估算 | 缓存 play-by-play-<结束年>.html；核对球员、球队、场次、分钟及来源标签，详见补齐指南 |
| 逐次投篮 | 同一公开归档的 game_events 原始事件 | 重建 shots-*.js；现有紧凑包不保留比赛ID/日期/节次，补这些字段必须从原始事件重新导入 |
| 球队城市、球馆经纬度 | 仓库维护的 project/src/venues.tsv；历季馆名取赛程快照 | 核对球队官方场馆信息后维护 TSV；并同步 database.py 的历史场址修正 |
| 未来胜率、区间和评估指标 | 本项目 train-forecast.py 基于真实赛果训练计算 | 更新赛果后重新训练生成 forecast.js，再重新导入；这些值不是外部实际赛果 |
| 中文球员别名 | 仓库维护的别名表及姓名解析规则 | 修改 database.py 的初始别名和 query_engine.py 的别名映射；中文名字由模型转换后仍须匹配真实ID |

## 赛季与 On-Off 覆盖

| 赛季结束年 | 赛段 | 统计记录 | 不重复球员 | 直接来源 | 估算 | 缺失 |
|---|---|---:|---:|---:|---:|---:|
| 2027 | regular_season | 493 | 490 | 191 | 302 | 0 |
| 2026 | play_in | 91 | 91 | 0 | 91 | 0 |
| 2026 | playoffs | 230 | 230 | 227 | 3 | 0 |
| 2026 | regular_season | 661 | 582 | 648 | 13 | 0 |
| 2025 | play_in | 93 | 93 | 0 | 93 | 0 |
| 2025 | playoffs | 219 | 219 | 214 | 5 | 0 |
| 2025 | regular_season | 654 | 569 | 643 | 11 | 0 |
| 2024 | play_in | 85 | 85 | 0 | 85 | 0 |
| 2024 | playoffs | 214 | 214 | 211 | 3 | 0 |
| 2024 | regular_season | 657 | 572 | 640 | 17 | 0 |
| 2023 | play_in | 82 | 82 | 0 | 82 | 0 |
| 2023 | playoffs | 217 | 217 | 208 | 9 | 0 |
| 2023 | regular_season | 609 | 539 | 593 | 16 | 0 |
| 2022 | play_in | 83 | 83 | 0 | 83 | 0 |
| 2022 | playoffs | 217 | 217 | 209 | 8 | 0 |
| 2022 | regular_season | 715 | 605 | 702 | 13 | 0 |
| 2021 | play_in | 93 | 93 | 0 | 93 | 0 |
| 2021 | playoffs | 239 | 239 | 231 | 8 | 0 |
| 2021 | regular_season | 626 | 540 | 615 | 11 | 0 |
| 2020 | play_in | 18 | 18 | 0 | 18 | 0 |
| 2020 | playoffs | 217 | 217 | 210 | 6 | 1 |
| 2020 | regular_season | 591 | 529 | 576 | 15 | 0 |
| 2019 | playoffs | 212 | 212 | 208 | 4 | 0 |
| 2019 | regular_season | 622 | 530 | 605 | 17 | 0 |
| 2018 | playoffs | 210 | 210 | 207 | 3 | 0 |
| 2018 | regular_season | 605 | 540 | 591 | 14 | 0 |
| 2017 | playoffs | 215 | 215 | 212 | 3 | 0 |
| 2017 | regular_season | 542 | 486 | 533 | 9 | 0 |
| 2016 | playoffs | 215 | 215 | 213 | 2 | 0 |
| 2016 | regular_season | 528 | 476 | 522 | 6 | 0 |
| 2015 | playoffs | 208 | 208 | 204 | 4 | 0 |
| 2015 | regular_season | 575 | 492 | 566 | 9 | 0 |
| 2014 | playoffs | 204 | 204 | 198 | 5 | 1 |
| 2014 | regular_season | 548 | 482 | 539 | 9 | 0 |
| 2013 | playoffs | 209 | 209 | 206 | 3 | 0 |
| 2013 | regular_season | 523 | 469 | 515 | 8 | 0 |
| 2012 | playoffs | 204 | 204 | 201 | 3 | 0 |
| 2012 | regular_season | 515 | 478 | 511 | 4 | 0 |
| 2011 | playoffs | 194 | 194 | 190 | 3 | 1 |
| 2011 | regular_season | 542 | 452 | 539 | 3 | 0 |

## BPM 高级指标覆盖与缺口

下表是已入库的非空值数量；0 表示当前快照没有该指标，不表示球员的指标数值为零。基础数据存在也不代表高级指标已经补齐。

| 赛季结束年 | 赛段 | 统计记录 | BPM 非空 | OBPM 非空 | DBPM 非空 |
|---|---|---:|---:|---:|---:|
| 2027 | regular_season | 493 | 0 | 0 | 0 |
| 2026 | play_in | 91 | 0 | 0 | 0 |
| 2026 | playoffs | 230 | 0 | 0 | 0 |
| 2026 | regular_season | 661 | 639 | 639 | 639 |
| 2025 | play_in | 93 | 0 | 0 | 0 |
| 2025 | playoffs | 219 | 0 | 0 | 0 |
| 2025 | regular_season | 654 | 631 | 631 | 631 |
| 2024 | play_in | 85 | 0 | 0 | 0 |
| 2024 | playoffs | 214 | 0 | 0 | 0 |
| 2024 | regular_season | 657 | 623 | 623 | 623 |
| 2023 | play_in | 82 | 0 | 0 | 0 |
| 2023 | playoffs | 217 | 0 | 0 | 0 |
| 2023 | regular_season | 609 | 585 | 585 | 585 |
| 2022 | play_in | 83 | 0 | 0 | 0 |
| 2022 | playoffs | 217 | 0 | 0 | 0 |
| 2022 | regular_season | 715 | 683 | 683 | 683 |
| 2021 | play_in | 93 | 0 | 0 | 0 |
| 2021 | playoffs | 239 | 0 | 0 | 0 |
| 2021 | regular_season | 626 | 594 | 594 | 594 |
| 2020 | play_in | 18 | 0 | 0 | 0 |
| 2020 | playoffs | 217 | 0 | 0 | 0 |
| 2020 | regular_season | 591 | 550 | 550 | 550 |
| 2019 | playoffs | 212 | 0 | 0 | 0 |
| 2019 | regular_season | 622 | 569 | 569 | 569 |
| 2018 | playoffs | 210 | 0 | 0 | 0 |
| 2018 | regular_season | 605 | 563 | 563 | 563 |
| 2017 | playoffs | 215 | 0 | 0 | 0 |
| 2017 | regular_season | 542 | 494 | 494 | 494 |
| 2016 | playoffs | 215 | 0 | 0 | 0 |
| 2016 | regular_season | 528 | 491 | 491 | 491 |
| 2015 | playoffs | 208 | 0 | 0 | 0 |
| 2015 | regular_season | 575 | 529 | 529 | 529 |
| 2014 | playoffs | 204 | 0 | 0 | 0 |
| 2014 | regular_season | 548 | 506 | 506 | 506 |
| 2013 | playoffs | 209 | 0 | 0 | 0 |
| 2013 | regular_season | 523 | 484 | 484 | 484 |
| 2012 | playoffs | 204 | 0 | 0 | 0 |
| 2012 | regular_season | 515 | 481 | 481 | 481 |
| 2011 | playoffs | 194 | 0 | 0 | 0 |
| 2011 | regular_season | 542 | 497 | 497 | 497 |

## 字段结构

### career_records

`record_id` (TEXT), `season` (INTEGER), `stage` (TEXT), `team_id` (TEXT), `player_id` (TEXT), `games` (INTEGER), `minutes` (REAL), `points` (REAL), `rebounds` (REAL), `assists` (REAL), `fgm` (REAL), `fga` (REAL), `ftm` (REAL), `fta` (REAL), `onoff` (REAL), `onoff_games` (INTEGER)

### forecast_games

`record_id` (TEXT), `season` (INTEGER), `team_id` (TEXT), `game_id` (TEXT), `game_date` (TEXT), `opponent_id` (TEXT), `home` (INTEGER), `probability` (REAL), `expected_score` (REAL), `low` (REAL), `high` (REAL)

### forecast_teams

`season` (INTEGER), `team_id` (TEXT), `games` (INTEGER), `wins` (INTEGER), `losses` (INTEGER), `score` (REAL), `expected_wins` (REAL), `win_low` (REAL), `win_high` (REAL)

### games

`game_id` (TEXT), `season` (INTEGER), `stage` (TEXT), `game_date` (TEXT), `start_time` (TEXT), `home_team_id` (TEXT), `away_team_id` (TEXT), `home_points` (REAL), `away_points` (REAL), `arena` (TEXT), `city` (TEXT), `status` (TEXT), `neutral` (INTEGER)

### model_evaluations

`record_id` (TEXT), `season` (INTEGER), `model_name` (TEXT), `evaluation` (TEXT), `games` (INTEGER), `log_loss` (REAL), `brier` (REAL), `accuracy` (REAL), `auc` (REAL)

### player_aliases

`alias` (TEXT), `player_id` (TEXT)

### player_metrics

`record_id` (TEXT), `season` (INTEGER), `stage` (TEXT), `team_id` (TEXT), `player_id` (TEXT), `player_name` (TEXT), `team_name` (TEXT), `abbreviation` (TEXT), `games` (INTEGER), `minutes` (REAL), `minutes_per_game` (derived), `points_per_game` (derived), `rebounds_per_game` (derived), `assists_per_game` (derived), `fg_pct` (derived), `onoff` (REAL), `onoff_games` (INTEGER), `onoff_source` (TEXT)

### player_seasons

`record_id` (TEXT), `season` (INTEGER), `stage` (TEXT), `team_id` (TEXT), `player_id` (TEXT), `games` (INTEGER), `minutes` (REAL), `points` (REAL), `rebounds` (REAL), `assists` (REAL), `fgm` (REAL), `fga` (REAL), `ftm` (REAL), `fta` (REAL), `onoff` (REAL), `onoff_games` (INTEGER), `onoff_source` (TEXT), `extras_json` (TEXT)

### players

`player_id` (TEXT), `name` (TEXT)

### shot_batches

`season` (INTEGER), `stage` (TEXT), `team_id` (TEXT), `player_id` (TEXT), `samples` (BLOB), `shot_count` (INTEGER)

### source_files

`path` (TEXT), `sha256` (TEXT)

### team_history

`season` (INTEGER), `team_id` (TEXT), `name_en` (TEXT), `wins` (INTEGER), `losses` (INTEGER)

### team_metrics

`season` (INTEGER), `stage` (TEXT), `team_id` (TEXT), `games` (derived), `points_per_game` (derived), `allowed_per_game` (derived), `margin_per_game` (derived), `win_pct` (derived)

### team_seasons

`season` (INTEGER), `team_id` (TEXT), `name_en` (TEXT), `abbreviation` (TEXT), `city` (TEXT), `arena` (TEXT), `longitude` (REAL), `latitude` (REAL)

### teams

`team_id` (TEXT), `name_zh` (TEXT), `city` (TEXT), `arena` (TEXT), `longitude` (REAL), `latitude` (REAL), `badge` (TEXT)

### 会话数据

`sessions`：id、revision、state_json、created_at、updated_at。
`revisions`：session_id、revision、state_json（可恢复的图表状态）。
`messages`：session_id、role、text、mode、created_at（分析指令与操作反馈；不保存音频）。

## 可查询指标

`player_metrics`：On-Off、出场数、总分钟、场均分钟、场均得分 / 篮板 / 助攻、投篮命中率。
`team_metrics`：按已结束比赛计算场均得分 / 失分 / 净胜分、胜率。
`team_seasons`：主场城市、场馆、经纬度；沿用原页面历史坐标修正，场馆名称取该赛季主场赛程，不填造历史场馆。

## 通用分析目录

球员：基础总量/场均、投篮/三分/罚球命中率、真实/有效命中率、正负值、BPM/OBPM/DBPM、On-Off；没有原始数据的指标保持缺失。
球队：胜负、胜率、胜减负累计积分、得失分、逐场走势；赛程按主客队拆分查询。
预测：未来10场概率、期望积分与区间、窗口期望胜场；验证/测试指标与真实赛果分开。
投篮：横纵坐标、命中、两分/三分、出手顺序，支持分箱密度和命中率聚合。
查询工具支持跨季、球队/球员解析、条件、排序前N、分组聚合、加减乘除计算指标；单图上限50000条，超限明确请求聚合，不静默截断。

## 导入来源指纹

| 文件 | SHA-256 |
|---|---|
| project/data/NBA-2011.js | `cc1041afe66f8b5049f285c6287faaf7489e8425093538e35b8d08ef022a08c1` |
| project/data/NBA-2012.js | `0bc4cd65d796cd9e1d7b78255123cf1ca3a7c08f0ffbbdfecf46e79d93135883` |
| project/data/NBA-2013.js | `b5c1d54298c0237f30c9dc9fd6585afee86f49fc71edbc58eb49032f01832108` |
| project/data/NBA-2014.js | `0ecbfa83a11360cd6644d5fb7e05715b39613247e293f64a6f6dc3b4ebe6240e` |
| project/data/NBA-2015.js | `5c7b8161acf597e708773a6af142694d5c58a8920716d810bed5d54b2b4b61d7` |
| project/data/NBA-2016.js | `daa6e78564a183ff798ca2da2a9479405015f60f4e6ff2f9d64490d37644c1fc` |
| project/data/NBA-2017.js | `ab428d2c592e97efc93ac1dd1c055594ae85d42c72e326883e11bd0f3eccc705` |
| project/data/NBA-2018.js | `c1eb69caf10e26e9f92fb868da003985b8e8f1cf12a4e9bc6cc3885e17ccd07e` |
| project/data/NBA-2019.js | `5582c9cc67f398f551f39fc65609d4436ea8c3dbe676eabe9006f7c4ed1fe458` |
| project/data/NBA-2020.js | `1ec6f5f3eeadb44634bd3d0193ff978e108e4a650c92cb421963e5c482cb3aa7` |
| project/data/NBA-2021.js | `483214c214677835786f285e07c1480fd1b6fa7b04eed8bde285a3d267a05833` |
| project/data/NBA-2022.js | `61d615e6e33637e2ce94d50d3e9714772133af7b19daf2eda59fe7fc2c0e7a45` |
| project/data/NBA-2023.js | `9d097fdfe8a4bbb1bcdcb09aa7573e2fd0ce7ad8b6328df80d9d24ffc73ed32a` |
| project/data/NBA-2024.js | `97390071b2f4ba8727dd449f3edb4ccdbb52cc0238d3d6600dbf384879548aa7` |
| project/data/NBA-2025.js | `3d4c4df17807736520a902237dc67cd25f7ab3a45ab8a94f34b6e957c3e261c3` |
| project/data/NBA-2026.js | `25315d94ff0e71994827bd051294a244e4068ea7de734cca74a1606ef722f638` |
| project/data/NBA-2027.js | `441f28ee7faace9fb24bc649a02a7f2347ba17f26410602c7aec970d043ee7b5` |
| project/data/NBA-career.js | `5633a2f10f7d1d3a235c98931f96b9d6d66b1fccbaf1f54d01b29dadab1828e4` |
| project/data/NBA-history.js | `af08281fc787eb6904fa376c823e6468994f49097565d79ab8a2fae5f074e181` |
| project/data/catalog.js | `ed0d8c16b7a2ba0c6e17c6b16940eae4426dd3c339e4b568996873703d64b650` |
| project/data/forecast.js | `155fe00398f61eccd3be1d00711fc0d34f255820733b1ca4a48ed76cf9e503fb` |
| project/data/shots-2011.js | `0b634399cb0a2b72df4e2894deaccd39754105bb4ffb888daf8bd5af533bfe65` |
| project/data/shots-2012.js | `b65644a555e57000fa66eb08aee357f190c43a289f20b673093774e3fc061d79` |
| project/data/shots-2013.js | `4661d53e0bd96e21121e86617ba8f9c62e7e0dbe68adabfc474ee741460033e7` |
| project/data/shots-2014.js | `7d49649ead4dfd3261bbdb62d23d41b46fab5a555fce77829082169236082eeb` |
| project/data/shots-2015.js | `735e936da46ff065d32ea74387e6f77ae372d3bf4916fddba529fb0003ffba88` |
| project/data/shots-2016.js | `de13c7d05af7510a78edc217b81ad3f1de3e404a1d6e2826b9d51468bbeb42dd` |
| project/data/shots-2017.js | `14418a0b8e14b5810a3a19a0ca10309cb35a005654a94a97e359c8de63f22307` |
| project/data/shots-2018.js | `ae355d86bebdfff7929f2ecf1f22af0203cc95c85688887753595e6dc645b6f6` |
| project/data/shots-2019.js | `fe3bffbd8cd6816f63ef872d1712718dcdbae0a4decb76a6dfd5c8b8d995c6a0` |
| project/data/shots-2020.js | `72d4fc7ef1a44014fca97db863a35d6c77d5502c78306ce7de374fd05c955646` |
| project/data/shots-2021.js | `bece7b0620949f0c4d7d2b603e5677fa1d08ca1ba270bf2af3be9d9df3a08106` |
| project/data/shots-2022.js | `da076b3c5fe9145e3f6075e86c66c37ff552e1ecc84c2e64f27c8a880be1cf22` |
| project/data/shots-2023.js | `b73dc165bc6f0118637c21e7aacda3e4a17a4e4b1ba6d09329947bf1da5aa661` |
| project/data/shots-2024.js | `0f7c4ed7e30352b3459935717899f3d449e9b2658f170b07c69c96be5dd068b2` |
| project/data/shots-2025.js | `6313fd367a9d08fd4742c42d1b29c6ae16372ec6eaa616f68598eaa6c2122f1f` |
| project/data/shots-2026.js | `9dc8f47dec76546ac18caf48527b2703c6016ad879ce4d417b85dda342fa2573` |
| project/data/shots-2027.js | `2c1e16a15954e9efdb5e1a7508b7894980e3109b5805ce1dfdcaab3867c8cc2a` |
