import { habitats } from './catalog.js';
import { HabitatRenderer } from './hd2d.js';
import { stages } from './ostrich.js';
import { HabitatSimulation } from './simulation.js';
import { clamp } from './paint.js';

const canvas = document.querySelector('canvas');
const days = new Set(['dawn','morning','noon','afternoon','sunset','night']);
const skies = new Set(['clear','rain','storm','snow','fog','heatWave']);
const configDefault = {habitat:'forest',stage:'egg',phase:'noon',weather:'clear',wander:false,paused:false};
let simulation, renderer;
let lastWall = performance.now(), lastPaint = 0;
let timer = 0, frame = 0;

function stop(){
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  frame=0;
  timer=0;
}

function schedule(){
  if(!simulation||simulation.config.paused||document.hidden||frame||timer)return;
  if(simulation.active || renderer.camera.moving)frame=requestAnimationFrame(tick);
  else if(Number.isFinite(simulation.idleDelay))timer=setTimeout(()=>tick(performance.now()),simulation.idleDelay);
}

function tick(now){
  frame=timer=0;
  if(simulation.config.paused||document.hidden)return;
  const elapsed = Math.max(0,now-lastWall);
  simulation.step(elapsed);
  renderer.camera.track(simulation.frame,elapsed);
  lastWall=now;
  if(now-lastPaint>=31||(!simulation.active&&!renderer.camera.moving)){
    renderer.paint(simulation);
    lastPaint=now;
  }
  schedule();
}

function resize(){
  const box=canvas.getBoundingClientRect();
  if(box.width<2||box.height<2)return;
  const height=600;
  const width=height*box.width/box.height;
  const ratio=Math.min(window.devicePixelRatio,1.85,1400/Math.max(box.height,box.width));
  const pixelsX=Math.round(box.width*ratio), pixelsY=Math.round(box.height*ratio);
  if(simulation&&canvas.width===pixelsX&&canvas.height===pixelsY)return;
  stop();
  canvas.width=pixelsX;
  canvas.height=pixelsY;
  if(!simulation)simulation=new HabitatSimulation(configDefault,width,height);
  else simulation.setLocation(simulation.id,width,height);
  if(renderer)renderer.prepare(simulation);
  else renderer=new HabitatRenderer(canvas,simulation);
  renderer.paint(simulation);
  lastWall=performance.now();
  schedule();
}

function configure(values){
  if(!simulation)resize();
  if(!simulation)return;
  const next={
    habitat:Object.prototype.hasOwnProperty.call(habitats,values.habitat)?values.habitat:'forest',
    stage:stages.includes(values.stage)?values.stage:'egg',
    phase:days.has(values.phase)?values.phase:'noon',
    weather:skies.has(values.weather)?values.weather:'clear',
    wander:values.wander===true,
    paused:values.paused===true,
  };
  const before=simulation.config;
  stop();
  if(!before.paused&&!document.hidden&&!simulation.active&&before.wander){
    simulation.step(clamp(performance.now()-lastWall,0,simulation.idleDelay));
  }
  simulation.configure(next);
  if(before.habitat!==next.habitat||before.phase!==next.phase||before.weather!==next.weather)renderer.prepare(simulation);
  renderer.paint(simulation);
  lastWall=performance.now();
  schedule();
}

function tap(nx,ny,long=false){
  if(!simulation||simulation.config.paused||!Number.isFinite(nx)||!Number.isFinite(ny))return 'empty';
  stop();
  if(!simulation.active)simulation.step(clamp(performance.now()-lastWall,0,simulation.idleDelay));
  lastWall=performance.now();
  const result = renderer.hit(simulation,nx,ny,long);
  renderer.paint(simulation);
  schedule();
  return result;
}

window.zapagotchi={configure,tap};
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{
  stop();
  lastWall=performance.now();
  schedule();
});
resize();
