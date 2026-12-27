// Draws the device scene whenever one of its numbers has changed: at most once a frame, only while
// it is in view, and in whichever drawing is in front (DeviceDrawing.jsx or three/devices.js).
import { gsap } from '../../ui/motion.js';
import { createDeviceMotion } from './device-motion.js';
import { facesFor, lensForStage, phoneOnStage, stripAt, unitFor } from './device-scene.js';
import { planeTransform } from './lens.js';

export class DeviceView {
  constructor(narrow) {
    this.narrow = narrow;
    this.size = { width: 0, height: 0 };
    this.unit = 0; // pixels to a scene unit
    this.lean = { px: 0, py: 0 };
    this.three = null;
    this.covered = false; // the 3D drawing hides the HTML one
    this.inView = true;
    this.queued = 0;
    this.frames = 0;
    this.changed = () => {
      this.queued ||= requestAnimationFrame(() => this.draw());
    };
    this.motion = createDeviceMotion({ changed: this.changed });
  }

  /** @returns {number} pixels to a scene unit, now */
  measure(stage) {
    this.stage = stage;
    this.size = { width: stage.clientWidth, height: stage.clientHeight };
    this.unit = unitFor(this.size, this.narrow);
    this.three?.resize(this.size);
    this.changed();
    return this.unit;
  }

  setInView(inView) {
    this.inView = inView;
    this.stage.dataset.active = String(inView);
    if (inView) this.changed();
  }

  setCovered(covered) {
    this.covered = covered;
    this.draw();
  }

  /** The 3D drawing takes over (it draws once at once, even out of view), or is given up (null). */
  use(three) {
    this.three?.dispose();
    this.three = three;
    three?.resize(this.size);
    three?.draw(this.motion.now(), this.lean);
  }

  draw() {
    cancelAnimationFrame(this.queued);
    this.queued = 0;
    if (!this.inView || !this.unit || !this.stage) return;
    const now = this.motion.now();
    this.three?.draw(now, this.lean);
    if (!this.covered) this.paint(now);
    this.frames += 1;
    this.stage.dataset.frames = String(this.frames);
  }

  /** Puts the HTML drawing's parts where they are now, by transform and opacity alone. */
  paint(now) {
    const part = (selector) => this.stage.querySelector(selector);
    const lens = lensForStage(this.size, this.narrow);
    const faces = { ...facesFor(now.slip, this.narrow), strip: stripAt(now.words, now.slip, this.narrow) };
    for (const element of this.stage.querySelectorAll('[data-face]')) {
      element.style.transform = `${planeTransform(lens, faces[element.dataset.face], this.unit)} translate(-50%, -50%)`;
    }
    // The bottom picture stays until one above it covers it, so a change never shows the glass.
    const shares = { ...now, waiting: now.stored === 1 || now.offline === 1 ? 0 : 1 };
    for (const picture of this.stage.querySelectorAll('[data-share]')) picture.style.opacity = shares[picture.dataset.share];
    part('.ss-device-strip').style.opacity = now.paper;
    for (const mark of this.stage.querySelectorAll('[data-wet]')) mark.style.color = now.waiting > 0.5 ? 'var(--ply-rose-ink)' : 'var(--graphite)';
    part('[data-face=laptopFlag]').style.opacity = now.arrived;
    part('.ss-device-carrying').style.opacity = now.carrying * 0.45;
  }

  /** Where a hand finds the phone; see phoneOnStage. */
  phone() {
    return phoneOnStage(lensForStage(this.size, this.narrow, this.three ? this.lean : undefined), this.motion.now().slip, this.narrow);
  }

  /** The view leans towards the pointer (-1 to 1 each way). */
  leanTo(...towards) {
    this.leaning ??= ['px', 'py'].map((axis) => gsap.quickTo(this.lean, axis, { duration: 0.6, ease: 'power2.out', overwrite: false, onUpdate: this.changed }));
    this.leaning.forEach((go, axis) => go(towards[axis]));
  }

  /** The view stays as it is, so that the phone does not move under the hand that has just taken it. */
  holdStill() {
    gsap.killTweensOf(this.lean);
    this.leaning = null;
  }

  stop() {
    cancelAnimationFrame(this.queued);
    this.queued = 0;
    this.motion.stop();
    this.holdStill();
  }
}
