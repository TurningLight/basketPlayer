import unittest
from backend.database import import_snapshots
from backend.agent import execute_plan, normalize_visual_target, plan_node, PlanFormatError, CloudError
from backend.config import settings
from dataclasses import replace
from unittest.mock import patch, AsyncMock
from backend.semantics import Plan
from backend.query_engine import query_records, query_metadata
from backend.chart_design import percentile, reference_query, attach_chart_design, _population
from backend.chart_skill import chart_skill_context

class ChartDesignTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):import_snapshots()

    def state(self):
        return {'id':'chart-skill-test','revision':0,'query':{'season':2025,'stage':'regular_season'},'chart':None,
                'selection':[],'highlight':{'record_ids':[],'color':'#efd49a','size_scale':1.8,'outline_width':3,'other_opacity':.25},
                'view_style':{'color':'#8bc9d1','size_scale':1,'opacity':.7},'undo_stack':[]}

    def radar(self):
        return execute_plan(self.state(),Plan(action='create',query={'season':2025,'player_queries':['哈登','东契奇'],'grain':'player_total'},
            chart_type='radar',x='player_name',metrics=['points_per_game','assists_per_game','rebounds_per_game'],
            design={'radar_scale':'percentile','show_reference':True}),'local')[0]

    def metadata(self,state):
        rows=query_records(state['query']);_,meta=query_metadata(state['query'],rows)
        attach_chart_design(meta,state['chart'],state['query'],rows,state.get('presentation',{}))
        return rows,meta

    def test_midrank_and_missing_values(self):
        self.assertEqual(percentile([1,2,2,4],1),0);self.assertEqual(percentile([1,2,2,4],2),50)
        self.assertEqual(percentile([1,2,2,4],4),100);self.assertEqual(percentile([3],3),50)
        self.assertIsNone(percentile([1,2],None));self.assertIsNone(percentile([],4))

    def test_league_reference_is_not_selected_player_maximum(self):
        state=self.radar();rows,meta=self.metadata(state)
        self.assertGreater(meta['radar']['population'],len(rows))
        cohort=query_records(reference_query(state['query'],'league'))
        for key in state['chart']['metrics']:
            values=sorted(r[key] for r in cohort if r.get(key) is not None)
            self.assertGreaterEqual(meta['radar']['axes'][key]['max'],max(values))
            self.assertEqual(meta['radar']['scores'][rows[0]['record_id']][key],percentile(values,rows[0][key]))
        self.assertEqual(meta['radar']['grain'],'player_total')

    def test_reference_retains_explicit_filters_and_seasons_but_removes_identity_and_limit(self):
        query={'season':2025,'player_queries':['哈登'],'team_queries':['快船'],'limit':20,'sort':[{'field':'bpm'}],
               'filters':[{'field':'games','op':'gte','value':20},{'field':'player_name','op':'contains','value':'James'}]}
        q=reference_query(query,'league')
        self.assertEqual(q['season'],2025);self.assertEqual(q['stage'],'regular_season')
        self.assertEqual(q['player_queries'],[]);self.assertEqual(q['team_queries'],[]);self.assertIsNone(q['limit'])
        self.assertEqual(len(q['filters']),1);self.assertEqual(q['filters'][0]['field'],'games')
        self.assertEqual(reference_query(query,'query')['player_queries'],['哈登'])

    def test_style_and_highlight_preserve_data_percentiles_and_cached_population(self):
        state=self.radar();rows,before=self.metadata(state);cache=_population.cache_info()
        changed,_,_=execute_plan(state,Plan(action='highlight',entity_query='哈登',color='#ff0000',outline_width=5),'local')
        changed,_,_=execute_plan(changed,Plan(action='style',design={'radar_shape':'circle','area_opacity':0,'theme':'colorblind'}),'local')
        _,after=self.metadata(changed)
        self.assertEqual(before['radar'],after['radar']);self.assertEqual(changed['query'],state['query'])
        self.assertTrue(changed['record_styles']);self.assertEqual(changed['presentation']['design']['radar_scale'],'percentile')
        self.assertGreater(_population.cache_info().hits,cache.hits)

    def test_independent_panel_metadata_has_its_own_population(self):
        state=self.radar();panel={'chart_type':'radar','x':'player_name','y':'bpm','metrics':['bpm','obpm','dbpm'],'design':{'radar_scale':'reference','radar_scope':'query'}}
        query={'season':2025,'player_queries':['塔图姆']};rows=query_records(query);_,meta=query_metadata(query,rows)
        attach_chart_design(meta,panel,query,rows,state['presentation'])
        self.assertEqual(meta['radar']['scale'],'reference');self.assertEqual(meta['radar']['population'],1)
        self.assertEqual(meta['radar']['scope'],'query')

    def test_invalid_design_and_absent_radar_dimensions_fail_before_save(self):
        for design in [{'theme':'unknown'},{'area_opacity':2},{'code':'alert(1)'}]:
            with self.assertRaises(ValueError):Plan(action='style',design=design)
        with self.assertRaisesRegex(ValueError,'至少'):
            execute_plan(self.state(),Plan(action='create',chart_type='radar',metrics=['points_per_game']),'local')
        with self.assertRaisesRegex(ValueError,'缺失'):
            execute_plan(self.state(),Plan(action='create',query={'season':2027,'player_queries':['哈登']},chart_type='radar',metrics=['points_per_game','bpm']),'local')

    def test_skill_is_loaded_for_runtime_and_radar_reference_is_progressive(self):
        base=chart_skill_context('得分前20',self.state());radar=chart_skill_context('个人能力画像',self.state())
        self.assertIn('Microsoft Flint',base);self.assertIn('design',base)
        self.assertGreater(len(radar),len(base));self.assertIn('并列中位秩',radar)
        self.assertIn('并列中位秩',chart_skill_context('改成蓝色',self.radar()))

    def test_compound_style_binds_explicit_player_without_styling_everyone(self):
        state=self.radar()
        plan=normalize_visual_target(Plan(action='style',color='#ee9900',design={'radar_shape':'circle','area_opacity':0}),
            '把雷达网格改成圆形，取消填充，并把詹姆斯哈登高亮为橙色',state)
        result,_,_=execute_plan(state,plan,'local')
        self.assertEqual(len(result['record_styles']),1)
        self.assertTrue(next(iter(result['record_styles'])).endswith(':201935'))
        self.assertEqual(result['view_style']['color'],state['view_style']['color'])
        self.assertEqual(result['presentation']['design']['area_opacity'],0)
        self.assertEqual(result['presentation']['design']['radar_shape'],'circle')

class ChartModelRepairTests(unittest.IsolatedAsyncioTestCase):
    def cloud(self):return replace(settings,api_key='configured',base_url='https://example.test',mode='cloud',intent_model='intent',planner_model='planner')
    def flow(self):return {'session':{'chart':{'type':'bar'}},'text':'改成蓝色','profile':{},'attempts':0,'trace':[]}

    async def test_invalid_plan_is_repaired_once_without_repeating_successful_turns(self):
        transport=AsyncMock(side_effect=[PlanFormatError('invalid JSON'),Plan(action='style',color='#0000ff')])
        with patch('backend.agent.settings',self.cloud()),patch('backend.agent.model_plan',transport):
            result=await plan_node(self.flow())
        self.assertEqual(result['plan'].color,'#0000ff');self.assertEqual(transport.await_count,2)
        self.assertIn('invalid JSON',transport.await_args_list[1].args[-1])

    async def test_invalid_plan_repair_stops_after_one_retry(self):
        transport=AsyncMock(side_effect=PlanFormatError('invalid'))
        with patch('backend.agent.settings',self.cloud()),patch('backend.agent.model_plan',transport):
            with self.assertRaisesRegex(CloudError,'连续两次'):await plan_node(self.flow())
        self.assertEqual(transport.await_count,2)
