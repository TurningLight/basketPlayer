'use strict';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const era = y => (y-1)+'–'+String(y).slice(2);
const stageNames = {regular_season:'常规赛',playoffs:'季后赛',play_in:'附加赛'};
const prefixes = {regular_season:'002',playoffs:'004',play_in:'005'};
const clubs = catalog.clubs.NBA;
const predictions = window.forecastData || null;
const view = document.body.dataset.page || 'standings';
const routeParams = new URLSearchParams(location.search);
const pageFiles = {standings:'my-team.html',events:'events.html',players:'players.html',player:'player.html',forecast:'forecast.html'};
let routeStage = Object.hasOwn(stageNames,routeParams.get('stage')) ? routeParams.get('stage') : 'regular_season';
let rememberedPlayer = null;
const currentYear = Math.max(...Object.keys(catalog.coverage.NBA).map(Number));
const number = value => Number(value).toLocaleString('zh-CN');
const average = (value, gp) => value==null||!gp?'—':(value/gp).toFixed(1);
const formatted = value => value==null?'—':String(value);
const ratio = (value, divisor) => divisor?(100*value/divisor).toFixed(1)+'%':'—';
const signed = value => (value>0?'+':'')+value;
const onOffValue = value => Number.isFinite(value)?signed(value.toFixed(1)):'—';
const shortDate = text => text.slice(5).replace('-', '/');
const dayTime = Standings.dateValue;
const teamIds = Object.keys(clubs).sort();
const palette = ['#bb3d42','#23764d','#92264f','#ba4931','#39759b','#387d9d','#2e6fb4','#427897','#a86f0c','#bd593a','#a34a79','#ab7a08','#298a9c','#3e6b9c','#477e57','#ba4235','#ad624c','#76569c','#875396','#aa6331','#b44064','#a03d50','#b26721','#5d7e2b','#637e84','#2b859e','#be7457','#9d673b','#42879b','#725a92'];
const darkPalette = palette.map(hex=>'#'+hex.slice(1).match(/../g).map(part=>Math.round(parseInt(part,16)*.7+255*.3).toString(16).padStart(2,'0')).join(''));
const teamColor = id => darkPalette[teamIds.indexOf(id)] || '#8bc9d1';
const teamNicknames = ['老鹰','凯尔特人','骑士','鹈鹕','公牛','独行侠','掘金','勇士','火箭','快船','湖人','热火','雄鹿','森林狼','篮网','尼克斯','魔术','步行者','76人','太阳','开拓者','国王','马刺','雷霆','猛龙','爵士','灰熊','奇才','活塞','黄蜂'];
const teamShort = id => teamNicknames[teamIds.indexOf(id)] || info(id).name;
const teamLogo = (id, className='team-logo') => '<img class="'+className+'" src="assets/'+esc(clubs[id]?.[5] || id+'.svg')+'" alt="">';
const bundles = new Map(), scriptQueues = new Map();
let requestedYear=currentYear;
let year=currentYear, season=null, selected='1610612747', standings=null;
let chosenGame=null, selectedPerson=null, stopAnimation=null, revision=0, playerRevision=0;
let matchupGame=null,shotContext=null,shotRequest=0;
let chartGeometry=null, resizeFrame=0;
try { const saved=localStorage.getItem('court-atlas-favorite'); if(Object.hasOwn(clubs,saved)) selected=saved; } catch {}
if(Object.hasOwn(clubs,routeParams.get('team'))) selected=routeParams.get('team');
if(Object.hasOwn(catalog.coverage.NBA,routeParams.get('season'))) year=Number(routeParams.get('season'));
requestedYear=year;
try {rememberedPlayer=JSON.parse(localStorage.getItem('court-atlas-last-player'));} catch {}
const initialPerson=routeParams.get('player');


function info(id) {return {id,name:clubs[id]?.[0] || id,city:clubs[id]?.[1] || '',badge:clubs[id]?.[5],abbr:season?.teams[id]?.[1] || id};}
function loadBundle(name,key) {
  if (!bundles.has(name)) {
    const ahead=scriptQueues.get(key) || Promise.resolve();
    const request=ahead.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='data/'+name+'.js?v=standings-1';
      script.onload=()=>{const data=window[key];delete window[key];script.remove();resolve(data);};
      script.onerror=()=>{script.remove();bundles.delete(name);reject(new Error(name));};
      document.head.append(script);
    }));
    bundles.set(name,request);scriptQueues.set(key,request);
  }
  return bundles.get(name);
}
function clearProfile() {
  shotContext=null;shotRequest++;
  if($('shotDialog')?.open)$('shotDialog').close();
  if($('openShots'))$('openShots').disabled=true;
  playerRevision++; stopAnimation?.(); stopAnimation=null; selectedPerson=null;
  if($('profile'))$('profile').hidden=true;
  $('player')?.replaceChildren();
}
function stage(){return $('stage')?.value || routeStage;}
function teamGames(team=selected) {return season.games.filter(g=>g[1]===stage()&&(g[4]===team||g[5]===team));}
function rosterRows(){return season?.roster[stage()]?.[selected] || [];}
function forecastFor(team=selected) {
  return year===predictions?.season && standings?.asOf===predictions?.asOf ? predictions.teams[team] : null;
}
async function chooseSeason(value,preferred=selected) {
  const preferredPerson=selectedPerson || initialPerson;
  const expected=++revision;requestedYear=value;clearProfile();
  $('loadError').hidden=true;$('chart')?.setAttribute('aria-busy','true');
  try {
    const data=await loadBundle('NBA-'+value,'seasonData');
    if(expected!==revision)return;
    year=value;season=data;standings=Standings.build(data);
    if($('showForecast'))$('showForecast').disabled=!forecastFor();
    $('season').value=String(value);
    if($('from'))$('from').value='';if($('to'))$('to').value='';
    if(routeStage==='play_in'&&!data.games.some(g=>g[1]==='play_in'))routeStage='regular_season';
    if($('stage')){
      $('stage').value=routeStage;
      $('stage').querySelector('[value=play_in]').hidden=!data.games.some(g=>g[1]==='play_in');
    }
    chooseTeam(Object.hasOwn(season.teams,preferred)?preferred:'1610612747',false,preferredPerson);
    $('chart')?.setAttribute('aria-busy','false');
  } catch(error) {
    if(expected!==revision)return;
    $('loadError').hidden=false;
    $('chart')?.setAttribute('aria-busy','false');console.error(error);
  }
}
function chooseTeam(team,persist=true,person=selectedPerson || initialPerson) {
  if(!season||!Object.hasOwn(season.teams,team))return;
  const candidate=person;
  selected=team;clearProfile();
  if(persist) {try{localStorage.setItem('court-atlas-favorite',team);}catch{$('settingsStatus').textContent='当前浏览器无法保存偏好，本次选择仍已生效。';}}
  const t=info(team),s=standings.teams[team],recent=s.recent.slice(-10),wins=recent.filter(Boolean).length;
  document.documentElement.style.setProperty('--team-color',teamColor(team));
  $('favoriteSummary').innerHTML='<button id="favoriteButton" class="favorite-identity" aria-label="更换主队，目前为'+esc(t.name)+'">'+teamLogo(team)+'<span><small>我的主队</small><strong>'+esc(t.name)+'</strong></span><span class="team-abbr">'+esc(t.abbr)+'</span></button>'+
    '<div class="summary-stat"><span>当前积分</span><strong class="score-value">'+signed(s.score)+'</strong></div>'+
    '<div class="summary-stat"><span>赛季战绩</span><strong>'+s.wins+' <small>胜</small> '+s.losses+' <small>负</small></strong></div>'+
    '<div class="summary-stat"><span>联盟积分排序</span><strong>'+s.rank+' <small>/ 30</small></strong></div>'+
    '<div class="summary-recent"><span>近 '+recent.length+' 场 · '+wins+' 胜 '+(recent.length-wins)+' 负</span><div>'+recent.map(w=>'<span class="result-mark '+(w?'win':'loss')+'" title="'+(w?'胜':'负')+'">'+(w?'W':'L')+'</span>').join('')+'</div></div>';
  $('favoriteButton').onclick=openSettings;
  const rows=rosterRows();
  const saved=rememberedPlayer?.team===selected&&rememberedPlayer?.year===year&&rememberedPlayer?.stage===stage()?rememberedPlayer.id:null;
  selectedPerson=rows.find(r=>r[0]===candidate)?.[0] || rows.find(r=>r[0]===saved)?.[0] || rows[0]?.[0] || null;
  renderStandings();renderChart();renderRoster();renderForecast();renderGames();renderEvents();
  $('pastRecords')?.replaceChildren();if($('teamHistory')?.open)renderPastRecords();
  renderTeamChoices();syncContext();
  if(view==='player')configurePlayer();
}
function renderStandings() {
  if(!$('standings'))return;
  $('standings').innerHTML=standings.ranking.map(s=>'<button class="standing-row'+(s.id===selected?' selected':'')+'" data-team="'+s.id+'" aria-pressed="'+(s.id===selected)+'" style="--series:'+teamColor(s.id)+'"><span class="standing-team"><small>'+s.rank+'</small>'+teamLogo(s.id)+'<span>'+esc(teamShort(s.id))+'</span><i class="series-swatch"></i></span><span class="num">'+s.wins+' / '+s.losses+'</span><strong class="num">'+signed(s.score)+'</strong></button>').join('');
}
function renderTeamChoices() {
  const query=$('teamSearch').value.trim().toLowerCase();
  const list=teamIds.filter(id=>(info(id).name+' '+info(id).abbr+' '+season?.teams[id]?.[0]).toLowerCase().includes(query));
  $('teamChoices').innerHTML=list.length?list.map(id=>'<button class="team-choice" data-team="'+id+'" aria-pressed="'+(id===selected)+'">'+teamLogo(id)+'<span>'+esc(info(id).name)+'<small>'+esc(info(id).abbr)+'</small></span>'+(id===selected?'<span class="selected-word">主队</span>':'')+'</button>').join(''):'<p class="empty-state">没有匹配的球队，试试中文队名或英文缩写。</p>';
}
function openSettings() {if(!season)return;$('teamSearch').value='';renderTeamChoices();$('settingsDialog').showModal();$('teamSearch').focus();}

function renderChart() {
  const host=$('chart');if(!standings||!host)return;
  const width=Math.max(280,host.clientWidth),height=width<550?300:(view==='standings'?420:310);
  const left=42,right=width<550?28:60,top=27,bottom=36;
  const futureOn=view==='forecast' && !!$('showForecast')?.checked && !!forecastFor();
  document.querySelectorAll('.forecast-swatch,.band-swatch').forEach(el=>el.parentElement.hidden=!futureOn);
  const visible=$('onlyFavorite').checked?[standings.teams[selected]]:Object.values(standings.teams);
  const minTime=Math.min(...visible.map(s=>s.points[0]?.time || dayTime(standings.start)));
  const cutoff=dayTime(standings.asOf);
  const futureDates=futureOn?visible.flatMap(s=>(forecastFor(s.id)?.games || []).map(g=>dayTime(g.date))):[];
  const maxTime=Math.max(cutoff,...futureDates,minTime+86400000);
  const scores=visible.flatMap(s=>s.points.map(p=>p.score));
  if(futureOn) for(const s of visible)for(const g of forecastFor(s.id)?.games || [])scores.push(g.expectedScore,...(s.id===selected?[g.low,g.high]:[]));
  const rawMin=Math.min(0,...scores),rawMax=Math.max(0,...scores),step=Math.max(2,Math.ceil((rawMax-rawMin+4)/5/2)*2);
  const yMin=Math.floor((rawMin-1)/step)*step,yMax=Math.ceil((rawMax+1)/step)*step;
  const x=t=>left+(t-minTime)/(maxTime-minTime)*(width-left-right), y=v=>top+(yMax-v)/(yMax-yMin)*(height-top-bottom);
  const d=points=>points.map((p,i)=>(i?'L':'M')+x(p.time).toFixed(2)+','+y(p.score).toFixed(2)).join(' ');
  let markup='<svg viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'" role="group" aria-labelledby="plotTitle plotDescription"><title id="plotTitle">'+era(year)+' NBA 累计胜负积分走势</title><desc id="plotDescription">胜加一分，负减一分。实线为真实赛果。'+(futureOn?'虚线为未来十场的预期积分。':'')+'主队 '+esc(info(selected).name)+' 已加粗。可通过右侧球队榜或设置切换主队。</desc>';
  if(futureOn)markup+='<rect x="'+x(cutoff)+'" y="'+top+'" width="'+(width-right-x(cutoff))+'" height="'+(height-top-bottom)+'" fill="var(--forecast-field)"/><text class="axis-label" x="'+Math.min(width-right-60,x(cutoff)+10)+'" y="16">战绩预测</text>';
  for(let tick=yMin;tick<=yMax;tick+=step)markup+='<line class="grid-line'+(tick===0?' zero-line':'')+'" x1="'+left+'" x2="'+(width-right)+'" y1="'+y(tick)+'" y2="'+y(tick)+'"/><text class="axis-label" x="'+(left-10)+'" y="'+(y(tick)+4)+'" text-anchor="end">'+signed(tick)+'</text>';
  markup+='<text class="axis-label" x="8" y="14">积分</text>';
  const tickCount=width<550?4:6;
  for(let i=0;i<tickCount;i++){const t=minTime+(maxTime-minTime)*i/(tickCount-1);markup+='<text class="axis-label" x="'+x(t)+'" y="'+(height-10)+'" text-anchor="'+(i===0?'start':i===tickCount-1?'end':'middle')+'">'+new Date(t).toISOString().slice(5,10).replace('-','/')+'</text>';}
  if(futureOn) {
    const forecast=forecastFor(), base={time:cutoff,score:standings.teams[selected].score};
    const high=[base,...forecast.games.map(g=>({time:dayTime(g.date),score:g.high}))];
    const low=[base,...forecast.games.map(g=>({time:dayTime(g.date),score:g.low}))];
    markup+='<path d="'+d(high)+' '+d(low.reverse()).replace(/^M/,'L')+' Z" fill="'+teamColor(selected)+'" fill-opacity=".09" class="forecast-band"/>';
    markup+='<line class="cutoff-line" x1="'+x(cutoff)+'" x2="'+x(cutoff)+'" y1="'+top+'" y2="'+(height-bottom)+'"/>';
  }
  const ordered=[...visible.filter(s=>s.id!==selected),standings.teams[selected]];
  const geometries=[];
  for(const team of ordered) {
    const own=team.id===selected,color=teamColor(team.id),points=[...team.points];
    if(points.at(-1)?.time<cutoff)points.push({time:cutoff,score:team.score,date:standings.asOf,carry:true});
    markup+='<path class="team-line actual-line'+(own?' favorite':'')+'" data-team="'+team.id+'" d="'+d(points)+'" fill="none" stroke="'+color+'" stroke-width="'+(own?3.4:1.5)+'" opacity="'+(own?1:.62)+'" role="button" tabindex="0" aria-label="设'+esc(info(team.id).name)+'为主队"><title>'+esc(info(team.id).name)+' · '+signed(team.score)+' 分</title></path>';
    const last=points.at(-1);
    markup+='<circle cx="'+x(last.time)+'" cy="'+y(last.score)+'" r="'+(own?4:2)+'" fill="'+color+'" opacity="'+(own?1:.65)+'"/>';
    geometries.push(...team.points.slice(1).map(p=>({...p,team:team.id,x:x(p.time),y:y(p.score),future:false})));
    if(futureOn) {
      const games=forecastFor(team.id)?.games || [],future=[{time:cutoff,score:team.score},...games.map(g=>({time:dayTime(g.date),score:g.expectedScore}))];
      markup+='<path class="team-line forecast-line'+(own?' favorite':'')+'" data-team="'+team.id+'" d="'+d(future)+'" fill="none" stroke="'+color+'" stroke-width="'+(own?2.8:1.25)+'" stroke-dasharray="6 5" opacity="'+(own?1:.35)+'"/>';
      geometries.push(...games.map(g=>({...g,team:team.id,score:g.expectedScore,x:x(dayTime(g.date)),y:y(g.expectedScore),future:true})));
      if(own&&games.length){const g=games.at(-1),end=x(dayTime(g.date));markup+='<circle cx="'+end+'" cy="'+y(g.expectedScore)+'" r="4" fill="var(--surface)" stroke="'+color+'" stroke-width="2"/><text class="forecast-value" x="'+Math.min(width-2,end+9)+'" y="'+(y(g.expectedScore)+5)+'" fill="'+color+'" text-anchor="'+(width-end<35?'end':'start')+'">'+signed(g.expectedScore.toFixed(1))+'</text>';}
    }
    if(own) {
      const logoX=Math.max(left,Math.min(width-36,x(cutoff)-15)),logoY=Math.max(top,Math.min(height-bottom-30,y(team.score)-39));
      markup+='<circle cx="'+(logoX+15)+'" cy="'+(logoY+15)+'" r="16" fill="#e7e9eb"/><image class="favorite-chart-logo" href="assets/'+esc(clubs[selected][5])+'" x="'+logoX+'" y="'+logoY+'" width="30" height="30" aria-label="主队队徽"/>';
    }
  }
  markup+='</svg><div id="chartTooltip" class="chart-tooltip" hidden role="status"></div>';
  host.innerHTML=markup;chartGeometry={points:geometries,width,height};
  host.onpointermove=event=>{
    if(event.pointerType==='touch')return;
    const rect=host.getBoundingClientRect(),px=event.clientX-rect.left,py=event.clientY-rect.top;
    let nearest=null,distance=Infinity;
    for(const point of geometries){const value=Math.hypot((px-point.x)*.85,py-point.y);if(value<distance){nearest=point;distance=value;}}
    const tooltip=$('chartTooltip');if(!nearest||distance>32){tooltip.hidden=true;return;}
    tooltip.innerHTML='<strong>'+esc(info(nearest.team).name)+' · '+shortDate(nearest.date)+'</strong><span>'+ (nearest.future?'预测期望 '+signed(nearest.score.toFixed(1))+' 分 · 胜率 '+(nearest.probability*100).toFixed(1)+'%':(nearest.won?'胜':'负')+' '+esc(info(nearest.opponent).name)+' · '+nearest.points+' : '+nearest.against+'<br>累计 '+signed(nearest.score)+' 分')+'</span>';
    tooltip.hidden=false;tooltip.style.left=Math.max(6,Math.min(width-tooltip.offsetWidth-6,px+14))+'px';tooltip.style.top=Math.max(4,Math.min(height-tooltip.offsetHeight-4,py-54))+'px';
  };
  host.onpointerleave=()=>{$('chartTooltip').hidden=true;};
}
function renderRoster() {
  if(!$('roster'))return;
  const rows=rosterRows(), t=info(selected);
  $('rosterTitle').textContent=t.name+' · 球员';
  $('rosterMeta').textContent=era(year)+' '+stageNames[stage()]+' · '+rows.length+' 名有出场记录的球员 · 按总上场时间排序';
  if(!rows.length){$('roster').innerHTML='<p class="empty-state">主队在此赛段暂无出场记录，可切换赛段查看。</p>';return;}
  $('roster').innerHTML='<table><thead><tr><th>球员</th><th class="num">出场</th><th class="num">场均分</th><th class="num">篮板</th><th class="num">助攻</th><th class="num">On-Off</th></tr></thead><tbody>'+rows.map(r=>'<tr'+(r[0]===selectedPerson?' class="selected-player"':'')+'><td><a class="player-button" data-person="'+r[0]+'" href="'+esc(pageUrl('player.html',{player:r[0]}))+'"><span class="player-avatar"><span>'+esc(r[1].split(' ').map(s=>s[0]).slice(0,2).join(''))+'</span><img loading="lazy" src="https://cdn.nba.com/headshots/nba/latest/260x190/'+r[0]+'.png" alt="" onerror="this.remove()"></span><span>'+esc(r[1])+'</span></a></td><td class="num" data-label="出场">'+r[2]+'</td><td class="num" data-label="场均分">'+average(r[4],r[2])+'</td><td class="num" data-label="篮板">'+average(r[5],r[2])+'</td><td class="num" data-label="助攻">'+average(r[6],r[2])+'</td><td class="num" data-label="On-Off">'+onOffValue(r[11].onoff)+(r[11].onoffGames?'<small class="estimate-label">估算</small>':'')+'</td></tr>').join('')+'</tbody></table>';
}
function renderForecast() {
  const panel=$('forecastGames');if(!panel)return;
  const forecast=forecastFor();
  $('forecastMeta').textContent=info(selected).name+' · '+(predictions?.modelName || '胜率预测');
  if(!forecast||!forecast.games.length){$('forecastSummary').innerHTML='<p class="empty-state">'+(year!==currentYear?'历史赛季仅回顾真实赛果，不预测已经结束的比赛。':'当前快照没有可预测的待赛赛程。')+'</p>';panel.replaceChildren();renderMatchup(null);return;}
  const n=forecast.games.length,wins=forecast.expectedWins;
  $('forecastSummary').innerHTML='<div class="forecast-expectation"><div><span>预测窗口 · '+n+' 场</span><strong>'+wins.toFixed(1)+' <small>胜</small> '+(n-wins).toFixed(1)+' <small>负</small></strong></div><p>80% 预测范围<br><strong>'+forecast.winInterval[0]+'–'+forecast.winInterval[1]+' 胜</strong></p></div>';
  const active=forecast.games.find(g=>g.id===matchupGame)||forecast.games[0];matchupGame=active.id;
  panel.innerHTML='<div class="forecast-table-head"><span>日期 / 对手</span><span>主队胜率</span></div>'+forecast.games.map(g=>'<button type="button" class="forecast-game" data-matchup="'+esc(g.id)+'" aria-pressed="'+(g.id===active.id)+'"><span class="forecast-opponent"><time datetime="'+g.date+'">'+shortDate(g.date)+'</time>'+teamLogo(g.opponent)+'<span>'+esc(info(g.opponent).name)+'<small>'+ (g.neutral?'中立':g.home?'主场':'客场')+'</small></span></span><span class="probability"><strong>'+(g.probability*100).toFixed(1)+'<small>%</small></strong><span class="probability-track"><i style="width:'+(g.probability*100)+'%;background:'+teamColor(selected)+'"></i></span></span></button>').join('');
  renderMatchup(active);
}

function rotationFor(team) {
  return (season?.roster?.[stage()]?.[team]||[]).filter(r=>r[2]>0)
    .slice().sort((a,b)=>b[3]/b[2]-a[3]/a[2]||String(a[0]).localeCompare(String(b[0]))).slice(0,5);
}
function renderMatchup(game) {
  const board=$('matchupBoard');if(!board)return;
  const link=$('matchupGameLink');link.hidden=!game;
  if(!game){$('matchupTitle').textContent='对阵阵容';$('matchupMeta').textContent='';board.innerHTML='<p class="empty-state">当前赛季没有可展示的预测对阵。</p>';return;}
  link.href='https://www.nba.com/game/'+encodeURIComponent(game.id);
  $('matchupTitle').textContent=teamShort(selected)+' vs '+teamShort(game.opponent);
  $('matchupMeta').textContent=shortDate(game.date)+' · '+(game.neutral?'中立场地':game.home?'主场':'客场')+' · '+era(year)+' '+stageNames[stage()];
  const positions=[[19,50],[45,23],[45,77],[77,30],[77,70]];
  const half=(team,index)=>{
    const rows=rotationFor(team),color=teamColor(team);
    const players=rows.map((r,i)=>{
      const [x,y]=positions[i],url=pageUrl('player.html',{team,player:r[0]});
      return '<a class="matchup-player" href="'+esc(url)+'" style="--px:'+x+'%;--py:'+y+'%;--squad-color:'+color+'" title="'+esc(r[1])+' · 场均'+average(r[4],r[2])+'分 · '+average(r[3],r[2])+'分钟">'+
        '<span class="matchup-portrait"><span>'+esc(r[1].split(' ').map(s=>s[0]).slice(0,2).join(''))+'</span><img loading="lazy" src="https://cdn.nba.com/headshots/nba/latest/260x190/'+esc(r[0])+'.png" alt="" onerror="this.remove()"><strong class="matchup-rating">'+average(r[4],r[2])+'</strong></span>'+
        '<span class="matchup-player-name">'+esc(r[1])+'</span></a>';
    }).join('');
    return '<div class="matchup-half'+(index?' matchup-away':'')+'"><div class="matchup-team">'+teamLogo(team)+'<span>'+esc(info(team).name)+'</span></div>'+
      '<div class="matchup-rotation">'+(rows.length?players:'<p class="empty-state">暂无球员记录</p>')+'</div></div>';
  };
  board.innerHTML='<div class="matchup-court"><svg class="matchup-court-lines" viewBox="0 0 1000 350" preserveAspectRatio="none" aria-hidden="true"><rect x="12" y="12" width="976" height="326" rx="4"/><path d="M500 12v326M12 95h175v160H12m976-160H813v160h175M40 155v40m920-40v40"/><circle cx="500" cy="175" r="45"/><path d="M187 130a45 45 0 0 1 0 90m626-90a45 45 0 0 0 0 90M12 35h65a150 140 0 0 1 0 280H12m976-280h-65a150 140 0 0 0 0 280h65"/></svg>'+half(selected,0)+half(game.opponent,1)+'</div><p class="matchup-caption">主要轮换按场均出场时间选取，非实际首发；角标为场均得分。</p>';
}
async function renderPastRecords() {
  const context = {selected, year};
  $('pastRecords').textContent='正在读取历史战绩…';
  try {
    const history=await loadBundle('NBA-history','teamHistory');
    if (context.selected!==selected || context.year!==year) return;
    const rows=[...(history[selected] || [])].reverse();
    $('pastRecords').innerHTML='<table><thead><tr><th>赛季</th><th>该季队名</th><th>胜</th><th>负</th><th>胜率</th></tr></thead><tbody>'+
      rows.map(([seasonYear,name,wins,losses])=>'<tr><td><button data-year="'+seasonYear+'">'+era(seasonYear)+'</button></td><td>'+esc(name)+'</td><td>'+
        formatted(wins)+'</td><td>'+formatted(losses)+'</td><td>'+ratio(wins,wins+losses)+'</td></tr>').join('')+'</tbody></table>';
  } catch {
    if (context.selected===selected && context.year===year) $('pastRecords').textContent='历史战绩加载失败。';
  }
}


function renderGames() {
  if (!season || !$('games')) return;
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
  if (!season || !game) {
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
  const source='https://www.nba.com/game/'+encodeURIComponent(game[0]);
  box.innerHTML='<h3>'+esc(matchup)+'</h3><p class="stage-label">'+esc(time)+'</p>'+
    (hp==null?'':'<p class="game-score">'+hp+' : '+ap+'</p>')+
    (venue?'<p>'+esc(venue)+(city?' · '+esc(city):'')+'</p>':'')+
    (rest!=null?'<p class="stage-label">'+esc(info(selected).name)+'赛前完整休息日 '+rest+' 天</p>':'')+
    (duels.length?'<h3 class="slab">本赛季此前交手</h3><ul>'+duels.map(g=>'<li>'+g[2]+' · '+esc(info(g[4]).name)+' '+g[6]+' : '+g[7]+' '+esc(info(g[5]).name)+'</li>').join('')+'</ul>':'')+
    '<div class="actions"><a href="'+source+'" target="_blank" rel="noreferrer">赛事来源 ↗</a>'+
    '<a href="'+esc(pageUrl('players.html'))+'">查看主队球员 ↗</a></div>';
}


function metric(label,value,detail) {
  return '<div class="metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
}

/* ── 球员仪表盘（版式参考 ANALYTICS 风格；数据全部取自现有赛季/生涯数据） ── */

function playerVal(row,key){
  const [pid,name,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extra]=row;
  switch(key){
    case 'pts':return gp?pts/gp:null;
    case 'reb':return gp?reb/gp:null;
    case 'ast':return gp?ast/gp:null;
    case 'fg':return fga?fgm/fga:null;
    case 'tp':return extra&&extra.fg3a?extra.fg3m/extra.fg3a:null;
    case 'ft':return fta?ftm/fta:null;
    case 'onoff':return extra&&Number.isFinite(extra.onoff)?extra.onoff:null;
  }
  return null;
}

function playerLeague(){
  const byTeam=season&&season.roster?season.roster[stage()]:null;
  const rows=[];
  if(byTeam)for(const teamId of Object.keys(byTeam))for(const row of byTeam[teamId])if(row[2]>0)rows.push(row);
  const keys=['pts','reb','ast','fg','tp','ft'];
  const avg={},sorted={};
  for(const key of keys){
    const values=rows.map(row=>playerVal(row,key)).filter(Number.isFinite);
    avg[key]=values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
    sorted[key]=values.slice().sort((a,b)=>b-a);
  }
  return {rows,avg,rank:(key,value)=>{
    const list=sorted[key]||[];
    return Number.isFinite(value)?list.filter(v=>v>value).length+1:null;
  }};
}

function playerRadar(player,league){
  const axes=[['pts','得分'],['reb','篮板'],['ast','助攻'],['fg','命中率'],['tp','三分']];
  const cx=150,cy=134,R=96;
  const at=(i,r)=>{const a=-Math.PI/2+i*2*Math.PI/axes.length;return [cx+Math.cos(a)*R*r,cy+Math.sin(a)*R*r];};
  const poly=ratios=>ratios.map((r,i)=>at(i,r).map(n=>n.toFixed(1)).join(',')).join(' ');
  const scale=axes.map(([key])=>Math.max(player[key]||0,league.avg[key]||0,1e-9)*1.18);
  const pr=axes.map(([key],i)=>Math.min((player[key]||0)/scale[i],1));
  const lr=axes.map(([key],i)=>Math.min((league.avg[key]||0)/scale[i],1));
  const rings=[.33,.66,1].map(r=>'<polygon points="'+axes.map((_,i)=>at(i,r).map(n=>n.toFixed(1)).join(',')).join(' ')+'" class="pd-radar-ring"/>').join('');
  const spokes=axes.map(([key,label],i)=>{
    const [x,y]=at(i,1), [lx,ly]=at(i,1.2);
    const value=Number.isFinite(player[key])?(player[key]*(key==='fg'||key==='tp'?100:1)).toFixed(1)+(key==='fg'||key==='tp'?'%':''):'—';
    return '<line x1="'+cx+'" y1="'+cy+'" x2="'+x.toFixed(1)+'" y2="'+y.toFixed(1)+'" class="pd-radar-spoke"/>'+
      '<text x="'+lx.toFixed(1)+'" y="'+(ly-3).toFixed(1)+'" class="pd-radar-label" text-anchor="middle">'+esc(label)+
      '<tspan x="'+lx.toFixed(1)+'" dy="16" class="pd-radar-value">'+value+'</tspan></text>';
  }).join('');
  return '<svg class="pd-radar" viewBox="0 0 300 268" role="img" aria-label="能力雷达：球员与联盟平均对比">'+rings+spokes+
    '<polygon points="'+poly(lr)+'" class="pd-radar-league"/>'+
    '<polygon points="'+poly(pr)+'" class="pd-radar-player"/>'+
    axes.map(([key,label],i)=>{
      const [x,y]=at(i,pr[i]);
      const fmt=value=>Number.isFinite(value)?(value*(key==='fg'||key==='tp'?100:1)).toFixed(1)+(key==='fg'||key==='tp'?'%':''):'—';
      return '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="3" class="pd-radar-dot"><title>'+esc(label)+'：'+fmt(player[key])+'；联盟平均：'+fmt(league.avg[key])+'</title></circle>';
    }).join('')+'</svg>'+
    '<div class="pd-legend"><span class="pd-dot player"></span>本球员<span class="pd-dot league"></span>联盟平均</div>';
}

function playerSeasonBars(rows,context){
  const entries=(rows||[]).filter(r=>r[1]==='regular_season'&&r[3]>0).sort((a,b)=>a[0]-b[0]).slice(-8);
  if(!entries.length)return '<p class="pd-empty">暂无逐季数据。</p>';
  const max=Math.max(...entries.map(r=>r[5]/r[3]),1);
  return entries.map(([y,,team,gp,,pts])=>{
    const value=pts/gp, h=Math.max(5,Math.round(value/max*100));
    return '<div class="pd-bar'+(y===context.year?' current':'')+'">'+
      '<span class="pd-bar-v">'+value.toFixed(1)+'</span>'+
      '<span class="pd-bar-track"><i style="height:'+h+'%"></i></span>'+
      '<span class="pd-bar-x">'+era(y)+'</span></div>';
  }).join('');
}

function playerSplit(label,value,extra){
  const pct=Number.isFinite(value)?Math.max(0,Math.min(100,value*100)):0;
  return '<div class="pd-split"><div><span>'+esc(label)+'</span><strong>'+
    (Number.isFinite(value)?(value*100).toFixed(1)+'%':'—')+'</strong></div>'+
    '<span class="pd-split-track"><i style="width:'+pct.toFixed(1)+'%"></i></span>'+
    '<small>'+esc(extra)+'</small></div>';
}

function playerDashboard(d){
  const {name,t,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extra,league}=d;
  const row=[d.pid,name,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extra];
  const perGame=key=>playerVal(row,key);
  const rank=key=>{const r=league.rank(key,perGame(key));return Number.isFinite(r)?'联盟第 '+r:'—';};
  const fmt=v=>Number.isFinite(v)?v.toFixed(1):'—';
  const kpis=[
    ['场均得分',perGame('pts'),rank('pts'),'分 / 场'],
    ['场均篮板',perGame('reb'),rank('reb'),'个 / 场'],
    ['场均助攻',perGame('ast'),rank('ast'),'次 / 场'],
    ['On-Off',perGame('onoff'),extra.onoffGames?'同场估算 · '+extra.onoffGames+' 场':'每百回合净胜分差','影响力']
  ];
  return '<div class="pd">'+
    '<aside class="pd-side">'+
      '<div class="pd-photo">'+d.photo+
        '<span class="pd-abbr" style="--c:'+teamColor(selected)+'">'+esc(t.abbr||'')+'</span>'+
      '</div>'+
      '<h2 class="pd-name">'+esc(name)+'</h2>'+
      '<p class="pd-sub"><i class="pd-team-dot" style="--c:'+teamColor(selected)+'"></i>'+esc(t.name)+' · '+era(year)+' '+stageNames[stage()]+'</p>'+
      '<dl class="pd-facts">'+
        '<div><dt>出场</dt><dd>'+gp+' 场</dd></div>'+
        '<div><dt>场均时间</dt><dd>'+fmt(gp?minutes/gp:null)+' 分钟</dd></div>'+
        '<div><dt>赛季</dt><dd>'+era(year)+'</dd></div>'+
        '<div><dt>赛段</dt><dd>'+stageNames[stage()]+'</dd></div>'+
      '</dl>'+
    '</aside>'+
    '<div class="pd-main">'+
      '<div class="pd-kpis">'+kpis.map(([label,value,sub,unit])=>
        '<article class="pd-kpi"><span>'+esc(label)+'</span><strong>'+
        (Number.isFinite(value)?(label==='On-Off'?signed(value.toFixed(1)):value.toFixed(1)):'—')+
        '</strong><small>'+esc(sub)+'</small><em>'+esc(unit)+'</em></article>').join('')+'</div>'+
      '<div class="pd-overview">'+
        '<section class="pd-card"><header><h3>场均得分</h3><span class="pd-tag">最近 8 个常规赛季</span></header>'+
          '<div id="seasonBars" class="pd-bars"><p class="pd-empty">正在载入生涯数据…</p></div></section>'+
        '<section class="pd-card"><header><h3>能力雷达</h3><span class="pd-tag">对比联盟平均</span></header>'+
          '<div class="pd-radarwrap">'+playerRadar({pts:perGame('pts'),reb:perGame('reb'),ast:perGame('ast'),fg:perGame('fg'),tp:perGame('tp')},league)+'</div></section>'+
        '<section class="pd-card" id="career"><header><h3>生涯发展</h3><span class="pd-tag">联赛合计 · 2010–11 起</span></header><div id="history" class="scroll">正在载入生涯数据…</div></section>'+
      '</div>'+
    '</div>'+
    '<aside class="pd-rail">'+
      '<section class="pd-card"><header><h3>效率拆分</h3></header>'+
        playerSplit('投篮命中率',perGame('fg'),fgm+' / '+fga)+
        playerSplit('三分命中率',perGame('tp'),(extra.fg3m||0)+' / '+(extra.fg3a||0))+
        playerSplit('罚球命中率',perGame('ft'),ftm+' / '+fta)+
      '</section>'+
      '<section class="pd-card"><header><h3>生涯亮点</h3></header><ul class="pd-list" id="playerHighlights"><li>正在载入…</li></ul></section>'+
      '<section class="pd-card pd-compare"><header><h3>本季 · 对比</h3></header><div id="playerCompare" class="pd-compare-body">正在载入…</div></section>'+
    '</aside>'+
  '</div>';
}

function playerCareer(rows,context){
  const reg=(rows||[]).filter(r=>r[1]==='regular_season'&&r[3]>0);
  if(!reg.length)return null;
  const best=reg.slice().sort((a,b)=>b[5]/b[3]-a[5]/a[3])[0];
  const seasonNow=reg.find(r=>r[0]===context.year);
  return {
    best,
    bestAvg:best[5]/best[3],
    nowAvg:seasonNow?seasonNow[5]/seasonNow[3]:null,
    totalPts:reg.reduce((s,r)=>s+r[5],0),
    totalGp:reg.reduce((s,r)=>s+r[3],0),
  };
}

function playerHighlights(career){
  if(!career)return '<li>暂无生涯记录</li>';
  return '<li><span>最佳赛季</span><strong>'+era(career.best[0])+' · '+career.bestAvg.toFixed(1)+' 分</strong></li>'+
    '<li><span>生涯总得分</span><strong>'+number(career.totalPts)+'</strong></li>'+
    '<li><span>生涯出场</span><strong>'+number(career.totalGp)+' 场</strong></li>'+
    '<li><span>所属球队</span><strong>'+esc(clubs[career.best[2]]?.[0]||career.best[2])+'</strong></li>';
}

function playerCompare(career){
  if(!career||!Number.isFinite(career.nowAvg))return '<p class="pd-empty">当前赛季无出场记录。</p>';
  const delta=career.nowAvg-career.bestAvg;
  return '<div class="pd-cmp-row"><span>本季场均</span><strong>'+career.nowAvg.toFixed(1)+'</strong></div>'+
    '<div class="pd-cmp-row"><span>生涯最佳（'+era(career.best[0])+'）</span><strong>'+career.bestAvg.toFixed(1)+'</strong></div>'+
    '<div class="pd-cmp-delta '+(delta>=0?'up':'down')+'">'+(delta>=0?'+':'')+delta.toFixed(1)+' 分 / 场</div>';
}



async function showPlayer(id) {
  if (!season) return;
  if(view!=='player'){location.assign(pageUrl('player.html',{player:id}));return;}
  const row=rosterRows().find(candidate=>candidate[0]===id);
  if (!row) return;
  clearProfile();
  selectedPerson=id;
  const expectation=playerRevision;
  const context={year,stage:stage(),selected};
  const [pid,name,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extra]=row;
  const t=info(selected);
  const player=$('player');
  const candidates=[
    ['BPM',extra.bpm,'每百回合影响力估计'],
    ['OBPM',extra.obpm,'进攻 BPM'],
    ['DBPM',extra.dbpm,'防守 BPM']
  ].filter(([,v])=>v!=null);
  const measures=[
    ['场均得分',pts,'分'],['场均篮板',reb,'个'],['场均助攻',ast,'次'],['上场时间',minutes,'分钟 / 场']
  ].filter(([,v])=>v!=null);
  const onoff=metric('On-Off',onOffValue(extra.onoff),
    extra.onoffGames ? '同场估算 · '+extra.onoffGames+' 场' : Number.isFinite(extra.onoff) ?
      '每百回合净胜分差 · Basketball-Reference' : '当前赛段无可计算数据');
  const impact=onoff+candidates.map(([label,v,desc])=>metric(label,signed(v),desc)).join('');
  const photo='<img loading="lazy" src="https://cdn.nba.com/headshots/nba/latest/1040x760/'+pid+'.png" alt="" title="球员档案照片" onerror="this.remove()">';
  const league=playerLeague();
  player.innerHTML=playerDashboard({pid,name,t,gp,minutes,pts,reb,ast,fgm,fga,ftm,fta,extra,photo,league});
  $('person').value=pid;
  syncContext();
  rememberedPlayer={team:selected,year,stage:stage(),id:pid};
  try{localStorage.setItem('court-atlas-last-player',JSON.stringify(rememberedPlayer));}catch {}
  $('profile').hidden=false;

  shotContext={pid,name,year:context.year,stage:context.stage,team:context.selected,fga};
  $('openShots').disabled=!(fga>0);
  $('openShots').title=fga>0?'查看'+name+'的投篮回放':'该球员在当前范围没有投篮数据';
  try {
    const history=await loadBundle('NBA-career','careerData');
    if (expectation!==playerRevision) return;
    const rows=history[pid]||[];
    renderHistory(rows,context);
    const career=playerCareer(rows,context);
    if($('seasonBars'))$('seasonBars').innerHTML=playerSeasonBars(rows,context);
    if($('playerHighlights'))$('playerHighlights').innerHTML=playerHighlights(career);
    if($('playerCompare'))$('playerCompare').innerHTML=playerCompare(career);
  } catch {
    if (expectation!==playerRevision) return;
    $('history').textContent='生涯数据加载失败。';
    if($('seasonBars'))$('seasonBars').innerHTML='<p class="pd-empty">生涯数据加载失败。</p>';
    if($('playerHighlights'))$('playerHighlights').innerHTML='<li>生涯数据加载失败</li>';
    if($('playerCompare'))$('playerCompare').innerHTML='<p class="pd-empty">生涯数据加载失败。</p>';
  }
}

async function openShotReplay() {
  const context=shotContext,dialog=$('shotDialog'),panel=$('shotVisual');
  if(!context||!dialog||!(context.fga>0))return;
  const token=++shotRequest,expected=playerRevision;
  stopAnimation?.();stopAnimation=null;
  $('shotDialogTitle').textContent=context.name+' · 投篮回放';
  panel.innerHTML='<p class="shot-loading" role="status">正在载入投篮数据…</p>';
  panel.setAttribute('aria-busy','true');
  if(!dialog.open)dialog.showModal();
  try {
    const shots=await loadBundle('shots-'+context.year,'seasonShots');
    if(token!==shotRequest||expected!==playerRevision||!dialog.open)return;
    const encoded=shots[prefixes[context.stage]+'/'+context.team+'/'+context.pid];
    if(!encoded){panel.innerHTML='<p class="empty-state">当前球员在该赛季、赛段没有逐次投篮记录。</p>';return;}
    panel.innerHTML='<div class="shot-stage"><div class="shot-heading"><strong>'+esc(context.name)+'</strong><span>'+era(context.year)+' · '+stageNames[context.stage]+'</span></div><canvas width="860" height="520" aria-label="从实际出手点到篮筐的投篮分布动画"></canvas>'+
      '<div class="shot-controls"><button data-play type="button">暂停</button><label>出手 <select aria-label="出手类型"><option value="all">全部</option><option value="three">三分</option><option value="two">两分</option></select></label>'+
      '<span data-shot-status></span><progress max="1" value="0" aria-label="播放进度"></progress><output aria-label="累计命中与出手"></output></div></div>'+
      '<p class="caption">浅金为命中，浅蓝为未中；轨迹为示意。<a href="https://github.com/llimllib/nba_data/blob/main/docs/DATA_DICTIONARY.md" target="_blank" rel="noreferrer">逐次投篮来源 ↗</a></p>';
    stopAnimation=mountShotAnimation(panel,decodeShots(encoded));
  }catch(error){
    if(token!==shotRequest||expected!==playerRevision||!dialog.open)return;
    panel.innerHTML='<p class="empty-state">投篮数据加载失败，请重试。</p><button type="button" id="retryShots">重新加载</button>';
    $('retryShots').onclick=openShotReplay;
  }finally{if(token===shotRequest)panel.setAttribute('aria-busy','false');}
}

function renderHistory(rows, context) {
  const entries=rows.filter(r=>r[1]===context.stage).sort((a,b)=>b[0]-a[0]);
  const combined=entries.reduce((sum,row)=>[sum[0]+row[3],sum[1]+(row[5]||0),sum[2]+(row[6]||0),sum[3]+(row[7]||0)],[0,0,0,0]);
  const labels=['总出场','总得分','总篮板','总助攻'];
  const span='2010–11 起 · '+stageNames[context.stage];
  const limit=Math.max(1,...entries.map(row=>Math.abs(row[12] ?? 0)));
  const historyRows=entries.map(row=>{
    const [y,,team,gp,,pts,reb,ast]=row;
    const [onoff,games]=row.slice(12);
    const reading=onOffValue(onoff);
    const source=games ? '<small class="onoff-source">估算 · '+games+'/'+gp+' 场</small>' : '';
    const bar=Number.isFinite(onoff) ? '<span class="onoff-bar '+(onoff<0?'negative':'positive')+
      '" style="--onoff-width:'+(50*Math.abs(onoff)/limit).toFixed(1)+'%" aria-hidden="true"></span>' : '';
    return '<tr'+(y===context.year && team===context.selected?' class="current-season"':'')+'>'+
      '<td>'+era(y)+'</td><td>'+esc(clubs[team]?.[0] || team)+'</td><td class="num">'+gp+'</td><td>'+
      average(pts,gp)+'</td><td>'+average(reb,gp)+'</td><td>'+average(ast,gp)+'</td>'+
      '<td><div class="onoff-cell"><span class="onoff-track" aria-hidden="true">'+bar+'</span><strong>'+reading+'</strong></div>'+source+'</td></tr>';
  });
  $('history').innerHTML='<div class="metrics">'+combined.map((n,i)=>metric(labels[i],number(n),span)).join('')+'</div>'+
    '<div class="scroll"><table><thead><tr><th>赛季</th><th>球队</th><th>出场</th><th>场均分</th><th>篮板</th><th>助攻</th><th scope="col">On-Off</th></tr></thead><tbody>'+
    historyRows.join('')+'</tbody></table></div>'+
    '<p class="caption">On-Off 为球员在场与离场时球队每百回合净胜分之差。同季转队按球队列出。标有「估算」的行按球员出场且回合数可用的比赛计算，分母为球队进攻回合。条形图中线为 0，缺失用 — 表示。'+
    ' <a href="https://www.basketball-reference.com/leagues/NBA_'+context.year+'_play-by-play.html">Basketball-Reference 参考表</a> · '+
    '<a href="https://github.com/llimllib/nba_data/blob/main/docs/DATA_DICTIONARY.md">比赛统计来源</a></p>';
}


function pageUrl(file,overrides={}) {
  const values={team:selected,season:String(year),stage:stage(),player:selectedPerson,...overrides};
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries(values))if(value)params.set(key,value);
  return file+'?'+params.toString();
}
function syncContext() {
  document.querySelectorAll('nav [data-page], [data-context-link]').forEach(link=>{
    const key=link.dataset.page || link.dataset.contextLink;
    link.href=pageUrl(pageFiles[key]);
  });
  if($('modelLink'))$('modelLink').href=pageUrl('forecast.html');
  document.querySelectorAll('[data-portal-link]').forEach(link=>link.href=pageUrl('index.html'));
  history.replaceState(null,'',pageUrl(pageFiles[view]));
}
function configurePlayer() {
  const rows=rosterRows();
  $('person').replaceChildren(...rows.map(r=>new Option(r[1],r[0])));
  $('person').disabled=!rows.length;
  $('playerEmpty').hidden=!!rows.length;
  if(!rows.length){clearProfile();syncContext();return;}
  $('person').value=selectedPerson || rows[0][0];
  showPlayer($('person').value);
}
function on(id,event,callback){$(id)?.addEventListener(event,callback);}
$('season').replaceChildren(...Object.keys(catalog.coverage.NBA).reverse().map(y=>new Option(era(Number(y)),y)));
on('season','change',()=>chooseSeason(Number($('season').value)));
on('retryLoad','click',()=>chooseSeason(requestedYear));
on('settingsButton','click',openSettings);
on('closeSettings','click',()=>$('settingsDialog').close());
on('settingsDialog','click',e=>{if(e.target===$('settingsDialog')){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close();}});
on('teamSearch','input',renderTeamChoices);
on('teamChoices','click',e=>{const button=e.target.closest('[data-team]');if(button){chooseTeam(button.dataset.team);$('settingsDialog').close();$('settingsButton').focus();}});
on('standings','click',e=>{const button=e.target.closest('[data-team]');if(button)chooseTeam(button.dataset.team);});
on('chart','click',e=>{const line=e.target.closest('[data-team]');if(line)chooseTeam(line.dataset.team);});
on('chart','keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.dataset.team){e.preventDefault();chooseTeam(e.target.dataset.team);}});
for(const id of ['onlyFavorite','showForecast'])on(id,'change',renderChart);
on('stage','change',()=>{routeStage=$('stage').value;chooseTeam(selected,false);});
on('person','change',()=>{if($('person').value)showPlayer($('person').value);});
on('openShots','click',openShotReplay);
on('closeShots','click',()=>$('shotDialog').close());
on('shotDialog','close',()=>{if($('shotDialog').open)return;shotRequest++;stopAnimation?.();stopAnimation=null;$('shotVisual').replaceChildren();$('shotVisual').setAttribute('aria-busy','false');});
on('shotDialog','click',e=>{if(e.target===$('shotDialog')){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close();}});
window.addEventListener('pagehide',()=>{shotRequest++;stopAnimation?.();stopAnimation=null;if($('shotDialog')?.open)$('shotDialog').close();});
on('forecastGames','click',e=>{
  const button=e.target.closest('[data-matchup]');if(!button)return;
  const game=forecastFor()?.games.find(g=>g.id===button.dataset.matchup);if(!game)return;
  matchupGame=game.id;
  $('forecastGames').querySelectorAll('[data-matchup]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
  renderMatchup(game);
});
on('teamHistory','toggle',()=>{if($('teamHistory').open&&selected&&season)renderPastRecords();});
on('pastRecords','click',e=>{const button=e.target.closest('[data-year]');if(button)chooseSeason(Number(button.dataset.year),selected);});
for(const id of ['home','from','to'])on(id,'change',renderGames);
if($('chart'))new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(renderChart);}).observe($('chart'));
if(innerWidth<900&&$('leagueLegend'))$('leagueLegend').open=false;
for(const id of ['eventsDate','eventsStatus','eventsTeam'])on(id,'change',renderEvents);
on('previousDay','click',()=>shiftEventsDay(-1));on('nextDay','click',()=>shiftEventsDay(1));
chooseSeason(year);

function shiftEventsDay(offset){
  const value=$('eventsDate').value || standings.asOf;
  const day=new Date(value+'T12:00:00Z');day.setUTCDate(day.getUTCDate()+offset);
  $('eventsDate').value=day.toISOString().slice(0,10);renderEvents();
}
function renderEvents(){
  const list=$('eventGames');if(!list||!season)return;
  const teamFilter=$('eventsTeam'),previous=teamFilter.value;
  if(teamFilter.dataset.season!==String(year)){
    teamFilter.replaceChildren(new Option('全部球队',''),...Object.keys(season.teams).map(id=>new Option(info(id).name,id)));
    if(Object.hasOwn(season.teams,previous))teamFilter.value=previous;
    teamFilter.dataset.season=String(year);
  }
  if($('eventsDate').dataset.season!==String(year)){
    $('eventsDate').value=standings.asOf;$('eventsDate').dataset.season=String(year);
  }
  const day=$('eventsDate').value,status=$('eventsStatus').value,team=teamFilter.value;
  const games=season.games.filter(g=>g[1]===stage()&&(!day||g[2]===day)&&(!team||g[4]===team||g[5]===team)&&
    (!status||(status==='final'?g[10]==='final':g[10]==='scheduled'))).sort((a,b)=>(a[3]||a[2]).localeCompare(b[3]||b[2]));
  $('eventsMeta').textContent=era(year)+' '+stageNames[stage()]+' · '+games.length+' 场 · 本地赛果截至 '+standings.asOf;
  list.innerHTML=games.length?games.map(g=>{
    const done=g[10]==='final'&&g[6]!=null&&g[7]!=null;
    const teamLink=id=>'<a class="event-team" href="'+esc(pageUrl('my-team.html',{team:id,player:null}))+'">'+teamLogo(id)+'<span>'+esc(info(id).name)+'</span></a>';
    return '<article class="event-card"><div class="event-card-meta"><span>'+esc(g[2])+' · '+(done?'已结束':g[10]==='scheduled'?'待赛':'赛况待更新')+'</span><a href="https://www.nba.com/game/'+encodeURIComponent(g[0])+'" target="_blank" rel="noreferrer">比赛来源 ↗</a></div><div class="event-matchup">'+teamLink(g[5])+'<div class="event-score"><strong>'+(done?g[7]+' <small>:</small> '+g[6]:'VS')+'</strong><span>客场 / 主场</span></div>'+teamLink(g[4])+'</div><p class="event-venue">'+esc(g[8]||'场馆待确认')+(g[3]?' · '+esc(dateTime(g[3])):'')+'</p></article>';
  }).join(''):'<p class="empty-state">此日期与筛选条件下暂无比赛。可以切换日期、赛段或球队。</p>';
}
