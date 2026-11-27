import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { pack, type Pose } from './atlas.ts';
import { OUTPUT, outputPath, ROOT, type Job } from './compiler.ts';
import { Raster, rgb, rgba, type Point } from './raster.ts';

const execute = promisify(execFile);
const script = 'blender/render_character.py';
const definition = 'config/ostrich-adult.json';
type Clip = { frames: number; durationMs: number; loop: boolean; markers: Record<string, string[]>;
  priority: number };
type Settings = { version: number; size: number; featherDensity: number; animations: Record<string, Clip> };

async function blender(python?: string) {
  try {
    if (python) {
      const { stdout } = await execute(python, ['-c', 'import bpy; print(bpy.app.version_string)']);
      return { command: python, args: [resolve(ROOT, script)], version: stdout.trim() };
    }
    const command = process.env.BLENDER ?? 'blender';
    const { stdout } = await execute(command, ['--version']);
    return { command, args: ['--background', '--factory-startup', '--python-exit-code', '1',
      '--python', resolve(ROOT, script), '--'], version: stdout.split('\n')[0].trim().replace(/^Blender /, '') };
  } catch (cause) {
    throw new Error('Blender is required for character assets. Set BLENDER or ZAE_BPY_PYTHON.', { cause });
  }
}

const BLOCK_LEVELS = [0, 18, 34, 49, 63, 76, 89, 101, 113, 124, 135, 145, 155, 164, 173,
  182, 190, 198, 206, 214, 221, 228, 235, 242, 249, 255];
const quantize = Uint8Array.from({ length: 256 }, (_, value) => BLOCK_LEVELS.reduce(
  (best, candidate) => Math.abs(candidate - value) < Math.abs(best - value) ? candidate : best, 0));

async function pixelFrame(path: string, size: number) {
  const source = await Raster.decode(path);
  if (source.width !== 2 * size || source.height !== source.width) {
    throw new Error('Unexpected Blender render dimensions');
  }
  const image = new Raster(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pixels = [source.get(2 * x, 2 * y), source.get(2 * x + 1, 2 * y),
        source.get(2 * x, 2 * y + 1), source.get(2 * x + 1, 2 * y + 1)];
      const alpha = pixels.reduce((sum, pixel) => sum + pixel[3], 0);
      if (alpha <= 378) continue;
      const color = [0, 1, 2].map(channel =>
        quantize[Math.round(pixels.reduce((sum, pixel) => sum + pixel[channel] * pixel[3], 0) / alpha)]);
      image.put(x, y, [color[0], color[1], color[2], 255]);
    }
  }
  const bounds = image.bounds();
  if (!bounds || bounds.x < 1 || bounds.y < 1 || bounds.x + bounds.width >= size ||
      bounds.y + bounds.height >= size) {
    throw new Error(`Missing framing margin: ${path} ${JSON.stringify(bounds)}`);
  }
  return image;
}

export async function characterJobs(options: {
  animation?: string; seed: number; size?: number; direction: 'east' | 'west';
  device: string; stage?: string; atlasLimit: number; root?: string;
}): Promise<Job[]> {
  if (options.stage && !['adult', 'mature-ostrich'].includes(options.stage)) {
    throw new Error(`Unknown procedural stage: ${options.stage}`);
  }
  const settings: Settings = JSON.parse(await readFile(resolve(ROOT, definition), 'utf8'));
  const size = options.size ?? settings.size;
  const entries = Object.entries(settings.animations).filter(([name]) =>
    !options.animation || options.animation === name);
  if (!entries.length) throw new Error(`Unknown adult animation: ${options.animation}`);
  const backend = await blender(process.env.ZAE_BPY_PYTHON);
  const jobs = entries.map(([name, clip]): Job => {
    const { seed, device, direction, atlasLimit } = options;
    const root = options.root ?? OUTPUT;
    return {
      id: `ostrich.adult.${name}.${direction}`, type: 'animation', seed,
      sources: [script, definition, 'src/character.ts', 'src/atlas.ts'],
      config: { version: settings.version, size, clip, atlasLimit, featherDensity: settings.featherDensity },
      backend: { blender: backend.version, scene: 'cycles-orthographic', device },
      async render() {
        const cache = join(root, 'render-work');
        await mkdir(cache, { recursive: true });
        const frames = await mkdtemp(join(cache, 'ostrich-'));
        try {
          await execute(backend.command, [...backend.args, '--output', frames, '--animation', name,
            '--frames', String(clip.frames), '--size', String(size), '--seed', String(seed),
            '--device', device, '--direction', direction, '--feather-density', String(settings.featherDensity)],
          { maxBuffer: 12 * 1024 * 1024 });
          const metadata: { pivot: Point; frames: number } = JSON.parse(await readFile(join(frames, 'render.json'), 'utf8'));
          if (metadata.frames !== clip.frames) throw new Error(`Render is incomplete: ${name}`);
          const poses: Pose[] = [];
          for (let index = 0; index < clip.frames; index++) {
            poses.push({ image: await pixelFrame(join(frames, String(index).padStart(3, '0') + '.png'), size),
              pivot: metadata.pivot,
              durationMs: Math.round((index + 1) * clip.durationMs / clip.frames) -
                Math.round(index * clip.durationMs / clip.frames), events: clip.markers[String(index)] ?? [] });
          }
          return { ...pack(poses, atlasLimit), loop: clip.loop,
            metadata: { clip: name, direction, stage: 'adult', size, priority: clip.priority } };
        } catch (error) {
          const info = error as Error & { stderr?: string };
          throw new Error(info.stderr || info.message, { cause: error });
        } finally {
          await rm(frames, { recursive: true, force: true });
        }
      },
    };
  });
  const idle = jobs.find(job => job.id === `ostrich.adult.idle.${options.direction}`);
  if (idle) {
    jobs.push({
      id: `effect.ostrich.adult.snow.${options.direction}`, type: 'effect',
      seed: options.seed, sources: ['src/character.ts'], dependsOn: [idle.id],
      async render(dependencies) {
        const asset = dependencies.get(idle.id)!;
        const atlas = await Raster.decode(outputPath(options.root ?? OUTPUT, asset.path));
        const frame = asset.frames![0].rect;
        const image = new Raster(frame.width, frame.height);
        const bottom = Math.round(frame.height * .095);
        const middle = Math.floor(frame.width / 2);
        const from = options.direction === 'east' ? middle : 1;
        const to = options.direction === 'east' ? frame.width - 1 : middle;
        for (let x = from; x < to; x++) {
          for (let y = 0; y < bottom; y++) {
            if (atlas.get(frame.x + x, frame.y + y)[3] !== 255 ||
                atlas.get(frame.x + x - 1, frame.y + y)[3] !== 255) continue;
            image.put(x, y, rgba(rgb(x % 4 === 0 ? '#c4cae0' : '#efdff1')));
            if (x % 4 !== 0 && atlas.get(frame.x + x, frame.y + y + 1)[3] === 255) {
              image.put(x, y + 1, rgba(rgb('#b699c5'), 225));
            }
            break;
          }
        }
        return { image, metadata: { frame: 0, clip: idle.id } };
      },
    });
  }
  return jobs;
}
