"""Data-derived chart guides. Numeric reference populations are owned by tools."""
from bisect import bisect_left, bisect_right
from functools import lru_cache
import json
import math
from statistics import median
from .database import DATA_DB
from .semantics import Query
from .query_engine import query_records

def _numeric(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)

def _stamp():
    # A data import or SQLite WAL update invalidates cached references; session writes don't.
    paths = [DATA_DB, DATA_DB.with_name(DATA_DB.name+'-wal')]
    return tuple((p.stat().st_mtime_ns,p.stat().st_size) if p.exists() else (0,0) for p in paths)

def reference_query(query, scope):
    result=Query.model_validate(query).model_dump()
    result.update(sort=[],limit=None)
    if scope=='league':
        result.update(player_queries=[],team_queries=[],team_id=None)
        identities={'player_id','player_name','team_id','team_name','abbreviation','label','record_id'}
        result['filters']=[f for f in result['filters'] if f['field'] not in identities]
    return result

@lru_cache(maxsize=24)
def _population(serialized, fields, stamp):
    rows=query_records(json.loads(serialized))
    return len(rows),{key:sorted(r[key] for r in rows if _numeric(r.get(key))) for key in fields}

def percentile(values, value):
    if not values or not _numeric(value):return None
    if len(values)==1:return 50.0
    # Midrank for ties, endpoints 0–100. Never replace absent observations with zero.
    lo,hi=bisect_left(values,value),bisect_right(values,value)
    return max(0,min(100,100*((lo+hi-1)/2)/(len(values)-1)))

def _ceiling(value):
    if value<=0:return 1
    power=10**math.floor(math.log10(value))
    return next(n for n in [1,2,2.5,5,10] if n>=value/power-1e-10)*power

def attach_chart_design(metadata, chart, query, rows, presentation):
    if not chart or chart.get('type',chart.get('chart_type'))!='radar':return
    design={**presentation.get('design',{}),**{k:v for k,v in (chart.get('design') or {}).items() if v is not None}}
    scale=design.get('radar_scale','reference');scope=design.get('radar_scope','league')
    fields=tuple(dict.fromkeys(chart.get('metrics') or [chart['y']]))
    cohort=reference_query(query,scope)
    count,values=_population(json.dumps(cohort,sort_keys=True,ensure_ascii=False),fields,_stamp())
    axes={}
    for field in fields:
        v=values[field]
        axes[field]={'min':-_ceiling(-v[0]) if v and v[0]<0 else 0,
                     'max':_ceiling(v[-1]) if v else 1,'median':median(v) if v else None,
                     'median_percentile':percentile(v,median(v)) if v else None,'count':len(v)}
    scores={r['record_id']:{field:percentile(values[field],r.get(field)) for field in fields} for r in rows}
    complete=sum(all(_numeric(r.get(f)) for f in fields) for r in rows)
    metadata['radar']={'scale':scale,'scope':scope,'population':count,'axes':axes,'scores':scores,'complete':complete}
    metadata['radar']['stage']=cohort['stage']
    metadata['radar']['season']=cohort['seasons'] if cohort['seasons'] else cohort['season']
    metadata['radar']['grain']=cohort['grain']
    metadata['radar']['filters']=cohort['filters']
