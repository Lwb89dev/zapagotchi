import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import sharp from 'sharp';
import type { Frame } from './atlas.ts';
import { Raster, type ExportFormat } from './raster.ts';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const OUTPUT = join(ROOT, 'output');
export const ENGINE_VERSION = '0.1.0';
export const SCHEMA_VERSION = 1;
const COMMON_SOURCES = ['src/compiler.ts', 'src/raster.ts', 'package-lock.json'];

export type Draft = {
  image: Raster;
  frames?: Frame[];
  loop?: boolean;
  occupancy?: number;
  metadata?: Record<string, unknown>;
};
export type AssetType = 'material' | 'animation' | 'habitat' | 'prop' | 'effect';
export type Asset = {
  id: string; type: AssetType; path: string; format: ExportFormat;
  width: number; height: number; bytes: number; rgbaBytes: number;
  sourceHash: string; contentHash: string;
  dependencies: string[]; backend: Record<string, unknown>; seed: number;
  frames?: Frame[]; loop?: boolean; occupancy?: number; metadata?: Record<string, unknown>;
};
export type Manifest = {
  schemaVersion: number; engineVersion: string; assets: Asset[];
};
export type Job = {
  id: string;
  type: AssetType;
  sources: string[];
  dependsOn?: string[];
  backend?: Record<string, unknown>;
  config?: unknown;
  format?: ExportFormat;
  seed: number;
  render: (dependencies: ReadonlyMap<string, Asset>) => Promise<Draft>;
};

export const sha256 = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

export async function atomicWrite(path: string, content: string | Uint8Array) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, content);
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

export function outputPath(root: string, path: string) {
  const candidate = resolve(root, path);
  if (!candidate.startsWith(resolve(root) + sep)) throw new Error(`Invalid output path: ${path}`);
  return candidate;
}

export async function loadManifest(root: string): Promise<Manifest> {
  const value: Manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
  if (value.schemaVersion !== SCHEMA_VERSION || !Array.isArray(value.assets)) {
    throw new Error('Incompatible ZAE manifest');
  }
  return value;
}

export async function compile(jobs: readonly Job[], root = OUTPUT,
    options: { reuse?: boolean; publish?: boolean } = {}) {
  const byId = new Map(jobs.map(job => [job.id, job]));
  const built = new Map<string, Asset>();
  const active = new Set<string>();
  const timings: { id: string; cache: boolean; elapsedMs: number; bytes: number }[] = [];
  if (byId.size !== jobs.length) throw new Error('Duplicate job identifier');

  async function build(id: string): Promise<Asset> {
    if (built.has(id)) return built.get(id)!;
    if (active.has(id)) throw new Error(`Dependency cycle at ${id}`);
    const job = byId.get(id);
    if (!job || !/^[a-z0-9][a-z0-9.-]*$/.test(id)) throw new Error(`Unknown recipe ${id}`);
    active.add(id);
    const dependencies = new Map<string, Asset>();
    for (const dependency of job.dependsOn ?? []) {
      dependencies.set(dependency, await build(dependency));
    }

    const start = performance.now();
    const sources = [...new Set([...COMMON_SOURCES, ...job.sources])].sort();
    const hashes = await Promise.all(sources.map(async source =>
      [source, sha256(await readFile(resolve(ROOT, source)))]));
    const backend = { ...job.backend, node: process.versions.node, os: process.platform,
      arch: process.arch, codecs: sharp.versions };
    const format = job.format ?? 'webp';
    const sourceHash = sha256(JSON.stringify({ version: ENGINE_VERSION,
      schema: SCHEMA_VERSION, type: job.type, id, backend, hashes, format,
      seed: job.seed, config: job.config, dependencies: [...dependencies]
        .map(([key, asset]) => [key, asset.sourceHash, asset.contentHash]) }));
    const cacheFile = join(root, 'cache', sourceHash + '.json');

    let asset: Asset | undefined;
    if (options.reuse !== false) {
      try {
        const entry: Asset = JSON.parse(await readFile(cacheFile, 'utf8'));
        const file = await readFile(outputPath(root, entry.path));
        if (entry.sourceHash === sourceHash && entry.id === id &&
            file.length === entry.bytes && sha256(file) === entry.contentHash) asset = entry;
      } catch (error) {
        if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
    const cache = asset !== undefined;
    if (!asset) {
      const draft = await job.render(dependencies);
      if (!draft.image.bounds()) throw new Error(`Empty output for ${id}`);
      const bytes = await draft.image.encode(format);
      const contentHash = sha256(bytes);
      const path = `assets/${id}.${contentHash.slice(0, 16)}.${format === 'png' ? 'png' : 'webp'}`;
      asset = { id, type: job.type, path, format, width: draft.image.width, height: draft.image.height,
        bytes: bytes.length, rgbaBytes: draft.image.bytes.length,
        sourceHash, contentHash, dependencies: [...sources, ...dependencies.keys()],
        seed: job.seed, backend, frames: draft.frames, loop: draft.loop,
        occupancy: draft.occupancy, metadata: draft.metadata };
      await atomicWrite(outputPath(root, path), bytes);
      await atomicWrite(cacheFile, json(asset));
    }
    timings.push({ id, cache, elapsedMs: Math.round(performance.now() - start), bytes: asset.bytes });
    built.set(id, asset);
    active.delete(id);
    return asset;
  }

  for (const job of jobs) await build(job.id);
  if (options.publish !== false) {
    const manifest: Manifest = { schemaVersion: SCHEMA_VERSION, engineVersion: ENGINE_VERSION,
      assets: [...built.values()].sort((a, b) => a.id.localeCompare(b.id, 'en')) };
    await atomicWrite(join(root, 'manifest.json'), json(manifest));
  }
  return { built, timings };
}

export async function validate(root = OUTPUT): Promise<Manifest> {
  const manifest = await loadManifest(root);
  if (manifest.engineVersion !== ENGINE_VERSION || manifest.assets.length === 0) {
    throw new Error('Manifest version or asset list invalid');
  }
  const ids = new Set<string>();
  for (const asset of manifest.assets) {
    if (!asset || ids.has(asset.id) || !/^[a-z0-9][a-z0-9.-]*$/.test(asset.id) ||
        !/^[a-f0-9]{64}$/.test(asset.sourceHash)) throw new Error('Invalid asset ID or source hash');
    ids.add(asset.id);
    const bytes = await readFile(outputPath(root, asset.path));
    const metadata = await sharp(bytes).metadata();
    if (asset.bytes !== bytes.length || sha256(bytes) !== asset.contentHash ||
        metadata.width !== asset.width || metadata.height !== asset.height ||
        asset.rgbaBytes !== asset.width * asset.height * 4 || !(await Raster.decode(bytes)).bounds()) {
      throw new Error(`Invalid asset content: ${asset.id}`);
    }
    if (asset.type === 'animation' && (!asset.frames?.length || !metadata.hasAlpha ||
        typeof asset.loop !== 'boolean')) throw new Error(`Invalid animation: ${asset.id}`);
    for (const frame of asset.frames ?? []) {
      const { x, y, width, height } = frame.rect;
      const [offsetX, offsetY] = frame.offset;
      const [pivotX, pivotY] = frame.pivot;
      if (![x, y, width, height, offsetX, offsetY, frame.originalWidth, frame.originalHeight]
          .every(Number.isInteger) || x < 0 || y < 0 || width < 1 || height < 1 ||
          x + width > asset.width || y + height > asset.height ||
          offsetX < 0 || offsetY < 0 || offsetX + width > frame.originalWidth ||
          offsetY + height > frame.originalHeight || !Number.isFinite(pivotX) ||
          !Number.isFinite(pivotY) || pivotX < 0 || pivotY < 0 ||
          pivotX > frame.originalWidth || pivotY > frame.originalHeight ||
          !Number.isInteger(frame.durationMs) || frame.durationMs <= 0 ||
          !frame.events.every(event => typeof event === 'string')) {
        throw new Error(`Invalid atlas frame: ${asset.id}`);
      }
    }
  }
  return manifest;
}
