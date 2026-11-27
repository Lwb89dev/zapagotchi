import { articulate, type Clip } from './ostrich_motion.ts';
import { clamp, curve, mix, Raster, rgb, rgba, type Pixel, type Point } from './raster.ts';

export const stages = [
  'egg', 'shell-chick', 'chick', 'pullet', 'young-ostrich', 'mature-ostrich', 'bitcoin-ostrich',
] as const;
export type Stage = typeof stages[number];

const space = 192;
export const footPivot: Point = [88, 160];
const colors = (...values: string[]) => values.map(value => rgba(rgb(value)));

const violet = colors('30134e', '4e2279', '6830a1', '833cc1', 'a15bdd', 'bf7af0', 'e3adff');
const plum = colors('251438', '382050', '4e2975', '663396', '8745b6', 'a861d0', 'c68ce6');
const mauve = colors('482857', '6d387f', '8c50ab', 'b479cd', 'cca0e3', 'e2bdec', 'f5daf3');
const cream = colors('58375d', '976589', 'c48ca0', 'e5b3b7', 'f4cdbe', 'ffe1c6', 'fff3df');
const gold = colors('572346', '8d3746', 'ba4831', 'e56a20', 'fe9631', 'ffc363', 'ffed9a');
const goldLeaf = colors('5d253f', '93513c', 'b9702c', 'e59531', 'ffc94e', 'ffe884', 'fff3bf');
const ink = colors('150d27', '21152e', '302043', '41304e', '5a4669', '7d7190', 'ac9fb3');

type Profile = {
  body: Point; belly: Point; head: Point; cheek: Point; neck: Point;
  tail: number; wing: number; crest: number; eye: number;
  leg: number; pose: number; creamCrest: boolean; creamFace: boolean;
};

const birds: Record<Exclude<Stage, 'egg'>, Profile> = {
  'shell-chick': {
    body: [83, 125], belly: [24, 22], head: [102, 88], cheek: [21, 20], neck: [11, 8],
    tail: .52, wing: .70, crest: .25, eye: 1.04, leg: .71, pose: .43, creamCrest: false, creamFace: false,
  },
  chick: {
    body: [81, 122], belly: [23, 21], head: [101, 79], cheek: [21, 19], neck: [9, 7],
    tail: .60, wing: .78, crest: .81, eye: 1.03, leg: .70, pose: .57, creamCrest: true, creamFace: true,
  },
  pullet: {
    body: [81, 119], belly: [26, 21], head: [107, 70], cheek: [18, 18], neck: [10, 7.1],
    tail: .73, wing: .88, crest: .75, eye: .94, leg: .80, pose: .73, creamCrest: false, creamFace: false,
  },
  'young-ostrich': {
    body: [79, 113], belly: [30, 24], head: [109, 62], cheek: [19, 18], neck: [10, 7],
    tail: .88, wing: 1, crest: .99, eye: 1.01, leg: .94, pose: .87, creamCrest: true, creamFace: false,
  },
  'mature-ostrich': {
    body: [78, 108], belly: [32, 23], head: [111, 43], cheek: [16, 15], neck: [11, 6.7],
    tail: 1, wing: 1.02, crest: .78, eye: .89, leg: 1, pose: 1, creamCrest: false, creamFace: false,
  },
  'bitcoin-ostrich': {
    body: [78, 110], belly: [33, 23], head: [110, 45], cheek: [16, 14], neck: [10, 6.2],
    tail: 1.14, wing: 1.04, crest: 1.10, eye: .84, leg: 1, pose: .94, creamCrest: false, creamFace: false,
  },
};

type Ramp = readonly Pixel[];
const add = ([a, b]: Point, [c, d]: Point): Point => [a + c, b + d];
const sub = ([a, b]: Point, [c, d]: Point): Point => [a - c, b - d];
const mul = ([x, y]: Point, size: number): Point => [x * size, y * size];
const lerp = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const rotate = ([x, y]: Point, theta: number): Point =>
  [x * Math.cos(theta) - y * Math.sin(theta), x * Math.sin(theta) + y * Math.cos(theta)];
const local = (pivot: Point, x: number, y: number, theta = 0) => add(pivot, rotate([x, y], theta));
const tone = (ramp: Ramp, light: number) => ramp[Math.round(clamp(light) * (ramp.length - 1))];
const fleck = (x: number, y: number) =>
  Math.sin(x * .57 + y * .28) * Math.cos(y * .72 - x * .13);

function ellipse(image: Raster, center: Point, radii: Point, ramp: Ramp, angle = 0, shade = 0) {
  const [cx, cy] = center;
  const [rx, ry] = radii;
  const extent = Math.max(rx, ry);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let y = Math.floor(cy - extent); y < cy + extent; y++) {
    for (let x = Math.floor(cx - extent); x < cx + extent; x++) {
      const dx = x + .5 - cx;
      const dy = y + .5 - cy;
      const u = (dx * cos + dy * sin) / rx;
      const v = (dy * cos - dx * sin) / ry;
      const depth = 1 - u * u - v * v;
      if (depth < 0) continue;
      const light = .35 + Math.sqrt(depth) * .40 - u * .13 - v * .26 + shade;
      const grain = .044 * fleck(u * rx, v * ry);
      image.put(x, y, tone(ramp, light + grain - (depth < .125 ? .27 : 0)));
    }
  }
}

function feather(image: Raster, root: Point, tip: Point, width: number, ramp: Ramp, bend = .11, shade = 0) {
  const [vx, vy] = sub(tip, root);
  const length = Math.hypot(vx, vy);
  const axis: Point = [vx / length, vy / length];
  const across: Point = [-axis[1], axis[0]];
  const side = (t: number, w: number) => add(lerp(root, tip, t),
    mul(across, width * (w + bend * Math.sin(Math.PI * t))));
  const edge = [
    root, side(.13, -.48), side(.29, -.78), side(.43, -.95), side(.60, -.91),
    side(.75, -.70), side(.88, -.44), side(.96, -.21), tip, side(.97, .13),
    side(.90, .31), side(.78, .53), side(.68, .47), side(.54, .79),
    side(.38, .83), side(.22, .68), side(.10, .41),
  ];
  image.polygon(edge, (x, y) => {
    const [dx, dy] = sub([x + .5, y + .5], root);
    const t = (dx * axis[0] + dy * axis[1]) / length;
    const w = (dx * across[0] + dy * across[1]) / width - bend * Math.sin(t * Math.PI);
    const ridge = Math.max(0, 1 - Math.abs(w + .24) * .85);
    const barbs = Math.sin(t * length * .61 - Math.abs(w) * 3.9) * .075;
    const outer = Math.abs(w) > .70 ? .19 : 0;
    return tone(ramp, .22 + t * .35 + ridge * .27 + shade + barbs - outer);
  });
}

function tube(image: Raster, joints: Point[], radii: Point, ramp: Ramp) {
  const center = curve(joints, 9);
  const sides = center.map((at, index) => {
    const [dx, dy] = sub(center[Math.min(index + 1, center.length - 1)], center[Math.max(index - 1, 0)]);
    const length = Math.hypot(dx, dy);
    const n = mul([-dy / length, dx / length], mix(radii[0], radii[1], index / (center.length - 1)));
    return [add(at, n), sub(at, n)];
  });
  // Nested bands give the long neck a continuous edge and a lit side even
  // while the joints bend. They are evaluated in the skin's local space.
  for (const [lo, hi, light] of [[0, 1, .14], [.06, .93, .44], [.12, .67, .64], [.17, .40, .76]]) {
    image.polygon([
      ...sides.map(([a, b]) => lerp(a, b, lo)),
      ...sides.map(([a, b]) => lerp(a, b, hi)).reverse(),
    ], tone(ramp, light));
  }
}

function leg(image: Raster, hip: Point, foot: Point, size: number, far: boolean, cuff: boolean) {
  const delta = sub(foot, hip);
  const flex = clamp((footPivot[1] - foot[1]) / 13);
  const knee = add(lerp(hip, foot, .49), [-(far ? 5 : 2.5) * size - 8 * flex, -2]);
  const ankle = add(foot, [-1 * size, -4 * size]);
  const shade = far ? -.17 : .035;
  const upper = add(hip, [2 * size, Math.max(4, delta[1] * .18)]);
  tube(image, [hip, upper, knee, ankle], [5.2 * size, 2 * size], far ? colors(
    '4d2746', '642839', '87363d', 'ad4a34', 'cd6128', 'df8037', 'f0a242') : gold);
  ellipse(image, knee, [3.4 * size, 3.3 * size], gold, -.12, shade);
  for (let segment = 1; segment < 6; segment++) {
    const p = lerp(knee, ankle, segment / 6);
    image.line(add(p, [-2.3 * size, 0]), add(p, [1.8 * size, 1]), tone(gold, .42 + shade));
  }
  for (const [x, y, length] of [[-1, -2.5, 10], [1, -1.4, 12], [0, -.2, 9]]) {
    ellipse(image, add(foot, [x + length * .30 * size, y - 1.4 * size]),
      [length * .61 * size, 2.25 * size], gold, y * -.10, shade + .015);
  }
  if (cuff) {
    const bracelet = lerp(knee, ankle, .63);
    ellipse(image, bracelet, [3.9 * size, 2.9 * size], goldLeaf, -.04, shade);
    image.line(add(bracelet, [-2, -1]), add(bracelet, [2, -1]), goldLeaf[6]);
  }
}

function face(image: Raster, head: Point, profile: Profile, stage: Exclude<Stage, 'egg'>,
  motion: ReturnType<typeof articulate>, angle: number) {
  const [rx, ry] = profile.cheek;
  const legendary = stage === 'bitcoin-ostrich';
  const plumage = legendary ? plum : violet;
  const chick = stage === 'chick';
  const p = (x: number, y: number) => local(head, x, y, angle);
  const crestRamp = profile.creamCrest ? cream : plumage;
  for (let i = 0; i < 6; i++) {
    feather(image, p(-6 + i * 1.35, -5 - i * .43),
      p((-31 + i * 5.25) * profile.crest, -ry - (i + 4) * profile.crest), 4.2 + i * .30, crestRamp, .70);
  }
  ellipse(image, head, profile.cheek, plumage, angle, legendary ? -.04 : .04);
  ellipse(image, p(1.0, profile.creamFace ? 0 : 5),
    [rx * .82, ry * (profile.creamFace ? .85 : .61)], profile.creamFace ? cream : mauve, angle + .06, -.02);
  // A layered cheek separates the eye, beak and plumage under the jaw.
  ellipse(image, p(-5, ry * .60), [rx * .51, ry * .43], cream, angle - .48, chick ? .06 : -.07);
  feather(image, p(-4, 2), p(-rx * 1.01, ry * .84), 4, profile.creamFace ? cream : plumage, -.25, .06);
  feather(image, p(-6, -2), p(-rx * 1.08, ry * .36), 3.1, crestRamp, -.22, .08);
  if (chick) {
    for (let i = 0; i < 5; i++) {
      feather(image, p(-rx * .57, -7 + 4 * i), p(-rx - 5 + i * .6, -12 + 7 * i),
        3.8, cream, -.22, .03);
    }
  }
  if (stage === 'shell-chick') {
    const path = [
      [-rx * 1.06, -1], [-rx * .84, -ry * .70], [-rx * .40, -ry * 1.03],
      [rx * .25, -ry * 1.06], [rx * .77, -ry * .61], [rx * .97, -ry * .37],
      [rx * .41, -ry * .56], [rx * .26, -ry * .18], [-rx * .06, -ry * .40],
      [-rx * .33, -ry * .02], [-rx * .59, -ry * .21], [-rx * .81, ry * .27],
    ];
    image.polygon(path.map(([x, y]) => p(x, y)), (x, y) =>
      tone(cream, .6 + .28 * clamp((head[1] - y) / ry) - .11 * clamp((x - head[0]) / rx)));
    image.line(p(-6, -13), p(2, -16), cream[6]);
    image.line(p(3, -16), p(9, -15), cream[6]);
  }
  const jaw = p(rx * .64, ry * .44 + motion.openBeak * 4);
  image.polygon([p(rx * .48, ry * .32), jaw, p(rx + 9, ry * .38 + motion.openBeak * 6),
    p(rx + 5, ry * .55 + motion.openBeak * 5), p(rx * .75, ry * .66)], gold[2]);
  image.polygon([p(rx * .50, ry * .29), p(rx * .75, ry * .01), p(rx + 4, ry * .19),
    p(rx + 12, ry * .34), p(rx + 8, ry * .48), p(rx * .68, ry * .48)], (x, y) =>
    tone(gold, .62 + clamp((head[1] + ry * .36 - y) / ry) * .90 - clamp((x - head[0] - rx) / 17) * .13));
  image.line(p(rx * .91, ry * .18), p(rx + 6, ry * .31), gold[5]);
  image.put(...p(rx * .81, ry * .22).map(Math.round) as [number, number], gold[1]);
  const eye = profile.eye;
  if (legendary) {
    const glasses = [
      p(-5, -5), p(3, -7), p(15, -5), p(17, -1), p(15, 6), p(8, 8), p(1, 4), p(-6, 0),
    ];
    image.polygon(glasses, goldLeaf[5]);
    image.polygon([p(-3, -3), p(4, -5), p(14, -3), p(14, 3), p(10, 6), p(3, 3)], ink[0]);
    image.line(p(4, -2), p(8, 0), ink[4]);
    image.line(p(8, 0), p(11, 0), ink[5]);
    for (let i = 0; i < 3; i++) {
      image.line(p(-17 + i * 2, -9 - i * 3), p(-10 + i * 3, -12 - i * 3), goldLeaf[3 + i]);
    }
  } else if (motion.closeEye > .65) {
    image.line(p(-4, 2), p(2, 0), ink[0]);
    image.line(p(2, 0), p(9, 2), ink[0]);
    image.line(p(8, 2), p(11, 0), ink[2]);
  } else {
    const open = 1 - motion.closeEye * .61;
    ellipse(image, p(4.1, 1), [10.2 * eye, 11.1 * eye * open], cream, angle -.12, .13);
    ellipse(image, p(6.8, .45), [7.3 * eye, 8.8 * eye * open], ink, angle -.20, -.38);
    ellipse(image, p(8.1, 2.5), [4.3 * eye, 5.7 * eye * open], ink, angle -.18, -.52);
    ellipse(image, p(4.35, -2.5), [2.5 * eye, 2.8 * eye * open], cream, angle, .52);
    image.put(...p(9.7, 5.2).map(Math.round) as [number, number], cream[4]);
    image.line(p(-2, -9 * eye), p(1, -13 * eye), plumage[1]);
    image.line(p(1, -13 * eye), p(6, -14 * eye), plumage[2]);
  }
}

function bird(image: Raster, stage: Exclude<Stage, 'egg'>, clip: Clip, t: number): Point {
  const profile = birds[stage];
  const motion = articulate(clip, t);
  const shell = stage === 'shell-chick';
  const legendary = stage === 'bitcoin-ostrich';
  const scale = profile.pose;
  const body = add(profile.body, mul(motion.body, scale));
  const head = add(add(profile.head, mul(motion.head, scale)), mul(motion.body, .48 * scale));
  const plumage = legendary ? plum : violet;
  const angle = Math.atan2(motion.body[1], 30) * .24;
  const p = (x: number, y: number) => local(body, x, y, angle);
  const feet = motion.feet.map((point, index) =>
    add([footPivot[0] + (index === 0 ? -11 : 6) * profile.leg, footPivot[1] - (index === 0 ? 2 : 0)],
      mul(point, Math.max(.63, scale))));
  leg(image, p(-5, 10), feet[0], profile.leg * .92, true, legendary);
  for (let i = 0; i < 8; i++) {
    const fan = i / 7;
    const root = p(-13 + fan * 5, -4 - fan * 8);
    const tip = local(root, (-44 + fan * 23) * profile.tail,
      (5 - 41 * fan) * profile.tail, motion.fan);
    feather(image, root, tip, (7.9 + fan * 2.5) * profile.tail,
      legendary && i === 2 ? goldLeaf : cream, 1.68 - fan * .91, -.12 + fan * .16);
    feather(image, root, lerp(root, tip, legendary ? .45 : .58),
      (5.8 + fan * 2.8) * profile.tail, plumage, 1.25 - fan * .6, -.10);
  }

  const base = p(profile.belly[0] * .65, -1);
  const mid = lerp(base, head, .57);
  tube(image, [base, add(lerp(base, mid, .68), [7 * scale, 2.7]),
    add(mid, [5 * scale, 2]), add(head, [-3, 5])], profile.neck, legendary ? plum : mauve);
  if (stage !== 'shell-chick') {
    for (let i = 0; i < 6; i++) {
      feather(image, add(base, [2 + i, -8 - i * .91]), add(base, [i * 2.4 - 12, 10 - i * 2.5]),
        3.7 + i * .31, cream, -.21, -.08 + i * .018);
    }
  }
  leg(image, p(4, 12), feet[1], profile.leg, false, legendary);
  ellipse(image, body, profile.belly, plumage, angle + .12, stage === 'chick' ? -.02 : -.08);
  if (shell) {
    const pieces = [[-23, -2], [-18, 3], [-14, -3], [-9, 6], [-2, 2], [3, 8],
      [10, 1], [15, 4], [22, -1], [22, 12], [15, 19], [3, 24], [-10, 23], [-20, 16], [-25, 8]];
    image.polygon(pieces.map(([x, y]) => p(x, y)), (x, y) =>
      tone(cream, .86 - .24 * clamp((y - body[1]) / 25) + .05 * fleck(x - body[0], y - body[1])));
    image.line(p(-18, 10), p(-13, 16), cream[5]);
    image.line(p(-13, 16), p(-4, 20), cream[4]);
  } else {
    ellipse(image, p(12, -1), [profile.belly[0] * .62, profile.belly[1] * .74], plumage, .57, -.03);
    for (let i = 0; i < 6; i++) {
      feather(image, p(18 + i * 2.1, -19 + i * 2),
        p(15 + i * 3.4, 8 - i * 1.3), 5.3,
        legendary ? plum : cream, -.13, -.07 + i * .018);
    }
  }
  const shoulder = p(shell ? -3 : 4, -7);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5 - row; i++) {
      const at = local(shoulder, (-i * 3 + row * 2) * profile.wing,
        (i * .92 - row * 3) * profile.wing, motion.wing);
      const tip = local(at, (-32 + row * 7 + i * 2.4) * profile.wing,
        (5 + i * 3.5 - row * 1.8) * profile.wing, motion.wing);
      feather(image, at, tip, (7.4 - row * .5) * profile.wing,
        row === 0 && (i < 3 || shell) ? cream : plumage, -.29, (2 - row) * -.028 + i * .025);
    }
  }
  if (legendary) {
    const left = p(19, -21);
    const right = p(35, -15);
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const point = add(lerp(left, right, t), [0, Math.sin(t * Math.PI) * 10]);
      ellipse(image, point, [2.35, 1.8], goldLeaf, t - .5, -.03);
    }
    const pendant = p(31, -6);
    ellipse(image, pendant, [5.8, 6.4], goldLeaf, .09);
    image.line(add(pendant, [-1, -2]), add(pendant, [-1, 2]), goldLeaf[2]);
    image.line(add(pendant, [-1, -2]), add(pendant, [2, -1]), goldLeaf[5]);
    image.line(add(pendant, [-1, 1]), add(pendant, [2, 2]), goldLeaf[3]);
  }
  face(image, head, profile, stage, motion, motion.headTurn);
  return head;
}

function egg(image: Raster, clip: Clip, t: number): Point {
  const motion = articulate(clip, t);
  const angle = motion.shellAngle;
  const squash = motion.shellSquash;
  const centerX = footPivot[0] + motion.body[0] * .33;
  const width = 28 * (1 + squash);
  const height = 38 * (1 - squash);
  const rotatedHeight = Math.hypot(width * Math.sin(angle), height * Math.cos(angle));
  const pivot: Point = [centerX, footPivot[1] - rotatedHeight];
  const spot = [[-.42, -.44, .29], [.51, -.65, .25], [.43, .24, .39],
    [-.56, .43, .21], [-.23, .69, .17], [-.64, -.13, .15], [.05, -.05, .13]];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let y = Math.floor(pivot[1] - 49); y < pivot[1] + 49; y++) {
    for (let x = Math.floor(pivot[0] - 49); x < pivot[0] + 49; x++) {
      const dx = x + .5 - pivot[0];
      const dy = y + .5 - pivot[1];
      const v = (dy * cos - dx * sin) / height;
      const u = (dx * cos + dy * sin) / (width * (1 + v * .22));
      const depth = 1 - u * u - v * v;
      if (depth < 0 || y >= footPivot[1]) continue;
      const purple = spot.some(([sx, sy, r]) =>
        Math.hypot((u - sx) * .89, v - sy) < r * (1 + .11 * fleck(u * 22, v * 27)));
      const light = .39 + Math.sqrt(depth) * .40 - u * .22 - v * .18 + .04 * fleck(u * 28, v * 38);
      image.put(x, y, tone(purple ? violet : cream,
        light - (purple ? .095 : 0) - (depth < .10 ? .26 : 0)));
    }
  }
  const crown = local(pivot, 0, -height + 2, angle);
  for (let i = 0; i < 5; i++) {
    feather(image, crown, local(crown, -12 + i * 7.3, -20 + Math.abs(1 - i) * 3.8, angle),
      3.2 + i * .28, violet, .52, .03);
  }
  if (motion.crack > .20) {
    const mark = [[8, -18], [5, -10], [11, -7], [6, 1], [12, 5], [8, 11]];
    for (let i = 1; i < Math.ceil(motion.crack * mark.length); i++) {
      const [a, b] = [mark[i - 1], mark[i]].map(([x, y]) => local(pivot, x, y, angle));
      image.line(a, b, plum[1]);
      image.line(add(a, [-1, 1]), add(b, [-1, 1]), cream[6]);
    }
  }
  return crown;
}

export function renderOstrich(stage: Stage, clip: Clip, t: number, size: number, west = false) {
  const image = new Raster(space, space);
  const crown = stage === 'egg' ? egg(image, clip, t) : bird(image, stage, clip, t);
  const oriented = west ? new Raster(space, space) : image;
  if (west) {
    for (let y = 0; y < space; y++) {
      for (let x = 0; x < space; x++) oriented.put(space - 1 - x, y, image.get(x, y));
    }
  }
  const scaled = ([x, y]: Point): Point => [
    Math.round((west ? space - x : x) * size / space), Math.round(y * size / space),
  ];
  return {
    image: size === space ? oriented : oriented.resize(size, size),
    pivot: scaled(footPivot),
    crown: scaled(crown),
  };
}
