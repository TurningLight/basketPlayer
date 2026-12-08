'use strict';
// Keep links usable without WebGL and restore the user's context at either entrance.
(()=>{
 const incoming=new URLSearchParams(location.search),context=new URLSearchParams();
 for(const key of ['team','season','stage','player']){
  const value=incoming.get(key);
  if(value&&((key==='stage'&&['regular_season','playoffs','play_in'].includes(value))||(key!=='stage'&&/^\d{1,10}$/.test(value))))context.set(key,value);
 }
 if(!context.has('team'))try{const saved=localStorage.getItem('court-atlas-favorite');if(/^\d{10}$/.test(saved||''))context.set('team',saved);}catch{}
 for(const [id,path] of [['myTeamEntry','my-team.html'],['voiceEntry','voice.html'],['eventsEntry','events.html']])document.getElementById(id).href=path+(context.size?'?'+context.toString():'');
})();

document.querySelectorAll('.portal-button').forEach(link => {
  link.addEventListener('pointerdown', event => {
    if (event.button !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bounds = link.getBoundingClientRect();
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.left = (event.clientX - bounds.left) + 'px';
    ripple.style.top = (event.clientY - bounds.top) + 'px';
    ripple.setAttribute('aria-hidden', 'true');
    link.appendChild(ripple);
    setTimeout(() => ripple.remove(), 550);
  });
});
