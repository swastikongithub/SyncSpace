// The laptop, the server and the phone in 3D: modelled here from rounded slabs, with real pictures
// of the app on the screens. Draws what it is given (device-scene.js) and moves nothing itself.
// The desk is the page behind the canvas; only what stands on it, and the shadows, are drawn.
import { abs, clamp, float, Fn, fract, fwidth, length, max, min, mix, normalWorld, positionGeometry, smoothstep, step, texture, uniform, vec2, vec3 } from 'three/tsl';
import {
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Shape,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import { facesFor, FLAG, LAPTOP, layoutFor, lensForStage, MARK, PHONE, phoneAt, SERVER, SERVER_HEIGHT, stripAt, TAB, WORDS } from '../device-scene.js';
import { DEG } from '../lens.js';
import { INK, SHEET_SPECS } from '../sheet-specs.js';

const LAPTOP_SCREENS = ['before', 'arrived'];
const PHONE_SCREENS = ['waiting', 'stored', 'offline'];

const COLOURS = {
  light: { body: '#f6f4fb', shade: '#b9b4cb', dark: '#2a2638', keys: '#dedae9', legend: '#f6f4fb', rule: '#7f7b96', wet: '#a42a4b', dry: '#5a5670', shadow: '#2a2540', depth: 0.34, paper: 1 },
  dark: { body: '#5b5573', shade: '#262235', dark: '#373149', keys: '#3c374f', legend: '#5b5573', rule: '#7d7898', wet: '#f49ab0', dry: '#a7a2bd', shadow: '#050409', depth: 0.6, paper: 0.88 },
};

const roundedBox = Fn(([p, half, radius]) => {
  const q = abs(p).sub(half).add(radius);
  return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(radius);
});
const inside = (sd) => smoothstep(fwidth(sd), fwidth(sd).negate(), sd);

/** A slab with rounded corners and softened edges, its middle at the origin, facing +z. */
function slab(width, height, thickness, radius, bevel = Math.min(0.009, thickness / 3)) {
  const [w, h, r] = [width / 2 - bevel, height / 2 - bevel, Math.max(0.001, radius - bevel)];
  const shape = new Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.absarc(w - r, -h + r, r, -Math.PI / 2, 0);
  shape.lineTo(w, h - r);
  shape.absarc(w - r, h - r, r, 0, Math.PI / 2);
  shape.lineTo(-w + r, h);
  shape.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-w, -h + r);
  shape.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5);
  const geometry = new ExtrudeGeometry(shape, { depth: thickness - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10 });
  return geometry.translate(0, 0, -(thickness - bevel * 2) / 2);
}

function createMaterials() {
  const u = Object.fromEntries(['body', 'shade', 'dark', 'keys', 'legend', 'rule', 'wet', 'dry', 'shadow'].map((name) => [name, uniform(new Color())]));
  Object.assign(u, { depth: uniform(0), paper: uniform(1) });

  /** Matt plastic under one large soft light, above and to the left. */
  const lit = (colour) => {
    const light = clamp(normalWorld.dot(vec3(-0.35, 0.8, 0.5).normalize()).mul(0.74).add(0.3), 0, 1);
    return mix(u.shade, colour, smoothstep(0, 0.92, light));
  };
  const plain = (colour) => {
    const material = new MeshBasicNodeMaterial();
    material.colorNode = lit(colour);
    return material;
  };

  /** Pictures of the app, one over another by share; rounded like the glass they are behind. */
  const screen = (names, [width, height], radius) => {
    const shares = Object.fromEntries(names.map((name, index) => [name, uniform(index === 0 ? 1 : 0)]));
    const pictures = Object.fromEntries(names.map((name) => [name, texture(new Texture())]));
    const material = new MeshBasicNodeMaterial({ transparent: true });
    material.colorNode = Fn(() => {
      const sum = vec3(0).toVar();
      const total = float(0).toVar();
      for (const name of names) {
        sum.addAssign(pictures[name].rgb.mul(shares[name]));
        total.addAssign(shares[name]);
      }
      return sum.div(max(total, 0.001));
    })();
    material.opacityNode = inside(roundedBox(positionGeometry.xy, vec2(width / 2, height / 2), float(radius)));
    return { material, shares, pictures };
  };

  /** The keyboard and the trackpad, printed on the deck. */
  const deck = plain(u.body);
  deck.colorNode = Fn(() => {
    const p = positionGeometry.xy;
    const keyboard = p.sub(vec2(0, 0.2));
    const cell = vec2(0.1035, 0.0915);
    const half = vec2(cell.x.mul(7), cell.y.mul(2.5));
    const key = fract(keyboard.add(half).div(cell)).sub(0.5).mul(cell);
    // The bottom row's middle is the space bar.
    const space = roundedBox(keyboard.sub(vec2(0, cell.y.mul(-2))), vec2(cell.x.mul(2.5).sub(0.007), cell.y.mul(0.5).sub(0.007)), float(0.012));
    const onSpace = step(abs(keyboard.x), cell.x.mul(2.5)).mul(step(keyboard.y, cell.y.mul(-1.5)));
    const keys = mix(roundedBox(key, cell.mul(0.5).sub(0.007), float(0.012)), space, onSpace);
    const board = step(abs(keyboard.x), half.x).mul(step(abs(keyboard.y), half.y));
    const edge = roundedBox(p.sub(vec2(0, -0.31)), vec2(0.27, 0.165), float(0.02));
    const pad = abs(edge).sub(max(0.0012, fwidth(edge).mul(0.7))); // a pixel wide at least
    const colour = lit(u.body).toVar();
    colour.assign(mix(colour, lit(u.keys), inside(keys).mul(board)));
    colour.assign(mix(colour, u.shade, inside(pad).mul(0.8)));
    return colour;
  })();

  /** The soft shadow of something standing on the desk. */
  const shadow = (half, blur, amount) => {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    material.colorNode = u.shadow;
    material.opacityNode = smoothstep(blur, -blur, roundedBox(positionGeometry.xy, vec2(...half), float(blur * 0.6))).mul(u.depth).mul(amount);
    return material;
  };

  /** A registration target: a ring and a cross. */
  const target = (colour) => {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const p = positionGeometry.xy;
    const ring = abs(length(p).sub(0.046));
    const cross = min(max(abs(p.x), abs(p.y).sub(0.086)), max(abs(p.y), abs(p.x).sub(0.086)));
    material.colorNode = colour;
    material.opacityNode = inside(min(ring, cross).sub(0.005));
    return material;
  };

  /** The printed line the devices stand on. */
  const line = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  line.colorNode = u.rule;
  line.opacityNode = inside(abs(positionGeometry.y).sub(0.005));
  return { u, plain, screen, deck, shadow, target, line };
}

/** A piece of paper with words on it. Tabs are square at the foot, where they go behind a device. */
function createPaper([width, height], { u }, { words, weight, size, family, ink, colour, foot = 0 }) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * 1440);
  canvas.height = Math.round(height * 1440);
  const print = new CanvasTexture(canvas);
  const font = `${weight} 16px ${family}`; // drawn enlarged: the letters keep their shapes for reading sizes
  const draw = () => {
    const context = canvas.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.scale(size / 16, size / 16);
    context.font = font;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(words, (canvas.width / 2 / size) * 16, ((canvas.height * 0.54) / size) * 16);
    print.needsUpdate = true;
  };
  draw();
  void document.fonts.load(font, words).then(draw);
  const tint = uniform(0); // towards the ink of words it holds
  const shown = uniform(1);
  const material = new MeshBasicNodeMaterial({ transparent: true });
  const paper = mix(uniform(new Color(colour)), uniform(new Color(SHEET_SPECS.ana.wet)), tint.mul(0.35)).mul(u.paper);
  material.colorNode = mix(paper, uniform(new Color(ink)), texture(print).a);
  material.opacityNode = inside(roundedBox(positionGeometry.xy.add(vec2(0, foot)), vec2(width / 2, height / 2 + foot), float(0.014))).mul(shown);
  return { mesh: new Mesh(new PlaneGeometry(width, height), material), tint, shown, dispose: () => print.dispose() };
}

/** Puts a mesh where the HTML drawing puts the same flat face (device-scene.js). */
const across = new Vector3();
const up = new Vector3();
const out = new Vector3();
const basis = new Matrix4();
function putFace(mesh, face) {
  across.set(...face.across);
  up.set(...face.down).negate();
  const scale = across.length();
  out.crossVectors(across, up).divideScalar(scale * scale);
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(across.divideScalar(scale), up.divideScalar(scale), out));
  mesh.scale.setScalar(scale);
  mesh.position.set(...face.origin);
}

/** Lets the browser do what else is waiting. */
const breath = () => new Promise((resolve) => setTimeout(resolve));

const lying = (mesh, x, y, z) => {
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
};
const upright = (tilt = 0) => {
  const group = new Group();
  group.rotation.order = 'YXZ';
  group.rotation.x = -tilt * DEG;
  return group;
};

/**
 * @param {HTMLElement} host  the canvas is added to it, and removed by dispose()
 * @param {{ narrow: boolean, forceWebGL?: boolean, onLost: () => void }} options
 */
export async function createDevices(host, { narrow, forceWebGL = false, onLost }) {
  const renderer = new WebGPURenderer({ antialias: true, alpha: true, forceWebGL });
  await renderer.init();
  renderer.onDeviceLost = onLost;
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const materials = createMaterials();
  const { u } = materials;
  const scene = new Scene();
  const camera = new PerspectiveCamera(15, 1, 0.1, 30);
  const layout = layoutFor(narrow);
  const add = (parent, geometry, material) => {
    const mesh = new Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  };
  const body = materials.plain(u.body);
  const dark = materials.plain(u.dark);

  // The laptop.
  const laptop = upright();
  laptop.position.set(layout.laptop.x, 0, layout.laptop.z);
  laptop.rotation.y = layout.laptop.yaw * DEG;
  lying(add(laptop, slab(LAPTOP.width, LAPTOP.depth, LAPTOP.base, 0.06), body), 0, LAPTOP.base / 2, 0);
  lying(add(laptop, new PlaneGeometry(LAPTOP.width - 0.05, LAPTOP.depth - 0.05), materials.deck), 0, LAPTOP.base + 0.0008, 0);
  const lid = upright(LAPTOP.tilt);
  lid.position.set(0, LAPTOP.base, -LAPTOP.depth / 2);
  laptop.add(lid);
  add(lid, slab(LAPTOP.width, LAPTOP.lid, LAPTOP.lidThickness, 0.05), dark).position.set(0, LAPTOP.lid / 2, -LAPTOP.lidThickness / 2 - 0.002);
  const page = materials.screen(LAPTOP_SCREENS, LAPTOP.screen, 0.016);
  add(lid, new PlaneGeometry(...LAPTOP.screen), page.material).position.set(0, LAPTOP.lid / 2, 0.001);

  // The server: a stack of shelves.
  const server = upright();
  server.position.set(layout.server.x, 0, layout.server.z);
  server.rotation.y = layout.server.yaw * DEG;
  const shelf = slab(SERVER.width, SERVER.depth, SERVER.shelf, 0.018, 0.005);
  const spine = slab(SERVER.width - 0.03, SERVER.depth - 0.03, SERVER_HEIGHT - 0.02, 0.012);
  lying(add(server, spine, dark), 0, SERVER_HEIGHT / 2, 0);
  for (let index = 0; index < SERVER.shelves; index += 1) lying(add(server, shelf, body), 0, SERVER.shelf / 2 + index * (SERVER.shelf + SERVER.gap), 0);

  // The phone, leaning back a little.
  const phone = upright(PHONE.tilt);
  add(phone, slab(PHONE.width, PHONE.height, PHONE.thickness, 0.056), dark).position.set(0, PHONE.height / 2, -PHONE.thickness / 2);
  const glass = materials.screen(PHONE_SCREENS, PHONE.screen, 0.044);
  add(phone, new PlaneGeometry(...PHONE.screen), glass.material).position.set(0, PHONE.height / 2, 0.001);

  const tab = (words, sheet) => createPaper([TAB.width, TAB.height], materials, { words, weight: 650, size: 58, family: '"Atkinson Hyperlegible Next Variable", "Segoe UI", system-ui, sans-serif', ink: INK, colour: SHEET_SPECS[sheet].tabPaper, foot: 0.03 });
  const tabs = { laptop: tab('Ana’s laptop', 'ana'), server: tab('Server', 'key'), phone: tab('Ana’s phone', 'ana') };
  tabs.laptop.mesh.position.set(LAPTOP.width / 2 - 0.28, LAPTOP.lid + TAB.height / 2 - 0.006, -LAPTOP.lidThickness);
  lid.add(tabs.laptop.mesh);
  tabs.server.mesh.position.set(0, SERVER_HEIGHT + TAB.height / 2, -SERVER.depth / 2);
  server.add(tabs.server.mesh);
  tabs.phone.mesh.position.set(0, PHONE.height + TAB.height / 2 - 0.006, -PHONE.thickness);
  phone.add(tabs.phone.mesh);

  // Ana's new line: on its way, and flagged on each screen that has it.
  const strip = createPaper([WORDS.width, WORDS.height], materials, { words: WORDS.text, weight: 600, size: 60, family: '"Literata Variable", "Iowan Old Style", Georgia, serif', ink: SHEET_SPECS.ana.wet, colour: SHEET_SPECS.ana.tabPaper });
  strip.mesh.renderOrder = 10;
  strip.mesh.material.depthTest = false; // it lies on the screens it touches, never in them
  strip.mesh.material.depthWrite = false;
  const flagInk = uniform(new Color());
  const flag = () => {
    const material = new MeshBasicNodeMaterial({ transparent: true });
    const shown = uniform(1);
    material.colorNode = flagInk;
    material.opacityNode = inside(roundedBox(positionGeometry.xy, vec2(FLAG.width / 2, FLAG.height / 2), float(0.006))).mul(shown);
    material.depthWrite = false;
    const mesh = new Mesh(new PlaneGeometry(FLAG.width, FLAG.height), material);
    mesh.renderOrder = 9; // after the screens, or it would blend with the dark behind them
    return { mesh, shown };
  };
  const flags = { laptopFlag: flag(), phoneFlag: flag() };

  // On the desk: the line, a mark for each device, the phone's own mark, and the shadows.
  const desk = new Group();
  lying(add(desk, new PlaneGeometry(layout.phone.x - layout.laptop.mark, 0.06), materials.line), (layout.phone.x + layout.laptop.mark) / 2, 0.001, layout.line).renderOrder = 2;
  const printed = materials.target(u.rule);
  for (const x of [layout.laptop.mark, layout.server.x, layout.phone.x]) lying(add(desk, new PlaneGeometry(MARK, MARK), printed), x, 0.0014, layout.line).renderOrder = 3;
  const mark = lying(add(desk, new PlaneGeometry(MARK, MARK), materials.target(flagInk)), 0, 0.0018, 0);
  mark.renderOrder = 4;
  const cast = (parent, [w, d], blur, amount, x = 0, z = 0) => {
    const margin = blur * 2;
    const mesh = lying(add(parent, new PlaneGeometry(w + margin * 2, d + margin * 2), materials.shadow([w / 2, d / 2], blur, amount)), x, 0.0006, z);
    mesh.renderOrder = 1;
  };
  const onDesk = ({ x, z, yaw }) => {
    const group = upright();
    group.position.set(x, 0, z);
    group.rotation.y = yaw * DEG;
    desk.add(group);
    return group;
  };
  const underLaptop = onDesk(layout.laptop);
  cast(underLaptop, [LAPTOP.width, LAPTOP.depth], 0.03, 0.8);
  cast(underLaptop, [LAPTOP.width, LAPTOP.depth], 0.2, 0.7, 0.05, 0.03);
  const underServer = onDesk(layout.server);
  cast(underServer, [SERVER.width, SERVER.depth], 0.025, 0.8);
  cast(underServer, [SERVER.width, SERVER.depth], 0.14, 0.8, 0.06, 0.02);
  const underPhone = onDesk(layout.phone);
  cast(underPhone, [PHONE.width, 0.04], 0.02, 0.9);
  cast(underPhone, [PHONE.width, 0.24], 0.12, 0.8, 0.05, -0.12);
  scene.add(desk, laptop, server, phone, strip.mesh, flags.laptopFlag.mesh, flags.phoneFlag.mesh);

  const loaded = new Map(); // theme -> { name: Texture }
  const load = (theme) => {
    if (!loaded.has(theme)) {
      const names = [['before', 'laptop-before'], ['arrived', 'laptop-after'], ...PHONE_SCREENS.map((name) => [name, `phone-${name}`])];
      loaded.set(
        theme,
        Promise.all(
          names.map(async ([name, file]) => {
            const response = await fetch(`/landing/${file}-${theme}.webp`);
            if (!response.ok) throw new Error(`The picture ${file}-${theme} did not load (${response.status})`);
            // Decoded away from the page's own thread, which decoding an <img> here would hold up.
            const picture = new Texture(await createImageBitmap(await response.blob(), { imageOrientation: 'flipY' }));
            Object.assign(picture, { flipY: false, needsUpdate: true, colorSpace: SRGBColorSpace, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 });
            return [name, picture];
          }),
        ).then(Object.fromEntries),
      );
    }
    return loaded.get(theme);
  };

  let size = { width: 1, height: 1 };
  const wetColour = new Color();
  const dryColour = new Color();
  let disposed = false;
  let wanted = null; // the theme last asked for
  host.append(renderer.domElement);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';

  return {
    backend: renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2',

    resize(next) {
      size = next;
      renderer.setSize(size.width, size.height, false);
      camera.aspect = size.width / size.height;
    },

    /** Gets everything ready for the first frame, a piece at a time so that the page can go on. */
    async prepare(theme) {
      await this.setTheme(theme);
      for (const picture of Object.values(await load(theme))) {
        await breath();
        if (disposed) return;
        renderer.initTexture(picture);
      }
      await breath();
      if (!disposed) await renderer.compileAsync(scene, camera);
    },

    /** Resolves when the theme's pictures are on the screens. */
    async setTheme(theme) {
      wanted = theme;
      const pictures = await load(theme);
      if (disposed || wanted !== theme) return;
      for (const [name, picture] of Object.entries(pictures)) (page.pictures[name] ?? glass.pictures[name]).value = picture;
      const colours = COLOURS[theme];
      for (const [name, value] of Object.entries(colours)) {
        if (typeof value === 'number') u[name].value = value;
        else u[name].value.set(value);
      }
      wetColour.set(colours.wet);
      dryColour.set(colours.dry);
    },

    /** @param {typeof import('../device-scene.js').OPENING} now  @param {{ px: number, py: number }} lean */
    draw(now, lean) {
      const lens = lensForStage(size, narrow, lean);
      camera.fov = lens.fov;
      camera.position.set(...lens.eye);
      camera.lookAt(...lens.target);
      camera.updateProjectionMatrix();

      const stand = phoneAt(now.slip, narrow);
      for (const group of [phone, underPhone]) {
        group.position.set(stand.x, 0, stand.z);
        group.rotation.y = stand.yaw * DEG;
        group.scale.setScalar(stand.scale);
      }
      mark.position.set(stand.x, 0.0018, layout.line + stand.z - layout.phone.z);
      flagInk.value.lerpColors(dryColour, wetColour, Math.min(1, now.waiting));
      for (const name of PHONE_SCREENS) glass.shares[name].value = now[name];
      page.shares.before.value = 1 - now.arrived;
      page.shares.arrived.value = now.arrived;
      tabs.server.tint.value = now.carrying;
      const faces = facesFor(now.slip, narrow);
      for (const [name, { mesh }] of Object.entries(flags)) putFace(mesh, faces[name]);
      flags.laptopFlag.shown.value = now.arrived;
      flags.laptopFlag.mesh.visible = now.arrived > 0;
      strip.shown.value = now.paper;
      strip.mesh.visible = now.paper > 0;
      putFace(strip.mesh, stripAt(now.words, now.slip, narrow));
      renderer.render(scene, camera);
    },

    dispose() {
      disposed = true;
      for (const pictures of loaded.values()) void pictures.then((all) => Object.values(all).forEach((picture) => picture.dispose()), () => {});
      [...Object.values(tabs), strip].forEach((paper) => paper.dispose());
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
