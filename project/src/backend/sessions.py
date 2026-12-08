import json
import uuid
from copy import deepcopy
from .database import state_connect, summary
from .inventory import refresh_inventory
from .semantics import validate_scope

class ConflictError(Exception):
    pass


def new_session(season=None,stage='regular_season'):
    season=season or max(summary()['seasons'])
    validate_scope(season,stage)
    state={'id':uuid.uuid4().hex,'revision':0,'query':{'season':season,'stage':stage,'team_id':None},
        'chart':None,'selection':[],'highlight':{'record_ids':[],'color':'#efd49a','size_scale':1.8,'outline_width':3,'other_opacity':.25},
        'view_style':{'color':'#8bc9d1','size_scale':1,'opacity':.7},'mode':'local','feedback':None,'undo_stack':[]}
    raw=json.dumps(state,ensure_ascii=False)
    with state_connect() as db:
        db.execute('INSERT INTO sessions(id,revision,state_json) VALUES(?,?,?)',(state['id'],0,raw))
        db.execute('INSERT INTO revisions VALUES(?,?,?)',(state['id'],0,raw))
    refresh_inventory()
    return state


def get_session(session_id):
    with state_connect() as db:
        row=db.execute('SELECT state_json FROM sessions WHERE id=?',(session_id,)).fetchone()
    if row is None:
        raise KeyError('分析会话不存在。')
    return json.loads(row[0])


def history(session_id):
    get_session(session_id)
    with state_connect() as db:
        return [dict(r) for r in db.execute('SELECT revision,json_extract(state_json,"$.chart.title") AS title,json_extract(state_json,"$.mode") AS mode FROM revisions WHERE session_id=? ORDER BY revision DESC LIMIT 40',(session_id,))]


def messages(session_id):
    with state_connect() as db:
        return [dict(r) for r in db.execute('SELECT role,text,mode FROM messages WHERE session_id=? ORDER BY id DESC LIMIT 12',(session_id,))][::-1]


def revision_state(session_id,revision):
    with state_connect() as db:
        row=db.execute('SELECT state_json FROM revisions WHERE session_id=? AND revision=?',(session_id,revision)).fetchone()
    if not row: raise ValueError('找不到该历史版本。')
    return json.loads(row[0])


def save_session(state,expected,user_text='',reply=''):
    state=deepcopy(state);state['revision']=expected+1
    raw=json.dumps(state,ensure_ascii=False)
    with state_connect() as db:
        result=db.execute('UPDATE sessions SET revision=?,state_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?',(state['revision'],raw,state['id'],expected))
        if result.rowcount != 1:
            raise ConflictError('视图已被另一项操作更新，请刷新后重试。')
        db.execute('INSERT INTO revisions VALUES(?,?,?)',(state['id'],state['revision'],raw))
        if user_text: db.execute('INSERT INTO messages(session_id,role,text,mode) VALUES(?,?,?,?)',(state['id'],'user',user_text,state['mode']))
        if reply: db.execute('INSERT INTO messages(session_id,role,text,mode) VALUES(?,?,?,?)',(state['id'],'assistant',reply,state['mode']))
    refresh_inventory()
    return state
