'use strict';
// Declarative, live chart composition from verified semantic query results.
window.CourtAnalysisView=class {
  constructor({element,tableBody,onSelect,onHighlight}) {
    Object.assign(this,{element,tableBody,onSelect,onHighlight});this.charts=[];this.hosts=[];this.chart=null;this.brushOn=false;this.plotted=[];
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(element);
    if(tableBody)tableBody.onclick=e=>{const button=e.target.closest('[data-entity]');if(button)onHighlight?.(button.dataset.entity);};
  }
  static escape(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  static number(v){return Number.isFinite(v)?new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(v):v==null?'—':String(v);}
  static source(v){return {basketball_reference:'直接来源',estimated:'估算',missing:'缺失'}[v]||v;}
  field(key){return this.metadata?.fields?.[key]||this.metrics?.[key]||{label:key,unit:''};}
  label(row){const x=this.state.chart.x;return String(row[x]??row.label??row.player_name??row.team_name??row.record_id);}
  item(row,index){
    const state=this.state,focus=state.highlight,base=state.view_style,p=state.presentation||{};
    const yes=state.selection.includes(row.record_id)||focus.record_ids.includes(row.record_id),active=state.selection.length+focus.record_ids.length;
    const saved=state.record_styles?.[row.record_id],style=saved|| (yes?focus:base);
    const palette=this.chartPalette||p.colors||['#8bc9d1','#d4b985','#ab9ed9','#d798a5','#95b99a','#8faed3'];
    const grouped=(this.activeConfig||state.chart).series_by;
    const color=saved?.color|| (yes?focus.color:grouped?palette[index%palette.length]:p.colors?palette[index%palette.length]:base.color==='#8bc9d1'?palette[0]:base.color);
    return {color,opacity:yes?(style.opacity??1):active?focus.other_opacity:style.opacity??base.opacity,
      borderWidth:yes||saved?style.outline_width||0:0,borderColor:'#f0eff8'};
  }
  render(state,rows,metrics,metadata={}) {
    Object.assign(this,{state,rows,metrics,metadata});this.renderTable();
    const configs=state.chart&&(state.chart.type!=='table'||state.chart.panels?.length)?[state.chart,...(state.chart.panels||[]).map(p=>({...p,type:p.chart_type}))]:[];
    if(!configs.length){this.charts.forEach(c=>c?.clear());this.plotted=[];this.brush(false);return rows.length;}
    if(!window.echarts)throw new Error('图表组件加载失败，请刷新页面。');
    const signature=configs.map(c=>c.type==='table'?'table':'chart').join(',');
    if(signature!==this.signature) {
      this.signature=signature;
      this.charts.forEach(c=>c?.dispose());this.charts=[];this.hosts=[];this.element.replaceChildren();
      this.element.style.display='grid';this.element.style.gridTemplateColumns=configs.length>1?'repeat(2,minmax(0,1fr))':'minmax(0,1fr)';
      this.element.style.gridTemplateRows=configs.length>2?'repeat(2,minmax(0,1fr))':'minmax(0,1fr)';
      for(let i=0;i<configs.length;i++) {
        const host=document.createElement('div');host.style.cssText='width:100%;height:100%;min-width:0;min-height:140px';this.element.append(host);this.hosts.push(host);
        if(configs[i].type==='table'){this.charts.push(null);host.style.overflow='auto';host.onclick=e=>{const row=e.target.closest('[data-record]');if(row)this.onSelect?.([row.dataset.record]);};continue;}
        const c=echarts.init(host,null,{renderer:'canvas'});this.charts.push(c);
        c.on('click',event=>{const ids=event.data?.record_ids||(event.data?.record_id?[event.data.record_id]:[]);if(ids.length)this.onSelect?.(ids);});
        if(i===0)c.on('brushEnd',event=>{
          if(!this.brushOn||this.suppressBrush)return;
          const {x,y}=this.state.chart;
          this.onSelect?.(this.plotted.filter(row=>(event.areas||[]).some(a=>{
            if(a.brushType!=='rect'||!a.coordRange)return false;
            const [[x1,x2],[y1,y2]]=a.coordRange;return row[x]>=Math.min(x1,x2)&&row[x]<=Math.max(x1,x2)&&row[y]>=Math.min(y1,y2)&&row[y]<=Math.max(y1,y2);
          })).map(r=>r.record_id));
        });
      }
      this.chart=this.charts[0];
    }
    this.suppressBrush=true;
    configs.forEach((config,i)=>{
      const extra=i>0?metadata.panels?.[i-1]:null;this.metrics=extra?.metrics||metrics;this.metadata=extra?.metadata||metadata;const data=extra?.rows||rows;
      if(config.type==='table'){
        const esc=CourtAnalysisView.escape,fmt=CourtAnalysisView.number;
        const fields=[...new Set([config.x,config.y,...(config.metrics||[]),'player_name','team_name'].filter(key=>key&&(this.metadata.fields?.[key]||data[0]?.[key]!=null)))];
        this.hosts[i].innerHTML='<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>'+fields.map(key=>'<th style="text-align:left;padding:8px;border-bottom:1px solid #353340">'+esc(this.field(key).label)+'</th>').join('')+'</tr></thead><tbody>'+data.map(row=>'<tr data-record="'+esc(row.record_id)+'" style="cursor:pointer">'+fields.map(key=>'<td style="padding:8px;border-bottom:1px solid #353340">'+esc(fmt(row[key]))+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
        if(i===0)this.plotted=data;
      }else {
        this.renderSize={width:this.hosts[i].clientWidth,height:this.hosts[i].clientHeight};
        const option=this.option(config,data,configs.length>1);
        this.hosts[i].dataset.chartCompiler=option._courtCompiler||'native-compatibility';
        this.charts[i].setOption(option,true);
      }
    });this.metrics=metrics;this.metadata=metadata;
    this.suppressBrush=false;this.resize();this.brush(this.brushOn&&state.chart.type==='scatter');
    return state.chart.type==='table'?rows.length:this.plotted.length;
  }
  option(config,rows,multiple) {
    this.activeConfig=config;
    const p=this.state.presentation||{},design={...(p.design||{}),...Object.fromEntries(Object.entries(config.design||{}).filter(([,v])=>v!=null))};
    this.chartPalette=p.colors||window.CourtChartCompiler?.themes[design.theme||'court']?.colors||['#8bc9d1','#d4b985','#ab9ed9','#d798a5','#95b99a','#8faed3'];
    const native=this.nativeOption(config,rows,multiple);
    if(!window.CourtChartCompiler)throw new Error('专业绘图组件未加载，请刷新页面后重试。');
    return window.CourtChartCompiler.compose(native,config,p,this.renderSize);
  }
  nativeOption(config,rows,multiple) {
    const {x,y,type}=config,state=this.state,query=config.query||state.query,p=state.presentation||{},esc=CourtAnalysisView.escape,fmt=CourtAnalysisView.number;
    const capturedFields=this.metadata?.fields||{},capturedMetrics=this.metrics||{};
    const field=key=>capturedFields[key]||capturedMetrics[key]||{label:key,unit:''};
    const ys=config.metrics?.length?config.metrics:[y],numeric=value=>typeof value==='number'&&Number.isFinite(value);
    const plotted=rows.filter(r=>type==='heatmap'?r[x]!=null&&r[y]!=null:type==='radar'?ys.every(k=>numeric(r[k])):numeric(r[y])&&(type!=='scatter'||numeric(r[x])));
    if(config===state.chart)this.plotted=plotted;
    const palette=this.chartPalette;
    const seriesField=config.series_by;
    const groups=seriesField?[...new Set(plotted.map(r=>String(r[seriesField]??'缺失')))]:[''];
    const selected=new Set([...state.selection,...state.highlight.record_ids]);
    const labels=p.labels??false,font=p.font_size||12;
    const base={color:palette,animationDuration:180,animationDurationUpdate:180,backgroundColor:p.background||'transparent',
      textStyle:{fontFamily:'IBM Plex Sans, PingFang SC, sans-serif',fontSize:font,color:'#acb4bd'},
      title:multiple?{text:config===state.chart?field(y).label:config.title||field(y).label,left:12,top:5,textStyle:{color:'#f0eff8',fontSize:14,fontWeight:500,width:Math.max(120,this.element.clientWidth/2-32),overflow:'truncate'}}:undefined,
      toolbox:{show:false},legend:{show:p.legend??(groups.length>1||ys.length>1||['pie','donut','radar'].includes(type)),type:'scroll',top:multiple?28:2,textStyle:{color:'#b8b4c8',fontSize:font}},
      tooltip:{confine:true,backgroundColor:'#1c2025',borderColor:'#46515c',textStyle:{color:'#f0eff8'},formatter:params=>{
        const v=Array.isArray(params)?params[0]:params,r=v.data?.record;
        if(!r)return esc(v.name||v.seriesName)+'<br>'+esc(Array.isArray(v.value)?v.value.join(' / '):fmt(v.value));
        const keys=[...new Set([x,y,...ys,config.size_by,'onoff_source'])].filter(k=>k&&r[k]!=null);
        return '<strong>'+esc(r.player_name||r.team_name||r.label)+'</strong><br>'+keys.map(k=>esc(field(k).label)+'：'+esc(k==='onoff_source'?CourtAnalysisView.source(r[k]):fmt(r[k]))+' '+esc(field(k).unit||'')).join('<br>');
      }}};
    const style=(r,i)=>this.item(r,i);
    const point=(r,i,value)=>({name:String(r.player_name||r.team_name||r.label),value,record:r,record_id:r.record_id,
      itemStyle:style(r,i),symbol:p.symbol||'circle',symbolSize:config.size_by?Math.max(4,Math.min(42,Math.sqrt(Math.abs(r[config.size_by]||0))*3)):7*((state.record_styles?.[r.record_id]||(selected.has(r.record_id)?state.highlight:state.view_style)).size_scale||1),
      label:{show:labels||selected.has(r.record_id)&&selected.size<=5,formatter:()=>String(r.player_name||r.team_name||r.label),color:'#f0eff8',fontSize:font,fontWeight:selected.has(r.record_id)?600:400,position:'top'}});
    if(type==='pie'||type==='donut')return {...base,series:[{type:'pie',radius:type==='donut'?['38%','66%']:'66%',center:['50%','53%'],avoidLabelOverlap:true,label:{show:labels,color:'#f0eff8',fontSize:font},data:plotted.map((r,i)=>({...point(r,i,r[y]),name:String(r[x]??r.label),itemStyle:{...style(r,i),color:selected.has(r.record_id)||state.record_styles?.[r.record_id]?style(r,i).color:palette[i%palette.length]}}))}]};
    if(type==='radar') {
      const design={...(p.design||{}),...Object.fromEntries(Object.entries(config.design||{}).filter(([,v])=>v!=null))};
      const reference=this.metadata?.radar,percentile=reference?.scale==='percentile';
      const axes=ys.map(key=>{
        const values=plotted.map(r=>r[key]).filter(numeric),axis=reference?.axes[key];
        const min=percentile?0:axis?.min??Math.min(0,...values),max=percentile?100:axis?.max??Math.max(1,...values)*1.1;
        return {name:field(key).label+(percentile?'':'\n'+fmt(min)+'–'+fmt(max)+(field(key).unit?' '+field(key).unit:'')),min,max};
      });
      const nameCounts=new Map();for(const r of plotted){const n=String(r[x]??r.label);nameCounts.set(n,(nameCounts.get(n)||0)+1);}
      const polygons=plotted.map((r,i)=>{
        const s=style(r,i),saved=state.record_styles?.[r.record_id],focus=selected.has(r.record_id);
        const name=String(r[x]??r.label)+(nameCounts.get(String(r[x]??r.label))>1?' · '+(r.abbreviation||r.team_name||'')+' · '+r.season:'');
        const color=focus||saved?s.color:palette[i%palette.length];
        return {...point(r,i,ys.map(k=>percentile?reference.scores[r.record_id]?.[k]:r[k])),name,
          symbol:p.symbol||(design.theme==='colorblind'?['circle','diamond','triangle','rect'][i%4]:'circle'),
          lineStyle:{color,width:Math.max(p.line_width||2,focus||saved?(saved||state.highlight).outline_width||0:0),opacity:s.opacity,type:design.line_type||(design.theme==='colorblind'&&i%2?'dashed':'solid')},
          areaStyle:{color,opacity:(design.area_opacity??(plotted.length>4?.035:.12))*s.opacity},
          itemStyle:{...s,color},symbolSize:(focus?6:4)*(saved?.size_scale|| (focus?state.highlight.size_scale:1)),
          label:{show:p.labels===true,color:'#edf0f2',fontSize:font,formatter:params=>fmt(params.value)},
          percentile_values:percentile?reference.scores[r.record_id]:null};
      });
      const names=polygons.map(d=>d.name);
      if(design.show_reference&&reference) {
        const name=percentile?'参照中位数（百分位）':'参照中位数';names.push(name);
        polygons.push({name,value:ys.map(k=>percentile?reference.axes[k].median_percentile:reference.axes[k].median),
          symbol:'none',lineStyle:{color:'#acb4bd',width:1.5,type:'dashed',opacity:.7},itemStyle:{color:'#acb4bd'},areaStyle:{opacity:0},silent:true});
      }
      const size=this.renderSize||{width:720,height:480},radius=Math.max(45,Math.min(size.width/2-(multiple?100:120),size.height/2-76));
      const tooltip={...base.tooltip,formatter:params=>{
        const d=params.data,r=d.record;if(!r)return esc(d.name)+'<br>'+ys.map((k,i)=>esc(field(k).label)+'：'+fmt(d.value[i])+(percentile?' 百分位':' '+esc(field(k).unit))).join('<br>');
        return '<strong>'+esc(d.name)+'</strong><br>'+ys.map(k=>esc(field(k).label)+'：'+fmt(r[k])+' '+esc(field(k).unit)+(percentile?' <span>· P'+fmt(reference.scores[r.record_id][k])+'</span>':'')).join('<br>');
      }};
      return {...base,tooltip,legend:{...base.legend,data:names,top:undefined,bottom:4,left:'center'},
        radar:{indicator:axes,radius,center:['50%','47%'],shape:design.radar_shape||'polygon',nameGap:14,splitNumber:4,
          axisName:{color:'#acb4bd',fontSize:font,lineHeight:18},splitLine:{lineStyle:{color:'#2a3036'}},axisLine:{lineStyle:{color:'#2a3036'}}},
        series:[{type:'radar',data:polygons}]};
    }
    if(type==='heatmap') {
      const axisValues=key=>{let values=[...new Set(plotted.map(r=>r[key]))].sort((a,b)=>typeof a==='number'?a-b:String(a).localeCompare(String(b)));const step=query.bin_by?.[key];if(step&&values.length&&values.every(numeric)&&(values.at(-1)-values[0])/step<=200)values=Array.from({length:Math.round((values.at(-1)-values[0])/step)+1},(_,i)=>Number((values[0]+i*step).toFixed(6)));return values;};
      const xs=axisValues(x),yv=axisValues(y);
      const z=config.metrics?.[0]||(plotted.some(r=>Number.isFinite(r.attempts))?'attempts':'count');
      const bins=new Map();
      for(const r of plotted){const key=JSON.stringify([r[x],r[y]]);if(!bins.has(key))bins.set(key,{x:r[x],y:r[y],value:0,ids:[]});const cell=bins.get(key);cell.value+=numeric(r[z])?r[z]:1;cell.ids.push(r.record_id);}
      const data=[...bins.values()].map(c=>({value:[xs.indexOf(c.x),yv.indexOf(c.y),c.value],name:fmt(c.x)+' / '+fmt(c.y),record_ids:c.ids}));
      return {...base,grid:{top:multiple?60:40,right:35,bottom:90,left:70},xAxis:{type:'category',data:xs,name:field(x).label,axisLabel:{color:'#acb4bd'}},yAxis:{type:'category',data:yv,name:field(y).label,axisLabel:{color:'#acb4bd'}},visualMap:{min:0,max:Math.max(1,...data.map(d=>d.value[2])),calculable:true,orient:'horizontal',left:'center',bottom:10,textStyle:{color:'#b8b4c8'},inRange:{color:['#202533',...(p.colors||['#65799d','#c5b6ee','#efd49a'])]}},series:[{type:'heatmap',data,progressive:0,label:{show:labels,color:'#f0eff8'},emphasis:{itemStyle:{borderWidth:2,borderColor:'#f0eff8'}}}]};
    }
    let data=plotted;
    if(type==='histogram') {
      const values=plotted.map(r=>r[y]),min=Math.min(...values),max=Math.max(...values),n=query.bins||20,step=(max-min||1)/n;
      const bins=Array.from({length:n},(_,i)=>({label:fmt(min+i*step)+'–'+fmt(min+(i+1)*step),count:0,record_ids:[]}));
      for(const r of plotted){const bin=bins[Math.min(n-1,Math.floor((r[y]-min)/step))];bin.count++;bin.record_ids.push(r.record_id);}
      return {...base,grid:{top:45,right:25,bottom:65,left:60},xAxis:{type:'category',data:bins.map(b=>b.label),axisLabel:{rotate:25,color:'#acb4bd'}},yAxis:{type:'value',name:'记录数',splitLine:{show:p.grid!==false,lineStyle:{color:'#2a3036'}}},series:[{type:'bar',barCategoryGap:'2%',data:bins.map((b,i)=>({name:b.label,value:b.count,record_ids:b.record_ids,itemStyle:{color:palette[i%palette.length]},label:{show:labels,position:'top',color:'#f0eff8'}}))}]};
    }
    if(type==='boxplot') {
      const names=[...new Set(plotted.map(r=>String(r[x]??'全部')))];
      const quantile=(v,q)=>{const at=(v.length-1)*q,lo=Math.floor(at);return v[lo]+(v[Math.ceil(at)]-v[lo])*(at-lo);};
      const items=names.map(name=>{const rs=plotted.filter(r=>String(r[x]??'全部')===name),v=rs.map(r=>r[y]).sort((a,b)=>a-b);return {name,value:[v[0],quantile(v,.25),quantile(v,.5),quantile(v,.75),v.at(-1)],record_ids:rs.map(r=>r.record_id)};});
      return {...base,grid:{top:45,right:25,bottom:65,left:70},xAxis:{type:'category',data:names,axisLabel:{color:'#acb4bd',width:90,overflow:'truncate'}},yAxis:{type:'value',name:field(y).label,splitLine:{show:p.grid!==false,lineStyle:{color:'#2a3036'}}},series:[{type:'boxplot',data:items,itemStyle:{color:palette[0],borderColor:'#c5b6ee'}}]};
    }
    const isScatter=type==='scatter',isBar=type==='bar',horizontal=isBar&&(p.orientation||'horizontal')==='horizontal';
    const continuous=!isScatter&&!isBar&&['number','date'].includes(field(x).type);
    if(isBar&&!query.sort?.length)data=[...data].sort((a,b)=>b[y]-a[y]);
    const rawCategories=data.map(r=>String(r[x]??r.label));
    const duplicates=new Set(rawCategories.filter((v,i)=>rawCategories.indexOf(v)!==i));
    const categoryValue=r=>{
      const value=String(r[x]??r.label);
      return isBar&&!seriesField&&duplicates.has(value)?value+' · '+(r.abbreviation||r.team_name||r.season||r.record_id):value;
    };
    const categories=[...new Set(data.map(categoryValue))];
    const valueAxis=key=>({type:'value',name:field(key).label+(!multiple&&field(key).unit?' ('+field(key).unit+')':''),nameLocation:'middle',nameGap:horizontal?32:48,axisLabel:{color:'#acb4bd'},splitLine:{show:p.grid!==false,lineStyle:{color:'#2a3036'}}});
    const category={type:'category',data:categories,inverse:horizontal,axisLabel:{color:'#acb4bd',width:horizontal?130:85,overflow:'truncate',rotate:!horizontal&&categories.length>8?35:0,interval:!horizontal&&categories.length<=30?0:'auto'},axisLine:{lineStyle:{color:'#46515c'}}};
    const xa=isScatter?valueAxis(x):horizontal?valueAxis(y):continuous?{...valueAxis(x),scale:true,min:'dataMin',max:'dataMax',type:field(x).type==='date'?'time':'value',axisLabel:{color:'#acb4bd',...(x==='season'?{formatter:v=>String(Math.round(v))}:{} )},...(x==='season'?{minInterval:1}: {})}:category;
    const ya=horizontal?category:valueAxis(y);
    const series=[];
    for(const [gi,group] of groups.entries())for(const [mi,metric] of ys.entries()) {
      let records=seriesField?data.filter(r=>String(r[seriesField]??'缺失')===group):data;
      if(!isScatter&&!isBar)records=[...records].sort((a,b)=>String(a[x]).localeCompare(String(b[x]),undefined,{numeric:true}));
      let values;
      if(isScatter)values=records.map((r,i)=>point(r,seriesField?gi:i,[r[x],r[metric]]));
      else if(continuous)values=records.map((r,i)=>({...point(r,seriesField?gi:i,[r[x],r[metric]]),label:{show:labels,position:'top',color:'#f0eff8'}}));
      else values=categories.map((category,index)=>{const r=records.find(r=>categoryValue(r)===category);return r?{...point(r,seriesField?gi:index,r[metric]),label:{show:labels||selected.has(r.record_id),formatter:params=>labels?fmt(params.value):String(r.player_name||r.team_name||r.label),position:horizontal?'right':'top',color:'#f0eff8',fontSize:font}}:null;});
      if(ys.length>1)for(const value of values)if(value&&!selected.has(value.record_id)&&!state.record_styles?.[value.record_id])value.itemStyle.color=palette[(gi+mi)%palette.length];
      series.push({name:[group,ys.length>1?field(metric).label:''].filter(Boolean).join(' · ')||field(metric).label,type:isScatter?'scatter':isBar?'bar':'line',data:values,
        itemStyle:ys.length>1?{color:palette[(gi+mi)%palette.length]}:undefined,
        symbol:p.symbol||'circle',smooth:p.smooth??false,showSymbol:records.length<150,stack:p.stack?'total':undefined,
        lineStyle:{width:p.line_width||2},areaStyle:type==='area'?{opacity:.16}:undefined,barMaxWidth:Math.min(50,20*state.view_style.size_scale),emphasis:{scale:1.4,itemStyle:{opacity:1}},clip:true});
    }
    const zoom=isBar&&categories.length>25?[{type:'slider',...(horizontal?{yAxisIndex:0}:{xAxisIndex:0}),start:0,end:Math.min(100,2500/categories.length),right:8,width:horizontal?12:undefined,textStyle:{color:'#b8b4c8'},borderColor:'#46515c'}]:[];
    if(zoom.length){const target=data.findIndex(r=>selected.has(r.record_id));if(target>=0){zoom[0].start=Math.max(0,(target-10)/categories.length*100);zoom[0].end=Math.min(100,zoom[0].start+2500/categories.length);}}
    return {...base,grid:{top:multiple?65:45,right:horizontal?85:32,bottom:!horizontal&&categories.length>8?100:60,left:horizontal?(multiple?115:146):75},xAxis:xa,yAxis:ya,dataZoom:zoom,
      brush:isScatter?{toolbox:[],xAxisIndex:0,yAxisIndex:0,brushType:'rect',brushMode:'single',transformable:false,brushStyle:{borderColor:'#c5b6ee',color:'#c5b6ee2b'},removeOnClick:false}:undefined,series};
  }
  renderTable() {
    if(!this.tableBody?.offsetParent||!this.state)return;
    const esc=CourtAnalysisView.escape,fmt=CourtAnalysisView.number,state=this.state,chart=state.chart;
    const fields=this.metadata.fields||Object.fromEntries(Object.keys(this.rows[0]||{}).map(k=>[k,this.field(k)]));
    const preferred=['player_name','team_name','season','game_date',chart?.x,chart?.y,...(chart?.metrics||[])];
    const columns=[...new Set(preferred.filter(k=>k&&fields[k]&&!['record_id','label'].includes(k)))];
    for(const key of Object.keys(fields))if(columns.length<14&&!columns.includes(key)&&!key.endsWith('_id')&&!['label','stage','abbreviation'].includes(key))columns.push(key);
    const thead=this.tableBody.closest('table').querySelector('thead');thead.innerHTML='<tr>'+columns.map(k=>'<th>'+esc(this.field(k).label)+'</th>').join('')+'</tr>';
    const active=new Set([...state.selection,...state.highlight.record_ids]);
    const sorted=[...this.rows].sort((a,b)=>active.has(b.record_id)-active.has(a.record_id));
    this.tableBody.innerHTML=sorted.map(r=>'<tr'+(active.has(r.record_id)?' class="selected" style="--row-focus:'+esc(state.highlight.color)+'"':'')+'>'+columns.map(k=>'<td>'+(k==='player_name'||k==='team_name'?'<button type="button" data-entity="'+esc(r.player_id||r.team_id||r[k])+'">'+esc(r[k])+'</button>':esc(k==='onoff_source'?CourtAnalysisView.source(r[k]):fmt(r[k])))+'</td>').join('')+'</tr>').join('');
  }
  brush(active){this.brushOn=active;this.chart?.dispatchAction({type:'takeGlobalCursor',key:'brush',brushOption:{brushType:active?'rect':false}});}
  resize(){this.charts.forEach((c,i)=>{
    c?.resize();const config=i===0?this.state?.chart:this.state?.chart?.panels?.[i-1];
    if(c&&(config?.type||config?.chart_type)==='radar') {
      const host=this.hosts[i],radius=Math.max(45,Math.min(host.clientWidth/2-(this.charts.length>1?100:120),host.clientHeight/2-76));
      c.setOption({radar:{radius}});
    }
  });}
  dispose(){this.resizeObserver.disconnect();this.charts.forEach(c=>c?.dispose());}
};
