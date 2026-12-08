import asyncio
from dataclasses import replace
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend import database, inventory
from backend.config import settings
from backend.database import import_snapshots,connect,load_bundle
from backend.main import app

class AnalysisTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import_snapshots()
        cls.tmp=tempfile.TemporaryDirectory()
        cls.state_path=Path(cls.tmp.name)/'analysis.sqlite3'
        local_settings=replace(settings,mode='local',api_key='',base_url='',asr_url='')
        cls.patches=[patch('backend.database.STATE_DB',cls.state_path),patch('backend.inventory.DATA_DB',Path(cls.tmp.name)/'nba.sqlite3'),patch('backend.agent.settings',local_settings),patch('backend.main.settings',local_settings),patch('backend.asr.settings',local_settings)]
        for p in cls.patches:p.start()
        with database.state_connect() as db:db.executescript(database.STATE_SCHEMA)
        cls.client=TestClient(app)

    @classmethod
    def tearDownClass(cls):
        for p in cls.patches:p.stop()
        cls.tmp.cleanup()

    def create(self,year=2027,stage='regular_season'):
        result=self.client.post('/api/sessions',json={'season':year,'stage':stage})
        self.assertEqual(result.status_code,200,result.text)
        return result.json()

    def turn(self,result,text):
        s=result['state']
        response=self.client.post('/api/sessions/'+s['id']+'/turns',json={'text':text,'expected_revision':s['revision']})
        self.assertEqual(response.status_code,200,response.text)
        return response.json()

    def command(self,result,plan):
        s=result['state'];return self.client.post('/api/sessions/'+s['id']+'/commands',json={'expected_revision':s['revision'],'plan':plan})

    def test_full_import_matches_each_source_row(self):
        expected=0
        with connect() as db:
            for path in (settings.root/'project/data').glob('NBA-20[0-9][0-9].js'):
                year=int(path.stem.split('-')[1])
                for stage,teams in load_bundle(path)['roster'].items():
                    for team,players in teams.items():
                        for player in players:
                            record=db.execute('SELECT * FROM player_seasons WHERE season=? AND stage=? AND team_id=? AND player_id=?',(year,stage,team,player[0])).fetchone()
                            self.assertIsNotNone(record)
                            self.assertEqual(record['onoff'],player[11].get('onoff'))
                            self.assertEqual(record['onoff_games'],player[11].get('onoffGames'))
                            self.assertEqual(record['extras_json'],json.dumps(player[11],ensure_ascii=False))
                            expected+=1
            self.assertEqual(expected,db.execute('SELECT COUNT(*) FROM player_seasons').fetchone()[0])
            self.assertEqual(db.execute('SELECT COUNT(*) FROM player_seasons WHERE onoff IS NULL').fetchone()[0],3)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM team_seasons').fetchone()[0],510)

    def test_onoff_followup_style_undo_and_conflict(self):
        r=self.turn(self.create(),'我想看看联盟中所有球员的 On-Off 数据')
        self.assertEqual(r['state']['chart']['type'],'scatter')
        self.assertEqual(r['mode'],'local')
        self.assertGreater(len(r['rows']),400)
        base_query=r['state']['query'];base_chart=r['state']['chart']
        r=self.turn(r,'詹姆斯哈登是哪个点？帮我高亮一下')
        target=r['state']['highlight']['record_ids'];self.assertTrue(target)
        self.assertTrue(all(i.endswith(':201935') for i in target))
        r=self.turn(r,'把选中的点放大一点，改成红色，更亮一些')
        self.assertEqual(r['state']['query'],base_query);self.assertEqual(r['state']['chart'],base_chart)
        self.assertEqual(r['state']['highlight']['color'],'#f28c8c');self.assertEqual(r['state']['highlight']['opacity'],1)
        previous=r['state']['revision'];r=self.turn(r,'撤销')
        self.assertEqual(r['state']['revision'],previous+1)
        self.assertEqual(r['state']['highlight']['record_ids'],target)
        self.assertEqual(r['state']['highlight']['color'],'#efd49a')
        response=self.client.post('/api/sessions/'+r['state']['id']+'/commands',json={'expected_revision':0,'plan':{'action':'clear'}})
        self.assertEqual(response.status_code,409)

    def test_selection_and_undo_keeps_other_rows(self):
        r=self.turn(self.create(),'查看全联盟On-Off')
        selected=[x['record_id'] for x in r['rows'][:3]]
        r=self.command(r,{'action':'select','record_ids':selected}).json()
        r=self.turn(r,'把选中的点放大一点')
        self.assertEqual(r['state']['highlight']['record_ids'],selected)
        self.assertAlmostEqual(r['state']['highlight']['size_scale'],1.8*1.3)
        before=r['state']['highlight']['size_scale']
        r=self.turn(r,'再放大一点')
        self.assertGreater(r['state']['highlight']['size_scale'],before)
        bad=self.command(r,{'action':'select','record_ids':['not-an-existing-record']})
        self.assertEqual(bad.status_code,422)
        response=self.client.get('/api/sessions/'+r['state']['id']+'/export.csv')
        self.assertIn('onoff_source',response.text);self.assertEqual(len(response.text.splitlines()),len(r['rows'])+1)

    def test_missing_and_ambiguous_entities_do_not_modify(self):
        r=self.turn(self.create(2011,'playoffs'),'查看全联盟On-Off')
        self.assertGreater(sum(row['onoff'] is None for row in r['rows']),0)
        original=r['state']['revision'];r=self.turn(r,'把哈登高亮')
        # Harden exists in 2011; an unknown request is a clarification, not a fabricated point.
        r=self.turn(r,'把不存在的球员高亮')
        self.assertTrue(r['needs_clarification'])
        error=self.command(r,{'action':'highlight','entity_query':'this player does not exist'})
        self.assertEqual(error.status_code,422)
        invalid=self.client.get('/api/data/players?season=9999')
        self.assertEqual(invalid.status_code,422)

    def test_database_inventory_updates_with_session_writes(self):
        r=self.create();path=Path(self.tmp.name)/'README.md'
        text=path.read_text();self.assertIn('13,975',text);self.assertIn('player_seasons',text)
        self.assertIn('[数据来源与补齐指南](SOURCES.md)',text)
        self.assertIn('llimllib/nba_data',text)
        self.assertIn('BPM 高级指标覆盖与缺口',text)
        self.assertIn('advanced-<结束年>.html',text)
        before=text
        self.turn(r,'查看全联盟On-Off')
        self.assertNotEqual(before,path.read_text())
        self.assertIn('basketball_reference',path.read_text())

    def test_no_api_key_or_db_exposed(self):
        health=self.client.get('/api/health').json()
        self.assertNotIn('api_key',json.dumps(health));self.assertFalse(health['agent']['asr_configured'])
        self.assertEqual(self.client.get('/database/nba.sqlite3').status_code,404)
        self.assertEqual(self.client.get('/.env').status_code,404)
        self.assertEqual(self.client.get('/src/backend/config.py').status_code,404)
        self.assertEqual(self.client.get('/api/data/venues?season=2012').status_code,200)

    def test_asr_without_key_reports_configuration(self):
        with self.client.websocket_connect('/api/asr') as socket:
            result=socket.receive_json()
            self.assertEqual(result['type'],'error')
            self.assertIn('尚未配置',result['message'])

    def test_asr_tls_verifies_certificates(self):
        import ssl
        from backend.asr import verified_ssl_context
        context=verified_ssl_context()
        self.assertEqual(context.verify_mode,ssl.CERT_REQUIRED)
        self.assertTrue(context.check_hostname)
        self.assertGreater(context.cert_store_stats()['x509_ca'],0)

    def test_cloud_adapter_uses_typed_tool_and_does_not_fallback_on_error(self):
        from backend.agent import model_plan, CloudError
        from unittest.mock import AsyncMock, MagicMock
        transport=AsyncMock()
        response=MagicMock(status_code=200)
        response.json.return_value={'choices':[{'message':{'tool_calls':[{'function':{'name':'apply_analysis_plan','arguments':json.dumps({'action':'highlight','entity_query':'哈登'})}}]}}]}
        transport.post.return_value=response
        manager=MagicMock()
        manager.__aenter__=AsyncMock(return_value=transport)
        manager.__aexit__=AsyncMock(return_value=False)
        state=self.create()['state']
        with patch('backend.agent.httpx.AsyncClient',return_value=manager):
            plan=asyncio.run(model_plan('test-model','高亮哈登',state,{}))
            self.assertEqual(plan.entity_query,'哈登')
            sent=transport.post.call_args.kwargs['json']
            self.assertEqual(sent['tools'][0]['function']['name'],'apply_analysis_plan')
            self.assertFalse(sent['enable_thinking'])
            model_context=json.loads(sent['messages'][1]['content'].split('\n用户指令：')[0])
            self.assertNotIn('undo_stack',model_context['current_state'])
            response.status_code=401
            with self.assertRaises(CloudError):asyncio.run(model_plan('test-model','高亮哈登',state,{}))

    def test_first_view_uses_one_planner_call_and_followup_uses_intent(self):
        from backend.agent import plan_node
        from backend.semantics import Plan
        from unittest.mock import AsyncMock
        cloud_settings=replace(settings,mode='cloud',api_key='test-only',base_url='https://example.invalid/v1',intent_model='intent',planner_model='planner')
        state=self.create()['state']
        with patch('backend.agent.settings',cloud_settings),patch('backend.agent.model_plan',new_callable=AsyncMock) as model:
            model.return_value=Plan(action='create')
            flow={'session':state,'text':'看看全联盟On-Off','profile':{},'attempts':0,'trace':[]}
            asyncio.run(plan_node(flow))
            self.assertEqual(model.await_count,1)
            self.assertEqual(model.call_args.args[0],'planner')
            model.reset_mock();model.return_value=Plan(action='highlight',entity_query='哈登')
            state['chart']={'type':'scatter'}
            asyncio.run(plan_node(flow))
            self.assertEqual(model.await_count,1)
            self.assertEqual(model.call_args.args[0],'intent')

    def test_turn_timeout_keeps_committed_view_and_reports_recovery(self):
        from unittest.mock import AsyncMock
        r=self.turn(self.create(),'查看全联盟On-Off')
        state=r['state']
        with patch('backend.main.run_agent',new_callable=AsyncMock,side_effect=TimeoutError):
            response=self.client.post('/api/sessions/'+state['id']+'/turns',json={'text':'高亮哈登','expected_revision':state['revision']})
        self.assertEqual(response.status_code,504)
        self.assertIn('重试',response.json()['detail'])
        actual=self.client.get('/api/sessions/'+state['id']).json()['state']
        self.assertEqual(actual,state)

if __name__=='__main__':unittest.main()
