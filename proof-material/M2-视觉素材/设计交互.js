'use strict';
const $ = id => document.getElementById(id);
const assets = 'M2-视觉素材/';
const teams = {
  NBA: [
    {id:'tor',name:'多伦多猛龙',city:'多伦多',venue:'Scotiabank Arena',region:'加拿大 · 安大略省',lon:-79.379,lat:43.643,game:'猛龙 111 : 128 湖人',date:'2024.04.02',player:'james',url:'https://www.nba.com/game/lal-vs-tor-0022301094'},
    {id:'lal',name:'洛杉矶湖人',city:'洛杉矶',venue:'Crypto.com Arena',region:'美国 · 加利福尼亚州',lon:-118.267,lat:34.043,game:'湖人 132 : 131 猛龙',date:'2024.01.09',player:'james',url:'https://www.nba.com/game/0022300516/box-score'},
    {id:'gsw',name:'金州勇士',city:'旧金山',venue:'Chase Center',region:'美国 · 加利福尼亚州',lon:-122.388,lat:37.768,url:'https://www.chasecenter.com/plan-your-visit/transportation/venue-maps/'}
  ],
  CBA: [
    {id:'beijing',name:'北京北汽',city:'北京',venue:'五棵松体育馆',region:'中国 · 北京',lon:116.280,lat:39.911,game:'北京北汽 108 : 98 上海久事',date:'2025.02.27',player:'zhou',url:'https://www.beijing.gov.cn/fwcj/calendar/tyss/6795da7077c3933bd7524cf6.html'},
    {id:'shanghai',name:'上海久事',city:'上海',venue:'上海体育馆',region:'中国 · 上海',lon:121.434,lat:31.183,url:'https://www.cbaleague.com/'},
    {id:'xinjiang',name:'新疆伊力特',city:'乌鲁木齐',venue:'乌鲁木齐奥体中心',region:'中国 · 新疆',lon:87.631,lat:43.896,url:'https://www.cbaleague.com/'}
  ]
};
const world = new Image();
const logo = t => assets+t.id+(teams.NBA.includes(t)?'.svg':'.png');
let league='NBA', selected=teams.NBA[0], zoom=false, seasonIndex=jamesData.seasons.length-1;
const profileLinks = 'https://www.basketball-reference.com/players/j/jamesle01.html';
function extent(){
  if(zoom) return [selected.lon-6,selected.lat-3.2,selected.lon+6,selected.lat+3.2];
  return league==='NBA'?[-129,23,-64,51]:[70,2,138,55.5];
}
function position(lon,lat,b){
  return [(lon-b[0])/(b[2]-b[0]),(b[3]-lat)/(b[3]-b[1])];
}
function drawMap(){
  const canvas=$('map'), w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w || !h || !world.naturalWidth) return;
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
function paintPins(){
  const wrap=$('pins');wrap.replaceChildren();
  teams[league].forEach(t=>{
    const [x,y]=position(t.lon,t.lat,extent());
    if(x<0||y<0||x>1||y>1)return;
    const btn=document.createElement('button');btn.className='pin';btn.style.left=100*x+'%';btn.style.top=100*y+'%';btn.dataset.city=t.city;
    btn.setAttribute('aria-label',t.name+' · '+t.venue);btn.title=t.name+' · '+t.venue;btn.setAttribute('aria-pressed',String(selected===t));
    btn.innerHTML='<img alt="" src="'+logo(t)+'">';btn.onclick=()=>choose(t);wrap.append(btn);
  });
}
function choose(t){
  selected=t; $('team').value=t.id; const isBJ=t.id==='beijing';
  $('detail').innerHTML='<div class="ident"><img alt="" src="'+logo(t)+'"><div><small>'+t.region+'</small><h3>'+t.name+'</h3></div></div><p class="stage-label">'+t.venue+'</p>'+
    (t.game?'<div class="game"><small>历史主场 · '+t.date+'</small><p><b>'+t.game+'</b></p>'+
    (isBJ?'<p class="price">300 元预算内 · F 60 / E 180 / D 280 元</p><small>历史参考价 · 2025 年 2 月售票期</small>':'')+
    '<p><a target="_blank" rel="noreferrer" href="'+t.url+'">'+(isBJ?'查看赛事与票档':'查看比赛记录')+' ↗</a></p><button class="primary" id="openPlayer">查看'+(isBJ?'主队 · 周琦':'湖人 · 詹姆斯')+'</button></div>':
    '<div class="game"><small>球馆定位样本</small><p><a href="'+t.url+'" target="_blank" rel="noreferrer">查看'+(t.id==='gsw'?'官方场馆图':'联赛资料')+' ↗</a></p></div>');
  paintPins();drawMap();$('profile').hidden=!t.player;document.querySelector('header a[href="#profile"]').hidden=!t.player;
  if(t.player){renderPlayer(t.player);$('openPlayer').onclick=()=>{location.hash='profile';$('profile').scrollIntoView()};}
}
function setLeague(value){
  league=value;zoom=false;
  document.querySelectorAll('[data-league]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.league===league)));
  $('team').replaceChildren(...teams[league].map(t=>new Option(t.name+' · '+t.city,t.id)));
  choose(teams[league][0]);
}
function metric(label,val,detail){return '<div class="metric"><span>'+label+'</span><strong>'+val+'</strong><small>'+detail+'</small></div>'}
function signed(n){return (n>0?'+':'')+n}
function versus(val,prev,unit){
  if(prev==null)return '首个赛季';
  return '较上季 '+signed(Number((val-prev).toFixed(1)))+' '+(unit||'');
}
function renderPlayer(key){
  const container=$('player');
  if(key==='zhou'){
    container.innerHTML='<div class="hero cba"><img src="'+assets+'beijing.png" alt="北京队队徽"><p class="tag">BEIJING DUCKS</p><div class="en">ZHOU<br>QI</div><p class="name">周琦　/　北京北汽</p><p class="scope">2024–25 常规赛 · 单场回顾</p></div><div class="slab"><h3>北京北汽对上海久事</h3><p class="stage-label">2025 年 2 月 27 日 · 五棵松体育馆</p><div class="metrics">'+metric('本场得分',20,'分')+metric('本场篮板',11,'个')+'</div><p class="caption">单场技术统计 · <a href="https://sgdaily.shougang.com.cn/sgrb/2025/02/28/73984.html">首钢日报赛后记录</a></p></div>';
    return;
  }
  const rows=jamesData.seasons,r=rows[seasonIndex],prev=rows[seasonIndex-1],last=seasonIndex===rows.length-1;
  const roster={CLE:'克利夫兰骑士',MIA:'迈阿密热火',LAL:'洛杉矶湖人'}, english={CLE:'CLEVELAND CAVALIERS',MIA:'MIAMI HEAT',LAL:'LOS ANGELES LAKERS'};
  const cumulative=rows.slice(0,seasonIndex+1).reduce((sum,item)=>sum.map((n,i)=>n+item.total[i]),[0,0,0]);
  const heroArt=r.team==='LAL'?'<svg class="hero-art" viewBox="765 94 555 357" preserveAspectRatio="xMidYMid slice" role="img" aria-label="湖人时期的詹姆斯，视觉参考图节选"><image href="'+assets+'球员面板参考.png" width="1440" height="642"/></svg>':'';
  container.innerHTML='<div class="hero">'+heroArt+'<p class="tag">'+english[r.team]+'</p><div class="en">LEBRON<br>JAMES</div><p class="name">勒布朗·詹姆斯　/　'+roster[r.team]+'</p><div class="scope"><label>赛季 <select id="year"></select></label><span>常规赛 · 出战 '+r.gp+' 场</span></div></div>'+
  '<nav class="panelnav"><a href="#overview">赛季总览</a><a href="#impact">影响力</a>'+(last?'<a href="#shooting">投篮热区</a>':'')+'<a href="#career">生涯与逐季</a><a href="#sources">数据口径</a></nav>'+
  '<section class="slab" id="overview"><h3>赛季总览</h3><div class="metrics">'+metric('场均得分',r.pts.toFixed(1),versus(r.pts,prev?.pts,'分'))+metric('场均篮板',r.reb.toFixed(1),versus(r.reb,prev?.reb,'个'))+metric('场均助攻',r.ast.toFixed(1),versus(r.ast,prev?.ast,'次'))+metric('真实命中率',r.ts.toFixed(1)+'%',versus(r.ts,prev?.ts,'个百分点'))+'</div></section>'+
  '<section class="slab" id="impact"><h3>球员影响力</h3><div class="metrics">'+metric('On-Off',signed(r.onoff),'在场与离场的球队百回合净效率差')+metric('BPM',signed(r.bpm),'技术统计模型估计的百回合贡献')+'</div><p class="caption">Actual EPM 可查阅发布方；取得相应展示授权后接入数值。 <a href="https://dunksandthrees.com/epm/actual">Dunks &amp; Threes ↗</a></p></section>'+
  (last?'<section id="shooting" class="slab"><h3>投篮热区</h3><div class="band"><div class="box"><canvas id="court" width="550" height="460" class="court" aria-label="詹姆斯赛季前场投篮分布，金色为命中，灰色为未中"></canvas><small>进攻半场 · 金色命中 / 灰色未中</small></div><div class="box"><label for="zone">出手区域</label> <select id="zone"></select><p class="stage-label" id="shotLabel"></p><div class="metrics" id="shotMetrics"></div><p class="caption">全季统计包含后场出手。图中仅绘制进攻半场记录。</p></div></div></section>':'')+
  '<section id="career" class="slab"><h3>生涯与逐季</h3><p class="stage-label">从新秀赛季累计至 '+r.year+' 常规赛结束</p><div class="metrics">'+['生涯得分','生涯篮板','生涯助攻'].map((label,i)=>metric(label,cumulative[i].toLocaleString('zh-CN'),'常规赛累计')).join('')+'</div><details class="box"><summary>查看逐季数据 · '+(seasonIndex+1)+' 个赛季</summary><div class="scroll"><table><thead><tr><th>赛季</th><th>队</th><th>出场</th><th>场均分</th><th>篮板</th><th>助攻</th><th>BPM</th></tr></thead><tbody>'+rows.slice(0,seasonIndex+1).reverse().map(x=>'<tr>'+[x.year,x.team,x.gp,x.pts,x.reb,x.ast,signed(x.bpm)].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details></section>'+
  '<p id="sources" class="caption">历史回顾 · 赛季总览及生涯表使用常规赛赛季结束时的数据。草图中的逐次投篮样本覆盖 2023–24。 <a href="'+profileLinks+'">Basketball-Reference 球员表</a> · <a href="https://github.com/DomSamangy/NBA_Shots_04_25">逐次投篮归档</a> · <a href="https://www.nba.com/lakers/news/los-angeles-lakers-re-sign-lebron-james-70624">湖人赛季数据核对</a></p>';
  const year=$('year');rows.forEach((x,i)=>year.add(new Option(x.year,String(i))));year.value=String(seasonIndex);
  year.onchange=()=>{seasonIndex=Number(year.value);renderPlayer('james');$('year').focus()};
  if(last)installCourt();
}
function installCourt(){
  const select=$('zone'), shots=jamesData.shots;
  const labels={'Restricted Area':'篮下限制区','In The Paint (Non-RA)':'油漆区其他位置','Mid-Range':'中距离','Left Corner 3':'左底角三分','Right Corner 3':'右底角三分','Above the Break 3':'弧顶及侧翼三分','Backcourt':'后场'};
  select.add(new Option('全部区域','all'));Object.entries(labels).forEach(([id,name])=>select.add(new Option(name,id)));
  function draw(){
    const sub=select.value==='all'?shots:shots.filter(s=>s[3]===select.value),makes=sub.reduce((a,s)=>a+s[2],0);
    $('shotLabel').textContent='2023–24 · '+select.selectedOptions[0].text;
    $('shotMetrics').innerHTML=metric('命中 / 出手',makes+' / '+sub.length,'运动战投篮')+metric('命中率',(100*makes/sub.length).toFixed(1)+'%','FG%');
    const c=$('court'),g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);
    g.save();g.translate(275,420);g.scale(8,-8);g.strokeStyle='#a49bae';g.lineWidth=.18;g.strokeRect(-25,0,50,47);g.strokeRect(-8,0,16,19);
    function arc(x,y,r,a,b){g.beginPath();g.arc(x,y,r,a,b);g.stroke()}
    arc(0,19,6,0,Math.PI);arc(0,5.25,.75,0,2*Math.PI);
    g.beginPath();g.moveTo(-22,0);g.lineTo(-22,14.2);g.moveTo(22,0);g.lineTo(22,14.2);g.stroke();
    arc(0,5.25,23.75,.386,Math.PI-.386);
    sub.forEach(([x,y,hit])=>{if(y<0||y>47)return;g.fillStyle=hit?'#ffcb63b6':'#ada5c075';g.beginPath();g.arc(x,y,.27,0,2*Math.PI);g.fill()});g.restore();
  }
  select.onchange=draw;draw();
}
document.querySelectorAll('[data-league]').forEach(btn=>btn.onclick=()=>setLeague(btn.dataset.league));
$('team').onchange=e=>choose(teams[league].find(t=>t.id===e.target.value));
$('near').onclick=()=>{zoom=true;paintPins();drawMap()};$('all').onclick=()=>{zoom=false;paintPins();drawMap()};
$('back').onclick=()=>{location.hash='atlas';$('team').focus({preventScroll:true});$('atlas').scrollIntoView()};
world.onload=drawMap;world.src=assets+'satellite.jpg';
new ResizeObserver(drawMap).observe($('geo'));
const canadaBorder = [[-122.84,49],[-120,49],[-117.03121,49],[-116.04818,49],[-113,49],[-110.05,49],[-107.05,49],[-104.04826,48.99986],[-100.65,49],[-97.22872,49.0007],[-95.15907,49],[-95.15609,49.38425],[-94.81758,49.38905],[-94.64,48.84],[-94.32914,48.67074],[-93.63087,48.60926],[-92.61,48.45],[-91.64,48.14],[-90.83,48.27],[-89.6,48.01],[-89.272917,48.019808],[-88.378114,48.302918],[-87.439793,47.94],[-86.461991,47.553338],[-85.652363,47.220219],[-84.87608,46.900083],[-84.779238,46.637102],[-84.543749,46.538684],[-84.6049,46.4396],[-84.3367,46.40877],[-84.14212,46.512226],[-84.091851,46.275419],[-83.890765,46.116927],[-83.616131,46.116927],[-83.469551,45.994686],[-83.592851,45.816894],[-82.550925,45.347517],[-82.337763,44.44],[-82.137642,43.571088],[-82.43,42.98],[-82.9,42.43],[-83.12,42.08],[-83.142,41.975681],[-83.02981,41.832796],[-82.690089,41.675105],[-82.439278,41.675105],[-81.277747,42.209026],[-80.247448,42.3662],[-78.939362,42.863611],[-78.92,42.965],[-79.01,43.27],[-79.171674,43.466339],[-78.72028,43.625089],[-77.737885,43.629056],[-76.820034,43.628784],[-76.5,44.018459],[-76.375,44.09631],[-75.31821,44.81645],[-74.867,45.00048],[-73.34783,45.00738],[-71.50506,45.0082],[-71.405,45.255],[-71.08482,45.30524],[-70.66,45.46],[-70.305,45.915],[-69.99997,46.69307],[-69.237216,47.447781],[-68.905,47.185],[-68.23444,47.35486],[-67.79046,47.06636],[-67.79134,45.70281],[-67.13741,45.13753]];
setLeague("NBA");
