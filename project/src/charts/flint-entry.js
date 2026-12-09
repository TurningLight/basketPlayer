// Microsoft Flint semantic compiler + Court Atlas's data/interaction adapter.
// No runtime network, model-authored functions, or generated executable source.
import {assembleECharts} from 'flint-chart/echarts';

export const version='flint-chart@1.2.1';
export const themes={
  court:{colors:['#8bc9d1','#d4b985','#ab9ed9','#d798a5','#95b99a','#8faed3'],ink:'#edf0f2',muted:'#acb4bd',rule:'#2a3036'},
  editorial:{colors:['#d4b985','#8faed3','#d798a5','#95b99a','#ab9ed9','#8bc9d1'],ink:'#edf0f2',muted:'#acb4bd',rule:'#2a3036'},
  colorblind:{colors:['#7db8e5','#e6ad69','#8bc9b8','#dca3cc','#d4c77b','#acb4bd'],ink:'#edf0f2',muted:'#acb4bd',rule:'#2a3036'}
};
const chartNames={scatter:'Scatter Plot',bar:'Bar Chart',line:'Line Chart',area:'Area Chart',pie:'Pie Chart',donut:'Pie Chart',radar:'Radar Chart',heatmap:'Heatmap',histogram:'Bar Chart',boxplot:'Boxplot'};
const cache=new Map();
let hits=0,misses=0;
export const cacheStats=()=>({hits,misses,size:cache.size});

function semanticInput(config,native,width,height) {
  const type=config.type,rows=[];
  const horizontal=type==='bar'&&native.yAxis?.type==='category';
  const xa=native.xAxis,ya=native.yAxis;
  for(const [si,series] of native.series.entries())for(const [di,point] of series.data.entries()) {
    if(point==null)continue;
    const value=point.value??point;
    if(type==='radar') {
      for(const [index,axis] of native.radar.indicator.entries())rows.push({category:axis.name,value:value[index],series:point.name});
    }else if(type==='heatmap')rows.push({x:String(xa.data[value[0]]),y:String(ya.data[value[1]]),value:value[2]});
    else if(type==='scatter')rows.push({x:value[0],value:value[1],series:series.name||String(si)});
    else if(type==='pie'||type==='donut')rows.push({category:point.name,value});
    else if(type==='boxplot') {
      // Flint's boxplot expects observations. Five-number summaries have already
      // been computed by the verified host; this path uses its native renderer.
      return null;
    }else rows.push({x:Array.isArray(value)?value[0]:(horizontal?ya:xa)?.data?.[di]??di,
      value:Array.isArray(value)?value[1]:value,series:series.name||String(si)});
  }
  if(!rows.length)return null;
  let encodings,semantic_types;
  if(type==='radar') {
    encodings={x:'category',y:'value',color:'series'};
    semantic_types={category:'Category',value:'Quantity',series:'Category'};
  }else if(type==='pie'||type==='donut') {
    encodings={color:'category',size:'value'};semantic_types={category:'Category',value:'Quantity'};
  }else if(type==='heatmap') {
    encodings={x:'x',y:'y',color:'value'};semantic_types={x:'Category',y:'Category',value:'Quantity'};
  }else {
    const axis=horizontal?ya:xa;
    encodings=horizontal?{y:'x',x:'value'}:{x:'x',y:'value'};
    semantic_types={x:axis?.type==='time'?'Date':axis?.type==='value'?'Quantity':'Category',value:'Quantity',series:'Category'};
    if(native.series.length>1)encodings.color='series';
  }
  // Explicit nominal/value types prevent accidental axis inference from numeric IDs.
  for(const [channel,field] of Object.entries(encodings))encodings[channel]={field,type:semantic_types[field]==='Category'?'nominal':semantic_types[field]==='Date'?'temporal':'quantitative'};
  return {data:{values:rows},semantic_types,chart_spec:{chartType:chartNames[type],encodings,
    canvasSize:{width,height},baseSize:{width,height},
    chartProperties:type==='radar'?{filled:true,fillOpacity:.12}:type==='line'||type==='area'?{showPoints:rows.length<80}:{}},
    options:{addTooltips:false},field_display_names:{x:xa?.name||ya?.name||'',value:horizontal?xa?.name||'':ya?.name||''}};
}

function compile(input) {
  const key=JSON.stringify(input);
  if(cache.has(key)){hits++;return cache.get(key);}
  misses++;
  const output=assembleECharts(input);
  // Compiler diagnostics are not ECharts components.
  for(const key of Object.keys(output))if(key.startsWith('_'))delete output[key];
  if(cache.size>=8)cache.delete(cache.keys().next().value);
  cache.set(key,output);return output;
}

export function compose(native,config,presentation={},dimensions={}) {
  const design={...(presentation.design||{}),...Object.fromEntries(Object.entries(config.design||{}).filter(([,v])=>v!=null))};
  const theme=themes[design.theme]||themes.court;
  const width=Math.max(240,Math.round(dimensions.width||720)),height=Math.max(200,Math.round(dimensions.height||480));
  const input=semanticInput(config,native,width,height);
  const compiled=input?compile(input):{};
  // The compiler owns chart structure; the host rebinds verified values, IDs,
  // ordering, time domains and interaction styles (never Flint's reaggregation).
  const result={...compiled,...native,_courtCompiler:input?version:'native-summary'};
  if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)result.animation=false;
  const light=presentation.background&&isLight(presentation.background);
  const ink=light?'#18222b':theme.ink,muted=light?'#455461':theme.muted,rule=light?'#ccd3d9':theme.rule;
  result.textStyle={...compiled.textStyle,...native.textStyle,color:muted};
  if(native.title)result.title={...native.title,textStyle:{...native.title.textStyle,color:ink}};
  result.aria={enabled:true,decal:{show:design.theme==='colorblind'}};
  result.tooltip={...native.tooltip,backgroundColor:light?'#f7f9fa':'#1c2025',borderColor:light?'#9da9b3':'#46515c',textStyle:{color:ink},extraCssText:'line-height:1.75;border-radius:8px;padding:12px 16px;'};
  result.legend={...compiled.legend,...native.legend,textStyle:{color:muted,fontSize:native.textStyle.fontSize},itemWidth:18,itemHeight:8,itemGap:18};
  for(const key of ['xAxis','yAxis'])if(native[key]) {
    const axis=native[key],seed=Array.isArray(compiled[key])?compiled[key][0]:compiled[key];
    result[key]={...seed,...axis,nameTextStyle:{color:muted,fontSize:native.textStyle.fontSize},
      axisLabel:{...axis.axisLabel,color:muted,hideOverlap:true},axisTick:{show:false},
      axisLine:{show:axis.type==='category',lineStyle:{color:rule}},
      splitLine:{...axis.splitLine,show:axis.type!=='category'&&presentation.grid!==false,lineStyle:{color:rule,type:'dashed',opacity:.65}}};
  }
  result.series=native.series.map((series,index)=>{
    const seed=compiled.series?.find(s=>s.type===series.type)||{};
    return {...seed,...series,id:'court-series-'+index,connectNulls:false,
      lineStyle:{...seed.lineStyle,...series.lineStyle,type:design.line_type||(design.theme==='colorblind'&&index%2?'dashed':'solid'),cap:'round'},
      areaStyle:series.areaStyle?{...series.areaStyle,opacity:design.area_opacity??series.areaStyle.opacity}:undefined,
      label:{...series.label,color:ink},labelLayout:{hideOverlap:true},
      emphasis:{...series.emphasis,focus:'self',blurScope:'coordinateSystem'},
      ...(series.type==='bar'?{barMaxWidth:32,barCategoryGap:'38%',itemStyle:{...series.itemStyle,borderRadius:3}}:{}),
      data:series.data.map(point=>point&&typeof point==='object'&&!Array.isArray(point)?{...point,label:point.label?{...point.label,color:ink}:undefined}:point),
      ...(series.type==='line'?{sampling:'lttb'}:{})};
  });
  if(native.radar)result.radar={...compiled.radar,...native.radar,axisName:{...native.radar.axisName,color:muted},
    splitLine:{lineStyle:{color:rule}},axisLine:{lineStyle:{color:rule}},
    splitArea:{show:presentation.grid!==false,areaStyle:{color:light?['#18222b03','#18222b09']:['#edf0f203','#edf0f209']}}};
  return result;
}

export function isLight(hex) {
  const rgb=hex.match(/[a-f\d]{2}/gi)?.map(n=>parseInt(n,16)/255);
  if(!rgb||rgb.length!==3)return false;
  const linear=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*linear[0]+.7152*linear[1]+.0722*linear[2]>.35;
}
