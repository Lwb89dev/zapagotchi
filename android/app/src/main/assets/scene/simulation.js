import { habitats } from './catalog.js';
import { navigation, propAnchor } from './navigation.js';
import { clips } from './motion.js';
import { physicalSize } from './ostrich.js';
import { clamp, mix, smooth } from './paint.js';

const play = ['cheer', 'jump', 'tuck', 'teleport', 'ninja'];
const length = (a,b,w,h) => Math.hypot((b.x-a.x)*w,(b.y-a.y)*h);

export class HabitatSimulation {
  constructor(config, width, height) {
    this.config = config;
    this.elapsed = 0;
    this.nextVisit = 4600;
    this.autonomy = 0;
    this.gesture = 0;
    this.pose = { clip:'idle', elapsed:0, facing:1, rotation:0, opacity:1, air:0 };
    this.action = null;
    this.travel = null;
    this.setLocation(config.habitat, width, height);
  }

  setLocation(id,width,height) {
    const previous = id === this.id ? this.point : null;
    this.id = id;
    this.scene = habitats[id];
    this.width = width;
    this.height = height;
    this.unit = clamp(width / 480,.57,1.13);
    this.nav = navigation(this.scene,width,height,this.unit);
    this.point = previous && this.nav.targetAt(previous) || this.nav.spawn;
    this.nextVisit = this.elapsed + 4200;
    this.travel = this.action = null;
    this.lastEdge = null;
    this.still = this.elapsed;
  }

  configure(config) {
    if (config.habitat!==this.id) this.setLocation(config.habitat,this.width,this.height);
    if (!this.config.wander && config.wander) this.nextVisit = this.elapsed + 4000;
    if (config.weather !== this.config.weather) this.still = this.elapsed;
    this.config = config;
  }

  get animatedWeather() {
    return ['rain','snow','storm','heatWave'].includes(this.config.weather);
  }

  get active() {
    return this.travel !== null || this.action !== null || this.animatedWeather;
  }

  get idleDelay() {
    return this.config.wander ? Math.max(20,this.nextVisit-this.elapsed) : Infinity;
  }

  get frame() {
    const {x,y,depth}=this.point;
    return { ...this.pose, x:x*this.width, y:y*this.height-this.pose.air,
      ground:y*this.height, depth, height:physicalSize(this.config.stage,depth,this.width) };
  }

  direction(dx) {
    if (Math.abs(dx) > .0025) this.pose.facing=dx<0?-1:1;
  }

  go(targets, prop = null) {
    const edge=this.travel?.edge??this.lastEdge??[];
    const route=this.nav.path(this.point,targets,edge);
    if (!route) return false;
    let previous=this.point, mileage=0;
    const points=[{point:previous,at:0}];
    for(const point of route){
      const step=length(previous,point,this.width,this.height);
      if(step>.12){
        mileage+=step;
        points.push({point,at:mileage});
      }
      previous=point;
    }
    this.action=null;
    if(mileage<.3){
      this.travel=null;
      this.point=route[route.length-1];
      if(prop) this.inspect(prop);
      return true;
    }
    const height=physicalSize(this.config.stage,this.point.depth,this.width);
    const clip=mileage>this.width*.29?'run':'walk';
    const rate=clip==='run' ? Math.max(112, height*1.22) : Math.max(72,height*.89);
    this.travel={ points, prop, clip, edge:[], started:this.elapsed,
      span:Math.max(415,1000*mileage/rate), mileage };
    return true;
  }

  visit(item) {
    return this.go(this.nav.seats.get(item.id),item);
  }

  inspect(item) {
    this.direction(item.x-this.point.x);
    this.action={ clip:item.clip, item, started:this.elapsed, duration:clips[item.clip].duration+280 };
  }

  react(clip) {
    this.travel=null;
    this.action={ clip, duration:clips[clip].duration, started:this.elapsed };
  }

  hit(point) {
    const found=this.nav.targetAt(point);
    if(found && this.go([found])) return `lane:${found.depth}`;
    return 'empty';
  }

  petTap(long) {
    if (long) {
      const nearby=this.nav.valid.filter(point=>point.depth===Math.round(this.point.depth) &&
        Math.abs(point.x-this.point.x)>.11 && Math.abs(point.x-this.point.x)<.18);
      const to=nearby.sort((a,b)=>Math.abs(a.x-.5)-Math.abs(b.x-.5))[0];
      if(to) this.go([to]);
      else if(!this.travel) this.react('jump');
      return 'long';
    }
    const next=play[this.gesture++%play.length];
    // Snap no trajectory when a gesture interrupts an approach. Its endpoints
    // remain valid starts for the next tap even between depth levels.
    if(this.travel) this.lastEdge=this.travel.edge;
    this.react(next);
    return `pet:${next}`;
  }

  step(dt) {
    this.elapsed += Math.max(0,dt);
    if(this.travel){
      const move=this.travel;
      const t=clamp((this.elapsed-move.started)/move.span);
      const eased=t<.13 ? t*t/(.26) : t>.87 ? .87+(t-.87)-((t-.87)**2/.26)-.065 : t-.065;
      const covered=eased/.87*move.mileage;
      let index=1;
      while(index<move.points.length-1&&move.points[index].at<covered)index++;
      const a=move.points[index-1],b=move.points[index];
      const section=clamp((covered-a.at)/(b.at-a.at));
      this.point={
        x:mix(a.point.x,b.point.x,section), y:mix(a.point.y,b.point.y,section),
        depth:mix(a.point.depth,b.point.depth,section),
      };
      move.edge=[a.point,b.point];
      this.direction(b.point.x-a.point.x);
      Object.assign(this.pose,{clip:move.clip,elapsed:this.elapsed-move.started,air:0,opacity:1,rotation:0});
      if(t>=1){
        this.point=move.points[move.points.length-1].point;
        this.travel=null;
        this.lastEdge=null;
        this.still=this.elapsed;
        if(move.prop)this.inspect(move.prop);
      }
      return;
    }
    if(this.action){
      const active=this.action, current=this.elapsed-active.started;
      const t=clamp(current/active.duration);
      const jump=clamp((t-.17)/.66);
      const leap=Math.sin(Math.PI*jump);
      const height=physicalSize(this.config.stage,this.point.depth,this.width);
      const amp={cheer:.13,jump:.55,tuck:.68,teleport:.12}[active.clip]??0;
      const rotation=active.clip==='tuck'?jump*Math.PI*2*this.pose.facing:0;
      const opacity=active.clip==='teleport'||active.clip==='ninja'?
        clamp(Math.abs(t-.49)/.19,.07,1):1;
      Object.assign(this.pose,{clip:active.clip,elapsed:current,air:height*amp*leap,opacity,rotation});
      if(t<1)return;
      this.action=null;
      this.still=this.elapsed;
      this.nextVisit=Math.max(this.nextVisit,this.elapsed+850);
    }
    const calm=this.elapsed-this.still;
    Object.assign(this.pose,{clip:'idle',elapsed:calm,air:0,opacity:1,rotation:0});
    if (this.config.wander&&this.elapsed>=this.nextVisit){
      this.nextVisit=this.elapsed+7900;
      const mark=this.autonomy++;
      if(this.config.phase==='night'&&mark%4===0) this.react('sleep');
      else if(['rain','snow','storm'].includes(this.config.weather)&&mark%4===0) this.react('shake');
      else this.visit(this.scene.props[mark%this.scene.props.length]);
    }
  }

  propPhase(item) {
    if(this.action?.item!==item) return 0;
    const t=(this.elapsed-this.action.started)/this.action.duration;
    return clamp((t-.22)/.78);
  }

  get snow() {
    if(this.config.weather!=='snow'||this.travel||this.action)return 0;
    return smooth((this.elapsed-this.still)/4200);
  }
}
