'use strict';
// One bounded, same-tab transition. Native links remain the fallback.
(() => {
  const root=document.documentElement,key='court-atlas-arena-entry';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let arriving=false,pending=false,overlay=null,navigateTimer=0,cleanupTimer=0;
  try {
    const raw=sessionStorage.getItem(key);
    if(raw) {
      const ticket=JSON.parse(raw);
      if(new URL(ticket.url).pathname===location.pathname) {
        sessionStorage.removeItem(key);
        arriving=Date.now()-ticket.at>=0&&Date.now()-ticket.at<8000&&!reduced.matches;
      }
    }
  }catch{}
  if(arriving) {
    root.dataset.arena='arriving';
    // Never let a failed or slow remaining script leave an opaque page.
    cleanupTimer=setTimeout(reset,2700);
  }
  function reset() {
    clearTimeout(navigateTimer);clearTimeout(cleanupTimer);
    delete root.dataset.arena;
    overlay?.remove();overlay=null;pending=false;
    document.querySelector('main')?.removeAttribute('inert');
  }
  function surface() {
    if(overlay)return overlay;
    overlay=document.createElement('div');
    overlay.className='arena-transition';overlay.setAttribute('aria-hidden','true');
    overlay.innerHTML='<div class="arena-shutter arena-shutter-left"></div><div class="arena-shutter arena-shutter-right"></div>'+
      '<div class="arena-seam"></div><div class="arena-signature"><svg class="arena-mic" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="24" y="8" width="16" height="31" rx="8"/><path d="M16 29v4a16 16 0 0 0 32 0v-4M32 49v8m-9 0h18"/></svg><span class="arena-wordmark">COURT ATLAS</span><span class="arena-script" lang="en">Say what you wanna</span></div>';
    document.body.append(overlay);return overlay;
  }
  function ready() {
    if(arriving) {
      surface();root.dataset.arena='revealing';
      cleanupTimer=setTimeout(reset,1140);
    }
    const link=document.getElementById('voiceEntry');
    if(!link)return;
    // Hint only after intent; no API/ASR or microphone work is started here.
    let warmed=false;
    function warm() {
      if(warmed)return;warmed=true;
      const hint=document.createElement('link');hint.rel='prefetch';hint.href=link.href;document.head.append(hint);
    }
    link.addEventListener('pointerenter',warm,{once:true});link.addEventListener('focus',warm,{once:true});
    link.addEventListener('click',event=>{
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==='_blank'||link.hasAttribute('download'))return;
      if(reduced.matches)return;
      const target=new URL(link.href,location.href);
      if(target.origin!==location.origin)return;
      if(pending){event.preventDefault();return;}
      // If session storage is unavailable, use immediate native navigation.
      try{sessionStorage.setItem(key,JSON.stringify({url:target.href,at:Date.now()}));}catch{return;}
      event.preventDefault();pending=true;warm();surface();
      document.querySelector('main')?.setAttribute('inert','');
      root.dataset.arena='leaving';
      const go=()=>{navigateTimer=0;location.assign(target.href);};
      navigateTimer=setTimeout(go,645);
      cleanupTimer=setTimeout(reset,3300);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
  window.addEventListener('pageshow',event=>{if(event.persisted)reset();});
  window.addEventListener('pagehide',()=>{
    clearTimeout(navigateTimer);clearTimeout(cleanupTimer);
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&pending&&navigateTimer){try{sessionStorage.removeItem(key);}catch{}reset();linkFocus();}
  });
  function linkFocus(){document.getElementById('voiceEntry')?.focus();}
})();
