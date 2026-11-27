import { clamp, ellipse, glow, leaf, polygon, random, rect, stroke } from './paint.js';
import { propAnchor } from './navigation.js';

const effectStyle = {
  spores: ['#d9b0e2','#fbe2b8',13,21],
  knock: ['#dbbe89','#9c8461',8,17],
  glint: ['#f0dbff','#ae8ed4',11,45],
  petals: ['#e9b46e','#ffe39b',10,33],
  bees: ['#d8ab57','#fff0b4',5,25],
  kite: ['#dda294','#f3d38e',8,36],
  ripple: ['#b5d5c6','#def0d7',6,17],
  sand: ['#e7c384','#c69d72',13,24],
  scuttle: ['#b2cfab','#e7caa4',8,18],
  leaves: ['#a1c073','#c1d194',10,33],
  radio: ['#d9c695','#9ed0d9',6,36],
  pigeon: ['#d4d2cf','#a2adbb',8,36],
  chime: ['#e2c694','#f6ddab',9,33],
  chirp: ['#e0c68c','#bebf78',6,31],
  snow: ['#f9ebec','#cdd9eb',13,34],
  feather: ['#ead4b3','#bdacbb',10,27],
  ember: ['#ef9959','#f6cf83',11,39],
  flour: ['#f1dfbf','#f4e4cb',15,24],
  chest: ['#ebc481','#d2a887',7,34],
  flag: ['#efe0b4','#bd9e83',6,22],
  dust: ['#dccda9','#aa9c7c',13,22],
  spin: ['#e1ca92','#b6cfe1',9,31],
  tickets: ['#eed2b0','#d39d91',9,38],
  balloon: ['#e5a9c4','#f0d6a1',7,39],
  steam: ['#e1d5c5','#ddd8ce',12,42],
  grapes: ['#c18fb4','#dbcd96',9,27],
  quipu: ['#d9a775','#e1c39d',8,29],
  telescope: ['#bcd8d4','#f1daac',8,42],
};

export function propEffect(ctx,item,simulation,t){
  if(t<=0||t>=1)return;
  const {scene,width:w,height:h,unit}=simulation;
  const anchor=propAnchor(scene,item), x=anchor.x*w, y=anchor.y*h;
  const [a,b,count,lift]=effectStyle[item.effect];
  const s=unit*item.size;
  const rand=random(scene.seed+count*11+lift);
  const kind=item.effect;
  const high=['radio','balloon','kite','telescope'].includes(kind);
  const orbit=['bees','radio','chime','chirp','ripple'].includes(kind);
  if(kind==='glint'||kind==='ember'){
    const phase=Math.sin(Math.PI*t);
    glow(ctx,x,y-(kind==='glint'?28:12)*s,(18+25*phase)*s,
      kind==='glint'?'#d2b1ff91':'#fff0ac8c',kind==='glint'?'#a785d641':'#e69b6450');
  }
  ctx.save();
  ctx.globalAlpha=(1-t)*.92;
  if(orbit){
    const rising=kind==='ripple'?9:kind==='radio'?63:kind==='chime'?35:37;
    for(let i=0;i<3;i++){
      const t0=clamp(t+i*.10);
      const r=(9+t0*34)*s;
      ctx.beginPath();
      ctx.ellipse(x,y-rising*s,r,r*(kind==='ripple'?.25:.63),0,Math.PI*.11,Math.PI*1.93);
      ctx.lineWidth=1.15*s;
      ctx.strokeStyle=i%2?a:b;
      ctx.stroke();
    }
  }
  for(let i=0;i<count;i++){
    const seed=rand(), wave=i*2.399963;
    const offset=seed*(high?28:20)*s;
    const px=x+Math.cos(wave)*(offset+21*t*s);
    const ground=high?y-59*s:y-12*s;
    const py=ground-lift*t*s+Math.sin(wave)*(8+22*t)*s;
    const r=(1.3+rand()*3.1)*s*(1-t*.49);
    const ink=i%2?a:b;
    if(kind==='leaves'||kind==='petals'||kind==='tickets'||kind==='feather'){
      leaf(ctx,px,py,r*3.7,r*.82,wave+t*4,a,b);
    } else if(kind==='bees'){
      const wobble=4*Math.sin(t*19+wave)*s;
      ellipse(ctx,px+wobble,py,r*1.55,r*.84,'#856b51');
      stroke(ctx,[[px+wobble-1.3*s,py-r*.8],[px+wobble-.8*s,py+r*.8]],b,1.2*s);
      ellipse(ctx,px+wobble,py-r*.72,r*.58,r*.89,'#e6e5d7',-.6);
    } else if(kind==='glint'||kind==='telescope'){
      polygon(ctx,[[px,py-r*2],[px+r*.58,py-r*.42],[px+r*1.7,py],[px+r*.48,py+r*.51],
        [px,py+r*1.8],[px-r*.49,py+r*.42],[px-r*1.7,py],[px-r*.46,py-r*.38]],ink);
    } else if(kind==='steam'||kind==='flour'){
      ellipse(ctx,px+.8*s*Math.sin(wave+6*t),py,r*2.8,r*1.8,ink);
    } else {
      rect(ctx,px-r*.55,py-r*.55,r*1.2,r*1.05,ink);
    }
  }
  ctx.restore();
}

export function gestureEffect(ctx,pose,action,clock){
  if(!action||action.item||!['ninja','teleport'].includes(action.clip))return;
  const t=clamp((clock-action.started)/action.duration);
  const pulse=Math.sin(Math.PI*t),size=pose.height;
  ctx.save();
  ctx.globalAlpha=.43*pulse;
  if(action.clip==='teleport'){
    glow(ctx,pose.x,pose.ground-size*.50,size*.73,'#dcb6ffa7','#8575bb49');
    for(let n=0;n<21;n++){
      const a=n*2.39996,r=size*(.07+t*.36);
      const x=pose.x+r*Math.cos(a),y=pose.ground-size*t*(.28+(n%8)*.093);
      stroke(ctx,[[x,y+size*.053],[x+2.1,y]],n%2?'#dbc3ef':'#b6e3e5',1.2+size*.012);
    }
  } else {
    const spread=size*(.16+t*.39);
    for(let n=0;n<15;n++){
      const a=n*2.399963;
      ellipse(ctx,pose.x+Math.cos(a)*spread,pose.ground-Math.abs(Math.sin(a))*spread*.39,
        size*(.05+(n%5)*.014),size*(.025+(n%3)*.02),n%2?'#c3aa89':'#dac6a0',a);
    }
  }
  ctx.restore();
}

export function weatherOverlay(ctx,w,h,weather,time,light){
  if(weather==='clear')return;
  const t=time*.001;
  if(weather==='fog'||weather==='heatWave'){
    ctx.save();
    for(let i=0;i<7;i++){
      const x=w*((i/7+.13+.039*t)%1),y=h*(.36+i*.075);
      const rx=w*(.32+(i%3)*.055);
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(rx,h*(.038+i*.008));
      const mist = ctx.createRadialGradient(0,0,0,0,0,1);
      mist.addColorStop(0,weather==='fog'?'#c4cbd154':'#efc89d2e');
      mist.addColorStop(.61,weather==='fog'?'#b9cbd330':'#edc49614');
      mist.addColorStop(1,'transparent');
      ellipse(ctx,0,0,1,1,mist);
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  const rand=random(3680),storm=weather==='storm';
  const count=storm?96:weather==='snow'?69:62;
  ctx.save();
  if(storm){
    const flash=Math.max(0,.065-(t%8.47));
    if(flash>0)rect(ctx,0,0,w,h,`rgba(221,226,247,${flash*2.8})`);
  }
  for (let i=0;i<count;i++){
    const rate=rand(), drift=rand();
    const phase=(rand()+t*(weather==='snow'?.021+rate*.095:.53+rate*.53))%1;
    const base=rand()*w, y=phase*h;
    const x=base+(weather==='snow'?Math.sin(t*.93+i)*13:-phase*(16+drift*45));
    if(weather==='snow'){
      const r=.8+rate*2.4;
      ellipse(ctx,x,y,r,r*.92,i%3?'#eee3ebbc':'#bcc6e3ae');
    }else{
      const r=4.8+rate*15.0;
      stroke(ctx,[[x,y],[x-(storm?.35:.19)*r,y+r]],
        i%3?'#b5d0eb8c':'#d2e1ecc1',.65+rate*.95);
    }
  }
  ctx.restore();
}
