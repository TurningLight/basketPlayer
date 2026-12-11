'use strict';
// Reference: a rotating, deeply deforming surface made of pale violet points.
// Canvas keeps this self-contained, with no GPU or external library requirement.
(() => {
  const canvas = document.getElementById('voiceParticles');
  const scene = document.getElementById('particleScene');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const particleColor = getComputedStyle(canvas).getPropertyValue('--particle-color').trim() || '#c5b6ee';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 700px)');
  const tau = Math.PI * 2;
  let width = 1, height = 1, ratio = 1, frame = 0, previous = 0, time = 0;
  let energy = 0, targetEnergy = 0, pointerX = 0, pointerY = 0;
  let points = [];
  const projected = [];
  // Even longitudinal rows make the points read as a continuous woven skin.
  function build() {
    points = [];
    const rows = compact.matches ? 62 : 84;
    for (let row = 1; row < rows; row++) {
      const v = Math.PI * row / rows;
      const count = Math.max(12, Math.round(Math.sin(v) * rows * 1.8));
      for (let i = 0; i < count; i++) {
        const u = tau * (i + (row % 2) * .5) / count;
        points.push({ u, v, sv: Math.sin(v), cv: Math.cos(v) });
      }
    }
  }
  function paint() {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const angle = time * .23 + pointerX * .32;
    const tilt = -.25 + Math.sin(time * .32) * .28 + pointerY * .2;
    const ca = Math.cos(angle), sa = Math.sin(angle), ct = Math.cos(tilt), st = Math.sin(tilt);
    // Reserve space for the larger lobes and axial stretch at every phase.
    const scale = Math.min(width * .27, height * .27);
    const stretchX = 1 + Math.sin(time * .72) * .19;
    const stretchY = 1.08 + Math.cos(time * .63) * .18;
    projected.length = 0;
    for (const p of points) {
      const wave = Math.sin(p.u * 3 + time * .92) * Math.pow(p.sv, 2) * .30 + Math.cos(p.v * 4 - time * .74) * .16;
      const voice = energy * .16 * Math.sin(p.u * 5 + p.v * 7 - time * 3);
      const r = 1 + wave + voice;
      const twist = p.cv * Math.sin(time * .54) * .7;
      const longitude = p.u + twist;
      const x = p.sv * Math.cos(longitude) * r * stretchX;
      const y = p.cv * r * stretchY;
      const z = p.sv * Math.sin(longitude) * r;
      const rx = x * ca + z * sa;
      const rz = z * ca - x * sa;
      const ry = y * ct - rz * st;
      const depth = rz * ct + y * st;
      const perspective = 3.8 / (3.8 - depth);
      // Back points remain dimly visible, keeping the reference's airy volume.
      projected.push({ x: width / 2 + rx * scale * perspective, y: height / 2 + ry * scale * perspective,
        z: depth, alpha: .18 + (depth + 1.3) / 2.6 * .72,
        size: (.65 + (depth + 1.3) * .26) * Math.min(1, width / 430) });
    }
    projected.sort((a, b) => a.z - b.z);
    ctx.fillStyle = particleColor;
    for (const p of projected) {
      ctx.globalAlpha = Math.min(1, p.alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(.45, p.size), 0, tau);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function tick(now) {
    frame = 0;
    if (document.hidden || reduced.matches) return;
    if (!previous) previous = now;
    const delta = now - previous;
    if (delta >= 1000 / 30) {
      time += Math.min(delta, 80) / 1000;
      previous = now;
      energy += (targetEnergy - energy) * .09;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = 0; previous = 0;
    paint();
    if (!document.hidden && !reduced.matches) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height;
    ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    paint();
  }
  scene.classList.add('has-canvas');
  build(); resize(); sync();
  new ResizeObserver(resize).observe(scene);
  scene.addEventListener('pointermove', event => {
    if (reduced.matches || event.pointerType === 'touch') return;
    const rect = scene.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / rect.width - .5;
    pointerY = (event.clientY - rect.top) / rect.height - .5;
  });
  scene.addEventListener('pointerleave', () => { pointerX = pointerY = 0; });
  document.addEventListener('voice-preview-state', event => {
    targetEnergy = event.detail === 'listening' ? 1 : event.detail === 'processing' ? .55 : 0;
    if (reduced.matches) { energy = targetEnergy; paint(); }
  });
  reduced.addEventListener('change', sync);
  compact.addEventListener('change', () => { build(); resize(); });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { cancelAnimationFrame(frame); frame = 0; });
  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
})();
