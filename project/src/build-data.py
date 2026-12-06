"""Convert the saved league responses into offline browser data files."""
from base64 import b64encode
from collections import defaultdict
from datetime import timezone
import json
import unicodedata
from pathlib import Path
import struct
import sys

import duckdb
from lxml import html

project = Path(__file__).resolve().parents[1]
cache = Path(sys.argv[1])
output = project / 'data'
output.mkdir(exist_ok=True)
db = duckdb.connect()
db.execute("SET TimeZone='UTC'")
clubs = {'NBA': {}, 'CBA': {}}
manifest = {'NBA': {}, 'CBA': {}}
venues = Path(__file__).with_name('venues.tsv')
for line in venues.read_text().splitlines():
    league, tid, name, city, venue, lon, lat = line.split('\t')
    logo = f'{tid}.' + ('svg' if league == 'NBA' else 'png')
    clubs[league][tid] = [name, city, venue, float(lon), float(lat),
                         logo if (project / 'assets' / logo).is_file() else None]
career = {'NBA': defaultdict(list), 'CBA': defaultdict(list)}
team_history = {'NBA': defaultdict(list), 'CBA': defaultdict(list)}


def write(name, global_name, data):
    (output / f'{name}.js').write_text(
        f'window.{global_name}=' + json.dumps(data, ensure_ascii=False, separators=(',', ':'), default=str) + ';\n'
    )


def stats(league, year, stage, team, person, name, gp, minutes, pts, reb, ast, fgm, fga, ftm, fta, extras):
    row = [str(person), name, int(gp), round(minutes, 1), pts, reb, ast, fgm, fga, ftm, fta, extras]
    career[league][str(person)].append([
        year, stage, str(team), *row[2:11], extras.get('onoff'), extras.get('onoffGames')
    ])
    return row


def player_name_key(name):
    text = unicodedata.normalize('NFKD', name.casefold())
    return ''.join(c for c in text if c.isalnum())


def bref(year, kind, fields, playoffs=False):
    path = cache / 'nba' / f'{kind}-{year}.html'
    if not path.exists():
        return {}
    tree = html.fromstring(path.read_bytes())
    mapped = {}
    table = 'advanced' if kind == 'advanced' else 'pbp_stats'
    if playoffs:
        table += '_post'
    for tr in tree.xpath('//*[@id=$table]/tbody/tr', table=table):
        cells = {c.get('data-stat'): c for c in tr}
        def cell(k):
            return cells[k].text_content().strip() if k in cells else ''
        name = cell('name_display') or cell('player')
        team = cell('team_name_abbr') or cell('team_id')
        if name and team and all(cell(k) for k in fields):
            try:
                values = [float(cell(k)) for k in fields]
                if kind == 'play-by-play':
                    mapped[(player_name_key(name), team)] = (values[0], int(cell('games') or cell('g')), int(cell('mp').replace(',', '')))
                else:
                    mapped[(name.casefold(), team)] = values
            except ValueError:
                continue
    return mapped


def on_off_from_games(player_logs, team_logs):
    """Use offense possessions and net points in the same games the player appeared in."""
    rows = db.execute("""
        select substr(p.game_id,1,3), p.team_id, p.player_id, count(*),
            sum(p.plus_minus), sum(t.pts-o.pts-p.plus_minus),
            sum(p.poss), sum(t.poss-p.poss)
        from read_parquet(?) p
        join read_parquet(?) t on p.game_id=t.game_id and p.team_id=t.team_id
        join read_parquet(?) o on t.game_id=o.game_id and t.opp_team_id=o.team_id
        where substr(p.game_id,1,3) in ('002','004','005')
            and p.poss between 0 and t.poss and p.plus_minus is not null
            and t.pts is not null and o.pts is not null
        group by 1,2,3
        having sum(p.poss)>0 and sum(t.poss-p.poss)>0
        """, [player_logs,team_logs,team_logs]).fetchall()
    return {(stage,team,player): (round(100*(points_on/poss_on-points_off/poss_off),1), games)
            for stage,team,player,games,points_on,points_off,poss_on,poss_off in rows}



def nba(year):
    read = lambda kind: str(cache/'nba'/f'{kind}-{year}.parquet')
    directory = read('team_seasons')
    teams = {tid: [name, abbr] for tid, name, abbr in db.execute(
        'select team_id, full_name, nba_abbrev from read_parquet(?) where is_nba', [directory]
    ).fetchall()}
    assert len(teams) == 30
    names = dict(db.execute('select player_id, name from read_parquet(?)', [read('player_seasons')]).fetchall())
    schedule = db.execute('''
        select s.game_id,s.game_type,s.game_date,s.start_time,s.home_team_id,s.away_team_id,
               h.pts,a.pts,s.arena_name,s.arena_city,s.status,s.neutral_site
        from read_parquet(?) s
        left join read_parquet(?) h on h.game_id=s.game_id and h.team_id=s.home_team_id
        left join read_parquet(?) a on a.game_id=s.game_id and a.team_id=s.away_team_id
        where s.game_type in ('regular_season','playoffs','play_in')
        order by s.game_date,s.start_time,s.game_id
        ''', [read('schedule'),read('team_game_logs'),read('team_game_logs')]).fetchall()
    games = [[gid, stage, date.isoformat(), when.isoformat() if when else None, h, a, hp, ap, venue, city, status, neutral]
             for gid,stage,date,when,h,a,hp,ap,venue,city,status,neutral in schedule if h in teams and a in teams]
    season_records = defaultdict(lambda: defaultdict(lambda: [0,0]))
    for _, stage, _, _, host, guest, hp, ap, _, _, status, _ in games:
        if status == 'final' and hp is not None and ap is not None:
            season_records[stage][host][int(hp < ap)] += 1
            season_records[stage][guest][int(ap < hp)] += 1
    for team, record in season_records['regular_season'].items():
        team_history['NBA'][team].append([year,teams[team][0],*record])
    advanced = bref(year, 'advanced', ['bpm','obpm','dbpm'])
    play = {
        'regular_season': bref(year, 'play-by-play', ['plus_minus_net']),
        'playoffs': bref(year, 'play-by-play', ['plus_minus_net'], playoffs=True),
    }
    computed = on_off_from_games(read('player_game_logs'), read('team_game_logs'))
    prefixes = {'regular_season':'002','playoffs':'004','play_in':'005'}
    roster = defaultdict(lambda: defaultdict(list))
    for stage,team,pid,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,fg3m,fg3a,plus in db.execute('''
         select case when game_id like '002%' then 'regular_season'
                     when game_id like '004%' then 'playoffs' else 'play_in' end,
          team_id, player_id, count(distinct game_id), sum(min), sum(pts), sum(reb), sum(ast),
          sum(fgm),sum(fga),sum(ftm),sum(fta),sum(fg3m),sum(fg3a),sum(plus_minus)
         from read_parquet(?) where game_id like '002%' or game_id like '004%' or game_id like '005%'
         group by 1,2,3 order by 1,2,5 desc,3
        ''', [read('player_game_logs')]).fetchall():
        assert pid in names and team in teams
        aliases = {'BKN':'BRK','PHX':'PHO'}
        if year >= 2015:
            aliases['CHA'] = 'CHO'
        bb = (player_name_key(names[pid]), aliases.get(teams[team][1],teams[team][1]))
        extras = {'fg3m':fg3m,'fg3a':fg3a,'pm':plus}
        advanced_key = (names[pid].casefold(), bb[1])
        if stage == 'regular_season' and advanced_key in advanced:
            extras.update(zip(('bpm','obpm','dbpm'),advanced[advanced_key]))
        reference = play.get(stage, {}).get(bb)
        fallback = computed.get((prefixes[stage],team,pid))
        # GP and rounded minutes discard published values from a different snapshot or player.
        if reference and reference[1] == gp and abs(reference[2] - minutes) <= 1:
            extras['onoff'] = reference[0]
        elif fallback:
            extras['onoff'], extras['onoffGames'] = fallback
        roster[stage][team].append(stats('NBA',year,stage,team,pid,names[pid],gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extras))
    shots = defaultdict(bytearray)
    for game_id, team, person, x, y, value, result in db.execute('''
        select game_id, team_id, person_id,x,y,shot_value,shot_result from read_parquet(?)
        where is_field_goal and x is not null and y is not null
          and shot_value in (2,3) and shot_result in ('Made','Missed')
          and (game_id like '002%' or game_id like '004%' or game_id like '005%')
        order by game_id,action_id
        ''', [read('game_events')]).fetchall():
        prefix = game_id[:3]
        shots[f'{prefix}/{team}/{person}'].extend(struct.pack('<hhB',x,y,(1 if result=='Made' else 0)|(2 if value==3 else 0)))
    write(f'shots-{year}', 'seasonShots', {k:b64encode(v).decode() for k,v in shots.items()})
    write(f'NBA-{year}', 'seasonData', {'teams':teams,'games':games,'roster':roster})
    manifest['NBA'][year] = [len(teams),sum(len(x) for x in roster['regular_season'].values()),len(games),
                             sum(len(x)//5 for x in shots.values())]


def cba(year):
    start=year-1
    cba_cache=cache/'cba'
    def load(stem):
        return json.loads((cba_cache/f'{stem}.json').read_text())
    stages={1:'regular_season',2:'playoffs'}
    teams={}
    roster=defaultdict(dict)
    games={}
    misses=[]
    records={}
    expected_regular_teams=next((r['value'] for r in load(f'count-{start}') if r['key']=='1'),None)
    for stage_id,stage in stages.items():
        source_teams=load(f'teams-{start}-{stage_id}')['records']
        for team_row in source_teams:
            if not team_row.get('teamId'):
                continue
            team=str(team_row['teamId'])
            teams.setdefault(team,[team_row['teamName'],team_row['teamName']])
            records.setdefault(stage,{})[team]=[team_row['winNum'],team_row['lossNum']]
            try:
                rp=load(f'roster-{start}-{stage_id}-{team}')
                sp=load(f'schedule-{start}-{stage_id}-{team}')
            except FileNotFoundError:
                misses.append([stage,team])
                continue
            assert len(rp['records']) == int(rp['total'])
            assert len(sp['records']) == int(sp['total'])
            rows=[]
            for r in rp['records']:
                if not r.get('playerTimes') or not r.get('playerId') or str(r.get('teamId')) != team:
                    continue
                metrics={}
                for label,a,m in [('篮下限制区','fieldGoalsAtRimAttempted','fieldGoalsAtRimMade'),
                                  ('中距离及其他两分','fieldGoalsMidRangeAttempted','fieldGoalsMidRangeMade'),
                                  ('三分','threePointAttempted','threePointGoals')]:
                    if r.get(a) and r.get(m) is not None:
                        metrics[label]=[int(r[m]),int(r[a])]
                rows.append(stats('CBA',year,stage,team,r['playerId'],r['cnAlias'],r['playerTimes'],(r['seconds'] or 0)/60,
                     r['points'],r['rebounds'],r['assists'],r['fieldGoals'],r['fieldGoalsAttempted'],r['freeThrows'],r['freeThrowsAttempted'],
                     {'zones':metrics}))
            roster[stage][team]=sorted(rows,key=lambda r:-r[3])
            for g in sp['records']:
                host,guest=str(g['homeTeamId']),str(g['visitingTeamId'])
                if host=='None' or guest=='None':
                    continue
                date=g.get('date') or (g.get('scheduleTime') or '')[:10]
                when=(g['scheduleTime'].replace(' ','T')+'+08:00') if g.get('scheduleTime') else None
                hp,ap=(g.get('points'),g.get('acrossPoints')) if g.get('type')==0 else (g.get('acrossPoints'),g.get('points'))
                final=g.get('result') in (0,1) and hp is not None and ap is not None and hp!=ap
                venue='五棵松体育馆' if date=='2025-02-27' and host=='29115' and guest=='29125' else None
                gid=str(g['scheduleId'])
                candidate=[gid,stage,date,when,host,guest,hp if final else None,ap if final else None,venue,None,'final' if final else 'scheduled',False]
                if gid not in games or (not games[gid][10]=='final' and final):
                    games[gid]=candidate
    for team, record in records['regular_season'].items():
        team_history['CBA'][team].append([year,teams[team][0],*record])
    assert expected_regular_teams in (None,len(records['regular_season'])), (year,expected_regular_teams,len(records['regular_season']))
    write(f'CBA-{year}', 'seasonData', {'teams':teams,'games':sorted(games.values(),key=lambda g:(g[2],g[0])),
                                       'roster':roster,'records':records,'missing':misses})
    manifest['CBA'][year]=[len(records['regular_season']),sum(len(x) for x in roster['regular_season'].values()),len(games),len(misses)]


for year in range(2011,2028):
    nba(year)
    cba(year)
    print(year,manifest['NBA'][year],manifest['CBA'][year],flush=True)
for league in clubs:
    write(f'{league}-career', 'careerData', career[league])
    write(f'{league}-history', 'teamHistory', team_history[league])
write('catalog', 'catalog', {'clubs':clubs,'coverage':manifest})
