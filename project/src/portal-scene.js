import * as THREE from './vendor/three.module.min.js';

const canvas=document.getElementById('portalScene');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let renderer;
try{
 const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
 if(context)renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,powerPreference:'low-power'});
}catch{}
if(renderer){try{startScene();}catch{renderer.dispose();document.documentElement.dataset.renderer='fallback';}}else document.documentElement.dataset.renderer='fallback';

function startScene(){
 const scene=new THREE.Scene();scene.background=new THREE.Color('#03070c');
 renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<700?2:2.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor('#03070c');
 const camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.1,50);camera.position.set(0,.1,8.2);
 const startedAt=performance.now(),pointer={x:0,y:0},smoothed={x:0,y:0};
 const view={pan:0,zoom:1},touches=new Map();
 let worldWidth=10,baseWidth=9,panLimit=0,imageAspect=1.5,pinchDistance=0;
 let actor,frame=0,last=0,ready=false;
 const loader=new THREE.TextureLoader();
 const textureFile=innerWidth<700?'thunder-2025-team-mobile.jpg':'thunder-2025-team-4k.jpg';
 const texture=loader.load('assets/portal/'+textureFile,()=>{imageAspect=texture.image.width/texture.image.height;ready=true;resize();render(0);document.documentElement.dataset.renderer='webgl';canvas.dataset.texture=textureFile;},undefined,()=>{document.documentElement.dataset.renderer='fallback';});
 texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
 const depth=loader.load('assets/portal/thunder-2025-team-depth.png',()=>{material.uniforms.depthReady.value=1;canvas.dataset.geometry='estimated-depth';if(ready)render(0);});
 depth.minFilter=THREE.LinearFilter;depth.magFilter=THREE.LinearFilter;depth.generateMipmaps=false;
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:true,uniforms:{portrait:{value:texture},depthMap:{value:depth},depthReady:{value:0},viewSize:{value:new THREE.Vector2(10,6.67)},offsetY:{value:0}},vertexShader:`
 varying vec2 vUv;uniform sampler2D depthMap;uniform float depthReady;uniform vec2 viewSize;uniform float offsetY;
 void main(){vUv=uv;float z=texture2D(depthMap,uv).r*.55*depthReady;vec3 p=vec3((uv-.5)*viewSize+vec2(0.,offsetY),z);p.xy*=1.-z/8.2;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}
 `,fragmentShader:`
 uniform sampler2D portrait;varying vec2 vUv;
 void main(){vec4 pixel=texture2D(portrait,vUv);if(pixel.a<.015)discard;pixel.a*=smoothstep(0.0,.025,vUv.x)*smoothstep(0.0,.025,1.0-vUv.x);gl_FragColor=pixel;
 #include <colorspace_fragment>
 }
 `});
 actor=new THREE.Mesh(new THREE.PlaneGeometry(1,1,384,256),material);actor.frustumCulled=false;actor.renderOrder=2;scene.add(actor);canvas.dataset.geometry='flat';
 function resize(){
  const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  const small=w<700,aspect=w/h;
  const worldHeight=2*8.2*Math.tan(THREE.MathUtils.degToRad(21));
  worldWidth=worldHeight*aspect;
  baseWidth=small?Math.max(worldWidth*2.15,worldHeight*.64*imageAspect):Math.max(worldWidth*1.05,worldHeight*.98*imageAspect);
  panLimit=Math.max((baseWidth-worldWidth/view.zoom)/2-.05,0);
  view.pan=THREE.MathUtils.clamp(view.pan,-panLimit,panLimit);
  material.uniforms.viewSize.value.set(baseWidth,baseWidth/imageAspect);material.uniforms.offsetY.value=small?.35:worldHeight/2-baseWidth/imageAspect/2-.13;
  if(motion.matches&&ready)render(0);
 }
 function render(milliseconds){
  if(!renderer||!actor)return;
  const time=motion.matches?0:(performance.now()-startedAt)/1000;
  smoothed.x+=(pointer.x-smoothed.x)*.035;smoothed.y+=(pointer.y-smoothed.y)*.035;
  camera.position.x=motion.matches?0:smoothed.x*.12+Math.sin(time*.17)*.045;camera.position.y=.1+(motion.matches?0:smoothed.y*.06+Math.sin(time*.25)*.015);camera.zoom=view.zoom;camera.updateProjectionMatrix();camera.lookAt(view.pan,.08,0);
  canvas.dataset.pan=view.pan.toFixed(3);canvas.dataset.zoom=view.zoom.toFixed(3);
  renderer.render(scene,camera);canvas.dataset.frame=String(Number(canvas.dataset.frame||0)+1);
 }
 function tick(ms){frame=requestAnimationFrame(tick);if(document.hidden||motion.matches||ms-last<1000/40)return;last=ms;render(ms);}
 window.addEventListener('pointermove',event=>{if(motion.matches)return;pointer.x=(event.clientX/innerWidth-.5)*2;pointer.y=-(event.clientY/innerHeight-.5)*2;},{passive:true});
 function redraw(){view.zoom=THREE.MathUtils.clamp(view.zoom,.65,1.75);panLimit=Math.max((baseWidth-worldWidth/view.zoom)/2-.05,0);view.pan=THREE.MathUtils.clamp(view.pan,-panLimit,panLimit);if(motion.matches)render(0);}
 function distance(){const p=[...touches.values()];return p.length===2?Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y):0;}
 canvas.addEventListener('pointerdown',event=>{canvas.setPointerCapture(event.pointerId);touches.set(event.pointerId,{x:event.clientX,y:event.clientY});pinchDistance=distance();canvas.classList.add('is-dragging');});
 canvas.addEventListener('pointermove',event=>{
  const previous=touches.get(event.pointerId);if(!previous)return;
  touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(touches.size===2){const next=distance();if(pinchDistance)view.zoom*=next/pinchDistance;pinchDistance=next;}
  else view.pan-=(event.clientX-previous.x)/innerWidth*worldWidth/view.zoom;
  redraw();
 });
 function release(event){touches.delete(event.pointerId);pinchDistance=0;if(!touches.size)canvas.classList.remove('is-dragging');}
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
 canvas.addEventListener('wheel',event=>{event.preventDefault();view.zoom*=Math.exp(-event.deltaY*.001);redraw();},{passive:false});
 canvas.addEventListener('dblclick',()=>{view.pan=0;view.zoom=1;redraw();});
 canvas.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','+','=','-','Home'].includes(event.key))return;
  event.preventDefault();if(event.key==='Home'){view.pan=0;view.zoom=1;}else if(event.key==='ArrowLeft')view.pan-=baseWidth*.08;else if(event.key==='ArrowRight')view.pan+=baseWidth*.08;else view.zoom+=event.key==='-'?-.1:.1;redraw();
 });
 window.addEventListener('pointerleave',()=>{pointer.x=0;pointer.y=0;});window.addEventListener('resize',resize);
 motion.addEventListener('change',()=>{pointer.x=pointer.y=smoothed.x=smoothed.y=0;render(0);});
 window.addEventListener('pagehide',event=>{cancelAnimationFrame(frame);frame=0;if(!event.persisted)renderer.dispose();});
 window.addEventListener('pageshow',event=>{if(event.persisted){last=0;tick(0);}});
 resize();tick(0);
}
