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
import CAIDA_MONO from './crossbody-vueltas-mono.json';
import { pegar, type Pegado } from './pegar';
// la misma tira de la Urban Leash del constructor: perfil, puntas y textura
import { biothane, cintaGeometry } from './correa3d';
import { armarCollar } from './collar3d';

// cada cuerpo: su modelo y por dónde le cae la correa
const CUERPOS = {
  hoodie: { modelo: 'personaje-lila', caida: CAIDA },
  liston: { modelo: 'personaje-liston', caida: CAIDA_LISTON },
  vestido: { modelo: 'personaje-vestido', caida: CAIDA_VESTIDO },
  mono: { modelo: 'personaje-mono', caida: CAIDA_MONO }, // este trae esqueleto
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
    const { scene: g, animations } = await loader.loadAsync(opts.modelUrl?.(`${nombre}.glb`) ?? `/models/${nombre}.glb`);
    g.userData.clips = animations;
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
  // los cuerpos con esqueleto se animan y la correa los sigue
  const pegados = new Map<THREE.Group, Pegado | null>();
  function vivo(g: THREE.Group) {
    if (!pegados.has(g)) {
      const clip = (g.children[0].userData.clips as THREE.AnimationClip[])[0];
      if (clip) g.traverse((o) => (o.frustumCulled = false));
      pegados.set(g, clip ? pegar(g, clip) : null);
    }
    return pegados.get(g)!;
  }
  let pegado = vivo(ella);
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
  let quieto = false; // de cerca se detiene el balanceo, para verlo bien
  let avance = 0; // 0..1 dentro del tramo
  let sigueCamara = true;
  let antes = performance.now();
  const meta = new THREE.Vector3();
  const metaCam = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  controls.addEventListener('start', () => (sigueCamara = false));
  // la escena del parque: acercamientos fijos a sus detalles (mm)
  type Detalle = 'nombre' | 'collar' | 'asa';
  let detalle: Detalle | null = null;
  const enNombre = new THREE.Vector3();
  const deNombre = new THREE.Vector3(0, 0, 1); // hacia dónde miran las letras
  const enCollar = new THREE.Vector3();
  // de cerca se puede girar arrastrando, poco: lo justo para ver de lado sin
  // asomarse por detrás de las uniones
  const TOPE = 0.7;
  let ladeo = 0;
  let agarrado: number | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!detalle) return;
    agarrado = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (agarrado === null) return;
    ladeo = THREE.MathUtils.clamp(ladeo - (e.clientX - agarrado) * 0.006, -TOPE, TOPE);
    agarrado = e.clientX;
  });
  for (const fin of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(fin, () => (agarrado = null));

  function encuadre() {
    let radio: number;
    if (paso === PUESTO && correa && detalle) {
      meta.copy(detalle === 'nombre' ? enNombre : detalle === 'collar' ? enCollar : asaAbierta ? enAnillo : enMano);
      radio = { nombre: 150, collar: 210, asa: 170 }[detalle];
      tmp.set(detalle === 'collar' ? 0.45 * -ladoPerro : 0.12, 0, 1);
      if (detalle === 'nombre') tmp.copy(deNombre); // de frente a las letras
      tmp.applyAxisAngle(V(0, 1, 0), ladeo);
    } else if (paso === PUESTO && correa) {
      meta.copy(enElla(0.27 * ladoPerro, 0.09, 0)); // Kenna va del lado del anillo D
      radio = Math.max(1.46, 0.84 / camera.aspect) * MM;
      tmp.set(0.12, 0, 1);
    } else if (paso === PUESTO) {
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
    gCorrea.visible = puesto;
    const reloj = quieto ? 0 : ahora / 1000;
    if (correa) moverPerro(reloj);
    if (verAsa && asaT < DURA_ASA) {
      asaT = quietud.matches ? DURA_ASA : Math.min(DURA_ASA, asaT + dt);
      verAsa();
    }
    // cerrada, su puño agarra el asa; la suelta en cuanto sale de la mano
    if (correa) pegado?.agarrar(ladoPerro, 1 - suave(Math.min(1, asaVa / 0.35)));
    const sigue = puesto ? pegado : null;
    const ve = quieto ? 1 : aRatos(reloj, 9.1, 4.2, 0.55);
    pegado?.mirar(correa ? { lado: -0.45 * ve, abajo: 0.2 * ve } : null);
    sigue?.tick(reloj);

    const f = paso >= CIERRE ? 1 : hitos[paso] + (hitos[paso + 1] - hitos[paso]) * suave(avance);
    geo.setDrawRange(0, Math.round(f * N) * 24);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < local.length; i += 3) {
      mapear(local[i], local[i + 1], local[i + 2], tmp);
      sigue?.punto(tmp);
      tmp.toArray(arr, i);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    for (const p of piezas) {
      const k = (t - p.cae) / 0.35;
      p.obj.visible = k > 0;
      if (k > 0) colocar(p, (1 - suave(k)) * 45);
    }
    // al final, ya que todas están en su sitio (el gancho se ancla al anillo D)
    if (sigue) for (const p of piezas) sigue.pieza(p.obj.matrix);
    if (sigue && correa) seguirCorrea();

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
    colgar();
    opts.alCambiar(true);
  }
  function repetir() {
    quieto = false;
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
    pegado = vivo(ella);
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

  // ---- la Urban Leash colgada: el asa abierta pasa por el anillo D ----
  let correa: { corta: string; larga: string } | null = null;
  let ladoPerro = -1;
  const gCorrea = new THREE.Group();
  scene.add(gCorrea);
  const matCorta = biothane('#8795d2', 'biothane-corta');
  const matLarga = biothane('#1f2b43', 'biothane-larga');
  matCorta.side = matLarga.side = THREE.DoubleSide;
  let mPerno: THREE.Group | null = null;
  let mMacho: THREE.Group | null = null;
  let mHembra: THREE.Group | null = null;
  let mCollar: THREE.Group | null = null;
  let mLetras: THREE.Group | null = null;
  let mGancho0: THREE.Group | null = null; // el gatillo sin el quiebre de la crossbody
  // Kenna, con esqueleto: parada (con una patita levantada) y moviendo la cola
  let mPerro: THREE.Group | null = null;
  let meneo: THREE.AnimationMixer | null = null;
  const PERRO_ALTO = 640; // mm, de las patas a las orejas
  const argollaCollar = new THREE.Vector3(); // dónde quedó, en el marco de la perrita

  // Le mide el cuello (la piel alrededor de un corte del hueso) y le ajusta el
  // Urban Collar, con su argolla cuadrada en la garganta. Queda colgado del
  // hueso del cuello, así que la sigue cuando se mueve.
  function vestirCollar(perrita: THREE.Group, collar: THREE.Group) {
    perrita.updateMatrixWorld(true);
    let piel!: THREE.SkinnedMesh;
    perrita.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && (piel = o as THREE.SkinnedMesh));
    const cuello = piel.skeleton.bones.find((b) => b.name === 'neck1')!;
    // la línea del collar en este modelo, medida sobre su perfil: de atrás de
    // las orejas a la garganta (coordenadas del archivo, con las patas en 0)
    const corte = perrita.children[0].localToWorld(V(0.017, 0.485, 0.19));
    const eje = V(0, 0.8, 0.6);
    const garganta = V(0, -0.5, 1);
    garganta.addScaledVector(eje, -garganta.dot(eje)).normalize();
    const lateral = eje.clone().cross(garganta);
    // la piel del cuello en ese corte
    const anillo: THREE.Vector3[] = [];
    const p = new THREE.Vector3();
    for (let i = 0; i < piel.geometry.getAttribute('position').count; i++) {
      piel.getVertexPosition(i, p).applyMatrix4(piel.matrixWorld).sub(corte);
      if (Math.abs(p.dot(eje)) > PERRO_ALTO * 0.025 || p.length() > PERRO_ALTO * 0.2) continue;
      anillo.push(V(p.dot(lateral), 0, p.dot(garganta)));
    }
    const orilla = (v: number[], q: number) => v.sort((a, b) => a - b)[Math.floor((v.length - 1) * q)];
    const medio = (v: number[]) => (orilla(v, 0.04) + orilla(v, 0.96)) / 2;
    const [cu, cw] = [medio(anillo.map((a) => a.x)), medio(anillo.map((a) => a.z))];
    const centro = corte.clone().addScaledVector(lateral, cu).addScaledVector(garganta, cw);
    // hasta dónde llega el pelo en cada dirección (suavizado)
    const N = 36;
    const gajos: number[][] = Array.from({ length: N }, () => []);
    for (const a of anillo) {
      const t = Math.atan2(a.x - cu, a.z - cw) / (2 * Math.PI);
      gajos[Math.floor((t + 1) * N) % N].push(Math.hypot(a.x - cu, a.z - cw));
    }
    const todos = orilla(gajos.flat(), 0.5);
    // metido entre el pelo: que algunos mechones lo tapen, como en la vida real
    let radios = gajos.map((g) => (g.length ? orilla(g, 0.55) : todos));
    for (let v = 0; v < 4; v++) radios = radios.map((r, i) => (r * 2 + radios[(i + 1) % N] + radios[(i + N - 1) % N]) / 4);
    const afuera = Math.max(...[-2, -1, 0, 1].map((i) => orilla(gajos[(i + N) % N].concat(todos), 0.75)));
    const radio = (t: number) => {
      const x = ((t / (2 * Math.PI)) * N - 0.5 + 2 * N) % N;
      const i = Math.floor(x);
      const r = radios[i] + (radios[(i + 1) % N] - radios[i]) * (x - i);
      const alFrente = Math.exp(-((Math.atan2(Math.sin(t), Math.cos(t)) / 0.45) ** 2));
      return r + Math.max(0, afuera - r) * alFrente;
    };
    const GRUESO = 1.15; // proporción del collar respecto a ella
    const amoldar = (q: THREE.Vector3) => {
      const t = Math.atan2(q.x, q.z);
      const r = radio(t) + (Math.hypot(q.x, q.z) - 62) * GRUESO;
      return q.set(Math.sin(t) * r, q.y * GRUESO, Math.cos(t) * r);
    };
    // la argolla (a 36 mm de la hebilla) queda al frente
    const giro = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -36 / 62);
    const ajuste = new THREE.Group();
    for (const o of [...collar.children]) {
      const malla = o as THREE.Mesh;
      if (malla.isMesh && o.position.lengthSq() === 0) {
        // las tiras: se amolda cada punto
        const a = malla.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) {
          amoldar(p.fromBufferAttribute(a, i).applyQuaternion(giro));
          a.setXYZ(i, p.x, p.y, p.z);
        }
        malla.geometry.computeVertexNormals();
        malla.geometry.computeBoundingSphere();
      } else {
        // los herrajes: se mueven a su sitio sin deformarse
        amoldar(o.position.applyQuaternion(giro));
        o.quaternion.premultiply(giro);
        o.scale.multiplyScalar(GRUESO);
        // la argolla sale al frente para que se vea de dónde engancha
        if (o.name === 'argolla') {
          o.scale.multiplyScalar(1.15);
          o.position.z += 6;
        }
      }
      ajuste.add(o);
    }
    ajuste.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(lateral, eje, garganta));
    ajuste.position.copy(centro);
    perrita.attach(ajuste);
    ajuste.updateMatrixWorld(true);
    cuello.attach(ajuste);
    // la barra de afuera de la argolla
    argollaCollar.copy(centro).addScaledVector(garganta, radio(0) + 15).addScaledVector(eje, -3);
  }
  let mirada: ((cuanto: number) => void) | null = null; // la cabeza volteando a verla
  // voltea un rato y vuelve: sube, se queda y baja, cada `periodo` segundos
  const aRatos = (t: number, periodo: number, desfase: number, parte: number) => {
    const u = ((t + desfase) % periodo) / periodo;
    return suave(u / 0.12) * suave((parte - u) / 0.12);
  };
  const moverPerro = (t: number) => {
    meneo?.setTime(t);
    mirada?.(quieto ? 1 : aRatos(t, 7.3, 1.5, 0.66));
  };

  // la tira del constructor (viene recta y en metros) acostada sobre una curva,
  // con la cara hacia `cara`
  // (`caraFin` si la tira va girando hasta quedar de otro lado en la punta)
  function cinta(puntosCurva: THREE.Vector3[], cara: THREE.Vector3, mat: THREE.Material, caraFin = cara, giro = [0.19, 0.81], acostar?: (p: THREE.Vector3, n: THREE.Vector3) => THREE.Vector3) {
    const curva = new THREE.CatmullRomCurve3(puntosCurva, false, 'centripetal');
    const largo = curva.getLength();
    const geo = cintaGeometry(largo / 1000, 260);
    const a = geo.getAttribute('position') as THREE.BufferAttribute;
    // muchos vértices comparten corte: la curva se consulta una vez por corte
    const cortes = new Map<number, { p: THREE.Vector3; ancho: THREE.Vector3; grueso: THREE.Vector3 }>();
    for (let i = 0; i < a.count; i++) {
      const u = Math.min(1, Math.max(0, (-a.getY(i) * 1000) / largo));
      let c = cortes.get(u);
      if (!c) {
        const p = curva.getPointAt(u);
        const t = curva.getTangentAt(u);
        const n = cara.clone().lerp(caraFin, suave((u - giro[0]) / (giro[1] - giro[0])));
        const cara_ = acostar ? acostar(p, n) : n;
        const ancho = t.clone().cross(cara_).setLength(acostar ? cara_.length() : 1);
        const grueso = ancho.clone().cross(t).normalize();
        cortes.set(u, (c = { p, ancho, grueso }));
      }
      const x = a.getX(i) * 1000;
      const z = a.getZ(i) * 1000;
      a.setXYZ(i, c.p.x + c.ancho.x * x + c.grueso.x * z, c.p.y + c.ancho.y * x + c.grueso.y * z, c.p.z + c.ancho.z * x + c.grueso.z * z);
    }
    geo.computeVertexNormals();
    const malla = new THREE.Mesh(geo, mat);
    malla.frustumCulled = false;
    malla.userData.propia = true;
    return malla;
  }
  // tornillo Chicago ya cerrado: una cabeza canalda al ras de cada cara.
  // `medio` es la mitad del grueso de lo que aprieta
  let laton: THREE.Material | null = null;
  const canal = new THREE.MeshStandardMaterial({ color: '#5a4214', roughness: 0.6, metalness: 0.6 });
  function tornilloCorrea(en: THREE.Vector3, normal: THREE.Vector3, medio = 1.3) {
    if (!laton) mMacho!.traverse((o) => (o as THREE.Mesh).isMesh && (laton = (o as THREE.Mesh).material as THREE.Material));
    const g = new THREE.Group();
    for (const lado of [1, -1]) {
      const cabeza = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 1.2, 28), laton!);
      cabeza.rotation.x = (lado * Math.PI) / 2;
      cabeza.position.z = lado * (medio + 0.5);
      const corte = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.9, 0.3), canal);
      corte.position.z = lado * (medio + 1.12);
      cabeza.userData.propia = corte.userData.propia = true;
      g.add(cabeza, corte);
    }
    g.quaternion.setFromUnitVectors(V(0, 0, 1), normal.clone().normalize());
    g.position.copy(en);
    return g;
  }

  // Mosquetones (modelo de 1.9 de alto, ojo arriba y boca abajo, planos en XY):
  // `en` = por dónde pasa la argolla que agarran, `hacia` = de ahí a su ojo,
  // `normal` = la cara del ojo, por donde se dobla la tira. `gira` voltea la
  // boca 90° sobre su eje (el destorcedor lo permite) para abrazar el alambre.
  const OJO_Y = 0.89; // barra del ojo donde abraza la tira
  const BOCA_Y = -0.72; // centro de la boca
  const girados = new Map<THREE.Group, THREE.Group>();
  function mosqueton(base: THREE.Group, bocaX: number, gira: boolean, en: THREE.Vector3, hacia: THREE.Vector3, normal: THREE.Vector3) {
    const k = 75 / 1.9; // 7.5 cm, como en el constructor
    let molde = base;
    if (gira) {
      // girarle la boca cuesta: se hace una vez y las copias comparten la pieza
      molde = girados.get(base)!;
      if (!molde) {
        girados.set(base, (molde = base.clone(true)));
        girarBoca(molde);
      }
    }
    const copia = molde.clone(true);
    copia.visible = true;
    const y = hacia.clone().normalize();
    const z = normal.clone().addScaledVector(y, -normal.dot(y)).normalize();
    const x = y.clone().cross(z);
    const g = new THREE.Group();
    g.add(copia);
    g.scale.setScalar(k);
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const boca = V(gira ? 0 : bocaX, BOCA_Y, gira ? -bocaX : 0).multiplyScalar(k).applyQuaternion(g.quaternion);
    g.position.copy(en).sub(boca);
    return { g, ojo: g.position.clone().addScaledVector(y, OJO_Y * k), y, z };
  }
  // voltea lo que está debajo del destorcedor (y < 0.4 del modelo)
  function girarBoca(g: THREE.Group) {
    g.updateMatrixWorld(true);
    const mallas: THREE.Mesh[] = [];
    g.traverse((o) => (o as THREE.Mesh).isMesh && mallas.push(o as THREE.Mesh));
    const caja = new THREE.Box3().setFromObject(g);
    const medio = caja.getCenter(new THREE.Vector3());
    const corte = medio.y + (caja.max.y - caja.min.y) * 0.21;
    const partes = mallas.map((m) => {
      const a = m.geometry.getAttribute('position');
      const f = new Float32Array(a.count * 3);
      const p = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) {
        p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld);
        if (p.y < corte) p.set(medio.x + (p.z - medio.z), p.y, medio.z - (p.x - medio.x));
        p.toArray(f, i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(f, 3));
      geo.setIndex(m.geometry.index);
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, m.material);
    });
    g.position.set(0, 0, 0);
    g.clear();
    g.add(...partes);
  }
  // la punta de una tira dando la vuelta por el ojo: `a` es la dirección en que
  // se aleja la tira y `n` la cara; devuelve los puntos, del frente hacia atrás
  function doblez(ojo: THREE.Vector3, a: THREE.Vector3, n: THREE.Vector3) {
    const p = (d: number, f: number) => ojo.clone().addScaledVector(a, d).addScaledVector(n, f);
    // dos tornillos a 3.5 y 7.5 cm del doblez, como en la pieza real
    return { vuelta: [p(14, 3), p(2, 3), p(-4, 0), p(2, -3), p(14, -3), p(50, -1.8), p(90, -1.8)], tornillos: [p(35, 0), p(75, 0)] };
  }

  // dónde quedó el anillo D de la crossbody (su arco), en reposo y en vivo
  const argollaReposo = new THREE.Vector3();
  const corrido = new THREE.Vector3();
  function seguirCorrea() {
    corrido.set(ARCO_D, 0, 0).applyMatrix4(anilloD.matrix).sub(argollaReposo);
    for (const o of gCorrea.children) {
      if (o.userData.base) o.position.copy(o.userData.base).addScaledVector(corrido, o.userData.pesa);
      const { reposo, peso } = (o as THREE.Mesh).geometry?.userData ?? {};
      if (!reposo) continue;
      const a = (o as THREE.Mesh).geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++)
        a.setXYZ(i, reposo[i * 3] + corrido.x * peso[i], reposo[i * 3 + 1] + corrido.y * peso[i], reposo[i * 3 + 2] + corrido.z * peso[i]);
      a.needsUpdate = true;
    }
  }
  function movil(m: THREE.Mesh, peso: (p: THREE.Vector3) => number) {
    const a = m.geometry.getAttribute('position');
    const p = new THREE.Vector3();
    m.geometry.userData = {
      reposo: Float32Array.from(a.array as Float32Array),
      peso: Float32Array.from({ length: a.count }, (_, i) => peso(p.fromBufferAttribute(a as THREE.BufferAttribute, i))),
    };
  }

  // Armada como la del constructor: cada punta se dobla por el ojo de su
  // mosquetón y se cierra con tornillo; en la unión las dos tiras van
  // emparedadas, con la barra del anillo D prensada en la costura.
  // cómo cae una correa de largo `L` entre dos puntos, por su propio peso
  // (catenaria); lo que sobra se queda recargado en el piso
  function caida(a: THREE.Vector3, b: THREE.Vector3, L: number, piso: number) {
    const plano = V(b.x - a.x, 0, b.z - a.z);
    const h = Math.max(1, plano.length());
    const v = b.y - a.y;
    const largo = Math.max(L, Math.hypot(h, v) * 1.002);
    const meta = Math.sqrt(largo * largo - v * v);
    let [menor, mayor] = [h / 60, 1e6];
    for (let i = 0; i < 80; i++) {
      const m = Math.sqrt(menor * mayor);
      if (2 * m * Math.sinh(h / (2 * m)) > meta) menor = m;
      else mayor = m;
    }
    const k = menor;
    const x0 = h / 2 - k * Math.atanh(v / largo);
    const base = -k * Math.cosh(x0 / k);
    return Array.from({ length: 41 }, (_, i) => {
      const x = (h * i) / 40;
      const p = a.clone().addScaledVector(plano, i / 40);
      p.y = Math.max(piso, a.y + k * Math.cosh((x - x0) / k) + base);
      return p;
    });
  }
  // puntos de la correa a los que se puede acercar la cámara
  type Foco = { en: THREE.Vector3; desde: THREE.Vector3 };
  const focos: Partial<Record<'cross' | 'union' | 'collar', Foco>> = {};
  // La tira como una cadena de muchas articulaciones: cada tramo conserva su
  // largo, casi no se dobla en corto (el biothane es firme) y cae por su peso
  // hasta quedar quieta. `salida` y `llegada` son las puntas sujetas.
  function cuerda(salida: THREE.Vector3[], llegada: THREE.Vector3[], largo: number, piso: number) {
    const N = 64;
    const tramo = largo / (N - 1);
    const forma = new THREE.CatmullRomCurve3(caida(salida[salida.length - 1], llegada[0], largo, piso));
    const p = Array.from({ length: N }, (_, i) => forma.getPointAt(i / (N - 1)));
    const fijos = new Map<number, THREE.Vector3>();
    salida.forEach((q, i) => fijos.set(i, q));
    llegada.forEach((q, i) => fijos.set(N - llegada.length + i, q));
    const antes = p.map((q) => q.clone());
    const d = new THREE.Vector3();
    const separar = (i: number, j: number, meta: number, soloEmpujar: boolean) => {
      d.subVectors(p[j], p[i]);
      const l = d.length() || 1;
      if (soloEmpujar && l >= meta) return;
      const [a, b] = [fijos.has(i) ? 0 : 1, fijos.has(j) ? 0 : 1];
      if (!a && !b) return;
      d.multiplyScalar((l - meta) / l / (a + b));
      if (a) p[i].add(d);
      if (b) p[j].sub(d);
    };
    for (let paso = 0; paso < 500; paso++) {
      for (let i = 0; i < N; i++) {
        const v = p[i].clone().sub(antes[i]).multiplyScalar(0.9);
        antes[i].copy(p[i]);
        p[i].add(v).y -= 1.2;
        const fijo = fijos.get(i);
        if (fijo) p[i].copy(fijo);
      }
      for (let k = 0; k < 14; k++) {
        for (let i = 0; i < N - 1; i++) separar(i, i + 1, tramo, false);
        for (let i = 0; i < N - 4; i += 1) separar(i, i + 4, tramo * 3.86, true);
        for (const q of p) q.y = Math.max(piso, q.y);
      }
    }
    return p;
  }
  // el asa: abierta y enganchada a la crossbody, o cerrada en su mano
  let asaAbierta = true;
  // Al abrir o cerrar, la correa viaja de su mano al anillo D; ni la cámara ni
  // su brazo se mueven. El gancho va por delante, cada tramo lo sigue un poco
  // tarde, la tira cuelga en el camino y al llegar se mece hasta quedarse quieta
  const VIAJE = 1; // segundos que tarda el gancho
  const RETRASO = 0.07; // cuánto tarde va cada punto respecto al anterior
  const DURA_ASA = VIAJE + 6 * RETRASO + 1.1;
  const quietud = matchMedia('(prefers-reduced-motion: reduce)');
  let asaT = DURA_ASA; // tiempo desde que se tocó; en DURA_ASA ya está quieta
  let asaVa = 1; // dónde va el gancho: 0 en su mano, 1 enganchado
  let verAsa: (() => void) | null = null;
  // dónde va cada uno de los 7 puntos (gancho → unión) y cuánto se desvía
  function pose(t: number, fuera: THREE.Vector3) {
    const es: number[] = [];
    const mov: THREE.Vector3[] = [];
    for (let i = 0; i < 7; i++) {
      const c = THREE.MathUtils.clamp((t - i * RETRASO) / VIAJE, 0, 1);
      const p = c * c * c * (c * (c * 6 - 15) + 10);
      es.push(asaAbierta ? p : 1 - p);
      // las puntas van sujetas; la unión, que cuelga, también se mece
      const w = Math.sin((Math.PI * i) / 6) + (i === 6 ? 0.75 : 0);
      const tau = t - VIAJE * 0.8 - i * RETRASO;
      const fin = 1 - suave((t - DURA_ASA + 0.4) / 0.4);
      const mece = tau > 0 ? Math.sin(tau * Math.PI * 3.4) * Math.exp(-tau * 3.2) * fin : 0;
      mov.push(fuera.clone().multiplyScalar(48 * mece * w).add(V(0, (-75 * Math.sin(Math.PI * p) - 34 * mece) * w, 0)));
    }
    return { es, mov };
  }
  // dónde poner el botón: sobre el gancho (abierta) o sobre su mano (cerrada)
  const enAnillo = new THREE.Vector3();
  const enMano = new THREE.Vector3();
  // El nombre de Kenna con sus letras con mecanismo (KENAI-KYN 0.8, solo los
  // frentes; la placa queda escondida atrás). En mm, a tamaño real, con el
  // centro del canal de la correa en z = 0.
  const rosa = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, flatShading: true });
  // la cara en rosa claro y los cantos un tono abajo, para que se lea el nombre
  const DE_CARA = new THREE.Color('#f7b3cd');
  const DE_CANTO = new THREE.Color('#c8688f');
  function pintarCaras(indexada: THREE.BufferGeometry) {
    const geo = indexada.toNonIndexed();
    const a = geo.getAttribute('position');
    const color = new THREE.Float32BufferAttribute(a.count * 3, 3);
    const tri = new THREE.Triangle();
    const n = new THREE.Vector3();
    for (let i = 0; i < a.count; i += 3) {
      tri.setFromAttributeAndIndices(a as THREE.BufferAttribute, i, i + 1, i + 2).getNormal(n);
      const c = n.z > 0.7 ? DE_CARA : DE_CANTO;
      for (let k = 0; k < 3; k++) color.setXYZ(i + k, c.r, c.g, c.b);
    }
    geo.setAttribute('color', color);
    geo.userData.centro = indexada.userData.centro;
    return geo;
  }
  const AIRE = 3; // entre letra y letra
  function nombreEnTira(tira: THREE.CatmullRomCurve3) {
    mLetras!.updateMatrixWorld(true);
    const partes: THREE.BufferGeometry[] = [];
    let x = 0;
    for (const letra of 'KENNA') {
      const nodo = mLetras!.getObjectByName(letra)!;
      const ancho = nodo.userData.ancho as number;
      nodo.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        // ya en mm y sin cuantizar, corrida a su lugar en la palabra
        const de = m.geometry.getAttribute('position');
        const a = new THREE.Float32BufferAttribute(de.count * 3, 3);
        const v = new THREE.Vector3();
        for (let i = 0; i < de.count; i++) {
          v.set(de.getX(i), de.getY(i), de.getZ(i)).applyMatrix4(m.matrixWorld);
          a.setXYZ(i, v.x + x + ancho / 2, v.y, v.z);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', a);
        geo.setIndex(m.geometry.index);
        geo.userData.centro = x + ancho / 2;
        partes.push(geo);
      });
      x += ancho + AIRE;
    }
    const largo = x - AIRE;
    const total = tira.getLength();
    // en el tramo más recto, para que no se encimen en la curva
    const dobla = (desde: number) => {
      let giro = 0;
      for (let i = 0; i < 10; i++)
        giro += tira.getTangentAt((desde + (largo * i) / 10) / total).angleTo(tira.getTangentAt((desde + (largo * (i + 1)) / 10) / total));
      return giro;
    };
    // ella las usa casi hasta abajo, cerca del collar
    let ini = total - 45 - largo;
    for (let d = ini; d > ini - 60; d -= 10) if (dobla(d) < dobla(ini) - 0.1) ini = d;
    // acostada se lee de izquierda a derecha; parada, de abajo hacia arriba
    const va = tira.getPointAt((ini + largo) / total).sub(tira.getPointAt(ini / total));
    const alReves = Math.abs(va.x) > Math.abs(va.y) * 0.5 ? va.x < 0 : va.y < 0;
    const medio = ini + largo / 2;
    const sentido = alReves ? -1 : 1;
    return partes.map(pintarCaras).map((geo) => {
      // cada letra es rígida: se sienta derecha en su punto de la tira
      const centro = geo.userData.centro as number;
      const u = THREE.MathUtils.clamp((medio + (centro - largo / 2) * sentido) / total, 0, 1);
      const t = tira.getTangentAt(u).multiplyScalar(sentido);
      const n = new THREE.Vector3(0, 0, 1).addScaledVector(t, -t.z).normalize();
      const arriba = n.clone().cross(t).normalize();
      const en = tira.getPointAt(u);
      const a = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        const v = en.clone().addScaledVector(t, a.getX(i) - centro).addScaledVector(arriba, a.getY(i)).addScaledVector(n, a.getZ(i));
        a.setXYZ(i, v.x, v.y, v.z);
      }
      deNombre.copy(n); // todas miran casi igual
      const letras = new THREE.Mesh(geo, rosa);
      letras.frustumCulled = false;
      letras.userData.propia = true;
      return letras;
    });
  }

  function colgar() {
    verAsa = null;
    gCorrea.clear();
    if (!correa || !puesto) return;
    matCorta.color.set(correa.corta);
    matLarga.color.set(correa.larga);
    // en reposo y ya asentada sobre el cuerpo
    const antes = holgura;
    holgura = 0;
    const c0 = enCuerpo(0);
    const argolla = mapear(0, -5, 0, new THREE.Vector3()).addScaledVector(c0.t, ARCO_D);
    const ancho = enCuerpo(ARCO_D).ancho;
    const fuera = enCuerpo(-12).fuera.clone().setY(0).normalize();
    holgura = antes;
    argollaReposo.copy(argolla);
    const lado = Math.sign(argolla.x - lugar.x) || -1;
    ladoPerro = lado;
    const abajo = V(0, -1, 0);

    // asa abierta: su mosquetón abraza el alambre del anillo D, junto al gancho
    // la boca queda de canto a la D: su plano es perpendicular al alambre
    // (`ancho`), así que lo atraviesa y lo abraza
    const agarre = argolla.clone().addScaledVector(fuera, 2).addScaledVector(ancho, -9).addScaledVector(c0.t, 3);
    // cuelga lo que el alambre le permite: con la D acostada (crossbody) cae
    // hacia abajo; con la D parada (cintura) sale hacia el frente
    const caeria = abajo.clone().addScaledVector(ancho, -abajo.dot(ancho));
    const libre = caeria.length();
    const cuelga = caeria.addScaledVector(fuera, 0.12 + (1 - libre) * 1.5).normalize().addScaledVector(ancho, -0.45).normalize();
    const cara = ancho.clone().cross(cuelga).normalize();
    if (cara.dot(fuera) < 0) cara.negate();
    const asa = mosqueton(mPerno!, 0.18, true, agarre, cuelga, cara);
    const piso = lugar.y - 0.953 * MM;
    const giroPerro = -0.75 * lado; // de tres cuartos, hacia ella
    const deLado = V(lado, 0, 0);
    focos.cross = { en: agarre.clone(), desde: fuera.clone().multiplyScalar(230).addScaledVector(deLado, 90).add(V(0, 40, 0)) };
    // Kenna a su lado; en espejo si hace falta, para que voltee hacia ella
    let argollaPerro = asa.ojo.clone().add(V(lado * 370, -450, 0));
    if (mPerro) {
      if (!meneo) {
        mPerro.traverse((o) => (o.frustumCulled = false));
        mPerro.scale.setScalar(1);
        mPerro.position.set(0, 0, 0);
        const caja = new THREE.Box3().setFromObject(mPerro);
        mPerro.userData.alto = caja.getSize(new THREE.Vector3()).y;
        // el origen al centro de su cuerpo
        mPerro.children[0].position.sub(caja.getCenter(new THREE.Vector3()));
        meneo = new THREE.AnimationMixer(mPerro.children[0]);
        const clip = (mPerro.children[0].userData.clips as THREE.AnimationClip[]).find((c) => c.name === 'dog_yaoweiba');
        if (clip) meneo.clipAction(clip).play();
        meneo.setTime(0);
        // se mide a su tamaño final
        mPerro.scale.setScalar(PERRO_ALTO / mPerro.userData.alto);
        vestirCollar(mPerro, mCollar!);
        argollaCollar.divideScalar(PERRO_ALTO / mPerro.userData.alto);
        // levanta la cara hacia ella (antes de ponerla en espejo)
        mPerro.updateMatrixWorld(true);
        const cabeza = mPerro.getObjectByName('head')!;
        const mundo = cabeza.getWorldQuaternion(new THREE.Quaternion());
        mundo.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, -0.4, 0, 'YXZ')));
        const local = cabeza.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(mundo);
        const alFrente = cabeza.quaternion.clone();
        mirada = (cuanto) => cabeza.quaternion.slerpQuaternions(alFrente, local, cuanto);
        mirada(1);
      }
      const e = PERRO_ALTO / mPerro.userData.alto;
      const espejo = lado < 0 ? -1 : 1;
      const giro = giroPerro;
      mPerro.scale.set(espejo * e, e, e);
      mPerro.rotation.set(0, giro, 0);
      mPerro.position.set(argolla.x + lado * 560, piso + PERRO_ALTO / 2, argolla.z + 120);
      gCorrea.add(mPerro);
      mPerro.updateMatrixWorld(true);
      argollaPerro = argollaCollar.clone().applyMatrix4(mPerro.matrixWorld);
    }
    // argolla del collar
    const frente = V(Math.sin(giroPerro), 0, Math.cos(giroPerro));
    enCollar.copy(argollaPerro);
    focos.collar = { en: argollaPerro.clone(), desde: frente.clone().multiplyScalar(300).add(V(0, 80, 0)) };
    // la otra punta: mosquetón enganchado en esa argolla, ojo hacia la unión
    const gancho = argollaPerro.clone().add(V(0, 8, 0));
    const suelo = piso + 5;
    const hacia = new THREE.Vector3();
    // sale del mosquetón hacia abajo y al frente, para no atravesarle la mano
    const rumboAsa = asa.ojo.clone().sub(agarre).normalize().add(V(0, -0.6, 0)).addScaledVector(fuera, 0.45).normalize();
    const salidas = [asa.ojo.clone(), asa.ojo.clone().addScaledVector(rumboAsa, 38)];
    // el gancho cuelga de la argolla, hacia abajo y hacia ella, y de ahí la tira
    // sube en una sola comba leve
    hacia.set(-lado * 0.75, -0.42, 0).addScaledVector(frente, 0.5).normalize();
    const fin = mosqueton(mGancho0!, -0.13, false, gancho, hacia, frente);
    gCorrea.add(fin.g);
    const rumbo = fin.g.position.clone().sub(fin.ojo).normalize();
    // el largo justo: la distancia entre las dos puntas más una comba leve
    const comba = (desde: THREE.Vector3, hasta: THREE.Vector3) => desde.distanceTo(hasta) * 1.025 + 20;
    // las letras son rígidas: ese tramo de la tira va derecho desde el gancho
    const llega = fin.ojo.clone().addScaledVector(rumbo, -225);
    const nodos = cuerda(salidas, [llega, fin.ojo.clone().addScaledVector(rumbo, -205)], Math.min(1400, comba(salidas[1], llega)), suelo);
    const recorrido = new THREE.CatmullRomCurve3(nodos, false, 'centripetal');
    const L = recorrido.getLength();
    const EN_UNION = Math.min(310, L * 0.4); // lo que mide el asa abierta
    const colaL = [llega, fin.ojo.clone().addScaledVector(rumbo, -205)];
    focos.union = { en: recorrido.getPointAt(EN_UNION / L), desde: fuera.clone().multiplyScalar(230).addScaledVector(deLado, 120).add(V(0, 40, 0)) };

    // ---- las dos formas del asa, con los mismos 7 puntos (del mosquetón a la unión) ----
    const abierta = Array.from({ length: 7 }, (_, i) => recorrido.getPointAt(((EN_UNION / L) * i) / 6));
    // cerrada: el asa da la vuelta por su mano y el mosquetón abraza el anillo D
    // de la misma correa, en la unión
    const mano = new THREE.Vector3();
    let halla = false;
    ella!.traverse((o) => {
      if (halla || !(o as THREE.Bone).isBone || !/Hand$/.test(o.name)) return;
      const p = o.getWorldPosition(new THREE.Vector3());
      if (Math.sign(p.x - lugar.x) === lado) {
        mano.copy(p);
        halla = true;
      }
    });
    if (!halla) mano.copy(enElla(lado * 0.2, -0.05, 0.03));
    const puno = pegado?.mano(lado);
    const hueco = puno ? puno.centro : mano.clone().add(V(0, -45, 0));
    // el asa atraviesa el puño: entra por el meñique, sale por el índice y
    // cuelga por los dos lados
    const indice = puno ? puno.indice : hueco.clone().add(V(0, 0, 30));
    const menique = puno ? puno.menique : hueco.clone().add(V(0, 0, -30));
    const largoPuno = indice.clone().sub(menique).normalize();
    const lateral = largoPuno.clone().setY(0).normalize();
    const nudo = hueco.clone().add(V(0, -165, 0));
    const bocaC = nudo.clone().addScaledVector(fuera, 9);
    const haciaC = V(0, 1, 0).addScaledVector(lateral, 0.3).normalize();
    const sale = (q: THREE.Vector3, a: number, dy: number) => q.clone().addScaledVector(largoPuno, a).add(V(0, dy, 0));
    const cerrada = [sale(menique, -38, -100), sale(menique, -30, -40), sale(menique, -6, 0), hueco.clone(), sale(indice, 6, 0), sale(indice, 30, -48), nudo];

    const curvaDe = (p: THREE.Vector3[]) => new THREE.CatmullRomCurve3(p, false, 'centripetal');
    const deCara = (n: THREE.Vector3, t: THREE.Vector3) => n.clone().addScaledVector(t, -n.dot(t)).normalize();

    // una foto de la correa: cada punto va de 0 (cerrada en su mano) a 1
    // (abierta en la crossbody), con lo que se desvía en el camino
    const foto = (es: number[], mov: THREE.Vector3[]) => {
      const piezas: THREE.Object3D[] = [];
      const [e0, em, e6] = [es[0], es[3], es[6]];
      const vuelo = (e: number) => Math.sin(Math.PI * e) * 75; // sale al frente al moverse
      const puntos = abierta.map((q, i) => cerrada[i].clone().lerp(q, es[i]).addScaledVector(fuera, vuelo(es[i]) * (1 - i / 6)).add(mov[i]));
      const boca = bocaC.clone().lerp(agarre, e0).addScaledVector(fuera, vuelo(e0));
      const hacer = haciaC.clone().lerp(cuelga, e0).normalize();
      const plano = lateral.clone().lerp(cara, e0).normalize();
      const hook = mosqueton(mPerno!, 0.18, true, boca, hacer, plano);
      piezas.push(hook.g);
      puntos[0].copy(hook.ojo);
      const sale = puntos[1].clone().sub(hook.ojo).normalize();
      const union = puntos[6];
      const sube = puntos[5].clone().sub(union).normalize();
      // en la unión las dos tiras comparten cara y eje: quedan encimadas
      const caraU = deCara(fuera, sube);
      const arriba = doblez(hook.ojo, sale, hook.z).vuelta.slice(0, 5).reverse();
      const orilla = union.clone().addScaledVector(sube, 40);
      const corta = [
        ...arriba,
        ...puntos.slice(1, 6).filter((q) => q.distanceTo(union) > 55),
        orilla.addScaledVector(caraU, 1.3),
        union.clone().addScaledVector(caraU, 1.3),
        union.clone().addScaledVector(sube, -30).addScaledVector(caraU, 1.3),
      ];
      // dentro del puño la correa va acostada contra la palma
      const palma = puno?.palma;
      const acostar = palma
        ? (p: THREE.Vector3, n: THREE.Vector3) => {
            const w = (1 - em) * suave(1.6 - p.distanceTo(hueco) / 45);
            const cara = n.normalize().lerp(n.dot(palma) < 0 ? palma.clone().negate() : palma, w);
            return cara.setLength(1 - 0.5 * w); // el puño la aprieta
          }
        : undefined;
      piezas.push(cinta(corta, hook.z, matCorta, caraU, [0.3, 0.7], acostar));
      const eje = curvaDe([hook.ojo, ...puntos.slice(1)]);
      const largoAsa = eje.getLength();
      for (const d of [38, 62]) piezas.push(tornilloCorrea(eje.getPointAt(d / largoAsa), deCara(hook.z, eje.getTangentAt(d / largoAsa))));

      // la tira larga, de la unión al collar
      const baja = V(0, -1, 0).lerp(sube.clone().negate(), e6).normalize();
      // una sola comba redonda: sale como cuelga de la unión y llega alineada
      // con el tramo derecho del gancho
      const desde = union.clone().addScaledVector(baja, 38);
      const tiro = desde.distanceTo(llega) * 0.45;
      const resto = new THREE.CubicBezierCurve3(
        desde,
        desde.clone().addScaledVector(baja, tiro).addScaledVector(mov[6], 1.6),
        llega.clone().addScaledVector(rumbo, -tiro).add(mov[6]),
        llega,
      ).getSpacedPoints(48);
      for (const q of resto) q.y = Math.max(suelo, q.y);
      resto.push(colaL[1]);
      const punta = doblez(fin.ojo, rumbo.clone().negate(), fin.z); // entra derecho al ojo
      const larga = [
        union.clone().addScaledVector(sube, 30).addScaledVector(caraU, -1.3),
        union.clone().addScaledVector(caraU, -1.3),
        union.clone().addScaledVector(baja, 38).addScaledVector(caraU, -1.3),
        ...resto.filter((q, i) => i % 3 === 0 && q.distanceTo(union) > 70),
        ...punta.vuelta.slice().reverse(),
      ];
      piezas.push(cinta(larga, caraU, matLarga, fin.z, [0.3, 0.9]));
      const nombre = nombreEnTira(new THREE.CatmullRomCurve3(larga, false, 'centripetal'));
      const marco = new THREE.Box3();
      for (const m of nombre) marco.expandByObject(m);
      piezas.push(...nombre);
      for (const d of [15, -15]) piezas.push(tornilloCorrea(union.clone().addScaledVector(sube, d), caraU, 2.6));
      for (const t of punta.tornillos) piezas.push(tornilloCorrea(t, fin.z));

      // anillo D de la correa: la barra prensada entre las dos tiras y el aro
      // saliendo al frente
      const aro = mD.clone(true);
      aro.visible = true;
      aro.position.set(0, 0, 0);
      aro.rotation.set(0, 0, 0);
      aro.scale.setScalar(115);
      const g = new THREE.Group();
      g.add(aro);
      const atras = caraU.clone().negate(); // el aro del modelo crece hacia -z
      const x = atras.clone().cross(sube).negate();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, atras.clone().cross(x), atras));
      g.updateMatrixWorld(true);
      let dentro = Infinity; // su punto más metido, para asentar ahí la barra
      const v = new THREE.Vector3();
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const a = m.geometry.getAttribute('position');
        for (let i = 0; i < a.count; i++) dentro = Math.min(dentro, v.fromBufferAttribute(a as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld).dot(caraU));
      });
      g.position.copy(union).addScaledVector(caraU, -1 - dentro);
      piezas.push(g);

      // todo sigue al anillo D de la crossbody: junto a él se mueve igual y
      // hacia el collar cada vez menos; cerrada en la mano, no
      const lejos = Math.max(1, agarre.distanceTo(fin.ojo));
      const pesa = (p: THREE.Vector3) => e0 * suave(p.distanceTo(fin.ojo) / lejos);
      for (const o of piezas) {
        const malla = o as THREE.Mesh;
        // las tiras son mallas sueltas: se deforman punto por punto
        if (malla.isMesh) movil(malla, pesa);
        else Object.assign(o.userData, { base: o.position.clone(), pesa: pesa(o.position) });
      }
      hook.g.userData.pesa = e0;
      return { piezas, en: marco.getCenter(new THREE.Vector3()), de: deNombre.clone() };
    };

    // quieta se guarda; en movimiento se arma cada cuadro y se suelta el anterior
    const guardadas = new Map<boolean, ReturnType<typeof foto>>();
    let puesta: ReturnType<typeof foto> | null = null;
    verAsa = () => {
      const quieta = asaT >= DURA_ASA;
      const { es, mov } = pose(asaT, fuera);
      asaVa = es[0];
      let nueva = quieta ? guardadas.get(asaAbierta) : undefined;
      if (!nueva) {
        nueva = foto(es, mov);
        if (quieta) guardadas.set(asaAbierta, nueva);
      }
      if (puesta && puesta !== nueva) {
        gCorrea.remove(...puesta.piezas);
        if (![...guardadas.values()].includes(puesta)) {
          for (const o of puesta.piezas) o.traverse((m) => m.userData.propia && (m as THREE.Mesh).geometry.dispose());
        }
      }
      puesta = nueva;
      gCorrea.add(...nueva.piezas);
      enNombre.copy(nueva.en);
      deNombre.copy(nueva.de);
    };
    enAnillo.copy(agarre);
    enMano.copy(hueco);
    verAsa();
    gCorrea.add(sombra(lugar.x, lugar.z, 520, 330));
    if (mPerro) gCorrea.add(sombra(mPerro.position.x, mPerro.position.z, 480, 520));
  }

  let sombraTex: THREE.Texture | null = null;
  function sombra(x: number, z: number, ancho: number, fondo: number) {
    if (!sombraTex) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      r.addColorStop(0, 'rgba(40,20,10,0.75)');
      r.addColorStop(0.55, 'rgba(40,20,10,0.35)');
      r.addColorStop(1, 'rgba(40,20,10,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
      sombraTex = new THREE.CanvasTexture(c);
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, fondo), new THREE.MeshBasicMaterial({ map: sombraTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, lugar.y - 0.951 * MM, z);
    m.userData.fija = true; // no se mueve con ella
    return m;
  }

  return {
    // cierra el asa en su mano o la abre y la engancha; dice cómo queda
    // en fracciones del lienzo; `lado` = hacia dónde queda Kenna
    puntoAsa: () => {
      if (!correa || paso !== PUESTO) return null;
      // va con el gancho: enganchada se mueve con el anillo D
      const v = enMano.clone().lerp(enAnillo.clone().add(corrido), suave(asaVa));
      v.project(camera);
      return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, lado: ladoPerro };
    },
    // se acerca a un detalle y lo deja quieto; null = vista general
    acercar: (que: Detalle | null) => {
      detalle = que;
      ladeo = 0;
      agarrado = null;
      // el dedo de lado gira; hacia arriba o abajo sigue moviendo la página
      canvas.style.touchAction = que ? 'pan-y' : 'auto';
      canvas.style.cursor = que ? 'grab' : '';
      quieto = !!que;
      sigueCamara = true;
    },
    // devuelve si quedó abierta
    alternarAsa: () => {
      asaAbierta = !asaAbierta;
      // si iba a la mitad, se regresa desde donde va
      asaT = asaT < VIAJE ? VIAJE - asaT : 0;
      return asaAbierta;
    },
    ponerCorrea: async (colores: { corta: string; larga: string } | null) => {
      if (colores && !mPerno) {
        [mPerno, mPerro, mGancho0, mMacho, mHembra] = await Promise.all(
          ['mosqueton-perno', 'kenna', 'mosqueton-gatillo', 'tornillo-macho', 'tornillo-hembra'].map(modelo),
        );
        mCollar = (await armarCollar(opts)).grupo;
        mLetras = await modelo('letras-kenai');
      }
      correa = colores;
      // la escena con la correa es fija: sin girar ni acercar, y en celular
      // el dedo sobre ella sigue moviendo la página
      controls.enabled = !colores;
      canvas.style.touchAction = colores ? 'auto' : 'none';
      sigueCamara = true;
      colgar();
    },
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
    enfocar(que: 'todo' | 'gancho' | 'slider' | 'cross' | 'union' | 'collar') {
      const foco = focos[que as 'cross' | 'union' | 'collar'];
      if (foco && puesto) {
        quieto = true;
        sigueCamara = false;
        controls.target.copy(foco.en);
        camera.position.copy(foco.en).add(foco.desde);
        return;
      }
      quieto = false;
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
