'use strict';

function mountComparisonMap(host){
  const world=new Image();
  host.innerHTML='<h2>球队主场地图</h2><div class="geo" id="geo"><canvas id="map" aria-label="NBA 球队主场卫星地图"></canvas><div class="pinlayer" id="pins"></div><a class="attribution" href="https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/">NASA Blue Marble</a></div>';
  function venueInfo(id){
    const venue=clubs[id];
    const historic={
    '1610612751': year <= 2012 ? ['纽瓦克',-74.171,40.733] : null,
    '1610612744': year <= 2019 ? ['奥克兰',-122.203,37.750] : null,
    '1610612758': year <= 2016 ? ['萨克拉门托',-121.519,38.649] : null,
    '1610612765': year <= 2017 ? ['奥本山',-83.246,42.697] : null,
    '1610612746': year < 2025 ? ['洛杉矶',-118.267,34.043] : null,
    }[id];
    return {...info(id),city:historic?.[0]||venue?.[1],lon:historic?.[1]??venue?.[3],lat:historic?.[2]??venue?.[4]};
  }
  function filterTeam(id){
    const select=$('eventsTeam');
    select.value=select.value===id?'':id;
    select.dispatchEvent(new Event('change'));
  }
  let mapBounds = null;
  function nationalBounds() {
    return [-129,23,-64,51];
  }
  function extent() {
    if (mapBounds) return mapBounds;
    return nationalBounds();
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
    {
      ctx.beginPath();
      canadaBorder.forEach(([lon,lat],i)=>{const [x,y]=position(lon,lat,b); if(i===0)ctx.moveTo(x*w,y*h);else ctx.lineTo(x*w,y*h)});
      ctx.strokeStyle='rgba(255,239,205,.86)';ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.stroke();ctx.setLineDash([]);
      if(!mapBounds){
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
    if (!season || host.hidden) return;
    const wrap=$('pins');
    closeCluster();
    wrap.replaceChildren();
    const width=wrap.clientWidth, height=wrap.clientHeight;
    const groups=[];
    for (const team of Object.keys(season.teams).map(venueInfo)) {
      if (team.lon == null) continue;
      const [x,y]=position(team.lon,team.lat,extent());
      if (x<0||y<0||x>1||y>1) continue;
      const nearby=groups.find(group=>Math.hypot((group.x-x)*width,(group.y-y)*height)<31);
      if (nearby) nearby.teams.push(team);
      else groups.push({x,y,teams:[team]});
    }
    for (const group of groups) {
      const team=group.teams.find(t=>t.id===$('eventsTeam').value) || group.teams[0];
      const button=document.createElement('button');
      button.className='pin';
      button.style.left=100*group.x+'%';
      button.style.top=100*group.y+'%';
      button.dataset.city=team.city;
      button.setAttribute('aria-pressed',String(group.teams.some(t=>t.id===$('eventsTeam').value)));
      button.innerHTML=pinMarkup(team.name,team.badge);
      if (group.teams.length>1) {
        button.classList.add('cluster');
        button.innerHTML+= '<span>'+group.teams.length+'</span>';
        button.title=group.teams.map(t=>t.name).join('、');
        button.setAttribute('aria-label','选择附近的 '+group.teams.length+' 支球队');
        button.setAttribute('aria-expanded','false');
        button.onclick=()=>openCluster(group.teams,button);
      } else {
        button.setAttribute('aria-label',team.name+' · '+team.city);
        button.onclick=()=>filterTeam(team.id);
      }
      wrap.append(button);
    }
  }

  function closeCluster() {
    $('geo').querySelector('.cluster-options')?.remove();
    $('pins').querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded','false');
  }

  function openCluster(teams,anchor) {
    const wasOpen=anchor.getAttribute('aria-expanded')==='true';
    closeCluster();
    if (wasOpen) return;
    const geo=$('geo');
    const menu=document.createElement('div');
    menu.className='cluster-options';
    menu.setAttribute('role','group');
    menu.setAttribute('aria-label','选择附近球队');
    anchor.setAttribute('aria-expanded','true');
    for (const team of teams) {
      const button=document.createElement('button');
      button.innerHTML=pinMarkup(team.name,team.badge);
      button.title=team.name+' · '+team.city;
      button.setAttribute('aria-label',button.title);
      button.setAttribute('aria-pressed',String(team.id===$('eventsTeam').value));
      button.onclick=()=>filterTeam(team.id);
      menu.append(button);
    }
    geo.append(menu);
    const x=anchor.offsetLeft,y=anchor.offsetTop,gap=anchor.offsetHeight/2+6;
    menu.style.left=Math.max(4,Math.min(x-menu.offsetWidth/2,geo.clientWidth-menu.offsetWidth-4))+'px';
    menu.style.top=Math.max(4,Math.min(y+gap+menu.offsetHeight<=geo.clientHeight-4 ?
      y+gap : y-gap-menu.offsetHeight,geo.clientHeight-menu.offsetHeight-4))+'px';
    menu.onkeydown=e=>{if(e.key==='Escape'){closeCluster();anchor.focus()}};
    menu.firstChild.focus({preventScroll:true});
  }
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('.cluster-options,.pin.cluster')) closeCluster();
  });

  const mapCanvas=$('map');
  let mapFrame=0, drag=null;
  function refreshMap() {
    $('geo').querySelector('.cluster-options')?.remove();
    if (!mapFrame) mapFrame=requestAnimationFrame(()=>{
      mapFrame=0; drawMap(); paintPins();
    });
  }
  function setMapBounds(west,north,width,height) {
    west=Math.max(-180,Math.min(180-width,west));
    north=Math.max(-90+height,Math.min(90,north));
    mapBounds=[west,north-height,west+width,north];
    refreshMap();
  }
  function zoomMap(factor,x=.5,y=.5) {
    if (!selected) return;
    const [w,s,e,n]=extent(), home=nationalBounds();
    const width=Math.max((home[2]-home[0])/20,Math.min((home[2]-home[0])*2,(e-w)*factor));
    const height=(n-s)*width/(e-w);
    setMapBounds(w+x*(e-w-width),n-y*(n-s-height),width,height);
  }
  $('geo').addEventListener('wheel',event=>{
    if (!selected || event.target.closest('.cluster-options,.attribution')) return;
    event.preventDefault();
    const rect=mapCanvas.getBoundingClientRect();
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?rect.height:1);
    zoomMap(Math.exp(Math.max(-.6,Math.min(.6,delta*.002))),
      (event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height);
  },{passive:false});
  mapCanvas.onpointerdown=event=>{
    if (!selected || drag || event.button!==0) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,bounds:extent()};
    mapCanvas.setPointerCapture(event.pointerId);
    mapCanvas.classList.add('dragging');
  };
  mapCanvas.onpointermove=event=>{
    if (!drag || event.pointerId!==drag.id) return;
    const [w,s,e,n]=drag.bounds;
    setMapBounds(w-(event.clientX-drag.x)*(e-w)/mapCanvas.clientWidth,
      n+(event.clientY-drag.y)*(n-s)/mapCanvas.clientHeight,e-w,n-s);
  };
  mapCanvas.onlostpointercapture=()=>{drag=null;mapCanvas.classList.remove('dragging')};

  world.onload=refreshMap;
  world.src='assets/satellite.jpg';
  new ResizeObserver(refreshMap).observe(host);
  return refreshMap;
}
