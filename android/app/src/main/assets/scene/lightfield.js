import { blend, clamp, ellipse, glow, gradient, mix, polygon, rect, shadow } from './paint.js';
import { promenadeLamps } from './landscape.js';
import { landmarkUnit, propAnchor, propRadius } from './navigation.js';
import { propHeight } from './props.js';

const sources = {
  dawn:      { x: .16, reach: .80, intensity: .53, color: '#ffe1a8', mist: '#dcc1c0', tint: '#47334f' },
  morning:   { x: .25, reach: .58, intensity: .61, color: '#ffe8b5', mist: '#c4d9db', tint: '#344359' },
  noon:      { x: .25, reach: .43, intensity: .66, color: '#fff0cb', mist: '#c6d9d7', tint: '#373d54' },
  afternoon: { x: .73, reach: .63, intensity: .66, color: '#ffe1a4', mist: '#d7d3bf', tint: '#494154' },
  sunset:    { x: .80, reach: .91, intensity: .70, color: '#ffbf87', mist: '#e4b5ad', tint: '#483548' },
  night:     { x: .72, reach: .39, intensity: .31, color: '#d4e4fb', mist: '#566987', tint: '#202443' },
};

const shapes = {
  tree: [28, 187, 'crown'], pine: [20, 133, 'crown'], cypress: [12, 138, 'crown'],
  house: [58, 127, 'roof'], chapel: [32, 116, 'roof'], market: [43, 66, 'roof'],
  lamp: [7, 118, 'pole'], outcrop: [42, 28, 'stone'], planters: [44, 31, 'crown'],
  shrubs: [37, 30, 'crown'], roundabout: [48, 74, 'roof'], castle: [75, 166, 'roof'],
  temple: [94, 93, 'roof'], 'stonewall': [99, 17, 'stone'], gatehouse: [29, 61, 'roof'],
};

function rgba(color, alpha) {
  const a = Math.round(clamp(alpha) * 255).toString(16).padStart(2, '0');
  return color + a;
}

function caster(x, y, width, height, form, sun) {
  const reach = height * sun.reach;
  return { x, y, width, height, form,
    dx: reach * sun.direction, dy: reach * .46 };
}

export function lightField(world) {
  const { scene, width, height, unit, config } = world;
  const source = sources[config.phase] ?? sources.noon;
  const interior = scene.theme === 'interior';
  const woodland = scene.theme === 'woodland';
  const night = config.phase === 'night';
  const x = interior ? .60 : woodland && !night ? .77 : source.x;
  const weather = config.weather;
  const diffusion = { fog:.40, storm:.37, rain:.28, snow:.19, heatWave:.10 }[weather] ?? 0;
  const sun = {
    ...source, x, direction: x > .5 ? -.91 : .91,
    intensity: source.intensity * (1 - diffusion),
    diffusion,
  };
  const scenery = [];
  const props = new Map();
  for (const landmark of [...scene.rear, ...scene.front]) {
    const shape = shapes[landmark.name];
    if (!shape) continue;
    if (landmark.y < scene.lanes[0].y - .082) continue;
    const [span, tall, form] = shape;
    const size = landmark.size * landmarkUnit(unit);
    scenery.push(caster(landmark.x * width, landmark.y * height, span * size, tall * size, form, sun));
  }
  for (const item of scene.props) {
    const origin = propAnchor(scene, item);
    const shadowForm = ['kite','radio','banner','balloon','bell','sign'].includes(item.kind) ? 'pole' : 'stone';
    const tall = item.kind === 'boat' ? 21 : propHeight(item);
    props.set(item.id, caster(origin.x * width, origin.y * height, propRadius(item) * unit * .83,
      tall * unit, shadowForm, sun));
  }

  const lamps = [];
  if (night) {
    for (const landmark of [...scene.rear, ...scene.front]) {
      if (landmark.name === 'lamp') {
        lamps.push({ x:landmark.x * width,y:landmark.y * height,r:140*unit,
          color:'#ffca79', power:.78 });
      }
      if (landmark.name === 'lamps') {
        for (const base of promenadeLamps(width,landmark.y*height,landmark.size*landmarkUnit(unit))) {
          lamps.push({ x:base.x,y:base.y,
            r:110*unit,color:'#f8c182',power:.56 });
        }
      }
      if (['house','market','chapel','roundabout'].includes(landmark.name) && landmark.y >= .5) {
        lamps.push({ x:landmark.x*width,y:landmark.y*height,r:117*unit,
          color:'#ffc683',power:.47 });
      }
    }
  }

  const emitters = new Map();
  for (const item of scene.props) {
    const look = {
      crystal: ['#b48cff', 105, night ? .66 : .34, -29],
      oven: ['#ffab65', 115, .68, -15],
      booth: ['#ffcd8b', 104, night ? .53 : .10, -31],
      carousel: ['#ffd38f', 118, night ? .59 : .07, -29],
    }[item.kind];
    if (!look) continue;
    const [color, radius, power, rise] = look;
    const position = props.get(item.id);
    emitters.set(item.id, { x:position.x,y:position.y,r:radius*unit,color,power,rise:rise*unit });
  }
  return { sun, scenery, props, lamps, emitters, interior, woodland, night };
}

function ovalGradient(ctx, x, y, rx, ry, ink, opacity, angle = 0) {
  if (opacity <= 0 || rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(rx, ry);
  const falloff = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  falloff.addColorStop(0, rgba(ink, opacity));
  falloff.addColorStop(.54, rgba(ink, opacity * .69));
  falloff.addColorStop(.79, rgba(ink, opacity * .25));
  falloff.addColorStop(1, rgba(ink, 0));
  ellipse(ctx, 0, 0, 1, 1, falloff);
  ctx.restore();
}

/** Cast a tapered footprint from each support into the same playable floor. */
export function castShadow(ctx, object, sun, opacity = 1) {
  const { x, y, dx, dy, width, form } = object;
  const ink = sun.tint;
  const amount = sun.intensity * opacity;
  const spread = (width * .85 + 4) * (1 + sun.diffusion * .5);
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  if (form === 'crown' && length > 23) {
    const rx = Math.max(7, width * .23);
    polygon(ctx,[[x-rx,y+1],[x+rx,y],[x+dx*.91+rx*.7,y+dy*.91],[x+dx*.91-rx*.7,y+dy*.91]],
      gradient(ctx,x,y,x+dx,y+dy,[rgba(ink,amount*.79),rgba(ink,amount*.24),rgba(ink,0)]));
    for (let lobe = 0; lobe < 4; lobe++) {
      const t = .63 + lobe * .10;
      ovalGradient(ctx,x+dx*t,y+dy*t+(lobe%2)*spread*.24,spread*.92,spread*.43,
        ink,amount*.35,angle+(lobe-.8)*.22);
    }
  } else if (form === 'roof' && length > 22) {
    polygon(ctx,[[x-width*.83,y+1],[x+width*.82,y-1],[x+dx*.72+width*.74,y+dy*.72],
      [x+dx,y+dy],[x+dx*.81-width*.8,y+dy*.81]],
      gradient(ctx,x,y,x+dx,y+dy,[rgba(ink,amount*.82),rgba(ink,amount*.58),rgba(ink,amount*.09)]));
    ovalGradient(ctx,x+dx*.48,y+dy*.56,length*.55+spread*.42,spread*.29,ink,amount*.34,angle);
  } else {
    const thin = form === 'pole' ? .24 : .65;
    ovalGradient(ctx,x+dx*.37,y+dy*.37,Math.max(length*.67+spread*.42,spread),
      Math.max(2,spread*thin),ink,amount*.77,angle);
  }
  ovalGradient(ctx,x+dx*.035,y+1,Math.max(9,width*1.14),Math.max(4,width*.19),
    '#261f34',amount*.85);
}

export function castPetShadow(ctx, pose, sun) {
  const airborne = pose.ground - pose.y;
  const opacity = pose.opacity * clamp(1 - airborne / (pose.height * 1.25), .28, 1);
  const form = caster(pose.x, pose.ground, pose.height*.22, pose.height*.83, 'stone', sun);
  castShadow(ctx, form, sun, opacity * .86);
  shadow(ctx,pose.x,pose.ground,pose.height*.30,Math.max(4,pose.height*.073),
    opacity*(airborne<3 ? .47 : .13));
}

export function groundIllumination(ctx, world, field) {
  const { width:w, height:h, scene } = world;
  if (!field.night) {
    const primary = field.interior ? .63 : field.woodland ? .64 : field.sun.x;
    const start = scene.lanes[0].y * h - 25;
    ovalGradient(ctx,primary*w,h*.79,w*.61,h*.23,field.sun.color,
      field.sun.intensity*(field.woodland ? .35 : .24),-.07);
    if (field.interior) {
      const windowTop = [w*.51, start - 20];
      const corner = [w*.73, start - 15];
      const end = [w*.15, h*.91];
      const endRight = [w*.52, h*.93];
      polygon(ctx,[windowTop,corner,endRight,end],
        gradient(ctx,...windowTop,...end,[rgba(field.sun.color,.52),rgba(field.sun.color,.31),rgba(field.sun.color,.11)]));
      for (const stripe of [.43,.53]) {
        const left = [mix(windowTop[0],corner[0],stripe),mix(windowTop[1],corner[1],stripe)];
        const right = [mix(end[0],endRight[0],stripe),mix(end[1],endRight[1],stripe)];
        polygon(ctx,[left,[left[0]+w*.008,left[1]],[right[0]+w*.012,right[1]],right],rgba('#755363',.22));
      }
    }
  }
  for (const item of field.scenery) castShadow(ctx,item,field.sun);
  for (const item of field.lamps) {
    ovalGradient(ctx,item.x,item.y+10,item.r,item.r*.34,item.color,item.power*.42);
  }
}

export function paintGroundEmitters(ctx, world, field) {
  for (const item of world.scene.props) {
    const lamp = field.emitters.get(item.id);
    const reaction = world.propPhase(item);
    if (lamp) {
      const power = lamp.power + Math.sin(reaction*Math.PI)*.54;
      ovalGradient(ctx,lamp.x,lamp.y+5,lamp.r,lamp.r*.29,lamp.color,power*.49);
    }
    const source = field.props.get(item.id);
    castShadow(ctx,source,field.sun,.79);
  }
}

export function paintPropLight(ctx, item, world, field) {
  const lamp = field.emitters.get(item.id);
  if (!lamp) return;
  const pulse = Math.sin(world.propPhase(item)*Math.PI);
  const power = lamp.power + pulse*.45;
  glow(ctx,lamp.x,lamp.y+lamp.rise,lamp.r*.53,rgba(lamp.color,power*.34),rgba(lamp.color,power*.11));
}

function covers(point, caster) {
  const dx = point.x - (caster.x + caster.dx*.68);
  const dy = point.ground - (caster.y + caster.dy*.68);
  const spread = Math.max(14, caster.width);
  return clamp(1 - Math.hypot(dx / (spread + Math.abs(caster.dx)*.24), dy / (9 + spread*.44)));
}

export function petPigment(pose, field, world, light) {
  const shade = Math.max(0,...field.scenery.map(shape => covers(pose,shape)));
  const angle = pose.facing === Math.sign(-field.sun.direction) ? 1 : .65;
  const day = field.night ? .10 : (.13 - shade*.09)*angle;
  const lamps = [...field.lamps, ...field.emitters.values()];
  let strength = 0, glow = '';
  for (const source of lamps) {
    const falloff = clamp(1 - Math.hypot(pose.x-source.x,(pose.ground-source.y)*1.65)/source.r);
    const contribution = falloff * source.power * .67;
    if(contribution>strength) {
      strength = contribution;
      glow = source.color;
    }
  }
  if (field.interior && !field.night && Math.abs(pose.x/world.width + (pose.ground/world.height-.68)*.92-.46)<.115) {
    strength = Math.max(.34,strength);
    glow = field.sun.color;
  }
  const cache = new Map();
  return color => {
    if (cache.has(color)) return cache.get(color);
    let lit = blend(light.ground(color), field.sun.color, day);
    lit = blend(lit,field.sun.tint,shade*.25);
    if (strength) lit = blend(lit,glow,strength);
    cache.set(color,lit);
    return lit;
  };
}

export function aerialLight(ctx,world,field) {
  const { width:w,height:h,scene } = world;
  const y = scene.horizon*h;
  const alpha = .15 + field.sun.diffusion*.20;
  const mist = field.sun.mist;
  rect(ctx,-w*.1,y-63,w*1.2,120,
    gradient(ctx,0,y-56,0,y+56,[rgba(mist,0),rgba(mist,alpha),rgba(mist,0)]));
}

export function frameLight(ctx, world, field, camera) {
  const {width:w,height:h} = world;
  if ((field.interior || field.woodland) && !field.night) {
    const srcX = w * (field.woodland ? .80 : .62) + camera.x;
    const srcY = h * (field.woodland ? .125 : .235) + camera.y;
    const opacity = field.sun.intensity * (field.woodland ? .29 : .20);
    for (let ray = 0; ray < 3; ray++) {
      const startX = srcX + (ray-1)*w*.060;
      const endX = w * (.24 + .18 * ray) + camera.x;
      const endY = h * (.73 + (ray%2)*.16) + camera.y;
      const distance = Math.hypot(endX-startX,endY-srcY);
      const angle = Math.atan2(endY-srcY,endX-startX);
      const x = mix(startX,endX,.47), y = mix(srcY,endY,.47);
      ovalGradient(ctx,x,y,distance*.49,Math.min(w*.104,h*.103),field.sun.color,
        opacity*(ray===1 ? 1 : .78),angle);
      ovalGradient(ctx,x,y,distance*.39,Math.min(w*.029,h*.036),field.sun.color,
        opacity*.25,angle);
    }
  }
  const edge = ctx.createRadialGradient(w*.51,h*.57,Math.min(w,h)*.16,w*.51,h*.57,Math.hypot(w*.66,h*.55));
  edge.addColorStop(0, 'transparent');
  edge.addColorStop(.61, rgba('#272135', field.night ? .10 : .055));
  edge.addColorStop(1, rgba('#202335', field.woodland ? .52 : field.interior ? .42 : .32));
  rect(ctx,0,0,w,h,edge);
}
