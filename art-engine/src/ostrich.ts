import { pack, type Pose } from './atlas.ts';
import type { Job } from './compiler.ts';
import { clips, type Clip } from './ostrich_motion.ts';
import { renderOstrich, stages, type Stage } from './ostrich_rig.ts';
import { Raster, rgb, rgba, type Point } from './raster.ts';

export type ClipRange = { start: number; count: number; loop: boolean };
export const stageAtlasId = (stage: Stage, direction = 'east') => `ostrich.${stage}.rig.${direction}`;

function snowCap(source: Raster, center: Point, stage: Stage) {
  const cap = new Raster(source.width, source.height);
  const light = rgba(rgb('#f4edfd'));
  const shadow = rgba(rgb('#bebce2'));
  const radius = Math.max(2, Math.round(source.width * (stage === 'egg' ? .072 : .049)));
  const [cx, cy] = center;
  for (let x = cx - radius; x <= cx + radius; x++) {
    for (let y = Math.max(1, cy - radius * 3); y < cy + radius; y++) {
      if (source.get(x, y)[3] === 0 || source.get(x, y + 1)[3] === 0) continue;
      cap.put(x, y, shadow);
      cap.put(x, y - 1, light);
      if (Math.abs(x - cx) < radius * .8 && x % 5 !== 0) cap.put(x, y + 1, light);
      break;
    }
  }
  return cap;
}

export function ostrichJobs(options: {
  animation?: string; seed: number; size?: number;
  direction: 'east' | 'west'; stage?: string; atlasLimit: number;
}): Job[] {
  const stage = options.stage === 'adult' ? 'mature-ostrich' : options.stage;
  const selected = stages.filter(name => stage === undefined || name === stage);
  if (!selected.length) throw new Error(`Unknown procedural stage: ${stage}`);
  const entries = (Object.keys(clips) as Clip[]).filter(name =>
    !options.animation || name === options.animation);
  if (!entries.length) throw new Error(`Unknown ostrich animation: ${options.animation}`);
  const { direction, seed, atlasLimit, size = 192 } = options;
  const single = options.animation !== undefined;
  return selected.map(name => ({
    id: single ? `ostrich.${name}.${entries[0]}.${direction}` : stageAtlasId(name, direction),
    type: 'animation',
    seed,
    sources: ['src/ostrich.ts', 'src/ostrich_rig.ts', 'src/ostrich_motion.ts', 'src/atlas.ts'],
    config: { size, entries, stage: name, atlasLimit },
    backend: { rig: 'articulated-pixel-ostrich' },
    async render() {
      const poses: Pose[] = [];
      const snow: Pose[] = [];
      const ranges: Record<string, ClipRange> = {};
      for (const clip of entries) {
        const { frames, duration, loop } = clips[clip];
        ranges[clip] = { start: poses.length, count: frames, loop };
        for (let i = 0; i < frames; i++) {
          const t = i / (loop ? frames : frames - 1);
          const frame = renderOstrich(name, clip, t, size, direction === 'west');
          const bounds = frame.image.bounds();
          if (!bounds || bounds.x < 1 || bounds.y < 1 ||
              bounds.x + bounds.width >= size || bounds.y + bounds.height >= size) {
            throw new Error(`Framing margin at ${name}.${clip} frame ${i}: ${JSON.stringify(bounds)}`);
          }
          const durationMs = Math.round((i + 1) * duration / frames) - Math.round(i * duration / frames);
          poses.push({ ...frame, durationMs });
          if (clip === 'idle' && !single) {
            snow.push({ image: snowCap(frame.image, frame.crown, name), pivot: frame.pivot, durationMs });
          }
        }
      }
      const snowStart = poses.length;
      const atlas = pack([...poses, ...snow], atlasLimit);
      return { ...atlas, loop: single && clips[entries[0]].loop, metadata: single
        ? { stage: name, clip: entries[0], direction, size }
        : { stage: name, direction, size, clips: ranges, snowStart } };
    },
  }));
}
