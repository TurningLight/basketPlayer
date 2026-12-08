'use strict';

// The schedule owns the season, stage and team controls used by all three views.
const eventSection = document.querySelector('.events-workspace');
const eventFilters = eventSection.querySelector('.events-filters');
const comparison = document.createElement('section');
const modes = document.createElement('nav');
modes.className = 'events-dock';
modes.setAttribute('aria-label','赛事快捷导航');
const titles = {games:'每日赛程', teams:'球队对比', players:'球员散点'};
let eventMode='games';
const axisChoice={teams:['得分','失分'],players:['得分','助攻']};
const metricsByMode={teams:['得分','失分','净胜分','胜率'],players:['得分','助攻','篮板','上场分钟','投篮命中率']};
comparison.className='compare-panel';
comparison.hidden=true;
document.body.append(modes);
const mapHost=document.createElement('section');
mapHost.className='comparison-map';
mapHost.hidden=true;
eventSection.append(mapHost,comparison);
const updateMap=mountComparisonMap(mapHost);
const dockItems=[
  ['games','每日赛程','M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h2 M14 14h2'],
  ['teams','球队','M12 3v17 M6 21h12 M4 7l8-2 8 2 M5 8l-3 7h6z M19 8l-3 7h6z'],
  ['players','球员','M16 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 5a3.5 3.5 0 0 1 0 6 M20 20v-2a5 5 0 0 0-3-4'],
  ['top','回到顶部','M12 20V4 M5 11l7-7 7 7']
];
for(const [key,title,path] of dockItems){
  const button=document.createElement('button');
  button.type='button';
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg><span>'+title+'</span>';
  if(key==='top'){
    button.onclick=()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }else{
    button.dataset.mode=key;
    button.setAttribute('aria-pressed',String(key===eventMode));
    button.onclick=()=>{
      eventMode=key;
      renderEvents();
      eventSection.scrollIntoView({block:'start'});
    };
  }
  modes.append(button);
}

function comparisonRows(team){
  const rows=[];
  if(eventMode==='players'){
    for(const [id,roster] of Object.entries(season.roster[stage()] || {})){
      if(team && team!==id) continue;
      for(const [player,name,games,minutes,points,rebounds,assists,made,attempts] of roster){
        if(!games) continue;
        const avg=value=>value==null?null:value/games;
        rows.push({id,player,name,games,得分:avg(points),篮板:avg(rebounds),助攻:avg(assists),
          上场分钟:avg(minutes),投篮命中率:attempts && made!=null?100*made/attempts:null});
      }
    }
  }else{
    const totals=new Map();
    for(const game of season.games){
      if(game[1]!==stage() || game[10]!=='final' || game[6]==null || game[7]==null) continue;
      for(const side of [0,1]){
        const id=game[4+side], scored=game[6+side], allowed=game[7-side];
        if(team && team!==id) continue;
        const sum=totals.get(id)||{games:0,points:0,allowed:0,wins:0};
        sum.games++;sum.points+=scored;sum.allowed+=allowed;sum.wins+=Number(scored>allowed);
        totals.set(id,sum);
      }
    }
    for(const [id,s] of totals) rows.push({id,name:info(id).name,games:s.games,得分:s.points/s.games,
      失分:s.allowed/s.games,净胜分:(s.points-s.allowed)/s.games,胜率:100*s.wins/s.games});
  }
  return rows;
}

function renderComparison(){
  const active=eventMode!=='games';
  for(const b of modes.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===eventMode));
  for(const node of [$('eventsDate').parentElement,$('previousDay').parentElement,$('eventsStatus').parentElement,
    $('eventGames'),eventSection.querySelector('.events-note')]) node.hidden=active;
  mapHost.hidden=eventMode!=='teams';
  if(!mapHost.hidden)updateMap();
  comparison.hidden=!active;
  if(!active)return;
  const [x,y]=axisChoice[eventMode];
  const rows=comparisonRows($('eventsTeam').value).filter(r=>Number.isFinite(r[x])&&Number.isFinite(r[y])).sort((a,b)=>b[y]-a[y]);
  $('eventsMeta').textContent=era(year)+' · '+stageNames[stage()]+' · '+(eventMode==='teams'?'按已结束比赛统计':'按球员在各队的出场记录统计');
  const opts=axis=>metricsByMode[eventMode].map(k=>'<option '+(axis===k?'selected':'')+'>'+k+'</option>').join('');
  comparison.innerHTML='<div class="comparison-tools"><h2>'+titles[eventMode]+'</h2><label>横轴 <select>'+opts(x)+'</select></label><button type="button" aria-label="交换横纵轴">⇄</button><label>纵轴 <select>'+opts(y)+'</select></label></div>';
  comparison.querySelectorAll('select').forEach((s,i)=>s.onchange=()=>{axisChoice[eventMode][i]=s.value;renderComparison()});
  comparison.querySelector('button').onclick=()=>{axisChoice[eventMode].reverse();renderComparison()};
  if(!rows.length){comparison.insertAdjacentHTML('beforeend','<p class="empty-state">当前筛选下没有可比较的数据。</p>');return;}
  const domain=k=>{
    const values=rows.map(r=>r[k]);
    if(eventMode==='players')return [Math.min(0,...values),Math.max(1,...values)];
    const min=Math.min(...values),max=Math.max(...values);
    const pad=Math.max(1,(max-min)*.08);
    return [min-pad,max+pad];
  };
  const [xmin,xmax]=domain(x),[ymin,ymax]=domain(y);
  const px=v=>62+510*(v-xmin)/(xmax-xmin),py=v=>275-235*(v-ymin)/(ymax-ymin);
  const unit=k=>['胜率','投篮命中率'].includes(k)?'%':'';
  const label=k=>unit(k)?k+' (%)':'场均'+k;
  const url=r=>esc(pageUrl(r.player?'player.html':'my-team.html',{team:r.id,player:r.player||null}));
  let grid='';
  for(let i=0;i<=4;i++){
    const u=i/4,xx=62+510*u,yy=275-235*u;
    grid+='<path d="M'+xx+' 40V275 M62 '+yy+'H572"/><text x="'+xx+'" y="296" text-anchor="middle">'+(xmin+u*(xmax-xmin)).toFixed(1)+'</text><text x="54" y="'+(yy+4)+'" text-anchor="end">'+(ymin+u*(ymax-ymin)).toFixed(1)+'</text>';
  }
  const playerView=eventMode==='players';
  const portrait=r=>playerView?'assets/portraits/'+encodeURIComponent(r.player)+'.webp':'assets/'+encodeURIComponent(info(r.id).badge);
  const radius=rows.length>150?6:rows.length>50?8:11;
  const points=rows.map((r,i)=>{
    const tooltip=esc(r.name)+' · '+esc(info(r.id).abbr)+' · '+x+' '+r[x].toFixed(1)+unit(x)+' / '+y+' '+r[y].toFixed(1)+unit(y);
    const marker=playerView
      ? '<circle r="'+radius+'" fill="#2a333b" stroke="'+teamColor(r.id)+'"/><image href="'+portrait(r)+'" x="'+(-radius)+'" y="'+(-radius)+'" width="'+radius*2+'" height="'+radius*2+'" clip-path="url(#portrait-clip)"/>'
      : '<circle r="11" fill="#eceff2"/><image href="'+portrait(r)+'" x="-9" y="-9" width="18" height="18"/>';
    return '<a data-row="'+i+'" transform="translate('+px(r[x])+' '+py(r[y])+')" href="'+url(r)+'" tabindex="-1"><title>'+tooltip+'</title>'+marker+'</a>';
  }).join('');
  const table=rows.map((r,i)=>{
    const avatar='<img class="rank-face '+(playerView?'':'rank-crest')+'" loading="lazy" alt="" src="'+portrait(r)+'">';
    return '<tr data-row="'+i+'"><td>'+(i+1)+'</td><td><a class="rank-person" href="'+url(r)+'">'+avatar+'<span>'+esc(r.name)+'<small>'+esc(playerView?info(r.id).name:info(r.id).abbr)+' · '+r.games+' 场</small></span></a></td><td>'+r[x].toFixed(1)+unit(x)+'</td><td>'+r[y].toFixed(1)+unit(y)+'</td></tr>';
  }).join('');
  const chart='<svg viewBox="0 0 600 322" aria-label="'+label(x)+'与'+label(y)+'散点图"><defs><clipPath id="portrait-clip"><circle r="'+radius+'"/></clipPath></defs><text x="16" y="22">'+label(y)+'</text>'+grid+points+'<text x="572" y="317" text-anchor="end">'+label(x)+'</text></svg>';
  const ranking='<div class="compare-ranking"><table><caption>'+(playerView?'球员总览 · ':'球队总览 · ')+'按'+label(y)+'降序 · '+rows.length+' 条</caption><thead><tr><th>#</th><th>名称</th><th>'+x+'</th><th>'+y+'</th></tr></thead><tbody>'+table+'</tbody></table></div>';
  comparison.insertAdjacentHTML('beforeend','<div class="compare-grid player-comparison">'+ranking+chart+'</div>');
  {
    const list=comparison.querySelector('.compare-ranking');
    const marks=comparison.querySelectorAll('svg a[data-row]');
    let highlighted=null;
    function highlight(event){
      highlighted?.classList.remove('highlight-face');
      const row=event.target.closest('tr[data-row]');
      highlighted=row?marks[Number(row.dataset.row)]:null;
      if(highlighted){
        highlighted.parentNode.append(highlighted);
        highlighted.classList.add('highlight-face');
      }
    }
    list.onpointerover=list.onfocusin=highlight;
    list.onpointerleave=list.onfocusout=()=>highlighted?.classList.remove('highlight-face');
  }
}
