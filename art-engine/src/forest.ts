import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, type Job } from './compiler.ts';
import { materials, ramp, surface, type MaterialId } from './materials.ts';
import { fbm, hash, Random, valueNoise, warped } from './noise.ts';
import { clamp, curve, linearMix, mix, Raster, rgb, rgba, smooth, type Color, type Point } from './raster.ts';

type Species = 'lilac' | 'leaf';
type Tree = { x: number; y: number; height: number; width: number; tilt: number; shade: number; species: Species };
type Prop = { id: string; anchor: Point; bounds: readonly [number, number, number, number] };
type Settings = { version: number; seed: number; size: number; horizon: number; skyOpening: Point;
  trees: Tree[]; props: Prop[] };
type Branch = readonly [x: number, y: number, width: number];

const definition = 'config/forest.json';
const sources = [definition, 'src/forest.ts', 'src/noise.ts', 'src/materials.ts'];
const cool = rgb('#494a7c');
const amber = rgb('#ffe2a2');
const pine = rgb('#213446');
const violet = rgb('#5a3672');

function bark(image: Raster, path: readonly Branch[], seed: number, light: number, haze = 0) {
  const centers = curve(path.map(([x, y]) => [x, y]), 5);
  let travelled = 0;
  for (let i = 0; i < centers.length - 1; i++) {
    const a = centers[i];
    const b = centers[i + 1];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length === 0) continue;
    const at = (index: number) => {
      const ratio = index / 5;
      const lo = Math.min(Math.floor(ratio), path.length - 2);
      return mix(path[lo][2], path[lo + 1][2], ratio - lo) / 2;
    };
    const perpendicular = (index: number): Point => {
      const before = centers[Math.max(0, index - 1)];
      const after = centers[Math.min(centers.length - 1, index + 1)];
      const ux = after[0] - before[0];
      const uy = after[1] - before[1];
      const scale = at(index) / Math.hypot(ux, uy);
      return [-uy * scale, ux * scale];
    };
    const [dx, dy] = perpendicular(i);
    const [ex, ey] = perpendicular(i + 1);
    const radius = at(i);
    const stretch = travelled;
    const normalX = (b[1] - a[1]) / length;
    const normalY = -(b[0] - a[0]) / length;
    image.polygon([[a[0] - dx, a[1] - dy], [a[0] + dx, a[1] + dy],
      [b[0] + ex, b[1] + ey], [b[0] - ex, b[1] - ey]], (x, y) => {
      const u = ((x - a[0]) * normalX + (y - a[1]) * normalY) / Math.max(.5, radius);
      const along = stretch + ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / length;
      const crease = valueNoise(seed, (u * 39 + valueNoise(seed + 9, along / 21, 1) * 1.1), along / 44);
      const lit = light + .38 * (-u * .41 + Math.sqrt(clamp(1 - u * u)) * .64) - (crease > .67 ? .21 : 0);
      let color: Color = surface(seed, 'bark', u * radius, along, lit).slice(0, 3) as unknown as Color;
      if (haze) color = linearMix(color, cool, haze);
      if (light > .39 && fbm(seed + 100, x / 19, y / 21) > .65 && u < .24) {
        color = linearMix(color, ramp(materials.moss.ramp, lit), .65);
      }
      return rgba(color);
    });
    travelled += length;
  }
}

function leaves(image: Raster, at: Point, spread: number, species: Species, seed: number,
    light: number, haze = 0) {
  const random = new Random(seed);
  const colors = materials[species].ramp;
  const [x, y] = at;
  const clusters = Math.max(6, Math.round(spread * .71));
  const match = (amount: number) => {
    const color = ramp(colors, amount);
    return rgba(haze ? linearMix(color, cool, haze) : color);
  };
  for (let i = 0; i < clusters; i++) {
    const angle = random.range(0, 2 * Math.PI);
    const reach = Math.sqrt(random.next());
    const cx = x + Math.cos(angle) * reach * spread;
    const cy = y + Math.sin(angle) * reach * spread * .53;
    const radius = spread * random.range(.10, .28) * (1 - reach * .24);
    const illumination = light + (1 - reach) * .12 - (cy - y) / (spread * 1.3);
    const lobes = Array.from({ length: 11 }, (_, side): Point => {
      const theta = side * 2 * Math.PI / 11;
      const r = radius * random.range(.64, 1.35);
      return [cx + Math.cos(theta) * r, cy + Math.sin(theta) * r * .62];
    });
    image.polygon(lobes, (px, py) =>
      match(illumination - (py - cy) / (radius * 3.3) + (warped(seed + i, px / 4.4, py / 3.7, .8) - .5) * .39));
    if (haze > .42) continue;
    for (let leaf = 0; leaf < Math.max(2, radius * .7); leaf++) {
      const lx = cx + random.range(-.78, .78) * radius;
      const ly = cy + random.range(-.42, .42) * radius;
      const width = random.range(1.3, 3.8);
      const lean = random.range(-2, 2);
      image.polygon([[lx - width, ly], [lx + lean, ly - 1.8],
        [lx + width, ly - .25], [lx + lean, ly + 1.4]], match(illumination + random.range(-.19, .21)));
      if (leaf % 3 === 0) image.line([lx - 1, ly], [lx + 1, ly - 1], match(illumination + .16));
    }
  }
}

function tree(image: Raster, config: Tree, seed: number, haze: number) {
  const random = new Random(seed);
  const { width: w, height: h, tilt, shade, species } = config;
  const { x, y } = config;
  const spine: Branch[] = [[x, y, w * 1.5], [x + w * .17, y - h * .16, w * .82],
    [x + w * .37, y - h * .34, w * .67], [x + tilt * .66, y - h * .63, w * .48],
    [x + tilt, y - h * .84, w * .28], [x + tilt + w * .45, y - h, .6]];
  for (let i = 0; i < 5; i++) {
    const end = x + (i - 2) * w * .73;
    bark(image, [[x + w * .17, y - w * .59, w * .54], [mix(x, end, .51), y + i * w * .037, w * .31],
      [end, y + w * (.25 + random.next() * .36), 0.4]], seed + i, shade - .05, haze);
  }
  bark(image, spine, seed, shade, haze);
  const foliage: { at: Point; spread: number; light: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1;
    const tier = i > 6 ? 4 : i > 2 ? 3 : 2;
    const [rootX, rootY, thick] = spine[tier];
    const len = h * random.range(.18, .43) * (1 - tier * .075);
    const tx = rootX + side * len;
    const ty = rootY - h * random.range(.16, .33);
    bark(image, [[rootX, rootY + h * .052, thick * .85],
      [mix(rootX, tx, .42), mix(rootY, ty, .42) - h * .032, thick * .53],
      [mix(rootX, tx, .76), mix(rootY, ty, .73), thick * .27], [tx, ty, .42]], seed + 31 + i, shade + .035, haze);
    for (let twig = 0; twig < 3; twig++) {
      const branch = .40 + twig * .18;
      const ax = mix(rootX, tx, branch);
      const ay = mix(rootY, ty, branch) - h * .016;
      const endX = ax + len * random.range(-.28, .54) * side;
      const endY = ay - h * random.range(.11, .20);
      bark(image, [[ax, ay, thick * .31], [mix(ax, endX, .57), mix(ay, endY, .42), thick * .13],
        [endX, endY, .31]], seed + 60 + i, shade + .10, haze);
      foliage.push({ at: [endX, endY], spread: h * random.range(.055, .16), light: shade + random.range(-.10, .19) });
    }
    foliage.push({ at: [tx, ty], spread: h * random.range(.066, .16), light: shade + .19 });
  }
  for (let index = 0; index < foliage.length; index++) {
    const leaf = foliage[index];
    leaves(image, leaf.at, leaf.spread, species, seed + 187 + index, leaf.light, haze);
  }
}

function surfacePixel(seed: number, size: number, horizon: number, x: number, y: number) {
  const depth = clamp((y / size - horizon) / (1 - horizon));
  const perspective = .13 + depth * .87;
  const nx = x / size;
  const center = .56 - .13 * Math.sin(depth * 2.5) + depth * .055;
  const width = .045 + depth ** .68 * .31;
  const verge = Math.abs(nx - center) - width + (warped(seed, x / 25, y / 14, 2.2) - .5) * .106;
  const material: MaterialId = verge < .045 ? 'soil' : fbm(seed + 13, x / 25, y / 14) > .52 ? 'grass' : 'moss';
  const pool = Math.exp(-(((nx - .56 + depth * .27) / (.12 + .30 * depth)) ** 2)) * .33;
  const dapple = warped(seed + 25, x / (20 + 42 * perspective), y / (6 + 10 * perspective), 1.2);
  const crossing = Math.sin(nx * 19 + depth * 12 + valueNoise(seed + 89, nx * 5, depth * 4) * 2.6);
  const flecks = valueNoise(seed + 5, x / (2.9 + depth * 2), y / (1.1 + depth * 1.4)) - .50;
  const branchLight = valueNoise(seed + 95, (nx + depth * .52) * 38, depth * 1.8);
  const sun = clamp((branchLight - .43) * 2.9) * pool;
  const shade = .36 + pool + sun * .29 + (dapple - .50) * .22 + flecks * (.19 + pool * .38) +
    crossing * .028 - (verge > .04 ? .14 : 0);
  const s = surface(seed, material, x / (.78 + perspective * .22), y * (1.34 + .62 * (1 - depth)), shade);
  const base: Color = [s[0], s[1], s[2]];
  const tinted = linearMix(base, cool, .22 * (1 - depth));
  const warmed = linearMix(tinted, amber, Math.max(0, pool - .17) * .40 + sun * .24);
  return rgba(linearMix(warmed, violet, .12 * (1 - clamp(pool * 3 + flecks * .4))));
}

function pebble(image: Raster, x: number, y: number, w: number, h: number, seed: number, light: number) {
  const random = new Random(seed);
  const polygon = Array.from({ length: 9 }, (_, i): Point => {
    const a = i * Math.PI * 2 / 9;
    const variance = random.range(.77, 1.12);
    return [x + Math.cos(a) * w * variance, y + Math.sin(a) * h * variance];
  });
  image.polygon(polygon.map(([px, py]) => [px + h * .46, py + h * .83]), rgba(pine, 150));
  image.polygon(polygon.map(([px, py]) => [px, py + h * .38]), rgba(rgb('#42343b')));
  image.polygon(polygon, (px, py) =>
    surface(seed, 'slate', px, py, light - (py - y) / Math.max(3, h * 4.7)));
}

function fern(image: Raster, x: number, y: number, h: number, seed: number, light: number) {
  const random = new Random(seed);
  const color = (l: number) => rgba(ramp(materials.grass.ramp, l));
  for (let i = 0; i < 5; i++) {
    const lean = (i - 2) * .39;
    const height = h * random.range(.64, 1.03);
    const branch = curve([[x, y], [x + lean * height * .43, y - height * .56],
      [x + lean * height, y - height]], 6);
    for (let j = 1; j < branch.length; j++) {
      const point = branch[j];
      image.line(branch[j - 1], point, color(light + .07));
      if (j % 2 === 0) continue;
      const t = j / branch.length;
      const width = (1 - t) * height * .26;
      for (const side of [-1, 1]) {
        const [sx, sy] = point;
        image.polygon([[sx, sy], [sx + side * width * .64, sy - width * .63],
          [sx + side * width, sy - width * .5], [sx + side * width * .44, sy + .62]],
        color(light + (side < 0 ? .10 : 0) + random.range(-.10, .15)));
      }
    }
  }
}

export function forestBackdrop(settings: Settings, seed: number) {
  const { size, horizon, skyOpening } = settings;
  const image = new Raster(size, size);
  const ridges = [0, 1, 2].map(layer =>
    Array.from({ length: size }, (_, x) => .52 - layer * .021
      - fbm(seed + layer * 47, x / (53 - layer * 8), layer * 20) * .14));
  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      if (ny >= horizon + .045) {
        image.put(x, y, surfacePixel(seed, size, horizon, x, y));
        continue;
      }
      const nx = x / size;
      const opening = Math.exp(-(((nx - skyOpening[0]) / .32) ** 2 + ((ny - skyOpening[1]) / .26) ** 2));
      const cloud = warped(seed + 70, x / 39, y / 14, 1.1) - .5;
      const rays = valueNoise(seed + 17, (x + y * .69) / 12, 3);
      const distanceColor = linearMix(cool, rgb('#9795d2'), .45 + cloud * .47 + .15 * ny);
      let color = linearMix(distanceColor, amber, opening * (.45 + .49 * rays));
      for (let layer = 0; layer < ridges.length; layer++) {
        if (ny > ridges[layer][x]) {
          color = linearMix(color, layer === 2 ? pine : rgb('#54647b'),
            (layer + 1) * .13 + (1 - opening) * .18);
        }
      }
      if (ny > horizon - .032) {
        const surface = surfacePixel(seed, size, horizon, x, y);
        color = linearMix(color, [surface[0], surface[1], surface[2]],
          smooth((ny - horizon + .032) / .077));
      }
      image.put(x, y, rgba(color));
    }
  }
  const random = new Random(seed + 312);
  for (let i = 0; i < 27; i++) {
    const x = i / 26 * size + random.range(-23, 20);
    const y = size * random.range(horizon - .107, horizon + .027);
    const depth = .23 + .77 * random.next();
    const height = size * (.20 + depth * random.range(.16, .33));
    tree(image, { x, y, height, tilt: size * random.range(-.095, .094), width: 1.7 + depth * 7,
      shade: .23 + depth * .26, species: i % 5 === 0 ? 'lilac' : 'leaf' },
    seed + i * 37, .59 + (1 - depth) * .29);
  }
  for (let i = 0; i < 12; i++) {
    const x = (i / 11 + random.range(-.025, .025)) * size;
    const y = random.range(horizon - .015, horizon + .033) * size;
    leaves(image, [x, y], random.range(14, 29), i % 4 === 0 ? 'lilac' : 'leaf',
      seed + 402 + i, .36, .33 + .34 * random.next());
  }
  return image;
}

export function forestTerrain(settings: Settings, seed: number) {
  const { size, horizon } = settings;
  const image = new Raster(size, size);
  const random = new Random(seed + 93);
  for (let i = 0; i < 96; i++) {
    const y = (horizon + random.next() ** 1.23 * (1 - horizon)) * size;
    const depth = (y / size - horizon) / (1 - horizon);
    const center = .56 - .13 * Math.sin(depth * 2.5) + depth * .055;
    const x = (center + random.range(-1, 1) * (.035 + depth * .34)) * size;
    const w = random.range(2, i % 5 === 0 ? 34 : 13) * (.20 + .96 * depth);
    pebble(image, x, y, w, w * random.range(.27, .42), seed + i, .59 + random.range(-.07, .32));
  }
  for (let i = 0; i < 2110; i++) {
    const x = random.range(0, size);
    const y = random.range(horizon * size, size);
    const depth = (y / size - horizon) / (1 - horizon);
    const center = .56 - .13 * Math.sin(depth * 2.5) + depth * .055;
    const distance = Math.abs(x / size - center) - (.05 + depth ** .68 * .26);
    if (distance < -.04 && random.next() < .96) continue;
    if (distance < .015 && random.next() < .42) continue;
    if (valueNoise(seed + 119, x / 23, y / 12) < .31) continue;
    const h = Math.max(2, (2 + depth * 9) * random.range(.30, 1.14));
    const color = .35 + warped(seed, x / 32, y / 13, .6) * .40 -
      (Math.abs(x / size - .50) > .33 ? .13 : 0);
    if (i % 9 === 0 && distance > .035 && depth > .13) {
      fern(image, x, y, h * 2.35, seed + i, color);
    } else {
      const curve = random.range(.31, 1.1) * h;
      image.polygon([[x - 1.1, y], [x + h * .18, y - h * .72],
        [x + curve, y - h], [x + h * .23, y - h * .42], [x + .85, y + 1]],
      rgba(ramp(materials.grass.ramp, color)));
    }
    if (distance > .07 && depth > .24 && i % 12 === 0) {
      const flower = rgb(i % 7 === 0 ? '#e9bdca' : i % 5 === 0 ? '#e4e0a5' : '#ab8fc2');
      for (let petal = 0; petal < 4; petal++) {
        const rr = petal * Math.PI / 2 + random.next();
        image.put(Math.round(x + Math.cos(rr)), Math.round(y - h + Math.sin(rr)), rgba(flower, 225));
      }
      image.put(Math.round(x), Math.round(y - h), rgba(rgb('#dba96b')));
    }
  }
  for (let i = 0; i < settings.trees.length; i++) {
    const treeConfig = settings.trees[i];
    const scaled = { ...treeConfig, x: treeConfig.x * size, y: treeConfig.y * size,
      height: treeConfig.height * size, width: treeConfig.width * size, tilt: treeConfig.tilt * size };
    const radius = scaled.width * 2.55;
    const [x, y] = [scaled.x, scaled.y];
    const shadow: Point[] = [[x - radius * .65, y - 7], [x + radius * .66, y - 4],
      [x + radius, y + 12], [x + radius * .26, y + 24], [x - radius * .67, y + 19]];
    image.polygon(shadow, (px, py) => {
      const strength = (1 - clamp(Math.hypot((px - x) / radius, (py - y - 6) / 19))) * 171;
      return rgba(rgb('#182a35'), strength);
    });
    tree(image, scaled, seed + i * 59 + 18, .0);
  }
  for (const [index, edge] of [
    [29, 431, 32], [62, 452, 22], [429, 420, 28], [453, 468, 34], [38, 298, 20], [444, 317, 16],
  ].entries()) {
    const [ex, ey, radius] = edge.map(value => value * size / 480);
    for (let i = 0; i < 22; i++) {
      const px = ex + random.range(-radius, radius);
      const py = ey + random.range(-radius * .36, radius * .51);
      const r = random.range(radius * .13, radius * .47);
      pebble(image, px, py, r, r * random.range(.34, .58), seed + index * 41 + i, random.range(.22, .65));
      if (i % 6 === 0) fern(image, px, py - r * .25, r * 1.8, seed + i + index * 2, .43);
      if (i % 4 === 0) mushroom(image, px, py, r * .71, -.18, seed + i);
    }
  }
  return image;
}

function mushroom(image: Raster, x: number, y: number, size: number, tilt: number, seed: number) {
  const atX = x + size * tilt;
  const capY = y - size * 1.16;
  image.polygon([[x - size * .24, y], [x - size * .20, y - size * .44],
    [atX - size * .13, capY], [atX + size * .13, capY], [x + size * .16, y - size * .35],
    [x + size * .25, y + size * .11]], (px, py) =>
    rgba(ramp([rgb('#42294f'), rgb('#79557e'), rgb('#ab81ae'), rgb('#d0adbe'), rgb('#ead8c6')],
      .31 + (1 - (px - (x + atX) / 2) / size) * .22 + (py - y) / size * -.12)));
  const cap: Point[] = [[atX - size * .92, capY + size * .15], [atX - size * .55, capY - size * .45],
    [atX - size * .16, capY - size * .68], [atX + size * .39, capY - size * .59],
    [atX + size * .72, capY - size * .29], [atX + size * .88, capY + size * .07],
    [atX + size * .54, capY + size * .25], [atX - size * .52, capY + size * .31]];
  image.polygon(cap.map(([u, v]) => [u, v + size * .14]), rgba(rgb('#51367b')));
  for (let gill = -4; gill <= 4; gill++) {
    image.line([atX + gill * size * .08, capY + size * .21],
      [atX + gill * size * .14, capY + size * (.36 - Math.abs(gill) * .018)], rgba(rgb('#a277b5')));
  }
  image.polygon(curve(cap, 3), (px, py) => {
    const rampColor = ramp([rgb('#382152'), rgb('#5d3085'), rgb('#874abe'),
      rgb('#af65d4'), rgb('#d998e8'), rgb('#f1c4ed')], .51 - (py - capY) / size * .38 +
      (valueNoise(seed, px / 3, py / 2.6) - .5) * .28 - (px - atX) / size * .16);
    return rgba(rampColor);
  });
}

function crystal(image: Raster, x: number, y: number, width: number, height: number, tilt: number, seed: number) {
  const top: Point = [x + tilt * width, y - height];
  const a: Point = [top[0] - width * .47, top[1] + height * .20];
  const b: Point = [top[0] + width * .06, top[1] + height * .29];
  const c: Point = [top[0] + width * .54, top[1] + height * .21];
  const l: Point = [x - width * .58, y - height * .088];
  const m: Point = [x + width * .02, y];
  const r: Point = [x + width * .50, y - height * .12];
  const rock = (offset: number) => (px: number, py: number) =>
    surface(seed, 'quartz', px + py * .2, py, offset + (y - py) / height * .17);
  image.polygon([top, a, b], rock(.87));
  image.polygon([top, b, c], rock(.55));
  image.polygon([a, b, m, l], rock(.48));
  image.polygon([b, c, r, m], rock(.31));
  image.polygon([[a[0] + width * .10, a[1] + height * .13], [b[0] - width * .09, b[1] + height * .09],
    [m[0] - width * .12, m[1] - height * .13], [l[0] + width * .12, l[1] - height * .04]], rgba(rgb('#9363ce'), 160));
  image.line(a, top, rgba(rgb('#d5cffd')));
  image.line(b, m, rgba(rgb('#92c6ff'), 215));
  image.line(c, top, rgba(rgb('#b589ea')));
}

export function forestProp(prop: Prop, seed: number) {
  // Render at the proportions of the normalized overlay, then trim safely.
  const sheet = new Raster(640, 400);
  const random = new Random(seed);
  const y = prop.anchor[1] * sheet.height;
  const x = prop.anchor[0] * sheet.width;
  const [left, top, right, bottom] = prop.bounds;
  const clip = { x: Math.ceil(left * sheet.width), y: Math.ceil(top * sheet.height),
    width: Math.floor(right * sheet.width) - Math.ceil(left * sheet.width),
    height: Math.floor(bottom * sheet.height) - Math.ceil(top * sheet.height) };
  sheet.clipped(clip, () => {
    if (prop.id === 'mushroom-ring') {
      for (let i = 0; i < 23; i++) {
        const angle = i * Math.PI * 2 / 23;
        const px = x + Math.cos(angle) * random.range(31, 61);
        const py = y + Math.sin(angle) * random.range(15, 25);
        pebble(sheet, px, py, random.range(3, 11), random.range(2, 5), seed + i, .39);
      }
      const points = Array.from({ length: 13 }, (_, i) => {
        const a = i * Math.PI * 2 / 13;
        return [x + Math.cos(a) * random.range(37, 58), y + Math.sin(a) * random.range(14, 24),
          random.range(6, 17)] as const;
      }).sort((a, b) => a[1] - b[1]);
      for (const [px, py, size] of points) mushroom(sheet, px, py, size, random.range(-.26, .26), seed + px);
      fern(sheet, x - 38, y + 23, 21, seed + 66, .58);
      fern(sheet, x + 49, y + 21, 17, seed + 67, .51);
    } else if (prop.id === 'forest-crystal') {
      for (let i = 0; i < 15; i++) pebble(sheet, x + random.range(-39, 40), y + random.range(-7, 14),
        random.range(4, 15), random.range(2, 6), seed + i, .37);
      crystal(sheet, x + 11, y - 4, 28, 87, .34, seed);
      crystal(sheet, x - 21, y + 7, 23, 55, -.62, seed + 1);
      crystal(sheet, x + 35, y + 4, 17, 46, .56, seed + 2);
      crystal(sheet, x + 4, y + 12, 13, 33, -.44, seed + 3);
      fern(sheet, x - 29, y + 15, 20, seed + 44, .51);
    } else {
      const ground = Math.min(y - 5, clip.y + clip.height - 5);
      const exit: Point = [x + 57, ground - 28];
      const face: Point = [x - 31, ground - 14];
      sheet.polygon(curve([[x - 56, ground + 3], [x - 42, ground - 7],
        [x + 10, ground - 10], [x + 61, ground - 18], [x + 68, ground - 4],
        [x + 39, ground + 4], [x - 16, ground + 8]], 4), (px, py) => {
        const bevel = .45 + valueNoise(seed, px / 6, py / 5) * .25;
        return surface(seed, 'moss', px, py, bevel - (py - ground + 9) / 60);
      });
      bark(sheet, [[face[0], face[1], 57], [x + 10, ground - 21, 54], [exit[0], exit[1], 43]],
        seed + 1, .52);
      const discs = Array.from({ length: 12 }, (_, i): Point => {
        const a = i * Math.PI * 2 / 12;
        const factor = random.range(.86, 1.13);
        return [face[0] + Math.cos(a) * 20 * factor, face[1] - 4 + Math.sin(a) * 26 * factor];
      });
      sheet.polygon(discs, (px, py) => {
        const radius = Math.hypot((px - face[0]) / 19, (py - face[1] + 3) / 24);
        const rings = Math.sin(radius * 22 + valueNoise(seed + 7, px / 7, py / 6) * 2);
        if (radius < .63) return surface(seed, 'wood', px, py, .13 + (face[1] - py) / 105);
        return surface(seed, 'wood', px, py, .69 + rings * .16 - (py - face[1]) / 150);
      });
      for (let i = 0; i < 5; i++) {
        const dx = random.range(1, 54);
        mushroom(sheet, x + dx, ground - 28 + random.range(-10, 8), random.range(3, 8), .25, seed + i);
      }
      fern(sheet, x + 39, ground - 2, 20, seed + 11, .48);
      fern(sheet, x - 45, ground + 1, 12, seed + 12, .53);
      for (let i = 0; i < 14; i++) {
        const px = x + random.range(-49, 69);
        const py = ground + random.range(-8, 3);
        pebble(sheet, px, py, random.range(2, 5), random.range(1, 2.5), seed + i + 16, .37);
      }
    }
  });
  const bounds = sheet.bounds();
  if (!bounds) throw new Error(`Forest prop has no visible pixels: ${prop.id}`);
  const image = new Raster(bounds.width, bounds.height);
  image.blit(sheet, -bounds.x, -bounds.y);
  return { image, metadata: { anchor: prop.anchor, hitBounds: prop.bounds,
    overlayRect: [bounds.x / sheet.width, bounds.y / sheet.height,
      bounds.width / sheet.width, bounds.height / sheet.height], habitat: 'forest' } };
}

function settledSnow(prop: Raster, seed: number) {
  const snow = new Raster(prop.width, prop.height);
  const roof = new Int32Array(prop.width).fill(-1);
  for (let x = 0; x < prop.width; x++) {
    for (let y = 0; y < prop.height; y++) {
      if (prop.get(x, y)[3] < 192) continue;
      roof[x] = y;
      break;
    }
  }
  const shades = ['e7dced', 'aebedc', '7888ae'].map(rgb);
  for (let x = 2; x < prop.width - 2; x++) {
    const y = roof[x];
    if (y < 0 || roof[x - 2] < 0 || roof[x + 2] < 0 ||
        Math.abs(roof[x - 2] - y) > 3 || Math.abs(roof[x + 2] - y) > 3 ||
        valueNoise(seed, x / 6, y / 5) < .30) continue;
    const thickness = 1 + Math.floor(valueNoise(seed + 8, x / 9, y / 9) * 4);
    for (let depth = 0; depth < thickness; depth++) {
      const shade = depth ? depth === thickness - 1 ? 2 : 1 : 0;
      snow.put(x, y + depth, rgba(shades[shade], depth ? 230 : 255));
    }
  }
  return snow;
}

export async function forestJobs(seed?: number, mode: 'habitat' | 'props' | 'both' = 'both'): Promise<Job[]> {
  const settings: Settings = JSON.parse(await readFile(join(ROOT, definition), 'utf8'));
  const actualSeed = seed ?? settings.seed;
  const jobs: Job[] = [];
  if (mode !== 'props') {
    jobs.push(
      { id: 'habitat.forest.backdrop', type: 'habitat', sources, seed: actualSeed, config: settings,
        async render() { return { image: forestBackdrop(settings, actualSeed), metadata: { layer: 'backdrop' } }; } },
      { id: 'habitat.forest.terrain', type: 'habitat', sources, seed: actualSeed, config: settings,
        async render() { return { image: forestTerrain(settings, actualSeed), metadata: { layer: 'terrain' } }; } },
    );
  }
  if (mode !== 'habitat') {
    for (const [index, prop] of settings.props.entries()) {
      const id = `prop.forest.${prop.id}`;
      const propSeed = hash(actualSeed, index);
      jobs.push({ id, type: 'prop', sources, seed: actualSeed,
        config: { version: settings.version, prop }, async render() {
          return forestProp(prop, propSeed);
        } });
      jobs.push({ id: `effect.forest.snow.${prop.id}`, type: 'effect', sources,
        dependsOn: [id], seed: actualSeed, config: { version: settings.version, prop },
        async render() {
          return { image: settledSnow(forestProp(prop, propSeed).image, propSeed),
            metadata: { prop: prop.id } };
        } });
    }
  }
  return jobs;
}
