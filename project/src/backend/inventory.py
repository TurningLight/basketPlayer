"""Regenerate the database folder's live inventory after each committed write."""
from datetime import datetime
import os
from pathlib import Path
from threading import RLock
from zoneinfo import ZoneInfo
from .database import connect, state_connect, DATA_DB, STATE_DB

_lock = RLock()

def refresh_inventory():
    with _lock:
        lines = ['# 本地数据库数据清单', '',
            '> 本文件由程序自动生成。数据导入、刷新、会话创建和图表状态写入成功后同步更新；不要手改统计值。', '',
            f'更新时间：{datetime.now(ZoneInfo("Asia/Shanghai")).isoformat(timespec="seconds")}（北京时间）', '',
            '## 存储与口径', '',
            '- `nba.sqlite3`：NBA 数据快照，SQLite 关系数据库，查询连接只读。',
            '- `analysis.sqlite3`：分析会话、版本和操作记录，SQLite WAL。',
            '- 数据来源：仓库现有 NBA Stats / Basketball-Reference 快照，不是实时比分。',
            '- 赛季编号使用结束年，例如 `2027` 表示 2026–27。',
            '- 球员统计单位为“球员 × 球队 × 赛季 × 赛段”，交易球员不随意合并。',
            '- On-Off 单位为每百回合净胜分差，保留原始精度。估算值和缺失值单独标记，不用零填充。',
            '- `onoff_source`：`basketball_reference` = 直接匹配来源，`estimated` = 同场统计估算，`missing` = 缺失。',
            '- 原球队对比、球员散点、主场地图页面已移除；数据保留在下列表与视图。',
            '- 已迁入原页面逐次投篮、预测、模型评估、球队历史和生涯记录；原前端数据包保留。',
            '- 逐次投篮按球员赛季批次保存原始5字节编码BLOB，查询按同一坐标规则无损解码；无比赛日期和节次，不补造。', '',
            '## 当前记录数', '', '| 文件 | 表 / 视图 | 记录数 |', '|---|---|---:|']
        with connect() as db:
            tables={r[0] for r in db.execute('SELECT name FROM sqlite_master')}
            for name in ['teams','team_seasons','players','player_aliases','player_seasons','games','source_files','player_metrics','team_metrics','career_records','shot_batches','forecast_games','forecast_teams','model_evaluations','team_history']:
                if name not in tables:continue
                n=db.execute(f'SELECT COUNT(*) FROM {name}').fetchone()[0]
                lines.append(f'| nba.sqlite3 | {name} | {n:,} |')
            if 'shot_batches' in tables:
                shot_count=db.execute('SELECT SUM(shot_count) FROM shot_batches').fetchone()[0] or 0
                lines.append(f'| nba.sqlite3 | shot_batches 内逐次投篮总数 | {shot_count:,} |')
            coverage = db.execute('SELECT season,stage,COUNT(*) AS records,COUNT(DISTINCT player_id) AS players,SUM(onoff_source="basketball_reference") AS direct,SUM(onoff_source="estimated") AS estimated,SUM(onoff IS NULL) AS missing FROM player_seasons GROUP BY season,stage ORDER BY season DESC,stage').fetchall()
            advanced_coverage = db.execute('SELECT season,stage,COUNT(*) AS records,SUM(json_extract(extras_json,"$.bpm") IS NOT NULL) AS bpm,SUM(json_extract(extras_json,"$.obpm") IS NOT NULL) AS obpm,SUM(json_extract(extras_json,"$.dbpm") IS NOT NULL) AS dbpm FROM player_seasons GROUP BY season,stage ORDER BY season DESC,stage').fetchall()
            schema = db.execute('SELECT name,type FROM sqlite_master WHERE type IN ("table","view") AND name NOT LIKE "sqlite_%" ORDER BY name').fetchall()
            fields = {r['name']:[(f['name'],f['type']) for f in db.execute(f'PRAGMA table_info({r["name"]})')] for r in schema}
            sources = db.execute('SELECT path,sha256 FROM source_files ORDER BY path').fetchall()
            dates = db.execute('SELECT MIN(game_date),MAX(game_date),MAX(CASE WHEN status="final" THEN game_date END) FROM games').fetchone()
        with state_connect() as db:
            for name in ['sessions','revisions','messages']:
                lines.append(f'| analysis.sqlite3 | {name} | {db.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0]:,} |')
        lines += ['',f'赛程日期范围：{dates[0]} 至 {dates[1]}；已结束比赛截至 {dates[2]}。', '',
            '## 数据来源与补齐入口', '',
            '完整下载地址、数据流向、更新命令、补齐格式及新增字段步骤见 [数据来源与补齐指南](SOURCES.md)。本程序启动只从仓库数据包重建 SQLite，不会自动从网上补齐缺失值。', '',
            '| 本地数据 | 实际来源 | 补齐位置 |', '|---|---|---|',
            '| 基础球员数据、赛程、球队历史 | NBA Stats，经 [llimllib/nba_data 公开归档](https://github.com/llimllib/nba_data) 获取；[字段字典](https://github.com/llimllib/nba_data/blob/main/docs/DATA_DICTIONARY.md) | 更新归档缓存，运行 collect-nba.py → build-data.py，生成 project/data/NBA-*.js、NBA-career.js、NBA-history.js |',
            '| BPM / OBPM / DBPM | [Basketball-Reference 年度 Advanced 表（2026示例）](https://www.basketball-reference.com/leagues/NBA_2026_advanced.html) | 缓存 other/M3/nba/advanced-<结束年>.html，构建脚本写入阵容 extras_json；未抓取或未匹配时保持缺失 |',
            '| On-Off | [Basketball-Reference 年度 Play-by-Play 表（2026示例）](https://www.basketball-reference.com/leagues/NBA_2026_play-by-play.html)；缺少直接值时用同场 NBA 日志估算 | 缓存 play-by-play-<结束年>.html；核对球员、球队、场次、分钟及来源标签，详见补齐指南 |',
            '| 逐次投篮 | 同一公开归档的 game_events 原始事件 | 重建 shots-*.js；现有紧凑包不保留比赛ID/日期/节次，补这些字段必须从原始事件重新导入 |',
            '| 球队城市、球馆经纬度 | 仓库维护的 project/src/venues.tsv；历季馆名取赛程快照 | 核对球队官方场馆信息后维护 TSV；并同步 database.py 的历史场址修正 |',
            '| 未来胜率、区间和评估指标 | 本项目 train-forecast.py 基于真实赛果训练计算 | 更新赛果后重新训练生成 forecast.js，再重新导入；这些值不是外部实际赛果 |',
            '| 中文球员别名 | 仓库维护的别名表及姓名解析规则 | 修改 database.py 的初始别名和 query_engine.py 的别名映射；中文名字由模型转换后仍须匹配真实ID |', '',
            '## 赛季与 On-Off 覆盖', '', '| 赛季结束年 | 赛段 | 统计记录 | 不重复球员 | 直接来源 | 估算 | 缺失 |', '|---|---|---:|---:|---:|---:|---:|']
        lines += ['| '+' | '.join(map(str,tuple(r)))+' |' for r in coverage]
        lines += ['', '## BPM 高级指标覆盖与缺口', '',
            '下表是已入库的非空值数量；0 表示当前快照没有该指标，不表示球员的指标数值为零。基础数据存在也不代表高级指标已经补齐。', '',
            '| 赛季结束年 | 赛段 | 统计记录 | BPM 非空 | OBPM 非空 | DBPM 非空 |', '|---|---|---:|---:|---:|---:|']
        lines += ['| '+' | '.join(map(str,tuple(r)))+' |' for r in advanced_coverage]
        lines += ['', '## 字段结构', '']
        for name, columns in fields.items():
            lines += [f'### {name}', '', ', '.join(f'`{field}` ({kind or "derived"})' for field,kind in columns), '']
        lines += ['### 会话数据', '',
            '`sessions`：id、revision、state_json、created_at、updated_at。',
            '`revisions`：session_id、revision、state_json（可恢复的图表状态）。',
            '`messages`：session_id、role、text、mode、created_at（分析指令与操作反馈；不保存音频）。', '',
            '## 可查询指标', '',
            '`player_metrics`：On-Off、出场数、总分钟、场均分钟、场均得分 / 篮板 / 助攻、投篮命中率。',
            '`team_metrics`：按已结束比赛计算场均得分 / 失分 / 净胜分、胜率。',
            '`team_seasons`：主场城市、场馆、经纬度；沿用原页面历史坐标修正，场馆名称取该赛季主场赛程，不填造历史场馆。', '',
            '## 通用分析目录', '',
            '球员：基础总量/场均、投篮/三分/罚球命中率、真实/有效命中率、正负值、BPM/OBPM/DBPM、On-Off；没有原始数据的指标保持缺失。',
            '球队：胜负、胜率、胜减负累计积分、得失分、逐场走势；赛程按主客队拆分查询。',
            '预测：未来10场概率、期望积分与区间、窗口期望胜场；验证/测试指标与真实赛果分开。',
            '投篮：横纵坐标、命中、两分/三分、出手顺序，支持分箱密度和命中率聚合。',
            '查询工具支持跨季、球队/球员解析、条件、排序前N、分组聚合、加减乘除计算指标；单图上限50000条，超限明确请求聚合，不静默截断。', '',
            '## 导入来源指纹', '', '| 文件 | SHA-256 |', '|---|---|']
        lines += [f'| {r[0]} | `{r[1]}` |' for r in sources]
        text='\n'.join(lines)+'\n'
        target=DATA_DB.parent/'README.md'
        temp=target.with_suffix('.md.tmp')
        temp.write_text(text,encoding='utf-8')
        os.replace(temp,target)
        return target

if __name__ == '__main__':
    print(refresh_inventory())
