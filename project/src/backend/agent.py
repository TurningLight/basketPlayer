"""Stateful inspect -> plan -> execute -> verify loop, inspired by Data Formulator.
Models choose typed plans; tools own queries, entity identities, rendering state and revisions.
"""
from copy import deepcopy
from contextlib import asynccontextmanager
import json
import re
from typing import TypedDict
import httpx
from pydantic import ValidationError
from langgraph.graph import StateGraph, START, END
from .config import settings
from .semantics import Plan, Query, METRICS, query_players, resolve_entity
from .catalog import catalog,DATASETS,field_meta
from .query_engine import query_metadata,matches,resolve_player_ids,resolve_team_ids
from .database import connect
from .sessions import get_session, save_session, revision_state, messages
from .chart_skill import chart_skill_context

class CloudError(Exception):
    pass

class PlanFormatError(CloudError):
    """A malformed model tool response, eligible for one bounded repair."""
    pass

_model_client = None

async def open_model_client():
    global _model_client
    _model_client = httpx.AsyncClient(timeout=httpx.Timeout(45,connect=8,pool=5),follow_redirects=False)

async def close_model_client():
    global _model_client
    if _model_client is not None:
        await _model_client.aclose()
        _model_client = None

@asynccontextmanager
async def model_transport():
    if _model_client is not None:
        yield _model_client
    else:
        async with httpx.AsyncClient(timeout=45,follow_redirects=False) as client:
            yield client

class Flow(TypedDict, total=False):
    session: dict
    text: str
    plan: Plan
    profile: dict
    result: dict
    reply: str
    mode: str
    attempts: int
    error: str | None
    trace: list[dict]


def inspect_node(flow):
    rows=query_players(flow['session']['query'])
    with connect() as db:
        seasons=[r[0] for r in db.execute('SELECT DISTINCT season FROM team_seasons ORDER BY season')]
        teams=[dict(r) for r in db.execute('SELECT DISTINCT t.team_id,t.name_zh,ts.name_en,ts.abbreviation FROM teams t JOIN team_seasons ts USING(team_id) WHERE ts.season=?',(max(seasons),))]
    _,metadata=query_metadata(flow['session']['query'],rows)
    metadata['non_null']={key:sum(r.get(key) is not None for r in rows) for key in metadata['numeric_fields']}
    profile={'records':len(rows),'catalog':catalog(),'seasons':seasons,'teams':teams,'current_data':metadata}
    return {'profile':profile,'attempts':0,'error':None,'trace':[{'step':'inspect','detail':f'加载{len(DATASETS)}类数据目录与{len(rows)}条当前记录'}]}


async def model_plan(model,text,state,profile,error=None):
    prompt='''你是 Court Atlas 的通用数据可视化 Agent。读取完整data_profile.catalog和当前视图，返回apply_analysis_plan。
你可以在现场组合查询和图形，绝不限于On-Off示例。只使用目录真实字段；不能因为旧例子拒绝得分、BPM、三分、球队、预测、投篮等合法需求。
create 可指定完整query（dataset/season/seasons/all_seasons/stage/team_queries/player_queries/grain/filters/group_by/aggregate/derived/sort/limit）。用户要求前20名，必须sort降序+limit20；所有球员则不自动limit。排名按球员时grain=player_total，交易分队基础数据先合并总量再算场均/比率；On-Off/BPM不得跨队直接平均。
姓名：中文全名/简称/带间隔点的姓名应先转换为球员英文全名，如卢卡东契奇=Luka Doncic、塔图姆=Jayson Tatum。工具按数据库ID定位，可去重音。未知/同名先clarify；绝不猜测ID。entity_queries可同时高亮多人。查询用player_queries、team_queries（中文球队或缩写），不把英文或中文名字填入ID字段。
指标：场均得分=points_per_game、BPM=bpm、OBPM=obpm、DBPM=dbpm、三分命中率=fg3_pct、真实命中率=ts_pct。精确目录为准，有缺失就保留缺失而不补零。别混淆BPM、正负值plus_minus、On-Off。
图形：scatter/气泡图(数值x,y、可size_by、series_by)、bar(排名)、line/area(趋势)、pie/donut(非负份额)、radar(多指标)、heatmap(二维分组或投篮密度)、histogram(分布)、boxplot(分组分布)、table。x可以是目录的数值、日期或分类字段，metrics可选多个纵轴/雷达指标。用series_by拆分球队/球员。需要多个图时panels附加最多4个图，默认共用同一查询；若比较不同数据集，每个panel可指定独立query。图形由实时数据绘制，不生成假图片。
投篮x=shot_x、y=shot_y。全部投篮密度必须query.bin_by={shot_x:2,shot_y:2},group_by=[shot_x,shot_y],aggregate={attempts:sum,made:sum}，所有样本参与统计。命中率可derived=[{name:shot_pct,formula:made / attempts * 100,label:命中率,unit:%}]。单个球员散点可用未聚合逐次数据。聚合公式只允许字段、常数和加减乘除。无法从现有字段可靠计算时说明缺少什么。
球员跨季趋势query.all_seasons=true且player_queries，x=season；需要完整生涯总分则group_by=[player_id,player_name],aggregate={points:sum,games:sum}。源从2010–11开始，不要称为完整职业生涯。球队积分走势用standings、x=game_date,y=score,series_by=team_name；胜减负不是胜率。预测来源与真实比赛分开。地理可venues、经纬度散点标注。
修改当前视图：action=create且query=null表示保留当前筛选/排序/前N等，仅换图形/轴；要改数据则给完整query，不遗漏要保留的当前限制。只改颜色/亮度/字号/标题/方向/标签等用style，不重建数据。保留当前选中/高亮对象与上下文。
高亮用highlight+entity_query/entity_queries；条件强调用target_filters。代词指向当前高亮/框选；label与数值标签可labels设置。style：color,colors(十六进制色板),background,orientation,horizontal/vertical,symbol,font_size,line_width,labels,legend,grid,smooth,stack等。相对放大用size_factor=1.3（缩小0.8），相对更亮用opacity_delta=0.2（暗-0.2），绝不把相对要求当固定绝对数值。
纯轴/图形修改保留query；clear恢复样式，undo撤销；含糊需求clarify。支持多种真实数据组合，不承诺数据库没有的年龄、伤病、抢断、盖帽等信息。用message简短说明，数据由后端执行校验。'''

    prompt+='\n\n'+chart_skill_context(text,state)
    # Keep semantic context while excluding the unbounded undo stack and telemetry.
    model_state=deepcopy({key:state[key] for key in ('query','chart','selection','highlight','view_style','revision')})
    model_state['selection_count']=len(model_state['selection']);model_state['selection']=model_state['selection'][:60]
    model_state['highlight']['count']=len(model_state['highlight']['record_ids']);model_state['highlight']['record_ids']=model_state['highlight']['record_ids'][:60]
    model_state['presentation']=state.get('presentation',{})
    model_state['record_styles']=dict(list(state.get('record_styles',{}).items())[:20])
    context={'current_state':model_state,'data_profile':profile,'recent_messages':messages(state['id'])[-8:],'tool_error':error}
    body={'model':model,'messages':[{'role':'system','content':prompt},{'role':'user','content':json.dumps(context,ensure_ascii=False)+'\n用户指令：'+text}],
        'tools':[{'type':'function','function':{'name':'apply_analysis_plan','description':'执行经验证的图表计划','parameters':Plan.model_json_schema()}}],
        'tool_choice':{'type':'function','function':{'name':'apply_analysis_plan'}},'enable_thinking':False,'max_tokens':2800}
    try:
        async with model_transport() as client:
            response=await client.post(settings.base_url+'/chat/completions',headers={'Authorization':'Bearer '+settings.api_key},json=body)
    except httpx.HTTPError as error:
        raise CloudError('模型服务暂时无法连接，请检查后端网络和 API 地址。') from error
    if response.status_code != 200:
        raise CloudError(f'模型服务返回 HTTP {response.status_code}，请检查模型权限、额度和地域配置。')
    try:
        calls=response.json()['choices'][0]['message']['tool_calls']
        if len(calls)!=1 or calls[0]['function']['name']!='apply_analysis_plan':
            raise ValueError('unexpected tool')
        return Plan.model_validate_json(calls[0]['function']['arguments'])
    except ValidationError as error:
        details=json.dumps(error.errors(include_input=False,include_url=False),ensure_ascii=False)[:1800]
        raise PlanFormatError('计划字段不符合工具schema：'+details) from error
    except (KeyError,IndexError,TypeError,ValueError) as error:
        raise PlanFormatError('请且仅调用一次apply_analysis_plan，并返回合法JSON参数；复合样式和对象修改放在同一个Plan。') from error


def local_plan(text,state):
    """A deliberately bounded offline parser, always disclosed as local rules."""
    lower=text.lower();kwargs={}
    year=re.search(r'20\d{2}',text)
    if year:
        year_value=int(year[0]); interval=re.search(r'(20\d{2})[–—-](\d{2,4})',text)
        if interval: year_value=int(interval[2]) if len(interval[2])==4 else 2000+int(interval[2])
        kwargs['season']=year_value
    if '上赛季' in text: kwargs['season']=state['query']['season']-1
    if '季后赛' in text: kwargs['stage']='playoffs'
    elif '常规赛' in text: kwargs['stage']='regular_season'
    elif '附加赛' in text: kwargs['stage']='play_in'
    colors={'红':'#f28c8c','金':'#efd49a','黄':'#efd49a','蓝':'#8fc7f2','绿':'#9ecdb0','紫':'#c5b6ee','白':'#edf0f2'}
    for word,color in colors.items():
        if word in text: kwargs['color']=color;break
    if any(w in text for w in ['大一点','放大','加粗','加大','更大']): kwargs['size_factor']=1.3;kwargs['outline_width']=4
    if '小一点' in text: kwargs['size_factor']=.8
    if any(w in text for w in ['更亮','变亮','亮一些','提高亮度']): kwargs['opacity_delta']=.2
    if '暗' in text: kwargs['opacity_delta']=-.2
    if any(w in lower for w in ['撤销','undo','上一步']): return Plan(action='undo')
    if any(w in text for w in ['恢复默认','取消高亮','清除高亮','清除选择']): return Plan(action='clear')
    entity=None
    with connect() as db:
        names=db.execute('SELECT alias FROM player_aliases UNION SELECT name FROM players').fetchall()
    for (name,) in sorted(names,key=lambda r:len(r[0]),reverse=True):
        if name.casefold() in lower:
            entity=name;break
    if entity and (any(w in text for w in ['高亮','哪个点','标出','找到','标记','加粗','放大']) or 'highlight' in lower):
        return Plan(action='highlight',entity_query=entity,**{k:v for k,v in kwargs.items() if k not in ['season','stage']})
    if any(k in kwargs for k in ['color','size_scale','size_factor','opacity','opacity_delta']):
        return Plan(action='style',**{k:v for k,v in kwargs.items() if k not in ['season','stage']})
    metric_aliases={'onoff':['on-off','onoff','在场','离场'],'obpm':['obpm','进攻bpm'],'dbpm':['dbpm','防守bpm'],'bpm':['bpm'],
        'points_per_game':['场均得分','场均分','得分'],'rebounds_per_game':['场均篮板','篮板'],'assists_per_game':['场均助攻','助攻'],
        'fg3_pct':['三分命中率'],'fg_pct':['投篮命中率'],'ft_pct':['罚球命中率'],'ts_pct':['真实命中率']}
    metric=next((key for key,words in metric_aliases.items() if any(w in lower for w in words)),None)
    if metric or any(w in text for w in ['散点','柱状','折线','表格','环图','直方','雷达']):
        kind=next((v for k,v in [('散点','scatter'),('柱状','bar'),('折线','line'),('表格','table'),('环图','donut'),('直方','histogram'),('雷达','radar')] if k in text),'bar' if metric!='onoff' else 'scatter')
        query=deepcopy(state['query']);query.update({k:v for k,v in kwargs.items() if k in ['season','stage']})
        top=re.search(r'(?:前|top\s*)([0-9]+|二十|十)',lower)
        if top:
            n={'二十':20,'十':10}.get(top[1],int(top[1]) if top[1].isdigit() else 20)
            query.update(limit=n,sort=[{'field':metric or 'points_per_game','direction':'desc'}],grain='player_total')
        if entity:query['player_queries']=[entity]
        return Plan(action='create',query=Query.model_validate(query),chart_type=kind,x='minutes_per_game' if kind=='scatter' else 'label',y=metric or state.get('chart',{}).get('y','points_per_game'))
    if any(w in text for w in ['赛程','预测','球员数据','战绩走势']):
        page='events' if '赛程' in text else 'forecast' if '预测' in text else 'player' if '球员数据' in text else 'standings'
        return Plan(action='navigate',target_page=page)
    return Plan(action='clarify',message='本地规则支持：查看全联盟 On-Off、把哈登高亮、改成红色或更亮、放大选中点、切换散点/柱状/表格、撤销。配置千问后可理解更自由的表达。')


async def plan_node(flow):
    state,text=flow['session'],flow['text']
    if settings.mode=='cloud' and not settings.cloud:
        raise CloudError('已选择云端模式，请先配置 DASHSCOPE_API_KEY 和 QWEN_BASE_URL。')
    if settings.cloud:
        # An empty canvas needs a planner immediately; skip the redundant intent round trip.
        model=(settings.planner_model or settings.intent_model) if not state.get('chart') else settings.intent_model
        async def request_plan(model):
            try:return await model_plan(model,text,state,flow['profile'],flow.get('error'))
            except PlanFormatError as error:
                try:return await model_plan(model,text,state,flow['profile'],str(error))
                except PlanFormatError as repair_error:
                    raise CloudError('模型连续两次返回无效操作参数，当前页面已保留，请重新说出调整要求。') from repair_error
        plan=await request_plan(model)
        if plan.action=='create' and settings.planner_model and model!=settings.planner_model:
            plan=await request_plan(settings.planner_model)
            model=settings.planner_model
        mode='cloud';detail=f'{model} 生成结构化操作：{plan.action}'
    else:
        plan=local_plan(text,state);mode='local';detail=f'本地规则解析：{plan.action}（未调用模型）'
    return {'plan':plan,'mode':mode,'attempts':flow['attempts']+1,'trace':flow['trace']+[{'step':'plan','detail':detail}]}


def plotted_ids(state,rows):
    chart=state['chart']
    if chart is None:return set()
    charts=[chart]+[{**p,'type':p['chart_type']} for p in chart.get('panels',[])]
    return {r['record_id'] for r in rows if any(c['type']=='table' or r.get(c['y']) is not None and (c['type'] not in ['scatter','heatmap'] or r.get(c['x']) is not None) and (c['type']!='radar' or all(r.get(k) is not None for k in c.get('metrics',[]))) for c in charts)}


def apply_view_style(state,plan):
    options=state.setdefault('presentation',{})
    if plan.design is not None:
        options.setdefault('design',{}).update(plan.design.model_dump(exclude_none=True))
    for key in ['colors','background','orientation','symbol','font_size','line_width','labels','legend','grid','smooth','stack']:
        value=getattr(plan,key)
        if value is not None:
            if key=='colors' and (not value or any(not re.fullmatch(r'#[0-9a-fA-F]{6}',c) for c in value)):raise ValueError('色板必须为十六进制颜色列表。')
            options[key]=value
    if plan.title and state.get('chart'):state['chart']['title']=plan.title
    if plan.color is not None and plan.action=='create':state['view_style']['color']=plan.color


def execute_plan(state,plan,mode):
    result=deepcopy(state);result['mode']=mode;result['feedback']=None
    rows=query_players(state['query'])
    if state.get('chart'):
        seen={r['record_id'] for r in rows};rows=list(rows)
        for panel in state['chart'].get('panels',[]):
            if panel.get('query'):
                for row in query_players(panel['query']):
                    if row['record_id'] not in seen:rows.append(row);seen.add(row['record_id'])
    if plan.action=='clarify':return result,plan.message or '请补充你想查看的球队、球员或指标。',False
    if plan.action=='navigate':
        if not plan.target_page:raise ValueError('缺少目标页面。')
        result['navigate']={'page':plan.target_page,'query':state['query']}
        return result,'已准备打开对应页面。',True
    result.pop('navigate',None)
    if plan.action in ['undo','restore']:
        stack=state.get('undo_stack',[])
        if plan.action=='undo':
            if not stack: raise ValueError('已经是最早的视图状态。')
            target=stack[-1];new_stack=stack[:-1]
        else:
            if plan.revision is None:raise ValueError('缺少要恢复的版本。')
            target=plan.revision;new_stack=stack+[state['revision']]
        result=revision_state(state['id'],target)
        result.update(mode=mode,undo_stack=new_stack,feedback=None)
        return result,f'已恢复版本 {target}。',True
    result['undo_stack']=state.get('undo_stack',[])+[state['revision']]
    if plan.action=='create':
        if state.get('chart') and plan.query is None and plan.season is None and plan.stage is None and plan.team_id is None:
            previous=state['chart']
            for field,key in [('chart_type','type'),('x','x'),('y','y'),('metrics','metrics'),('series_by','series_by'),('size_by','size_by')]:
                if field not in plan.model_fields_set and key in previous:setattr(plan,field,previous[key])
        if plan.query is not None:
            query=plan.query.model_dump()
            query['season']=query['season'] or state['query']['season']
        elif state.get('chart') and plan.season is None and plan.stage is None and plan.team_id is None:
            query=deepcopy(state['query'])
        else:
            query={'season':plan.season or state['query']['season'],'stage':plan.stage or state['query']['stage'],'team_id':plan.team_id}
        rows=query_players(query)
        if not rows:raise ValueError('该范围没有匹配记录。请检查赛季、指标缺失、出场门槛和筛选条件。')
        metrics,meta=query_metadata(query,rows)
        available=set(meta['fields'])
        for chart_plan in [plan,*plan.panels]:
            panel_rows,panel_metrics,panel_meta=rows,metrics,meta
            if chart_plan is not plan and chart_plan.query is not None:
                if chart_plan.query.season is None:chart_plan.query.season=query['season']
                panel_rows=query_players(chart_plan.query.model_dump())
                if not panel_rows:raise ValueError('附加图的查询没有匹配记录，请调整范围。')
                panel_metrics,panel_meta=query_metadata(chart_plan.query.model_dump(),panel_rows)
            available=set(panel_meta['fields'])
            def bind_field(field):
                if field in available:return field
                label=panel_metrics.get(field,{}).get('label')
                candidates=[key for key in available if label and panel_metrics.get(key,{}).get('label')==label]
                return candidates[0] if len(candidates)==1 else field
            chart_plan.metrics=[bind_field(field) for field in chart_plan.metrics]
            if chart_plan.chart_type=='radar' and chart_plan.metrics:chart_plan.y=chart_plan.metrics[0]
            if 'y' not in chart_plan.model_fields_set:
                chart_plan.y=chart_plan.metrics[0] if chart_plan.metrics else next((s['field'] for s in query.get('sort',[]) if s['field'] in panel_metrics),None) or ('onoff' if 'onoff' in available else next((key for key in available if key in panel_metrics),'count'))
            chart_plan.y=bind_field(chart_plan.y)
            if 'x' not in chart_plan.model_fields_set:
                chart_plan.x='minutes_per_game' if chart_plan.chart_type=='scatter' and 'minutes_per_game' in available else 'label'
            chart_plan.x=bind_field(chart_plan.x)
            if chart_plan.chart_type=='heatmap' and not chart_plan.metrics:
                chart_plan.metrics=['attempts'] if 'attempts' in available else ['count'] if 'count' in available else []
            required=[] if chart_plan.chart_type=='table' else [chart_plan.y,*chart_plan.metrics]
            if chart_plan.chart_type not in ['table','histogram']:required.append(chart_plan.x)
            for field in required:
                if field not in available:raise ValueError(f'查询结果不含字段{field}，可用字段：{list(available)}')
            for field in ([*chart_plan.metrics] if chart_plan.chart_type=='heatmap' else [chart_plan.y,*chart_plan.metrics]):
                if chart_plan.chart_type!='table' and field not in panel_metrics:raise ValueError(f'{field}不是数值指标。')
            if chart_plan.chart_type!='table' and not any(r.get(chart_plan.y) is not None for r in panel_rows):
                raise ValueError(f'当前范围的{chart_plan.y}全部缺失，不能绘制。BPM/OBPM/DBPM的原始数据在2011–2026常规赛有覆盖；请说明缺失或询问更换赛季，不要擅自更改用户指定年份。')
            if chart_plan.chart_type in ['pie','donut'] and any(r.get(chart_plan.y,0) is not None and r.get(chart_plan.y,0)<0 for r in panel_rows):raise ValueError('饼图/环图不能表示负数，请换柱状或散点图。')
            if chart_plan.chart_type=='radar':
                dimensions=list(dict.fromkeys(chart_plan.metrics or [chart_plan.y]))
                if len(dimensions)<2:raise ValueError('雷达图至少需要两个不同指标；能力画像建议3–6维。')
                if not any(all(isinstance(r.get(k),(int,float)) for k in dimensions) for r in panel_rows):
                    raise ValueError('当前对象的雷达维度不完整，不能将缺失值补零。请查看明细或明确选择有数据的指标。')
            for field in [chart_plan.series_by,chart_plan.size_by]:
                if field and field not in available:raise ValueError(f'查询结果不含字段{field}。')
        available=set(meta['fields'])
        for field in [plan.series_by,plan.size_by]:
            if field and field not in available:raise ValueError(f'查询结果不含字段{field}。')
        # Panels are additional views. Remove a repeated copy of the primary view.
        plan.panels=[p for p in plan.panels if not (p.query is None and p.chart_type==plan.chart_type and p.x==plan.x and p.y==plan.y and p.metrics==plan.metrics and p.series_by==plan.series_by)]
        title=plan.title or DATASETS[query.get('dataset','players')]['label']+' · '+metrics.get(plan.y,{'label':plan.y})['label']
        result.update(query=query,chart={'id':'chart-'+state['id'],'type':plan.chart_type,'x':plan.x,'y':plan.y,'metrics':plan.metrics,'series_by':plan.series_by,'size_by':plan.size_by,'panels':[p.model_dump() for p in plan.panels],'title':title},selection=[])
        valid_ids={r['record_id'] for r in rows}
        for panel in plan.panels:
            if panel.query is not None:valid_ids.update(r['record_id'] for r in query_players(panel.query.model_dump()))
        result['highlight']['record_ids']=[i for i in state['highlight']['record_ids'] if i in valid_ids]
        result['record_styles']={k:v for k,v in state.get('record_styles',{}).items() if k in valid_ids}
        apply_view_style(result,plan)
        limit=query.get('limit');scope=f'；按要求展示前{limit}条' if limit else '；未自动截取前N名'
        return result,f'已生成{title}：{len(rows)}条记录'+scope+'。',True
    if not state['chart']:raise ValueError('请先创建一个分析视图，例如“查看全联盟 On-Off”。')
    visible=plotted_ids(state,rows)
    if plan.action=='clear':
        result['selection']=[];result['highlight']={'record_ids':[],'color':'#efd49a','size_scale':1.8,'outline_width':3,'other_opacity':.25}
        result['view_style']={'color':'#8bc9d1','size_scale':1,'opacity':.7};result['presentation']={};result['record_styles']={}
        return result,'已清除选择并恢复默认样式。',True
    if plan.action=='select':
        ids=plan.record_ids or []
        if not set(ids)<=visible:raise ValueError('框选含有不属于当前图表的数据点，请重新选择。')
        result['selection']=list(dict.fromkeys(ids))
        return result,f'已框选 {len(result["selection"])} 条记录。',True
    if plan.action=='highlight' or plan.action=='style' and (plan.entity_query or plan.entity_queries or plan.target_filters):
        names=plan.entity_queries or ([plan.entity_query] if plan.entity_query else [])
        for target_filter in plan.target_filters:
            if not any(target_filter.field in row for row in rows):raise ValueError('高亮条件包含不存在的字段：'+target_filter.field)
        matched=[r for name in names for r in resolve_entity(name,rows)] if names else [r for r in rows if matches(r,plan.target_filters)] if plan.target_filters else []
        if not matched:raise ValueError('没有匹配的高亮对象，请提供姓名、球队或当前数据的筛选条件。')
        ids=[r['record_id'] for r in matched]
        if not set(ids)<=visible:raise ValueError('该球员在当前轴上存在缺失值，无法定位到图形；可切换表格查看。')
        result['highlight']['record_ids']=list(dict.fromkeys(ids));result['selection']=[]
        reply='已高亮 '+ '、'.join(dict.fromkeys(r.get('player_name',r.get('team_name',r['label'])) for r in matched))[:180]+f'，共{len(set(ids))}条记录。'
    else:
        ids=state['selection'] or state['highlight']['record_ids']
        if state['selection']:result['highlight']['record_ids']=state['selection']
        reply='已更新选中数据点的样式。' if ids else '已更新全部数据点的样式。'
    target=result['highlight'] if result['highlight']['record_ids'] else result['view_style']
    for key in ['color','size_scale','outline_width']:
        if getattr(plan,key) is not None:target[key]=getattr(plan,key)
    if plan.size_factor is not None:
        previous=(state['highlight'] if ids else state['view_style']).get('size_scale',1)
        target['size_scale']=min(4,max(.5,previous*plan.size_factor))
    if plan.opacity is not None:
        # For highlight this adjusts other points; for style adjust target brightness.
        if plan.action=='highlight':target['other_opacity']=plan.opacity
        else:target['opacity']=plan.opacity
    if plan.opacity_delta is not None:
        previous=(state['highlight'] if ids else state['view_style']).get('opacity',1 if ids else .7)
        target['opacity']=min(1,max(.05,previous+plan.opacity_delta))
    if ids:
        saved=result.setdefault('record_styles',{})
        for record_id in ids:saved[record_id]=deepcopy(target)
    apply_view_style(result,plan)
    return result,reply,True


def normalize_relative(plan,text):
    """Enforce relative-language semantics even when a model proposes an absolute value."""
    if plan.action not in ['highlight','style']:return plan
    if not re.search(r'\d+(?:\.\d+)?\s*倍|大小(?:设|改|调|变)为|缩放到',text):
        if any(word in text for word in ['放大','大一点','大一些','更大','加大']):
            plan.size_factor=plan.size_factor if plan.size_factor and plan.size_factor>1 else 1.3;plan.size_scale=None
        elif any(word in text for word in ['缩小','小一点','小一些','更小']):
            plan.size_factor=plan.size_factor if plan.size_factor and plan.size_factor<1 else .8;plan.size_scale=None
    if any(word in text for word in ['更亮','变亮','亮一点','亮一些','调亮','提高亮度']):
        plan.opacity_delta=abs(plan.opacity_delta or .2);plan.opacity=None
    elif any(word in text for word in ['更暗','变暗','暗一点','暗一些','调暗','降低亮度']):
        plan.opacity_delta=-abs(plan.opacity_delta or .2);plan.opacity=None
    return plan

def normalize_visual_target(plan,text,state):
    """Resolve explicit named style targets if the model omitted the binding.

    Names are resolved by the existing database entity tool, never a player list
    or fuzzy substring styling. Unsupported names remain a model clarification.
    """
    if plan.action!='style' or plan.entity_query or plan.entity_queries:return plan
    if not any(getattr(plan,k) is not None for k in ['color','size_scale','size_factor','opacity','opacity_delta','outline_width']):return plan
    candidates=re.findall(r'(?:把|将|让)([^，,。；;]{1,45}?)(?:高亮|突出|标成|改成|设为|变成)',text)
    if not candidates:return plan
    rows=query_players(state['query'])
    resolved=[]
    for candidate in candidates:
        try:
            resolve_entity(candidate.strip(),rows);resolved.append(candidate.strip())
        except ValueError:continue
    if resolved:plan.entity_queries=list(dict.fromkeys(resolved))
    return plan

def execute_node(flow):
    try:
        plan=normalize_relative(normalize_visual_target(flow['plan'],flow['text'],flow['session']),flow['text'])
        result,reply,changed=execute_plan(flow['session'],plan,flow['mode'])
        result['_changed']=changed
        return {'result':result,'reply':reply,'error':None,'trace':flow['trace']+[{'step':'execute','detail':reply}]}
    except ValueError as error:
        return {'error':str(error),'trace':flow['trace']+[{'step':'validate','detail':str(error)}]}


def after_execute(flow):
    if flow.get('error') and settings.cloud and flow['attempts']<2:return 'plan'
    return 'verify'


def verify_node(flow):
    if flow.get('error'):
        return {'result':flow['session'],'reply':flow['error'],'trace':flow['trace']+[{'step':'verify','detail':'保持原视图，等待澄清'}]}
    state=flow['result'];changed=state.pop('_changed',False)
    if changed:
        state=save_session(state,flow['session']['revision'],flow['text'],flow['reply'])
    return {'result':state,'trace':flow['trace']+[{'step':'verify','detail':'已验证实体与视图版本，状态已保存' if changed else '等待用户补充信息'}]}

_graph=StateGraph(Flow)
_graph.add_node('inspect',inspect_node);_graph.add_node('plan',plan_node);_graph.add_node('execute',execute_node);_graph.add_node('verify',verify_node)
_graph.add_edge(START,'inspect');_graph.add_edge('inspect','plan');_graph.add_edge('plan','execute');_graph.add_conditional_edges('execute',after_execute,{'plan':'plan','verify':'verify'});_graph.add_edge('verify',END)
agent_graph=_graph.compile()


async def run_agent(session_id,text,expected):
    state=get_session(session_id)
    from .sessions import ConflictError
    if state['revision']!=expected:raise ConflictError('当前视图版本已变化，请刷新后重试。')
    result=await agent_graph.ainvoke({'session':state,'text':text})
    return {'state':result['result'],'reply':result['reply'],'mode':result.get('mode','local'),'trace':result['trace'],'needs_clarification':bool(result.get('error')) or result['plan'].action=='clarify'}
