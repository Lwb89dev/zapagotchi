import { propAnchor, propRadius } from './navigation.js';
import { blend, clamp, ellipse, glow, gradient, leaf, pebble, polygon,
  random, rect, shadow, smooth, stroke } from './paint.js';
import { flowers } from './landscape.js';

const heightByKind = {
  mushrooms: 37, log: 44, crystal: 55, sunflower: 70, hive: 72, kite: 83,
  oasis: 36, fossil: 23, scarab: 27, planter: 52, radio: 77, pigeon: 32,
  amphora: 55, trellis: 74, cicada: 34, snowman: 73, sign: 65, feather: 26,
  oven: 70, flour: 52, herbs: 70, shield: 53, chest: 47, banner: 85,
  column: 49, mosaic: 29, laurel: 37, carousel: 63, booth: 73, balloon: 82,
  boat: 53, teacup: 29, bell: 71, grapes: 38, scarecrow: 72, well: 52,
  quipu: 65, 'stone-marker': 61, 'condor-feather': 34, cafe: 52, telescope: 63,
};

export const propHeight = item => heightByKind[item.kind] * item.size;

export function propHit(item, scene, width, height, unit, x, y) {
  const anchor = propAnchor(scene,item);
  const size = propHeight(item)*unit;
  const horizontal = (propRadius(item)+10)*unit;
  const center = anchor.y*height-size*.47;
  const marker = ((x-anchor.x*width)/horizontal)**2+((y-center)/(size*.64+9))**2;
  if(item.kind!=='boat') return marker<=1;
  const boatY = center-height*.087;
  const boatX = anchor.x*width+10*item.size*unit;
  const vessel = ((x-boatX)/horizontal)**2+((y-boatY)/(size*.66+9))**2;
  return Math.min(marker,vessel)<=1;
}

const palettes = {
  stone:['#494a47','#777665','#a3a28b','#c5c2a6'],
  shale:['#3d4854','#60717b','#8793a3','#b1b8bc'],
  sand:['#8c653f','#b4925c','#d4ac74','#f5d094'],
  wood:['#50383c','#785044','#a97554','#c89d6f'],
  leaf:['#3b573c','#638146','#86a54f','#b6c377'],
  snow:['#8095ab','#b0c5d4','#dce6ec','#fbf3e2'],
};

function ring(ctx, x, y, rx, ry, ink, width) {
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);
  ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();
}

function board(ctx,x,y,w,h,colors){
  rect(ctx,x,y,w,h,colors[0]);
  for(let row=0;row<3;row++){
    rect(ctx,x+.9,y+row*h/3+1,w-1.8,h/3-1.65,colors[row%2+1]);
    rect(ctx,x+1,y+row*h/3+1,w-2,.9,colors[3]);
  }
  for(const side of [0,1]){
    rect(ctx,x+side*(w-3.7),y,3.7,h,colors[0]);
    rect(ctx,x+side*(w-3.7)+1,y+1,1.4,h-2,colors[3]);
  }
}

function vessel(ctx,w,h,opt,c){
  const bottom=opt==='amphora'?w*.42:w*.73;
  const body=[[ -bottom,0],[-w*.75,-h*.17],[-w*.93,-h*.51],[-w*.77,-h*.73],
    [-w*.47,-h*.82],[-w*.38,-h],[w*.38,-h],[w*.47,-h*.82],
    [w*.79,-h*.70],[w*.93,-h*.48],[w*.73,-h*.16],[bottom,0]];
  const clay=opt==='amphora'?['#6d4251','#b77862','#e3ad84','#ecc79e']:
    ['#603c40','#a9694f','#c88762','#deab7a'];
  const tint=clay.map(c);
  polygon(ctx,body,gradient(ctx,-w,0,w,0,[tint[0],tint[3],tint[2],tint[0]]),tint[0],1.45);
  ellipse(ctx,0,-h,w*.54,3.65,tint[0]);
  ellipse(ctx,0,-h-1.15,w*.47,2.15,tint[3]);
  ellipse(ctx,0,-h-.55,w*.40,1.25,tint[0]);
  if(opt==='amphora'){
    for(const side of [-1,1]){
      stroke(ctx,[[side*w*.43,-h*.83],[side*w*.82,-h*.91],[side*w*.97,-h*.73],
        [side*w*.77,-h*.58]],tint[0],3.1);
      stroke(ctx,[[side*w*.43,-h*.83],[side*w*.84,-h*.89],[side*w*.86,-h*.74]],tint[3],1.2);
    }
    stroke(ctx,[[-w*.80,-h*.49],[-w*.27,-h*.43],[w*.35,-h*.45],[w*.81,-h*.51]],c('#a45055'),1.6);
  }
  rect(ctx,-w*.42,-1.5,w*.84,1.5,tint[0]);
}

function crystal(ctx,pulse,c){
  const set=[[-16,-5,13,22,-.27],[15,-3,16,31,.25],[1,-6,23,47,-.045]];
  const bright=blend(c('#dcb6ff'),'#ffd3ff',.48*pulse);
  for(const [x,y,w,h,angle] of set){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    polygon(ctx,[[-w*.5,0],[-w*.56,-h*.63],[w*.13,-h],[w*.43,-h*.59],[w*.5,0]],
      c('#74589c'),c('#42385e'),1.4);
    polygon(ctx,[[-w*.56,-h*.63],[w*.13,-h],[-w*.12,-h*.61],[-w*.24,0]],bright);
    polygon(ctx,[[w*.13,-h],[w*.43,-h*.59],[-w*.12,-h*.61]],c('#9dd9ea'));
    polygon(ctx,[[-w*.12,-h*.61],[w*.43,-h*.59],[w*.5,0],[-w*.24,0]],c('#856abb'));
    stroke(ctx,[[-w*.18,-h*.56],[-w*.27,-h*.16]],bright,2.0);
    ctx.restore();
  }
  if(pulse>.01)glow(ctx,1,-27,32+17*pulse,'#e0ccffac','#ae8dfc59');
}

function crate(ctx,w,h,c,rand) {
  const wood=palettes.wood.map(c);
  board(ctx,-w*.5,-h,w,h,wood);
  polygon(ctx,[[-w*.49,-h],[-w*.60,-h-6],[w*.41,-h-6],[w*.50,-h]],wood[3]);
  stroke(ctx,[[-w*.44,-h*.13],[w*.38,-h*.89]],wood[0],4.2);
  stroke(ctx,[[-w*.44,-h*.15],[w*.38,-h*.91]],wood[2],1.7);
  for(let i=0;i<7;i++)rect(ctx,-w*.40+rand()*w*.78,-rand()*h,2.3,.7,wood[0]);
}

function grapeCluster(ctx,x,y,c,rand,green=false){
  const tones=(green?['#597845','#89aa54','#b3c779']:['#5a3e62','#8c5a91','#bc7cab']).map(c);
  for(let row=0;row<4;row++){
    for(let i=0;i<4-row;i++){
      const px=x+(i-(3-row)*.5)*4.7,py=y+row*3.7;
      ellipse(ctx,px,py,3,3,tones[0]);
      ellipse(ctx,px-.6,py-.6,2.18,2.18,tones[1+(rand()>.62?1:0)]);
      ellipse(ctx,px-1.2,py-1.45,.75,.68,tones[2]);
    }
  }
}

function flag(ctx,x,y,w,h,pulse,c,dark='#354b7b',bright='#627cac'){
  const bend=4+12*pulse;
  polygon(ctx,[[x,y],[x+w*.42,y+2],[x+w*.77,y+2-bend],[x+w,y+5-bend],
    [x+w*.95,y+h-bend],[x+w*.56,y+h-2],[x+w*.17,y+h+2],[x,y+h]],
    gradient(ctx,x,y,x+w,y,[c(dark),c(bright),c(dark)]),c('#675749'),1.1);
  stroke(ctx,[[x+4,y+h-3],[x+w*.49,y+h-5],[x+w*.90,y+h-6-bend]],c('#dac28b'),1.5);
  const foot=[x+w*.5,y+h*.57-bend*.35];
  polygon(ctx,[[foot[0]-5,foot[1]],[foot[0],foot[1]-6],[foot[0]+5,foot[1]],[foot[0],foot[1]+6]],c('#e6cb95'));
}

function feather(ctx,x,y,length,width,angle,c){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  polygon(ctx,[[0,0],[length*.22,-width*.59],[length*.53,-width],[length*.81,-width*.62],[length,0],
    [length*.72,width*.55],[length*.43,width*.77],[length*.23,width*.5]],
    gradient(ctx,0,-width,0,width,['#d1c4ac','#a9a2a3','#6e687c'].map(c)),c('#504c63'),1.1);
  stroke(ctx,[[-4,.7],[length*.65,.18],[length-.8,0]],c('#eee0ba'),1.1);
  for(let i=0;i<7;i++){
    const d=.22+i*.09;
    stroke(ctx,[[length*d,0],[length*(d+.12),-width*(1-Math.abs(.50-d)*2.3)]],c('#d0c4b0'),.61);
  }
  ctx.restore();
}

function bird(ctx,bend,c){
  const body=c('#8794a6'), dark=c('#46516c'), face=c('#b6bac4');
  ellipse(ctx,-1,-13,16,10,body,-.12);
  polygon(ctx,[[-17,-15],[-27,-17],[-23,-10],[-12,-8]],dark);
  ellipse(ctx,-5,-12,12,6,dark,-.11);
  ellipse(ctx,-5,-13,11,4,c('#707e99'),-.13);
  ellipse(ctx,10,-18+bend,6.5,10,c('#7da4a5'),.17);
  ellipse(ctx,15,-26+bend,7.5,6.9,face);
  ellipse(ctx,18,-27+bend,2.1,2.1,c('#293245'));
  ellipse(ctx,18.5,-27.7+bend,.56,.48,'#fff0d5');
  polygon(ctx,[[20,-26+bend],[26,-23+bend],[21,-22+bend]],c('#bf8864'));
  for(const x of [-3,7]) stroke(ctx,[[x,-7],[x-1,-1],[x+3,0]],c('#ab6959'),1.5);
}

const movement = (t, turns = 1) => Math.sin(t * Math.PI * turns) * (1 - t*.30);

export function drawProp(ctx,item,scene,w,h,unit,light,phase=0) {
  const origin=propAnchor(scene,item), s=item.size*unit, x=origin.x*w, y=origin.y*h;
  const rand=random(scene.seed+item.id.split('').reduce((n,c)=>n+c.charCodeAt(0),0)*97);
  const c=light.ground, wood=palettes.wood.map(c), stone=palettes.stone.map(c);
  const pulse=phase>0?Math.sin(Math.PI*phase):0;
  shadow(ctx,x,y,propRadius(item)*unit*1.24,8*s,.39);
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);
  switch(item.kind){
    case 'mushrooms':
      for(let i=0;i<9;i++){
        const px=(rand()-.5)*51, py=-rand()*9, ph=11+rand()*20, r=5+rand()*7;
        rect(ctx,px-1.5,py-ph+4,3.3,ph-4,c('#dbc6aa'));
        const pv=py-ph+3+(i%2===0?pulse:0);
        ellipse(ctx,px,pv+1.5,r,r*.34,c('#694d74'));
        ellipse(ctx,px,pv-2.1,r,r*.48,c(i%3===0?'#745291':'#9c68a0'));
        ellipse(ctx,px-1.4,pv-3.1,r*.78,r*.30,c('#c78ac6'));
        for(let dot=0;dot<4;dot++) ellipse(ctx,px+(rand()-.5)*r,pv-rand()*r*.41,1.1,.66,c('#f6dabb'));
      }
      break;
    case 'log': {
      const jiggle=-Math.abs(movement(phase,4))*2;
      ctx.translate(0,jiggle);
      polygon(ctx,[[-35,-9],[-24,-39],[17,-33],[36,-16],[30,0],[-24,0]],
        gradient(ctx,0,-38,0,0,[wood[3],wood[1],wood[0]]),wood[0],1.25);
      for(let i=0;i<10;i++)stroke(ctx,[[-24,-36+i*3.4],[5,-31+i*2.8],[28,-24+i*2.3]],wood[1+i%3],1.12);
      ellipse(ctx,20,-16,17,16,wood[0],-.31);
      ellipse(ctx,20,-16,14,13,wood[3],-.31);
      ring(ctx,20,-17,11,10,wood[1],1.4);
      ellipse(ctx,20,-16,8.3,7.4,wood[0],-.29);
      leaf(ctx,-14,-29,13,3,-2,c('#4d7442'),c('#a8b871'));
      break;
    }
    case 'crystal':
      for(let i=0;i<8;i++)pebble(ctx,(rand()-.5)*46,-rand()*7,3+rand()*7,2+rand()*5,palettes.shale.map(c),rand);
      crystal(ctx,pulse,c);
      break;
    case 'sunflower': {
      const greens=palettes.leaf.map(c);
      for(let i=0;i<4;i++){
        const px=-12+i*8, ht=35+i%3*10, vx=px+movement(phase,2)*5*(i%2?1:-1);
        stroke(ctx,[[px,-1],[px+1,-ht*.58],[vx,-ht]],greens[1],2.1);
        leaf(ctx,px,-ht*.45,12,3,-2,greens[1],greens[3]);
        leaf(ctx,px,-ht*.63,10,2.7,-.36,greens[1],greens[3]);
        for(let j=0;j<10;j++){
          const r=j*Math.PI/5;
          ellipse(ctx,vx+7*Math.cos(r),-ht+6*Math.sin(r),5,2.4,c('#e8b15e'),r);
        }
        ellipse(ctx,vx,-ht,4.7,4.7,c('#765136'));
        for(let j=0;j<11;j++)ellipse(ctx,vx+(rand()-.5)*6,-ht+(rand()-.5)*6,.7,.7,c('#be8a4c'));
      }
      break;
    }
    case 'hive':
      stroke(ctx,[[-20,1],[-17,-62],[18,-62],[23,0]],wood[0],3.2);
      stroke(ctx,[[-18,-60],[19,-60]],wood[3],1.4);
      stroke(ctx,[[0,-61],[0,-47]],wood[1],1.7);
      for(let i=0;i<7;i++)ellipse(ctx,0,-43+i*4.3,6+Math.sin(i*.44)*11,6,c(i%2?'#d7ad65':'#dcb775'));
      ellipse(ctx,0,-20,5.0,4.6,c('#574338'));
      break;
    case 'kite': case 'balloon': {
      const sw=7+12*movement(phase,2), py=item.kind==='kite'?-59:-63;
      stroke(ctx,[[-12,-1],[1,-30],[sw,py]],c('#a88d69'),1.1);
      polygon(ctx,[[-19,0],[-18,-5],[-6,-6],[-4,0]],wood[2]);
      if(item.kind==='kite'){
        polygon(ctx,[[sw,py-13],[sw+18,py],[sw,py+20],[sw-12,py+4]],c('#d97b6d'),c('#734b61'),1.1);
        polygon(ctx,[[sw,py-13],[sw+18,py],[sw,py+7]],c('#eec17c'));
        polygon(ctx,[[sw,py-13],[sw-12,py+4],[sw,py+7]],c('#6e9ba8'));
      } else {
        const points=[];
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5-Math.PI/2,r=i%2?9:18;
          points.push([sw+Math.cos(a)*r,py+Math.sin(a)*r]);
        }
        polygon(ctx,points,gradient(ctx,sw-12,py-14,sw+15,py+16,
          ['#f6d385','#dd90ae','#875783'].map(c)),c('#a57988'),1.2);
        ellipse(ctx,sw-3,py-7,4,1.7,c('#fff0c3'),-.4);
      }
      break;
    }
    case 'oasis': {
      ellipse(ctx,0,-3,52,18,c('#94784b'));
      ellipse(ctx,1,-7,43,12,c('#56868a'));
      ellipse(ctx,0,-8,38,10,c('#7ab5af'));
      ellipse(ctx,-4,-10,33,5,c('#9cc4ad'));
      for(let i=0;i<11;i++){
        const a=i*Math.PI*2/11;
        if(a>Math.PI*.17&&a<Math.PI*.76)continue;
        pebble(ctx,Math.cos(a)*47,Math.sin(a)*13-5,5,3,palettes.sand.map(c),rand);
      }
      ring(ctx,5,-7,10+27*pulse,3+8*pulse,c('#c5dfc6'),1.35);
      break;
    }
    case 'fossil':
      pebble(ctx,0,0,29,15,palettes.sand.map(c),rand);
      ctx.beginPath();ctx.moveTo(10,-6);
      ctx.bezierCurveTo(9,-20,-18,-17,-15,-7);
      ctx.bezierCurveTo(-12,2,8,-2,5,-9);
      ctx.bezierCurveTo(0,-16,-8,-10,-4,-7);
      ctx.strokeStyle=c('#8e6744');ctx.lineWidth=3;ctx.stroke();
      break;
    case 'scarab': case 'cicada': {
      const cicada=item.kind==='cicada';
      if(cicada)pebble(ctx,0,0,21,15,stone,rand);
      ctx.translate(7*movement(phase,1),cicada?-15:-8);
      for(const side of [-1,1]) for(let leg=0;leg<3;leg++)
        stroke(ctx,[[0,leg*4-3],[side*(11+3*pulse),leg*4-8],[side*(12+3*pulse),leg*4-3]],c('#4a5040'),1.2);
      ellipse(ctx,0,0,cicada?6.7:9.5,cicada?9:7.5,c(cicada?'#7f8060':'#45797e'));
      ellipse(ctx,-2,-1.4,cicada?3.5:5.5,cicada?6:4.6,c(cicada?'#b1b393':'#8abbad'));
      stroke(ctx,[[0,-8],[0,6]],c(cicada?'#564c45':'#345654'),1.5);
      ellipse(ctx,0,-7,4,3.7,c('#414a51'));
      break;
    }
    case 'planter':
      board(ctx,-23,-21,46,21,wood);
      flowers(ctx,0,-18,.50,'violet',rand,light);
      break;
    case 'radio': {
      board(ctx,-16,-19,32,19,wood);
      rect(ctx,-14,-17,18,13,c('#6e7b77'));
      for(let i=0;i<5;i++)stroke(ctx,[[-12,-15+i*2],[0,-15+i*2]],c('#4b5b59'),.9);
      ellipse(ctx,10,-11,3.3,3.3,c('#dab77c'));
      const tip=8+3*movement(phase,3);
      stroke(ctx,[[11,-19],[-1,-43],[tip,-67]],c('#6e757e'),2.1);
      stroke(ctx,[[tip-19,-59],[tip+12,-55]],c('#95a4a8'),1.6);
      ellipse(ctx,tip,-67,2,2,c(pulse>.1?'#f6c879':'#9f7576'));
      break;
    }
    case 'pigeon':
      ctx.translate(7*pulse,-16*pulse);
      bird(ctx,3*Math.sin(phase*2*Math.PI),c);
      break;
    case 'amphora': vessel(ctx,22,49,'amphora',c);break;
    case 'trellis':
      rect(ctx,-25,-63,3,63,wood[1]);rect(ctx,23,-63,3,63,wood[1]);
      for(let i=0;i<3;i++)stroke(ctx,[[-25,-17-i*17],[25,-17-i*17]],wood[2],1.8);
      for(let i=0;i<24;i++){
        const px=(rand()-.5)*48+pulse*(i%3-1),py=-13-rand()*47;
        leaf(ctx,px,py,8,2.7,-rand()*Math.PI*2,c('#4d6540'),c('#8ca956'));
      }
      grapeCluster(ctx,-11,-48,c,rand);grapeCluster(ctx,13,-36,c,rand,true);
      break;
    case 'snowman':
      for(const [py,r] of [[-14,19],[-37,14],[-56,10]]) {
        ellipse(ctx,0,py,r,r,gradient(ctx,-r,py-r,r,py+r,palettes.snow.map(c).reverse()));
      }
      stroke(ctx,[[-12,-34],[-24,-50],[-29,-47]],wood[1],1.9);
      stroke(ctx,[[12,-34],[27,-45],[29,-51]],wood[1],1.9);
      rect(ctx,-12,-48,24,5,c('#a75c66'));
      rect(ctx,8,-44,4.6,14,c('#bc7277'));
      ellipse(ctx,-3,-57,1.45,1.46,c('#425269'));ellipse(ctx,3,-57,1.45,1.46,c('#425269'));
      polygon(ctx,[[2,-55],[13,-51],[2,-51]],c('#d69355'));
      break;
    case 'sign':
      rect(ctx,-2,-63,4,63,wood[1]);ctx.translate(0,0);
      ctx.rotate(pulse*.038*Math.sin(phase*15));
      board(ctx,-21,-56,42,17,wood);
      polygon(ctx,[[-13,-48],[-6,-52],[-4,-50],[9,-50],[9,-46],[-5,-46],[-6,-44]],c('#e7cca3'));
      break;
    case 'feather': case 'condor-feather':
      pebble(ctx,0,0,12,5,stone,rand);
      feather(ctx,-13,-2,38,8,-.34-.46*pulse,c);
      break;
    case 'oven':
      polygon(ctx,[[-32,0],[-32,-33],[-23,-54],[13,-59],[30,-48],[34,0]],stone[1],stone[0],1.6);
      polygon(ctx,[[-34,-38],[-24,-56],[22,-59],[34,-45],[33,-37]],stone[2]);
      rect(ctx,11,-69,12,20,stone[1]);
      ellipse(ctx,0,-24,20,19,stone[0]);
      rect(ctx,-20,-25,40,22,stone[0]);
      ellipse(ctx,0,-12,14,6,c('#b96941'));
      for(let i=0;i<4;i++) polygon(ctx,[[-8+i*5,-5],[-4+i*4,-13-(1+i)*pulse],
        [-1+i*5,-6]],c(i%2?'#e39952':'#dd7746'));
      glow(ctx,1,-12,16+pulse*15,'#ffca6b87','#e9914b31');
      break;
    case 'flour':
      for(const [x,y,w,h] of [[10,-3,15,39],[-10,0,17,46]]){
        ellipse(ctx,x,y-h*.41,w,h*.43,gradient(ctx,x-w,y-h,x+w,y,
          ['#d8bd92','#ac8967','#967351'].map(c)));
        polygon(ctx,[[x-w*.37,y-h],[x+w*.39,y-h],[x+w*.25,y-h+8],[x-w*.37,y-h+7]],c('#cba77a'));
        stroke(ctx,[[x-w*.40,y-h+7],[x+w*.46,y-h+9]],wood[0],1.8);
        stroke(ctx,[[x-6,y-h*.5],[x+5,y-h*.43]],c('#e1c9a1'),1.1);
      }
      break;
    case 'herbs':
      rect(ctx,-20,-66,3,66,wood[0]);rect(ctx,19,-66,3,66,wood[0]);
      stroke(ctx,[[-21,-65],[21,-65]],wood[2],2.6);
      for(let i=0;i<5;i++){
        const hx=-14+i*7.25, h=12+i%3*5;
        stroke(ctx,[[hx,-63],[hx+4*pulse,-47-h]],wood[3],1);
        for(let j=0;j<6;j++)leaf(ctx,hx+4*pulse,-55-j*.8,h,2,.92+j*.34,
          c('#686e41'),c('#a1aa5e'));
      }
      break;
    case 'shield':
      rect(ctx,-3,-42,6,42,wood[0]);
      polygon(ctx,[[-19,-49],[19,-49],[16,-22],[0,-11],[-16,-22]],c('#878b8c'),c('#4b555f'),2.2);
      polygon(ctx,[[-14,-46],[14,-46],[12,-26],[0,-16],[-12,-26]],c('#53799b'));
      polygon(ctx,[[0,-44],[8,-35],[0,-24],[-8,-35]],c('#ddb982'));
      ellipse(ctx,0,-34,3.3,3.3,c('#7387a0'));
      break;
    case 'chest':
      board(ctx,-27,-22,54,22,wood);
      ctx.save();ctx.translate(0,-22);ctx.scale(1,1+.56*pulse);
      ellipse(ctx,0,-2,27,10,c('#79544b'));
      rect(ctx,-27,-2,54,4,c('#9c714c'));
      for(const offset of [-20,18])rect(ctx,offset,-7,4,21,c('#ba955e'));
      rect(ctx,-4,-1,8,9,c('#d2aa65'));rect(ctx,-1,1,2,4,wood[0]);
      ctx.restore();
      break;
    case 'banner':
      rect(ctx,-13,-83,3.8,83,wood[0]);
      rect(ctx,-14,-79,42,3.2,wood[1]);
      flag(ctx,-10,-78,36,29,pulse,c);ellipse(ctx,-11,-84,3,3,c('#bd9b67'));
      break;
    case 'column': case 'stone-marker':
      for(let row=0;row<3;row++)rect(ctx,-19+row*1.5,-row*4-4,38-row*3,4,stone[1+row%2]);
      if(item.kind==='column'){
        ellipse(ctx,0,-47,13,5,stone[3]);
        rect(ctx,-13,-47,26,36,stone[2]);
        for(let i=0;i<7;i++)stroke(ctx,[[-10+i*3.4,-46],[-10+i*3.4,-12]],stone[i%2+1],1.4);
        polygon(ctx,[[-12,-45],[-11,-54],[-4,-47],[4,-52],[12,-45]],stone[3]);
      } else {
        polygon(ctx,[[-16,-12],[-12,-51],[3,-56],[15,-52],[20,-13]],stone[2],stone[0],1.2);
        stroke(ctx,[[-7,-47],[2,-43],[-4,-38],[7,-32],[1,-26]],stone[1],1.7);
      }
      break;
    case 'mosaic':
      polygon(ctx,[[-29,-4],[-18,-26],[15,-25],[29,-11],[21,0]],stone[0]);
      for(let y=0;y<4;y++)for(let x=0;x<8;x++){
        const shade=['#bcc0a0','#6690a2','#b88e72','#617065'][(x+y*2)%4];
        const bx=(x-3.5)*6.4,by=-23+y*5.1;
        polygon(ctx,[[bx,by],[bx+5.8,by],[bx+6.6,by+4.4],[bx,by+4.4]],c(shade));
      }
      break;
    case 'laurel':
      ring(ctx,0,-11,19,8,c('#68734d'),2.4);
      for(let leafIndex=0;leafIndex<15;leafIndex++){
        const a=leafIndex*Math.PI*2/15,px=18*Math.cos(a),py=-11+7*Math.sin(a);
        leaf(ctx,px,py,9,2.9,a+1.1+pulse*.15,c('#4d6744'),c('#9ea877'));
      }
      break;
    case 'carousel':{
      const gold=c('#cfaa70'), dark=c('#876274');
      ellipse(ctx,0,-1,30,7,dark);
      ellipse(ctx,0,-3,27,5,gold);
      for(let i=0;i<5;i++){
        const a=i*Math.PI*2/5+phase*4;
        const px=24*Math.cos(a), py=-12+5*Math.sin(a);
        stroke(ctx,[[px,py],[px,-45]],gold,1.6);
        ellipse(ctx,px,py,8,4.6,c(i%2?'#d0b2aa':'#9dc2c6'));
        ellipse(ctx,px+6,py-5,4.3,4.1,c('#d0b2aa'));
      }
      polygon(ctx,[[-32,-42],[-15,-58],[0,-65],[18,-56],[31,-42]],dark,gold,1.8);
      stroke(ctx,[[-20,-42],[-11,-56],[0,-65],[11,-55],[23,-42]],gold,1.45);
      break;
    }
    case 'booth':
      rect(ctx,-20,-53,40,53,c('#a16663'));
      rect(ctx,-15,-44,30,23,c(pulse>.3?'#e1ba82':'#4f4b62'));
      rect(ctx,-22,-23,44,5,c('#c68d69'));
      rect(ctx,-23,-63,46,9,c('#dac397'));
      for(let i=0;i<7;i++)rect(ctx,-21+i*6,-62,2.8,7,c('#a35b63'));
      rect(ctx,-20,-54,41,2,c('#f0d9ab'));
      break;
    case 'boat': {
      const bank=h*.087/s;
      rect(ctx,-4,-20,8,20,wood[1]);
      ellipse(ctx,0,-20,4.5,2.5,wood[3]);
      stroke(ctx,[[0,-15],[13,-bank*.47],[3,-bank-9]],c('#c3a582'),1.20);
      ctx.translate(10,-bank-3*pulse);
      ellipse(ctx,1,1,31.8,5.8,c('#5c98a2'));
      ring(ctx,2,2,26+8*pulse,3+3*pulse,c('#9dc5c4'),1.05);
      polygon(ctx,[[-31,-7],[-18,-2],[17,-2],[31,-16],[-28,-16]],
        c('#97684f'),wood[0],1.3);
      stroke(ctx,[[-28,-16],[30,-16]],c('#c5a374'),2);
      rect(ctx,-2,-50,2.8,34,wood[1]);
      polygon(ctx,[[2,-48],[22,-20],[3,-21]],c('#d7d4bb'),c('#908c83'),1.0);
      leaf(ctx,-13,-13,21,1.7,-.15,c('#886445'),c('#d6b68a'));
      break;
    }
    case 'teacup': case 'cafe': {
      const cafe=item.kind==='cafe';
      if(cafe){
        rect(ctx,-3,-28,6,28,wood[1]);ellipse(ctx,0,-26,25,6,wood[2]);
        rect(ctx,-8,-3,16,3,wood[0]);
        ctx.translate(0,-26);
      }
      ellipse(ctx,0,-2,19,4,c('#e3d0ac'));
      ellipse(ctx,11,-11,7,5,c('#c6ac9b'));ellipse(ctx,12,-11,4.4,3.1,c('#786c66'));
      polygon(ctx,[[-14,-17],[12,-17],[8,-4],[-9,-4]],c('#d6ceb7'),c('#a9a4a4'),1);
      ellipse(ctx,-.8,-17,13,3.4,c('#eae0bd'));ellipse(ctx,-1,-17,10.8,2,c('#8b5949'));
      break;
    }
    case 'bell':
      stroke(ctx,[[-17,0],[-14,-62],[17,-62],[21,0]],wood[1],3.6);
      ctx.translate(0,-60);ctx.rotate(.27*movement(phase,4));
      stroke(ctx,[[0,0],[0,10]],wood[0],2.2);
      polygon(ctx,[[-3,9],[-9,15],[-12,27],[-15,30],[15,30],[12,27],[8,15],[3,9]],
        gradient(ctx,-13,14,14,21,['#936e4a','#d8b377','#a67f58'].map(c)),c('#6d5747'),1);
      ellipse(ctx,0,30,15,4,c('#775e4c'));ellipse(ctx,0,32,3,3,c('#ceaa6f'));
      break;
    case 'grapes':
      crate(ctx,42,19,c,rand);
      grapeCluster(ctx,-12,-27,c,rand);grapeCluster(ctx,0,-27,c,rand,true);
      grapeCluster(ctx,11,-25,c,rand);
      break;
    case 'scarecrow':
      rect(ctx,-2,-56,4,56,wood[0]);
      stroke(ctx,[[-21,-43],[20,-43]],wood[2],2.9);
      flag(ctx,-13,-48,29,24,pulse,c,'#8b514e','#bc775d');
      ellipse(ctx,1,-56,10,8,c('#bd9c6c'));
      ellipse(ctx,1,-63,17,4,c('#b48e62'));ellipse(ctx,1,-65,8,4,c('#c8aa77'));
      break;
    case 'well':
      rect(ctx,-28,-27,56,27,stone[1]);
      for(let i=0;i<3;i++)for(let j=0;j<6;j++)
        rect(ctx,-27+j*9,-26+i*8,8.3,7.1,stone[1+(i+j)%3]);
      ellipse(ctx,0,-26,29,10,stone[3]);
      ellipse(ctx,0,-26,23,7,c('#436d78'));
      ring(ctx,0,-26,7+15*pulse,2+3*pulse,c('#9dc2bd'),.9);
      stroke(ctx,[[0,-30],[0,-53]],wood[0],1.2);
      rect(ctx,-23,-53,46,4,wood[2]);
      rect(ctx,-24,-53,3.2,30,wood[0]);rect(ctx,22,-53,3.2,30,wood[0]);
      break;
    case 'quipu':
      rect(ctx,-18,-63,3,63,wood[0]);rect(ctx,18,-63,3,63,wood[0]);
      stroke(ctx,[[-20,-62],[21,-62]],wood[1],3);
      for(let i=0;i<8;i++){
        const x=-14+i*4.2, y=-17-i%4*5, wobble=(i%2?1:-1)*7*pulse;
        const ink=c(['#bd795d','#b9986e','#a66d5e','#c8a37b'][i%4]);
        stroke(ctx,[[x,-60],[x+wobble*.5,-40],[x+wobble,y]],ink,1.7);
        for(let j=0;j<4;j++)ellipse(ctx,x+wobble*(.35+j*.17),-49+j*6,2,.9,ink);
      }
      break;
    case 'telescope':
      stroke(ctx,[[0,-28],[-20,0],[12,0],[0,-28],[23,-1]],wood[1],2.2);
      ctx.translate(2,-35);ctx.rotate(-.47+pulse*.18);
      rect(ctx,-23,-6,48,11,c('#667b8c'));
      rect(ctx,-14,-6,4,11,c('#ba9b69'));
      rect(ctx,13,-7,5,13,c('#d1b27c'));
      ellipse(ctx,23,-.5,3.2,6,c('#3e535f'));ellipse(ctx,24,-1,1.4,3.3,c('#8dc4ce'));
      break;
  }
  ctx.restore();
}
