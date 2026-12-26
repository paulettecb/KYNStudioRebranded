// Pega objetos a un personaje con esqueleto: cada punto se mueve como la piel
// del torso que tiene más cerca, así la correa sigue su animación.
import * as THREE from 'three';

const TORSO = /Hips|Spine|Neck|Shoulder|UpLeg/; // ni brazos, ni manos, ni cabeza
const CELDA = 30; // mm

type Peso = [hueso: number, peso: number][];

// llamar con el personaje ya parado en su sitio y todavía sin animar
export function pegar(ella: THREE.Group, clip: THREE.AnimationClip) {
  let piel!: THREE.SkinnedMesh;
  ella.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && (piel = o as THREE.SkinnedMesh));
  ella.updateMatrixWorld(true);
  const { bones, boneInverses } = piel.skeleton;
  const torso = bones.map((b) => TORSO.test(b.name));
  const indices = piel.geometry.getAttribute('skinIndex');
  const pesos = piel.geometry.getAttribute('skinWeight');

  // la piel del torso en reposo, repartida en celdas para buscar rápido
  const celdas = new Map<string, { p: THREE.Vector3; w: Peso }[]>();
  const clave = (x: number, y: number, z: number) => `${x},${y},${z}`;
  for (let i = 0; i < indices.count; i++) {
    const w: Peso = [];
    for (let k = 0; k < 4; k++) if (pesos.getComponent(i, k) > 0.01) w.push([indices.getComponent(i, k), pesos.getComponent(i, k)]);
    const mayor = w.reduce((a, b) => (b[1] > a[1] ? b : a), w[0]);
    if (!mayor || !torso[mayor[0]]) continue;
    const p = piel.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(piel.matrixWorld);
    const c = clave(Math.floor(p.x / CELDA), Math.floor(p.y / CELDA), Math.floor(p.z / CELDA));
    if (!celdas.has(c)) celdas.set(c, []);
    celdas.get(c)!.push({ p, w });
  }

  // promedio de los pesos de la piel más cercana
  const cache = new Map<string, Peso>();
  function pesoEn(p: THREE.Vector3): Peso {
    const k = clave(Math.round(p.x / 6), Math.round(p.y / 6), Math.round(p.z / 6));
    let listo = cache.get(k);
    if (listo) return listo;
    const [x, y, z] = [p.x, p.y, p.z].map((v) => Math.floor(v / CELDA));
    let cerca: { p: THREE.Vector3; w: Peso }[] = [];
    for (let r = 1; r <= 8 && cerca.length < 12; r++) {
      cerca = [];
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) cerca.push(...(celdas.get(clave(x + a, y + b, z + c)) ?? []));
    }
    cerca.sort((a, b) => a.p.distanceToSquared(p) - b.p.distanceToSquared(p));
    const suma = new Map<number, number>();
    const n = Math.min(12, cerca.length);
    for (const v of cerca.slice(0, n)) for (const [h, w] of v.w) suma.set(h, (suma.get(h) ?? 0) + w / n);
    const total = [...suma.values()].reduce((a, b) => a + b, 0) || 1;
    listo = [...suma].map(([h, w]) => [h, w / total]);
    cache.set(k, listo);
    return listo;
  }

  // cuánto se ha movido cada hueso desde el reposo, en coordenadas del mundo
  const A = piel.matrixWorld.clone().multiply(piel.bindMatrixInverse);
  const Ai = A.clone().invert();
  const de = (i: number) => new THREE.Matrix4().multiplyMatrices(bones[i].matrixWorld, boneInverses[i]);
  const reposo = bones.map((_, i) => de(i).invert());
  const movido = bones.map(() => new THREE.Matrix4());
  const mixer = new THREE.AnimationMixer(ella.children[0]);
  mixer.clipAction(clip).play();

  // voltear a ver: un giro de más en cuello y cabeza, encima de la animación
  const cuello = bones.filter((b) => /Neck|Head$/.test(b.name));
  let ojos: THREE.Quaternion | null = null;
  const qMundo = new THREE.Quaternion();
  const qPadre = new THREE.Quaternion();
  function voltear() {
    for (const b of cuello) {
      ella.updateMatrixWorld(true);
      b.getWorldQuaternion(qMundo).premultiply(ojos!);
      b.quaternion.copy(b.parent!.getWorldQuaternion(qPadre).invert().multiply(qMundo));
    }
  }

  // postura quieta: la del primer cuadro de su animación, con los brazos
  // sueltos a los lados. Se guarda una vez y encima va la respiración.
  mixer.setTime(0);
  ella.updateMatrixWorld(true);
  const hueso = (n: string) => bones.find((b) => b.name.replace(/.*:|^mixamorig/, '') === n);
  function apuntar(nombre: string, hijo: string, dir: THREE.Vector3) {
    const b = hueso(nombre);
    const h = hueso(hijo);
    if (!b || !h) return;
    ella.updateMatrixWorld(true);
    const ahora = h.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize();
    b.getWorldQuaternion(qMundo).premultiply(new THREE.Quaternion().setFromUnitVectors(ahora, dir.normalize()));
    b.quaternion.copy(b.parent!.getWorldQuaternion(qPadre).invert().multiply(qMundo));
  }
  const centro = hueso('Hips')?.getWorldPosition(new THREE.Vector3()).x ?? 0;
  for (const l of ['Left', 'Right']) {
    const brazo = hueso(`${l}Arm`);
    if (!brazo) continue;
    const afuera = Math.sign(brazo.getWorldPosition(new THREE.Vector3()).x - centro) || 1;
    apuntar(`${l}Arm`, `${l}ForeArm`, new THREE.Vector3(0.3 * afuera, -1, 0));
    apuntar(`${l}ForeArm`, `${l}Hand`, new THREE.Vector3(0.24 * afuera, -1, 0.06));
  }
  const postura = bones.map((b) => b.quaternion.clone());
  const pecho = hueso('Spine1');
  const qAire = new THREE.Quaternion();

  // ---- la mano: dónde agarra y cómo cierra los dedos ----
  const DEDOS = ['Index', 'Middle', 'Ring', 'Pinky'];
  const ladoDe = (lado: number) =>
    ['Left', 'Right'].find((l) => Math.sign((hueso(`${l}Hand`)?.getWorldPosition(new THREE.Vector3()).x ?? centro) - centro) === lado) ?? 'Left';
  const donde = (n: string) => hueso(n)!.getWorldPosition(new THREE.Vector3());
  // `eje` va del índice al meñique, `dedos` de la muñeca a los nudillos y
  // `palma` sale de la palma; `centro` es el hueco del puño (mm)
  function mano(lado: number) {
    const l = ladoDe(lado);
    ella.updateMatrixWorld(true);
    if (!hueso(`${l}HandIndex1`)) return null;
    const nudillos = DEDOS.map((d) => donde(`${l}Hand${d}1`));
    const medio = nudillos.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / 4);
    const muneca = donde(`${l}Hand`);
    const eje = donde(`${l}HandPinky1`).sub(donde(`${l}HandIndex1`)).normalize();
    const dedos = medio.clone().sub(muneca).normalize();
    const palma = eje.clone().cross(dedos).normalize();
    if (donde(`${l}HandThumb2`).sub(muneca).dot(palma) < 0) palma.negate();
    // la correa va al fondo del puño: pegada a la palma, justo donde nacen los
    // dedos, para que ellos cierren alrededor
    const huecos = nudillos.map((_, i) => donde(`${l}Hand${DEDOS[i]}1`).addScaledVector(palma, 12).addScaledVector(dedos, -7));
    const centroPuno = huecos.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / 4);
    return { lado: l, centro: centroPuno, indice: huecos[0], menique: huecos[3], eje, dedos, palma };
  }
  let puno: { lado: number; cuanto: number } | null = null;
  const qGiro = new THREE.Quaternion();
  function girar(b: THREE.Bone, eje: THREE.Vector3, angulo: number) {
    ella.updateMatrixWorld(true);
    b.getWorldQuaternion(qMundo).premultiply(qGiro.setFromAxisAngle(eje, angulo));
    b.quaternion.copy(b.parent!.getWorldQuaternion(qPadre).invert().multiply(qMundo));
  }
  function cerrarDedos(l: string, dedos: THREE.Vector3, palma: THREE.Vector3, cuanto: number) {
    const eje = dedos.clone().cross(palma).normalize();
    for (const d of DEDOS) [1.15, 1.4, 0.9].forEach((a, i) => girar(hueso(`${l}Hand${d}${i + 1}`)!, eje, a * cuanto));
  }
  function cerrar() {
    const m = mano(puno!.lado);
    if (!m) return;
    cerrarDedos(m.lado, m.dedos, m.palma, puno!.cuanto);
    // el pulgar abraza por encima del índice
    const t = hueso(`${m.lado}HandThumb1`)!;
    const base = t.getWorldPosition(new THREE.Vector3());
    const va = donde(`${m.lado}HandThumb2`).sub(base).normalize();
    const ejeP = va.cross(m.indice.clone().sub(base).normalize()).normalize();
    [0.3, 0.45, 0.5].forEach((a, i) => girar(hueso(`${m.lado}HandThumb${i + 1}`)!, ejeP, a * puno!.cuanto));
  }

  const q = new THREE.Vector3();
  const suma = new THREE.Vector3();
  return {
    // `lado` en radianes hacia +x, `abajo` hacia el piso (null: al frente)
    mirar(giro: { lado: number; abajo: number } | null) {
      ojos = giro && new THREE.Quaternion().setFromEuler(new THREE.Euler(giro.abajo / cuello.length, giro.lado / cuello.length, 0, 'YXZ'));
    },
    tick(t: number) {
      bones.forEach((b, i) => b.quaternion.copy(postura[i]));
      pecho?.quaternion.multiply(qAire.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.sin(t * 1.7) * 0.012));
      if (ojos) voltear();
      if (puno?.cuanto) cerrar();
      ella.updateMatrixWorld(true);
      bones.forEach((_, i) => movido[i].copy(A).multiply(de(i)).multiply(reposo[i]).multiply(Ai));
    },
    mano,
    // cerrar el puño de ese lado: 0 abierto, 1 agarrando
    agarrar(lado: number, cuanto: number) {
      puno = { lado, cuanto };
    },
    // mueve un punto que estaba sobre el cuerpo en reposo
    punto(p: THREE.Vector3) {
      suma.set(0, 0, 0);
      for (const [h, w] of pesoEn(p)) suma.addScaledVector(q.copy(p).applyMatrix4(movido[h]), w);
      return p.copy(suma);
    },
    // lo mismo para una pieza rígida, según dónde está su origen
    pieza(m: THREE.Matrix4) {
      const e = new Array(16).fill(0);
      for (const [h, w] of pesoEn(q.setFromMatrixPosition(m))) movido[h].elements.forEach((v, i) => (e[i] += v * w));
      m.premultiply(new THREE.Matrix4().fromArray(e));
    },
  };
}
export type Pegado = ReturnType<typeof pegar>;
