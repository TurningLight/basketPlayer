"""Lossless import of the existing snapshots; no source data or browser bundles are removed."""
import hashlib
import json
from pathlib import Path
import sqlite3
from .config import settings

DATA_DB = settings.runtime / 'nba.sqlite3'
STATE_DB = settings.runtime / 'analysis.sqlite3'
SCHEMA = '''
CREATE TABLE IF NOT EXISTS source_files(path TEXT PRIMARY KEY,sha256 TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS teams(team_id TEXT PRIMARY KEY,name_zh TEXT,city TEXT,arena TEXT,longitude REAL,latitude REAL,badge TEXT);
CREATE TABLE IF NOT EXISTS team_seasons(season INTEGER,team_id TEXT,name_en TEXT,abbreviation TEXT,city TEXT,arena TEXT,longitude REAL,latitude REAL,PRIMARY KEY(season,team_id));
CREATE TABLE IF NOT EXISTS players(player_id TEXT PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS player_aliases(alias TEXT PRIMARY KEY,player_id TEXT NOT NULL REFERENCES players(player_id));
CREATE TABLE IF NOT EXISTS player_seasons(
 record_id TEXT PRIMARY KEY,season INTEGER NOT NULL,stage TEXT NOT NULL,team_id TEXT NOT NULL,player_id TEXT NOT NULL,
 games INTEGER,minutes REAL,points REAL,rebounds REAL,assists REAL,fgm REAL,fga REAL,ftm REAL,fta REAL,
 onoff REAL,onoff_games INTEGER,onoff_source TEXT NOT NULL,extras_json TEXT NOT NULL,
 UNIQUE(season,stage,team_id,player_id));
CREATE INDEX IF NOT EXISTS player_season_scope ON player_seasons(season,stage,team_id);
CREATE INDEX IF NOT EXISTS player_season_person ON player_seasons(player_id,season);
CREATE TABLE IF NOT EXISTS games(game_id TEXT PRIMARY KEY,season INTEGER,stage TEXT,game_date TEXT,start_time TEXT,home_team_id TEXT,away_team_id TEXT,home_points REAL,away_points REAL,arena TEXT,city TEXT,status TEXT,neutral INTEGER);
CREATE INDEX IF NOT EXISTS game_scope ON games(season,stage,game_date);
CREATE VIEW IF NOT EXISTS player_metrics AS
 SELECT ps.record_id,ps.season,ps.stage,ps.team_id,ps.player_id,p.name AS player_name,t.name_zh AS team_name,ts.abbreviation,
 ps.games,ps.minutes,ps.minutes/NULLIF(ps.games,0) AS minutes_per_game,
 ps.points/NULLIF(ps.games,0) AS points_per_game,ps.rebounds/NULLIF(ps.games,0) AS rebounds_per_game,
 ps.assists/NULLIF(ps.games,0) AS assists_per_game,100.0*ps.fgm/NULLIF(ps.fga,0) AS fg_pct,
 ps.onoff,ps.onoff_games,ps.onoff_source
 FROM player_seasons ps JOIN players p USING(player_id) JOIN teams t USING(team_id)
 JOIN team_seasons ts ON ts.team_id=ps.team_id AND ts.season=ps.season;
CREATE VIEW IF NOT EXISTS team_metrics AS
 WITH sides AS (
 SELECT season,stage,home_team_id AS team_id,home_points AS scored,away_points AS allowed FROM games
 WHERE status='final' AND home_points IS NOT NULL AND away_points IS NOT NULL
 UNION ALL
 SELECT season,stage,away_team_id,away_points,home_points FROM games
 WHERE status='final' AND home_points IS NOT NULL AND away_points IS NOT NULL)
 SELECT season,stage,team_id,COUNT(*) AS games,AVG(scored) AS points_per_game,AVG(allowed) AS allowed_per_game,
 AVG(scored-allowed) AS margin_per_game,100.0*SUM(scored>allowed)/COUNT(*) AS win_pct FROM sides GROUP BY season,stage,team_id;
'''
STATE_SCHEMA = '''
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,state_json TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS revisions(session_id TEXT,revision INTEGER,state_json TEXT NOT NULL,PRIMARY KEY(session_id,revision));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,session_id TEXT,role TEXT,text TEXT,mode TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
'''

class ClosingConnection(sqlite3.Connection):
    def __exit__(self, exc_type, exc_value, traceback):
        try:
            return super().__exit__(exc_type, exc_value, traceback)
        finally:
            self.close()


def connect(readonly=True):
    db = sqlite3.connect(f'file:{DATA_DB}?mode=ro' if readonly else str(DATA_DB), uri=readonly, timeout=15, factory=ClosingConnection)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    return db


def state_connect():
    db = sqlite3.connect(STATE_DB, timeout=15, factory=ClosingConnection)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA journal_mode=WAL')
    return db


def load_bundle(path):
    text = path.read_text(encoding='utf-8')
    return json.loads(text.split('=', 1)[1].strip().rstrip(';'))


def import_snapshots(force=False):
    settings.runtime.mkdir(parents=True, exist_ok=True)
    files = [settings.root/'project/data/catalog.js', *sorted((settings.root/'project/data').glob('NBA-20[0-9][0-9].js'))]
    extra_files=[settings.root/'project/data'/name for name in ['NBA-career.js','NBA-history.js','forecast.js']]+sorted((settings.root/'project/data').glob('shots-*.js'))
    digest = {str(p.relative_to(settings.root)): hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
    with connect(False) as db:
        db.execute('PRAGMA journal_mode=WAL')
        db.executescript(SCHEMA)
        previous = dict(db.execute('SELECT path,sha256 FROM source_files').fetchall())
        if any(previous.get(p)!=sha for p,sha in digest.items()) or force:
            # One transaction: a failed import never publishes a partial snapshot.
            for table in ['player_aliases','player_seasons','players','games','team_seasons','teams','source_files']:
                db.execute(f'DELETE FROM {table}')
            catalog = load_bundle(files[0])
            db.executemany('INSERT INTO teams VALUES(?,?,?,?,?,?,?)', [(str(k),*v) for k,v in catalog['clubs']['NBA'].items()])
            historical = {
                '1610612751': (2012,'纽瓦克',-74.171,40.733),
                '1610612744': (2019,'奥克兰',-122.203,37.750),
                '1610612758': (2016,'萨克拉门托',-121.519,38.649),
                '1610612765': (2017,'奥本山',-83.246,42.697),
                '1610612746': (2024,'洛杉矶',-118.267,34.043),
            }
            for path in files[1:]:
                year = int(path.stem.split('-')[1]); data = load_bundle(path)
                db.executemany('INSERT INTO games VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', [(g[0],year,*g[1:]) for g in data['games']])
                for tid, (name, abbr) in data['teams'].items():
                    v = catalog['clubs']['NBA'][tid]
                    city, lon, lat = v[1],v[3],v[4]
                    if tid in historical and year <= historical[tid][0]:
                        _,city,lon,lat = historical[tid]
                    arena = db.execute('SELECT arena FROM games WHERE season=? AND home_team_id=? AND arena IS NOT NULL GROUP BY arena ORDER BY COUNT(*) DESC LIMIT 1',(year,tid)).fetchone()
                    db.execute('INSERT INTO team_seasons VALUES(?,?,?,?,?,?,?,?)',(year,tid,name,abbr,city,arena[0] if arena else None,lon,lat))
                for stage, teams in data['roster'].items():
                    for tid, roster in teams.items():
                        for row in roster:
                            pid,name,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extra = row
                            db.execute('INSERT INTO players VALUES(?,?) ON CONFLICT(player_id) DO UPDATE SET name=excluded.name',(pid,name))
                            source = 'missing' if extra.get('onoff') is None else 'estimated' if extra.get('onoffGames') is not None else 'basketball_reference'
                            record = f'{year}:{stage}:{tid}:{pid}'
                            db.execute('INSERT INTO player_seasons VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                                (record,year,stage,tid,pid,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extra.get('onoff'),extra.get('onoffGames'),source,json.dumps(extra,ensure_ascii=False)))
            aliases = {'詹姆斯哈登':'201935','詹姆斯·哈登':'201935','哈登':'201935','James Harden':'201935','库里':'201939','斯蒂芬库里':'201939','詹姆斯':'2544','勒布朗詹姆斯':'2544','LeBron James':'2544','杜兰特':'201142','约基奇':'203999','东契奇':'1629029','字母哥':'203507','亚历山大':'1628983'}
            db.executemany('INSERT INTO player_aliases VALUES(?,?)', [(alias,pid) for alias,pid in aliases.items() if db.execute('SELECT 1 FROM players WHERE player_id=?',(pid,)).fetchone()])
            db.executemany('INSERT INTO source_files VALUES(?,?)',digest.items())
    from .extended_data import import_extended
    all_digest={**digest,**{str(p.relative_to(settings.root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in extra_files}}
    import_extended(settings.root,all_digest,force)
    with state_connect() as db:
        db.executescript(STATE_SCHEMA)
    from .inventory import refresh_inventory
    refresh_inventory()
    return summary()


def summary():
    with connect() as db:
        counts = {table:db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0] for table in ['teams','team_seasons','players','player_seasons','games']}
        counts['seasons'] = [r[0] for r in db.execute('SELECT DISTINCT season FROM team_seasons ORDER BY season DESC')]
        counts['onoff_provenance'] = dict(db.execute('SELECT onoff_source,COUNT(*) FROM player_seasons GROUP BY onoff_source').fetchall())
        return counts

if __name__ == '__main__':
    print(json.dumps(import_snapshots(),ensure_ascii=False,indent=2))
