"""Import every data family already displayed in the historical frontend."""
import base64,json,struct
from .database import connect,load_bundle
EXTRA_SCHEMA='''
CREATE TABLE IF NOT EXISTS shot_batches(season INTEGER,stage TEXT,team_id TEXT,player_id TEXT,samples BLOB,shot_count INTEGER,PRIMARY KEY(season,stage,team_id,player_id));
CREATE TABLE IF NOT EXISTS forecast_games(record_id TEXT PRIMARY KEY,season INTEGER,team_id TEXT,game_id TEXT,game_date TEXT,opponent_id TEXT,home INTEGER,probability REAL,expected_score REAL,low REAL,high REAL);
CREATE TABLE IF NOT EXISTS forecast_teams(season INTEGER,team_id TEXT,games INTEGER,wins INTEGER,losses INTEGER,score REAL,expected_wins REAL,win_low REAL,win_high REAL,PRIMARY KEY(season,team_id));
CREATE TABLE IF NOT EXISTS model_evaluations(record_id TEXT PRIMARY KEY,season INTEGER,model_name TEXT,evaluation TEXT,games INTEGER,log_loss REAL,brier REAL,accuracy REAL,auc REAL);
CREATE TABLE IF NOT EXISTS team_history(season INTEGER,team_id TEXT,name_en TEXT,wins INTEGER,losses INTEGER,PRIMARY KEY(season,team_id));
CREATE TABLE IF NOT EXISTS career_records(record_id TEXT PRIMARY KEY,season INTEGER,stage TEXT,team_id TEXT,player_id TEXT,games INTEGER,minutes REAL,points REAL,rebounds REAL,assists REAL,fgm REAL,fga REAL,ftm REAL,fta REAL,onoff REAL,onoff_games INTEGER);
'''
def import_extended(root,digest,force=False):
 with connect(False) as db:
  db.executescript(EXTRA_SCHEMA)
  previous=dict(db.execute('SELECT path,sha256 FROM source_files'))
  extras=[p for p in digest if not p.endswith('catalog.js') and '/NBA-20' not in p]
  if not force and all(previous.get(p)==digest[p] for p in extras):return
  for table in ['shot_batches','forecast_games','forecast_teams','model_evaluations','team_history','career_records']:db.execute('DELETE FROM '+table)
  for rel in extras:
   path=root/rel;data=load_bundle(path)
   if path.name.startswith('shots-'):
    season=int(path.stem.split('-')[1]);stages={'002':'regular_season','004':'playoffs','005':'play_in'}
    db.executemany('INSERT INTO shot_batches VALUES(?,?,?,?,?,?)',[(season,stages[key.split('/')[0]],key.split('/')[1],key.split('/')[2],raw,len(raw)//5) for key,value in data.items() if key.split('/')[0] in stages for raw in [base64.b64decode(value)]])
   elif path.name=='NBA-career.js':
    db.executemany('INSERT OR REPLACE INTO career_records VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[(f'{r[0]}:{r[1]}:{r[2]}:{pid}',r[0],r[1],r[2],pid,*r[3:]) for pid,rows in data.items() for r in rows])
   elif path.name=='NBA-history.js':
    db.executemany('INSERT INTO team_history VALUES(?,?,?,?,?)',[(r[0],tid,*r[1:]) for tid,rows in data.items() for r in rows])
   elif path.name=='forecast.js':
    season=data['season']
    for tid,team in data['teams'].items():
     db.executemany('INSERT INTO forecast_games VALUES(?,?,?,?,?,?,?,?,?,?,?)',[(f'forecast:{tid}:{g["id"]}',season,tid,g['id'],g['date'],g['opponent'],int(g['home']),100*g['probability'],g['expectedScore'],g['low'],g['high']) for g in team['games']])
     db.execute('INSERT INTO forecast_teams VALUES(?,?,?,?,?,?,?,?,?)',(season,tid,len(team['games']),team['wins'],team['losses'],team['score'],team['expectedWins'],*team['winInterval']))
    evaluations=[(item['name'],'validation',data['validationSeason'],item) for item in data['comparison']]
    evaluations +=[(data['modelName'],'test',data['testSeason'],data['test']),('主场基线','validation',data['validationSeason'],data['validationBaseline']),('主场基线','test',data['testSeason'],data['testBaseline'])]
    db.executemany('INSERT INTO model_evaluations VALUES(?,?,?,?,?,?,?,?,?)',[(f'eval:{name}:{stage}',season,name,stage,v['games'],v['logLoss'],v['brier'],100*v['accuracy'],v['auc']) for name,stage,season,v in evaluations])
  db.executemany('INSERT OR REPLACE INTO source_files VALUES(?,?)',[(p,digest[p]) for p in extras])
