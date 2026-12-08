'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const parameters = new URLSearchParams(location.search);
  let current = null, rows = [], metrics = {}, metadata = {}, busy = false;
  const view = new CourtAnalysisView({element:$('analysisChart'),tableBody:$('analysisRows'),onSelect:ids=>command({action:'select',record_ids:ids}),onHighlight:id=>command({action:'highlight',entity_query:id})});
  let speech = null;
  async function api(path, body) {
    const response = await fetch(path, body === undefined ? {} : {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    let result;
    try { result = await response.json(); } catch { throw new Error('请使用后端服务启动网站：PYTHONPATH=project/src .venv/bin/python -m backend（见接入文档）。'); }
    if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : '操作参数不符合要求，请检查后重试。');
    return result;
  }
  function message(role,text) {
    const item = document.createElement('div'); item.className = 'analysis-message '+role;
    const label = document.createElement('strong'); label.textContent = role === 'user' ? '你' : '分析助手';
    const content = document.createElement('span'); content.textContent = text;
    item.append(label,content); $('messages').append(item); $('messages').scrollTop = $('messages').scrollHeight;
  }
  function lock(value) {
    busy = value;
    document.querySelectorAll('button,select').forEach(node => { node.disabled = value; });
    $('sendAnalysis').textContent = value ? '处理中…' : '发送';
    $('analysisPrompt').disabled = value;
    $('viewContent').setAttribute('aria-busy',String(value));
    if (!value && current) {
      $('brushToggle').disabled=current.chart?.type!=='scatter';
      $('undoAnalysis').disabled=!current.undo_stack.length;
      document.querySelectorAll('#analysisHistory button').forEach(b=>{b.disabled=Number(b.textContent.slice(1))===current.revision;});
    }
  }
  function error(error) { $('serviceError').textContent = error.message; $('serviceError').hidden = false; }
  function contextUrl() {
    const url = new URL(location.href); url.search = ''; url.searchParams.set('session',current.id); history.replaceState(null,'',url);
    try { localStorage.setItem('court-atlas-analysis-session',current.id); } catch {}
  }
  function render(result) {
    current=result.state; rows=result.rows; metrics=result.metrics; metadata=result.metadata||{}; contextUrl();
    $('analysisSeason').value=current.query.season; $('analysisStage').value=current.query.stage;
    $('viewEmpty').hidden=!!current.chart; $('viewContent').hidden=!current.chart;
    const mode=result.mode || current.mode;
    $('serviceMode').textContent = mode === 'cloud' ? '千问 Agent' : '本地规则模式';
    if (current.chart) {
      $('viewTitle').textContent=current.chart.title;
      $('viewMeta').textContent='v'+current.revision+' · '+(metadata.dataset_label||'球员数据')+' · '+rows.length+' 条记录';
      const fields=Object.entries(metadata.fields||metrics);
      $('axisX').replaceChildren(...fields.map(([k,v])=>new Option(v.label,k)));
      $('axisY').replaceChildren(...fields.filter(([k,v])=>v.type==='number').map(([k,v])=>new Option(v.label,k)));
      $('chartType').value=current.chart.type; $('axisX').value=current.chart.x; $('axisY').value=current.chart.y;
      $('analysisChart').hidden=current.chart.type==='table'&&!current.chart.panels?.length;
      $('brushToggle').disabled=current.chart.type!=='scatter';
      $('exportAnalysis').href='/api/sessions/'+current.id+'/export.csv';
      drawChart();
      $('coverageNote').textContent=[current.chart.x,current.chart.y,...(current.chart.metrics||[])].includes('onoff')?'On-Off：在场与离场每百回合净胜分差，缺失不补零，跨队不直接平均。': '本地快照数据，预测值与实际赛果分开，缺失值不补零。';
      $('selectionNote').textContent=current.selection.length?'已选中 '+current.selection.length+' 条记录。':current.highlight.record_ids.length?'已高亮 '+current.highlight.record_ids.length+' 条记录，可继续调整颜色、大小与亮度。':'可点击数据或使用语音继续调整。';

    } else {
      $('viewTitle').textContent='分析画布';
      $('viewMeta').textContent='视图将在查询后生成。';
      view.chart?.clear();view.brush(false);$('brushToggle').setAttribute('aria-pressed','false');
    }
    $('analysisHistory').replaceChildren();
    for (const item of result.history || []) {
      const button=document.createElement('button'); button.type='button';button.textContent='v'+item.revision;
      button.title=item.title || '空白画布';button.disabled=item.revision===current.revision;
      button.onclick=()=>command({action:'restore',revision:item.revision});$('analysisHistory').append(button);
    }
    if (result.trace) {
      $('analysisTrace').replaceChildren(...result.trace.map(step=>{ const li=document.createElement('li');li.textContent=step.detail;return li; }));
    }
    if (current.navigate) {
      const paths={standings:'my-team.html',players:'players.html',player:'player.html',forecast:'forecast.html',events:'events.html'};
      const url=new URL(paths[current.navigate.page],location.href);
      for (const [key,value] of Object.entries(current.navigate.query)) if (value!=null) url.searchParams.set(key==='team_id'?'team':key,value);
      location.assign(url);
    }
  }
  function drawChart() {
    const rendered=view.render(current,rows,metrics,metadata);
    $('rowCount').textContent=' · '+rows.length+' 条';
    $('brushToggle').setAttribute('aria-pressed',String(view.brushOn));
    api('/api/sessions/'+current.id+'/feedback',{expected_revision:current.revision,chart_id:current.chart.id,rendered,error:null}).catch(()=>{});
  }
  async function command(plan) {
    if(busy||!current)return;
    lock(true);$('serviceError').hidden=true;
    try { const result=await api('/api/sessions/'+current.id+'/commands',{expected_revision:current.revision,plan});render(result);if(result.reply)message('assistant',result.reply); }
    catch(e){error(e);}finally{lock(false);}
  }
  async function submit(text) {
    text=text.trim();if(!text||busy||!current)return;
    lock(true);$('serviceError').hidden=true;message('user',text);$('analysisPrompt').value='';
    try { const result=await api('/api/sessions/'+current.id+'/turns',{text,expected_revision:current.revision});render(result);message('assistant',result.reply); }
    catch(e){error(e);}finally{lock(false);$('analysisPrompt').focus();}
  }
  async function init(fresh=false) {
    lock(true);$('serviceError').hidden=true;$('retryService').hidden=true;
    try {
      const [health,catalog]=await Promise.all([api('/api/health'),api('/api/catalog')]);
      $('serviceMode').textContent=health.agent.configured?'千问 Agent':'本地规则模式';
      $('analysisSeason').replaceChildren(...catalog.seasons.map(y=>new Option((y-1)+'–'+String(y).slice(-2),y)));
      for(const id of ['axisX','axisY']) $(id).replaceChildren(...Object.entries(catalog.metrics).map(([key,value])=>new Option(value.label,key)));
      let sessionId=!fresh?parameters.get('session'):null;
      if(!sessionId&&!fresh)try{sessionId=localStorage.getItem('court-atlas-analysis-session');}catch{}
      let result;
      if(sessionId) {
        // Invalid/deleted session is explicit; the retry button can create a new one.
        result=await api('/api/sessions/'+encodeURIComponent(sessionId));
      } else result=await api('/api/sessions',{season:Number(parameters.get('season'))||catalog.seasons[0],stage:parameters.get('stage')||'regular_season'});
      render(result);$('messages').replaceChildren();
      message('assistant',health.agent.configured?'可以开始提问，或继续调整当前视图。':'当前使用本地规则，真实数据库和图表工具已连接。可以先查看全联盟 On-Off，再高亮哈登；配置 API 后启用千问理解。');
      if(window.CourtSpeech)speech=new CourtSpeech({onText:text=>submit(text),onStatus:text=>{$('inputStatus').textContent=text;},onActive:active=>$('analysisMic').setAttribute('aria-pressed',String(active)),onError:message=>error(new Error(message))});
    }catch(e){error(e);$('retryService').hidden=false;$('serviceMode').textContent='服务未连接';}finally{lock(false);}
  }
  $('analysisForm').onsubmit=e=>{e.preventDefault();submit($('analysisPrompt').value);};
  $('analysisPrompt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit(e.target.value);}};
  document.querySelectorAll('[data-prompt]').forEach(b=>b.onclick=()=>submit(b.dataset.prompt));
  $('newAnalysis').onclick=()=>init(true);$('retryService').onclick=()=>init(true);
  $('undoAnalysis').onclick=()=>command({action:'undo'});$('clearSelection').onclick=()=>command({action:'clear'});
  $('brushToggle').onclick=()=>{view.brush(!view.brushOn);$('brushToggle').setAttribute('aria-pressed',String(view.brushOn));};
  for(const id of ['chartType','axisX','axisY'])$(id).onchange=()=>command({action:'create',chart_type:$('chartType').value,x:$('axisX').value,y:$('axisY').value,query:current.query});
  for(const id of ['analysisSeason','analysisStage'])$(id).onchange=()=>command({action:'create',chart_type:current.chart?.type||'scatter',x:current.chart?.x||'minutes_per_game',y:current.chart?.y||'onoff',query:{...current.query,season:Number($('analysisSeason').value),seasons:null,all_seasons:false,stage:$('analysisStage').value}});
  $('analysisMic').onclick=()=>speech?.toggle();
  $('analysisRows').closest('details').addEventListener('toggle',event=>{if(event.target.open)view.renderTable();});
  window.addEventListener('pagehide',()=>speech?.cleanup());
  init();
})();
