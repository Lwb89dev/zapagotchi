import { laneY } from './catalog.js';

const steps = 76;
const propWidths = {
  oasis: 53, log: 38, trellis: 33, oven: 35, chest: 30,
  carousel: 32, boat: 31, well: 32, planter: 25, booth: 24,
  kite: 14, balloon: 10, feather: 15, 'condor-feather': 17,
};
const landmarkWidths = {
  tree: 20, house: 60, chapel: 29, market: 39, roundabout: 48, lamp: 11, cypress: 12,
};
export const propRadius = item => (propWidths[item.kind] ?? 22) * item.size;
export const landmarkUnit = scale => Math.max(.78, scale);
export const propAnchor = (scene, prop) => ({
  x: prop.x, y: laneY(scene, prop.lane, prop.x), depth: prop.lane,
});
const distance = (a, b, ratio) => Math.hypot((a.x - b.x) * ratio, a.y - b.y);

export function navigation(scene, width, height, scale) {
  const ratio = width / height;
  const solids = [
    ...scene.props.map(prop => ({
      ...propAnchor(scene, prop),
      rx: (propRadius(prop) + 3) * scale / width,
      ry: (prop.kind === 'oasis' ? 22 : 15) * scale / height,
    })),
    ...[...scene.rear, ...scene.front].filter(item => landmarkWidths[item.name]).map(item => ({
      x: item.x, y: item.y,
      rx: landmarkWidths[item.name] * item.size * landmarkUnit(scale) / width,
      ry: 20 * item.size * landmarkUnit(scale) / height,
    })),
  ];
  function occupied(point) {
    return solids.some(({ x, y, rx, ry }) =>
      ((point.x - x) / rx) ** 2 + ((point.y - y) / ry) ** 2 < 1);
  }
  function clear(a, b) {
    for (let sample = 0; sample <= 12; sample++) {
      const t = sample / 12;
      if (occupied({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return false;
    }
    return true;
  }
  const rows = scene.lanes.map((lane, depth) => {
    const points = new Map();
    for (let n = 0; n <= steps; n++) {
      const x = n / steps;
      if (x < lane.left || x > lane.right) continue;
      const point = { x, y: laneY(scene, depth, x), depth, edges: [] };
      if (!occupied(point)) points.set(n, point);
    }
    return points;
  });
  const points = rows.flatMap(row => [...row.values()]);
  function connect(a, b) {
    if (!a || !b || !clear(a, b)) return;
    const cost = distance(a, b, ratio);
    a.edges.push({ point: b, cost });
    b.edges.push({ point: a, cost });
  }
  for (const row of rows) {
    for (const [column, point] of row) connect(point, row.get(column + 1));
  }
  for (const [depth, links] of scene.links.entries()) {
    for (const x of links) {
      const center = Math.round(x * steps);
      for (let offset = -1; offset <= 1; offset++) {
        connect(rows[depth].get(center + offset), rows[depth + 1].get(center + offset));
      }
    }
  }

  function nearest(from, within = points) {
    return within.reduce((best, point) =>
      !best || distance(from, point, ratio) < distance(from, best, ratio) ? point : best, null);
  }

  const spawn = nearest({ x: .51, y: scene.lanes[3].y }, [...rows[3].values()]);
  const reachable = new Set([spawn]);
  const queue = [spawn];
  for (let i = 0; i < queue.length; i++) {
    for (const { point } of queue[i].edges) {
      if (reachable.has(point)) continue;
      reachable.add(point);
      queue.push(point);
    }
  }
  const valid = points.filter(point => reachable.has(point));
  const seats = new Map();
  for (const prop of scene.props) {
    const origin = propAnchor(scene, prop);
    const minGap = propRadius(prop) * scale / width;
    const candidates = [...rows[prop.lane].values()].filter(point =>
      reachable.has(point) && Math.abs(point.x - origin.x) >= minGap);
    const left = nearest(origin, candidates.filter(point => point.x < origin.x));
    const right = nearest(origin, candidates.filter(point => point.x > origin.x));
    const adjacent = [left, right].filter(point => point &&
      distance(point, origin, ratio) < (propRadius(prop) + 24) * scale / height);
    seats.set(prop.id, adjacent);
  }

  function targetAt(point) {
    const found = nearest(point, valid);
    if (!found || occupied(point) || Math.abs(found.x - point.x) > .047 ||
        Math.abs(found.y - point.y) > .056) return null;
    return found;
  }

  /** Shortest route with the current edge's endpoints as safe starts. */
  function path(origin, targets, endpoints = []) {
    if (!targets.length) return null;
    const starts = endpoints.filter(point => reachable.has(point));
    if (!starts.length) {
      const near = nearest(origin, valid);
      if (!near || !clear(origin, near)) return null;
      starts.push(near);
    }
    const dest = new Set(targets);
    const distances = new Map(starts.map(point => [point, distance(origin, point, ratio)]));
    const previous = new Map();
    const unsettled = new Set(starts);
    while (unsettled.size) {
      let found = null;
      let low = Infinity;
      for (const candidate of unsettled) {
        const score = distances.get(candidate);
        if (score < low) { found = candidate; low = score; }
      }
      if (dest.has(found)) {
        const trail = [found];
        while (previous.has(trail[0])) trail.unshift(previous.get(trail[0]));
        return trail;
      }
      unsettled.delete(found);
      for (const { point, cost } of found.edges) {
        const next = low + cost;
        if (next >= (distances.get(point) ?? Infinity)) continue;
        distances.set(point, next);
        previous.set(point, found);
        unsettled.add(point);
      }
    }
    return null;
  }
  return { spawn, rows, valid, seats, targetAt, path, clear, occupied };
}
