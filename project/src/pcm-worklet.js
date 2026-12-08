// Resample mono Float32 to 16 kHz PCM; batch 40 ms instead of posting every render quantum.
class CourtPCM extends AudioWorkletProcessor {
  constructor() {
    super();this.buffer=[];this.position=0;this.step=sampleRate/16000;
    this.packet=new Int16Array(640);this.length=0;
    this.port.onmessage=event=>{if(event.data?.type==='flush'){this.flush();this.port.postMessage({type:'flushed'});}};
  }
  flush() {
    if(!this.length)return;
    const pcm=this.packet.slice(0,this.length);this.port.postMessage(pcm.buffer,[pcm.buffer]);this.length=0;
  }
  process(inputs) {
    const input=inputs[0]?.[0];if(!input)return true;
    for(const value of input)this.buffer.push(value);
    while(this.position+1<this.buffer.length) {
      const i=Math.floor(this.position),mix=this.position-i;
      const value=this.buffer[i]*(1-mix)+this.buffer[i+1]*mix;
      this.packet[this.length++]=Math.round(Math.max(-1,Math.min(1,value))*32767);
      if(this.length===this.packet.length)this.flush();
      this.position+=this.step;
    }
    const consumed=Math.min(Math.floor(this.position),this.buffer.length);this.buffer.splice(0,consumed);this.position-=consumed;
    return true;
  }
}
registerProcessor('court-pcm',CourtPCM);
