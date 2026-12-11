const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('project/src/app.js','utf8');
function replayRuntime(){
  let complete,fail,mounts=0,stops=0,loads=0;
  const data=new Promise((resolve,reject)=>{complete=resolve;fail=reject;});
  const panel={innerHTML:'',attributes:{},setAttribute(k,v){this.attributes[k]=v;},replaceChildren(){this.innerHTML='';}};
  const dialog={open:false,showModal(){this.open=true;}};
  const nodes={shotVisual:panel,shotDialog:dialog,shotDialogTitle:{},retryShots:{}};
  const sandbox={console,$:id=>nodes[id],prefixes:{regular_season:'002'},stageNames:{regular_season:'常规赛'},
    esc:String,era:String,loadBundle(){loads++;return data;},decodeShots:x=>x,mountShotAnimation(){mounts++;return ()=>stops++;},on(id,event,fn){sandbox.closeEvent=fn;}};
  vm.createContext(sandbox);
  vm.runInContext(`let shotContext={pid:'p1',name:'Player One',year:2027,stage:'regular_season',team:'t1',fga:10},shotRequest=0,playerRevision=0,stopAnimation=null;\n`+
    source.slice(source.indexOf('async function openShotReplay()'),source.indexOf('\nfunction renderHistory('))+'\n'+
    source.split('\n').find(line=>line.startsWith("on('shotDialog','close'")),sandbox);
  return {panel,dialog,nodes,complete,fail,open:()=>vm.runInContext('openShotReplay()',sandbox),close(){dialog.open=false;sandbox.closeEvent();},
    changePlayer:()=>vm.runInContext('playerRevision++;shotContext={...shotContext,pid:"p2",name:"Player Two"}',sandbox),
    setNoShots:()=>vm.runInContext('shotContext.fga=0',sandbox),closeEvent:()=>sandbox.closeEvent(),get mounts(){return mounts;},get stops(){return stops;},get loads(){return loads;}};
}
test('loads on demand, mounts current player and releases animation on close',async()=>{
  const r=replayRuntime();assert.equal(r.loads,0);
  const work=r.open();assert.equal(r.dialog.open,true);assert.equal(r.panel.attributes['aria-busy'],'true');
  r.complete({'002/t1/p1':'encoded'});await work;assert.equal(r.mounts,1);assert.equal(r.panel.attributes['aria-busy'],'false');
  r.close();assert.equal(r.stops,1);assert.equal(r.panel.innerHTML,'');
});
test('closing during load prevents a late response from mounting',async()=>{
  const r=replayRuntime(),work=r.open();r.close();r.complete({'002/t1/p1':'encoded'});await work;
  assert.equal(r.mounts,0);assert.equal(r.panel.innerHTML,'');
});
test('changing player during load drops the stale result',async()=>{
  const r=replayRuntime(),work=r.open();r.changePlayer();r.complete({'002/t1/p1':'encoded'});await work;assert.equal(r.mounts,0);
});
test('rapid reopen ignores a queued old close event and mounts the new session',async()=>{
  const r=replayRuntime(),first=r.open();r.dialog.open=false;const second=r.open();r.closeEvent();
  r.complete({'002/t1/p1':'encoded'});await Promise.all([first,second]);assert.equal(r.mounts,1);assert.equal(r.dialog.open,true);
});
test('missing records, unavailable data and zero attempts have recoverable states',async()=>{
  const empty=replayRuntime(),work=empty.open();empty.complete({});await work;assert.equal(empty.mounts,0);assert.match(empty.panel.innerHTML,/没有逐次投篮记录/);
  const failed=replayRuntime(),failure=failed.open();failed.fail(Error('offline'));await failure;assert.equal(typeof failed.nodes.retryShots.onclick,'function');assert.equal(failed.panel.attributes['aria-busy'],'false');
  const zero=replayRuntime();zero.setNoShots();await zero.open();assert.equal(zero.loads,0);assert.equal(zero.dialog.open,false);
});
test('matchup rotation uses minutes per game, excludes no appearances and leaves source order intact',()=>{
  const rows=[['z','Z',2,70],['a','A',10,350],['c','C',1,34],['b','B',20,700],['d','D',30,900],['e','E',2,20],['x','X',0,999]];
  const original=JSON.stringify(rows),sandbox={season:{roster:{regular_season:{team:rows}}},stage:()=> 'regular_season'};
  vm.createContext(sandbox);vm.runInContext(source.slice(source.indexOf('function rotationFor('),source.indexOf('\nfunction renderMatchup(')),sandbox);
  assert.deepEqual(Array.from(sandbox.rotationFor('team'),r=>r[0]),['a','b','z','c','d']);assert.equal(JSON.stringify(rows),original);assert.equal(sandbox.rotationFor('unknown').length,0);
});
