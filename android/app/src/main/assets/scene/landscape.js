import { laneY } from './catalog.js';
import { landmarkUnit } from './navigation.js';
import { blend, clamp, ellipse, glow, gradient, leaf, mix, pebble, polygon,
  random, rect, shadow, stroke } from './paint.js';

const sunlight = {
  dawn: ['#e5a49a', .24, '#f6d9bb', .25],
  morning: ['#ecdbbc', .12, '#ffe8c3', .12],
  noon: ['#ffffff', 0, '#ffffff', 0],
  afternoon: ['#dfab6d', .16, '#f1ca9b', .16],
  sunset: ['#d47270', .37, '#f4b884', .35],
  night: ['#142343', .72, '#293454', .70],
};

export function lighting(phase, weather) {
  const [sky, air, floor, tint] = sunlight[phase] ?? sunlight.noon;
  const dim = { storm: .29, rain: .18, snow: .12, fog: .20, heatWave: .06 }[weather] ?? 0;
  const shade = phase === 'night' ? '#151939' : '#5b657c';
  const memoize = transform => {
    const cache = new Map();
    return value => {
      if (!cache.has(value)) cache.set(value, transform(value));
      return cache.get(value);
    };
  };
  return {
    sky: memoize(color => blend(blend(color, sky, air), shade, dim)),
    ground: memoize(color => blend(blend(color, floor, tint), shade, dim * .75)),
    night: phase === 'night',
    bright: phase === 'dawn' || phase === 'sunset' || phase === 'night',
  };
}

const rockPal = {
  sand: ['#604f3e','#9a744e','#cca36b','#efc992'],
  andes: ['#3b4834','#667352','#899266','#bdc187'],
  limestone: ['#565846','#85846d','#a9a585','#cfc7a8'],
  snow: ['#648095','#849ab0','#b5cbd7','#e1edf0'],
};

function clouds(ctx, width, height, rand, light) {
  const colors = ['#9cb7cc','#cee0e4','#f1f0e5','#fff9e7'].map(light.sky);
  for (let i = 0; i < 12; i++) {
    const x = width * rand();
    const y = height * (.030 + rand() * .29);
    const s = (.25 + rand() * 1.05) * (1 - y / height);
    const span = Math.min(width * .42, 148) * s;
    const tops = [];
    for (let p = 0; p <= 10; p++) {
      const t = p / 10;
      const rise = (2 + rand() * 16) * Math.sin(t * Math.PI)**.65;
      tops.push([x+(t-.5)*span,y-rise*s]);
    }
    polygon(ctx,[...tops,[x+span*.55,y+2*s],[x+span*.32,y+4*s],
      [x-span*.26,y+3*s],[x-span*.56,y+1.8*s]],gradient(ctx,x,y-23*s,x,y+7*s,colors.slice().reverse()));
    for (let p=1;p<tops.length-1;p++) {
      const [px,py]=tops[p], r=span*(.047+rand()*.048);
      const lobe=gradient(ctx,px-r*.32,py-r,px+r*.23,py+r,
        [colors[3],colors[2],colors[1]]);
      ellipse(ctx,px,py+.15*r,r,r*(.51+rand()*.32),lobe,-.14);
      if(p%3===0)stroke(ctx,[[px-r*.56,py+4*s],[px,py+6*s],[px+r*.49,py+4*s]],colors[1],.68*s);
    }
  }
}

function ridges(ctx, width, horizon, theme, seed, light) {
  const rand = random(seed + 148);
  if (!['alps','andes','hills','coast','desert','woodland'].includes(theme)) return;
  const swatches = {
    woodland: ['#82719b','#6c688c','#46585e'],
    hills: ['#628ea0','#6a9c89','#49755e'],
    coast: ['#719eb5','#689689','#5c7e68'],
    desert: ['#d0b177','#b78454','#a27043'],
    alps: ['#799bb3','#6487a4','#546d88'],
    andes: ['#709aaa','#648d81','#537a60'],
  }[theme];
  const sharp = ['alps','andes','desert'].includes(theme);
  const count = theme === 'desert' ? 14 : 10;
  for (let depth = 0; depth < 3; depth++) {
    const color = light.sky(swatches[depth]);
    const y = horizon + depth * 13;
    const main = [];
    for (let n = -1; n <= count + 1; n++) {
      const x = n * width / count;
      const wave = (1 - Math.abs(x / width - .56)) * (depth === 2 ? .75 : 1);
      const hill = (sharp ? 72 : 40) + rand() * (sharp ? 128 : 62);
      main.push([x, y - hill * wave * (depth === 2 ? .68 : 1)]);
    }
    const points = [];
    for(let j=1;j<main.length;j++){
      const a=main[j-1], b=main[j];
      for(let step=0;step<5;step++){
        const t=step/5;
        const jitter=(rand()-.46)*Math.sin(t*Math.PI)*(sharp?18:7);
        points.push([mix(a[0],b[0],t),mix(a[1],b[1],sharp?t:(1-Math.cos(t*Math.PI))*.5)+jitter]);
      }
    }
    points.push(main[main.length-1]);
    const base = [...points, [width,y+10],[0,y+10]];
    polygon(ctx, base, gradient(ctx, 0, y - 170, 0, y + 4,
      [color, blend(color, light.sky('#c2cfc3'), .27)]));
    ctx.save();
    ctx.clip();
    const grain = random(seed+depth*41+379);
    for(let fleck=0;fleck<265;fleck++){
      const x=grain()*width, py=y-grain()*155;
      const s=1+grain()*(depth+1)*2.7;
      const ink=blend(color,light.sky(fleck%3===0 ? '#d3dedb' : '#42586a'),.17+grain()*.19);
      polygon(ctx,[[x-s,py],[x+s*.8,py-s*.7],[x+s*1.9,py+s*.37],
        [x+s*.83,py+s*.57],[x-s*.34,py+s*.39]],ink);
    }
    for (let n = 1; n < main.length - 1; n++) {
      const [x, py] = main[n];
      const next = main[n+1], prev = main[n-1];
      if (py > Math.min(next[1], prev[1]) - 12) continue;
      const slope = sharp ? .28 : .14;
      polygon(ctx, [[x,py], [next[0],next[1]],[x+width/count*.5,y+7],[x-5,y-10]],
        blend(color, light.sky('#273856'), slope));
      for(let vein=0;vein<6;vein++){
        const t=(vein+1)/7, vx=mix(x,next[0],t), vy=mix(py,next[1],t);
        stroke(ctx,[[vx,vy+2],[vx+width*.014,vy+(y-vy)*.32],
          [vx+width*.020,vy+(y-vy)*.53],[vx+width*.039,vy+(y-vy)*.83]],
          blend(color,light.sky(vein%2?'#495b6d':'#c3c6b2'),.19+rand()*.15),.45+rand()*.88);
      }
      if (theme === 'alps' || theme === 'andes' && depth === 0) {
        const snow = light.sky(depth === 0 ? '#f1f1df' : '#d2dce0');
        const size = 12 + rand() * 35;
        polygon(ctx, [[x,py],[mix(x,next[0],.38),py+size*.83],[x+4,py+size*.58],
          [x-5,py+size*1.25],[mix(x,prev[0],.46),py+size*.89],[x-6,py+5]],snow);
        polygon(ctx, [[x,py],[x+4,py+size*.58],[x-5,py+size*1.25],[x+1,py+6]],
          light.sky('#9eb8cd'));
      }
    }
    ctx.restore();
  }
}

function water(ctx,width,y,height,rand,light) {
  rect(ctx,0,y,width,height,gradient(ctx,0,y,0,y+height,
    ['#83bac3','#468599','#476f87'].map(light.sky)));
  const horizon = y + Math.min(110,height);
  for (let i = 0; i < 320; i++) {
    const py=y+rand()*height;
    const w=(.8+rand()*15)*(1+(py-y)/height*3);
    const x=rand()*width;
    rect(ctx,x,py,w,.35+rand()*1.08,light.sky(i%3===0?'#b2cbd0':i%2?'#609eae':'#85aab4'));
  }
  stroke(ctx,[[0,horizon],[width,horizon]],light.sky('#587889'),1.8);
}

function grassTuft(ctx,x,y,r,rand,colors) {
  for(let i=0;i<5;i++){
    const dx=(rand()-.5)*r*1.9, h=(.3+rand()*.9)*r;
    polygon(ctx,[[x+dx*.61,y],[x+dx,y-h],[x+dx*.61+r*.28,y-.1*r]],colors[i%colors.length]);
  }
}

export function flowers(ctx,x,y,size,look,rand,light) {
  const palettes = {
    blue:['#526bb8','#86ade8','#c1d7f1','#ddcefb'],
    red:['#bb3f54','#f16c67','#fcc496','#fff4b1'],
    violet:['#663883','#975cbb','#d398ea','#fae2bd'],
    meadow:['#f4ac7a','#ffda77','#ec9eca','#c9c1ee'],
  };
  const petals=(palettes[look]??palettes.meadow).map(light.ground);
  const green=['#33593b','#56793a','#849d4a','#b9bc69'].map(light.ground);
  for(let i=0;i<31;i++){
    const px=x+(rand()-.5)*96*size;
    const py=y-(rand()*.85+rand()*.15)*34*size;
    grassTuft(ctx,px,py,(2.4+rand()*7)*size,rand,green);
    const r=(1.5+rand()*2.5)*size, fy=py-r*(.9+rand()*1.9);
    stroke(ctx,[[px,py],[px+r*.1,fy]],green[1],Math.max(.56,size));
    for(let p=0;p<5;p++){
      const a=p*Math.PI*2/5;
      ellipse(ctx,px+r*.74*Math.cos(a),fy+r*.51*Math.sin(a),r*.63,r*.48,petals[i%4],a);
    }
    ellipse(ctx,px,fy,r*.44,r*.31,light.ground('#f2bd66'));
  }
}

export function foliage(ctx,x,y,rx,ry,colors,rand,density){
  for(let i=0;i<density;i++){
    const phase=rand()*Math.PI*2, radial=Math.sqrt(rand());
    const dx=Math.cos(phase)*radial, dy=Math.sin(phase)*radial;
    const px=x+dx*rx, py=y+dy*ry;
    const r=(.36+rand()*.86)*Math.max(2,rx*.112);
    const index=clamp(Math.floor((.43-dy*.27-dx*.15+rand()*.26)*colors.length),0,colors.length-1);
    const ink=colors[index];
    polygon(ctx,[[px-r,py+r*.21],[px-r*.74,py-r*.33],[px-r*.22,py-r*.52],
      [px+r*.39,py-r*.47],[px+r*.93,py-r*.14],[px+r*.77,py+r*.42],[px-r*.18,py+r*.58]],ink);
    if (i%4===0) {
      stroke(ctx,[[px-r*.46,py-r*.04],[px+r*.07,py-r*.23],[px+r*.56,py-r*.19]],
        colors[Math.min(colors.length-1,index+1)],.55+r*.065);
    }
  }
}

const treePal = {
  oak: ['#294433','#3e6136','#577b3d','#7f9747','#abc565'],
  violet: ['#392743','#54305e','#754585','#a265b0','#d19edc'],
  forest: ['#233e38','#385747','#53725a','#6b9471','#99b68a'],
  olive: ['#3e5241','#587455','#719166','#9ba982','#c0c0a1'],
};

function trunk(ctx,x,y,w,h,rand,light,olive){
  const dark=light.ground('#362835'), mid=light.ground(olive?'#695c44':'#665039');
  const lit=light.ground(olive?'#a2946c':'#aa8555');
  const lean=olive?-.22:-.08;
  const tx=x+w*lean, top=y-h;
  polygon(ctx,[[x-w*1.7,y+2],[x-w*.75,y-h*.11],[x-w*.53,y-h*.29],
    [x-w*.44,y-h*.57],[tx-w*.21,top],[tx+w*.34,top-w*.14],[x+w*.21,y-h*.53],
    [x+w*.36,y-h*.23],[x+w*.81,y-h*.06],[x+w*1.65,y+3],[x+w*.43,y+.5],
    [x-w*.12,y+4],[x-w*.62,y+1]],dark);
  polygon(ctx,[[x-w*1.48,y+1],[x-w*.46,y-h*.12],[x-w*.16,y-h*.45],[tx-w*.07,top],
    [tx+w*.15,top],[x+w*.22,y-h*.41],[x+w*.17,y-h*.12],[x+w*.66,y+w*.11],
    [x-w*.08,y-h*.04],[x-w*.78,y+2]],mid);
  for(let i=0;i<28;i++){
    const fat=(rand()-.50)*w*.90, t=rand()*.86, py=y-t*h;
    const cx=mix(x,tx,t)+fat;
    const length=h*(.036+rand()*.10);
    stroke(ctx,[[cx,py],[cx-w*.12,py-length*.55],[cx-w*.03,py-length]],i%3?dark:lit,.8+rand()*w*.058);
  }
}

function tree(ctx,x,y,size,look,rand,light) {
  const w=27*size, h=148*size, olive=look==='olive';
  const palette=(treePal[look]??treePal.oak).map(light.ground);
  shadow(ctx,x,y+1,w*2.45,w*.36,.53);
  trunk(ctx,x,y,w,h,rand,light,olive);
  const arms=[[-63,-122,.60],[38,-126,.58],[-28,-163,.51],[43,-172,.49],
    [-67,-172,.26],[-12,-192,.37]];
  for(const [dx,dy,share] of arms){
    const tail=[x+dx*size,y+dy*size*(olive?.76:1)];
    const joint=[x+dx*.38*size,y+(dy*.55-11)*size*(olive?.77:1)];
    const fork=[x+(dx>0?4:-4)*size,y-h*share];
    const ink=light.ground('#594332');
    polygon(ctx,[fork,[joint[0]-7*size,joint[1]+6*size],tail,
      [joint[0]+6*size,joint[1]-2*size],[fork[0]+12*size,fork[1]-4*size]],ink);
    stroke(ctx,[[fork[0]+2*size,fork[1]-2*size],joint,tail],light.ground('#8a6d4d'),2.1*size);
  }
  for(let n=0;n<7;n++){
    const step=n/6;
    const cx=x+(step-.47)*171*size, cy=y-(123+Math.sin(step*Math.PI)*57)*size*(olive?.76:1);
    const rx=(41+rand()*17)*size, ry=(olive?24:36)*size;
    ellipse(ctx,cx,cy,rx,ry,palette[0]);
    foliage(ctx,cx,cy-4*size,rx*1.05,ry*1.08,palette,rand,128);
  }
  for(let i=0;i<8;i++){
    const dx=(i/7-.5)*85*size;
    grassTuft(ctx,x+dx,y+2*size,5.5*size,rand,palette);
  }
}

function pine(ctx,x,y,size,look,rand,light) {
  const colors=['#233d42','#35555a','#4b7070','#688686','#aac2c3'].map(light.ground);
  const snow=['#627788','#94adbd','#c2d6dc','#e8eeea'].map(light.ground);
  const h=155*size, w=43*size;
  shadow(ctx,x,y,w*1.16,8*size,.34);
  rect(ctx,x-3*size,y-h*.72,6*size,h*.73,light.ground('#5c493f'));
  for(let i=0;i<7;i++){
    const f=1-i*.124, py=y-(.08+i*.122)*h, span=w*f;
    const edge=[[x-span,py],[x-span*.61,py-h*.16],[x-2*size,py-h*.36],
      [x+span*.44,py-h*.19],[x+span,py],[x+span*.34,py+4*size],[x-span*.32,py+2*size]];
    polygon(ctx,edge,colors[i%3],colors[0],.85*size);
    if(look==='snow') {
      polygon(ctx,[[x-span*.91,py-h*.012],[x-span*.62,py-h*.16],[x-2*size,py-h*.36],
        [x+span*.53,py-h*.145],[x+span*.76,py-h*.046],[x+span*.26,py-h*.086],
        [x+span*.15,py-h*.055],[x-span*.18,py-h*.079],[x-span*.44,py-h*.037]],snow[i%3+1]);
    }
    for(let j=0;j<11;j++){
      const dx=(rand()-.5)*span*1.65, dy=rand()*h*.105;
      stroke(ctx,[[x+dx*.74,py-dy-4*size],[x+dx,py-dy]],look==='snow'?snow[2]:colors[3],size);
    }
  }
}

function cypress(ctx,x,y,size,rand,light) {
  const colors=treePal.olive.map(light.ground);
  shadow(ctx,x,y,23*size,4*size,.36);
  rect(ctx,x-2*size,y-68*size,4*size,69*size,light.ground('#695741'));
  for(let band=0;band<12;band++){
    const f=band/11, py=y-11*size-f*142*size;
    const rx=Math.min(1,(1-f)*2.1)*17*size;
    if(rx<.2) continue;
    foliage(ctx,x+Math.sin(f*2.7)*3*size,py,rx,12*size,colors,rand,36);
  }
}

function outcrop(ctx,x,y,size,look,rand,light) {
  const colors=(rockPal[look]??rockPal.limestone).map(light.ground);
  shadow(ctx,x,y,58*size,8*size,.42);
  for(let i=0;i<17;i++){
    const f=i/16, xx=x+(rand()-.5)*(67+f*38)*size, py=y-(1-f)*29*size;
    pebble(ctx,xx,py,(4+rand()*20)*size,(3+rand()*12)*size,colors,rand);
  }
}

function masonry(ctx,x,y,width,height,size,light,rand,look='limestone') {
  const stone=(rockPal[look]??rockPal.limestone).map(light.ground);
  rect(ctx,x,y,width,height,stone[0]);
  const rows=Math.max(1,Math.round(height/(10*size)));
  for(let row=0;row<rows;row++){
    const h=height/rows, py=y+row*h;
    for(let n=0,px=x-(row%2)*10*size;px<x+width; n++){
      const w=(12+rand()*16)*size, start=Math.max(px,x), end=Math.min(px+w,x+width);
      if(end>start+.09) {
        rect(ctx,start+.6*size,py+.9*size,end-start-1.2*size,h-1.7*size,stone[1+(n+row)%2]);
        rect(ctx,start+1.6*size,py+size,Math.max(0,end-start-2.5*size),.80*size,stone[3]);
      }
      px+=w;
    }
  }
}

function roof(ctx,x,y,w,h,look,rand,light) {
  const alpine=look==='alpine';
  const cap=[['#523740','#9a5035','#c86f45','#e19a67'],
    ['#52657a','#738aa0','#d5dee1','#e7eee8']][alpine?1:0].map(light.ground);
  const points=[[x-w*.61,y],[x-w*.34,y-h*.57],[x,y-h],[x+w*.45,y-h*.49],[x+w*.65,y]];
  polygon(ctx,points,cap[0]);
  ctx.save();
  ctx.clip();
  rect(ctx,x-w*.66,y-h,w*1.32,h,gradient(ctx,x-w*.4,y-h,x+w*.54,y,[cap[3],cap[1],cap[0]]));
  for(let row=0;row<=h/(5*1.05);row++){
    const py=y-row*5.25, shift=row%2*7;
    for(let px=x-w*.7-shift;px<x+w*.7;px+=14){
      rect(ctx,px+.5,py-3.7,12.9,3.5,cap[1+Math.floor(rand()*3)]);
      stroke(ctx,[[px+.5,py-3.5],[px+13,py-3.5]],cap[3],.67);
    }
  }
  ctx.restore();
  stroke(ctx,points,cap[0],2);
  if(alpine) {
    polygon(ctx,[[x-w*.52,y-h*.09],[x-w*.22,y-h*.73],[x,y-h],[x+w*.19,y-h*.74],
      [x+w*.48,y-h*.18],[x+w*.27,y-h*.24],[x-w*.14,y-h*.22]],
      gradient(ctx,x-w*.23,y-h,x+w*.23,y,[cap[3],cap[2],cap[1]]));
    polygon(ctx,[[x-w*.47,y-h*.15],[x-w*.21,y-h*.65],[x-w*.07,y-h*.82],
      [x-w*.01,y-h*.57],[x-w*.18,y-h*.27],[x-w*.30,y-h*.29]],cap[3]);
    for(let snow=0;snow<12;snow++){
      const t=rand(), px=x+mix(-.32,.32,t)*w, py=y-h*(.23+(1-Math.abs(t-.5)*2)*rand()*.60);
      stroke(ctx,[[px-w*.01,py],[px+w*.036,py+h*.042],[px+w*.065,py+h*.024]],cap[snow%2+2],.95);
    }
  }
}

function windowFrame(ctx,x,y,w,h,light) {
  rect(ctx,x-1.8,y-1.8,w+3.6,h+3.6,light.ground('#816346'));
  rect(ctx,x,y,w,h,light.night?'#e2a85c':light.ground('#3a4f61'));
  rect(ctx,x+w*.46,y,w*.08,h,light.ground('#ac8861'));
  rect(ctx,x,y+h*.46,w,h*.08,light.ground('#ac8861'));
  rect(ctx,x-1.9,y+h+.8,w+3.8,1.9,light.ground('#dac6a3'));
}

function house(ctx,x,y,size,look,rand,light) {
  const w=110*size,h=91*size,rh=64*size;
  const stone=look==='paris'?'#cdbfaa':look==='alpine'?'#8b6951':'#dca982';
  shadow(ctx,x+8*size,y,w*.76,h*.11,.45);
  rect(ctx,x-w*.48,y-h,w,h,gradient(ctx,x-w*.43,y-h,x+w*.52,y,
    [stone,blend(stone,'#594856',.21)].map(light.ground)));
  polygon(ctx,[[x+w*.5,y-h],[x+w*.68,y-h*.87],[x+w*.68,y],[x+w*.5,y]],
    light.ground(look==='alpine'?'#634835':'#937462'));
  if(look==='alpine') {
    for(let i=0;i<9;i++){
      rect(ctx,x-w*.48,y-h+i*h/9,w,h/11,light.ground(i%2?'#8d6b4e':'#aa845e'));
      stroke(ctx,[[x-w*.48,y-h+i*h/9],[x+w*.51,y-h+i*h/9]],light.ground('#604b3b'),1.4*size);
    }
    stroke(ctx,[[x-w*.41,y-h],[x-w*.41,y],[x+w*.48,y],[x+w*.48,y-h]],light.ground('#604233'),4*size);
  } else {
    for(let i=0;i<85;i++){
      const px=x-w*.46+rand()*w*.91, py=y-h+rand()*h;
      rect(ctx,px,py,(2+rand()*9)*size,.45+rand()*1.25,
        light.ground(i%2?'#e1be9e':'#b68d73'));
    }
  }
  rect(ctx,x-w*.49,y-h+6*size,w*1.015,5*size,light.ground('#634b45'));
  rect(ctx,x-w*.49,y-3*size,w*1.018,4*size,light.ground('#685d50'));
  const dark=light.ground('#3c3135');
  rect(ctx,x-w*.10,y-h*.49,w*.22,h*.49,dark);
  rect(ctx,x-w*.084,y-h*.48,w*.17,h*.47,light.ground('#775440'));
  rect(ctx,x+w*.061,y-h*.24,2.2*size,2.2*size,light.ground('#bfa075'));
  for(const dx of [-.35,.24]) for(const py of [.72,.36]) windowFrame(ctx,x+dx*w,y-h*py,w*.15,h*.197,light);
  roof(ctx,x,y-h+6*size,w,rh,look,rand,light);
  if(look==='alpine') {
    stroke(ctx,[[x-w*.56,y-h],[x+w*.59,y-h]],light.ground('#d5e3e9'),4.0*size);
    ellipse(ctx,x,y-1,w*.6,4*size,light.ground('#c2d4de'));
  }
  const chimney=look==='alpine'?'#b39473':'#a17b68';
  rect(ctx,x+w*.30,y-h-rh*.74,11*size,28*size,light.ground(chimney));
  rect(ctx,x+w*.285,y-h-rh*.765,14.3*size,4*size,light.ground('#6c534a'));
}

function skyline(ctx,w,y,size,look,rand,light) {
  const pastels = look==='paris'
    ? ['#b2bbc5','#ddd2c5','#baa996','#8c9fb0','#9a9eaa']
    : ['#bbb5a6','#bca891','#caad95','#898fa1','#b9947e'];
  for(let layer=0;layer<3;layer++){
    const foot=y-(2-layer)*13*size;
    for(let x=-12;x<w+20;){
      const sw=(9+rand()*22)*(size+layer*.11), h=(12+rand()*52)*(size+layer*.08);
      const ink=light.sky(pastels[Math.floor(rand()*pastels.length)]);
      rect(ctx,x,foot-h,sw,h,ink);
      polygon(ctx,[[x-2,foot-h],[x+sw*.39,foot-h-(5+rand()*15)*size],[x+sw+2,foot-h]],
        light.sky(look==='london'?'#778698':look==='paris'?'#697d91':'#99796a'));
      for(let py=foot-h+6;py<foot-3;py+=8){
        for(let dx=4;dx<sw-3;dx+=6)rect(ctx,x+dx,py,2.2,3.3,light.sky('#6d8295'));
      }
      x+=sw+4*rand();
    }
  }
}

function rail(ctx,x,y,size,look,width,light){
  const w=width*size,h=(look==='iron'?20:22)*size;
  const ink=light.ground(look==='brass'?'#886338':'#3d4b4d'), hi=light.ground(look==='brass'?'#d9a95a':'#7d8d83');
  shadow(ctx,x,y,w*.55,5*size,.32);
  for(let i=0;i<=24;i++){
    const px=x-w*.5+i*w/24;
    stroke(ctx,[[px,y],[px,y-h]],ink,(i%6===0?3:1.7)*size);
    if(i%6===0) { ellipse(ctx,px,y-h-2*size,3.3*size,3.4*size,hi); continue; }
    stroke(ctx,[[px-3*size,y-h*.63],[px,y-h*.84],[px+3*size,y-h*.63],[px,y-h*.35],[px-3*size,y-h*.63]],hi,.75*size);
  }
  stroke(ctx,[[x-w*.51,y-h],[x+w*.51,y-h]],ink,4*size);
  stroke(ctx,[[x-w*.51,y-h-1.3*size],[x+w*.51,y-h-1.3*size]],hi,1.05*size);
  stroke(ctx,[[x-w*.51,y-3*size],[x+w*.51,y-3*size]],ink,2.6*size);
}

function wall(ctx,x,y,w,height,size,rand,light,look){
  shadow(ctx,x,y+1,w*.56,6*size,.30);
  masonry(ctx,x-w/2,y-height,w,height,size,light,rand,look);
  rect(ctx,x-w*.511,y-height-3*size,w*1.022,4.8*size,light.ground('#bbb28a'));
  stroke(ctx,[[x-w*.51,y-height-3.1*size],[x+w*.51,y-height-3.1*size]],light.ground('#d0c39e'),.74*size);
}

function arch(ctx,x,y,w,h,fill){
  ctx.beginPath();
  ctx.moveTo(x-w/2,y);
  ctx.lineTo(x-w/2,y-h*.59);
  ctx.quadraticCurveTo(x-w/2,y-h,x,y-h);
  ctx.quadraticCurveTo(x+w/2,y-h,x+w/2,y-h*.59);
  ctx.lineTo(x+w/2,y);
  ctx.closePath();
  ctx.fillStyle=fill;
  ctx.fill();
}

function bridge(ctx,x,y,width,size,look,rand,light){
  const h=(look==='castle'?72:31)*size, w=width;
  const inset=look==='castle'?7:4;
  masonry(ctx,x-w*.50,y-h,w,h,size*.8,light,rand);
  const by=y+2*size;
  for(let i=0;i<6;i++){
    const mid=x-w*.43+w*.172*i, archW=w*.133;
    arch(ctx,mid,by,archW+inset*size,h*.83,light.ground('#847b67'));
    arch(ctx,mid,by,archW,h*.72,light.sky(look==='castle'?'#688b85':'#6a9ba9'));
    stroke(ctx,[[mid-archW*.61,y-h*.23],[mid-archW*.59,y-h*.57],[mid,y-h*.84],
      [mid+archW*.57,y-h*.57]],light.ground('#cbba99'),1.4*size);
  }
  rail(ctx,x,y-h+2*size,size*.54,'iron',w/(size*.54),light);
}

function tower(ctx,x,y,size,height,look,rand,light){
  const w=(look==='london'?37:43)*size, h=height*size;
  masonry(ctx,x-w*.50,y-h,w,h,size,light,rand);
  polygon(ctx,[[x+w*.50,y-h],[x+w*.66,y-h+7*size],[x+w*.66,y],[x+w*.50,y]],
    light.ground('#7e7869'));
  for(let level=0;level<5;level++){
    const py=y-h+(14+13*level)*size;
    if(py<y-6*size) arch(ctx,x,py,8*size,13*size,light.ground('#37414b'));
  }
  const waist=y-h+3*size;
  rect(ctx,x-w*.63,waist,w*1.29,7*size,light.ground('#bdb198'));
  if(look==='london'){
    ellipse(ctx,x,waist+15*size,11*size,11*size,light.ground('#52463f'));
    ellipse(ctx,x,waist+15*size,8.8*size,8.8*size,light.ground('#eadabd'));
    stroke(ctx,[[x,waist+8*size],[x,waist+15*size],[x+5*size,waist+17*size]],light.ground('#463c3c'),1.4*size);
  }
  const copper=light.ground(look==='london'?'#477174':'#b06445');
  polygon(ctx,[[x-w*.65,waist],[x,y-h-37*size],[x+w*.65,waist]],copper);
  polygon(ctx,[[x,y-h-37*size],[x+w*.07,waist],[x+w*.65,waist]],light.ground('#674b46'));
  stroke(ctx,[[x,y-h-37*size],[x,y-h-47*size]],light.ground('#605446'),1.65*size);
}

function castle(ctx,x,y,size,rand,light) {
  const w=128*size,h=66*size;
  masonry(ctx,x-w*.54,y-h,w,h,size,light,rand);
  for(let j=0;j<7;j++) {
    const px=x-w*.49+j*w*.136;
    masonry(ctx,px,y-h-10*size,w*.077,12*size,size*.7,light,rand);
    if(j%2===0) arch(ctx,px+7*size,y-14*size,7.5*size,13*size,light.ground('#4d5150'));
  }
  tower(ctx,x-w*.45,y,size*.85,110,'castle',rand,light);
  tower(ctx,x+w*.31,y,size,153,'castle',rand,light);
  tower(ctx,x-w*.02,y,size*.67,128,'castle',rand,light);
  arch(ctx,x+w*.02,y,w*.17,h*.55,light.ground('#3b403f'));
}

function temple(ctx,x,y,size,rand,light){
  const w=133*size,h=69*size;
  for(let i=0;i<5;i++){
    const span=w*(1.26-i*.053), py=y-(i+1)*4.45*size;
    rect(ctx,x-span*.5,py,span,5*size,light.ground(i%2?'#b8b091':'#d5cbb1'));
    rect(ctx,x-span*.5,py,span,.94*size,light.ground('#efe2bf'));
  }
  masonry(ctx,x-w*.52,y-h-22*size,w,h,size*.73,light,rand);
  const top=y-h-18*size;
  rect(ctx,x-w*.55,top,w*1.1,h*.86,light.ground('#9a917e'));
  for(let i=0;i<7;i++){
    const px=x-w*.48+i*w*.16;
    rect(ctx,px,top,10.6*size,h*.78,gradient(ctx,px,top,px+10.6*size,top,
      ['#ad9e84','#e8ddbd','#d0c4a3','#9b927d'].map(light.ground)));
    for(let f=0;f<4;f++)rect(ctx,px+(f*2.34+1.35)*size,top+4*size,.64*size,h*.69,light.ground('#ab9d83'));
    rect(ctx,px-2*size,top-2*size,15*size,5*size,light.ground('#c5b598'));
    rect(ctx,px-2*size,top+h*.76,15*size,4*size,light.ground('#dbcfac'));
  }
  const capital=light.ground('#e4d7ba'), edge=light.ground('#837965');
  polygon(ctx,[[x-w*.60,top],[x,top-31*size],[x+w*.60,top]],capital,edge,1.4*size);
  polygon(ctx,[[x-w*.48,top-4*size],[x,top-25*size],[x+w*.48,top-4*size]],
    light.ground('#b8ae93'));
  rect(ctx,x-w*.60,top,w*1.20,4*size,capital);
}

function lamp(ctx,x,y,size,look,light) {
  const ink=light.ground('#333c44'), edge=light.ground('#7c8072');
  const glass=light.night?'#ffe2a1':light.ground('#ddd8bb');
  shadow(ctx,x,y,18*size,4*size,.28);
  rect(ctx,x-6*size,y-5*size,12*size,5*size,ink);
  rect(ctx,x-2*size,y-94*size,4*size,89*size,ink);
  rect(ctx,x-2*size,y-88*size,1.25*size,70*size,edge);
  ellipse(ctx,x,y-36*size,4.8*size,4*size,ink);
  polygon(ctx,[[x-9*size,y-116*size],[x+9*size,y-116*size],[x+6*size,y-96*size],
    [x-6*size,y-96*size]],glass,ink,1.4*size);
  polygon(ctx,[[x-12*size,y-116*size],[x,y-127*size],[x+12*size,y-116*size]],ink);
  stroke(ctx,[[x,y-116*size],[x,y-96*size]],ink,1.35*size);
  if(light.night) glow(ctx,x,y-106*size,28*size,'#ffe4aeae','#efbe6b60');
}

export function promenadeLamps(width, footY, size) {
  return [.17,.35,.54,.70].map((x,index)=>({ x:x*width, y:footY-(3-index)*17*size,
    size:size*(.45+.15*index) }));
}

export function wheel(ctx,x,y,size,look,light,angle=0){
  const radius=75*size, py=y-radius-13*size;
  const metal=light.ground('#656876'), rim=light.ground('#b88c5a'), bulb=light.night?'#ffd279':light.ground('#e7bc74');
  ctx.beginPath();ctx.arc(x,py,radius,0,2*Math.PI);ctx.strokeStyle=metal;ctx.lineWidth=4*size;ctx.stroke();
  for(let i=0;i<16;i++){
    const a=angle+i*Math.PI*2/16, sx=x+radius*Math.cos(a), sy=py+radius*Math.sin(a);
    stroke(ctx,[[x,py],[sx,sy]],i%2?rim:metal,1.5*size);
    rect(ctx,sx-7*size,sy-1*size,14*size,9*size,metal);
    rect(ctx,sx-4.9*size,sy,9.8*size,4.2*size,bulb);
    ellipse(ctx,sx,sy-3*size,2*size,2*size,bulb);
  }
  stroke(ctx,[[x-radius*.63,y],[x,py],[x+radius*.65,y]],metal,4.1*size);
  ellipse(ctx,x,py,8*size,8*size,rim);
  ellipse(ctx,x,py,4*size,4*size,bulb);
}

export function market(ctx,x,y,size,look,rand,light){
  const w=80*size,h=50*size, roof=look==='blue'?['#52718c','#8ec3c6']:['#94524d','#e9bb83'];
  const wood=light.ground('#745242');
  shadow(ctx,x,y,w*.65,7*size,.34);
  for(const s of [-1,1])rect(ctx,x+s*w*.44-2.1*size,y-h,4.2*size,h,wood);
  rect(ctx,x-w*.45,y-22*size,w*.91,16*size,light.ground('#93684b'));
  polygon(ctx,[[x-w*.57,y-h+6*size],[x-w*.44,y-h-18*size],[x+w*.41,y-h-18*size],[x+w*.57,y-h+6*size]],wood);
  for(let i=0;i<10;i++){
    const f=i/10,next=(i+1)/10;
    polygon(ctx,[[x+w*(-.55+f*1.1),y-h+4*size],[x+w*(-.44+f*.86),y-h-18*size],
      [x+w*(-.44+next*.86),y-h-18*size],[x+w*(-.55+next*1.1),y-h+4*size]],
      light.ground(roof[i%2]));
  }
  for(let i=0;i<11;i++) ellipse(ctx,x+(rand()-.5)*w*.77,y-(22+rand()*5)*size,2.3*size,2.2*size,
    light.ground(i%2?'#b36047':'#d9a85a'));
}

function coaster(ctx,x,y,w,size,light) {
  const parts=[];
  for(let i=0;i<=40;i++){
    const t=i/40, px=x+(t-.5)*w;
    const py=y-(8+(Math.sin(t*3.7)**2*.56+Math.sin(t*8.9)**2*.44)*96)*size;
    parts.push([px,py]);
    if(i%3===0)stroke(ctx,[[px,py],[px,y]],light.ground('#6c7986'),1.5*size);
  }
  stroke(ctx,parts,light.ground('#aa704e'),3.2*size);
  stroke(ctx,parts.map(([x1,y1])=>[x1,y1+5*size]),light.ground('#aeb1ab'),1.8*size);
}

function eiffel(ctx,x,y,size,light) {
  const width=69*size,h=201*size;
  const gl=light.sky('#656d7a'), lit=light.sky('#a6a4a0');
  const profile=[[-.52,0],[-.39,-.11],[-.22,-.31],[-.11,-.58],[-.056,-.80],[-.023,-.94],
    [0,-1],[.023,-.94],[.056,-.80],[.11,-.58],[.22,-.31],[.39,-.11],[.52,0],
    [.31,0],[.19,-.18],[0,-.25],[-.19,-.18],[-.31,0]];
  polygon(ctx,profile.map(([dx,dy])=>[x+dx*width,y+dy*h]),gl);
  for(let i=0;i<17;i++){
    const t=i/18, py=y-h*(.19+t*.73), span=width*.31*(1-t)**1.65+2*size;
    stroke(ctx,[[x-span,py],[x+span,py]],lit,.85*size);
    stroke(ctx,[[x-span,py],[x+span*.79,py-8*size]],light.sky('#858b91'),.67*size);
  }
}

function interior(ctx,w,h,size,rand,light){
  const wood=light.ground('#6c4934'), bright=light.ground('#a87d53');
  const wall=light.ground('#957c62');
  rect(ctx,0,0,w,h,gradient(ctx,0,0,w*.65,h*.73,['#3d2f34','#765b41','#ba9b71','#64503b'].map(light.ground)));
  for(let i=0;i<8;i++){
    const y=i*h*.157;
    const wip=(i%2)*16*size;
    for(let x=-wip;x<w;x+=41*size){
      rect(ctx,x,y,38.8*size,9*size,wall);
      rect(ctx,x+.9*size,y,37.1*size,.95*size,bright);
    }
  }
  const ww=Math.min(w*.55,246*size), wh=h*.64, wx=w*.56-ww*.5, wy=h*.107;
  rect(ctx,wx-9*size,wy-9*size,ww+18*size,wh+19*size,wood);
  rect(ctx,wx,wy,ww,wh,gradient(ctx,wx,wy,wx,wy+wh,['#559fcc','#bedbd9','#f5d890'].map(light.sky)));
  ctx.save();ctx.beginPath();ctx.rect(wx,wy,ww,wh);ctx.clip();
  ctx.translate(wx,wy);
  ridges(ctx,ww,wh*.78,'hills',571,light);
  polygon(ctx,[[0,wh*.71],[ww*.49,wh*.64],[ww,wh*.70],[ww,wh],[0,wh]],light.sky('#a9aa68'));
  // Mill framed by the rear window.
  const mx=ww*.72,my=wh*.81,mh=wh*.42;
  polygon(ctx,[[mx-14*size,my],[mx-10*size,my-mh],[mx+10*size,my-mh],[mx+15*size,my]],light.sky('#d9b084'));
  polygon(ctx,[[mx-13*size,my-mh],[mx,my-mh-12*size],[mx+13*size,my-mh]],light.sky('#9d6452'));
  for(let plane=0;plane<4;plane++){
    ctx.save();ctx.translate(mx,my-mh*.79);ctx.rotate(plane*Math.PI/2+.35);
    rect(ctx,0,-1.4*size,wh*.31,2.8*size,light.sky('#6b6c60'));
    rect(ctx,wh*.10,0,wh*.20,5*size,light.sky('#8b8066'));
    ctx.restore();
  }
  ctx.restore();
  rect(ctx,wx+ww*.47,wy,5*size,wh,wood);
  rect(ctx,wx,wy+wh*.49,ww,5*size,wood);
  rect(ctx,wx-13*size,wy+wh,ww+26*size,8.5*size,bright);
  for(let i=0;i<2;i++){
    const shelf=h*(.33+.25*i);
    rect(ctx,w*.02,shelf,w*.24,6*size,wood);
    for(let j=0;j<4;j++){
      const px=w*.044+j*w*.046, r=(8+rand()*8)*size;
      ellipse(ctx,px,shelf-r*.62,r*.46,r*.71,light.ground(j%2?'#a26344':'#937455'));
      ellipse(ctx,px-2*size,shelf-r*.88,r*.18,r*.46,light.ground('#d1a66d'));
    }
  }
  for(let i=0;i<4;i++){
    const x=w*(.84+i*.05),py=h*(.084+i*.17),r=(16+i*2)*size;
    ellipse(ctx,x,py,r*.48,r*.64,light.ground('#583e3f'));
    ellipse(ctx,x-1.9*size,py-1.1*size,r*.44,r*.59,light.ground('#b1714b'));
    ellipse(ctx,x+1*size,py,r*.25,r*.34,light.ground('#704b40'));
    stroke(ctx,[[x,py-r*.62],[x,py-r]],wood,1.55*size);
  }
  rect(ctx,0,0,w,Math.max(19,h*.07),light.ground('#4c3632'));
  rect(ctx,0,h*.053,w,6*size,light.ground('#b78552'));
  // The timber ceiling and wall braces meet at the same structural posts.
  for(const side of [0,1]) {
    const post=w*(side ? .954 : .046);
    rect(ctx,post-5*size,0,12*size,h*.99,light.ground('#594035'));
    rect(ctx,post-5*size,0,2.4*size,h*.99,light.ground('#a27751'));
    const inward=side ? -1 : 1;
    stroke(ctx,[[post,79*size],[post+inward*58*size,19*size]],wood,8*size);
    stroke(ctx,[[post,76*size],[post+inward*56*size,17*size]],bright,1.3*size);
  }
  for(const x of [w*.255,w*.744]) {
    stroke(ctx,[[x-w*.069,0],[x,29*size],[x+1.0*size,36*size]],wood,9*size);
    stroke(ctx,[[x-w*.069,1],[x,28*size]],bright,1.3*size);
  }
}

function floorBounds(scene,width,height,pad=0) {
  const lines=scene.lanes.map((lane,index)=>({ y:lane.y*height,
    left:lane.left*width, right:lane.right*width, index }));
  if(scene.floor==='paris'||scene.floor==='wood'||scene.floor==='terracotta') {
    const top=(scene.floor==='wood'?.51:scene.floor==='paris'?.553:.548)*height;
    return { lines, outline:[[-pad,top],[width+pad,top],[width+pad,height+pad],[-pad,height+pad]], top };
  }
  const left=scene.floor==='slate' ? -pad : lines[0].left-width*.055;
  const top=lines[0].y-height*.076;
  const outline=[
    [left,top],
    [lines[0].right+width*.055,top],
    ...lines.map(row=>[Math.min(width,row.right+width*.063),row.y]),
    [width+pad,height+pad],[-pad,height+pad],
    ...[...lines].reverse().map(row=>[scene.floor==='slate'?-pad:Math.max(0,row.left-width*.063),row.y]),
  ];
  return { lines, outline, top };
}

const ranges = {
  forest: ['#353c2b','#4d5233','#637142','#8d8754','#bc9a5b'],
  grass: ['#466937','#648c40','#83aa4b','#adbd65','#cbcc80'],
  vineyard: ['#455331','#627335','#809644','#98a950','#c9bf78'],
  clay: ['#53553b','#7d7346','#a28a59','#bea16a','#d0ae73'],
  andes: ['#4e5d3e','#687852','#82985a','#9eac66','#aca777'],
};

function pathCenter(t, floor) {
  const sweep = { forest:.095, grass:.06, clay:.13, vineyard:.07, andes:.08 }[floor];
  return .50 + Math.sin(t*5.8 + .72)*sweep*(1-t*.42);
}

function soil(ctx,scene,w,h,top,rand,light,pad){
  const colors=ranges[scene.floor].map(light.ground);
  const g=gradient(ctx,0,top,0,h,[colors[0],colors[2],colors[1],colors[0]]);
  rect(ctx,-pad,top,w+pad*2,h-top+pad,g);
  const edges=[];
  for(let i=0;i<=22;i++){
    const t=i/22;
    const path=pathCenter(t,scene.floor)*w;
    const span=w*(.10+t*.27)*(1+Math.sin(i*1.8)*.19);
    edges.push([path-span,mix(top,h,t),path+span]);
  }
  polygon(ctx,[...edges.map(([l,y])=>[l,y]),...edges.reverse().map(([,y,r])=>[r,y])],
    gradient(ctx,0,top,0,h,[colors[3],colors[4],colors[3]]));

  // Material patches get wider toward the camera. Seeded compact shapes
  // keep grass and soil continuous between the four walking depths.
  for(let i=0;i<1450;i++){
    const t=rand(), y=mix(top,h,t), x=rand()*w;
    const span=(.09+t*.22)*w;
    const space=Math.abs(x-pathCenter(t,scene.floor)*w)/Math.max(span,1);
    const edge=space>.67+rand()*.56;
    const r=(.8+rand()*3.8)*(1+t*2.15),q=r*(.15+rand()*.39);
    const ink=edge?colors[i%4]:blend(colors[3],colors[4],.30+(i%5)*.14);
    polygon(ctx,[[x-r,y],[x-r*.59,y-q*.63],[x+.2*r,y-q],[x+r,y-q*.31],
      [x+r*.75,y+q*.43],[x-r*.22,y+q*.51]],ink);
    if((i%9===0&&edge)||(i%19===0&&!edge)) {
      if(scene.floor==='clay'||!edge)pebble(ctx,x,y,r*.75,Math.max(.88,q*.84),colors.slice(1),rand);
      else grassTuft(ctx,x,y,r*.72,rand,colors);
    }
  }
  if(scene.floor==='forest'){
    for(let i=0;i<100;i++){
      const t=rand(),y=mix(top,h,t);
      const x=pathCenter(t,scene.floor)*w+(rand()-.5)*w*(.16+t*.40);
      pebble(ctx,x,y,(2+rand()*9)*(t+.3),(.5+rand()*3.7)*(t+.3),
        ['#66553d','#95865c','#c2a774','#e7c891'].map(light.ground),rand);
    }
  }
}

function dunes(ctx,w,h,top,rand,palette){
  for(let layer=0;layer<8;layer++){
    const y=mix(top,h,layer/9), swell=8+layer*1.95;
    const outline=[];
    for(let i=0;i<=26;i++){
      const t=i/26;
      outline.push([t*w,y-Math.sin(t*4+layer*.95)*swell-Math.sin(t*8.4+.5)*swell*.23]);
    }
    polygon(ctx,[...outline,[w,h],[0,h]],gradient(ctx,0,y-swell,0,y+44+12*layer,
      [palette[2],palette[3],palette[1]]));
    stroke(ctx,outline,palette[layer%2?2:3],.55+layer*.09);
  }
  for(let i=0;i<24;i++){
    const x=rand()*w,y=mix(top,h,rand());
    pebble(ctx,x,y,3+rand()*8,1.6+rand()*3.7,palette,rand);
  }
}

function stoneRing(ctx,w,h,palette){
  const x=w*.49,y=h*.779,rx=w*.254,ry=h*.076;
  for(let r=0;r<6;r++){
    const inner=.15+r*.141,outer=inner+.133,count=14+r*8;
    for(let j=0;j<count;j++){
      const lo=(j+.08)*Math.PI*2/count,hi=(j+.91)*Math.PI*2/count;
      const at=(a,d)=>[x+Math.cos(a)*rx*d,y+Math.sin(a)*ry*d];
      const ink=blend(palette[(r+j)%2+1],palette[3],.30+(j%5)*.095);
      polygon(ctx,[at(lo,inner),at(lo,outer),at(hi,outer),at(hi,inner)],ink);
    }
  }
  ellipse(ctx,x,y,rx*.11,ry*.11,palette[3]);
}

function terraceEdges(ctx,scene,w,h,unit,light){
  if(!['river','andes'].includes(scene.theme) && scene.floor!=='castle')return;
  const {lines}=floorBounds(scene,w,h);
  const cap=light.ground(scene.theme==='andes'?'#8e9763':'#a6a18d');
  const edge=light.ground(scene.theme==='andes'?'#5a694e':'#6c766f');
  if(scene.floor==='paris') {
    rect(ctx,-w*.1,h*.551,w*1.2,5*unit,edge);
    rect(ctx,-w*.1,h*.549,w*1.2,2*unit,cap);
    return;
  }
  const open=scene.theme!=='river';
  for(const side of (open?[-1,1]:[1])){
    const points=lines.map(row=>[
      side===1?Math.min(w,row.right+w*.055):Math.max(0,row.left-w*.055),row.y]);
    for(let i=1;i<points.length;i++){
      const [ax,ay]=points[i-1],[bx,by]=points[i];
      const offset=side*(3.6+2.1*i)*unit;
      polygon(ctx,[[ax,ay],[bx,by],[bx+offset,by+4*unit],[ax+offset,ay+2*unit]],cap,edge,1.1);
      for(let count=0;count<6;count++){
        const t=count/6, x=mix(ax,bx,t),y=mix(ay,by,t);
        stroke(ctx,[[x,y],[x+offset,y+2*unit]],edge,.77*unit);
      }
    }
  }
}

export function paintTerrain(ctx,scene,w,h,size,light,pad=0){
  const rand=random(scene.seed+925);
  const palette=scene.ground.map(light.ground);
  const { lines,outline,top }=floorBounds(scene,w,h,pad);
  if(scene.theme==='andes'||scene.floor==='castle'){
    const valley=['#849492','#4d645e','#374a53'].map(light.ground);
    rect(ctx,-pad,h*(scene.horizon+.020),w+2*pad,h+pad,
      gradient(ctx,0,h*.48,0,h*.96,valley));
    for(let i=0;i<94;i++){
      const x=rand()*w,y=(.54+rand()*.47)*h;
      pebble(ctx,x,y,9+rand()*39,3+rand()*13,rockPal.andes.map(light.ground),rand);
    }
    for(const side of [-1,1]) {
      const rim=lines.map(line=>[(side<0?line.left:line.right)+side*w*.056,line.y]);
      const layers=[...rim,...[...rim].reverse().map(([x,y])=>[x+side*(25+3*y/h)*size,y+h*.080])];
      polygon(ctx,layers,gradient(ctx,w*.28,h*.54,w*.35,h*.97,
        ['#77715f','#555f53','#343e44'].map(light.ground)));
      for(let n=0;n<34;n++){
        const j=n%3, [ax,ay]=rim[j], [bx,by]=rim[j+1];
        const t=rand(), x=mix(ax,bx,t)+side*14*size, y=mix(ay,by,t)+rand()*h*.062;
        pebble(ctx,x,y,3+rand()*20,3+rand()*7,rockPal.andes.map(light.ground),rand);
      }
    }
  } else if(!['river','interior'].includes(scene.theme)) {
    rect(ctx,-pad,h*scene.horizon,w+2*pad,h+pad,gradient(ctx,0,h*scene.horizon,0,h,
      ranges[scene.floor] ? ranges[scene.floor].slice(0,3).map(light.ground) :
        [palette[0],palette[1],palette[0]]));
  }
  polygon(ctx,outline,gradient(ctx,0,top,0,h,[palette[1],palette[2],palette[1],palette[2]]));
  ctx.save();ctx.clip();

  const stone=['terracotta','snowstone','castle','marble','fair','slate','paris'].includes(scene.floor);
  const sandy=['sand','clay'].includes(scene.floor);
  const wood=scene.floor==='wood';
  if(ranges[scene.floor])soil(ctx,scene,w,h,top,rand,light,pad);
  if(scene.floor==='sand')dunes(ctx,w,h,top,rand,palette);
  if(stone||wood){
    const u=scene.floor==='slate'?1.15:1;
    let row=0;
    for(let y=top;y<h+pad;row++){
      const distance=(y-top)/(h-top);
      const rowH=(3+distance**1.30*(wood?24:19))*u;
      const brick=(5+distance**1.1*(wood?100:40))*u;
      for(let col=0,x=-pad-brick*(row%2)*.51;x<w+pad;col++,x+=brick){
        const shade=rand();
        const ink=blend(palette[1],palette[3],.29+shade*.48);
        const lift=(rand()-.5)*1.4;
        polygon(ctx,[[x+1,y+lift],[x+brick-.47,y+.4],[x+brick+.1,y+rowH-.64],
          [x+.7,y+rowH-.25]],ink);
        rect(ctx,x+1.1,y+.57,brick-2.1,.66+distance*.83,blend(ink,palette[3],.51));
        rect(ctx,x+.65,y+rowH-1.0,brick-1.15,.8+distance*.62,palette[1]);
        if (rand()<.25) stroke(ctx,[[x+brick*.22,y+rowH*.31],[x+brick*.65,y+rowH*.48],
          [x+brick*.90,y+rowH*.44]],palette[2],.57+distance*.49);
        if(wood&&col%3===0) {
          const dx=x+brick*.28;
          ellipse(ctx,dx,y+rowH*.56,brick*.13,rowH*.115,palette[1],.025);
          stroke(ctx,[[x+brick*.10,y+rowH*.43],[dx,y+rowH*.36],[x+brick*.84,y+rowH*.68]],
            palette[2],.56+distance*.52);
        }
      }
      y+=rowH;
    }
  }
  for(let i=0;i<(ranges[scene.floor]?260:800);i++){
    const y=top+rand()*(h-top), x=rand()*w;
    const t=(y-top)/(h-top), n=(1.2+7.9*t)*(.3+rand());
    const p=(i%3===0?palette[0]:i%3===1?palette[1]:palette[3]);
    if(stone||wood){
      rect(ctx,x,y,n*(wood?2.3:.63),.38+rand()*1.11,p);
    } else if(sandy){
      stroke(ctx,[[x-n*.3,y+.45],[x+n,y],[x+n*1.7,y-n*.15]],p,.35+rand()*1.3);
      if(i%8===0)pebble(ctx,x,y,n*.38,1+n*.22,palette,rand);
    } else if(i%7===0) {
      pebble(ctx,x,y,n*.61,1+n*.36,palette,rand);
    } else {
      polygon(ctx,[[x-n,y],[x-n*.32,y-n*.25],[x+n*.56,y-n*.6],[x+n,y-n*.09],[x+n*.17,y+n*.22]],p);
    }
  }
  for(let depth=0;depth<3;depth++){
    for(const link of scene.links[depth]){
      const x=link*w, far=laneY(scene,depth,link)*h, close=laneY(scene,depth+1,link)*h;
      const t=(close-top)/(h-top);
      const span=(9+15*t)*size;
      const masonry=scene.floor==='marble'&&depth<=1||scene.floor==='andes'&&depth===0||
        scene.floor==='castle'&&depth===0;
      const principal=link===scene.links[depth][0];
      if(masonry&&principal){
        for(let stair=0;stair<4;stair++){
          const ratio=stair/4,y=mix(far,close,ratio),dest=mix(far,close,(stair+1)/4);
          const b=span*(1.14+ratio*.29);
          polygon(ctx,[[x-b,y],[x+b,y],[x+b*1.08,dest],[x-b*1.08,dest]],
            blend(palette[2],palette[3],.45+ratio*.2));
          stroke(ctx,[[x-b*1.08,dest-2.4],[x+b*1.08,dest-2.4]],palette[0],2);
          stroke(ctx,[[x-b,y+.8],[x+b,y+.8]],palette[3],1.2);
        }
      } else if(!stone && !wood&&(scene.floor==='sand'||scene.floor==='forest')) {
        for(let crumb=0;crumb<13;crumb++){
          const y=mix(far,close,rand()), dx=(rand()-.5)*span*1.55;
          ellipse(ctx,x+dx,y,(2+rand()*4.6)*size,(.37+rand()*1.7)*size,palette[3]);
        }
      }
    }
  }
  if(scene.floor==='castle'||scene.floor==='fair')stoneRing(ctx,w,h,palette);
  ctx.restore();
  terraceEdges(ctx,scene,w,h,size,light);

  if(scene.theme==='alps'&&scene.floor==='snowstone'){
    for(const edge of [.06,.96]){
      for(let n=0;n<19;n++){
        const y=h*(.63+n*.018), x=edge*w+(rand()-.5)*35*size;
        ellipse(ctx,x,y,10*size+rand()*13*size,4*size+rand()*2,light.ground('#dce6e9'));
      }
    }
  }
  if(['forest','grass','vineyard','clay'].includes(scene.floor)){
    const greens=['#596939','#687c3e','#879851','#a5a45b'].map(light.ground);
    for(let i=0;i<70;i++){
      const depth=i%4, lane=scene.lanes[depth], y=lane.y*h+(rand()-.2)*19*size;
      const side=i%2===0?lane.left:lane.right;
      const x=side*w+(i%2?1:-1)*(5+rand()*26)*size;
      grassTuft(ctx,x,y,(4+rand()*11)*size,rand,greens);
    }
  }
}

function townOrTrees(ctx,item,x,y,w,h,size,rand,light){
  const look=item.look;
  if(item.name==='town') { skyline(ctx,w,y,size*.7,look,rand,light); return; }
  if(item.name==='badlands'){
    const p=rockPal.sand.map(light.sky);
    for(let i=0;i<7;i++){
      const bx=w*(.045+i*.15), peak=(24+rand()*59)*size;
      polygon(ctx,[[bx-30*size,y],[bx-15*size,y-peak*.69],[bx,y-peak],
        [bx+9*size,y-peak*.67],[bx+18*size,y-peak*.59],[bx+37*size,y]],p[2],p[1],size);
      polygon(ctx,[[bx,y-peak],[bx+9*size,y-peak*.67],[bx+18*size,y-peak*.59],
        [bx+37*size,y],[bx+13*size,y],[bx-1*size,y-peak*.38]],p[1]);
    }
    return;
  }
  if(item.name==='pine-line'){
    for(let i=0;i<12;i++)pine(ctx,w*(.04+i*.085),y-(i%3)*6*size,(.31+rand()*.36)*size,look,rand,light);
    return;
  }
  const forest=item.name==='forest';
  for(let row=0;row<2;row++){
    for(let i=0;i<(forest?12:7);i++){
      const sx=w*(.05+rand()*.91),sy=y-(26-row*13+rand()*14)*size;
      tree(ctx,sx,sy,(.21+rand()*.22)*size,look==='distant'?'oak':look,rand,light);
    }
  }
}

export function paintSky(ctx,scene,w,h,size,phase,light,pad=0,sourceX=null){
  const rng=random(scene.seed);
  const horizon=scene.horizon*h;
  rect(ctx,-pad,-pad,w+2*pad,h+2*pad,gradient(ctx,0,0,0,horizon,scene.sky.map(light.sky)));
  if(scene.theme!=='interior'){
    const sunX=(sourceX??(scene.theme==='woodland' ? .76 : phase==='afternoon'||phase==='sunset' ? .69 : .27))*w;
    if (phase!=='night') {
      const dark=scene.theme==='woodland';
      glow(ctx,sunX,h*(dark?.30:.215),Math.min(w*.38,168),
        dark?'#efe1c868':'#ffe6b397',dark?'#c8b7ce39':'#fdce7c36');
      if (phase==='dawn'||phase==='sunset') ellipse(ctx,sunX,h*.207,17*size,17*size,light.sky('#ffe1ad'));
    } else {
      glow(ctx,sunX,h*.137,48*size,'#dce8f480','#b4d6ef28');
      ellipse(ctx,sunX,h*.137,14*size,14*size,'#dbe1e5');
      for(let i=0;i<45;i++)ellipse(ctx,rng()*w,rng()*h*.37,.5+rng()*1.45,.5+rng(),light.sky('#e7e3d8'));
    }
    if(scene.theme!=='woodland')clouds(ctx,w,h,rng,light);
  }
}

export function paintDistance(ctx,scene,w,h,size,light,pad=0){
  const horizon=scene.horizon*h;
  if(scene.theme==='interior'){
    rect(ctx,-pad,0,w+2*pad,h*.59,gradient(ctx,0,0,w,h*.59,
      ['#453536','#73583f','#624939'].map(light.ground)));
    interior(ctx,w,h*.59,size,random(scene.seed),light);
    return;
  }
  ridges(ctx,w,horizon,scene.theme,scene.seed,light);
  if(scene.theme==='coast')water(ctx,w,horizon+10,h*.14,random(scene.seed),light);
  if(scene.theme==='river') {
    const at=(scene.floor==='paris'?.491:.479)*h;
    ctx.save();ctx.translate(-pad,0);
    water(ctx,w+2*pad,at,h-at+pad,random(scene.seed+925),light);
    rect(ctx,0,at-8,w+2*pad,10,light.sky('#9ba6a9'));
    rect(ctx,0,at-8,w+2*pad,1.4,light.sky('#c4c4b6'));
    ctx.restore();
  }
}

export function makeLandscape(ctx,scene,w,h,size,phase,weather){
  const light=lighting(phase,weather);
  paintSky(ctx,scene,w,h,size,phase,light);
  paintDistance(ctx,scene,w,h,size,light);
  paintTerrain(ctx,scene,w,h,size,light);
  return light;
}

export function drawLandmark(ctx,item,w,h,unit,light,seed){
  const x=item.x*w, y=item.y*h, size=item.size*landmarkUnit(unit), look=item.look;
  const rand=random(seed);
  switch(item.name){
    case 'tree': tree(ctx,x,y,size,look,rand,light);break;
    case 'pine': pine(ctx,x,y,size,look,rand,light);break;
    case 'cypress': cypress(ctx,x,y,size,rand,light);break;
    case 'house': house(ctx,x,y,size,look,rand,light);break;
    case 'outcrop': outcrop(ctx,x,y,size,look,rand,light);break;
    case 'flowers': flowers(ctx,x,y,size,look,rand,light);break;
    case 'shrubs': {
      const colors=(treePal[look]??treePal.oak).map(light.ground);
      shadow(ctx,x,y,50*size,6*size,.37);
      for(let k=0;k<4;k++){
        const dx=(k-1.7)*14*size;
        ellipse(ctx,x+dx,y-13*size,24*size,17*size,colors[0]);
        foliage(ctx,x+dx,y-16*size,24*size,19*size,colors,rand,85);
      }
      break;
    }
    case 'forest': case 'orchard': case 'pine-line': case 'town': case 'badlands':
      townOrTrees(ctx,item,x,y,w,h,size,rand,light);break;
    case 'stonewall': case 'fortwall': case 'parapet':{
      const span=(item.name==='parapet'?.96:item.name==='fortwall'?.75:.63)*w*item.size;
      wall(ctx,x,y,span,(item.name==='fortwall'?27:14)*size,size,rand,light,look);
      break;
    }
    case 'railing': {
      if (look==='iron') rail(ctx,w*.395,y,size,look,w*.728/size,light);
      else rail(ctx,x,y,size,look,w*.95/unit,light);
      break;
    }
    case 'bridge': bridge(ctx,x,y,w*(look==='castle'?.68:.54),size,look,rand,light);break;
    case 'chapel': house(ctx,x,y,size*.64,'alpine',rand,light);tower(ctx,x-24*size,y,size*.65,129,'alpine',rand,light);break;
    case 'castle': castle(ctx,x,y,size,rand,light);break;
    case 'clocktower': tower(ctx,x,y,size,179,'london',rand,light);break;
    case 'temple': temple(ctx,x,y,size,rand,light);break;
    case 'eiffel': eiffel(ctx,x,y,size,light);break;
    case 'lamp': lamp(ctx,x,y,size,look,light);break;
    case 'lamps':
      for(const base of promenadeLamps(w,y,size))lamp(ctx,base.x,base.y,base.size,look,light);
      break;
    case 'market': market(ctx,x,y,size,look,rand,light);break;
    case 'wheel': wheel(ctx,x,y,size,look,light,.1);break;
    case 'coaster': coaster(ctx,x,y,w*.58,size,light);break;
    case 'roundabout': {
      wheel(ctx,x,y,size*.39,look,light,.2);
      market(ctx,x,y,size*1.14,'red',rand,light);
      break;
    }
    case 'planters': case 'jars':{
      const count=item.name==='planters'?3:4;
      for(let i=0;i<count;i++){
        const px=x+(i-1.5)*29*size, py=y-i*4*size;
        const gutter=(11+rand()*6)*size;
        ellipse(ctx,px,py+2,gutter*1.2,4*size,light.ground('#51483b'));
        polygon(ctx,[[px-gutter,py-23*size],[px+gutter,py-23*size],[px+gutter*.7,py],[px-gutter*.72,py]],
          gradient(ctx,px-gutter,py,px+gutter,py,['#946447','#ce9160','#7f5040'].map(light.ground)));
        ellipse(ctx,px,py-23*size,gutter,gutter*.25,light.ground('#624b3d'));
        if(item.name==='planters') flowers(ctx,px,py-22*size,size*.42,'violet',rand,light);
      }
      break;
    }
    case 'vineyards':{
      const colors=treePal.olive.map(light.ground);
      for(let row=0;row<9;row++){
        const line=[];
        for(let i=0;i<8;i++){
          const t=i/7;
          const px=x+(row-4)*w*.063*item.size+t*w*.126;
          const py=y-(.5+1.5*t)*h*.075-(row-4)*4.6*size;
          line.push([px,py]);
          foliage(ctx,px,py-4*size,(9-3*t)*size,6*size,colors,rand,16);
        }
        stroke(ctx,line,colors[0],1.15*size);
      }
      break;
    }
    case 'terraces':{
      const span=w*.39*item.size;
      for(let i=0;i<6;i++){
        const split=i/6, py=y-i*15*size, px=x+i*w*.014;
        const ww=span*(1-split*.62);
        masonry(ctx,px-ww*.5,py-12*size,ww,12*size,size*.72,light,rand,'andes');
        polygon(ctx,[[px-ww*.53,py-13*size],[px-ww*.38,py-23*size],[px+ww*.50,py-23*size],
          [px+ww*.53,py-13*size]],light.ground('#889c58'));
      }
      break;
    }
    case 'gatehouse':{
      masonry(ctx,x-34*size,y-65*size,68*size,65*size,size,light,rand,'andes');
      arch(ctx,x,y,30*size,53*size,light.ground('#343b31'));
      break;
    }
    case 'kitchen':break;
  }
}

/** The nearest foliage/stone is rooted outside the walking area. */
export function paintForeground(ctx,scene,w,h,unit,light){
  const rand=random(scene.seed+9354);
  const plant=['forest','grass','clay','vineyard'].includes(scene.floor);
  const snow=scene.floor==='snowstone';
  const stone=['castle','andes','sand','marble'].includes(scene.floor);
  const inset=w<410 ? w*.13 : w*.126;
  const nearest=h+18;
  ctx.save();
  // A narrow soft focus at the camera edge keeps the pet and paths readable.
  ctx.filter='blur(1.15px)';
  for(const side of [-1,1]){
    const anchor=side<0 ? -12 : w+12;
    const inward=-side;
    if(plant){
      const look=scene.floor==='forest' ? 'violet' : scene.floor==='clay' ? 'olive' : 'forest';
      const colors=treePal[look].map(color=>blend(light.ground(color),'#25313d',.30));
      for(let i=0;i<9;i++){
        const f=i/8;
        const x=anchor+inward*inset*f;
        const y=nearest+(1-f)*-15-rand()*12;
        const rx=(23+rand()*25)*(1-f*.48)*unit;
        const ry=(30+rand()*42)*(1-f*.83)*unit;
        ellipse(ctx,x,y,rx,ry,colors[0],inward*.12);
        foliage(ctx,x,y-ry*.53,rx,ry*.67,colors,rand,57);
        for(let leaves=0;leaves<5;leaves++){
          const a=-Math.PI*(.19+rand()*.60);
          leaf(ctx,x,y+10,(15+rand()*51)*unit,(3+rand()*4)*unit,a,colors[1],colors[3]);
        }
      }
      if(scene.floor==='grass'||scene.floor==='vineyard'){
        flowers(ctx,anchor+inward*inset*.31,h+10,unit*.90,scene.floor==='grass'?'meadow':'red',rand,light);
      }
    } else if(snow||stone){
      const colors=(snow?rockPal.snow:scene.floor==='sand'?rockPal.sand:rockPal.andes)
        .map(color=>blend(light.ground(color),'#2f3446',.20));
      for(let i=0;i<13;i++){
        const f=i/12;
        pebble(ctx,anchor+inward*inset*f,nearest-rand()*16-(1-f)*9,
          (7+rand()*21)*unit,(6+rand()*26)*(1-f*.68)*unit,colors,rand);
      }
      if(snow)pine(ctx,anchor+inward*21*unit,h+24,unit*.59,'snow',rand,light);
    } else if(scene.floor==='wood'){
      const post=anchor+inward*15*unit;
      rect(ctx,post-6*unit,h-72*unit,17*unit,102*unit,light.ground('#46313a'));
      rect(ctx,post-4*unit,h-55*unit,4*unit,97*unit,light.ground('#8b5e43'));
      polygon(ctx,[[anchor,h-78*unit],[anchor+inward*inset*.73,h-66*unit],
        [anchor+inward*inset*.91,h-54*unit],[anchor,h-51*unit]],
        gradient(ctx,anchor,h-78*unit,anchor,h-51*unit,
          ['#916d51','#654438','#4b3036'].map(light.ground)));
    } else {
      const temple=scene.floor==='paris'?'#1d3542':'#43364b';
      const edge=blend(light.ground(temple),'#222634',.40);
      for(let i=0;i<5;i++){
        const x=anchor+inward*inset*(i/5),wobble=i*7*unit;
        ellipse(ctx,x,h-7*unit+wobble,(26-i*2)*unit,(33-i*3)*unit,edge);
      }
      flowers(ctx,anchor+inward*inset*.36,h+15,unit*.62,'violet',rand,light);
    }
  }
  ctx.restore();
}
