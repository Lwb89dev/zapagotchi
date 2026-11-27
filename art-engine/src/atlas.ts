import { createHash } from 'node:crypto';
import { Raster, type Point, type Rect } from './raster.ts';

export type Frame = {
  rect: Rect;
  originalWidth: number;
  originalHeight: number;
  offset: Point;
  pivot: Point;
  durationMs: number;
  events: string[];
};

export type Pose = { image: Raster; pivot: Point; durationMs: number; events?: string[] };

export function pack(poses: readonly Pose[], limit = 1024, border = 2) {
  if (poses.length === 0 || !Number.isInteger(limit) || limit < 1 || limit > 4096 ||
      !Number.isInteger(border) || border < 1) throw new Error('Invalid atlas options');

  const unique = new Map<string, { image: Raster; bounds: Rect; target?: Rect }>();
  const references = poses.map(pose => {
    const bounds = pose.image.bounds();
    if (!bounds) throw new Error('Cannot pack an empty pose');
    const hash = createHash('sha256');
    for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
      const start = (y * pose.image.width + bounds.x) * 4;
      hash.update(pose.image.bytes.subarray(start, start + bounds.width * 4));
    }
    const key = `${bounds.width}×${bounds.height}:${hash.digest('hex')}`;
    if (!unique.has(key)) unique.set(key, { image: pose.image, bounds });
    return { key, pose, bounds };
  });
  const sprites = [...unique.values()].sort((a, b) =>
    b.bounds.height - a.bounds.height || b.bounds.width - a.bounds.width);
  const largest = Math.max(...sprites.map(entry => entry.bounds.width + border * 2));
  const area = sprites.reduce((sum, entry) =>
    sum + (entry.bounds.width + border * 2) * (entry.bounds.height + border * 2), 0);
  const preferred = Math.ceil(Math.sqrt(area) / 32) * 32;
  const shelves: { y: number; height: number; x: number }[] = [];
  let height = 0;
  let usedWidth = 0;
  function place(width: number): boolean {
    shelves.length = 0;
    height = 0;
    usedWidth = 0;
    for (const entry of sprites) {
      const w = entry.bounds.width + border * 2;
      const h = entry.bounds.height + border * 2;
      let shelf = shelves.find(row => row.height >= h && row.x + w <= width);
      if (!shelf) {
        if (height + h > limit || w > width) return false;
        shelf = { x: 0, y: height, height: h };
        shelves.push(shelf);
        height += h;
      }
      entry.target = { x: shelf.x + border, y: shelf.y + border,
        width: entry.bounds.width, height: entry.bounds.height };
      shelf.x += w;
      usedWidth = Math.max(usedWidth, shelf.x);
    }
    return true;
  }
  if (!place(Math.min(limit, Math.max(largest, preferred))) && !place(limit)) {
    throw new Error(`Clip does not fit one ${limit}×${limit} atlas`);
  }

  const image = new Raster(usedWidth, height);
  for (const { image: source, bounds, target } of sprites) {
    for (let dy = -border; dy < bounds.height + border; dy++) {
      for (let dx = -border; dx < bounds.width + border; dx++) {
        const sx = Math.min(bounds.width - 1, Math.max(0, dx));
        const sy = Math.min(bounds.height - 1, Math.max(0, dy));
        image.put(target!.x + dx, target!.y + dy, source.get(bounds.x + sx, bounds.y + sy));
      }
    }
  }

  const frames = references.map(({ key, pose, bounds }): Frame => ({
    rect: unique.get(key)!.target!,
    originalWidth: pose.image.width, originalHeight: pose.image.height,
    offset: [bounds.x, bounds.y], pivot: pose.pivot, durationMs: pose.durationMs,
    events: pose.events ?? [],
  }));
  return { image, frames, occupancy: sprites.reduce((sum, sprite) =>
    sum + sprite.bounds.width * sprite.bounds.height, 0) / (image.width * image.height) };
}
