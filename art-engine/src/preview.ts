import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { atomicWrite, loadManifest, outputPath, ROOT, type Asset } from './compiler.ts';
import { Raster, rgb, rgba } from './raster.ts';
import type { Frame } from './atlas.ts';
import type { ClipRange } from './ostrich.ts';
import { stages } from './ostrich_rig.ts';

const references = {
  character: '../assets/32bit/sprites/sheets/zapagotchi-mature-ostrich.png',
  forest: '../assets/32bit/habitats/hd2d/forest/noon.png',
  props: '../assets/32bit/objects/forest.png',
};
const colors = [rgb('#241d31'), rgb('#2a2238')];
const characterReferences = new Map(stages.map(stage => [`character-${stage}`,
  `../assets/32bit/sprites/sheets/zapagotchi-${stage}.png`]));

function previewAssets(assets: Asset[]): Asset[] {
  return assets.flatMap(asset => {
    if (!asset.metadata?.clips) return [asset];
    const { clips, snowStart, ...metadata } = asset.metadata;
    return Object.entries(clips as Record<string, ClipRange>).map(([clip, range]) => ({
      ...asset, id: asset.id.replace('.rig.', `.${clip}.`), loop: range.loop,
      frames: asset.frames!.slice(range.start, range.start + range.count),
      metadata: { ...metadata, clip },
    }));
  });
}

function dark(width: number, height: number) {
  const canvas = new Raster(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      canvas.put(x, y, rgba(colors[(Math.floor(x / 12) + Math.floor(y / 12)) % 2]));
    }
  }
  return canvas;
}

function pose(image: Raster, frame: Frame) {
  const output = dark(frame.originalWidth, frame.originalHeight);
  const rect = frame.rect;
  for (let y = 0; y < rect.height; y++) {
    for (let x = 0; x < rect.width; x++) {
      output.put(frame.offset[0] + x, frame.offset[1] + y, image.get(rect.x + x, rect.y + y));
    }
  }
  return output;
}

function fit(image: Raster, size: number) {
  const ratio = Math.min(size / image.width, size / image.height);
  return image.resize(Math.max(1, Math.round(image.width * ratio)), Math.max(1, Math.round(image.height * ratio)));
}

function tile(canvas: Raster, image: Raster, column: number, row: number, size: number) {
  const fitted = fit(image, size - 8);
  canvas.blit(fitted, column * size + Math.round((size - fitted.width) / 2),
    row * size + Math.round((size - fitted.height) / 2));
}

export async function review(root: string) {
  const { assets } = await loadManifest(root);
  const out = join(root, 'review');
  await mkdir(out, { recursive: true });
  const load = async (asset: Asset) => Raster.decode(outputPath(root, asset.path));
  const byId = new Map(assets.map(asset => [asset.id, asset]));

  const maps = assets.filter(asset => asset.type === 'material' && asset.id.endsWith('.color'));
  if (maps.length) {
    const sheet = dark(4 * 128, Math.ceil(maps.length / 4) * 128);
    for (const [index, asset] of maps.entries()) {
      tile(sheet, await load(asset), index % 4, Math.floor(index / 4), 128);
    }
    await atomicWrite(join(out, 'materials-contact-sheet.png'), await sheet.encode('png'));
  }

  const backdrop = byId.get('habitat.forest.backdrop');
  if (backdrop) {
    const body = await load(backdrop);
    const terrain = byId.get('habitat.forest.terrain');
    if (terrain) body.blit(await load(terrain), 0, 0);
    const scene = dark(960, 480);
    tile(scene, await Raster.decode(join(ROOT, references.forest)), 0, 0, 480);
    tile(scene, body, 1, 0, 480);
    await atomicWrite(join(out, 'forest-comparison.png'), await scene.encode('png'));
  }
  const props = assets.filter(asset => asset.type === 'prop');
  if (props.length) {
    const sheet = dark(props.length * 192, 384);
    tile(sheet, await Raster.decode(join(ROOT, references.props)), 0, 0, 192);
    for (const [index, asset] of props.entries()) tile(sheet, await load(asset), index, 1, 192);
    await atomicWrite(join(out, 'props-contact-sheet.png'), await sheet.encode('png'));
  }

  const clips = previewAssets(assets).filter(asset => asset.type === 'animation');
  for (const clip of clips) {
    const atlas = await load(clip);
    const frames = clip.frames!.map(frame => pose(atlas, frame));
    const size = frames[0].width;
    const height = frames[0].height;
    const columns = Math.min(6, frames.length);
    const strip = dark(columns * size, Math.ceil(frames.length / columns) * height);
    for (const [index, frame] of frames.entries()) {
      strip.blit(frame, index % columns * size, Math.floor(index / columns) * height);
    }
    await atomicWrite(join(out, clip.id + '.png'), await strip.encode('png'));
    const raw = Buffer.concat(frames.map(frame => Buffer.from(frame.bytes)));
    const gif = await sharp(raw, { raw: { width: size, height: height * frames.length,
      channels: 4, pageHeight: height } })
      .gif({ delay: clip.frames!.map(frame => frame.durationMs), loop: 0, effort: 3 }).toBuffer();
    await atomicWrite(join(out, clip.id + '.gif'), gif);
  }
  const idle = clips.find(asset => asset.id === 'ostrich.mature-ostrich.idle.east' ||
    asset.id === 'ostrich.adult.idle.east');
  if (idle) {
    const [first] = idle.frames!;
    const sheet = dark(640, 320);
    const ref = await sharp(join(ROOT, references.character)).extract({
      left: 0, top: 0, width: 315, height: 315 }).png().toBuffer();
    tile(sheet, await Raster.decode(ref), 0, 0, 320);
    tile(sheet, pose(await load(idle), first), 1, 0, 320);
    await atomicWrite(join(out, 'character-comparison.png'), await sheet.encode('png'));
  }
  return out;
}

export async function studio(root: string, port: number) {
  await loadManifest(root);
  const staticFiles: Record<string, string> = {
    '/': 'index.html', '/studio.js': 'studio.js', '/studio.css': 'studio.css',
  };
  const server = createServer(async (request, response) => {
    if (request.method !== 'GET') {
      response.writeHead(405).end();
      return;
    }
    const route = new URL(request.url ?? '/', 'http://localhost').pathname;
    let content: Buffer;
    let mime: string;
    try {
      if (route in staticFiles) {
        const file = staticFiles[route];
        content = await readFile(join(ROOT, 'studio', file));
        mime = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html';
      } else if (route === '/manifest.json') {
        const manifest = await loadManifest(root);
        content = Buffer.from(JSON.stringify({ ...manifest, assets: previewAssets(manifest.assets) }));
        mime = 'application/json';
      } else if (route.startsWith('/assets/')) {
        const manifest = await loadManifest(root);
        const asset = manifest.assets.find(entry => '/' + entry.path === route);
        if (!asset) throw new Error('Unknown asset');
        content = await readFile(outputPath(root, asset.path));
        mime = asset.format === 'png' ? 'image/png' : 'image/webp';
      } else if (route.startsWith('/reference/')) {
        const name = route.slice('/reference/'.length);
        const path = characterReferences.get(name) ?? (Object.hasOwn(references, name)
          ? references[name as keyof typeof references] : undefined);
        if (!path) throw new Error('Unknown reference');
        content = await readFile(join(ROOT, path));
        mime = 'image/png';
      } else {
        throw new Error('Unknown route');
      }
      response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" }).end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Zapagotchi Art Studio → http://127.0.0.1:${port}`);
  });
}
