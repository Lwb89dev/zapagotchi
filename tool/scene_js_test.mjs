import assert from 'node:assert/strict';
import test from 'node:test';
import { habitats } from '../android/app/src/main/assets/scene/catalog.js';
import { propAnchor } from '../android/app/src/main/assets/scene/navigation.js';
import { HabitatSimulation } from '../android/app/src/main/assets/scene/simulation.js';
import { drawLandmark, makeLandscape } from '../android/app/src/main/assets/scene/landscape.js';
import { drawProp } from '../android/app/src/main/assets/scene/props.js';
import { propEffect, weatherOverlay } from '../android/app/src/main/assets/scene/effects.js';
import { paintOstrich, physicalSize, stages } from '../android/app/src/main/assets/scene/ostrich.js';
import { clips } from '../android/app/src/main/assets/scene/motion.js';
import { HabitatCamera, planes } from '../android/app/src/main/assets/scene/camera.js';
import { HabitatRenderer } from '../android/app/src/main/assets/scene/hd2d.js';
import { lightField } from '../android/app/src/main/assets/scene/lightfield.js';

const config = {
  habitat: 'forest', stage: 'mature-ostrich', phase: 'noon', weather: 'clear',
  paused: false, wander: false,
};

test('the three objects have safe routes on all four depths in every habitat', () => {
  for (const [habitat, scene] of Object.entries(habitats)) {
    for (const width of [248, 279, 420, 960, 1340]) {
      const world = new HabitatSimulation({ ...config, habitat }, width, 600);
      assert.deepEqual([...new Set(world.nav.valid.map(point => point.depth))], [0, 1, 2, 3]);
      for (const item of scene.props) {
        const anchor = propAnchor(scene, item);
        assert.ok(world.nav.occupied(anchor), item.id);
        assert.equal(world.nav.targetAt(anchor), null, item.id);
        assert.ok(world.visit(item), item.id);
        const before = world.elapsed;
        while (!(world.propPhase(item) > .2)) {
          world.step(29);
          assert.ok(world.elapsed - before < 14000, `${habitat}/${item.id}`);
          assert.equal(world.nav.occupied(world.point), false,
            `${habitat}/${item.id} crosses occupied ground at ${width}`);
        }
        assert.equal(world.point.depth, item.lane, item.id);
        assert.equal(world.action.clip, item.clip, item.id);
        assert.equal(world.pose.clip, item.clip, item.id);
      }
    }
  }
});

test('interruption on a connector preserves a path and does not cross solids', () => {
  const world = new HabitatSimulation(config, 279, 600);
  assert.ok(world.visit(world.scene.props[1]));
  while (Number.isInteger(world.point.depth)) world.step(20);
  assert.equal(world.petTap(false), 'pet:cheer');
  world.step(200);
  assert.ok(world.visit(world.scene.props[2]));
  while (world.travel) {
    world.step(19);
    assert.equal(world.nav.occupied(world.point), false);
  }
  assert.equal(world.action.item, world.scene.props[2]);
});

function observedCanvas(){
  let paths=0, saves=0;
  const numeric=(...args)=>assert.ok(args.filter(a=>typeof a==='number').every(Number.isFinite));
  const context=new Proxy({ globalAlpha:1 }, {
    get(target, name) {
      if(name in target)return target[name];
      if(name==='save')return ()=>saves++;
      if(name==='restore')return ()=>saves--;
      if(name==='createLinearGradient'||name==='createRadialGradient')return (...values)=>{
        numeric(...values);
        return {addColorStop:(at,color)=>{ numeric(at);assert.equal(typeof color,'string'); }};
      };
      if(name==='fill'||name==='stroke'||name==='fillRect')return (...points)=>{
        numeric(...points);
        paths++;
      };
      return numeric;
    },
  });
  return {context, calls:()=>paths, balanced:()=>saves===0};
}

test('parallax preserves the projection used by paths and props', () => {
  for (const width of [279, 960]) {
    const world = new HabitatSimulation(config,width,600);
    const projected = new HabitatCamera(width,600);
    projected.track({ x:width*.19,ground:600*.61 },930);
    const sky = projected.offset(planes.sky);
    const ground = projected.offset();
    const foreground = projected.offset(planes.foreground);
    assert.ok(sky.x < ground.x && foreground.x > ground.x);
    assert.ok(sky.y < ground.y && foreground.y > ground.y);
    const { x,y } = propAnchor(world.scene,world.scene.props[2]);
    const point = projected.toWorld(width*x+ground.x,600*y+ground.y);
    assert.ok(Math.abs(point.x-x)<1e-10 && Math.abs(point.y-y)<1e-10);

    function createCanvas() {
      const { context } = observedCanvas();
      return { width,height:600,ownerDocument:{ createElement:createCanvas },getContext:()=>context };
    }
    const renderer = new HabitatRenderer(createCanvas(),world);
    renderer.camera = projected;
    renderer.paint(world);
    assert.equal(renderer.hit(world,(x*width+ground.x)/width,(y*600+ground.y-12)/600,false),
      'object:forest-crystal');
    renderer.release();
  }
});

test('cast shadows turn across the day, with local light at night', () => {
  const world = new HabitatSimulation({ ...config,habitat:'paris-terrace',phase:'morning' },900,600);
  const morning = lightField(world);
  world.configure({ ...world.config,phase:'sunset' });
  const evening = lightField(world);
  assert.ok(morning.sun.direction > 0 && evening.sun.direction < 0);
  assert.ok(evening.sun.reach > morning.sun.reach);
  const forest = new HabitatSimulation({ ...config,phase:'night' },900,600);
  assert.ok(lightField(forest).emitters.get('forest-crystal').power > .5);
});

test('each landscape, prop and reaction emits finite Canvas geometry', () => {
  for (const [habitat, scene] of Object.entries(habitats)) {
    const world=new HabitatSimulation({ ...config, habitat }, 279, 600);
    const {context,calls,balanced}=observedCanvas();
    for (const phase of ['dawn','morning','noon','afternoon','sunset','night']) {
      const light=makeLandscape(context,scene,world.width,world.height,world.unit,phase,'snow');
      for (const item of [...scene.rear,...scene.front]) {
        drawLandmark(context,item,world.width,world.height,world.unit,light,scene.seed);
      }
      for (const item of scene.props) {
        drawProp(context,item,scene,world.width,world.height,world.unit,light,.62);
        propEffect(context,item,world,.62);
      }
      weatherOverlay(context,world.width,world.height,'snow',1200,light);
      assert.ok(balanced());
    }
    assert.ok(calls() > 12000, habitat);
  }
});

test('the seven skins draw each motion from geometry under snow and light', () => {
  for (const stage of stages) {
    for (const [clip, duration] of Object.entries(clips)) {
      const {context,calls,balanced}=observedCanvas();
      for (const t of [0,.15,.33,.49,.67,.85,1]) {
        paintOstrich(context,stage,{
          x:150,y:540,height:physicalSize(stage,3,279),facing:t<.5?1:-1,
          rotation:0,opacity:1,clip,elapsed:t*duration.duration,
        },{weather:'snow',snow:.9,groundColor:color=>color});
        assert.ok(balanced());
      }
      assert.ok(calls()>80,`${stage}/${clip}`);
    }
  }
});
