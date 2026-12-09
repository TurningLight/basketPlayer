from contextlib import asynccontextmanager
from pathlib import Path
import asyncio
import csv
import io
from fastapi import FastAPI, HTTPException, WebSocket, Request
from fastapi.responses import Response, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from .config import settings
from .database import import_snapshots, summary, connect
from .inventory import refresh_inventory
from .semantics import METRICS, Plan, Query, query_players
from .catalog import catalog as semantic_catalog
from .query_engine import query_metadata
from .chart_design import attach_chart_design
from .sessions import new_session,get_session,history,save_session,ConflictError
from .agent import run_agent,execute_plan,CloudError,open_model_client,close_model_client
from .asr import relay_asr

@asynccontextmanager
async def lifespan(app):
    import_snapshots();refresh_inventory()
    await open_model_client()
    try:
        yield
    finally:
        await close_model_client()

app=FastAPI(title='Court Atlas · Analysis API',version='0.1.0',lifespan=lifespan)

@app.middleware('http')
async def same_origin_mutations(request:Request,call_next):
    origin=request.headers.get('origin')
    if request.method in ('POST','PUT','PATCH','DELETE') and origin:
        from urllib.parse import urlparse
        if urlparse(origin).netloc!=request.headers.get('host'):
            return Response('Cross-origin mutation rejected',status_code=403)
    return await call_next(request)

class NewSession(BaseModel):
    season:int|None=None
    stage:str='regular_season'

class Turn(BaseModel):
    text:str=Field(min_length=1,max_length=2000)
    expected_revision:int=Field(ge=0)

class Command(BaseModel):
    expected_revision:int=Field(ge=0)
    plan:Plan

class Feedback(BaseModel):
    expected_revision:int=Field(ge=0)
    chart_id:str=Field(max_length=100)
    rendered:int=Field(ge=0)
    error:str|None=Field(None,max_length=300)


def envelope(state):
    rows=query_players(state['query'])
    metrics,metadata=query_metadata(state['query'],rows)
    presentation=state.get('presentation',{})
    attach_chart_design(metadata,state.get('chart'),state['query'],rows,presentation)
    metadata['panels']=[]
    for panel in (state.get('chart') or {}).get('panels',[]):
        if panel.get('query'):
            panel_rows=query_players(panel['query'])
            panel_metrics,panel_meta=query_metadata(panel['query'],panel_rows)
            attach_chart_design(panel_meta,panel,panel['query'],panel_rows,presentation)
            metadata['panels'].append({'rows':panel_rows,'metrics':panel_metrics,'metadata':panel_meta})
        else:
            panel_meta={k:v for k,v in metadata.items() if k not in ['panels','radar','chart_notes']}
            attach_chart_design(panel_meta,panel,state['query'],rows,presentation)
            metadata['panels'].append({'rows':rows,'metrics':metrics,'metadata':panel_meta})
    return {'state':state,'rows':rows,'metrics':metrics,'metadata':metadata,'history':history(state['id'])}


def error_response(error):
    if isinstance(error,ConflictError):return HTTPException(409,str(error))
    if isinstance(error,KeyError):return HTTPException(404,'会话不存在。')
    if isinstance(error,CloudError):return HTTPException(502,str(error))
    return HTTPException(422,str(error))

@app.get('/api/health')
def health():
    return {'status':'ok','database':summary(),'agent':{'mode':'cloud' if settings.cloud else 'local','configured':settings.cloud,'intent_model':settings.intent_model,'planner_model':settings.planner_model or settings.intent_model,'asr_configured':settings.asr}}

@app.get('/api/catalog')
def catalog():
    with connect() as db:
        teams=[dict(r) for r in db.execute('SELECT team_id,name_zh FROM teams ORDER BY name_zh')]
    return {'seasons':summary()['seasons'],'stages':{'regular_season':'常规赛','playoffs':'季后赛','play_in':'附加赛'},'teams':teams,'metrics':METRICS,**semantic_catalog()}

@app.get('/api/data/players')
def data_players(season:int=2027,stage:str='regular_season',team_id:str|None=None):
    try:return {'rows':query_players({'season':season,'stage':stage,'team_id':team_id})}
    except ValueError as error:raise error_response(error)

@app.post('/api/query')
def semantic_query(body:Query):
    try:
        rows=query_players(body.model_dump())
        metrics,metadata=query_metadata(body.model_dump(),rows)
        return {'rows':rows,'metrics':metrics,'metadata':metadata}
    except ValueError as error:raise error_response(error)

@app.get('/api/data/teams')
def data_teams(season:int=2027,stage:str='regular_season'):
    with connect() as db:
        return {'rows':[dict(r) for r in db.execute('SELECT m.*,t.name_zh FROM team_metrics m JOIN teams t USING(team_id) WHERE season=? AND stage=?',(season,stage))]}

@app.get('/api/data/venues')
def data_venues(season:int=2027):
    with connect() as db:
        return {'rows':[dict(r) for r in db.execute('SELECT ts.*,t.name_zh FROM team_seasons ts JOIN teams t USING(team_id) WHERE season=?',(season,))]}

@app.post('/api/sessions')
def create_session(body:NewSession):
    try:return envelope(new_session(body.season,body.stage))
    except ValueError as error:raise error_response(error)

@app.get('/api/sessions/{session_id}')
def read_session(session_id:str):
    try:return envelope(get_session(session_id))
    except KeyError as error:raise error_response(error)

@app.post('/api/sessions/{session_id}/turns')
async def turn(session_id:str,body:Turn):
    try:
        result=await asyncio.wait_for(run_agent(session_id,body.text,body.expected_revision),timeout=30)
        return {**envelope(result['state']),**result}
    except TimeoutError:
        raise HTTPException(504,'分析服务响应超时，请重试或稍后再次录音。当前已保存的页面会保留。')
    except (ValueError,KeyError,ConflictError,CloudError) as error:raise error_response(error)

@app.post('/api/sessions/{session_id}/commands')
def command(session_id:str,body:Command):
    try:
        state=get_session(session_id)
        if state['revision']!=body.expected_revision:raise ConflictError('视图已更新，请刷新后重试。')
        result,reply,changed=execute_plan(state,body.plan,state.get('mode','local'))
        if changed:result=save_session(result,body.expected_revision,reply=reply)
        return {**envelope(result),'reply':reply}
    except (ValueError,KeyError,ConflictError) as error:raise error_response(error)

@app.post('/api/sessions/{session_id}/feedback')
def feedback(session_id:str,body:Feedback):
    try:
        state=get_session(session_id)
        if state['revision']!=body.expected_revision:raise ConflictError('渲染结果已过期。')
        if not state['chart'] or state['chart']['id']!=body.chart_id:raise ValueError('图表不属于当前视图。')
        if body.rendered>len(query_players(state['query'])):raise ValueError('渲染点数超过数据记录数。')
        state['feedback']={'rendered':body.rendered,'error':body.error,'revision':state['revision']}
        # Telemetry belongs to the same visual revision and does not create an undo step.
        import json
        from .database import state_connect
        with state_connect() as db:
            result=db.execute('UPDATE sessions SET state_json=? WHERE id=? AND revision=?',(json.dumps(state,ensure_ascii=False),session_id,body.expected_revision))
            if not result.rowcount:raise ConflictError('反馈已过期。')
        refresh_inventory()
        return {'ok':True}
    except (ValueError,KeyError,ConflictError) as error:raise error_response(error)

@app.get('/api/sessions/{session_id}/export.csv')
def export_csv(session_id:str):
    try:rows=query_players(get_session(session_id)['query'])
    except KeyError as error:raise error_response(error)
    output=io.StringIO();writer=csv.DictWriter(output,fieldnames=list(rows[0]) if rows else ['record_id']);writer.writeheader();writer.writerows(rows)
    return Response('\ufeff'+output.getvalue(),media_type='text/csv',headers={'Content-Disposition':'attachment; filename="court-atlas-analysis.csv"'})

@app.websocket('/api/asr')
async def asr(ws:WebSocket):
    await relay_asr(ws)

# Only the public project folder is served. Database files and .env stay outside it.
class FrontendFiles(StaticFiles):
    async def get_response(self,path,scope):
        if path.startswith('src/backend/') or path.endswith(('.py','.pyc','.env')):
            raise HTTPException(404)
        response=await super().get_response(path,scope)
        if not path or path.endswith(('.html','.js','.css')):
            response.headers['Cache-Control']='no-cache'
        return response

app.mount('/',FrontendFiles(directory=str(settings.root/'project'),html=True),name='frontend')
