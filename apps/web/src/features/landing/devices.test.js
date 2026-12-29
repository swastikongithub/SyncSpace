import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gsap } from '../../ui/motion.js';
import { createDeviceMotion } from './device-motion.js';
import { describe as say, facesFor, FLAG, LAPTOP, lensForStage, MARK, OPENING, PHONE, phoneOnStage, SERVER, SERVER_HEIGHT, stripAt, TAB, WORDS } from './device-scene.js';
import { seen } from './lens.js';

const STAGES = [
  ['a wide window', { width: 1440, height: 662 }, false],
  ['a small laptop', { width: 1366, height: 528 }, false],
  ['a tablet', { width: 820, height: 384 }, false],
  ['a phone', { width: 390, height: 472 }, true],
  ['a small phone', { width: 360, height: 472 }, true],
];
const SIZES = { deck: [LAPTOP.width, LAPTOP.depth], lid: [LAPTOP.width, LAPTOP.lid], laptopTab: [TAB.width, TAB.height], serverFront: [SERVER.width, SERVER_HEIGHT], serverTab: [TAB.width, TAB.height], phone: [PHONE.width, PHONE.height], phoneTab: [TAB.width, TAB.height], mark: [MARK, MARK], atPhone: [MARK, MARK], laptopFlag: [FLAG.width, FLAG.height], phoneFlag: [FLAG.width, FLAG.height], strip: [WORDS.width, WORDS.height] };

describe('where the devices are seen', () => {
  for (const [name, size, narrow] of STAGES) {
    it(`keeps the phone, the server and the strip of paper inside the picture on ${name}, in line and out`, () => {
      const lens = lensForStage(size, narrow);
      // On a phone's screen the laptop's sides are cropped to its page.
      const cropped = narrow ? ['deck', 'lid'] : [];
      for (const share of [0, 0.25, 0.5, 0.75, 1]) {
        const faces = { ...facesFor(share, narrow), strip: stripAt(share * 2, 1 - share, narrow) };
        for (const part of Object.keys(SIZES)) {
          for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
            const { origin, across, down } = faces[part];
            const [x, y] = seen(lens, origin.map((n, axis) => n + across[axis] * a * SIZES[part][0] + down[axis] * b * SIZES[part][1]));
            if (!cropped.includes(part)) expect(Math.abs(x), `${part} across`).toBeLessThanOrEqual(size.width / 2);
            expect(Math.abs(y), `${part} down`).toBeLessThanOrEqual(size.height / 2 + 1);
          }
        }
      }
    });
  }

  it('agrees with the 3D camera', () => {
    const size = { width: 1440, height: 662 };
    const lens = lensForStage(size, false, { px: 0.4, py: -0.7 });
    const camera = new PerspectiveCamera(lens.fov, size.width / size.height, 0.1, 30);
    camera.position.set(...lens.eye);
    camera.lookAt(...lens.target);
    camera.updateMatrixWorld();
    const point = [0.8, 0.5, 0.3];
    const there = new Vector3(...point).project(camera);
    const [x, y] = seen(lens, point);
    expect(x).toBeCloseTo((there.x * size.width) / 2, 2);
    expect(y).toBeCloseTo((-there.y * size.height) / 2, 2);
  });

  it('takes the words from the phone wherever it stands, and lays them flat on the laptop’s page', () => {
    for (const narrow of [false, true]) {
      for (const slip of [0, 0.4, 1]) {
        const { origin } = stripAt(0, slip, narrow);
        const { phoneFlag, phone } = facesFor(slip, narrow);
        expect(Math.abs(origin[1] - phoneFlag.origin[1]), 'level with the line').toBeLessThan(0.05);
        expect(Math.abs(origin[0] - phone.origin[0]), 'over the phone').toBeLessThan(0.25);
      }
      const end = stripAt(2, 0, narrow);
      const { lid } = facesFor(0, narrow);
      lid.across.forEach((n, axis) => expect(end.across[axis] / 0.6).toBeCloseTo(n, 5));
      lid.down.forEach((n, axis) => expect(end.down[axis] / 0.6).toBeCloseTo(n, 5));
    }
  });

  it('gives a hand at least 44 pixels of phone, and a way out long enough to feel', () => {
    for (const [, size, narrow] of STAGES) {
      const { half, way } = phoneOnStage(lensForStage(size, narrow), 0, narrow);
      expect(half[0] * 2).toBeGreaterThan(44);
      expect(Math.hypot(...way)).toBeGreaterThan(30);
    }
  });
});

describe('what the devices do', () => {
  beforeEach(() => vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) }));
  afterEach(() => {
    vi.unstubAllGlobals();
    gsap.globalTimeline.clear();
  });
  const start = () => {
    const motion = createDeviceMotion({ changed: () => {} });
    const t0 = gsap.ticker.time;
    let at = 0;
    const wait = (seconds) => {
      at += seconds;
      gsap.updateRoot(t0 + at);
    };
    // To a moment in the story, not to a time: how late GSAP starts depends on the computer.
    const until = (reached) => {
      for (let step = 0; step < 1000 && !reached(motion.now()); step += 1) wait(0.01);
      expect(reached(motion.now())).toBe(true);
    };
    gsap.ticker.sleep();
    gsap.updateRoot(t0);
    const onStored = vi.fn();
    const go = (online, line, held = false) => motion.follow({ online, line }, { held, onStored });
    return { motion, wait, until, go, onStored };
  };

  it('sends the phone’s line to the server, then the laptop, and only then calls it stored', () => {
    const { motion, wait, until, go, onStored } = start();
    expect(motion.now()).toEqual(OPENING);
    go(true, 'phone');
    until(({ words }) => words === 1);
    expect(motion.now()).toMatchObject({ waiting: 1, stored: 0, slip: 1, arrived: 0 });
    until(({ words }) => words === 2);
    expect(motion.now()).toMatchObject({ waiting: 1, stored: 0, slip: 1, carrying: 1 });
    expect(onStored).not.toHaveBeenCalled();
    wait(2);
    expect(onStored).toHaveBeenCalledOnce();
    expect(motion.now()).toMatchObject({ slip: 0, waiting: 0, stored: 1, offline: 0, arrived: 1, paper: 0, carrying: 0 });
  });

  it('keeps the line on the phone if the phone is cut off before the server has it', () => {
    const { motion, wait, go, onStored } = start();
    go(true, 'phone');
    wait(0.3);
    expect(motion.passed()).toBe(false);
    go(false, 'phone');
    wait(3);
    expect(motion.now()).toMatchObject({ slip: 1, waiting: 1, stored: 0, arrived: 0, paper: 0 });
    expect(onStored).not.toHaveBeenCalled();
  });

  it('lets the laptop have the line, but not the phone know it, if cut off after that', () => {
    const { motion, wait, until, go, onStored } = start();
    go(true, 'phone');
    until(() => motion.passed());
    go(false, 'server');
    wait(3);
    expect(motion.now()).toMatchObject({ slip: 1, waiting: 1, arrived: 1, paper: 0, carrying: 0 });
    expect(onStored).not.toHaveBeenCalled();
    // Reconnected, there is nothing left to carry: the server just confirms it.
    go(true, 'server');
    expect(onStored).toHaveBeenCalledOnce();
    wait(1);
    expect(motion.now()).toMatchObject({ slip: 0, waiting: 0, stored: 1 });
  });

  it('can be turned round at any moment without a jump, and can start again', () => {
    const { motion, wait, until, go } = start();
    go(true, 'phone');
    until(({ slip }) => slip < 0.8);
    const { slip } = motion.now();
    go(false, 'stored');
    expect(motion.now().slip).toBe(slip);
    wait(1);
    expect(motion.now()).toMatchObject({ slip: 1, waiting: 0, stored: 0, offline: 1, arrived: 1 });
    go(false, 'phone');
    wait(1);
    expect(motion.now()).toMatchObject({ slip: 1, waiting: 1, stored: 0, offline: 0, arrived: 0 });
    // The words go all over again, even if it is reconnected before the scene has settled.
    for (const pause of [1, 0.05]) {
      go(false, 'phone');
      wait(pause);
      go(true, 'phone');
      wait(0.4);
      expect(motion.now()).toMatchObject({ paper: 1, waiting: 1, arrived: 0 });
      expect(motion.passed()).toBe(false);
      wait(3);
      expect(motion.now()).toMatchObject({ slip: 0, waiting: 0, stored: 1, arrived: 1, paper: 0 });
    }
  });

  it('lets the phone finish leaving if it is reconnected on the way out', () => {
    const { motion, wait, until, go } = start();
    go(true, 'stored');
    wait(1);
    go(false, 'phone'); // Start again
    until(({ slip }) => slip > 0.2);
    go(true, 'phone');
    wait(0.8);
    expect(motion.now().slip).toBe(1);
    wait(3);
    expect(motion.now()).toMatchObject({ slip: 0, stored: 1 });
  });

  it('leaves the phone to the hand that holds it', () => {
    const { motion, wait, go } = start();
    go(true, 'phone');
    wait(0.5);
    motion.hold();
    motion.place(0.4);
    wait(2.5);
    expect(motion.now()).toMatchObject({ slip: 0.4, stored: 1, arrived: 1 });
    motion.release(false, 3);
    wait(0.05);
    expect(motion.now().slip).toBeGreaterThan(0.4); // still going the way it was thrown
    wait(1);
    expect(motion.now().slip).toBe(0);
  });

  it('says in words what the picture shows', () => {
    expect(say({ online: false, line: 'phone' })).toEqual({ action: 'Reconnect the phone', status: expect.stringContaining('only on the phone') });
    expect(say({ online: true, line: 'phone' })).toEqual({ action: 'Take the phone offline', status: expect.stringContaining('on its way') });
    expect(say({ online: true, line: 'stored' }).status).toContain('have the line too');
    expect(say({ online: false, line: 'server' }).status).toContain('has not confirmed it');
    expect(say({ online: false, line: 'stored' }).status).toContain('Nothing');
  });
});
