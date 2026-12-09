from typing import Literal
from pydantic import BaseModel, Field, ConfigDict
from .database import connect
from .catalog import METRICS,DATASETS
Stage=Literal['regular_season','playoffs','play_in']
ChartType=Literal['scatter','bar','line','area','pie','donut','radar','heatmap','histogram','boxplot','table']
class Filter(BaseModel):
    model_config=ConfigDict(extra='forbid')
    field:str=Field(max_length=80)
    op:Literal['eq','ne','gt','gte','lt','lte','in','contains','not_null']
    value:str|float|int|list[str|float|int]|None=None
class Sort(BaseModel):
    model_config=ConfigDict(extra='forbid')
    field:str=Field(max_length=80)
    direction:Literal['asc','desc']='desc'
class Derived(BaseModel):
    model_config=ConfigDict(extra='forbid')
    name:str=Field(pattern=r'^[a-z][a-z0-9_]{0,39}$')
    formula:str=Field(max_length=240,description='只允许字段名、数值、+ - * /；在聚合后计算。例 points / fga')
    label:str=Field(max_length=50)
    unit:str=Field('',max_length=25)
class Query(BaseModel):
    model_config=ConfigDict(extra='forbid')
    dataset:Literal['players','teams','games','standings','forecasts','forecast_teams','venues','shots','model_evaluations','team_history']='players'
    season:int|None=None
    seasons:list[int]|None=Field(None,max_length=30)
    all_seasons:bool=False
    stage:Stage='regular_season'
    team_id:str|None=None
    team_queries:list[str]=Field(default_factory=list,max_length=30,description='球队中文简称/全名/英文名/缩写，工具会解析')
    player_queries:list[str]=Field(default_factory=list,max_length=30,description='把中文姓名转换为英文全名（如Luka Doncic、Jayson Tatum），或者使用中文别名；不要猜测ID')
    grain:Literal['team_stints','player_total']='team_stints'
    filters:list[Filter]=Field(default_factory=list,max_length=15)
    group_by:list[str]=Field(default_factory=list,max_length=4)
    aggregate:dict[str,Literal['sum','avg','min','max','count']]=Field(default_factory=dict,max_length=12)
    derived:list[Derived]=Field(default_factory=list,max_length=8)
    sort:list[Sort]=Field(default_factory=list,max_length=4)
    limit:int|None=Field(None,ge=1,le=10000,description='只有用户要求前N/后N时设置，排序后取N')
    bins:int=Field(20,ge=5,le=100)
    bin_by:dict[str,float]=Field(default_factory=dict,max_length=2,description='分组前按间隔分箱，例如投篮热图shot_x:2,shot_y:2')
class ChartDesign(BaseModel):
    model_config=ConfigDict(extra='forbid')
    theme:Literal['court','editorial','colorblind']|None=None
    radar_scale:Literal['reference','percentile']|None=None
    radar_scope:Literal['league','query']|None=None
    radar_shape:Literal['polygon','circle']|None=None
    show_reference:bool|None=None
    area_opacity:float|None=Field(None,ge=0,le=.5)
    line_type:Literal['solid','dashed','dotted']|None=None

class Panel(BaseModel):
    model_config=ConfigDict(extra='forbid')
    chart_type:ChartType='bar'
    x:str='label'
    y:str='points_per_game'
    metrics:list[str]=Field(default_factory=list,max_length=8)
    query:Query|None=None
    series_by:str|None=Field(None,max_length=80)
    size_by:str|None=Field(None,max_length=80)
    title:str=Field('',max_length=100)
    design:ChartDesign|None=None
class Plan(BaseModel):
    model_config=ConfigDict(extra='forbid')
    action:Literal['create','highlight','style','select','clear','undo','restore','clarify','navigate']
    query:Query|None=None
    chart_type:ChartType='scatter'
    x:str=Field('minutes_per_game',max_length=80)
    y:str=Field('onoff',max_length=80)
    metrics:list[str]=Field(default_factory=list,max_length=8,description='多个纵轴指标或雷达图维度')
    series_by:str|None=Field(None,max_length=80,description='按球队/球员/赛季等字段拆分系列')
    size_by:str|None=Field(None,max_length=80,description='气泡大小数值字段')
    panels:list[Panel]=Field(default_factory=list,max_length=4,description='用户需要多个图时附加面板，与主图共用查询数据')
    title:str|None=Field(None,max_length=100)
    season:int|None=None
    stage:Stage|None=None
    team_id:str|None=None
    entity_query:str|None=Field(None,max_length=120)
    entity_queries:list[str]=Field(default_factory=list,max_length=30)
    target_filters:list[Filter]=Field(default_factory=list,max_length=8,description='按当前数据条件高亮一组对象')
    record_ids:list[str]|None=Field(None,max_length=10000)
    color:str|None=Field(None,pattern=r'^#[0-9a-fA-F]{6}$')
    colors:list[str]|None=Field(None,max_length=12)
    size_scale:float|None=Field(None,ge=.5,le=4)
    size_factor:float|None=Field(None,ge=.25,le=4)
    opacity:float|None=Field(None,ge=.05,le=1)
    opacity_delta:float|None=Field(None,ge=-1,le=1)
    outline_width:float|None=Field(None,ge=0,le=8)
    labels:bool|None=None
    legend:bool|None=None
    grid:bool|None=None
    smooth:bool|None=None
    stack:bool|None=None
    orientation:Literal['horizontal','vertical']|None=None
    symbol:Literal['circle','rect','diamond','triangle','pin']|None=None
    font_size:int|None=Field(None,ge=10,le=28)
    line_width:float|None=Field(None,ge=.5,le=12)
    background:str|None=Field(None,pattern=r'^#[0-9a-fA-F]{6}$')
    design:ChartDesign|None=None
    revision:int|None=Field(None,ge=0)
    target_page:Literal['standings','players','player','forecast','events']|None=None
    message:str=Field('',max_length=500)


def validate_scope(season,stage,team_id=None):
    with connect() as db:
        if not db.execute('SELECT 1 FROM team_seasons WHERE season=? LIMIT 1',(season,)).fetchone():raise ValueError('该赛季不在数据库中。')
        if stage not in ('regular_season','playoffs','play_in'):raise ValueError('不支持的赛段。')
        if team_id and not db.execute('SELECT 1 FROM teams WHERE team_id=?',(team_id,)).fetchone():raise ValueError('球队不存在。')

def query_players(query):
    # Backwards compatible entry point for saved sessions and public API callers.
    from .query_engine import query_records
    return query_records(query)

def resolve_entity(text,rows):
    from .query_engine import resolve_player_ids,resolve_team_ids
    matches=[];player_error=None
    if any(r.get('player_id') for r in rows):
        try:
            ids=resolve_player_ids([text]);matches=[r for r in rows if r.get('player_id') in ids]
        except ValueError as error:player_error=error
    if not matches:
        try:
            ids=resolve_team_ids([text]);matches=[r for r in rows if r.get('team_id') in ids]
        except ValueError:
            if player_error:raise player_error
    if not matches:raise ValueError('当前视图范围没有找到该对象；请检查筛选条件和排名范围。')
    return matches
