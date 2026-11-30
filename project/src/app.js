"use strict";

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const era = y => (y - 1) + '–' + String(y).slice(2);
const stageNames = {regular_season:'常规赛',playoffs:'季后赛',play_in:'附加赛'};
const beijingTickets = [60,180,280,380,580,780,1080,1280];
const prefixes = {regular_season:'002',playoffs:'004',play_in:'005'};
const world = new Image();
let league = 'NBA', year = 2027, season, selected, zoom = false;
let chosenGame = null, selectedPerson = null, stopAnimation = null, revision = 0, playerRevision = 0;
const bundles = new Map();
const scriptQueues = new Map();

function loadBundle(name, key) {
  if (!bundles.has(name)) {
    const ahead = scriptQueues.get(key) || Promise.resolve();
    const value = ahead.catch(() => {}).then(() => new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'data/' + name + '.js';
      script.onload = () => {
        const data = window[key];
        delete window[key];
        script.remove();
        resolve(data);
      };
      script.onerror = () => {
        script.remove();
        bundles.delete(name);
        reject(new Error(name));
      };
      document.head.append(script);
    }));
    bundles.set(name, value);
    scriptQueues.set(key, value);
  }
  return bundles.get(name);
}

function info(team) {
  const venue = catalog.clubs[league][team];
  const seasonName = season.teams[team]?.[0] || venue?.[0] || team;
  const historic = {
    '1610612751': year <= 2012 ? ['纽瓦克',-74.171,40.733] : null,
    '1610612744': year <= 2019 ? ['奥克兰',-122.203,37.750] : null,
    '1610612758': year <= 2016 ? ['萨克拉门托',-121.519,38.649] : null,
    '1610612765': year <= 2017 ? ['奥本山',-83.246,42.697] : null,
    '1610612746': year < 2025 ? ['洛杉矶',-118.267,34.043] : null,
    '29139': year <= 2016 ? ['佛山',113.122,23.025] : null,
    '29131': year <= 2015 ? ['东莞',113.762,23.022] : null,
    '29136': year === 2015 ? ['重庆',106.551,29.563] : null
  }[team];
  const name = league === 'NBA' && venue && !historic && !['1610612740','1610612766'].includes(team) ?
    venue[0] : seasonName;
  return {id:team,name,city:historic?.[0] || venue?.[1],lon:historic?.[1] ?? venue?.[3],
    lat:historic?.[2] ?? venue?.[4],badge:venue?.[5]};
}

function extent() {
  const here = info(selected);
  if (zoom && here.lon != null) return [here.lon-6,here.lat-3.2,here.lon+6,here.lat+3.2];
  return league==='NBA'?[-129,23,-64,51]:[70,2,138,55.5];
}
function position(lon,lat,b){
  return [(lon-b[0])/(b[2]-b[0]),(b[3]-lat)/(b[3]-b[1])];
}
function drawMap(){
  const canvas=$('map'), w=canvas.clientWidth,h=canvas.clientHeight;
  if(!selected || !w || !h || !world.naturalWidth) return;
  const scale=window.devicePixelRatio||1;
  canvas.width=Math.round(w*scale); canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext('2d');ctx.scale(scale,scale);
  function crop(bounds,x,y,width,height){
    ctx.save(); ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
    const dx=width/(bounds[2]-bounds[0]),dy=height/(bounds[3]-bounds[1]);
    for(const offset of [-360,0,360]){
      ctx.drawImage(world,x+(-180+offset-bounds[0])*dx,y+(bounds[3]-90)*dy,360*dx,180*dy);
    }
    ctx.fillStyle='rgba(8,12,21,.16)';ctx.fillRect(x,y,width,height);
    ctx.restore();
  }
  const b=extent();crop(b,0,0,w,h);
  if(league==='NBA'){
    ctx.beginPath();
    canadaBorder.forEach(([lon,lat],i)=>{const [x,y]=position(lon,lat,b); if(i===0)ctx.moveTo(x*w,y*h);else ctx.lineTo(x*w,y*h)});
    ctx.strokeStyle='rgba(255,239,205,.86)';ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.stroke();ctx.setLineDash([]);
    if(!zoom){
      const iw=Math.min(95,w*.125),ih=iw*.57;
      [[[-190,50,-129,73],'阿拉斯加'],[[-180,18,-154,30],'夏威夷']].forEach(([bounds,label],i)=>{
        const x=7+(iw+4)*i,y=h-ih-6;crop(bounds,x,y,iw,ih);
        ctx.strokeStyle='#b7b2a6';ctx.strokeRect(x,y,iw,ih);ctx.fillStyle='#17171fe0';ctx.fillRect(x,y+ih-15,iw,15);
        ctx.fillStyle='white';ctx.font='10px sans-serif';ctx.fillText(label,x+3,y+ih-4);
      });
    }
  }
}

function pinMarkup(name, badge) {
  return badge ? '<img alt="" src="assets/'+esc(badge)+'">' : esc(name.slice(0,2));
}

function paintPins() {
  if (!season || !selected) return;
  const wrap=$('pins');
  wrap.replaceChildren();
  const width=wrap.clientWidth, height=wrap.clientHeight;
  const groups=[];
  for (const team of Object.keys(season.teams).map(info)) {
    if (team.lon == null) continue;
    const [x,y]=position(team.lon,team.lat,extent());
    if (x<0||y<0||x>1||y>1) continue;
    const nearby=groups.find(group=>Math.hypot((group.x-x)*width,(group.y-y)*height)<31);
    if (nearby) nearby.teams.push(team);
    else groups.push({x,y,teams:[team]});
  }
  for (const group of groups) {
    const team=group.teams.find(t=>t.id===selected) || group.teams[0];
    const button=document.createElement('button');
    button.className='pin';
    button.style.left=100*group.x+'%';
    button.style.top=100*group.y+'%';
    button.dataset.city=team.city;
    button.setAttribute('aria-pressed',String(group.teams.some(t=>t.id===selected)));
    button.innerHTML=pinMarkup(team.name,team.badge);
    if (group.teams.length>1) {
      button.classList.add('cluster');
      button.innerHTML+= '<span>'+group.teams.length+'</span>';
      button.title=group.teams.map(t=>t.name).join('、');
      button.setAttribute('aria-label','选择附近的 '+group.teams.length+' 支球队');
      button.onclick=()=>openCluster(group.teams);
    } else {
      button.setAttribute('aria-label',team.name+' · '+team.city);
      button.onclick=()=>chooseTeam(team.id, false);
    }
    wrap.append(button);
  }
}

function openCluster(teams) {
  const menu=document.createElement('div');
  menu.className='cluster-options';
  $('geo').querySelector('.cluster-options')?.remove();
  for (const team of teams) {
    const button=document.createElement('button');
    button.textContent=team.name+' · '+team.city;
    button.onclick=()=>chooseTeam(team.id,false);
    menu.append(button);
  }
  $('geo').append(menu);
  menu.firstChild.focus();
}

function clearProfile() {
  playerRevision++;
  stopAnimation?.();
  stopAnimation=null;
  $('profile').hidden=true;
  $('player').replaceChildren();
}

function chooseTeam(team, national = true) {
  selected=team;
  selectedPerson=null;
  if (national) zoom=false;
  $('geo').querySelector('.cluster-options')?.remove();
  $('team').value=team;
  const t=info(team);
  $('detail').innerHTML='<div class="ident">'+(t.badge?pinMarkup(t.name,t.badge):'')+
    '<div><small>'+esc(t.city || '球队档案')+'</small><h3>'+esc(t.name)+'</h3></div></div>'+
    '<p class="stage-label">'+era(year)+' · '+esc(season.teams[team][0])+'</p><div class="actions"><a href="#matches">查赛程</a><a href="#rotation">看阵容</a></div>';
  paintPins();
  drawMap();
  refreshTeamData();
  $('pastRecords').replaceChildren();
  if ($('teamHistory').open) renderPastRecords();
}

async function renderPastRecords() {
  const context = {league, selected, year};
  $('pastRecords').textContent='正在读取历史战绩…';
  try {
    const history=await loadBundle(league+'-history','teamHistory');
    if (context.league!==league || context.selected!==selected || context.year!==year) return;
    const rows=[...(history[selected] || [])].reverse();
    $('pastRecords').innerHTML='<table><thead><tr><th>赛季</th><th>该季队名</th><th>胜</th><th>负</th><th>胜率</th></tr></thead><tbody>'+
      rows.map(([seasonYear,name,wins,losses])=>'<tr><td><button data-year="'+seasonYear+'">'+era(seasonYear)+'</button></td><td>'+esc(name)+'</td><td>'+
        formatted(wins)+'</td><td>'+formatted(losses)+'</td><td>'+ratio(wins,wins+losses)+'</td></tr>').join('')+'</tbody></table>';
  } catch {
    if (context.league===league && context.selected===selected && context.year===year) $('pastRecords').textContent='历史战绩加载失败。';
  }
}

async function chooseSeason(value, preferred) {
  const expected=++revision;
  const wantedLeague=league;
  year=value;
  clearProfile();
  $('team').disabled=true;
  $('detail').textContent='正在载入赛季数据…';
  try {
    const data=await loadBundle(wantedLeague+'-'+value,'seasonData');
    if (revision!==expected) return;
    season=data;
    const defaultTeam=league==='NBA'?'1610612761':'29115';
    const entries=Object.keys(season.teams).map(info).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
    $('team').replaceChildren(...entries.map(t=>new Option(t.name+' · '+(t.city||''),t.id)));
    $('season').value=String(year);
    $('team').disabled=false;
    $('budgetRow').hidden=league!=='CBA';
    $('budget').value='';
    $('from').value='';
    $('to').value='';
    $('stage').querySelector('[value=play_in]').hidden=!(season.games.some(g=>g[1]==='play_in'));
    if ($('stage').selectedOptions[0].hidden) $('stage').value='regular_season';
    chooseTeam(preferred in season.teams ? preferred : defaultTeam);
  } catch(error) {
    if (revision===expected) $('detail').textContent='赛季数据加载失败，请重新选择赛季。';
    console.error(error);
  }
}

function setLeague(value) {
  league=value;
  document.querySelectorAll('[data-league]').forEach(button =>
    button.setAttribute('aria-pressed',String(button.dataset.league===value)));
  chooseSeason(year,null);
}

function stage() {return $('stage').value}
function teamGames(team = selected) {
  return season.games.filter(game=>game[1]===stage() && (game[4]===team || game[5]===team));
}

const number = value => Number(value).toLocaleString('zh-CN');
const average = (value, gp) => value==null||!gp?'—':(value/gp).toFixed(1);
const formatted = value => value == null ? '—' : String(value);
const ratio = (value, divisor) => divisor ? (100*value/divisor).toFixed(1)+'%' : '—';
const signed = value => (value>0?'+':'')+value;

function refreshTeamData() {
  renderGames();
  renderRoster();
}

function hasBeijingTickets(game) {
  return league==='CBA' && game[2]==='2025-02-27' && game[4]==='29115' && game[5]==='29125';
}

function renderGames() {
  const games=teamGames();
  const side=$('home').value;
  const from=$('from').value, to=$('to').value;
  const result=games.filter(g=>{
    const role=g[11]?'neutral':g[4]===selected?'home':'away';
    return (!side||side===role) && (!from||g[2]>=from) && (!to||g[2]<=to);
  });
  const tallied=games.filter(g=>g[10]==='final' && g[6]!=null && g[7]!=null);
  const wins=tallied.filter(g=>g[4]===selected?g[6]>g[7]:g[7]>g[6]).length;
  const record=season.records?.[stage()]?.[selected] || [wins,tallied.length-wins];
  $('record').textContent=info(selected).name+' · '+stageNames[stage()]+' · '+record[0]+' 胜 '+record[1]+' 负';
  const nodes=result.map(g=>{
    const button=document.createElement('button');
    const opp=info(g[4]===selected?g[5]:g[4]).name;
    const score=g[6]==null?'待赛':g[6]+' : '+g[7];
    button.textContent=g[2]+' · '+(g[11]?'中立':g[4]===selected?'主场':'客场')+' · '+opp+' · '+score;
    const budget=$('budget').value;
    if (league==='CBA' && budget!=='') {
      button.textContent+=' · '+(hasBeijingTickets(g)
        ? (Number(budget)>=beijingTickets[0]?'预算内有参考票档':'参考票档超预算')
        : '票价待确认');
    }
    button.dataset.game=g[0];
    button.onclick=()=>renderGame(g);
    return button;
  });
  $('games').replaceChildren(...nodes);
  if (!nodes.length) $('games').textContent='该筛选范围内暂无比赛。';
  const choice=result.find(g=>g[0]===chosenGame?.[0]) || result.find(g=>g[10]==='scheduled') || result.at(-1);
  renderGame(choice);
}

function dateTime(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'})
    .format(new Date(iso))+' · 北京时间';
}

function renderGame(game) {
  chosenGame=game;
  $('games').querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.game===game?.[0])));
  const box=$('game');
  if (!game) {
    box.textContent='选择一场比赛查看详情。';
    return;
  }
  const [, , date,tip,home,away,hp,ap,venue,city]=game;
  const time=tip?dateTime(tip):date;
  const matchup=info(home).name+' vs '+info(away).name;
  const previous=season.games.filter(g=>g[2]<date && g[10]==='final' && (g[4]===selected || g[5]===selected)).at(-1);
  const rest=previous ? (Date.parse(date)-Date.parse(previous[2]))/86400000-1 : null;
  const duels=season.games.filter(g=>g[2]<date && g[10]==='final' &&
    ((g[4]===home&&g[5]===away)||(g[5]===home&&g[4]===away))).slice(-4).reverse();
  const beijing=hasBeijingTickets(game);
  const limit=$('budget').value;
  const prices=beijingTickets.filter(price=>limit==='' || price<=Number(limit));
  const source=league==='NBA'?'https://www.nba.com/game/'+encodeURIComponent(game[0]):
    beijing?'https://www.beijing.gov.cn/fwcj/calendar/tyss/6795da7077c3933bd7524cf6.html':'https://www.cbaleague.com/';
  box.innerHTML='<h3>'+esc(matchup)+'</h3><p class="stage-label">'+esc(time)+'</p>'+
    (hp==null?'':'<p class="game-score">'+hp+' : '+ap+'</p>')+
    (venue?'<p>'+esc(venue)+(city?' · '+esc(city):'')+'</p>':'')+
    (rest!=null?'<p class="stage-label">'+esc(info(selected).name)+'赛前完整休息日 '+rest+' 天</p>':'')+
    (duels.length?'<h3 class="slab">本赛季此前交手</h3><ul>'+duels.map(g=>'<li>'+g[2]+' · '+esc(info(g[4]).name)+' '+g[6]+' : '+g[7]+' '+esc(info(g[5]).name)+'</li>').join('')+'</ul>':'')+
    (beijing?'<p class="price">'+
      (limit===''?'历史参考票档':'预算内历史参考票档')+' · '+
      (prices.length ? prices.map(number).join(' / ')+' 元' : '无符合预算的票档')+'</p>':'')+
    '<div class="actions"><a href="'+source+'" target="_blank" rel="noreferrer">赛事'+(beijing?'与票价':'来源')+' ↗</a>'+
    (venue==='Chase Center'?'<a href="https://www.chasecenter.com/plan-your-visit/transportation/venue-maps/" target="_blank" rel="noreferrer">场馆与 3D 座位 ↗</a>':'')+
    '<a href="#rotation">赛季轮换阵容 ↓</a></div>';
  if (venue && footprints[venue]) mountVenue(box,venue);
}

function rosterRows() {return season.roster[stage()]?.[selected] || []}
function renderRoster() {
  selectedPerson=null;
  clearProfile();
  const rows=rosterRows();
  $('person').replaceChildren(new Option('选择球员',''),...rows.map(row=>new Option(row[1],row[0])));
  $('person').disabled=!rows.length;
  const box=$('roster');
  if (!rows.length) {
    box.textContent='该球队在所选赛段暂无出场记录。';
    return;
  }
  box.innerHTML='<p class="stage-label">'+rows.length+' 名有出场记录的球员 · 按总上场时间排列</p>'+
    '<table><thead><tr><th>球员</th><th>出场</th><th>总分钟</th><th>场均分</th><th>篮板</th><th>助攻</th></tr></thead><tbody>'+
    rows.map(r=>'<tr><td><button data-person="'+r[0]+'">'+esc(r[1])+'</button></td><td>'+r[2]+'</td><td>'+number(r[3])+'</td><td>'+
      average(r[4],r[2])+'</td><td>'+average(r[5],r[2])+'</td><td>'+average(r[6],r[2])+'</td></tr>').join('')+'</tbody></table>';
}

function metric(label,value,detail) {
  return '<div class="metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
}

function renderCbaZones(panel, zones) {
  const entries=Object.entries(zones);
  const bars=entries.map(([label,[made,attempts]])=>{
    const percent=100*made/attempts;
    return '<div><p>'+esc(label)+' · '+made+' / '+attempts+' · '+percent.toFixed(1)+'%</p>'+
      '<progress value="0" max="100" data-value="'+percent+'" aria-label="'+esc(label+'命中率')+'"></progress></div>';
  }).join('');
  panel.innerHTML='<div class="box zone-play">'+bars+
    '<button type="button">暂停</button><p class="caption">CBA 官方分区汇总 · 每区显示命中 / 出手及命中率</p></div>';
  const children=[...panel.querySelectorAll('progress')];
  const button=panel.querySelector('button');
  let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame=0, previous=null, elapsed=0;
  function paint(value) {
    children.forEach(bar=>{bar.value=Number(bar.dataset.value)*value});
  }
  function tick(now) {
    if (!panel.isConnected) return;
    if (previous!==null) elapsed=(elapsed+now-previous)%9600;
    previous=now;
    paint(Math.min(1,elapsed/2400));
    if (playing) frame=requestAnimationFrame(tick);
  }
  button.textContent=playing?'暂停':'播放';
  button.onclick=()=>{
    playing=!playing;
    button.textContent=playing?'暂停':'播放';
    previous=null;
    if (playing) frame=requestAnimationFrame(tick);
    else cancelAnimationFrame(frame);
  };
  if (playing) frame=requestAnimationFrame(tick);
  else paint(1);
  return ()=>cancelAnimationFrame(frame);
}

async function showPlayer(id) {
  const row=rosterRows().find(candidate=>candidate[0]===id);
  if (!row) return;
  clearProfile();
  selectedPerson=id;
  const expectation=playerRevision;
  const context={league,year,stage:stage(),selected};
  const [pid,name,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extra]=row;
  const t=info(selected);
  const player=$('player');
  const candidates=[
    ['On-Off',extra.onoff,'场上与场下每百回合净效率差'],
    ['BPM',extra.bpm,'每百回合影响力估计'],
    ['OBPM',extra.obpm,'进攻 BPM'],
    ['DBPM',extra.dbpm,'防守 BPM']
  ].filter(([,v])=>v!=null);
  const measures=[
    ['场均得分',pts,'分'],['场均篮板',reb,'个'],['场均助攻',ast,'次'],['上场时间',minutes,'分钟 / 场']
  ].filter(([,v])=>v!=null);
  const impact=candidates.map(([label,v,desc])=>metric(label,signed(v),desc)).join('');
  const photo=context.league==='NBA'?'<img loading="lazy" src="https://cdn.nba.com/headshots/nba/latest/1040x760/'+pid+'.png" alt="" title="球员档案照片" onerror="this.remove()">':'';
  player.innerHTML='<div class="hero '+(league==='CBA'?'cba':'')+'">'+photo+
    '<p class="tag">'+esc(t.name)+'</p><div class="en">'+esc(name)+'</div>'+
    '<p class="scope">'+era(year)+' '+stageNames[stage()]+' · 出场 '+gp+' 场</p></div>'+
    '<section class="slab"><h3>赛季总览</h3><div class="metrics">'+
    measures.map(([label,value,unit])=>metric(label,average(value,gp),unit)).join('')+
    (fga>0?metric('投篮命中率',ratio(fgm,fga),fgm+' / '+fga):'')+
    (fta>0?metric('罚球命中率',ratio(ftm,fta),ftm+' / '+fta):'')+
    '</div></section>'+(impact?'<section class="slab"><h3>球员影响力</h3><div class="metrics">'+impact+
    '</div><p class="caption">数据源 · <a href="https://www.basketball-reference.com/leagues/NBA_'+year+'_advanced.html">Basketball-Reference 高阶统计</a> · <a href="https://dunksandthrees.com/epm/actual">Actual EPM 发布方</a></p></section>':'')+
    '<section class="slab" id="shooting" hidden><h3>投篮热区</h3><div id="shotVisual"></div></section>'+
    '<section class="slab" id="career"><h3>生涯与逐季</h3><div id="history" class="box scroll">正在载入生涯数据…</div></section>';
  $('person').value=pid;
  $('profile').hidden=false;
  document.getElementById('profile').scrollIntoView();
  if (league==='CBA' && Object.keys(extra.zones || {}).length) {
    $('shooting').hidden=false;
    stopAnimation=renderCbaZones($('shotVisual'),extra.zones);
  }
  if (league==='NBA' && fga>0) {
    loadBundle('shots-'+year,'seasonShots').then(shots=>{
      if (expectation!==playerRevision) return;
      const encoded=shots[prefixes[context.stage]+'/'+context.selected+'/'+pid];
      if (!encoded) return;
      $('shooting').hidden=false;
      const panel=$('shotVisual');
      panel.innerHTML='<div class="shot-stage"><canvas width="860" height="520" aria-label="从实际出手点到篮筐的投篮分布动画"></canvas>'+
        '<div class="shot-controls"><button data-play>暂停</button><label>出手 <select aria-label="出手类型"><option value="all">全部</option><option value="three">三分</option><option value="two">两分</option></select></label>'+
        '<progress max="1" value="0" aria-label="播放进度"></progress><output aria-label="累计命中与出手"></output></div></div>'+
        '<p class="caption">浅金为命中，浅蓝为未中。累计命中 / 出手按逐次记录计算。球场绘制进攻半场，发光弧线为示意。<a href="https://github.com/llimllib/nba_data/blob/main/docs/DATA_DICTIONARY.md">逐次投篮来源</a></p>';
      stopAnimation=mountShotAnimation(panel,encoded);
    }).catch(console.error);
  }
  try {
    const history=await loadBundle(context.league+'-career','careerData');
    if (expectation===playerRevision) renderHistory((history[pid] || []),context);
  } catch {
    if (expectation===playerRevision) $('history').textContent='生涯数据加载失败。';
  }
}

function renderHistory(rows, context) {
  const entries=rows.filter(r=>r[1]===context.stage).sort((a,b)=>b[0]-a[0]);
  const combined=entries.reduce((sum,row)=>[sum[0]+row[3],sum[1]+(row[5]||0),sum[2]+(row[6]||0),sum[3]+(row[7]||0)],[0,0,0,0]);
  const labels=['总出场','总得分','总篮板','总助攻'];
  const span='2010–11 起 · '+stageNames[context.stage];
  $('history').innerHTML='<div class="metrics">'+combined.map((n,i)=>metric(labels[i],number(n),span)).join('')+'</div>'+
    '<table><thead><tr><th>赛季</th><th>球队</th><th>出场</th><th>场均分</th><th>篮板</th><th>助攻</th></tr></thead><tbody>'+
    entries.map(([y,s,team,gp,min,pts,reb,ast])=>'<tr><td>'+era(y)+'</td><td>'+esc(catalog.clubs[league][team]?.[0] || team)+'</td><td>'+gp+'</td><td>'+
      average(pts,gp)+'</td><td>'+average(reb,gp)+'</td><td>'+average(ast,gp)+'</td></tr>').join('')+'</tbody></table>';
}

$('season').replaceChildren(...Object.keys(catalog.coverage.NBA).reverse().map(y=>new Option(era(Number(y)),y)));
$('teamHistory').ontoggle=()=>{if ($('teamHistory').open && selected) renderPastRecords()};
$('pastRecords').onclick=event=>{
  const button=event.target.closest('[data-year]');
  if (button) chooseSeason(Number(button.dataset.year),selected);
};
$('season').onchange=()=>chooseSeason(Number($('season').value),selected);
$('team').onchange=()=>chooseTeam($('team').value);
$('stage').onchange=()=>refreshTeamData();
for (const id of ['home','from','to','budget']) $(id).onchange=renderGames;
$('person').onchange=()=>{const id=$('person').value; if (id) showPlayer(id);else clearProfile()};
$('roster').onclick=event=>{const button=event.target.closest('[data-person]');if(button)showPlayer(button.dataset.person)};
$('near').onclick=()=>{zoom=true;paintPins();drawMap()};
$('all').onclick=()=>{zoom=false;paintPins();drawMap()};
document.querySelectorAll('[data-league]').forEach(button=>button.onclick=()=>setLeague(button.dataset.league));
world.onload=drawMap;
world.src='assets/satellite.jpg';
new ResizeObserver(()=>{drawMap();paintPins()}).observe($('geo'));
setLeague('NBA');
