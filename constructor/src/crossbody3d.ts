// KYN · Urban Crossbody en 3D: una sola tira que se enhebra de corrido y al final
// se la pone el personaje.
//
// Todo se describe en coordenadas "de la tira", en mm:
//   s = distancia a lo largo de la tira, desde la barra del anillo D
//   h = altura sobre la mesa (las capas del doblez)
//   z = a lo ancho
// `mapear` convierte eso al mundo: recta mientras se arma, círculo al cerrar y,
// por último, la vuelta alrededor del cuerpo.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
// Por dónde cae la correa sobre el personaje, ya calculado contra su cuerpo
// (tensión + colisión): puntos `p` y normal hacia fuera `n`, en coordenadas
// del modelo. Si cambia el personaje hay que volver a calcularlo.
import CAIDA from './crossbody-vueltas.json';
import CAIDA_LISTON from './crossbody-vueltas-liston.json';
import CAIDA_VESTIDO from './crossbody-vueltas-vestido.json';

// cada cuerpo: su modelo y por dónde le cae la correa
const CUERPOS = {
  hoodie: { modelo: 'personaje-lila', caida: CAIDA },
  liston: { modelo: 'personaje-liston', caida: CAIDA_LISTON },
  vestido: { modelo: 'personaje-vestido', caida: CAIDA_VESTIDO },
};
export type Cuerpo = keyof typeof CUERPOS;

export const TIRA_MM = 1700;
// Lo que se comen dobleces y puntas (estimado, falta medirlo en una pieza real).
const DOBLECES_MM = 170;
const UTIL = TIRA_MM - DOBLECES_MM; // = a + 2b  (a: D→slider, b: slider→gancho)
const B_MIN = 150;
const A_MIN = 80;
export const LARGO_MAX = UTIL - B_MIN;
export const LARGO_MIN = UTIL - (UTIL - A_MIN) / 2;

export type Modo = 'crossbody' | 'cintura';
// segundos de cada tramo: anillo D, slider de 2, slider de 1 y gancho,
// regreso, punta, cierre y ponérselo
const DURA = [1.8, 2.4, 1.8, 2.4, 2.4, 1.8, 2.8];
const CIERRE = 5;
const PUESTO = 6;
// el modelo mide 1.9 unidades de alto: ella, 1.65 m
const MM = 868;

const HUECO = 58; // lo que añaden anillo D y gancho al cerrar el círculo
const N = 2400; // muestras a lo largo del recorrido
const suave = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

type Pieza = { obj: THREE.Group; s: () => number; h: number; cae: number };

export async function montarCrossbody(
  canvas: HTMLCanvasElement,
  opts: {
    color: string;
    alCambiar: (puesto: boolean) => void;
    // el tema de la tienda no tiene carpetas: ahí los archivos cambian de URL
    modelUrl?: (archivo: string) => string;
    dracoPath?: string;
    cuerpo?: Cuerpo;
  },
) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  const luz = new THREE.DirectionalLight('#FFFFFF', 0.5);
  luz.position.set(1, 3, 2);
  scene.add(luz);

  const camera = new THREE.PerspectiveCamera(34, 1, 1, 20000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.zoomToCursor = true;
  controls.minDistance = 60;
  controls.maxDistance = 4000;

  const draco = new DRACOLoader().setDecoderPath(opts.dracoPath ?? '/draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  async function modelo(nombre: string) {
    const g = (await loader.loadAsync(opts.modelUrl?.(`${nombre}.glb`) ?? `/models/${nombre}.glb`)).scene;
    g.position.sub(new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()));
    const w = new THREE.Group();
    w.add(g);
    return w;
  }
  let cuerpo: Cuerpo = opts.cuerpo ?? 'hoodie';
  let [mSlider, mD, mOval, mGancho, ella] = await Promise.all(
    ['eslabon-infinito', 'd-ring', 'eslabon-ovalado', 'mosqueton-gatillo', CUERPOS[cuerpo].modelo].map(modelo),
  );

  function girarPunta(grupo: THREE.Group, desde: number, angulo: number) {
    grupo.updateMatrixWorld(true);
    const [c, sn] = [Math.cos(angulo), Math.sin(angulo)];
    const partes: THREE.Mesh[] = [];
    grupo.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const geo = m.geometry.clone();
      for (const nombre of ['position', 'normal']) {
        // a flotantes: draco puede traerlos como enteros y no aguantan la matriz
        const a = geo.getAttribute(nombre);
        const f = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
        geo.setAttribute(nombre, new THREE.BufferAttribute(f, 3));
      }
      geo.applyMatrix4(m.matrixWorld);
      const p = geo.getAttribute('position');
      const n = geo.getAttribute('normal');
      for (let i = 0; i < p.count; i++) {
        if (p.getX(i) <= desde) continue;
        p.setXYZ(i, p.getX(i), c * p.getY(i) - sn * p.getZ(i), sn * p.getY(i) + c * p.getZ(i));
        n.setXYZ(i, n.getX(i), c * n.getY(i) - sn * n.getZ(i), sn * n.getY(i) + c * n.getZ(i));
      }
      partes.push(new THREE.Mesh(geo, m.material));
    });
    grupo.position.set(0, 0, 0);
    grupo.quaternion.identity();
    grupo.scale.setScalar(1);
    grupo.clear();
    grupo.add(...partes);
  }

  // ---- herrajes, cada uno en coordenadas de la tira alrededor de su s ----
  const envolver = (hijo: THREE.Object3D) => {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    g.add(hijo);
    scene.add(g);
    return g;
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  mSlider.scale.setScalar(163);
  mD.scale.setScalar(105);
  mD.rotation.y = Math.PI / 2;
  mD.position.set(-9.9, 0, 0);
  mOval.scale.setScalar(160);
  mOval.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)));
  mGancho.scale.setScalar(25);
  mGancho.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(-1, 0, 0), V(0, -1, 0)));
  mGancho.position.set(22, 0, 2.6);
  // Como en un mosquetón con destorcedor: la punta se gira para abrazar la barra
  // del anillo D (un lado pasa por arriba y otro por abajo); la argolla de la
  // correa se queda plana. Planos los dos se ven juntos, pero sin cerrar.
  girarPunta(mGancho, 15.7, (55 * Math.PI) / 180);

  const oro = new THREE.MeshStandardMaterial({ color: '#d8b36a', metalness: 1, roughness: 0.25 });
  const ranura = new THREE.MeshStandardMaterial({ color: '#5a4520', metalness: 0.6, roughness: 0.5 });
  function tornillo(hArriba: number, hAbajo: number) {
    const g = new THREE.Group();
    for (const [h, lado] of [[hArriba, 1], [hAbajo, -1]]) {
      const cabeza = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 1.4, 40), oro);
      cabeza.position.y = h;
      const raya = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.2, 1), ranura);
      raya.position.y = h + lado * 0.75;
      g.add(cabeza, raya);
    }
    return g;
  }

  // ---- largo ----
  let largo = 1300;
  // En la cintura de la muñeca la vuelta es más chica que la mínima estimada de
  // la tira (~80 cm): ahí se dibuja con menos correa doblada, sin encimar herrajes.
  const b = () => Math.min(UTIL - largo, largo * 0.7);
  const sSlider = () => largo - b();
  const sOval = () => largo - 34;
  const sGancho = () => largo;

  const anilloD = envolver(mD);
  const gancho = envolver(mGancho);
  const ARCO_D = -20; // centro del alambre en la curva del anillo, desde su barra
  const OJO = 38; // centro del ojo del gancho, desde donde entra la correa

  // `cae` = momento (paso + fracción) en que la pieza baja a su lugar
  const piezas: Pieza[] = [
    { obj: anilloD, s: () => 0, h: -5, cae: 0.0 },
    { obj: envolver(tornillo(-1.2, -9)), s: () => 12, h: 0, cae: 0.45 },
    { obj: envolver(tornillo(-1.6, -9)), s: () => 23, h: 0, cae: 0.6 },
    { obj: envolver(mSlider), s: sSlider, h: 0, cae: 1.0 },
    { obj: envolver(mOval), s: sOval, h: -5.6, cae: 2.0 },
    { obj: gancho, s: sGancho, h: -5.6, cae: 2.15 },
    { obj: envolver(tornillo(-4.4, -9.2)), s: () => sSlider() + 25, h: 0, cae: 4.45 },
    { obj: envolver(tornillo(-4.4, -9.2)), s: () => sSlider() + 36, h: 0, cae: 4.6 },
  ];

  // ---- la tira ----
  const matTira = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.color), roughness: 0.65, specularIntensity: 0.3, side: THREE.DoubleSide,
  });
  const geo = new THREE.BufferGeometry();
  const tira = new THREE.Mesh(geo, matTira);
  tira.frustumCulled = false; // se deforma en cada cuadro
  scene.add(tira);
  let local = new Float32Array(0); // (s, h, z) por vértice
  let hitos: number[] = []; // fracción del recorrido al terminar cada paso
  let puntos: THREE.Vector2[] = [];

  function trazar() {
    const S = sSlider();
    const E = sGancho();
    const K = sOval();
    // los tramos, en el orden en que se arma: cada arreglo es un paso
    const tramos: number[][][] = [
      [[30, -7.7], [12, -7.7], [3, -7.8], [-2.8, -5], [3, -2.3], [12, -2.6], [30, -3.6]],
      [[S - 30, -3.6], [S - 14.7, -3.6], [S - 8, -1.5], [S - 4.8, 3], [S - 2.8, 5.6], [S, 6.4],
        [S + 2.8, 5.6], [S + 4.8, 3], [S + 8, -1.5], [S + 14.7, -3.6], [S + 30, -3.6]],
      [[K - 20, -3.9], [K - 8, -4.6], [K + 8, -4.6], [E - 10, -3.6], [E, -3], [E + 2.8, -5.6]],
      [[E, -8.2], [E - 10, -7.6], [K + 8, -6.7], [K - 8, -6.7], [K - 20, -7.6], [S + 45, -7.9]],
      // la punta entra primero por el orificio de más lejos y sale por el primero:
      // así queda por dentro sin cruzarse con la tira que regresa
      [[S + 25, -7.9], [S + 8, -7.9], [S - 1, -7.6], [S - 6, -5], [S - 5, 0], [S - 2.6, 3.2], [S, 4],
        [S + 2.6, 3.2], [S + 5, 0], [S + 7, -3.6], [S + 13, -5.6], [S + 22, -5.8], [S + 32, -5.8], [S + 43, -5.8]],
    ];
    const todos = tramos.flat().map(([x, y]) => V(x, y, 0));
    const curva = new THREE.CatmullRomCurve3(todos, false, 'centripetal');
    curva.arcLengthDivisions = 6000;
    puntos = curva.getSpacedPoints(N).map((p) => new THREE.Vector2(p.x, p.y));

    const largos = curva.getLengths(6000);
    const total = largos[largos.length - 1];
    let n = 0;
    hitos = [0, ...tramos.map((t) => {
      n += t.length;
      const u = (n - 1) / (todos.length - 1);
      return largos[Math.round(u * 6000)] / total;
    })];

    const sec = [[-9.5, 0.9], [9.5, 0.9], [9.5, 0.9], [9.5, -0.9], [9.5, -0.9], [-9.5, -0.9], [-9.5, -0.9], [-9.5, 0.9]];
    local = new Float32Array((N + 1) * 8 * 3);
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const p = puntos[i];
      const t = puntos[Math.min(N, i + 1)].clone().sub(puntos[Math.max(0, i - 1)]).normalize();
      sec.forEach(([z, o], k) => local.set([p.x - t.y * o, p.y + t.x * o, z], (i * 8 + k) * 3));
      if (i < N) for (let k = 0; k < 8; k += 2) {
        const q = i * 8 + k;
        idx.push(q, q + 8, q + 1, q + 1, q + 8, q + 9);
      }
    }
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(local.length), 3));
  }

  // ---- el personaje ----
  // Queda debajo de la mesa de armado, centrado en el círculo: así la correa
  // ya cerrada le baja por encima de la cabeza.
  const centroZ = (1300 + HUECO) / (2 * Math.PI);
  const lugar = V(0, -0.951 * MM - 140, centroZ);
  function parar(g: THREE.Group) {
    g.scale.setScalar(MM);
    g.position.copy(lugar);
    g.visible = false;
    scene.add(g);
  }
  parar(ella);
  scene.add(new THREE.HemisphereLight('#ffffff', '#6a5a50', 0.7));
  // coordenadas del modelo (antes de escalar) → mundo
  const enElla = (x: number, y: number, z: number) => V(x, y, z).multiplyScalar(MM).add(lugar);

  function vuelta(d: { p: number[][]; n: number[][] }) {
    const orden = d.p.map(([x, y, z]) => enElla(x, y, z));
    const fuera = d.n.map(([x, y, z]) => V(x, y, z));
    const perimetro = orden.reduce((t, a, i) => t + a.distanceTo(orden[(i + 1) % orden.length]), 0);
    return { orden, fuera, perimetro };
  }
  const recorrido = (c: Cuerpo) => ({
    crossbody: vuelta(CUERPOS[c].caida.crossbody),
    cintura: vuelta(CUERPOS[c].caida.cintura),
  });
  let vueltas = recorrido(cuerpo);

  // ---- de la tira al mundo ----
  let cierre = 0; // 0 recta, 1 círculo cerrado
  let puesto = false;
  let holgura = 0; // mm que le faltan para asentarse sobre el cuerpo
  let modo: Modo = 'crossbody';
  // ya puesta va plana contra el cuerpo: torcida, el canto se le enterraría
  const giro = (s: number) => (puesto ? 0 : cierre * (Math.PI / 2) * suave(1 - Math.abs(s) / 160)); // torsión junto al anillo D
  function marco(s: number) {
    const C = largo + HUECO;
    const medio = -12 + C / 2;
    const k = (cierre * Math.PI * 2) / C;
    const th = k * (s - medio);
    const x = k > 1e-7 ? Math.sin(th) / k : s - medio;
    const zc = k > 1e-7 ? (1 - Math.cos(th)) / k : 0;
    return { x, zc, c: Math.cos(th), sn: Math.sin(th) };
  }
  // punto y ejes de la vuelta sobre el cuerpo, a la distancia s de la tira
  function enCuerpo(s: number) {
    const v = vueltas[modo];
    const M = v.orden.length;
    const f = ((((s + 12) / (largo + HUECO)) % 1) + 1) % 1;
    const i = Math.floor(f * M) % M;
    const k = f * M - Math.floor(f * M);
    const j = (i + 1) % M;
    const p = v.orden[i].clone().lerp(v.orden[j], k);
    const t = v.orden[(i + 3) % M].clone().sub(v.orden[(i - 2 + M) % M]).normalize();
    const fuera = v.fuera[i].clone().lerp(v.fuera[j], k);
    fuera.addScaledVector(t, -fuera.dot(t)).normalize();
    return { p, t, fuera, ancho: t.clone().cross(fuera) };
  }
  function mapear(s: number, h: number, z: number, out: THREE.Vector3) {
    const a = giro(s);
    const h0 = h + 5;
    const h2 = -5 + h0 * Math.cos(a) - z * Math.sin(a);
    const z2 = h0 * Math.sin(a) + z * Math.cos(a);
    if (puesto) {
      const c = enCuerpo(s);
      return out.copy(c.p).addScaledVector(c.fuera, h2 + 8 + holgura).addScaledVector(c.ancho, z2);
    }
    const m = marco(s);
    return out.set(m.x - m.sn * z2, h2, m.zc + m.c * z2);
  }
  const base = new THREE.Matrix4();
  const q1 = new THREE.Quaternion();
  function colocar(p: Pieza, caida: number) {
    const s = p.s();
    const a = giro(s);
    const m = marco(s);
    q1.setFromRotationMatrix(base.makeBasis(V(m.c, 0, m.sn), V(0, 1, 0), V(-m.sn, 0, m.c)));
    if (puesto) {
      const c = enCuerpo(s);
      q1.setFromRotationMatrix(base.makeBasis(c.t, c.fuera, c.ancho));
    }
    const origen = mapear(s, p.h, 0, V(0, 0, 0));
    if (p.obj === gancho && cierre > 0.99) {
      // cerrada, el ojo se ancla a la curva del anillo D: sobre el cuerpo curvo,
      // dos piezas rígidas puestas cada una por su lado se desfasan unos mm
      const meta = V(ARCO_D, 0, 0).applyMatrix4(anilloD.matrix);
      const x = meta.clone().sub(origen).normalize();
      const y = V(0, 1, 0).applyQuaternion(q1);
      y.addScaledVector(x, -y.dot(x)).normalize();
      q1.setFromRotationMatrix(base.makeBasis(x, y, x.clone().cross(y)));
      origen.copy(meta).addScaledVector(x, -OJO);
    }
    base.compose(origen, q1, V(1, 1, 1));
    base.multiply(new THREE.Matrix4().makeRotationX(a)).multiply(new THREE.Matrix4().makeTranslation(0, caida, 0));
    p.obj.matrix.copy(base);
  }

  // ---- animación ----
  let paso = 0;
  let avance = 0; // 0..1 dentro del tramo
  let sigueCamara = true;
  let antes = performance.now();
  const meta = new THREE.Vector3();
  const metaCam = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  controls.addEventListener('start', () => (sigueCamara = false));

  function encuadre() {
    let radio: number;
    if (paso === PUESTO) {
      meta.copy(enElla(0, 0.34, 0));
      radio = 0.66 * MM;
      tmp.set(0.18, 0.12, 1);
    } else if (paso === CIERRE) {
      const R = (largo + HUECO) / (2 * Math.PI);
      meta.set(0, 0, R);
      radio = R * 1.15;
      tmp.set(0, 1, 0.75);
    } else {
      // se sigue la punta de la tira mientras se enhebra
      const f = hitos[paso] + (hitos[paso + 1] - hitos[paso]) * suave(avance);
      const p = puntos[Math.round(f * N)];
      const foco = paso === 0 ? 8 : paso === 4 ? sSlider() + 12 : p.x;
      mapear(foco, -4, 0, meta);
      radio = paso === 0 || paso === 4 ? 52 : paso === 2 ? 75 : 62;
      tmp.set(-0.25, 0.85, 0.7);
    }
    const dist = radio / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1, camera.aspect * 1.4);
    metaCam.copy(tmp).normalize().multiplyScalar(dist).add(meta);
  }

  function cuadro(ahora: number) {
    const dt = Math.min(0.05, (ahora - antes) / 1000);
    antes = ahora;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const px = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * px) || canvas.height !== Math.floor(h * px)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    avance = Math.min(1, avance + dt / DURA[paso]);
    if (avance === 1 && paso < PUESTO) {
      paso++;
      avance = 0;
      if (paso === PUESTO) ponersela();
    }
    const t = paso + avance;
    cierre = paso < CIERRE ? 0 : paso === CIERRE ? suave(avance) : 1;
    puesto = paso === PUESTO;
    holgura = puesto ? (1 - suave(avance)) * 35 : 0;
    ella.visible = puesto;

    const f = paso >= CIERRE ? 1 : hitos[paso] + (hitos[paso + 1] - hitos[paso]) * suave(avance);
    geo.setDrawRange(0, Math.round(f * N) * 24);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < local.length; i += 3) {
      mapear(local[i], local[i + 1], local[i + 2], tmp).toArray(arr, i);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    for (const p of piezas) {
      const k = (t - p.cae) / 0.35;
      p.obj.visible = k > 0;
      if (k > 0) colocar(p, (1 - suave(k)) * 45);
    }

    if (sigueCamara) {
      encuadre();
      const k = 1 - Math.exp(-dt * 4);
      controls.target.lerp(meta, k);
      camera.position.lerp(metaCam, k);
    }
    controls.update();
    renderer.render(scene, camera);
  }

  // corte limpio: de la mesa directo al cuerpo, sin atravesarlo en el camino
  function ponersela() {
    puesto = true;
    sigueCamara = true;
    encuadre();
    controls.target.copy(meta);
    camera.position.copy(metaCam);
    opts.alCambiar(true);
  }
  function repetir() {
    paso = 0;
    avance = 0;
    sigueCamara = true;
    modo = 'crossbody';
    largo = largoPara(modo);
    trazar();
    opts.alCambiar(false);
  }
  // el largo que pide cada vuelta, dentro de lo que da 1.70 m de tira
  function largoPara(m: Modo) {
    const min = m === 'cintura' ? 0 : LARGO_MIN;
    return Math.min(LARGO_MAX, Math.max(min, vueltas[m].perimetro - HUECO));
  }

  repetir();
  encuadre();
  controls.target.copy(meta);
  camera.position.copy(metaCam);
  renderer.setAnimationLoop(() => cuadro(performance.now()));

  // ---- el look: mismo cuerpo, otra textura ----
  type Ropa = { material: THREE.MeshStandardMaterial; original: THREE.Texture | null }[];
  function ropaDe(g: THREE.Group) {
    const lista: Ropa = [];
    g.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (material) lista.push({ material, original: material.map });
    });
    return lista;
  }
  let ropa = ropaDe(ella);
  // ---- otro cuerpo, sin recargar ----
  const cuerpos = new Map<Cuerpo, Promise<{ g: THREE.Group; ropa: Ropa }>>([[cuerpo, Promise.resolve({ g: ella, ropa })]]);
  let turnoCuerpo = 0;
  async function cambiarCuerpo(nuevo: Cuerpo) {
    const turno = ++turnoCuerpo;
    if (!cuerpos.has(nuevo))
      cuerpos.set(
        nuevo,
        modelo(CUERPOS[nuevo].modelo).then((g) => ({ g, ropa: ropaDe(g) })),
      );
    let listo;
    try {
      listo = await cuerpos.get(nuevo)!;
    } catch (e) {
      cuerpos.delete(nuevo);
      throw e;
    }
    if (turno !== turnoCuerpo || nuevo === cuerpo) return;
    scene.remove(ella);
    cuerpo = nuevo;
    ella = listo.g;
    ropa = listo.ropa;
    parar(ella);
    ella.visible = puesto;
    vueltas = recorrido(cuerpo);
    largo = largoPara(modo);
    trazar();
    if (puesto) ponersela();
  }
  const looks = new Map<string, Promise<THREE.Texture>>();
  let pedido = 0;
  async function vestir(url: string | null) {
    const turno = ++pedido;
    let textura: THREE.Texture | null = null;
    if (url) {
      if (!looks.has(url)) looks.set(url, new THREE.TextureLoader().loadAsync(url));
      try {
        textura = await looks.get(url)!;
      } catch (e) {
        looks.delete(url);
        throw e;
      }
    }
    if (turno !== pedido) return; // ya eligieron otro
    for (const { material, original } of ropa) {
      if (textura && original) {
        textura.flipY = original.flipY;
        textura.colorSpace = original.colorSpace;
        textura.wrapS = original.wrapS;
        textura.wrapT = original.wrapT;
        textura.anisotropy = original.anisotropy;
        textura.needsUpdate = true;
      }
      material.map = textura ?? original;
    }
  }

  return {
    vestir,
    cambiarCuerpo,
    repetir,
    pausar: () => renderer.setAnimationLoop(null),
    seguir: () => {
      antes = performance.now();
      renderer.setAnimationLoop(() => cuadro(performance.now()));
    },
    destruir: () => {
      renderer.setAnimationLoop(null);
      renderer.dispose();
    },
    pintar: (hex: string) => matTira.color.set(hex),
    largo: () => largo,
    usar(m: Modo) {
      modo = m;
      largo = largoPara(m);
      trazar();
      // saltar la animación si todavía se estaba armando
      paso = PUESTO;
      avance = 0;
      ponersela();
    },
    enfocar(que: 'todo' | 'gancho' | 'slider') {
      if (que === 'todo') {
        sigueCamara = true;
        return;
      }
      if (!puesto) return;
      sigueCamara = false;
      const s = que === 'slider' ? sSlider() : -12;
      mapear(s, -4, 0, controls.target);
      const c = enCuerpo(s);
      camera.position.copy(controls.target).addScaledVector(c.fuera, 240).add(V(0, 50, 0));
    },
  };
}
