export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = t => {
  const progress = clamp(t);
  return progress * progress * (3 - 2 * progress);
};

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ state >>> 15, state | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

const rgbCache = new Map();
function channels(color) {
  if (!rgbCache.has(color)) {
    const value = parseInt(color.slice(1), 16);
    rgbCache.set(color, [value >> 16, value >> 8 & 255, value & 255]);
  }
  return rgbCache.get(color);
}

export function blend(a, b, weight) {
  const left = channels(a), right = channels(b);
  const result = left.map((c, i) => Math.round(mix(c, right[i], weight)));
  return '#' + result.map(c => c.toString(16).padStart(2, '0')).join('');
}

export function polygon(ctx, points, fill, stroke, width = 1) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

export function stroke(ctx, points, ink, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function ellipse(ctx, x, y, rx, ry, ink, angle = 0) {
  if (rx <= 0 || ry <= 0) return;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
  ctx.fillStyle = ink;
  ctx.fill();
}

export function rect(ctx, x, y, w, h, ink) {
  ctx.fillStyle = ink;
  ctx.fillRect(x, y, w, h);
}

export function gradient(ctx, x, y, x2, y2, colors) {
  const result = ctx.createLinearGradient(x, y, x2, y2);
  colors.forEach((color, index) => result.addColorStop(index / (colors.length - 1), color));
  return result;
}

export function glow(ctx, x, y, r, center, middle) {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, center);
  g.addColorStop(.43, middle);
  g.addColorStop(1, 'transparent');
  ellipse(ctx, x, y, r, r, g);
}

export function pebble(ctx, x, y, w, h, colors, rand) {
  const top = -h * (.8 + rand() * .19);
  const point = -w * (.35 + rand() * .25);
  const silhouette = [[-w * .99, 0],[point, top * .68],[w * .19, top],
    [w * .75, top * .58],[w, -.1 * h],[w * .47, h * .23],[-w * .54,h * .18]]
    .map(([dx,dy]) => [x+dx,y+dy]);
  polygon(ctx, silhouette, colors[1], colors[0], Math.max(.35, h * .09));
  polygon(ctx, [silhouette[0],silhouette[1],silhouette[2],silhouette[3],
    [x + w * .21, y - h * .29],[x - w * .46, y - h * .24]], colors[2]);
  stroke(ctx, [silhouette[1],[x + w * .22,y + top * .87]], colors[3], Math.max(.45,h*.085));
}

export function leaf(ctx, x, y, len, width, angle, dark, light) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  polygon(ctx, [[0,0],[len*.28,-width],[len*.67,-width*.8],[len,0],
    [len*.52,width],[len*.24,width*.68]], dark);
  polygon(ctx, [[0,0],[len*.28,-width],[len*.67,-width*.8],[len,0],[len*.47,-.2]], light);
  ctx.restore();
}

/** Contact shadow fades out at the edge and remains tied to the support. */
export function shadow(ctx, x, y, w, h, opacity = .38) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(32,24,40,${opacity})`);
  g.addColorStop(.52, `rgba(32,24,40,${opacity * .52})`);
  g.addColorStop(1, 'rgba(32,24,40,0)');
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  ellipse(ctx, 0, 0, 1, 1, g);
  ctx.restore();
}
