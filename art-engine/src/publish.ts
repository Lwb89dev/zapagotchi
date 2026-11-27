import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atomicWrite, outputPath, ROOT, validate } from './compiler.ts';
import { stageAtlasId } from './ostrich.ts';
import { stages } from './ostrich_rig.ts';

const forestProps = ['mushroom-ring', 'hollow-log', 'forest-crystal'];
const forest = ['habitat.forest.backdrop', 'habitat.forest.terrain',
  ...forestProps.map(id => `prop.forest.${id}`),
  ...forestProps.map(id => `effect.forest.snow.${id}`)];

export async function publishFlutter(root: string) {
  const { schemaVersion, engineVersion, assets } = await validate(root);
  const byId = new Map(assets.map(asset => [asset.id, asset]));
  const selected = [...forest, ...stages.map(stage => stageAtlasId(stage))].map(id => {
    const asset = byId.get(id);
    if (!asset || asset.format !== 'webp') throw new Error(`Flutter art is missing lossless output: ${id}`);
    return asset;
  });
  const destination = join(ROOT, '../assets/zae');
  for (const asset of selected) {
    await atomicWrite(join(destination, `${asset.id}.webp`),
      await readFile(outputPath(root, asset.path)));
  }
  const entries = selected.map(({ id, width, height, contentHash, frames, metadata, loop }) => {
    const entry = JSON.stringify({ id, path: `${id}.webp`, width, height, contentHash, metadata, loop }, null, 2);
    if (!frames) return entry;
    // Keep each frame on one line so the bundled atlas remains reviewable.
    const rows = frames.map(frame => '    ' + JSON.stringify(frame));
    return entry.slice(0, -2) + ',\n  "frames": [\n' + rows.join(',\n') + '\n  ]\n}';
  });
  const body = entries.join(',\n').replace(/^/gm, '    ');
  await atomicWrite(join(destination, 'manifest.json'),
    `{\n  "schemaVersion": ${schemaVersion},\n  "engineVersion": ${JSON.stringify(engineVersion)},\n  "assets": [\n${body}\n  ]\n}\n`);
  return destination;
}
