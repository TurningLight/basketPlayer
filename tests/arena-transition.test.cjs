const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function runtime({path='/',ticket=null,reduced=false,blocked=false}={}) {
  const hooks={},windowHooks={},linkHooks={},timers=new Map(),storage=new Map();let timer=0,focus=0,overlay=null;
  const target='http://localhost/voice.html?team=1610612747&season=2025';
  if(ticket)storage.set('court-atlas-arena-entry',JSON.stringify(ticket));
  const main={inert:false,setAttribute(){this.inert=true;},removeAttribute(){this.inert=false;}};
  const link={href:target,target:'',hasAttribute:()=>false,focus:()=>focus++,addEventListener:(name,fn)=>linkHooks[name]=fn};
  const root={dataset:{}};
  const document={documentElement:root,readyState:'loading',head:{append(){}},body:{append(node){overlay=node;}},
    addEventListener:(name,fn)=>hooks[name]=fn,getElementById:id=>id==='voiceEntry'&&path==='/'?link:null,
    querySelector:()=>main,createElement:()=>({setAttribute(){},remove(){overlay=null;}})};
  const navigation=[];
  const context={document,window:{addEventListener:(name,fn)=>windowHooks[name]=fn},location:{href:'http://localhost'+path,pathname:path,origin:'http://localhost',assign:href=>navigation.push(href)},
    Date,URL,JSON,matchMedia:()=>({matches:reduced}),sessionStorage:{getItem:k=>storage.get(k),removeItem:k=>storage.delete(k),setItem:(k,v)=>{if(blocked)throw Error('unavailable');storage.set(k,v);}},
    setTimeout:(fn,ms)=>{timers.set(++timer,{fn,ms});return timer;},clearTimeout:id=>timers.delete(id)};
  vm.runInNewContext(fs.readFileSync('project/src/arena-transition.js','utf8'),context);hooks.DOMContentLoaded();
  function click(extra={}){const event={button:0,preventDefault(){this.defaultPrevented=true;},...extra};linkHooks.click?.(event);return event;}
  return {click,root,main,storage,timers,navigation,hooks,windowHooks,target,get overlay(){return overlay;},get focus(){return focus;}};
}
test('normal entry covers once, preserves context, and navigates after 645ms',()=>{
  const r=runtime(),e=r.click();assert.equal(e.defaultPrevented,true);assert.equal(r.root.dataset.arena,'leaving');assert.equal(r.main.inert,true);
  r.click();assert.equal([...r.timers.values()].filter(t=>t.ms===645).length,1);
  assert.equal(JSON.parse(r.storage.get('court-atlas-arena-entry')).url,r.target);
  [...r.timers.values()].find(t=>t.ms===645).fn();assert.deepEqual(r.navigation,[r.target]);
});
test('reduced motion, modified clicks and unavailable storage retain native links',()=>{
  for(const opts of [{reduced:true},{blocked:true}]){const r=runtime(opts);assert.notEqual(r.click().defaultPrevented,true);assert.equal(r.overlay,null);}
  for(const event of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{button:1}]){const r=runtime();assert.notEqual(r.click(event).defaultPrevented,true);assert.equal(r.overlay,null);}
});
test('escape cancels navigation, removes overlay and restores focus',()=>{
  const r=runtime();r.click();r.hooks.keydown({key:'Escape'});assert.equal(r.timers.size,0);assert.equal(r.main.inert,false);assert.equal(r.overlay,null);assert.equal(r.focus,1);assert.equal(r.storage.size,0);
});
test('arrival consumes a fresh ticket exactly once and clears itself',()=>{
  const r=runtime({path:'/voice.html',ticket:{url:'http://localhost/voice.html',at:Date.now()}});
  assert.equal(r.root.dataset.arena,'revealing');assert.equal(r.storage.size,0);
  [...r.timers.values()].find(t=>t.ms===1140).fn();assert.equal(r.overlay,null);assert.equal(r.root.dataset.arena,undefined);
  assert.equal(runtime({path:'/voice.html'}).overlay,null);
  assert.equal(runtime({path:'/voice.html',ticket:{url:'http://localhost/voice.html',at:Date.now()-10000}}).overlay,null);
});
test('browser back restores the homepage without a stuck curtain or inert controls',()=>{
  const r=runtime();r.click();r.windowHooks.pagehide();r.windowHooks.pageshow({persisted:true});assert.equal(r.overlay,null);assert.equal(r.main.inert,false);assert.equal(r.timers.size,0);
});
