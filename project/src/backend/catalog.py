"""Discoverable semantic catalog. Models choose fields; query code owns all computation."""
PLAYER_METRICS={
 'games':('出场数','场'),'minutes':('总出场分钟','分钟'),'minutes_per_game':('场均分钟','分钟'),
 'points':('总得分','分'),'points_per_game':('场均得分','分/场'),
 'rebounds':('总篮板','个'),'rebounds_per_game':('场均篮板','个/场'),
 'assists':('总助攻','次'),'assists_per_game':('场均助攻','次/场'),
 'fgm':('投篮命中数','次'),'fga':('投篮出手数','次'),'fg_pct':('投篮命中率','%'),
 'fg3m':('三分命中数','次'),'fg3a':('三分出手数','次'),'fg3_pct':('三分命中率','%'),
 'fg3m_per_game':('场均三分命中','次/场'),'fg3a_per_game':('场均三分出手','次/场'),
 'ftm':('罚球命中数','次'),'fta':('罚球出手数','次'),'ft_pct':('罚球命中率','%'),
 'efg_pct':('有效命中率 eFG%','%'),'ts_pct':('真实命中率 TS%','%'),
 'plus_minus':('累计正负值','分'),'plus_minus_per_game':('场均正负值','分/场'),
 'onoff':('On-Off','分/百回合'),'bpm':('BPM','分/百回合'),'obpm':('进攻BPM','分/百回合'),'dbpm':('防守BPM','分/百回合'),
}
TEAM_METRICS={'games':('比赛数','场'),'wins':('胜场','场'),'losses':('负场','场'),'score':('累计积分（胜减负）','分'),
 'win_pct':('胜率','%'),'points_per_game':('场均得分','分/场'),'allowed_per_game':('场均失分','分/场'),'margin_per_game':('场均净胜分','分/场')}
FIELDS={
 'season':('赛季结束年','number'),'stage':('赛段','string'),'team_id':('球队ID','string'),'team_name':('球队','string'),
 'player_id':('球员ID','string'),'player_name':('球员','string'),'abbreviation':('球队缩写','string'),
 'game_date':('日期','date'),'game_id':('比赛ID','string'),'opponent':('对手','string'),'opponent_id':('对手ID','string'),
 'status':('比赛状态','string'),'home':('主场标记','number'),'arena':('球馆','string'),'city':('城市','string'),
 'onoff_source':('On-Off来源','string'),'record_id':('记录ID','string'),'label':('标签','string'),
 'shot_order':('出手顺序','number'),'made':('是否命中','number'),'three':('是否三分','number'),
 'model_name':('预测模型','string'),'evaluation':('评估阶段','string'),
}
def numeric(items):return {key:{'label':value[0],'unit':value[1],'type':'number'} for key,value in items.items()}
METRICS=numeric({**PLAYER_METRICS,**TEAM_METRICS,
 'home_points':('主队得分','分'),'away_points':('客队得分','分'),'points_against':('对手得分','分'),'points_scored':('本队得分','分'),
 'probability':('预测胜率','%'),'expected_score':('预测累计积分','分'),'low':('80%区间下限','分'),'high':('80%区间上限','分'),
 'expected_wins':('预测窗口期望胜场','场'),'win_low':('80%胜场下限','场'),'win_high':('80%胜场上限','场'),
 'longitude':('经度','°'),'latitude':('纬度','°'),'shot_x':('投篮横坐标','英尺'),'shot_y':('投篮纵坐标','英尺'),
 'made':('命中','次'),'three':('三分标记',''),'attempts':('出手数','次'),'count':('记录数','条'),
 'accuracy':('预测准确率','%'),'auc':('AUC',''),'brier':('Brier分数',''),'log_loss':('对数损失',''),
 'season':('赛季结束年','年'),'shot_order':('出手顺序','次'),'home':('主场标记',''),
})
DIMENSIONS={k:{'label':v[0],'type':v[1]} for k,v in FIELDS.items()}
COMMON=['season','stage','team_id','team_name','abbreviation']
DATASETS={
 'players':{'label':'球员赛季数据','fields':COMMON+['record_id','player_id','player_name','onoff_source']+list(PLAYER_METRICS),'grain':'球员×球队×赛季×赛段；单人跨赛季请指定seasons'},
 'teams':{'label':'球队战绩与场均得失分','fields':COMMON+['record_id']+list(TEAM_METRICS),'grain':'球队×赛季×赛段'},
 'standings':{'label':'逐场累计战绩走势','fields':COMMON+['record_id','game_id','game_date','opponent','opponent_id','home','wins','losses','score','win_pct','points_scored','points_against'],'grain':'球队×已结束比赛'},
 'games':{'label':'赛程和比分','fields':COMMON+['record_id','game_id','game_date','opponent','opponent_id','status','home','points_scored','points_against','margin_per_game','arena','city'],'grain':'球队×比赛（同场双方各一行）'},
 'forecasts':{'label':'未来赛程预测','fields':COMMON+['record_id','game_id','game_date','opponent','opponent_id','home','probability','expected_score','low','high'],'grain':'球队×预测比赛'},
 'forecast_teams':{'label':'球队预测','fields':COMMON+['record_id','games','wins','losses','score','expected_wins','win_low','win_high'],'grain':'球队×预测窗口'},
 'venues':{'label':'历年球队主场与坐标','fields':COMMON+['record_id','city','arena','longitude','latitude'],'grain':'球队×赛季'},
 'shots':{'label':'逐次投篮','fields':COMMON+['record_id','player_id','player_name','shot_order','shot_x','shot_y','made','three','attempts'],'grain':'球员×球队×赛季×赛段×出手；全部原始点均可查询，密集数据建议heatmap或聚合'},
 'model_evaluations':{'label':'预测模型历史验证和测试指标','fields':['record_id','season','model_name','evaluation','games','log_loss','brier','accuracy','auc'],'grain':'模型×验证/测试组'},
 'team_history':{'label':'球队历史战绩','fields':COMMON+['record_id','wins','losses','games','score','win_pct'],'grain':'球队×常规赛赛季'},
}
for dataset in DATASETS.values():dataset['fields']=list(dict.fromkeys(dataset['fields']+['label']))
def field_meta(key):return METRICS.get(key,DIMENSIONS.get(key,{'label':key,'type':'string'}))
def catalog():
 return {'datasets':{k:{**v,'fields':{f:field_meta(f) for f in v['fields']}} for k,v in DATASETS.items()},
 'rules':['所有值来自本地快照，缺失不补零。','球员交易分队记录不直接平均On-Off/BPM。player_total可按球员汇总基础计数并重新算比率，高级影响力跨队缺失。',
 '只有用户要求才设置limit或出场门槛。季节编号为结束年。','中文球员姓名请转换为英文全名entity_queries/player_queries交给工具检索；可使用数据库别名。无法唯一匹配会返回候选。',
 '不能请求数据库没有的抢断/盖帽/年龄/伤病/投篮日期等字段；返回明确说明，不编造。']}

FIELD_ALIASES={
 'points_per_game':['场均得分','场均分','PPG','PTS/G','得分'],
 'rebounds_per_game':['场均篮板','RPG','REB/G','篮板'],
 'assists_per_game':['场均助攻','APG','AST/G','助攻'],
 'minutes_per_game':['场均时间','场均分钟','MPG','MIN/G'],
 'bpm':['BPM','Box Plus Minus','综合BPM'],'obpm':['OBPM','进攻BPM'],'dbpm':['DBPM','防守BPM'],
 'onoff':['On-Off','On/Off','在场离场净效率差'],'plus_minus':['正负值','+/-','PM'],
 'fg_pct':['FG%','投篮命中率'],'fg3_pct':['3P%','3PT%','三分命中率'],'ft_pct':['FT%','罚球命中率'],
 'efg_pct':['eFG%','有效命中率'],'ts_pct':['TS%','真实命中率'],
 'points':['总得分','PTS'],'rebounds':['总篮板','REB'],'assists':['总助攻','AST'],
 'games':['出场数','出场次数','GP'],'wins':['胜场','胜场数'],'losses':['负场','负场数'],'win_pct':['胜率'],
}
for _field,_aliases in FIELD_ALIASES.items():METRICS[_field]['aliases']=_aliases
