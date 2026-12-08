import unittest
from dataclasses import replace
from unittest.mock import patch
from backend.config import settings
from backend.catalog import DATASETS
from backend.database import import_snapshots,connect
from backend.query_engine import query_records,resolve_player_ids,formula_value
from backend.semantics import Plan
from backend.agent import execute_plan,local_plan

class GeneralAnalysisTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):import_snapshots()
 def state(self):
  return {'id':'general-test','revision':0,'query':{'season':2027,'stage':'regular_season','team_id':None},'chart':None,'selection':[],'highlight':{'record_ids':[],'color':'#efd49a','size_scale':1.8,'outline_width':3,'other_opacity':.25},'view_style':{'color':'#8bc9d1','size_scale':1,'opacity':.7},'undo_stack':[]}
 def test_top20_matches_independent_sql_and_contains_unique_players(self):
  rows=query_records({'season':2027,'grain':'player_total','sort':[{'field':'points_per_game'}],'limit':20})
  with connect() as db:
   expected=db.execute('SELECT player_id,SUM(points)*1.0/SUM(games) ppg FROM player_seasons WHERE season=2027 AND stage="regular_season" GROUP BY player_id ORDER BY ppg DESC,player_id ASC LIMIT 20').fetchall()
  self.assertEqual([r['player_id'] for r in rows],[r[0] for r in expected])
  self.assertEqual(len({r['player_id'] for r in rows}),20)
  for r,e in zip(rows,expected):self.assertAlmostEqual(r['points_per_game'],e[1])
 def test_names_diacritics_chinese_multiple_and_ambiguity(self):
  self.assertEqual(resolve_player_ids(['卢卡·东契奇','Luka Doncic','Luka Dončić','塔图姆']),['1629029','1628369'])
  with self.assertRaisesRegex(ValueError,'唯一'):resolve_player_ids(['Williams'])
  rows=query_records({'season':2025,'player_queries':['东契奇','塔图姆']})
  self.assertEqual({r['player_id'] for r in rows},{'1629029','1628369'})
 def test_bpm_filters_and_missing_are_not_zero(self):
  rows=query_records({'season':2025,'filters':[{'field':'games','op':'gte','value':20},{'field':'bpm','op':'not_null'}],'sort':[{'field':'bpm'}],'limit':10})
  self.assertEqual(len(rows),10);self.assertTrue(all(r['games']>=20 for r in rows));self.assertGreaterEqual(rows[0]['bpm'],rows[-1]['bpm'])
  rows=query_records({'season':2027});self.assertTrue(all(r['bpm'] is None for r in rows))
 def test_all_historical_data_families_are_queryable(self):
  for dataset in DATASETS:
   q={'dataset':dataset,'season':2027}
   if dataset=='shots':q['player_queries']=['库里']
   if dataset=='model_evaluations':q['season']=2026
   rows=query_records(q);self.assertTrue(rows,dataset);self.assertTrue(all(r.get('record_id') for r in rows),dataset)
  with connect() as db:self.assertEqual(db.execute('SELECT SUM(shot_count) FROM shot_batches').fetchone()[0],3579650)
 def test_trend_and_team_cumulative_score_match_actual_results(self):
  trend=query_records({'dataset':'standings','season':2027,'team_queries':['湖人']})
  with connect() as db:
   n=db.execute('SELECT SUM(CASE WHEN (home_team_id=? AND home_points>away_points) OR (away_team_id=? AND away_points>home_points) THEN 1 ELSE -1 END) FROM games WHERE season=2027 AND stage="regular_season" AND status="final" AND (home_team_id=? OR away_team_id=?)',('1610612747',)*4).fetchone()[0]
  self.assertEqual(trend[-1]['score'],n)
  career=query_records({'dataset':'players','all_seasons':True,'player_queries':['塔图姆'],'grain':'player_total','sort':[{'field':'season','direction':'asc'}]})
  self.assertGreater(len(career),5);self.assertEqual(career[-1]['season'],2027)
 def test_aggregation_derived_and_shot_bins_preserve_every_attempt(self):
  shots=query_records({'dataset':'shots','season':2027,'player_queries':['东契奇']})
  density=query_records({'dataset':'shots','season':2027,'player_queries':['东契奇'],'bin_by':{'shot_x':2,'shot_y':2},'group_by':['shot_x','shot_y'],'aggregate':{'attempts':'sum','made':'sum'},'derived':[{'name':'shot_pct','formula':'made / attempts * 100','label':'命中率','unit':'%'}]})
  self.assertEqual(sum(r['attempts'] for r in density),len(shots));self.assertEqual(sum(r['made'] for r in density),sum(r['made'] for r in shots))
  self.assertTrue(all(0<=r['shot_pct']<=100 for r in density))
 def test_validation_blocks_unknown_fields_unsafe_calculations_and_bad_aggregates(self):
  for query in [{'filters':[{'field':'steals','op':'gt','value':2}]},{'aggregate':{'onoff':'avg'},'group_by':['player_name']},{'bin_by':{'points':0}}]:
   with self.assertRaises(ValueError):query_records(query)
  for formula in ['__import__("os").system("whoami")','points.__class__','points ** 500','sum(points)']:
   with self.assertRaises(ValueError):formula_value(formula,{'points':5},{'points'})
  self.assertIsNone(formula_value('points / games',{'points':5,'games':0},{'points','games'}))
 def test_switch_chart_keeps_ranking_and_style_only_keeps_query(self):
  state,_,_=execute_plan(self.state(),Plan(action='create',query={'season':2027,'grain':'player_total','sort':[{'field':'points_per_game'}],'limit':20},chart_type='bar',x='player_name',y='points_per_game'),'local')
  query=state['query'];ids=[r['record_id'] for r in query_records(query)]
  changed,_,_=execute_plan(state,Plan(action='create',chart_type='line',x='player_name',y='points_per_game'),'local')
  self.assertEqual(changed['query'],query)
  styled,_,_=execute_plan(changed,Plan(action='style',orientation='vertical',labels=True,colors=['#ff0000','#0000ff'],font_size=16),'local')
  self.assertEqual(styled['query'],query);self.assertEqual(styled['presentation']['font_size'],16)
  self.assertEqual([r['record_id'] for r in query_records(styled['query'])],ids)
 def test_multiple_players_have_independent_persistent_highlight_styles(self):
  state,_,_=execute_plan(self.state(),Plan(action='create',x='minutes_per_game',y='points_per_game'),'local')
  a,_,_=execute_plan(state,Plan(action='highlight',entity_query='东契奇',color='#ff0000'),'local')
  b,_,_=execute_plan(a,Plan(action='highlight',entity_query='塔图姆',color='#0000ff'),'local')
  self.assertTrue(any(k.endswith(':1629029') and v['color']=='#ff0000' for k,v in b['record_styles'].items()))
  self.assertTrue(any(k.endswith(':1628369') and v['color']=='#0000ff' for k,v in b['record_styles'].items()))
 def test_local_parser_understands_basic_ranking_and_bpm(self):
  p=local_plan('呈现场均得分前20名球员',self.state());self.assertEqual(p.query.limit,20);self.assertEqual(p.y,'points_per_game')
  p=local_plan('2025赛季BPM前十名球员',self.state());self.assertEqual(p.query.limit,10);self.assertEqual(p.y,'bpm')

 def test_relative_language_cannot_reduce_size_or_brightness(self):
  from backend.agent import normalize_relative
  plan=normalize_relative(Plan(action='style',size_scale=1.5,opacity=.6),'把他放大一点，并调亮一些')
  self.assertEqual(plan.size_factor,1.3);self.assertIsNone(plan.size_scale);self.assertEqual(plan.opacity_delta,.2);self.assertIsNone(plan.opacity)

 def test_independent_dataset_panels_and_field_bindings(self):
  plan=Plan(action='create',query={'dataset':'teams','season':2027},chart_type='bar',x='team_name',y='win_pct',panels=[{'chart_type':'bar','x':'team_name','y':'win_pct'},{'chart_type':'radar','query':{'dataset':'players','season':2027,'player_queries':['库里']},'metrics':['points_per_game','assists_per_game'],'x':'player_name'}])
  state,_,_=execute_plan(self.state(),plan,'local')
  self.assertEqual(len(state['chart']['panels']),1)
  self.assertEqual(state['chart']['panels'][0]['y'],'points_per_game')
  rows=query_records(state['chart']['panels'][0]['query']);self.assertEqual(len(rows),1)
  changed,_,_=execute_plan(state,Plan(action='select',record_ids=[rows[0]['record_id']]),'local')
  self.assertEqual(changed['selection'],[rows[0]['record_id']])

 def test_derived_metric_semantic_binding_and_omitted_axis(self):
  state,_,_=execute_plan(self.state(),Plan(action='create',query={'season':2027,'group_by':['player_id','player_name'],'aggregate':{'points':'sum','games':'sum'},'derived':[{'name':'ppg','formula':'points / games','label':'场均得分'}],'sort':[{'field':'points_per_game'}],'limit':20},chart_type='bar',x='player_name',y='points_per_game'),'local')
  self.assertEqual(state['chart']['y'],'ppg');rows=query_records(state['query']);self.assertGreaterEqual(rows[0]['ppg'],rows[-1]['ppg'])
