// What `import ... from 'three'` resolves to (vite.config.js alias), for React Three Fiber and
// ShaderGradient. Both need only the classes three's two builds share, so exactly those are named
// here: neither renderer, nor three's whole namespace, comes along with them. The canvases bring
// their own renderer (the light table WebGPURenderer, the sign-in light WebGLRenderer).
// A missing name fails the build, or is `undefined` for `THREE.Name`; add it here.
export {
  ACESFilmicToneMapping,
  AmbientLight,
  BasicShadowMap,
  Box3,
  BoxGeometry,
  BufferGeometry,
  Camera,
  CanvasTexture,
  Clock,
  Color,
  ColorManagement,
  DataTextureLoader,
  DataUtils,
  DoubleSide,
  EquirectangularReflectionMapping,
  EventDispatcher,
  Float32BufferAttribute,
  FloatType,
  Group,
  HalfFloatType,
  IcosahedronGeometry,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Layers,
  Line3,
  LinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NoToneMapping,
  Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  REVISION,
  Raycaster,
  RGBAFormat,
  Spherical,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Sphere,
  SpriteMaterial,
  Uniform,
  UnsignedByteType,
  VSMShadowMap,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WireframeGeometry,
} from 'three/webgpu';

// Plain data and helpers for ShaderGradient's materials, which the WebGPU build does not export.
export { UniformsLib, UniformsUtils } from 'three-webgl';

// ShaderGradient's own canvas patches this; SignInLight.jsx replaces that canvas and patches the
// real one. Named only so the build does not warn about it.
export const ShaderChunk = {};

// React Three Fiber's default when a canvas gives no renderer factory. Ours always give one.
export class WebGLRenderer {
  constructor() {
    throw new Error('Pass a renderer factory to <Canvas gl>; see three-for-r3f.js.');
  }
}
