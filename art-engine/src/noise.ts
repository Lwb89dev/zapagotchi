import { mix, smooth } from './raster.ts';

export function hash(seed: number, x: number, y = 0): number {
  let value = (seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77)) | 0;
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

export class Random {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x9e3779b9) >>> 0;
    return hash(this.state, 0) / 0x100000000;
  }

  range(min: number, max: number): number {
    return mix(min, max, this.next());
  }

  integer(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }
}

export function valueNoise(seed: number, x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = smooth(x - ix);
  const v = smooth(y - iy);
  return mix(mix(hash(seed, ix, iy), hash(seed, ix + 1, iy), u),
    mix(hash(seed, ix, iy + 1), hash(seed, ix + 1, iy + 1), u), v) / 0x100000000;
}

export function fbm(seed: number, x: number, y: number, octaves = 4): number {
  let total = 0;
  let weight = 0.55;
  let sum = 0;
  for (let octave = 0; octave < octaves; octave++) {
    total += weight * valueNoise(seed + octave * 19, x, y);
    sum += weight;
    weight *= 0.49;
    x *= 2.07;
    y *= 2.07;
  }
  return total / sum;
}

export function warped(seed: number, x: number, y: number, strength: number): number {
  return fbm(seed, x + strength * (valueNoise(seed + 1, x / 2, y / 2) - .5),
    y + strength * (valueNoise(seed + 2, x / 2, y / 2) - .5));
}
