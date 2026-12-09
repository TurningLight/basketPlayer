const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const sandbox={window:{},Intl,structuredClone,ResizeObserver:class{observe(){}},document:{},CourtAnalysisView:null};
vm.createContext(sandbox);vm.runInContext(fs.readFileSync('project/src/vendor/flint-compiler.min.js','utf8'),sandbox);sandbox.window.CourtChartCompiler=sandbox.CourtChartCompiler;
vm.runInContext(fs.readFileSync('project/src/analysis-view.js','utf8'),sandbox);sandbox.CourtAnalysisView=sandbox.window.CourtAnalysisView;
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
test('radar uses tool-owned league percentiles and retains original tooltip values and IDs',()=>{
 const v=view('radar',{metrics:['points_per_game','assists_per_game']});
 v.metadata.radar={scale:'percentile',axes:{points_per_game:{min:0,max:40,median:15,median_percentile:50},assists_per_game:{min:0,max:15,median:3,median_percentile:50}},scores:{one:{points_per_game:92,assists_per_game:95},two:{points_per_game:85,assists_per_game:80}}};
 v.state.presentation.design={show_reference:true,radar_shape:'circle'};
 const o=v.option(v.state.chart,rows,false);
 assert.equal(o._courtCompiler,'flint-chart@1.2.1');assert.equal(o.radar.shape,'circle');assert.equal(o.radar.indicator[0].max,100);
 assert.deepEqual(Array.from(o.series[0].data[0].value),[92,95]);assert.equal(o.series[0].data[0].record_id,'one');
 assert.match(o.tooltip.formatter({data:o.series[0].data[0]}),/32/);assert.equal(o.series[0].data[2].record_id,undefined);
});
test('raw radar reference scale does not change after highlight, missing dimensions are excluded',()=>{
 const v=view('radar',{metrics:['points_per_game','assists_per_game']});
 v.metadata.radar={scale:'reference',axes:{points_per_game:{min:0,max:50},assists_per_game:{min:0,max:20}}};
 const a=v.option(v.state.chart,[rows[0],{...rows[1],assists_per_game:null}],false);
 assert.equal(a.radar.indicator[0].max,50);assert.equal(a.series[0].data.length,1);
 v.state.highlight.record_ids=['one'];v.state.record_styles={one:{color:'#ff0000',opacity:1,outline_width:5}};
 const b=v.option(v.state.chart,[rows[0]],false);assert.equal(b.radar.indicator[0].max,50);assert.equal(b.series[0].data[0].lineStyle.width,5);
 assert.equal(b.series[0].data[0].itemStyle.color,'#ff0000');assert.deepEqual(Array.from(b.series[0].data[0].value),[32,8]);
});
test('styling reuses semantic compilation and respects explicit palette, opacity, and accessible light backgrounds',()=>{
 const v=view('scatter',{x:'assists_per_game'});v.state.presentation={design:{theme:'colorblind'},background:'#ffffff',colors:['#ff0000']};
 const a=v.option(v.state.chart,rows,false),before=sandbox.CourtChartCompiler.cacheStats();
 v.state.highlight.record_ids=['one'];const b=v.option(v.state.chart,rows,false),after=sandbox.CourtChartCompiler.cacheStats();
 assert.equal(after.misses,before.misses);assert.ok(after.hits>before.hits);
 assert.equal(a.series[0].data[0].itemStyle.color,'#ff0000');assert.equal(b.tooltip.textStyle.color,'#18222b');assert.equal(b.aria.enabled,true);
});
