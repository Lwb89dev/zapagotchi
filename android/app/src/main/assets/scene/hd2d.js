import { HabitatCamera, planes } from './camera.js';
import { drawLandmark, lighting, paintDistance, paintForeground, paintSky,
  paintTerrain } from './landscape.js';
import { aerialLight, castPetShadow, frameLight, groundIllumination, lightField,
  paintGroundEmitters, paintPropLight, petPigment } from './lightfield.js';
import { paintOstrich } from './ostrich.js';
import { propAnchor } from './navigation.js';
import { drawProp, propHit } from './props.js';
import { gestureEffect, propEffect, weatherOverlay } from './effects.js';
import { blend, glow } from './paint.js';

const skyline = new Set(['town','eiffel','clocktower']);
const hinterland = new Set(['forest','orchard','pine-line','badlands','vineyards']);
const distanceLight = (light, mist, weight) => ({
  ...light,
  ground: color => blend(light.ground(color), mist, weight),
  sky: color => blend(light.sky(color), mist, weight * .40),
});

/** A scene draws into any canvas, including an offscreen canvas used for QA. */
export class HabitatRenderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha:false });
    this.surfaces = [];
    this.prepare(world);
  }

  release() {
    for (const surface of this.surfaces) surface.width = 1;
    this.surfaces.length = 0;
  }

  surface(draw) {
    const { width, height, pad, density } = this;
    const surface = this.canvas.ownerDocument.createElement('canvas');
    surface.width = Math.ceil((width + 2 * pad) * density);
    surface.height = Math.ceil((height + 2 * pad) * density);
    const context = surface.getContext('2d');
    context.setTransform(density,0,0,density,pad*density,pad*density);
    draw(context);
    this.surfaces.push(surface);
    return surface;
  }

  prepare(world) {
    this.release();
    const { scene, width:w, height:h, unit, config } = world;
    if (this.id !== world.id || this.width !== w || this.height !== h) {
      this.camera = new HabitatCamera(w,h);
    }
    this.id = world.id;
    this.width = w;
    this.height = h;
    this.pad = Math.ceil(Math.max(w*.136,h*.085))+8;
    this.density = Math.min(1.32, this.canvas.width / w, this.canvas.height / h);
    this.ctx.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);

    const shade = lighting(config.phase,config.weather);
    const field = lightField(world);
    this.light = shade;
    this.field = field;
    const mist = field.sun.mist;
    const structures = [...scene.rear,...scene.front].map((landmark,i)=>({
      landmark, seed: scene.seed + i * 349,
    })).sort((a,b)=>a.landmark.y - b.landmark.y);
    const groups = { sky:[], far:[], world:[] };
    for (const item of structures) {
      const name = item.landmark.name;
      if (skyline.has(name)) groups.sky.push(item);
      else if (hinterland.has(name)) groups.far.push(item);
      else groups.world.push(item);
    }
    const draw = (ctx, list, light) => {
      for (const { landmark,seed } of list) drawLandmark(ctx,landmark,w,h,unit,light,seed);
    };
    this.sky = this.surface(ctx=>paintSky(ctx,scene,w,h,unit,config.phase,shade,this.pad,field.sun.x));
    this.distance = this.surface(ctx=>paintDistance(ctx,scene,w,h,unit,shade,this.pad));
    this.town = groups.sky.length ? this.surface(ctx=>draw(ctx,groups.sky,distanceLight(shade,mist,.19))) : null;
    this.terrain = this.surface(ctx=>{
      paintTerrain(ctx,scene,w,h,unit,shade,this.pad);
      groundIllumination(ctx,world,field);
    });
    this.far = groups.far.length ? this.surface(ctx=>draw(ctx,groups.far,distanceLight(shade,mist,.23))) : null;
    this.air = field.interior ? null : this.surface(ctx=>aerialLight(ctx,world,field));
    this.foreground = this.surface(ctx=>paintForeground(ctx,scene,w,h,unit,shade));
    this.scenery = groups.world.map(({landmark,seed})=>{
      const haze = landmark.y < scene.lanes[0].y
        ? distanceLight(shade,mist,.11)
        : shade;
      const surface = this.surface(ctx=>drawLandmark(ctx,landmark,w,h,unit,haze,seed));
      return { surface,y:landmark.y*h };
    });
    for (const prop of scene.props) this.scenery.push({ prop,y:propAnchor(scene,prop).y*h });
    this.scenery.sort((a,b)=>a.y-b.y);
  }

  layer(surface, rate) {
    if (!surface) return;
    const { x,y } = this.camera.offset(rate);
    const { width,height,pad } = this;
    this.ctx.drawImage(surface,x-pad,y-pad,width+2*pad,height+2*pad);
  }

  paint(world) {
    const ctx = this.ctx;
    const { width:w,height:h,config,unit,scene } = world;
    const pose = world.frame;
    this.layer(this.sky,planes.sky);
    this.layer(this.distance,this.field.interior ? planes.ground : planes.skyline);
    this.layer(this.terrain,planes.ground);
    this.layer(this.town,planes.skyline);
    this.layer(this.far,planes.hinterland);
    this.layer(this.air,planes.hinterland);

    // These passes share the exact transform used for touches and navigation.
    const camera = this.camera.offset();
    ctx.save();
    ctx.translate(camera.x,camera.y);
    paintGroundEmitters(ctx,world,this.field);
    castPetShadow(ctx,pose,this.field.sun);
    let placed = false;
    const pet = () => {
      paintOstrich(ctx,config.stage,pose,{
        weather:config.weather,
        snow:world.snow,
        groundColor:petPigment(pose,this.field,world,this.light),
      });
      gestureEffect(ctx,pose,world.action,world.elapsed);
      placed = true;
    };
    for (const entry of this.scenery) {
      if (!placed && entry.y > pose.ground) pet();
      if (entry.prop) {
        const phase = world.propPhase(entry.prop);
        paintPropLight(ctx,entry.prop,world,this.field);
        drawProp(ctx,entry.prop,scene,w,h,unit,this.light,phase);
        propEffect(ctx,entry.prop,world,phase);
      } else {
        ctx.drawImage(entry.surface,-this.pad,-this.pad,w+2*this.pad,h+2*this.pad);
      }
    }
    if (!placed) pet();
    ctx.restore();

    this.layer(this.foreground,planes.foreground);
    frameLight(ctx,world,this.field,camera);
    weatherOverlay(ctx,w,h,config.weather,world.elapsed,this.light);
  }

  hit(world,nx,ny,long) {
    const { scene,width,height,unit } = world;
    const touch = this.camera.toWorld(nx*width,ny*height);
    const x = touch.x*width;
    const y = touch.y*height;
    const pose = world.frame;
    const petHit = pose.opacity>.23 && Math.abs(x-pose.x)<pose.height*.46+12 &&
      y>=pose.y-pose.height-9 && y<=pose.y+12;
    let item;
    for (let i = this.scenery.length - 1; i >= 0; i--) {
      const entry = this.scenery[i];
      if (entry.prop && propHit(entry.prop,scene,width,height,unit,x,y)) {
        item = entry;
        break;
      }
    }
    if (petHit && (long || !item || item.y<=pose.ground+3)) return world.petTap(long);
    if (!long && item && world.visit(item.prop)) return `object:${item.prop.id}`;
    if (!long && !item) return world.hit(touch);
    return 'empty';
  }
}
