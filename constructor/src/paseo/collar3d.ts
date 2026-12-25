// KYN · El Urban Collar en 3D: la misma tira de biothane y los mismos herrajes
// de la correa, cerrado en redondo. Unidades en mm; el collar queda acostado
// (plano XZ) con la hebilla al frente.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { biothane, cintaGeometry } from './correa3d';
import { tornilloChicago } from './tornillo';

const R = 62; // radio: cuello de ~39 cm
const C = 2 * Math.PI * R;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const suave = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
// punto a `s` mm de la hebilla, a `r` del centro
const en = (s: number, r: number, y = 0) => V(Math.sin(s / R) * r, y, Math.cos(s / R) * r);
const fuera = (s: number) => V(Math.sin(s / R), 0, Math.cos(s / R));
const sigue = (s: number) => V(Math.cos(s / R), 0, -Math.sin(s / R));

export async function armarCollar(opts: { modelUrl?: (archivo: string) => string; dracoPath?: string } = {}) {
  const draco = new DRACOLoader().setDecoderPath(opts.dracoPath ?? '/draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const [hebilla, ojillos, cuadrada] = await Promise.all(
    ['hebilla', 'ojillos', 'argolla-cuadrada'].map(
      async (n) => (await loader.loadAsync(opts.modelUrl?.(`${n}.glb`) ?? `/models/${n}.glb`)).scene,
    ),
  );
  const grupo = new THREE.Group();
  const tira = biothane('#e9c4c0', 'biothane-collar');
  tira.side = THREE.DoubleSide;

  // una tira de `s0` a `s1` siguiendo el radio `r(s)`
  function cinta(s0: number, s1: number, r: (s: number) => number) {
    const geo = cintaGeometry((s1 - s0) / 1000, 420);
    const a = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      const s = s0 - a.getY(i) * 1000;
      const p = en(s, r(s) + a.getZ(i) * 1000, a.getX(i) * 1000);
      a.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
    grupo.add(new THREE.Mesh(geo, tira));
  }
  // la vuelta completa; la punta pasa por encima de la hebilla
  cinta(0, C + 62, (s) => R + 2.6 * suave((s - (C - 34)) / 30));
  // el regreso del doblez, por dentro
  cinta(0, 80, () => R - 2.1);

  // centra un modelo y lo deja mirando: su x, su y (cara) y su z
  function pieza(m: THREE.Object3D, escala: number, x: THREE.Vector3, y: THREE.Vector3, donde: THREE.Vector3) {
    const caja = new THREE.Box3().setFromObject(m);
    m.position.sub(caja.getCenter(new THREE.Vector3()));
    const g = new THREE.Group();
    g.add(m);
    g.scale.setScalar(escala);
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
    g.position.copy(donde);
    grupo.add(g);
    return g;
  }

  // hebilla: el clavillo apunta hacia donde sale la punta
  pieza(hebilla, 190, sigue(0), fuera(0), en(0, R + 3.4));

  // tornillos Chicago de 11 mm: la ranura por fuera, el barril por dentro
  for (const s of [17, 41]) {
    for (const [tipo, r, lado] of [['macho', R + 1, -1], ['hembra', R - 3.2, 1]] as const) {
      const t = tornilloChicago(tipo, { diametro: 11, cabeza: 1.4, alto: 4.4 });
      // la cara de la cabeza sobre la tira y el poste hacia dentro
      const n = fuera(s).multiplyScalar(lado);
      t.quaternion.setFromUnitVectors(V(0, 1, 0), n);
      t.position.copy(en(s, r)).addScaledVector(n, 2.2 - 0.7);
      grupo.add(t);
    }
  }

  // la argolla cuadrada (tu pieza): abraza el doblez y por ella pasa la punta
  const alto = new THREE.Box3().setFromObject(cuadrada).getSize(new THREE.Vector3()).y;
  const sA = 36;
  pieza(cuadrada, 25 / alto, fuera(sA), V(0, 1, 0), en(sA, R + 0.4)).name = 'argolla';

  // ojillos: solo la mitad del modelo (trae el ojillo y su arandela juntos)
  let origen!: THREE.Mesh;
  ojillos.updateMatrixWorld(true);
  ojillos.traverse((o) => (o as THREE.Mesh).isMesh && (origen = o as THREE.Mesh));
  const geo = origen.geometry.clone().applyMatrix4(origen.matrixWorld);
  const p = geo.getAttribute('position');
  const indice = geo.index ? Array.from(geo.index.array) : Array.from({ length: p.count }, (_, i) => i);
  const solo: number[] = [];
  for (let i = 0; i < indice.length; i += 3) if (p.getX(indice[i]) > 0) solo.push(indice[i], indice[i + 1], indice[i + 2]);
  geo.setIndex(solo);
  const caja = new THREE.Box3();
  for (const i of solo) caja.expandByPoint(V(p.getX(i), p.getY(i), p.getZ(i)));
  const centro = caja.getCenter(new THREE.Vector3());
  geo.translate(-centro.x, -centro.y, -centro.z);
  const k = 8.5 / (caja.max.x - caja.min.x);
  const hueco = new THREE.MeshStandardMaterial({ color: '#2a1d17', roughness: 1 });
  for (let i = -1; i <= 2; i++) {
    const s = C + i * 22;
    const r = R + 2.6 * suave((s - (C - 34)) / 30);
    for (const lado of [1, -1]) {
      const o = new THREE.Mesh(geo, origen.material);
      o.scale.setScalar(k);
      o.quaternion.setFromUnitVectors(V(0, 1, 0), fuera(s).multiplyScalar(lado));
      o.position.copy(en(s, r + lado * 1.1));
      grupo.add(o);
      const h = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), hueco);
      h.quaternion.setFromUnitVectors(V(0, 0, 1), fuera(s).multiplyScalar(lado));
      h.position.copy(en(s, r + lado * 1.08));
      grupo.add(h);
    }
  }

  return { grupo, color: (hex: string) => tira.color.set(hex) };
}

export async function montarCollar(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  const luz = new THREE.DirectionalLight('#ffffff', 0.6);
  luz.position.set(1, 2, 1.5);
  scene.add(luz);
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 3000);
  camera.position.set(110, 190, 310);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 90;
  controls.maxDistance = 600;

  const collar = await armarCollar();
  scene.add(collar.grupo);

  const medir = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // en pantallas angostas, abrir el lente para que quepa entero
    camera.fov = w < h ? 30 / Math.max(0.55, camera.aspect) : 30;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(medir).observe(canvas);
  medir();
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
  return { color: collar.color };
}
