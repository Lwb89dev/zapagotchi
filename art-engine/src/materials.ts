import { fbm, valueNoise, warped } from './noise.ts';
import { clamp, linearMix, Raster, rgb, rgba, type Color, type Point } from './raster.ts';

type Material = {
  readonly ramp: readonly Color[];
  readonly scale: number;
  readonly variation: number;
  readonly relief: number;
  readonly grain: Point;
  readonly structure: 'broad' | 'stratified' | 'fibres';
};

function material(ramp: string, scale: number, variation: number, relief: number,
    grain: Point = [1, 1], structure: Material['structure'] = 'broad'): Material {
  return { ramp: ramp.split(' ').map(rgb), scale, variation, relief, grain, structure };
}

export const materials = {
  moss: material('182936 273e3e 3c5241 526743 71834b a9a65f', 13, .26, .52),
  grass: material('192f36 2c493d 425d3d 64763e 849647 b3ba61', 7, .2, .32, [1.3, .62], 'fibres'),
  soil: material('2d2831 463c38 655443 826949 a88a59 c4a873', 17, .2, .52, [1, 1.35]),
  slate: material('211f31 393546 554e58 716663 9b8772 c2a484', 15, .18, .68, [.55, 2.5], 'stratified'),
  bark: material('201e2e 352a35 4c3b3e 695142 897050 b18b60', 7, .3, .9, [2.5, .35], 'fibres'),
  leaf: material('192a33 293b3b 3b4b37 596644 7b8247 a7a85d', 8, .27, .5),
  lilac: material('252239 392c50 574069 75557e 9972a0 c49ebf', 10, .27, .54),
  quartz: material('211b47 372862 57428e 8761c2 ad80e6 c0dcff', 10, .12, .23, [1.1, .4], 'stratified'),
  sand: material('4d3735 795741 a07950 be995f ddba7b f2daa3', 21, .18, .21, [1, 2], 'stratified'),
  snow: material('394b6b 57708a 7f99b3 a9bcd1 d0dceb f9f1e7', 25, .15, .25),
  water: material('14283c 203b57 285774 407c90 68a9b0 b5dbd2', 24, .2, .23, [.34, 2.4], 'stratified'),
  wood: material('29242e 433039 674137 875837 b78251 d4a66c', 10, .17, .51, [.31, 3], 'fibres'),
  bronze: material('242334 47373b 725144 9c764c c7a15c e5cc86', 12, .13, .31, [.6, 2], 'stratified'),
} as const;

export type MaterialId = keyof typeof materials;

export function ramp(colors: readonly Color[], value: number, continuous = false): Color {
  const index = clamp(value) * (colors.length - 1);
  if (!continuous) return colors[Math.round(index)];
  const i = Math.floor(index);
  return linearMix(colors[i], colors[Math.min(i + 1, colors.length - 1)], index - i);
}

export function surface(seed: number, id: MaterialId, x: number, y: number, light = .50) {
  const config = materials[id];
  const u = x / config.scale * config.grain[0];
  const v = y / config.scale * config.grain[1];
  const broad = warped(seed, u, v, .8);
  const fine = valueNoise(seed + 3, u * 4.3, v * 4.3);
  const detail = config.structure === 'fibres' ? valueNoise(seed + 7, u * 5, v * .9) :
    config.structure === 'stratified' ? valueNoise(seed + 7, u, v * 2) : fine;
  return rgba(ramp(config.ramp, light + (broad - .5) * config.variation * 2 +
    (detail - .5) * config.relief * .19 + (fine - .5) * .10));
}

export function materialMaps(id: MaterialId, seed: number, size: number) {
  const config = materials[id];
  const height = new Raster(size, size);
  const normal = new Raster(size, size);
  const occlusion = new Raster(size, size);
  const color = new Raster(size, size);
  const field = (x: number, y: number) => fbm(seed, x * config.grain[0] / config.scale,
    y * config.grain[1] / config.scale) * config.relief + (1 - config.relief) * .5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const level = field(x, y);
      const dx = (field(x + 1, y) - field(x - 1, y)) * 4;
      const dy = (field(x, y + 1) - field(x, y - 1)) * 4;
      const length = Math.hypot(dx, dy, 1);
      const h = Math.round(level * 255);
      const cavity = clamp(1 - (field(x - 3, y) + field(x + 3, y) +
        field(x, y - 3) + field(x, y + 3) - level * 4) * 1.6);
      const shade = Math.round(cavity * 255);
      height.put(x, y, [h, h, h, 255]);
      normal.put(x, y, [(1 - dx / length) * 127.5, (1 - dy / length) * 127.5,
        (1 + 1 / length) * 127.5, 255]);
      occlusion.put(x, y, [shade, shade, shade, 255]);
      color.put(x, y, surface(seed, id, x, y, .50 + (dx + dy) * .22 - (1 - cavity) * .30));
    }
  }
  return { color, height, normal, occlusion };
}
