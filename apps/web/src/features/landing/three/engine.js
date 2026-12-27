// The light table's imperative side: the sheets, the camera, the ink in transit and the visitor's
// drag. React (LightTable.jsx) makes one engine per renderer and passes it the stage's state;
// GSAP moves everything, from wherever it is, and asks for a frame whenever something has moved.
import gsap from 'gsap';
import { Plane, Raycaster, Vector2, Vector3 } from 'three/webgpu';
import { aim, viewFor } from '../camera.js';
import { MOVE, pose, SHEET_IDS, SHEET_SPECS, TIMING, VERSION_IDS } from '../sheet-specs.js';
import { blankPage } from '../stage-store.js';
import { caretAt, rangeRects } from '../text-layout.js';
import { createDroplets, FLOW } from './droplets.js';
import { fontsReady, layout, measure, toSheet, toSheetSize } from './page-texture.js';
import { createTableScene } from './sheets.js';

/** How many droplets this device simulates: fewer on the WebGL fallback and on small screens. */
function dropletCount(renderer, narrow) {
  if (!renderer.backend.isWebGPUBackend) return narrow ? 2048 : 4096;
  return narrow ? 6144 : 12288;
}

/** Earlier versions slide out from under the pile as smaller proofs, the older one at the top. */
const PROOF = (index) => ({ x: -0.72, z: -0.4 + index * 0.92, turn: [-2, 1.2][index], lift: 0 });

const clamp = gsap.utils.clamp;
const turnFor = (x) => clamp(-7, 7, x * 9);

/** A sheet let go: a spring half a second long with a little bounce, which starts at the hand's speed. */
const SPRING = { settled: 0.7, decay: 10, swing: 7.54, fastest: 4 };
const sprung = (t, offset, speed) =>
  Math.exp(-SPRING.decay * t) * (offset * Math.cos(SPRING.swing * t) + ((speed + SPRING.decay * offset) / SPRING.swing) * Math.sin(SPRING.swing * t));

export class LightTableEngine {
  constructor(renderer, { narrow }) {
    this.renderer = renderer;
    this.narrow = narrow;
    this.listener = () => {};
    this.requestFrame = () => this.listener();
    this.table = createTableScene({ pixels: narrow ? 768 : 1024 });
    this.root = this.table.root;
    this.droplets = createDroplets(dropletCount(renderer, narrow));
    this.root.add(this.droplets.sprite);

    this.poses = {
      ...Object.fromEntries(SHEET_IDS.map((id) => [id, { x: 0, z: 0, turn: 0, lift: 0, visible: 1, scale: 1 }])),
      ...Object.fromEntries(VERSION_IDS.map((id, index) => [id, { ...PROOF(index), x: -0.2, visible: 0, scale: 0.58 }])),
    };
    this.view = {};
    this.lean = { px: 0, py: 0 };
    this.leaning = ['px', 'py'].map((axis) => gsap.quickTo(this.lean, axis, { duration: 0.6, ease: 'power2.out', overwrite: false, onUpdate: this.requestFrame }));
    this.drawn = {}; // sheet id -> { print, layout, text }: what its texture holds
    this.state = null;
    this.flow = null; // a reconnection being shown: { id, source, to, timeline }
    this.drag = null;
    this.raycaster = new Raycaster();
    this.ndc = new Vector2();
    this.glass = new Plane(new Vector3(0, 1, 0), 0);
    this.hit = new Vector3();

    void fontsReady().then(() => {
      if (this.disposed || !this.state) return;
      this.drawn = {};
      this.print(this.state);
      this.requestFrame();
    });
  }

  /** Calls `listener` whenever something has moved or changed and needs drawing. */
  onChange(listener) {
    this.listener = listener;
  }

  setColours(colours) {
    this.table.setColours(colours);
  }

  /** Moves some values to `to`, or puts them there when motion is off. */
  move(target, to, options) {
    if (!this.motion) {
      gsap.killTweensOf(target);
      Object.assign(target, to);
      this.requestFrame();
      return;
    }
    gsap.to(target, { ...to, overwrite: true, onUpdate: this.requestFrame, ...options });
  }

  // ---- What the pages say --------------------------------------------------------------

  printSheet(id, page) {
    const print = JSON.stringify([page.text, page.unsent, page.arriving]);
    if (this.drawn[id]?.print !== print) {
      this.table.sheets[id].page.draw(page);
      this.drawn[id] = { print, text: page.text, layout: layout(page.text) };
    }
  }

  /** Whether your copy lies exactly on the other two, hiding them, so they need not be redrawn. */
  hidesOthers(state) {
    const { you } = this.poses;
    return !this.flow && !this.drag && !state.lifted && !SHEET_IDS.some((id) => state.pages[id].slipped) && you.lift === 0 && !gsap.isTweening(you);
  }

  print(state) {
    const covered = this.hidesOthers(state);
    for (const id of SHEET_IDS) {
      if (covered && id !== 'you' && this.drawn[id]) continue;
      const page = state.pages[id];
      this.printSheet(id, page);
      ['you', 'ana'].forEach((who, index) => {
        const caret = page.carets.find((candidate) => candidate.who === who);
        const at = caret && caretAt(this.drawn[id].layout, page.text, caret.index, measure);
        const slot = this.table.sheets[id].uniforms.carets.array[index];
        if (at) slot.set(...toSheet(at.x + 3, at.top + at.height / 2), toSheetSize(at.height / 2), 1);
        else slot.set(0, 0, 0, 0);
      });
    }
    state.versions.forEach((text, index) => this.printSheet(VERSION_IDS[index], blankPage(text)));
  }

  /** Lines of some of a page's text, as [middle y, half height, length, left x] on its sheet. */
  lines(id, ranges) {
    const { layout: laidOut, text } = this.drawn[id];
    return ranges
      .flatMap(([from, to]) => rangeRects(laidOut, text, from, to, measure))
      .map(({ x0, x1, top, height }) => {
        const [x, y] = toSheet(x0, top + height / 2);
        return [y, toSheetSize(12), toSheetSize(x1 - x0), x];
      });
  }

  // ---- The story -------------------------------------------------------------------------

  /** Follows the stage's state. */
  show(state, { motion }) {
    const previous = this.state;
    this.motion = motion && previous !== null;
    this.state = state;

    this.print(state);
    // The marks for travelling ink are gone from the pages before the ink's own values reset.
    if (this.flow && state.flow?.id !== this.flow.id) this.endFlow();
    if (state.flow && !this.flow && this.motion) this.startFlow(state.flow, state);

    const view = viewFor(state, this.narrow);
    const move = SHEET_IDS.some((id) => state.pages[id].slipped) || state.lifted ? MOVE.aside : MOVE.back;
    for (const id of SHEET_IDS) {
      if (this.flow?.source === id || (this.drag && id === 'you')) continue;
      this.settle(id, this.target(id), move);
    }
    VERSION_IDS.forEach((id, index) => {
      const out = index < state.versions.length;
      const to = { ...PROOF(index), x: out ? PROOF(index).x : -0.2, visible: out ? 1 : 0 };
      this.settle(id, to, { duration: out ? 0.7 : 0.35, delay: out ? index * 0.07 : 0, ease: 'power3.out' });
    });
    if (view !== this.viewing) {
      this.viewing = view;
      this.move(this.view, view, move);
    }
    this.requestFrame();
  }

  target(id) {
    const { pages, lifted, chapter } = this.state;
    return pose(id, { slipped: pages[id].slipped, lifted: lifted && id === 'you', narrow: this.narrow, aside: chapter === 'history' });
  }

  /** Sends a sheet somewhere, unless it is there or already on its way. */
  settle(id, to, options) {
    const key = JSON.stringify(to);
    if (this.poses[id].bound === key && this.motion) return;
    this.poses[id].bound = key;
    this.move(this.poses[id], to, options);
  }

  /**
   * A copy reconnected: its unsent ink travels to the server, whose tab holds its colour, and goes
   * on to the other copy; what it had missed comes back. Once the server has stored the words they
   * turn black, and the copy slides back into line.
   */
  startFlow({ id, source, to }, state) {
    const ink = (name) => this.table.sheets[name].uniforms;
    const { uniforms } = this.droplets;
    uniforms.wetInk.value.set(SHEET_SPECS[source].wet);
    uniforms.serverInk.value.set(SHEET_SPECS[to].wet);
    this.droplets.setRows('source', this.lines(source, state.pages[source].unsent));
    this.droplets.setRows('return', this.lines(source, state.pages[source].arriving));
    for (const sheet of ['key', source, to]) ink(sheet).arrived.value = 0;
    ink('key').arrivingInk.value.set(SHEET_SPECS[source].wet);
    ink(to).arrivingInk.value.set(SHEET_SPECS[source].wet);
    ink(source).arrivingInk.value.set(SHEET_SPECS[to].wet);
    ink('key').carriedInk.value.set(SHEET_SPECS[source].wet);

    const timeline = gsap
      .timeline({ defaults: { duration: 0.5, ease: 'power2.out', overwrite: false }, onUpdate: this.requestFrame })
      .to(ink('key').arrived, { value: 1 }, TIMING.toServer)
      .to(ink('key').carrying, { value: 1, duration: 0.3 }, TIMING.toServer - 0.2)
      .to(ink(source).arrived, { value: 1 }, TIMING.fromServer)
      .to(ink(to).arrived, { value: 1 }, TIMING.toCopies)
      // Stored: the server's tab is clear again, and your words are no longer waiting.
      .to([ink('key').carrying, ink(source).wetness], { value: 0, duration: 0.4 }, TIMING.stored)
      .to(this.poses[source], { x: 0, z: 0, turn: 0, lift: 0, duration: 0.8, ease: 'power3.inOut' }, TIMING.backInLine);
    this.flow = { id, source, to, timeline };
  }

  endFlow() {
    const { source, timeline } = this.flow;
    timeline.kill();
    this.flow = null;
    this.poses[source].bound = null;
    for (const id of SHEET_IDS) {
      this.table.sheets[id].uniforms.arrived.value = 1;
      this.table.sheets[id].uniforms.wetness.value = 1;
      this.table.sheets[id].uniforms.carrying.value = 0;
    }
  }

  // ---- Pointer ---------------------------------------------------------------------------

  aimRay(camera, x, y) {
    this.ndc.set(x, y);
    this.raycaster.setFromCamera(this.ndc, camera);
  }

  /** Whether the pointer (normalised device coordinates) is over your copy. */
  overYourCopy(camera, x, y) {
    this.aimRay(camera, x, y);
    return this.raycaster.intersectObject(this.table.sheets.you.mesh, false).length > 0;
  }

  /** Picks your copy up where the pointer is, even while it is moving. True when it did. */
  startDrag(camera, x, y) {
    if (!this.overYourCopy(camera, x, y) || !this.raycaster.ray.intersectPlane(this.glass, this.hit)) return false;
    const { you } = this.poses;
    gsap.killTweensOf(you);
    this.drag = { x: this.hit.x - you.x, z: this.hit.z - you.z, turn: you.turn - turnFor(you.x), at: [x, y], speed: { x: 0, z: 0 } };
    this.print(this.state); // the copies beneath are about to show
    gsap.to(you, { lift: 0.14, duration: 0.2, onUpdate: this.requestFrame });
    return true;
  }

  moveDrag(x, y) {
    if (this.drag) this.drag.at = [x, y];
  }

  /**
   * The copy is the pointer while held, wherever the camera has moved to; past the edge of the
   * table it follows more and more slowly.
   */
  holdUnderPointer(camera, delta) {
    camera.updateMatrixWorld();
    this.aimRay(camera, ...this.drag.at);
    if (!this.raycaster.ray.intersectPlane(this.glass, this.hit)) return;
    const held = (value, limit) => (Math.abs(value) <= limit ? value : Math.sign(value) * (limit + (Math.abs(value) - limit) * 0.2));
    const { you } = this.poses;
    const to = { x: held(this.hit.x - this.drag.x, 0.6), z: held(this.hit.z - this.drag.z, 0.3) };
    for (const axis of ['x', 'z']) {
      const speed = clamp(-SPRING.fastest, SPRING.fastest, (to[axis] - you[axis]) / Math.max(delta, 1 / 120));
      this.drag.speed[axis] += (speed - this.drag.speed[axis]) * 0.5;
      you[axis] = to[axis];
    }
    you.turn = turnFor(you.x) + this.drag.turn;
  }

  /** Let go, it goes back to wherever the story has it, at the speed it left the hand. */
  endDrag() {
    if (!this.drag) return;
    const { speed } = this.drag;
    this.drag = null;
    const { you } = this.poses;
    const to = this.target('you');
    if (!this.motion) {
      this.settle('you', to);
      return;
    }
    const from = { ...you };
    you.bound = JSON.stringify(to);
    you.released = 0;
    gsap.to(you, {
      released: SPRING.settled,
      duration: SPRING.settled,
      ease: 'none',
      overwrite: true,
      onUpdate: () => {
        for (const key of Object.keys(to)) you[key] = to[key] + sprung(you.released, from[key] - to[key], speed[key] ?? 0);
        you.lift = Math.max(0, you.lift);
        this.requestFrame();
      },
      onComplete: () => Object.assign(you, to),
    });
  }

  setPointer(x, y) {
    [x, y].forEach((value, axis) => {
      const tween = this.leaning[axis](value);
      if (!this.motion) tween.progress(1);
    });
  }

  // ---- Frames ----------------------------------------------------------------------------

  /** Draws the state as it is now. Returns true while droplets need another frame. */
  frame(camera, size, delta) {
    aim(camera, size, { ...this.view, ...this.lean });
    if (this.drag) this.holdUnderPointer(camera, delta);
    for (const [id, sheet] of Object.entries(this.table.sheets)) sheet.place(this.poses[id]);

    // The droplets keep the timeline's time, so words still land with their ink after a stall.
    const elapsed = this.flow ? this.flow.timeline.time() : Infinity;
    const flowing = elapsed <= FLOW.end;
    // The droplets run once, unseen, in the first frame: preparing their shaders takes long enough
    // to be noticed if it is left until the ink has to travel.
    const rehearsing = !this.rehearsed;
    this.rehearsed = true;
    this.droplets.sprite.visible = flowing || rehearsing;
    if (rehearsing) this.renderer.compute(this.droplets.update);
    if (flowing) {
      this.root.updateMatrixWorld(true);
      const u = this.droplets.uniforms;
      const { sheets } = this.table;
      u.time.value = elapsed;
      u.dt.value = Math.min(delta, 1 / 30);
      u.source.value.copy(sheets[this.flow.source].mesh.matrixWorld);
      u.server.value.copy(sheets.key.mesh.matrixWorld);
      u.copy.value.copy(sheets[this.flow.to].mesh.matrixWorld);
      this.renderer.compute(this.droplets.update);
    }
    this.lastFrame = { flowing, delta };
    return flowing;
  }

  /** For ?stage-debug: what is still moving. */
  diagnose(size) {
    const moving = Object.entries({ ...this.poses, view: this.view, lean: this.lean }).flatMap(([name, target]) => (gsap.isTweening(target) ? [name] : []));
    return { ...this.lastFrame, size: `${size.width}x${size.height}`, flow: this.flow?.id ?? null, moving };
  }

  dispose() {
    this.disposed = true;
    this.flow?.timeline.kill();
    gsap.killTweensOf([...Object.values(this.poses), this.view, this.lean]);
    this.root.remove(this.droplets.sprite);
    this.droplets.dispose();
    this.table.dispose();
  }
}
