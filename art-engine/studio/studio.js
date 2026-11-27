const control = (id) => document.getElementById(id);
const input = control('asset');
const left = control('compiled');
const right = control('reference');
const images = new Map();
let manifest;
let asset;
let reference;
let active = false;
let cursor = 0;
let elapsed = 0;
let previous = 0;
let revision = 0;
let compiled;

function readImage(url) {
  if (!images.has(url)) {
    images.set(url, new Promise((resolve, reject) => {
      const bitmap = new Image();
      bitmap.onload = () => resolve(bitmap);
      bitmap.onerror = () => reject(new Error('Could not open ' + url));
      bitmap.src = url;
    }));
  }
  return images.get(url);
}

function render() {
  if (!compiled) return;
  const frame = asset.frames?.[cursor];
  const zoom = Number(control('zoom').value);
  const w = frame?.originalWidth ?? asset.width;
  const h = frame?.originalHeight ?? asset.height;
  left.width = w;
  left.height = h;
  left.style.width = w * zoom + 'px';
  left.style.height = h * zoom + 'px';
  const canvas = left.getContext('2d');
  canvas.imageSmoothingEnabled = false;
  if (frame) {
    const rect = frame.rect;
    canvas.drawImage(compiled, rect.x, rect.y, rect.width, rect.height,
      frame.offset[0], frame.offset[1], rect.width, rect.height);
    if (control('guides').checked) {
      canvas.strokeStyle = '#6ff3ce';
      canvas.strokeRect(...frame.offset, rect.width, rect.height);
      canvas.fillStyle = '#ffda88';
      canvas.fillRect(frame.pivot[0] - 4, frame.pivot[1], 9, 1);
      canvas.fillRect(frame.pivot[0], frame.pivot[1] - 4, 1, 9);
    }
  } else {
    canvas.drawImage(compiled, 0, 0);
    if (asset.id === 'habitat.forest.backdrop') {
      for (const entry of manifest.assets) {
        const cached = scene.get(entry.id);
        if (!cached) continue;
        if (entry.id === 'habitat.forest.terrain' && control('terrain').checked) canvas.drawImage(cached, 0, 0);
        if (entry.type === 'prop' && control('props').checked) {
          const cover = h * 1586 / 992;
          const x = (w - cover) / 2;
          const [l, t, width, height] = entry.metadata.overlayRect;
          canvas.drawImage(cached, x + l * cover, t * h, width * cover, height * h);
          if (control('layout').checked) {
            const [left, top, right, bottom] = entry.metadata.hitBounds;
            const [anchorX, anchorY] = entry.metadata.anchor;
            canvas.strokeStyle = '#6ff3ce';
            canvas.strokeRect(x + left * cover, top * h, (right - left) * cover, (bottom - top) * h);
            canvas.fillStyle = '#ffda88';
            canvas.fillRect(x + anchorX * cover - 2, anchorY * h - 2, 5, 5);
          }
        }
      }
    }
  }
  if (!reference) return;
  right.width = w;
  right.height = h;
  right.style.width = w * zoom + 'px';
  right.style.height = h * zoom + 'px';
  const referenceCanvas = right.getContext('2d');
  referenceCanvas.imageSmoothingEnabled = false;
  if (frame) {
    referenceCanvas.drawImage(reference, 0, 0,
      reference.naturalWidth / 4, reference.naturalHeight / 4, 0, 0, w, h);
  } else {
    const ratio = Math.min(w / reference.naturalWidth, h / reference.naturalHeight);
    const width = reference.naturalWidth * ratio;
    const height = reference.naturalHeight * ratio;
    referenceCanvas.drawImage(reference, (w - width) / 2, (h - height) / 2, width, height);
  }
  canvas.globalAlpha = Number(control('overlay').value);
  canvas.drawImage(right, 0, 0);
  canvas.globalAlpha = 1;
}

function playing(value) {
  active = value;
  control('play').textContent = value ? 'Pause' : 'Play';
}

const scene = new Map();
async function select() {
  const request = ++revision;
  playing(false);
  cursor = 0; elapsed = 0;
  asset = manifest.assets.find(entry => entry.id === input.value);
  compiled = null;
  reference = null;
  control('status').textContent = '';
  const current = asset;
  const forest = current.id === 'habitat.forest.backdrop';
  const comparison = current.type === 'animation'
    ? (current.metadata?.stage && current.metadata.stage !== 'adult'
      ? 'character-' + current.metadata.stage : 'character')
    : current.type === 'habitat' ? 'forest' : current.type === 'prop' ? 'props' : null;
  const [art, original] = await Promise.all([
    readImage('/' + current.path), comparison ? readImage('/reference/' + comparison) : null,
    forest ? Promise.all(manifest.assets.filter(entry =>
      entry.id === 'habitat.forest.terrain' || entry.type === 'prop').map(async entry => {
      scene.set(entry.id, await readImage('/' + entry.path));
    })) : null,
  ]);
  if (request !== revision) return;
  compiled = art;
  reference = original;
  control('reference-view').hidden = !reference;
  control('overlay').disabled = !reference;
  control('frame-controls').hidden = !asset.frames;
  control('scene-controls').hidden = !forest;
  control('frame').max = (asset.frames?.length ?? 1) - 1;
  control('frame').value = '0';
  control('loop').checked = !!asset.loop;
  control('info').textContent = JSON.stringify({ ...asset, frames: asset.frames?.length }, null, 2);
  render();
}

function tick(timestamp) {
  const delta = previous ? Math.min(100, timestamp - previous) : 0;
  previous = timestamp;
  if (active && asset.frames) {
    elapsed += delta * Number(control('speed').value);
    let changed = false;
    while (active && elapsed >= asset.frames[cursor].durationMs) {
      elapsed -= asset.frames[cursor].durationMs;
      if (cursor + 1 < asset.frames.length) cursor++;
      else if (control('loop').checked) cursor = 0;
      else playing(false);
      changed = true;
    }
    if (changed) {
      control('frame').value = String(cursor);
      render();
    }
  }
  requestAnimationFrame(tick);
}
function report(error) { control('status').textContent = error.message; }
input.onchange = () => select().catch(report);
control('play').onclick = () => playing(!active);
control('frame').oninput = () => {
  cursor = Number(control('frame').value); elapsed = 0; render();
};
for (const id of ['zoom', 'overlay', 'guides', 'terrain', 'props', 'layout']) control(id).oninput = render;

try {
  manifest = await fetch('/manifest.json').then(response => response.json());
  for (const entry of manifest.assets) input.add(new Option(entry.id, entry.id));
  input.value = manifest.assets.find(entry => entry.id === 'habitat.forest.backdrop')?.id ??
    manifest.assets.find(entry => entry.type === 'animation')?.id ?? manifest.assets[0].id;
  await select();
  requestAnimationFrame(tick);
} catch (error) { report(error); }
