'use strict';
window.CourtSpeech=class {
  constructor(options) {
    this.options=options;this.active=false;this.finishing=false;this.starting=false;
    this.socket=null;this.timer=null;this.generation=0;this.health=null;this.healthTime=0;
  }
  // Cache configuration only. Opening the page never opens the microphone.
  async prepare() {
    if(this.health&&Date.now()-this.healthTime<30000)return this.health;
    if(!this.healthRequest)this.healthRequest=(async()=>{
      const response=await fetch('/api/health',{signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw new Error('请先启动分析后端服务。');
      this.health=await response.json();this.healthTime=Date.now();return this.health;
    })().finally(()=>{this.healthRequest=null;});
    return this.healthRequest;
  }
  async toggle() {if(this.active)return this.finish();if(this.starting||this.finishing)return;await this.start();}
  async start() {
    if(this.starting||this.active||this.finishing)return;
    const generation=++this.generation;this.starting=true;this.options.onPhase?.('starting');
    this.pending=[];this.pendingBytes=0;this.ready=false;this.finishSent=false;
    try {
      const health=await this.prepare();if(generation!==this.generation)return;
      if(!health.agent.asr_configured)throw new Error('尚未配置千问 ASR，请按接入文档填写后端 .env。');
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('当前环境无法使用麦克风，请通过 localhost 或 HTTPS 打开。');
      this.context=new AudioContext();
      this.socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/asr');
      this.socket.binaryType='arraybuffer';
      this.socket.onmessage=event=>{
        if(generation!==this.generation)return;
        try {
          const data=JSON.parse(event.data);
          if(data.type==='ready') {
            this.ready=true;
            for(const buffer of this.pending)this.socket.send(buffer);
            this.pending=[];this.pendingBytes=0;
            if(this.finishing)this.sendFinish();
          } else if(data.type==='transcript')this.options.onStatus?.(data.text||'正在聆听…');
          else if(data.type==='complete') {
            const text=data.text?.trim();
            // Deliver the intent without waiting for AudioContext.close().
            this.cleanup();
            if(text)Promise.resolve(this.options.onText?.(text)).catch(error=>this.options.onError?.(error.message));
            else this.options.onError?.('没有识别到语音，请再次点击麦克风录制。');
          } else if(data.type==='error')this.fail(data.message);
        } catch(error) {this.fail(error.message||'语音结果读取失败，请重试。');}
      };
      this.socket.onerror=()=>{if(generation===this.generation)this.fail('语音连接失败，请检查后端服务和网络后重试。');};
      this.socket.onclose=()=>{if(generation===this.generation)this.fail('语音连接已断开，请再次录制。');};
      this.timer=setTimeout(()=>{if(generation===this.generation)this.fail('语音连接超时，请重试。');},20000);
      this.options.onStatus?.('正在启动麦克风…');
      const context=this.context;
      const streamRequest=navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false}).then(stream=>{
        if(generation!==this.generation){stream.getTracks().forEach(track=>track.stop());return null;}
        this.stream=stream;return stream;
      });
      const [stream]=await Promise.all([streamRequest,context.audioWorklet.addModule('src/pcm-worklet.js?v=voice-workspace-2'),context.resume()]);
      if(generation!==this.generation||!stream)return;
      this.node=new AudioWorkletNode(context,'court-pcm');this.source=context.createMediaStreamSource(stream);
      this.node.port.onmessage=event=>{
        if(generation!==this.generation)return;
        if(event.data?.type==='flushed'){this.audioFlushed=true;this.sendFinish();return;}
        if(!(event.data instanceof ArrayBuffer))return;
        if(this.ready&&this.socket?.readyState===WebSocket.OPEN)this.socket.send(event.data);
        else {
          this.pending.push(event.data);this.pendingBytes+=event.data.byteLength;
          if(this.pendingBytes>32000*15)this.fail('语音服务连接较慢，请重试。');
        }
      };
      this.source.connect(this.node);this.mute=context.createGain();this.mute.gain.value=0;
      this.node.connect(this.mute).connect(context.destination);
      clearTimeout(this.timer);this.active=true;this.starting=false;this.audioFlushed=false;
      this.options.onActive?.(true);this.options.onPhase?.('listening');
      this.options.onStatus?.('正在聆听，再次点击结束');
      this.timer=setTimeout(()=>this.finish(),90000);
    } catch(error) {
      if(generation===this.generation)this.fail(error.name==='NotAllowedError'?'麦克风权限未开启，请允许后再次点击录制。':error.name==='NotFoundError'?'未找到麦克风，请连接设备后重试。':error.message);
    }
  }
  finish() {
    if(!this.active)return;
    clearTimeout(this.timer);this.active=false;this.finishing=true;
    this.source?.disconnect();this.stream?.getTracks().forEach(track=>track.stop());
    this.node?.port.postMessage({type:'flush'});
    this.options.onActive?.(false);this.options.onPhase?.('finishing');this.options.onFinish?.();
    this.options.onStatus?.('正在完成识别…');
    this.timer=setTimeout(()=>{if(this.finishing)this.fail('识别结果等待超时，请再次录制。');},25000);
  }
  sendFinish() {
    if(!this.finishing||!this.audioFlushed||!this.ready||this.finishSent||this.socket?.readyState!==WebSocket.OPEN)return;
    this.finishSent=true;this.socket.send(JSON.stringify({type:'finish'}));
  }
  fail(message) {this.cleanup();this.health=null;this.options.onError?.(message||'语音服务暂时不可用，请重试。');}
  async cleanup() {
    ++this.generation;clearTimeout(this.timer);this.active=false;this.finishing=false;this.starting=false;
    this.source?.disconnect();this.node?.disconnect();this.mute?.disconnect();
    this.stream?.getTracks().forEach(track=>track.stop());this.stream=null;
    const context=this.context;this.context=null;
    const socket=this.socket;this.socket=null;
    if(socket){socket.onclose=null;socket.onerror=null;socket.onmessage=null;socket.close();}
    this.pending=[];this.pendingBytes=0;
    this.options.onActive?.(false);this.options.onPhase?.('idle');this.options.onStatus?.('');
    if(context&&context.state!=='closed')await context.close().catch(()=>{});
  }
};
