import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atomicWrite, outputPath, ROOT, validate } from './compiler.ts';

const forestProps = ['mushroom-ring', 'hollow-log', 'forest-crystal'];
const forest = ['habitat.forest.backdrop', 'habitat.forest.terrain',
  ...forestProps.map(id => `prop.forest.${id}`),
  ...forestProps.map(id => `effect.forest.snow.${id}`)];
const clips = ['idle', 'sniff', 'wing-touch', 'foot-touch', 'jump', 'tuck', 'shake'];

export async function publishFlutter(root: string) {
  const { schemaVersion, engineVersion, assets } = await validate(root);
  const byId = new Map(assets.map(asset => [asset.id, asset]));
  const selected = [...forest, 'effect.ostrich.adult.snow.east', ...clips.map(clip => `ostrich.adult.${clip}.east`)].map(id => {
    const asset = byId.get(id);
    if (!asset || asset.format !== 'webp') throw new Error(`Flutter art is missing lossless output: ${id}`);
    return asset;
  });
  const destination = join(ROOT, '../assets/zae');
  for (const asset of selected) {
    await atomicWrite(join(destination, `${asset.id}.webp`),
      await readFile(outputPath(root, asset.path)));
  }
  await atomicWrite(join(destination, 'manifest.json'), JSON.stringify({
    schemaVersion, engineVersion,
    assets: selected.map(({ id, width, height, contentHash, frames, metadata, loop }) =>
      ({ id, path: `${id}.webp`, width, height, contentHash, frames, metadata, loop })),
  }, null, 2) + '\n');
  return destination;
}
