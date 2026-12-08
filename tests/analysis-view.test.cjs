const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const sandbox={window:{},Intl,ResizeObserver:class{observe(){}},document:{},CourtAnalysisView:null};
vm.createContext(sandbox);vm.runInContext(fs.readFileSync('project/src/analysis-view.js','utf8'),sandbox);sandbox.CourtAnalysisView=sandbox.window.CourtAnalysisView;
function view(type='bar',extra={}) {
 const v=new sandbox.CourtAnalysisView({element:{},tableBody:null});
 v.state={query:{},chart:{type,x:'player_name',y:'points_per_game',...extra},selection:[],highlight:{record_ids:[],color:'#ff0000',size_scale:2,other_opacity:.25},view_style:{color:'#8bc9d1',size_scale:1,opacity:.7},presentation:{}};
 v.metrics={season:{label:'赛季',type:'number'},points_per_game:{label:'场均得分',type:'number'},assists_per_game:{label:'场均助攻',type:'number'},attempts:{label:'出手',type:'number'}};v.metadata={};
 return v;
}
const rows=[{record_id:'one',player_name:'Luka Dončić',season:2024,points_per_game:32,assists_per_game:8},{record_id:'two',player_name:'Jayson Tatum',season:2025,points_per_game:27,assists_per_game:6}];
test('bar and table never reorder a ranked query by hardcoded On-Off',()=>{
 const v=view();v.state.query.sort=[{field:'points_per_game',direction:'desc'}];const option=v.option(v.state.chart,rows,false);
 assert.deepEqual(Array.from(option.yAxis.data),['Luka Dončić','Jayson Tatum']);assert.equal(option.yAxis.inverse,true);assert.equal(option.series[0].data[0].value,32);
});
test('season timelines use the actual year range rather than starting at zero',()=>{
 const v=view('line',{x:'season'}),o=v.option(v.state.chart,rows,false);
 assert.equal(o.xAxis.min,'dataMin');assert.equal(o.xAxis.max,'dataMax');assert.equal(o.xAxis.minInterval,1);
});
test('density heatmap colors represent attempts, not one count per preaggregated bin',()=>{
 const v=view('heatmap',{x:'shot_x',y:'shot_y'}),data=[{record_id:'one',shot_x:0,shot_y:2,attempts:15},{record_id:'two',shot_x:2,shot_y:2,attempts:3}];
 const o=v.option(v.state.chart,data,false);assert.equal(o.visualMap.max,15);assert.deepEqual(Array.from(o.series[0].data.map(d=>d.value[2])),[15,3]);
});
test('all chart families produce options without executable generated source',()=>{
 for(const type of ['bar','scatter','line','area','pie','donut','radar','heatmap','histogram','boxplot']) {
  const v=view(type,type==='scatter'?{x:'assists_per_game'}:type==='radar'?{metrics:['points_per_game','assists_per_game']}:type==='heatmap'?{x:'season',y:'assists_per_game'}:{});
  const o=v.option(v.state.chart,rows,false);assert.ok(o.series?.length,type);assert.ok(!JSON.stringify(o).includes('undefined'),type);
 }
});
test('independent stored styles remain visible when another player is highlighted',()=>{
 const v=view();v.state.highlight.record_ids=['two'];v.state.record_styles={one:{color:'#ff0000',opacity:.9},two:{color:'#0000ff',opacity:1}};
 assert.equal(v.item(rows[0],0).color,'#ff0000');assert.equal(v.item(rows[1],0).color,'#0000ff');
});
