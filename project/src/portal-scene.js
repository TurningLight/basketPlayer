// Draw in ball radii so the same composition fits either cover layout.
(() => {
  const canvas = document.getElementById('portalScene');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const letter = canvas.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  let width, height, scale, frame, previous;
  let angle = .55, pitch = .2, drag = null;
  function drawBall() {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, tau);
    ctx.clip();
    ctx.fillStyle = '#f1dba9';
    ctx.fillRect(-1, -1, 2, 2);
    ctx.rotate(-.28);
    // Trace panel seams on a sphere; hide their far side during the spin.
    for (let seam = 0; seam < 4; seam++) {
      ctx.beginPath();
      let visible = false;
      for (let i = 0; i <= 192; i++) {
        const t = i * tau / 192;
        const latitude = seam === 0 ? 0 : seam === 1 ? t : (seam === 2 ? 1 : -1) * (.61 + .21 * Math.cos(2*t));
        const longitude = seam === 1 ? 0 : t;
        const x = Math.cos(latitude) * Math.sin(longitude);
        const y = Math.sin(latitude);
        const z = Math.cos(latitude) * Math.cos(longitude);
        const rotatedZ = z * cos - x * sin;
        if (rotatedZ * cp + y * sp < 0) { visible = false; continue; }
        const px = x * cos + z * sin, py = y * cp - rotatedZ * sp;
        if (visible) ctx.lineTo(px,py); else ctx.moveTo(px,py);
        visible = true;
      }
      ctx.lineWidth = .077;
      ctx.strokeStyle = '#1a2b3b';
      ctx.stroke();
    }
    ctx.restore();
  }
  function paint() {
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.setTransform(scale,0,0,scale,width / 2,height / 2);
    drawBall();
    letter.classList.add('ready');
  }
  function tick(now) {
    const elapsed = previous === undefined ? 0 : (now - previous) / 1000;
    if (!drag) angle = (angle + elapsed * (reduced.matches ? .42 : 1.05)) % tau;
    previous = now;
    paint();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    previous = undefined;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = canvas.width = Math.max(1, Math.round(rect.width * ratio));
    height = canvas.height = Math.max(1, Math.round(rect.height * ratio));
    scale = Math.min(width / 2.05, height / 2.05);
    paint();
    if (!document.hidden) frame = requestAnimationFrame(tick);
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY};
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (drag && drag.id === e.pointerId) drag = null;
  });
  letter.addEventListener('pointermove', e => {
    const rect = letter.getBoundingClientRect();
    if (drag && e.pointerId === drag.id) {
      const radius = scale * rect.width / width;
      angle += (e.clientX - drag.x) / radius;
      pitch = Math.max(-1.4, Math.min(1.4, pitch - (e.clientY - drag.y) / radius));
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  });
  new ResizeObserver(sync).observe(letter);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  sync();
})();
