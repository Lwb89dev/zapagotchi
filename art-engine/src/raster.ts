import sharp from 'sharp';

export type Color = readonly [number, number, number];
export type Pixel = readonly [number, number, number, number];
export type Point = readonly [number, number];
export type Rect = { x: number; y: number; width: number; height: number };
export type Blend = 'over' | 'multiply' | 'screen';
export type ExportFormat = 'png' | 'webp' | 'webp-lossy';

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));

export function rgb(value: string): Color {
  if (!/^#?[a-f\d]{6}$/i.test(value)) throw new Error(`Invalid RGB color: ${value}`);
  const packed = Number.parseInt(value.replace('#', ''), 16);
  return [packed >>> 16, (packed >>> 8) & 255, packed & 255];
}

const linearValues = Float64Array.from({ length: 256 }, (_, channel) => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
});

function toSrgb(value: number): number {
  const bounded = clamp(value);
  return Math.round(255 * (bounded <= 0.0031308 ? 12.92 * bounded : 1.055 * bounded ** (1 / 2.4) - 0.055));
}

export function linearMix(a: Color, b: Color, t: number): Color {
  return [0, 1, 2].map(c => toSrgb(mix(linearValues[a[c]], linearValues[b[c]], t))) as unknown as Color;
}

export function rgba(color: Color, alpha = 255): Pixel {
  return [color[0], color[1], color[2], alpha];
}

export class Raster {
  readonly width: number;
  readonly height: number;
  readonly bytes: Uint8ClampedArray;
  private clip: Rect;

  constructor(width: number, height: number, bytes?: ArrayLike<number>) {
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
        width < 1 || height < 1 || width * height > 4096 ** 2) {
      throw new RangeError(`Invalid raster: ${width}×${height}`);
    }
    this.width = width;
    this.height = height;
    if (bytes && bytes.length !== width * height * 4) throw new Error('Invalid RGBA buffer length');
    this.bytes = bytes ? Uint8ClampedArray.from(bytes) : new Uint8ClampedArray(width * height * 4);
    this.clip = { x: 0, y: 0, width, height };
  }

  private offset(x: number, y: number): number {
    return (y * this.width + x) * 4;
  }

  get(x: number, y: number): Pixel {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return [0, 0, 0, 0];
    const at = this.offset(x, y);
    return [this.bytes[at], this.bytes[at + 1], this.bytes[at + 2], this.bytes[at + 3]];
  }

  sample(u: number, v: number): Pixel {
    return this.get(Math.min(this.width - 1, Math.floor(clamp(u) * this.width)),
      Math.min(this.height - 1, Math.floor(clamp(v) * this.height)));
  }

  put(x: number, y: number, pixel: Pixel, blend: Blend = 'over') {
    if (x < this.clip.x || y < this.clip.y ||
        x >= this.clip.x + this.clip.width || y >= this.clip.y + this.clip.height || pixel[3] <= 0) return;
    const at = this.offset(x, y);
    const backAlpha = this.bytes[at + 3] / 255;
    if (backAlpha === 0 || (pixel[3] === 255 && blend === 'over')) {
      this.bytes.set(pixel, at);
      return;
    }

    const frontAlpha = pixel[3] / 255;
    const outputAlpha = frontAlpha + backAlpha * (1 - frontAlpha);
    for (let channel = 0; channel < 3; channel++) {
      const front = linearValues[pixel[channel]];
      const back = linearValues[this.bytes[at + channel]];
      const combined = blend === 'multiply' ? front * back :
        blend === 'screen' ? 1 - (1 - front) * (1 - back) : front;
      const frontContribution = mix(front, combined, backAlpha) * frontAlpha;
      this.bytes[at + channel] = toSrgb((frontContribution + back * backAlpha * (1 - frontAlpha)) / outputAlpha);
    }
    this.bytes[at + 3] = outputAlpha * 255;
  }

  clipped(rect: Rect, draw: () => void) {
    const previous = this.clip;
    const x = Math.max(rect.x, previous.x);
    const y = Math.max(rect.y, previous.y);
    this.clip = {
      x, y,
      width: Math.min(rect.x + rect.width, previous.x + previous.width) - x,
      height: Math.min(rect.y + rect.height, previous.y + previous.height) - y,
    };
    try {
      draw();
    } finally {
      this.clip = previous;
    }
  }

  blit(other: Raster, x: number, y: number, mask?: Raster) {
    if (mask && (mask.width !== other.width || mask.height !== other.height)) {
      throw new Error('Mask dimensions must match the source');
    }
    for (let dy = Math.max(0, -y); dy < Math.min(other.height, this.height - y); dy++) {
      for (let dx = Math.max(0, -x); dx < Math.min(other.width, this.width - x); dx++) {
        const [r, g, b, a] = other.get(dx, dy);
        this.put(x + dx, y + dy, [r, g, b, mask ? a * mask.get(dx, dy)[3] / 255 : a]);
      }
    }
  }

  resize(width: number, height: number): Raster {
    const output = new Raster(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        output.bytes.set(this.sample((x + 0.5) / width, (y + 0.5) / height), (y * width + x) * 4);
      }
    }
    return output;
  }

  polygon(points: readonly Point[], fill: Pixel | ((x: number, y: number) => Pixel)) {
    const y0 = Math.max(this.clip.y, Math.floor(Math.min(...points.map(p => p[1]))));
    const y1 = Math.min(this.clip.y + this.clip.height, Math.ceil(Math.max(...points.map(p => p[1]))));
    for (let y = y0; y < y1; y++) {
      const intersections: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if ((ay > y + 0.5) !== (by > y + 0.5)) {
          intersections.push(ax + (y + 0.5 - ay) / (by - ay) * (bx - ax));
        }
      }
      intersections.sort((a, b) => a - b);
      for (let i = 0; i + 1 < intersections.length; i += 2) {
        const start = Math.max(this.clip.x, Math.ceil(intersections[i] - 0.5));
        const end = Math.min(this.clip.x + this.clip.width, Math.ceil(intersections[i + 1] - 0.5));
        for (let x = start; x < end; x++) this.put(x, y, typeof fill === 'function' ? fill(x, y) : fill);
      }
    }
  }

  line(a: Point, b: Point, color: Pixel) {
    let x = Math.round(a[0]);
    let y = Math.round(a[1]);
    const endX = Math.round(b[0]);
    const endY = Math.round(b[1]);
    const dx = Math.abs(endX - x);
    const dy = -Math.abs(endY - y);
    const sx = x < endX ? 1 : -1;
    const sy = y < endY ? 1 : -1;
    let error = dx + dy;
    while (true) {
      this.put(x, y, color);
      if (x === endX && y === endY) return;
      const step = 2 * error;
      if (step >= dy) { error += dy; x += sx; }
      if (step <= dx) { error += dx; y += sy; }
    }
  }

  bounds(minAlpha = 1): Rect | null {
    let left = this.width;
    let top = this.height;
    let right = 0;
    let bottom = 0;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.bytes[this.offset(x, y) + 3] < minAlpha) continue;
        left = Math.min(left, x); top = Math.min(top, y);
        right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
      }
    }
    return left < right ? { x: left, y: top, width: right - left, height: bottom - top } : null;
  }

  async encode(format: ExportFormat = 'webp'): Promise<Buffer> {
    const image = sharp(Buffer.from(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength),
      { raw: { width: this.width, height: this.height, channels: 4 } });
    if (format === 'png') return image.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    return image.webp(format === 'webp'
      ? { lossless: true, effort: 5 }
      : { quality: 92, alphaQuality: 100, effort: 5, smartSubsample: true }).toBuffer();
  }

  static async decode(source: string | Buffer): Promise<Raster> {
    const { data, info } = await sharp(source).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return new Raster(info.width, info.height, data);
  }
}

export function curve(points: readonly Point[], steps = 8): Point[] {
  const result: Point[] = [];
  for (let segment = 0; segment < points.length - 1; segment++) {
    const a = points[Math.max(0, segment - 1)];
    const b = points[segment];
    const c = points[segment + 1];
    const d = points[Math.min(points.length - 1, segment + 2)];
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      const basis = (i: 0 | 1) => 0.5 * (2 * b[i] +
        (-a[i] + c[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t ** 2 +
        (-a[i] + 3 * b[i] - 3 * c[i] + d[i]) * t ** 3);
      result.push([basis(0), basis(1)]);
    }
  }
  if (points.length) result.push(points[points.length - 1]);
  return result;
}
