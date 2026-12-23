// Universal no-op stand-in for three.js so the React UI can be smoke-tested headless without the CDN.
const handler = {
  get(t, k) {
    if (k === Symbol.toPrimitive) return () => 0;
    if (k === 'then') return undefined;
    if (k === Symbol.iterator) return function* () {};
    if (k in t) return t[k];
    if (k === 'parent') return t.__parent || null;
    if (k === 'domElement') return (t[k] = document.createElement('canvas'));
    if (k === 'length' || k === 'count') return 0;
    if (k === 'visible' || k === 'enabled') return true;
    return (t[k] = mk());
  },
  set(t, k, v) { t[k] = v; return true; },
  apply() { return mk(); },
  construct() { return mk(); },
};
function mk() { const f = function () {}; return new Proxy(f, handler); }
const M = mk();
export default M;
export const WebGLRenderer = mk(), Scene = mk(), PerspectiveCamera = mk(), Group = mk(), Vector2 = mk(), Vector3 = mk(), Color = mk(), Mesh = mk(), BoxGeometry = mk(), CylinderGeometry = mk(), IcosahedronGeometry = mk(), MeshStandardMaterial = mk(), LineBasicMaterial = mk(), LineSegments = mk(), EdgesGeometry = mk(), CanvasTexture = mk(), Shape = mk(), ShapeGeometry = mk(), ExtrudeGeometry = mk(), LineLoop = mk(), Line = mk(), BufferGeometry = mk(), Float32BufferAttribute = mk(), BufferAttribute = mk(), Sprite = mk(), SpriteMaterial = mk(), SphereGeometry = mk(), ConeGeometry = mk(), MeshBasicMaterial = mk(), OctahedronGeometry = mk(), TorusGeometry = mk(), CircleGeometry = mk(), PlaneGeometry = mk(), HemisphereLight = mk(), AmbientLight = mk(), DirectionalLight = mk(), PointLight = mk(), GridHelper = mk(), Fog = mk(), Raycaster = mk(), Box3 = mk(), Spherical = mk(), Object3D = mk(), Points = mk(), PointsMaterial = mk(), LineDashedMaterial = mk(), Matrix4 = mk(), TextureLoader = mk(), MathUtils = mk(), CatmullRomCurve3 = mk(), TubeGeometry = mk(), Clock = mk(), Path = mk(), RingGeometry = mk(), Plane = mk(), WebGLRenderTarget = mk();
export const SRGBColorSpace = 1, PCFSoftShadowMap = 1, ACESFilmicToneMapping = 1, NoToneMapping = 0, DoubleSide = 2, AdditiveBlending = 2, HalfFloatType = 1016;
export const OrbitControls = mk(), EffectComposer = mk(), RenderPass = mk(), UnrealBloomPass = mk(), OutputPass = mk();
