import { clamp, smooth, type Point } from './raster.ts';

export const clips = {
  idle: { duration: 2520, frames: 21, loop: true },
  walk: { duration: 1120, frames: 12, loop: true },
  run: { duration: 760, frames: 9, loop: true },
  sleep: { duration: 2600, frames: 18, loop: false },
  peck: { duration: 1400, frames: 14, loop: false },
  sniff: { duration: 1500, frames: 15, loop: false },
  'wing-touch': { duration: 1500, frames: 15, loop: false },
  'foot-touch': { duration: 1500, frames: 15, loop: false },
  jump: { duration: 1200, frames: 13, loop: false },
  tuck: { duration: 1200, frames: 13, loop: false },
  teleport: { duration: 1200, frames: 13, loop: false },
  ninja: { duration: 1200, frames: 13, loop: false },
  shake: { duration: 1440, frames: 16, loop: false },
  cheer: { duration: 1200, frames: 13, loop: false },
} as const;

export type Clip = keyof typeof clips;

type Motion = {
  body: Point;
  head: Point;
  headTurn: number;
  fan: number;
  wing: number;
  feet: readonly [Point, Point];
  closeEye: number;
  openBeak: number;
  shellAngle: number;
  shellSquash: number;
  crack: number;
};

const rest = [0, 0] as const;
const turn = Math.PI * 2;
const pulse = (t: number, center: number, halfWidth: number) =>
  smooth(1 - Math.abs(t - center) / halfWidth);

export function articulate(clip: Clip, t: number): Motion {
  const neutral: Motion = {
    body: rest, head: rest, headTurn: 0, fan: 0, wing: 0, feet: [rest, rest],
    closeEye: 0, openBeak: 0, shellAngle: 0, shellSquash: 0, crack: 0,
  };
  const action = smooth(t / .25) * smooth((1 - t) / .28);
  switch (clip) {
    case 'idle': {
      const breath = (1 - Math.cos(t * turn)) * .5;
      return { ...neutral, body: [0, -1.3 * breath], head: [0, -1.2 * breath],
        fan: .035 * breath, closeEye: pulse(t, .71, .072), shellSquash: breath * .019 };
    }
    case 'walk':
    case 'run': {
      const stride = clip === 'run' ? 19 : 12;
      const lift = clip === 'run' ? 12 : 7;
      const step = (phase: number): Point => {
        const cycle = phase % 1;
        if (cycle < .57) return [stride * (1 - 2 * cycle / .57), 0];
        const swing = (cycle - .57) / .43;
        return [stride * (2 * smooth(swing) - 1), -lift * Math.sin(swing * Math.PI)];
      };
      const bounce = (1 - Math.cos(2 * t * turn)) * .5;
      return { ...neutral, body: [clip === 'run' ? 3 : 0, -3 * bounce],
        head: [clip === 'run' ? 5 : 1, 2 * bounce], headTurn: .045 * Math.sin(t * turn),
        feet: [step(t), step(t + .5)], fan: -.075 * Math.sin(t * turn),
        wing: .10 * Math.sin(t * turn), shellAngle: .19 * Math.sin(t * turn),
        shellSquash: .065 * bounce };
    }
    case 'sleep':
      return { ...neutral, body: [0, 12 * action], head: [-15 * action, 31 * action],
        headTurn: -.37 * action, fan: .20 * action, closeEye: action,
        shellAngle: -.12 * action, shellSquash: .08 * action };
    case 'sniff': {
      const inspect = Math.sin(t * turn * 3) * action;
      return { ...neutral, body: [3 * action, 2 * action], head: [29 * action, 52 * action + 2.2 * inspect],
        headTurn: .45 * action, fan: -.19 * action, wing: -.065 * action,
        shellAngle: .32 * action, shellSquash: .07 * action };
    }
    case 'peck': {
      const peck = pulse(t, .41, .27) + pulse(t, .69, .25) * .85;
      return { ...neutral, body: [4 * peck, 4 * peck], head: [35 * peck, 67 * peck],
        headTurn: .73 * peck, fan: -.30 * peck, openBeak: .56 * peck,
        shellAngle: .45 * peck, shellSquash: .14 * peck, crack: .75 * peck };
    }
    case 'wing-touch':
      return { ...neutral, body: [3 * action, 2 * action], head: [2 * action, 4 * action],
        headTurn: -.10 * action, fan: -.10 * action, wing: -2.20 * action,
        shellAngle: .27 * action, shellSquash: .11 * action };
    case 'foot-touch': {
      const lift = pulse(t, .51, .40);
      return { ...neutral, body: [-3 * action, -1 * action], head: [-2 * action, 6 * action],
        headTurn: .16 * action, fan: -.08 * action, wing: -.50 * action,
        feet: [rest, [24 * lift, -11 * lift]], shellAngle: .40 * action,
        shellSquash: .11 * pulse(t, .67, .15), crack: .35 * action };
    }
    case 'jump':
    case 'tuck': {
      const crouch = pulse(t, .15, .17) + pulse(t, .87, .13) * .82;
      const air = pulse(t, .5, .38);
      return { ...neutral, body: [0, 8 * crouch], head: [-7 * air, 10 * crouch + 14 * air],
        headTurn: -.28 * air, fan: -.40 * air, wing: (clip === 'tuck' ? -.31 : .99) * air,
        feet: [[9 * air, -24 * air], [-7 * air, -27 * air]],
        shellAngle: (clip === 'tuck' ? -.55 : .19) * air,
        shellSquash: .13 * crouch - .11 * air };
    }
    case 'teleport': {
      const squash = pulse(t, .26, .23) + pulse(t, .75, .19);
      return { ...neutral, body: [0, 9 * squash], head: [-4 * squash, 13 * squash],
        fan: -.35 * squash, wing: -.44 * squash, closeEye: squash,
        shellAngle: -.16 * squash, shellSquash: .16 * squash };
    }
    case 'ninja':
      return { ...neutral, body: [7 * action, 8 * action], head: [16 * action, 21 * action],
        headTurn: .34 * action, fan: .31 * action, wing: .18 * action, closeEye: .56 * action,
        feet: [[-16 * action, -4 * action], [15 * action, -8 * action]],
        shellAngle: .56 * action, shellSquash: .16 * action };
    case 'shake': {
      const vibration = Math.sin(t * turn * 4) * action;
      return { ...neutral, body: [3.3 * vibration, 3 * action], head: [9 * vibration, 3 * action],
        headTurn: .28 * vibration, fan: .29 * vibration, wing: -.55 * action + .29 * vibration,
        closeEye: clamp(action * 1.2), shellAngle: .23 * vibration, shellSquash: .06 * action };
    }
    case 'cheer': {
      const flutter = (.72 + .28 * Math.sin(t * turn * 3)) * action;
      return { ...neutral, body: [0, -4 * action], head: [-1 * action, -9 * action],
        headTurn: -.25 * action, fan: -.22 * action, wing: 1.60 * flutter,
        closeEye: pulse(t, .54, .25), openBeak: action, shellAngle: .25 * Math.sin(t * turn * 2) * action,
        shellSquash: .09 * Math.sin(t * turn * 2) * action, crack: .6 * pulse(t, .67, .24) };
    }
  }
}
