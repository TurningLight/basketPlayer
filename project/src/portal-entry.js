'use strict';
// Keep links usable without WebGL and restore the user's context at either entrance.
(()=>{
 const incoming=new URLSearchParams(location.search),context=new URLSearchParams();
 for(const key of ['team','season','stage','player']){
  const value=incoming.get(key);
  if(value&&((key==='stage'&&['regular_season','playoffs','play_in'].includes(value))||(key!=='stage'&&/^\d{1,10}$/.test(value))))context.set(key,value);
 }
 if(!context.has('team'))try{const saved=localStorage.getItem('court-atlas-favorite');if(/^\d{10}$/.test(saved||''))context.set('team',saved);}catch{}
 for(const [id,path] of [['myTeamEntry','my-team.html'],['eventsEntry','events.html']])document.getElementById(id).href=path+(context.size?'?'+context.toString():'');
})();
