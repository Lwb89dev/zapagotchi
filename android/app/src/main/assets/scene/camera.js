import { clamp, mix } from './paint.js';

export const planes = {
  sky: .10,
  skyline: .36,
  hinterland: .65,
  ground: 1,
  foreground: 1.55,
};

/** A tracking camera. Contact surfaces and play targets share the ground plane. */
export class HabitatCamera {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.x = 0;
    this.y = 0;
    this.targetX = 0;
    this.targetY = 0;
  }

  track(pose, elapsedMs) {
    const { width, height } = this;
    this.targetX = clamp((width * .50 - pose.x) * .25, -width * .085, width * .085);
    this.targetY = clamp((height * .88 - pose.ground) * .21, -height * .012, height * .048);
    const ease = 1 - Math.exp(-Math.max(0, elapsedMs) / 240);
    this.x = mix(this.x, this.targetX, ease);
    this.y = mix(this.y, this.targetY, ease);
    if (!this.moving) {
      this.x = this.targetX;
      this.y = this.targetY;
    }
  }

  get moving() {
    return Math.abs(this.x - this.targetX) > .075 || Math.abs(this.y - this.targetY) > .075;
  }

  offset(plane = planes.ground) {
    return { x: this.x * plane, y: this.y * plane };
  }

  toWorld(x, y) {
    return { x: (x - this.x) / this.width, y: (y - this.y) / this.height };
  }
}
