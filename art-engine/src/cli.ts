import { rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { performance } from 'node:perf_hooks';
import { characterJobs } from './character.ts';
import { compile, OUTPUT, validate, type Job } from './compiler.ts';
import { forestJobs } from './forest.ts';
import { materialMaps, materials, type MaterialId } from './materials.ts';
import { ostrichJobs } from './ostrich.ts';
import { review, studio } from './preview.ts';
import { publishFlutter } from './publish.ts';

const { values: flags, positionals } = parseArgs({ allowPositionals: true, options: {
  habitat: { type: 'string' }, character: { type: 'string' }, stage: { type: 'string' },
  animation: { type: 'string' }, direction: { type: 'string' }, device: { type: 'string' }, rig: { type: 'string' },
  seed: { type: 'string' }, size: { type: 'string' }, 'atlas-limit': { type: 'string' },
  materials: { type: 'boolean' }, props: { type: 'boolean' }, quick: { type: 'boolean' },
  'no-cache': { type: 'boolean' }, out: { type: 'string' }, port: { type: 'string' },
  serve: { type: 'boolean' },
} });

function integer(value: string | undefined, fallback: number, min: number, max: number) {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n < min || n > max) {
    throw new Error(`Expected integer from ${min} to ${max}, received ${value}`);
  }
  return n;
}

function materialJobs(seed: number, quick: boolean): Job[] {
  const recipes = (Object.keys(materials) as MaterialId[]).filter(id => !quick || id === 'moss');
  return recipes.flatMap(id => {
    let maps: ReturnType<typeof materialMaps> | undefined;
    return (['color', 'height', 'normal', 'occlusion'] as const).map(layer => ({
      id: `material.${id}.${layer}`, type: 'material', seed,
      sources: ['src/materials.ts', 'src/noise.ts'],
      format: layer === 'normal' ? 'png' : 'webp',
      config: { id, layer, material: materials[id], size: 96 },
      async render() {
        maps ??= materialMaps(id, seed, 96);
        return { image: maps[layer], metadata: { material: id, channel: layer } };
      },
    }));
  });
}

async function selectJobs(root: string) {
  const seed = integer(flags.seed, 21000000, 0, 0xffffffff);
  const direction = flags.direction ?? 'east';
  if (direction !== 'east' && direction !== 'west') throw new Error(`Invalid direction: ${direction}`);
  const character = !!(flags.character || flags.stage || flags.animation || flags.direction || flags.size || flags.rig);
  if (flags.character && flags.character !== 'ostrich') throw new Error(`Unknown character: ${flags.character}`);
  if (flags.rig && !['pixel', 'blender'].includes(flags.rig)) throw new Error(`Unknown rig: ${flags.rig}`);
  if (flags.habitat && flags.habitat !== 'forest') throw new Error(`Unknown procedural habitat: ${flags.habitat}`);
  const all = !(character || flags.habitat || flags.props || flags.materials);
  const jobs: Job[] = [];
  if (flags.materials || all) jobs.push(...materialJobs(seed, flags.quick === true));
  if (flags.habitat || flags.props || all) {
    jobs.push(...await forestJobs(flags.seed === undefined ? undefined : seed,
      flags.props && !flags.habitat && !all ? 'props' : 'both'));
  }
  if (character || all && !flags.quick) {
    const blender = flags.rig === 'blender';
    const options = { seed, direction, animation: flags.animation, stage: flags.stage,
      atlasLimit: integer(flags['atlas-limit'], blender ? 1024 : 2048, 128, 4096),
      size: flags.size === undefined ? undefined : integer(flags.size, 192, 48, 256) } as const;
    jobs.push(...blender
      ? await characterJobs({ ...options, root, device: flags.device ?? 'CPU' })
      : ostrichJobs(options));
  }
  return jobs;
}

async function main() {
  const [command, extra] = positionals;
  if (extra) throw new Error(`Unexpected argument: ${extra}`);
  const root = flags.out ? resolve(flags.out) : OUTPUT;
  switch (command) {
    case 'generate':
    case 'atlas': {
      if (command === 'atlas') flags.character ??= 'ostrich';
      const jobs = await selectJobs(root);
      const result = await compile(jobs, root, { reuse: !flags['no-cache'] });
      for (const record of result.timings) console.log(JSON.stringify(record));
      console.log(JSON.stringify({ assets: result.built.size, manifest: join(root, 'manifest.json') }));
      break;
    }
    case 'publish-flutter': {
      console.log(await publishFlutter(root));
      break;
    }
    case 'validate': {
      const manifest = await validate(root);
      console.log(JSON.stringify({ validated: manifest.assets.length }));
      break;
    }
    case 'preview': {
      const reviewDir = await review(root);
      console.log(reviewDir);
      if (flags.serve) await studio(root, integer(flags.port, 8147, 1024, 65535));
      break;
    }
    case 'benchmark': {
      const target = join(root, 'benchmark');
      const jobs = await selectJobs(target);
      for (const cached of [false, true]) {
        const start = performance.now();
        const result = await compile(jobs, target, { reuse: cached });
        const assets = [...result.built.values()];
        console.log(JSON.stringify({ kind: 'offline-compiler', cached, elapsedMs: Math.round(performance.now() - start),
          cacheHits: result.timings.filter(row => row.cache).length, assets: assets.length,
          diskBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0),
          rgbaBytes: assets.reduce((sum, asset) => sum + asset.rgbaBytes, 0) }));
      }
      break;
    }
    case 'clean':
      if (flags.out) throw new Error('art:clean only removes the default generated output directory');
      await rm(OUTPUT, { recursive: true, force: true });
      break;
    default:
      throw new Error('Expected generate, atlas, validate, preview, publish-flutter, benchmark or clean');
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
