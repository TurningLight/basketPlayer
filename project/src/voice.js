'use strict';
(() => {
  const $=id=>document.getElementById(id),button=$('demoButton'),panel=$('voiceResult');
  const params=new URLSearchParams(location.search);
  let current=null,sessionRequest=null,busy=false,lastText='',tableMode=false,visiblePage=false;
  let phase='idle',lastReply='',leaving=false;
  const view=new CourtAnalysisView({element:$('voiceChart'),tableBody:$('voiceRows'),
    onSelect:ids=>command({action:'select',record_ids:ids}),onHighlight:id=>command({action:'highlight',entity_query:id})});
  async function api(path,body) {
    const response=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    let result;
    try {result=await response.json();}catch{throw new Error('分析服务未返回有效结果，请确认后端正在运行后重试。');}
    if(!response.ok){const error=new Error(typeof result.detail==='string'?result.detail:'分析请求失败，请重试。');error.status=response.status;throw error;}
    return result;
  }
  function announce(text) {$('voiceStatus').textContent=text;}
  function updateControls() {
    const recording=phase==='listening',locked=busy||phase==='starting'||phase==='finishing';
    button.disabled=locked;button.setAttribute('aria-pressed',String(recording));
    button.setAttribute('aria-label',recording?'结束录音并生成页面':locked?'正在处理语音请求':'开始语音输入');
    button.title=recording?'点击结束录音':locked?'正在处理…':'点击开始录音';
    for(const id of ['voiceBrush','voiceUndo','voiceTable'])$(id).disabled=locked||!current?.chart||visiblePage;
    if(!locked&&current?.chart&&!visiblePage){$('voiceBrush').disabled=current.chart.type!=='scatter'||tableMode;$('voiceUndo').disabled=!current.undo_stack.length;}
    document.body.dataset.state=recording?'listening':locked?'processing':'idle';
    document.dispatchEvent(new CustomEvent('voice-preview-state',{detail:document.body.dataset.state}));
  }
  function dock() {document.body.dataset.layout='workspace';panel.inert=false;}
  function loading(value) {
    $('resultLoading').hidden=!value;panel.setAttribute('aria-busy',String(value));
    $('resultContent').inert=value;$('voicePage').inert=value;
  }
  function begin() {dock();loading(true);$('voiceNotice').hidden=true;updateControls();}
  function showError(error,retry=false) {
    loading(false);busy=false;phase='idle';
    $('voiceError').textContent=error.message||String(error);$('voiceNotice').hidden=false;$('retryVoice').hidden=!retry;
    if(!current?.chart&&!visiblePage&&document.body.dataset.layout==='workspace') {
      $('resultMessage').textContent='请再次点击麦克风说出你想查看的数据。';$('resultMessage').hidden=false;
    }
    announce(error.message||String(error));updateControls();
  }
  function remember() {
    const url=new URL(location.href);url.searchParams.set('session',current.id);history.replaceState(null,'',url);
  }
  async function ensureSession() {
    if(current)return current;
    if(!sessionRequest)sessionRequest=(async()=>{
      const existing=params.get('session');
      const result=existing?await api('/api/sessions/'+encodeURIComponent(existing)):await api('/api/sessions',{season:Number(params.get('season'))||null,stage:params.get('stage')||'regular_season'});
      current=result.state;remember();
      return current;
    })().finally(()=>{sessionRequest=null;});
    return sessionRequest;
  }
  function mode(renderTable=true) {
    const table=tableMode||(current?.chart?.type==='table'&&!current.chart.panels?.length);
    $('voiceChart').hidden=table;$('voiceTableWrap').hidden=!table;
    $('voiceTable').setAttribute('aria-pressed',String(table));
    if(table){view.brush(false);if(renderTable)view.renderTable();}
    $('voiceBrush').setAttribute('aria-pressed',String(view.brushOn));
    if(!table)view.resize();
  }
  async function render(result) {
    current=result.state;remember();lastReply=result.reply||lastReply;
    const navigation=current.navigate;
    if(navigation) {
      const paths={standings:'my-team.html',players:'players.html',player:'player.html',forecast:'forecast.html',events:'events.html'};
      const path=paths[navigation.page];if(!path)throw new Error('执行器返回了不支持的页面。');
      const url=new URL(path,location.href);
      for(const [key,value] of Object.entries(navigation.query))if(value!=null)url.searchParams.set(key==='team_id'?'team':key,value);
      $('resultContent').hidden=true;$('resultMessage').hidden=true;$('voicePage').hidden=false;
      visiblePage=true;
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{frame.onload=null;reject(new Error('页面加载较慢，请重试。'));},15000),frame=$('voicePage');
        frame.onload=()=>{clearTimeout(timer);frame.onload=null;resolve();};frame.src=url.href;
      });
      panel.classList.add('has-view');return;
    }
    visiblePage=false;$('voicePage').hidden=true;
    if(!current.chart) {
      $('resultContent').hidden=true;$('resultMessage').hidden=false;
      $('resultMessage').textContent=result.reply||'请说出想查看的球员数据，例如全联盟 On-Off。';return;
    }
    $('resultMessage').hidden=true;$('resultContent').hidden=false;panel.classList.add('has-view');
    $('resultTitle').textContent=current.chart.title;
    const stage={regular_season:'常规赛',playoffs:'季后赛',play_in:'附加赛'}[current.query.stage]||'';
    $('resultMeta').textContent=(result.metadata?.dataset_label||stage)+' · '+result.rows.length+' 条记录'+(current.query.limit?' · 按要求前'+current.query.limit+'条':'');
    $('voiceExport').href='/api/sessions/'+current.id+'/export.csv';
    mode(false);
    const rendered=view.render(current,result.rows,result.metrics,result.metadata);
    $('resultReply').textContent=lastReply;
    const isOnOff=[current.chart.x,current.chart.y,...(current.chart.metrics||[])].includes('onoff');
    const estimates=result.rows.filter(row=>row.onoff_source==='estimated').length,missing=result.rows.filter(row=>row.onoff==null).length;
    $('resultCoverage').textContent=isOnOff?'On-Off：在场与离场每百回合净胜分差；估算 '+estimates+' 条，缺失 '+missing+' 条；不跨队平均。':(result.metadata?.dataset?.startsWith('forecast')?'预测值来自已保存模型快照，非实际赛果。': '数据来自本地历史快照；缺失值不补零。')+(current.query.grain==='player_total'?' 交易球员基础总量合并后重算场均/比率，高级影响力不跨队平均。':'');
    // Rendering feedback is saved in the background and never delays the next recording.
    api('/api/sessions/'+current.id+'/feedback',{expected_revision:current.revision,chart_id:current.chart.id,rendered,error:null}).catch(()=>{});
    announce(lastReply||'页面已生成，可以继续说出调整要求。');
  }
  async function recover(error) {
    if(error.status===409&&current){await render(await api('/api/sessions/'+current.id));throw new Error('页面版本已同步，请重新说出这次调整要求。');}
    throw error;
  }
  async function submit(text) {
    text=text.trim();if(!text||busy||leaving)return;
    lastText=text;busy=true;begin();
    try {
      const state=await ensureSession();
      const result=await api('/api/sessions/'+state.id+'/turns',{text,expected_revision:state.revision});
      await render(result);loading(false);
    } catch(error) {try{await recover(error);}catch(e){showError(e,true);}}
    finally {busy=false;phase='idle';updateControls();}
  }
  async function command(plan) {
    if(busy||phase!=='idle'||!current)return;
    busy=true;loading(true);$('voiceNotice').hidden=true;updateControls();
    try {await render(await api('/api/sessions/'+current.id+'/commands',{expected_revision:current.revision,plan}));loading(false);}
    catch(error) {try{await recover(error);}catch(e){showError(e);}}
    finally{busy=false;updateControls();}
  }
  const speech=new CourtSpeech({
    onPhase:value=>{phase=value;updateControls();},
    onActive:active=>{if(active){$('voiceNotice').hidden=true;loading(false);}},
    onStatus:announce,
    onFinish:begin,
    onText:submit,
    onError:message=>showError(new Error(message))
  });
  speech.prepare().catch(()=>{});
  button.onclick=()=>{
    if(busy)return;
    if(!speech.active&&!speech.starting&&!speech.finishing) {
      $('voiceNotice').hidden=true;
      ensureSession().catch(()=>{}); // overlaps microphone permission and the streaming handshake
    }
    speech.toggle();
  };
  $('retryVoice').onclick=async()=>{
    if(busy||!lastText)return;
    $('voiceNotice').hidden=true;
    // Reload the committed revision before retrying an interrupted response.
    if(current)try {
      const result=await api('/api/sessions/'+current.id);
      if(result.state.revision>current.revision){await render(result);loading(false);updateControls();return;}
    }catch{}
    submit(lastText);
  };
  $('voiceBrush').onclick=()=>{view.brush(!view.brushOn);$('voiceBrush').setAttribute('aria-pressed',String(view.brushOn));};
  $('voiceUndo').onclick=()=>command({action:'undo'});
  $('voiceTable').onclick=()=>{tableMode=!tableMode;mode();updateControls();};
  function measureDock() {
    const width=$('voiceOrb').offsetWidth,center=innerWidth*(innerWidth<=1100?.145:.16),scale=Math.min(.76,innerWidth*.29/width);
    document.body.style.setProperty('--dock-shift',(center-innerWidth/2)+'px');
    document.body.style.setProperty('--dock-scale',String(scale));
    document.body.style.setProperty('--mic-compensation',String(Math.max(1,56/(74*scale))));
  }
  measureDock();window.addEventListener('resize',measureDock);
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&speech.active)speech.finish();});
  window.addEventListener('pagehide',()=>{leaving=true;speech.cleanup();});
  window.addEventListener('pageshow',()=>{leaving=false;});
  if(params.get('session')) {
    busy=true;begin();
    api('/api/sessions/'+encodeURIComponent(params.get('session'))).then(render).then(()=>loading(false)).catch(error=>showError(error)).finally(()=>{busy=false;updateControls();});
  }
  updateControls();
})();
