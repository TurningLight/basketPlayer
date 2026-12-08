"""Bounded, deterministic semantic queries; no model-generated SQL or executable code."""
import ast,math,re,struct,unicodedata,hashlib,json
from functools import lru_cache
from collections import defaultdict
from difflib import get_close_matches
from .database import connect
from .catalog import DATASETS,METRICS,field_meta

def normalize(text):return ''.join(c for c in unicodedata.normalize('NFKD',str(text)).casefold() if c.isalnum() and not unicodedata.combining(c))
ALIASES={
 '卢卡东契奇':'1629029','东契奇':'1629029','塔图姆':'1628369','杰森塔图姆':'1628369','杰森·塔图姆':'1628369',
 '杰伦布朗':'1627759','布朗':'1627759','安东尼戴维斯':'203076','戴维斯':'203076','浓眉':'203076','欧文':'202681','凯里欧文':'202681',
 '爱德华兹':'1630162','安东尼爱德华兹':'1630162','文班亚马':'1641705','维克托文班亚马':'1641705','布伦森':'1628973',
 '米切尔':'1628378','多诺万米切尔':'1628378','利拉德':'203081','巴特勒':'202710','伦纳德':'202695','科怀伦纳德':'202695',
 '保罗乔治':'202331','恩比德':'203954','马克西':'1630178','莫兰特':'1629630','贾莫兰特':'1629630','锡安':'1629627',
 '特雷杨':'1629027','布克':'1626164','德文布克':'1626164','萨博尼斯':'1627734','申京':'1630578','班凯罗':'1631094',
 '哈利伯顿':'1630169','哈利伯顿':'1630169','加兰':'1629636','小贾伦杰克逊':'1628991','康宁汉姆':'1630595','斯科蒂巴恩斯':'1630567',
 '贾马尔穆雷':'1627750','贾马尔默里':'1627750','穆雷':'1627750','拉梅洛鲍尔':'1630163','拉文':'203897','克莱汤普森':'202691',
 '克莱':'202691','汤普森':'202691','德雷蒙德格林':'203110','追梦':'203110','克里斯保罗':'101108','保罗':'101108',
 '威斯布鲁克':'201566','威少':'201566','戈贝尔':'203497','鲁迪戈贝尔':'203497','唐斯':'1626157','德罗赞':'201942',
 '波尔津吉斯':'204001','霍勒迪':'201950','霍勒迪':'201950','阿德巴约':'1628389','热巴':'1628389','科比':'977','科比布莱恩特':'977',
 '邓肯':'1495','诺维茨基':'1717','诺维斯基':'1717','韦德':'2548','德维恩韦德':'2548','安东尼':'2546','卡梅隆安东尼':'2546',
 '凯文加内特':'708','加内特':'708','纳什':'959','史蒂夫纳什':'959','雷阿伦':'951','皮尔斯':'1718','麦迪':'1503',
 '卢卡':'1629029','斯蒂芬库里':'201939','斯蒂芬·库里':'201939','凯文杜兰特':'201142','尼古拉约基奇':'203999',
 '扬尼斯阿德托昆博':'203507','谢伊吉尔杰斯亚历山大':'1628983','亚历山大':'1628983','詹姆斯哈登':'201935',
 '勒布朗詹姆斯':'2544','詹姆斯':'2544','哈登':'201935','库里':'201939','杜兰特':'201142','约基奇':'203999','字母哥':'203507',
}
def resolve_player_ids(queries):
    if not queries:return []
    with connect() as db:
        players=[dict(r) for r in db.execute('SELECT * FROM players')]
        aliases={normalize(a):str(pid) for a,pid in db.execute('SELECT alias,player_id FROM player_aliases')}
    aliases.update({normalize(k):v for k,v in ALIASES.items()})
    lookup={normalize(r['name']):r['player_id'] for r in players};ids={r['player_id'] for r in players};out=[]
    for text in queries:
        key=normalize(text);found={aliases[key]} if key in aliases and aliases[key] in ids else {lookup[key]} if key in lookup else {text} if text in ids else set()
        if not found:found={r['player_id'] for r in players if key and key in normalize(r['name'])}
        if len(found)!=1:
            candidates=[r['name'] for r in players if r['player_id'] in found][:12]
            if not candidates:candidates=[next(r['name'] for r in players if r['player_id']==lookup[k]) for k in get_close_matches(key,lookup,n=5,cutoff=.45)]
            raise ValueError(f'球员“{text}”无法唯一匹配。请用英文全名核对；候选：{candidates or "无（不要编造ID）"}')
        out.extend(found)
    return list(dict.fromkeys(out))
def resolve_team_ids(queries):
    if not queries:return []
    with connect() as db:
        teams=[dict(r) for r in db.execute('SELECT t.team_id,t.name_zh,ts.name_en,ts.abbreviation FROM teams t JOIN team_seasons ts USING(team_id)')]
    out=[]
    for text in queries:
        key=normalize(text);matches={t['team_id'] for t in teams if any(key==normalize(t[f]) or len(key)>1 and key in normalize(t[f]) for f in ['team_id','name_zh','name_en','abbreviation'])}
        if len(matches)!=1:raise ValueError(f'球队“{text}”无法唯一匹配，请补充全名。')
        out.extend(matches)
    return list(dict.fromkeys(out))
def player_metrics(rows):
    result=[]
    for r in rows:
        r=dict(r);extra=json.loads(r.pop('extras_json','{}'))
        for key in ['fg3m','fg3a','bpm','obpm','dbpm']:r[key]=extra.get(key,r.get(key))
        r['plus_minus']=extra.get('pm',r.get('plus_minus'))
        gp=r.get('games')
        for total in ['minutes','points','rebounds','assists','fg3m','fg3a','plus_minus']:
            r[total+'_per_game']=r.get(total)/gp if gp and r.get(total) is not None else None
        for field,made,attempted in [('fg_pct','fgm','fga'),('fg3_pct','fg3m','fg3a'),('ft_pct','ftm','fta')]:
            r[field]=100*r[made]/r[attempted] if r.get(attempted) and r.get(made) is not None else None
        r['efg_pct']=100*(r['fgm']+.5*r['fg3m'])/r['fga'] if r.get('fga') and r.get('fg3m') is not None else None
        r['ts_pct']=100*r['points']/(2*(r['fga']+.44*r['fta'])) if r.get('fga') is not None and r.get('fta') is not None and r['fga']+.44*r['fta'] else None
        r['label']=r.get('player_name','')+' · '+r.get('abbreviation','')+' · '+str(r['season'])
        result.append(r)
    return result

def source_rows(q,raw_shots=False):
    dataset=q.dataset
    with connect() as db:
        seasons=q.seasons if q.seasons is not None else [q.season or db.execute('SELECT MAX(season) FROM team_seasons').fetchone()[0]]
        if q.all_seasons:seasons=[r[0] for r in db.execute('SELECT DISTINCT season FROM team_seasons')]
        available={r[0] for r in db.execute('SELECT DISTINCT season FROM team_seasons')}
        if not seasons or not set(seasons)<=available:raise ValueError('请求的赛季不在数据库中，支持2011–2027结束年的赛季。')
        pids=resolve_player_ids(q.player_queries);tids=resolve_team_ids(q.team_queries)
        if q.team_id:tids.append(q.team_id)
        def scope(alias='s',stage=True):
            conditions=[alias+'.season IN ('+','.join('?' for _ in seasons)+')'];args=list(seasons)
            if stage:conditions.append(alias+'.stage=?');args.append(q.stage)
            if tids:conditions.append(alias+'.team_id IN ('+','.join('?' for _ in tids)+')');args+=tids
            if pids:
                if dataset not in ['players','shots']:raise ValueError('该数据集没有球员维度，请选players或shots。')
                conditions.append(alias+'.player_id IN ('+','.join('?' for _ in pids)+')');args+=pids
            return ' AND '.join(conditions),args
        names=' JOIN teams t ON t.team_id=s.team_id JOIN team_seasons ts ON ts.team_id=s.team_id AND ts.season=s.season '
        fields='t.name_zh AS team_name,ts.abbreviation'
        if dataset=='players':
            where,args=scope()
            rows=db.execute('SELECT s.*,p.name AS player_name,'+fields+' FROM player_seasons s JOIN players p USING(player_id)'+names+' WHERE '+where,args)
            result=player_metrics(rows)
            # Career bundles are independently persisted and fill any genuinely absent roster rows.
            existing={r['record_id'] for r in result}
            career=db.execute('SELECT s.*,p.name AS player_name,'+fields+' FROM career_records s JOIN players p USING(player_id)'+names+' WHERE '+where,args)
            for r in career:
                if r['record_id'] not in existing:
                    v=dict(r);v['onoff_source']='missing' if v['onoff'] is None else 'estimated' if v['onoff_games'] else 'basketball_reference';result.extend(player_metrics([v]))
            if q.grain=='player_total':
                groups=defaultdict(list)
                for r in result:groups[(r['season'],r['stage'],r['player_id'])].append(r)
                result=[]
                for (season,stage,pid),records in groups.items():
                    if len(records)==1:result.extend(records);continue
                    r=dict(records[0]);r.update(record_id=f'{season}:{stage}:TOTAL:{pid}',team_id='TOTAL',team_name='跨队合计',abbreviation='TOT')
                    for key in ['games','minutes','points','rebounds','assists','fgm','fga','ftm','fta','fg3m','fg3a','plus_minus']:
                        values=[row.get(key) for row in records];r[key]=sum(values) if all(v is not None for v in values) else None
                    for key in ['onoff','bpm','obpm','dbpm']:r[key]=None
                    r['onoff_source']='missing';result.extend(player_metrics([r]))
            return result
        if dataset in ['games','standings','teams']:
            where,args=scope('s')
            sql='''WITH sides AS (
            SELECT game_id,season,stage,game_date,start_time,home_team_id team_id,away_team_id opponent_id,home_points points_scored,away_points points_against,1 home,status,arena,city FROM games
            UNION ALL SELECT game_id,season,stage,game_date,start_time,away_team_id,home_team_id,away_points,home_points,0,status,arena,city FROM games)
            SELECT s.*,t.name_zh team_name,ts.abbreviation,o.name_zh opponent FROM sides s'''+names+''' JOIN teams o ON o.team_id=s.opponent_id WHERE '''+where+' ORDER BY game_date,start_time,game_id'
            rows=[dict(r) for r in db.execute(sql,args)]
            for r in rows:r.update(record_id=f'{r["team_id"]}:{r["game_id"]}',margin_per_game=r['points_scored']-r['points_against'] if r['points_scored'] is not None and r['points_against'] is not None else None,label=r['game_date']+' · '+r['team_name']+'–'+r['opponent'])
            if dataset=='games':return rows
            totals=defaultdict(lambda:{'games':0,'wins':0,'losses':0,'points':0,'allowed':0});result=[]
            for r in rows:
                if r['status']!='final' or r['points_scored'] is None or r['points_against'] is None:continue
                key=(r['season'],r['stage'],r['team_id']);v=totals[key];v['games']+=1
                v['wins']+=int(r['points_scored']>r['points_against']);v['losses']+=int(r['points_scored']<r['points_against']);v['points']+=r['points_scored'];v['allowed']+=r['points_against']
                r.update(games=v['games'],wins=v['wins'],losses=v['losses'],score=v['wins']-v['losses'],win_pct=100*v['wins']/v['games'])
                if dataset=='standings':result.append(r)
                else:
                    v['row']={**r,'record_id':':'.join(map(str,key)),'label':r['team_name']+' · '+str(r['season']),'points_per_game':v['points']/v['games'],'allowed_per_game':v['allowed']/v['games'],'margin_per_game':(v['points']-v['allowed'])/v['games']}
            return result if dataset=='standings' else [v['row'] for v in totals.values() if 'row' in v]
        if dataset=='shots':
            where,args=scope()
            batches=[dict(r) for r in db.execute('SELECT s.*,p.name player_name,'+fields+' FROM shot_batches s JOIN players p USING(player_id)'+names+' WHERE '+where,args)]
            if raw_shots:return batches
            if sum(r['shot_count'] for r in batches)>50000 and not q.aggregate:
                raise ValueError('逐次投篮超过50000条，请按球员/球队筛选或使用bin_by分箱聚合的密度热图。所有出手仍存储在数据库中。')
            def decoded():
                for row in batches:
                    base={k:row[k] for k in ['season','stage','team_id','player_id','player_name','team_name','abbreviation']}
                    for i,(x,y,flags) in enumerate(struct.iter_unpack('<hhB',row['samples'])):
                        yield base|{'record_id':f'{row["season"]}:{row["stage"]}:{row["team_id"]}:{row["player_id"]}:{i}','shot_order':i+1,'shot_x':x/10,'shot_y':y/10+5.25,'made':int(bool(flags&1)),'three':int(bool(flags&2)),'attempts':1,'label':row['player_name']+' #'+str(i+1)}
            return decoded()
        if dataset=='model_evaluations':
            return [dict(r)|{'label':r['model_name']+' · '+r['evaluation']} for r in db.execute('SELECT * FROM model_evaluations WHERE season IN ('+','.join('?' for _ in seasons)+')',seasons)]
        table={'forecasts':'forecast_games','forecast_teams':'forecast_teams','venues':'team_seasons','team_history':'team_history'}[dataset]
        where,args=scope(stage=False)
        extra=',o.name_zh opponent' if dataset=='forecasts' else ''
        join=' JOIN teams o ON o.team_id=s.opponent_id ' if dataset=='forecasts' else ''
        result=[dict(r) for r in db.execute('SELECT s.*,'+fields+extra+' FROM '+table+' s'+names+join+' WHERE '+where,args)]
        for r in result:
            r.setdefault('record_id',f'{dataset}:{r["season"]}:{r["team_id"]}');r.setdefault('stage','regular_season')
            r['label']=r['team_name']+(' · '+r['game_date'] if 'game_date' in r else ' · '+str(r['season']))
            if dataset=='team_history':r.update(games=r['wins']+r['losses'],score=r['wins']-r['losses'],win_pct=100*r['wins']/(r['wins']+r['losses']) if r['wins']+r['losses'] else None)
        return result

def matches(row,filters):
    for f in filters:
        v=row.get(f.field);target=f.value
        if f.op=='not_null':ok=v is not None
        elif f.op=='eq':ok=v==target
        elif f.op=='ne':ok=v!=target
        elif f.op=='contains':ok=v is not None and normalize(target) in normalize(v)
        elif f.op=='in':ok=v in (target if isinstance(target,list) else [target])
        else:
            if v is None or target is None:ok=False
            else:
                try:ok={'gt':lambda:v>target,'gte':lambda:v>=target,'lt':lambda:v<target,'lte':lambda:v<=target}[f.op]()
                except TypeError:raise ValueError(f'{f.field}筛选值类型不匹配。')
        if not ok:return False
    return True

def formula_value(formula,row,allowed):
    import operator
    operators={ast.Add:operator.add,ast.Sub:operator.sub,ast.Mult:operator.mul,ast.Div:operator.truediv}
    def evaluate(node):
        if isinstance(node,ast.Expression):return evaluate(node.body)
        if isinstance(node,ast.Constant) and type(node.value) in [int,float]:return node.value
        if isinstance(node,ast.Name) and node.id in allowed:return row.get(node.id)
        if isinstance(node,ast.UnaryOp) and isinstance(node.op,(ast.UAdd,ast.USub)):
            v=evaluate(node.operand);return None if v is None else v if isinstance(node.op,ast.UAdd) else -v
        if isinstance(node,ast.BinOp) and type(node.op) in operators:
            left,right=evaluate(node.left),evaluate(node.right)
            if left is None or right is None:return None
            try:return operators[type(node.op)](left,right)
            except ZeroDivisionError:return None
        raise ValueError('计算字段只允许已知数值字段、数值常量和加减乘除。')
    try:
        value=evaluate(ast.parse(formula,mode='eval'))
        return value if value is None or isinstance(value,(int,float)) and math.isfinite(value) else None
    except (SyntaxError,OverflowError):raise ValueError('计算公式无效。')

def fast_shot_density(q):
    """Count raw coordinate/flag tuples directly; avoid millions of transient row dictionaries."""
    counts={};sx=q.bin_by['shot_x'];sy=q.bin_by['shot_y']
    for batch in source_rows(q,raw_shots=True):
        for x,y,flags in struct.iter_unpack('<hhB',batch['samples']):
            key=(math.floor(x/(10*sx)),math.floor((y+52.5)/(10*sy)))
            value=counts.get(key)
            if value is None:counts[key]=[1,int(bool(flags&1)),int(bool(flags&2))]
            else:value[0]+=1;value[1]+=int(bool(flags&1));value[2]+=int(bool(flags&2))
    result=[]
    for (x,y),(attempts,made,three) in counts.items():
        values={'attempts':attempts,'count':attempts,'made':made,'three':three}
        row={'shot_x':round(x*sx,6),'shot_y':round(y*sy,6),'label':f'{x*sx:g} / {y*sy:g}'}
        group=tuple(row[field] for field in q.group_by)
        row['record_id']='group:'+hashlib.sha256(json.dumps([q.dataset,q.group_by,group],ensure_ascii=False).encode()).hexdigest()[:20]
        for field,op in q.aggregate.items():row[field]=attempts if op=='count' else values[field]
        result.append(row)
    return result

def query_records(query):
    from .database import DATA_DB
    from .semantics import Query
    normalized=Query.model_validate(query).model_dump_json()
    wal=DATA_DB.with_name(DATA_DB.name+'-wal')
    signature=(str(DATA_DB),DATA_DB.stat().st_mtime_ns,DATA_DB.stat().st_size,wal.stat().st_mtime_ns if wal.exists() else 0,wal.stat().st_size if wal.exists() else 0)
    return _query_records(normalized,signature)

@lru_cache(maxsize=12)
def _query_records(normalized,signature):
    from .semantics import Query
    q=Query.model_validate_json(normalized)
    allowed=set(DATASETS[q.dataset]['fields']);derived={d.name for d in q.derived}
    requested=[f.field for f in q.filters]+q.group_by+list(q.aggregate)+list(q.bin_by)+[s.field for s in q.sort]
    invalid=set(requested)-allowed-derived-{'count'}
    if invalid:raise ValueError(f'数据集{q.dataset}没有字段{sorted(invalid)}；请使用数据目录中的真实字段。')
    if q.group_by and not q.aggregate:raise ValueError('分组需要明确聚合指标，如aggregate={"points":"sum"}。')
    for key,op in q.aggregate.items():
        if key!='count' and field_meta(key).get('type')!='number' and op!='count':raise ValueError('该字段不是数值，不能做数值聚合：'+key)
        if key in ['onoff','bpm','obpm','dbpm'] and op in ['sum','avg']:raise ValueError('不能直接加总或平均On-Off/BPM；请保留分队赛季记录或选择min/max。')
    for field,step in q.bin_by.items():
        if not math.isfinite(step) or step<=0:raise ValueError('分箱间隔必须大于0。')
    preaggregated=q.dataset=='shots' and set(q.group_by)=={'shot_x','shot_y'} and set(q.bin_by)=={'shot_x','shot_y'} and not q.filters and bool(q.aggregate) and all(k in ['attempts','made','three','count'] and op in ['sum','count'] for k,op in q.aggregate.items())
    rows=fast_shot_density(q) if preaggregated else source_rows(q)
    base_filters=[f for f in q.filters if f.field not in derived]
    for field,step in q.bin_by.items():
        if not math.isfinite(step) or step<=0:raise ValueError('分箱间隔必须大于0。')
    rows=(r for r in rows if matches(r,base_filters))
    if q.aggregate and not preaggregated:
        groups={}
        for r in rows:
            for field,step in q.bin_by.items():
                if isinstance(r.get(field),(int,float)):r[field]=round(math.floor(r[field]/step)*step,6)
            group=tuple(r.get(f) for f in q.group_by)
            values=groups.setdefault(group,{k:[0,0,None,None] for k in q.aggregate})
            for key in q.aggregate:
                value=1 if key=='count' else r.get(key)
                if value is not None:
                    v=values[key];v[0]+=value if isinstance(value,(int,float)) else 0;v[1]+=1;v[2]=value if v[2] is None else min(v[2],value);v[3]=value if v[3] is None else max(v[3],value)
            if len(groups)>50000:raise ValueError('分组超过50000项，请使用更大分箱间隔或减少分组维度。')
        result=[]
        for group,values in groups.items():
            r=dict(zip(q.group_by,group));r['record_id']='group:'+hashlib.sha256(json.dumps([q.dataset,q.group_by,group],ensure_ascii=False).encode()).hexdigest()[:20]
            r['label']=' · '.join(str(v) for v in group) or '全部数据'
            for key,op in q.aggregate.items():
                total,n,low,high=values[key]
                r[key]=n if op=='count' or key=='count' else None if not n else total if op=='sum' else total/n if op=='avg' else low if op=='min' else high
            result.append(r)
        rows=result
    else:
        import itertools
        rows=list(itertools.islice(rows,50001)) if not q.sort and not q.limit else list(rows)
    output_fields=set(q.group_by)|set(q.aggregate)|{'label','record_id'} if q.aggregate else allowed
    for d in q.derived:
        if d.name in output_fields:raise ValueError('计算字段不能覆盖查询输出字段：'+d.name)
        for row in rows:row[d.name]=formula_value(d.formula,row,output_fields|{'count'})
        # Validate formulas even when filters return no rows.
        formula_value(d.formula,{},output_fields|{'count'});allowed.add(d.name);output_fields.add(d.name)
    rows=[r for r in rows if matches(r,[f for f in q.filters if f.field in derived])]
    if q.sort:rows.sort(key=lambda r:(str(r.get('player_id',r.get('team_id',''))),r['record_id']))
    for order in reversed(q.sort):
        if order.field not in output_fields:
            label=METRICS.get(order.field,{}).get('label')
            aliases=[d.name for d in q.derived if label and d.label==label]
            if len(aliases)==1:order.field=aliases[0]
            else:raise ValueError('排序字段不在聚合结果中：'+order.field)
        present=[r for r in rows if r.get(order.field) is not None];missing=[r for r in rows if r.get(order.field) is None]
        rows=sorted(present,key=lambda r:r[order.field],reverse=order.direction=='desc')+missing
    if q.limit:rows=rows[:q.limit]
    if len(rows)>50000:raise ValueError(f'查询返回{len(rows)}条记录，超过单视图50000条；请指定球员/球队/赛季，或先分组统计。不会静默截取数据。')
    return rows

def query_metadata(query,rows):
    from .semantics import Query
    q=Query.model_validate(query)
    metrics=dict(METRICS)
    for d in q.derived:metrics[d.name]={'label':d.label,'unit':d.unit,'type':'number'}
    available=list(dict.fromkeys(k for r in rows[:3] for k in r if k not in ['extras_json','onoff_games']))
    if not rows:available=DATASETS[q.dataset]['fields']+[d.name for d in q.derived]
    numeric=[key for key in available if key in metrics]
    return metrics,{'dataset':q.dataset,'dataset_label':DATASETS[q.dataset]['label'],'fields':{f:metrics.get(f,field_meta(f)) for f in available},'numeric_fields':numeric,'records':len(rows),'grain':q.grain,'limited':q.limit,'aggregate':q.aggregate}
