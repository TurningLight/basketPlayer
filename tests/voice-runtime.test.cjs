const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function runtime({permission,configured=true}={}) {
  const events=[],sockets=[],nodes=[],tracks=[],timers=new Map();let timerId=0,fetches=0;
  class Socket {
    static OPEN=1;
    constructor(){this.readyState=1;this.sent=[];sockets.push(this);}
    send(value){this.sent.push(value);}
    close(){this.readyState=3;}
    emit(data){this.onmessage?.({data:JSON.stringify(data)});}
  }
  const track={stop(){tracks.push('stop');}};
  const stream={getTracks:()=>[track]};
  class Context {
    constructor(){this.state='running';this.destination={};this.audioWorklet={addModule:async()=>{}};}
    resume(){return Promise.resolve();}
    createMediaStreamSource(){return {connect(){},disconnect(){}};}
    createGain(){return {gain:{value:0},connect(){return {connect(){}};},disconnect(){}};}
    close(){this.state='closed';return Promise.resolve();}
  }
  class Node {
    constructor(){nodes.push(this);this.port={postMessage:message=>{if(message.type==='flush')this.port.onmessage({data:{type:'flushed'}});}};}
    connect(){return {connect(){}};}
    disconnect(){}
  }
  const sandbox={window:{},navigator:{mediaDevices:{getUserMedia:()=>permission||Promise.resolve(stream)}},
    AudioContext:Context,AudioWorkletNode:Node,WebSocket:Socket,ArrayBuffer,AbortSignal,Date,Promise,location:{protocol:'http:',host:'localhost'},
    fetch:async()=>{fetches++;return {ok:true,json:async()=>({agent:{asr_configured:configured}})};},
    setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id)};
  vm.runInNewContext(fs.readFileSync('project/src/speech.js','utf8'),sandbox);
  const speech=new sandbox.window.CourtSpeech({onActive:v=>events.push(['active',v]),onPhase:v=>events.push(['phase',v]),onText:v=>events.push(['text',v]),onError:v=>events.push(['error',v]),onFinish:()=>events.push(['finish'])});
  return {speech,sockets,nodes,tracks,events,timers,stream,get fetches(){return fetches;}};
}
test('buffers initial audio; stop before upstream ready still flushes audio before finish',async()=>{
  const r=runtime();await r.speech.start();assert.equal(r.speech.active,true);
  const pcm=new ArrayBuffer(1280);r.nodes[0].port.onmessage({data:pcm});
  r.speech.finish();assert.equal(r.speech.finishing,true);assert.equal(r.sockets[0].sent.length,0);
  assert.ok(r.events.some(e=>e[0]==='finish'));
  r.sockets[0].emit({type:'ready'});
  assert.equal(r.sockets[0].sent[0],pcm);assert.deepEqual(JSON.parse(r.sockets[0].sent[1]),{type:'finish'});
  r.sockets[0].emit({type:'complete',text:'高亮哈登'});await flush();
  assert.ok(r.events.some(e=>e[0]==='text'&&e[1]==='高亮哈登'));assert.equal(r.timers.size,0);assert.equal(r.speech.active,false);
});
test('multiple recordings reuse cached configuration; delayed events cannot affect new recording',async()=>{
  const r=runtime();await r.speech.prepare();await r.speech.start();r.sockets[0].emit({type:'ready'});
  const stale=r.sockets[0].onmessage;r.speech.finish();r.sockets[0].emit({type:'complete',text:'查看On-Off'});
  await r.speech.start();assert.equal(r.fetches,1);stale({data:JSON.stringify({type:'error',message:'old event'})});
  assert.equal(r.speech.active,true);assert.equal(r.events.filter(e=>e[0]==='error').length,0);await r.speech.cleanup();
});
test('empty transcripts release microphone and permit a new recording',async()=>{
  const r=runtime();await r.speech.start();r.sockets[0].emit({type:'ready'});r.speech.finish();r.sockets[0].emit({type:'complete',text:''});
  assert.ok(r.events.some(e=>e[0]==='error'&&e[1].includes('没有识别')));assert.equal(r.speech.finishing,false);
  await r.speech.start();assert.equal(r.speech.active,true);await r.speech.cleanup();
});
test('permission denied and cancellation during permission release late stream',async()=>{
  const denied=runtime({permission:Promise.reject(Object.assign(new Error('denied'),{name:'NotAllowedError'}))});
  await denied.speech.start();assert.ok(denied.events.some(e=>e[0]==='error'&&e[1].includes('权限')));
  let resolve;const r=runtime({permission:new Promise(done=>resolve=done)});
  const starting=r.speech.start();await flush();await r.speech.cleanup();resolve(r.stream);await starting;
  assert.ok(r.tracks.length);assert.equal(r.speech.active,false);assert.equal(r.nodes.length,0);
});
test('worklet batches 40ms and flushes final partial packet without losing samples',()=>{
  let Processor;const packets=[];
  class Base {constructor(){this.port={postMessage:value=>packets.push(value)};}}
  vm.runInNewContext(fs.readFileSync('project/src/pcm-worklet.js','utf8'),{AudioWorkletProcessor:Base,sampleRate:48000,Int16Array,registerProcessor:(_,p)=>Processor=p});
  const worklet=new Processor();for(let i=0;i<100;i++)worklet.process([[new Float32Array(128).fill(.5)]]);
  worklet.port.onmessage({data:{type:'flush'}});
  const audio=packets.filter(p=>p.byteLength),samples=audio.reduce((n,p)=>n+p.byteLength/2,0);
  assert.equal(audio.length,7);assert.ok(Math.abs(samples-12800/3)<2);assert.equal(packets.at(-1).type,'flushed');
});
