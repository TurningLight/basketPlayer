'use strict';

const venueFacts = {
  19882585: ['40 Bay Street · 多伦多', null, 29],
  107011057: ['北京市海淀区复兴路 69 号', null, 28],
  579646390: ['1 Warriors Way · 旧金山', '18,064 席', 38.1]
};

function mountVenue(container, venue) {
  const [id, ring] = footprints[venue];
  const [address, capacity, height] = venueFacts[id];
  const dialog = document.createElement('details');
  dialog.className = 'arena-model';
  dialog.innerHTML = '<summary>球馆外观与地址</summary><p></p><canvas width="640" height="350" aria-label="球馆可旋转外观"></canvas>'+
    '<div class="filters"><label>旋转角度 <input type="range" min="0" max="360" value="32" aria-label="旋转球馆角度"></label></div>'+
    '<p class="caption">建筑轮廓 © <a href="https://www.openstreetmap.org/way/'+id+'">OpenStreetMap 贡献者</a> · '+
    (id===579646390?'高度约 38.1 米':'高度采用示意比例')+'</p>';
  dialog.querySelector('p').textContent = address + (capacity ? ' · 篮球容量 '+capacity : '');
  const canvas = dialog.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const slider = dialog.querySelector('input');
  const radius = Math.max(...ring.map(([x,y])=>Math.hypot(x,y)));
  const scale = 225 / radius;
  function draw() {
    const angle=Number(slider.value)*Math.PI/180;
    const cosine=Math.cos(angle), sine=Math.sin(angle);
    const rotate = ([x,y])=>[x*cosine-y*sine,x*sine+y*cosine];
    const ringRotated = ring.map(rotate);
    const project = ([x,y],z=0)=>[320+x*scale,215+y*scale*.5-z*scale*.75];
    function path(points, fill, stroke) {
      ctx.beginPath();
      points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));
      ctx.closePath();
      ctx.fillStyle=fill;
      ctx.fill();
      ctx.strokeStyle=stroke;
      ctx.stroke();
    }
    const gradient = ctx.createLinearGradient(0,0,0,350);
    gradient.addColorStop(0,'#172640');
    gradient.addColorStop(1,'#101423');
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,640,350);
    path([[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]].map(p=>project(rotate(p))),
      '#2a3449','#546686');
    const edges=ringRotated.slice(0,-1).map((a,i)=>[a,ringRotated[i+1]]);
    edges.sort(([a,b],[c,d])=>a[1]+b[1]-c[1]-d[1]);
    for (const [a,b] of edges) {
      const shade = Math.abs(a[1]-b[1])/Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));
      path([project(a),project(b),project(b,height),project(a,height)],'hsl(221 25% '+(33+18*shade)+'%)','#273c56');
    }
    path(ringRotated.map(p=>project(p,height)),'#c0bfc7','#e2decd');
  }
  slider.oninput=draw;
  draw();
  container.append(dialog);
}
