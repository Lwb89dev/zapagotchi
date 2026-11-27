import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT, sha256 } from '../src/compiler.ts';
import { Raster } from '../src/raster.ts';

test('reviewed Flutter textures match the captured RGBA golden hashes', async () => {
  const fixtures: Record<string, { width: number; height: number; rgbaSha256: string }> =
    JSON.parse(await readFile(join(ROOT, 'tests/fixtures/reviewed-pixels.json'), 'utf8'));
  for (const [id, expected] of Object.entries(fixtures)) {
    const image = await Raster.decode(join(ROOT, '../assets/zae', id + '.webp'));
    assert.equal(image.width, expected.width, id);
    assert.equal(image.height, expected.height, id);
    assert.equal(sha256(Buffer.from(image.bytes.buffer, image.bytes.byteOffset, image.bytes.byteLength)), expected.rgbaSha256, id);
  }
});
