'use strict';

function decodeShots(encoded) {
  const raw = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
  const input = new DataView(raw.buffer);
  const shots = [];
  for (let i = 0; i + 4 < raw.length; i += 5) {
    const flags = input.getUint8(i + 4);
    shots.push([input.getInt16(i, true) / 10, input.getInt16(i + 2, true) / 10 + 5.25,
      Boolean(flags & 1), Boolean(flags & 2)]);
  }
  return shots;
}

// One illustrative launch site per reported group, never inferred player coordinates.
function cbaShotSummary(made, attempts, zones) {
  if (!Number.isInteger(attempts) || !Number.isInteger(made) ||
      made < 0 || made > attempts || attempts <= 0) return [];
  const sites={'篮下限制区':[2,7], '中距离及其他两分':[-10,17], '三分':[13,27]};
  let groups=Object.entries(zones || {}).filter(([label])=>sites[label]);
  let restMade=made, restAttempts=attempts;
  for (const [, [m,a]] of groups) { restMade-=m; restAttempts-=a; }
  if (restMade<0 || restAttempts<restMade || groups.some(([, [m,a]])=>m<0 || m>a)) {
    groups=[]; restMade=made; restAttempts=attempts;
  }
  if (restAttempts) groups.push(['未分区',[restMade,restAttempts]]);
  const shots=[];
  for (const [label,[m,a]] of groups) {
    const [x,y]=sites[label] || [0,19];
    for (let i=0;i<a;i++) {
      const hit=Math.floor((i+1)*m/a)>Math.floor(i*m/a);
      shots.push([x,y,hit,label==='三分',label,(i+.5)/a]);
    }
  }
  return shots.sort((a,b)=>a[5]-b[5]);
}

function mountShotAnimation(panel, shots) {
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
  // Paint once at higher resolution so overlapping attempts reuse the same glyph.
  const ballSprite = document.createElement('canvas');
  ballSprite.width = ballSprite.height = 48;
  const brush = ballSprite.getContext('2d');
  brush.fillStyle='#ffe39a';
  brush.beginPath();
  brush.arc(24,24,18,0,2*Math.PI);
  brush.fill();
  brush.save();
  brush.clip();
  brush.fillStyle='#ecc36d';
  brush.beginPath();
  brush.moveTo(4,38);
  brush.quadraticCurveTo(33,41,41,15);
  brush.lineTo(48,48);
  brush.lineTo(4,48);
  brush.fill();
  brush.strokeStyle='#95662e';
  brush.lineWidth=2.7;
  brush.beginPath();
  brush.moveTo(20,5);
  brush.quadraticCurveTo(15,24,29,43);
  brush.moveTo(5,30);
  brush.quadraticCurveTo(26,16,43,24);
  brush.stroke();
  brush.restore();
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let elapsed = 0;
  let prior = null;
  let frame = 0;
  let through = 0;
  let made = 0;
  let slice = [];
  const basket = [0, 5.25, 10];
  const flightMs = 1160;
  const impactMs = 340;
  let launchMs = 100;
  const duration = () => slice.length ? (slice.length-1)*launchMs+flightMs+impactMs : 0;
  let zoom = 1;
  const status = panel.querySelector("[data-shot-status]");
  const holdMs = 2300;

  function project(x, y, z = 0) {
    const depth = Math.max(0, Math.min(47, y)) / 47;
    return [430 + zoom * x * (8 + 7 * depth), 153 + zoom * (depth * (140 + 194 * depth) + (y - depth * 47) * 7 - z * (6 + 4 * depth))];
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
    gradient.addColorStop(0,'#100e0e');
    gradient.addColorStop(.52,'#242022');
    gradient.addColorStop(1,'#100e10');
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
    floor.addColorStop(0,'#453724');
    floor.addColorStop(.36,'#634c38');
    floor.addColorStop(1,'#886950');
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

    const [px,py]=project(x,y);
    dots.fillStyle=hit ? '#ffeaa7a6' : '#a8d1ff4f';
    dots.beginPath();
    dots.arc(px,py,hit?3.2:1.8,0,2*Math.PI);
    if (hit) { dots.strokeStyle="#ffdc8388"; dots.lineWidth=.85; dots.stroke(); } else dots.fill();
  }

  const apexCache = new WeakMap();
  function drawAttempt(shot, age) {
    const [sx, sy, hit] = shot;
    const [bx, by, bz] = basket;
    const t = Math.min(1, age / flightMs);
    const release = 4.8;
    const height = 4 + Math.min(13, Math.hypot(sx-bx, sy-by) * .42);
    function point(u) {
      return [sx + ((hit ? bx : bx+1.05)-sx)*u, sy+(by-sy)*u,
        release*(1-u) + bz*u + 4*height*u*(1-u)];
    }
    const color = hit ? '#ffd078' : '#a7ccff';
    const [originX, originY] = project(sx, sy);
    context.save();
    if (age < 560) {
      const pulse = age / 560;
      context.globalAlpha = .68*(1-pulse)**2;
      context.strokeStyle = color;
      context.lineWidth = 1.25;
      context.beginPath();
      context.ellipse(originX, originY, 4+19*pulse, 2+8*pulse, 0, 0, Math.PI*2);
      context.stroke();
    }
    // Use the visible apex: perspective shifts it relative to maximum world height.
    let apex = apexCache.get(shot);
    if (apex === undefined) {
      let top = Infinity;
      apex = 0;
      for (let k=0; k<=48; k++) {
        const u = k/48;
        const y = project(...point(u))[1];
        if (y < top) { top = y; apex = u; }
      }
      apexCache.set(shot,apex);
    }
    function trail(start,end,fade) {
      const head = Math.min(t,end);
      if (head <= start || fade >= 1) return;
      const stops = Math.max(2,Math.ceil(36*(head-start)));
      const path = Array.from({length:stops+1},(_,k)=>point(start+(head-start)*k/stops));
      let ink = color;
      if (fade > 0) {
        const gradient = context.createLinearGradient(...project(...point(start)),...project(...point(end)));
        const front = 1.4*fade;
        const clamp = value => Math.max(0,Math.min(1,value));
        gradient.addColorStop(clamp(front-.4),color+'00');
        gradient.addColorStop(clamp(front),color);
        ink = gradient;
      }
      context.globalAlpha = (hit ? .62 : .30)*(1-fade);
      line(path,ink,hit?1.05:.8,context);
    }
    const riseFadeStart = apex*.9;
    trail(0,apex,Math.max(0,(t-riseFadeStart)/Math.min(.23,1-riseFadeStart)));
    trail(apex,1,Math.max(0,(age-flightMs)/impactMs));
    // Keep the arrival tangent for a short follow-through through the hoop.
    const follow = Math.min(1, Math.max(0,(age-flightMs)/150));
    if (follow < 1) {
      const [x,y] = project(...point(t));
      const [prevX,prevY] = project(...point(Math.max(0,t-.025)));
      const dx=x-prevX, dy=y-prevY;
      const scale=Math.max(1,Math.hypot(dx,dy)/7);
      const ballX=x+follow*dx/scale, ballY=y+follow*dy/scale;
      const depth=Math.min(1,Math.max(0,(sy*(1-t)+by*t)/47));
      const radius=(4.2+1.6*depth)*(1-.32*follow);
      context.globalAlpha = 1-follow;
      const size=radius*48/18;
      context.save();
      context.translate(ballX,ballY);
      context.rotate(-.45+2.6*t);
      context.drawImage(ballSprite,-size/2,-size/2,size,size);
      context.restore();
    }
    if (age > flightMs) {
      const fade = (age-flightMs)/impactMs;
      const [x,y] = project(...point(1));
      context.globalAlpha = .65*(1-fade)**2;
      context.beginPath();
      context.ellipse(x,y,4+6*fade,2+3*fade,0,0,Math.PI*2);
      context.strokeStyle=color;
      context.stroke();
    }
    context.restore();
  }

  function render(ms) {
    const latest = Math.min(slice.length-1, Math.floor(ms/launchMs));
    const first = Math.max(0, Math.ceil((ms-flightMs-impactMs)/launchMs));
    const count = Math.max(0, Math.min(slice.length, 1+Math.floor((ms-flightMs)/launchMs)));
    if (count < through) clearShots();
    while (through<count) {
      const shot=slice[through++];
      drawDot(shot);
      if (shot[2]) made++;
    }
    context.drawImage(court,0,0);
    context.drawImage(settled,0,0);
    for (let i=first; i<=latest; i++) drawAttempt(slice[i], ms-i*launchMs);
    const message = !slice.length ? '暂无该类型出手' :
      count === slice.length ? '回放完成' : '已出手 '+(latest+1)+' / '+slice.length;
    if (status.textContent !== message) status.textContent=message;
    progress.value=count;
    counter.value='命中 '+made+' / 出手 '+count;
  }
  function tick(now) {
    if (!canvas.isConnected) return;
    if (prior !== null) elapsed = (elapsed + now - prior) % (duration() + holdMs);
    prior=now;
    render(elapsed);
    if (playing && slice.length) frame=requestAnimationFrame(tick);
  }

  function restart() {
    cancelAnimationFrame(frame);
    slice=shots.filter(shot=>filter.value==='all' || (shot[4] ? shot[4]===filter.value :
      (filter.value==='three'?shot[3]:!shot[3])));
    launchMs=Math.max(42, Math.min(180, 10000/Math.max(1,slice.length)));
    zoom=1;
    for (const [x,y] of slice) {
      const [px,py]=project(x,y);
      zoom *= Math.min(1,410/Math.max(1,Math.abs(px-430)),345/Math.max(1,py-153));
    }
    drawBase();
    progress.max=Math.max(1,slice.length);
    clearShots();
    elapsed=0;prior=null;
    play.textContent=playing?'暂停':'播放';
    render(playing ? 0 : duration());
    if (playing && slice.length) frame=requestAnimationFrame(tick);
  }

  filter.onchange=restart;
  play.onclick=()=>{
    playing=!playing;
    play.textContent=playing?'暂停':'播放';
    cancelAnimationFrame(frame);
    prior=null;
    if (playing && slice.length) frame=requestAnimationFrame(tick);
  };
  drawBase();
  restart();
  return ()=>cancelAnimationFrame(frame);
}
