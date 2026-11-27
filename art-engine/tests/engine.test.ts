import { strict as assert } from 'node:assert';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pack } from '../src/atlas.ts';
import { compile, validate, type Job } from '../src/compiler.ts';
import { forestJobs } from '../src/forest.ts';
import { materialMaps } from '../src/materials.ts';
import { Random, warped } from '../src/noise.ts';
import { Raster } from '../src/raster.ts';

test('Raster applies linear alpha, mask and bounded clipping', async () => {
  const image = new Raster(4, 4);
  image.put(0, 0, [0, 0, 0, 255]);
  image.put(0, 0, [255, 255, 255, 128]);
  assert.deepEqual(image.get(0, 0), [188, 188, 188, 255]);
  image.clipped({ x: 1, y: 1, width: 2, height: 2 }, () =>
    image.polygon([[0, 0], [4, 0], [4, 4], [0, 4]], [61, 20, 91, 255]));
  assert.deepEqual(image.get(1, 1), [61, 20, 91, 255]);
  const source = new Raster(1, 1, [201, 10, 31, 255]);
  image.blit(source, 3, 3, new Raster(1, 1, [0, 0, 0, 128]));
  assert.deepEqual(image.get(3, 3), [201, 10, 31, 128]);
  assert.equal(image.get(3, 1)[3], 0);
  for (const codec of ['png', 'webp'] as const) {
    assert.deepEqual((await Raster.decode(await image.encode(codec))).bytes, image.bytes);
  }
});

test('seed and material parameters affect the result predictably', () => {
  const a = new Random(45);
  const b = new Random(45);
  assert.deepEqual(Array.from({ length: 8 }, () => a.next()), Array.from({ length: 8 }, () => b.next()));
  assert.notEqual(warped(2, 5.6, 8.7, .5), warped(3, 5.6, 8.7, .5));
  const moss = materialMaps('moss', 45, 24);
  assert.deepEqual(moss.normal.bytes, materialMaps('moss', 45, 24).normal.bytes);
  assert.notDeepEqual(moss.color.bytes, materialMaps('grass', 45, 24).color.bytes);
  assert.notDeepEqual(moss.color.bytes, materialMaps('moss', 46, 24).color.bytes);
});

test('atlas deduplicates shifted frames and retains separate offsets and pivots', () => {
  const first = new Raster(8, 8);
  first.put(2, 3, [110, 10, 120, 255]);
  const second = new Raster(8, 8);
  second.put(4, 3, [110, 10, 120, 255]);
  const { image, frames } = pack([{ image: first, pivot: [3, 8], durationMs: 80 },
    { image: second, pivot: [3, 8], durationMs: 82, events: ['contact'] }], 16);
  assert.deepEqual(frames[0].rect, frames[1].rect);
  assert.deepEqual(frames[1].offset, [4, 3]);
  assert.deepEqual(frames[1].pivot, [3, 8]);
  assert.deepEqual(frames[1].events, ['contact']);
  assert.deepEqual(image.get(frames[0].rect.x - 1, frames[0].rect.y), [110, 10, 120, 255]);
  assert.throws(() => pack([{ image: new Raster(2, 2), pivot: [0, 0], durationMs: 80 }]), /empty/);
});

test('compiler is reproducible, invalidates descendants and repairs corrupt output', async () => {
  const output = await mkdtemp(join(tmpdir(), 'zae-test-'));
  try {
    const recipe = (id: string, seed: number, dependsOn: string[] = []): Job => ({
      id, type: 'material', sources: ['src/materials.ts'], seed, dependsOn,
      async render() {
        return { image: new Raster(1, 1, [seed, 2, 3, 255]) };
      },
    });
    const set = [recipe('a', 1), recipe('b', 2, ['a']), recipe('c', 3)];
    const first = await compile(set, output);
    const stable = await readFile(join(output, 'manifest.json'), 'utf8');
    assert.equal((await compile(set, output)).timings.filter(entry => entry.cache).length, 3);
    await compile(set, output, { reuse: false });
    assert.equal(await readFile(join(output, 'manifest.json'), 'utf8'), stable);
    await writeFile(join(output, first.built.get('a')!.path), 'damaged');
    await assert.rejects(validate(output));
    assert.equal((await compile(set, output)).timings[0].cache, false);
    assert.equal((await validate(output)).assets.length, 3);
    assert.deepEqual((await compile([recipe('a', 8), ...set.slice(1)], output)).timings.map(row => row.cache),
      [false, false, true]);
    await assert.rejects(compile([recipe('a', 1, ['b']), recipe('b', 2, ['a'])], output), /cycle/);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test('forest props lie within their existing overlay hit bounds', async () => {
  for (const job of (await forestJobs(21000000, 'props')).filter(entry => entry.type === 'prop')) {
    const draft = await job.render(new Map());
    const [x, y, w, h] = draft.metadata!.overlayRect as number[];
    const [left, top, right, bottom] = draft.metadata!.hitBounds as number[];
    assert.ok(x >= left && y >= top && x + w <= right && y + h <= bottom + 1e-12, job.id);
    assert.ok(draft.image.bounds());
  }
});
