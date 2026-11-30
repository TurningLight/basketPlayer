'use strict';

function mountShotAnimation(panel, encoded) {
  const raw = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
  const input = new DataView(raw.buffer);
  const shots = [];
  for (let i = 0; i + 4 < raw.length; i += 5) {
    const flags = input.getUint8(i + 4);
    shots.push([input.getInt16(i, true) / 10, input.getInt16(i + 2, true) / 10 + 5.25,
      Boolean(flags & 1), Boolean(flags & 2)]);
  }
  const canvas = panel.querySelector('canvas');
  const play = panel.querySelector('[data-play]');
  const filter = panel.querySelector('select');
  const counter = panel.querySelector('output');
  const progress = panel.querySelector('progress');
  const context = canvas.getContext('2d');
  const court = document.createElement('canvas');
  const settled = document.createElement('canvas');
  court.width = settled.width = canvas.width;
  court.height = settled.height = canvas.height;
  const base = court.getContext('2d');
  const dots = settled.getContext('2d');
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let elapsed = 0;
  let prior = null;
  let frame = 0;
  let through = 0;
  let made = 0;
  let slice = [];
  const basket = [0, 5.25, 10];
  const playingMs = 11500;
  const holdMs = 2300;

  function project(x, y, z = 0) {
    const depth = Math.max(0, Math.min(47, y)) / 47;
    return [430 + x * (8 + 7 * depth), 153 + depth * (140 + 194 * depth) - z * (6 + 4 * depth)];
  }

  function line(points, color, width, target = base) {
    target.beginPath();
    points.forEach(([x,y,z], i) => {
      const [sx,sy] = project(x,y,z);
      i ? target.lineTo(sx,sy) : target.moveTo(sx,sy);
    });
    target.strokeStyle = color;
    target.lineWidth = width;
    target.stroke();
  }

  function oval(cx, cy, radius, start, end, color, height = 0) {
    const points = Array.from({length:45}, (_, i) => {
      const angle = start + (end-start)*i/44;
      return [cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius,height];
    });
    line(points, color, 1.4);
  }

  function drawBase() {
    const w = canvas.width, h = canvas.height;
    const gradient = base.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,'#0c1426');
    gradient.addColorStop(.52,'#192946');
    gradient.addColorStop(1,'#0d1421');
    base.fillStyle = gradient;
    base.fillRect(0,0,w,h);
    const corners = [[-25,0],[25,0],[25,47],[-25,47]];
    base.beginPath();
    corners.forEach(([x,y],i)=>{
      const p=project(x,y);
      i ? base.lineTo(...p) : base.moveTo(...p);
    });
    base.closePath();
    const floor = base.createLinearGradient(0,153,0,500);
    floor.addColorStop(0,'#384761');
    floor.addColorStop(.36,'#6e6066');
    floor.addColorStop(1,'#8f7272');
    base.fillStyle = floor;
    base.fill();
    for (let x=-25;x<25;x+=.8) {
      line([[x,0],[x,47]], Math.round(x*5)%3 ? '#edc29b24' : '#10192d40', .7);
      if (Math.round(x*5)%3 === 0) {
        const y = 6 + ((Math.round((x+25)*110)) % 31);
        line([[x,y],[x+.8,y]], '#16182b34', .7);
      }
    }
    const marking='#e0e9ff9c';
    line([...corners,corners[0]],marking,1.6);
    line([[-8,0],[-8,19],[8,19],[8,0]],marking,1.35);
    oval(0,19,6,0,2*Math.PI,marking);
    oval(0,47,6,Math.PI,2*Math.PI,marking);
    const angle=Math.acos(22/23.75);
    const elbow=5.25+23.75*Math.sin(angle);
    line([[22,0],[22,elbow]],marking,1.45);
    line([[-22,0],[-22,elbow]],marking,1.45);
    oval(0,5.25,23.75,angle,Math.PI-angle,marking);
    line([[-3,3.5,9.5],[-3,3.5,13],[3,3.5,13],[3,3.5,9.5],[-3,3.5,9.5]],'#dbe8ffc0',1.75);
    oval(0,5.25,.75,0,2*Math.PI,'#ffd078',10);
  }

  function clearShots() {
    dots.clearRect(0,0,canvas.width,canvas.height);
    through=0;made=0;
  }

  function drawDot(shot) {
    const [x,y,hit]=shot;
    if (y<0 || y>47) return;
    const [px,py]=project(x,y);
    dots.fillStyle=hit ? '#ffeaa7a6' : '#a8d1ff4f';
    dots.beginPath();
    dots.arc(px,py,hit?2.1:1.4,0,2*Math.PI);
    dots.fill();
  }

  function render(ms) {
    const count = Math.min(slice.length, Math.floor(ms / playingMs * slice.length));
    if (count < through) clearShots();
    while (through<count) {
      const shot=slice[through++];
      drawDot(shot);
      if (shot[2]) made++;
    }
    context.drawImage(court,0,0);
    context.drawImage(settled,0,0);
    for (let i=0;i<11;i++) {
      const shot=slice[count+i];
      if (!shot || shot[1]<0 || shot[1]>47) continue;
      const blend = Math.max(0, Math.min(1, ms/playingMs*slice.length-(count+i)+11))/11;
      const strength = Math.sin(blend*Math.PI);
      if (!strength) continue;
      const [sx,sy,hit]=shot;
      const end = hit ? basket : [1.3,4.9,8.2];
      const trail = Array.from({length:26}, (_, k)=>{
        const t=blend*k/25;
        return [sx+(end[0]-sx)*t,sy+(end[1]-sy)*t,end[2]*t+18*Math.sin(Math.PI*t)];
      });
      context.save();
      context.globalAlpha=strength*.8;
      context.shadowColor=hit?'#ffe194':'#a2c4ff';
      context.shadowBlur=13;
      line(trail,hit?'#fff2bd':'#b6d4ff',1.8,context);
      const [x,y]=project(...trail.at(-1));
      context.fillStyle=hit?'#fffbdc':'#daecff';
      context.beginPath();context.arc(x,y,2.8,0,2*Math.PI);context.fill();
      context.restore();
    }
    progress.value=count;
    counter.value=made.toLocaleString()+' / '+count.toLocaleString();
  }

  function tick(now) {
    if (!canvas.isConnected) return;
    if (prior !== null) elapsed = (elapsed + now - prior) % (playingMs + holdMs);
    prior=now;
    render(elapsed);
    if (playing) frame=requestAnimationFrame(tick);
  }

  function restart() {
    cancelAnimationFrame(frame);
    slice=shots.filter(shot=>filter.value==='all' || (filter.value==='three'?shot[3]:!shot[3]));
    progress.max=Math.max(1,slice.length);
    clearShots();
    elapsed=0;prior=null;
    play.textContent=playing?'暂停':'播放';
    render(playing ? 0 : playingMs);
    if (playing) frame=requestAnimationFrame(tick);
  }

  filter.onchange=restart;
  play.onclick=()=>{
    playing=!playing;
    play.textContent=playing?'暂停':'播放';
    cancelAnimationFrame(frame);
    prior=null;
    if (playing) frame=requestAnimationFrame(tick);
  };
  drawBase();
  restart();
  return ()=>cancelAnimationFrame(frame);
}
