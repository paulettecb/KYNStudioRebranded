// KYN · La Urban Leash armada (PLAN.md, Fase 3).
// Ensamble según los blueprints del taller, por pasos parametrizables
// para poder animarlo después (Fase 5.5):
//   - Tira larga (133 cm) al frente: cuelga con caída viva y al final
//     hace su DOBLEZ (vuelta de r=4 mm) donde monta el mosquetón,
//     cerrado con un par de tornillos Chicago.
//   - Tira corta (45 cm) atrás, emparedada y atornillada en los 4
//     barrenos superiores (2.5 / +4 / +7 / +4 cm, como el blueprint).
//   - D-ring con la barra prensada en la costura, el aro sale al frente.
//   - Slider (eslabón infinito) como módulo opcional que se pone/quita.
// Cada tira tiene su material propio (biothane-corta / biothane-larga)
// para recoloreo independiente. Herrajes siempre dorados.
import * as THREE from 'three';

export const MEDIDAS = {
  ancho: 0.019,
  grosor: 0.002,
  largoCorta: 0.45,
  largoLarga: 1.33,
  radioDoblez: 0.004,
  colaDoblez: 0.045, // tira que regresa después de la vuelta
};

export type CorreaOpts = {
  colorCorta: string;
  colorLarga: string;
  conSlider: boolean;
};

export type CorreaArmada = {
  group: THREE.Group;
  setColorCorta: (hex: string) => void;
  setColorLarga: (hex: string) => void;
  setSlider: (visible: boolean) => void;
  animar: (t: number) => void;
};

type Cargar = (src: string) => Promise<THREE.Group>;

const HW = MEDIDAS.ancho / 2;

// ---------- cinta barrida con puntas en semicírculo ----------
export function cintaGeometry(largo: number, pasos: number) {
  const ht = MEDIDAS.grosor / 2, r = 0.0008;
  const secc = new THREE.Shape();
  secc.moveTo(-HW + r, -ht);
  secc.lineTo(HW - r, -ht);
  secc.quadraticCurveTo(HW, -ht, HW, -ht + r);
  secc.lineTo(HW, ht - r);
  secc.quadraticCurveTo(HW, ht, HW - r, ht);
  secc.lineTo(-HW + r, ht);
  secc.quadraticCurveTo(-HW, ht, -HW, ht - r);
  secc.lineTo(-HW, -ht + r);
  secc.quadraticCurveTo(-HW, -ht, -HW + r, -ht);
  const eje = new THREE.LineCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -largo, 0)
  );
  const geo = new THREE.ExtrudeGeometry(secc, {
    steps: pasos,
    curveSegments: 5,
    extrudePath: eje,
  });
  geo.rotateY(Math.PI / 2); // ancho sobre X, grosor sobre Z
  // puntas cortadas en semicírculo (el corte del taller)
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const d = Math.min(-y, y + largo);
    if (d < HW) {
      const f = Math.sqrt(Math.max(0, d * (2 * HW - d))) / HW;
      p.setX(i, p.getX(i) * f);
    }
  }
  return geo;
}

export function granoTextura() {
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#7d7d7d';
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    const v = 100 + Math.floor(Math.random() * 60);
    c.fillStyle = `rgb(${v},${v},${v})`;
    c.beginPath();
    c.ellipse(Math.random() * s, Math.random() * s, 4 + Math.random() * 7,
      3 + Math.random() * 6, Math.random() * Math.PI, 0, 7);
    c.fill();
  }
  const tx = new THREE.CanvasTexture(cv);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  tx.repeat.set(60, 60);
  return tx;
}

export function biothane(hex: string, nombre: string) {
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: 0.5,
    metalness: 0,
    bumpMap: granoTextura(),
    bumpScale: 1.6,
    clearcoat: 0.15,
    clearcoatRoughness: 0.55,
  });
  m.name = nombre;
  return m;
}

const laton = () =>
  new THREE.MeshPhysicalMaterial({ color: '#D9B36A', metalness: 1, roughness: 0.28 });

// Cabeza de tornillo Chicago (dorada); mira hacia +Z o -Z
function cabezaTornillo(haciaAtras: boolean) {
  const g = new THREE.Group();
  const m = laton();
  const disco = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.0012, 36), m);
  disco.rotation.x = Math.PI / 2;
  const domo = new THREE.Mesh(
    new THREE.SphereGeometry(0.0045, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), m);
  domo.scale.set(1, 0.35, 1);
  domo.rotation.x = haciaAtras ? -Math.PI / 2 : Math.PI / 2;
  domo.position.z = haciaAtras ? -0.0006 : 0.0006;
  g.add(disco, domo);
  return g;
}

// ---------- centro de la tira larga: cuelga + doblez ----------
// u: distancia a lo largo de la cinta (0 arriba → largoLarga en la punta).
// Devuelve centro C y tangente T en el plano Y-Z (el ancho vive en X).
const U_TURN = MEDIDAS.largoLarga - MEDIDAS.colaDoblez - Math.PI * MEDIDAS.radioDoblez;
const U_SANDWICH = 0.46; // hasta aquí la tira va plana (atornillada a la corta)

function centroLarga(u: number, t: number, out: { c: THREE.Vector3; tg: THREE.Vector3 }) {
  const r = MEDIDAS.radioDoblez;
  const vuelta = Math.PI * r;
  // caída viva solo en el tramo libre (después del sándwich)
  const libre = Math.max(0, Math.min(u, U_TURN) - U_SANDWICH) / (U_TURN - U_SANDWICH);
  const q = libre * libre;
  const dz = (0.045 + 0.012 * Math.sin(t * 0.7)) * q + 0.012 * Math.sin(3 * libre - t * 0.9) * libre;
  const dx = 0.02 * Math.sin(t * 0.5) * q;
  if (u <= U_TURN) {
    out.c.set(dx, -u, dz);
    out.tg.set(0, -1, 0);
    return;
  }
  // fin del tramo colgante (entrada de la vuelta)
  const libreF = 1;
  const dzF = 0.045 + 0.012 * Math.sin(t * 0.7) + 0.012 * Math.sin(3 - t * 0.9);
  const dxF = 0.02 * Math.sin(t * 0.5);
  if (u <= U_TURN + vuelta) {
    const phi = (u - U_TURN) / r; // 0..π
    out.c.set(dxF, -U_TURN - r * Math.sin(phi), dzF + r * (1 - Math.cos(phi)));
    out.tg.set(0, -Math.cos(phi), Math.sin(phi));
    return;
  }
  // cola de regreso: sube y se recuesta sobre la tira (z 2r → grosor)
  const s = (u - U_TURN - vuelta) / MEDIDAS.colaDoblez; // 0..1
  const z = dzF + 2 * r - (2 * r - MEDIDAS.grosor) * s;
  out.c.set(dxF, -U_TURN + s * MEDIDAS.colaDoblez, z);
  out.tg.set(0, 1, -(2 * r - MEDIDAS.grosor) / MEDIDAS.colaDoblez).normalize();
}

export async function crearCorreaArmada(
  cargar: Cargar,
  opts: CorreaOpts
): Promise<CorreaArmada> {
  const M = MEDIDAS;
  const group = new THREE.Group();

  // ---- tira corta (atrás, recta) ----
  const matCorta = biothane(opts.colorCorta, 'biothane-corta');
  const corta = new THREE.Mesh(cintaGeometry(M.largoCorta, 90), matCorta);
  corta.position.z = -0.0025;
  group.add(corta);

  // ---- tira larga (frente, con caída y doblez) ----
  const matLarga = biothane(opts.colorLarga, 'biothane-larga');
  const geoLarga = cintaGeometry(M.largoLarga, 340);
  const larga = new THREE.Mesh(geoLarga, matLarga);
  group.add(larga);
  const baseLarga = (geoLarga.attributes.position.array as Float32Array).slice();

  const tmp = { c: new THREE.Vector3(), tg: new THREE.Vector3() };
  const N = new THREE.Vector3();
  function drapearLarga(t: number) {
    const p = geoLarga.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = -baseLarga[i * 3 + 1];
      const w = baseLarga[i * 3];
      const tk = baseLarga[i * 3 + 2];
      centroLarga(u, t, tmp);
      // normal del grosor en el plano Y-Z (perpendicular a la tangente)
      N.set(0, -tmp.tg.z, tmp.tg.y);
      p.setXYZ(i, tmp.c.x + w, tmp.c.y + tk * N.y, tmp.c.z + tk * N.z);
    }
    p.needsUpdate = true;
  }
  drapearLarga(0);
  geoLarga.computeVertexNormals();

  // ---- tornillos del sándwich (4 barrenos superiores) ----
  for (const y of [-0.025, -0.065, -0.135, -0.175]) {
    const f = cabezaTornillo(false);
    f.position.set(0, y, 0.0016);
    const b = cabezaTornillo(true);
    b.position.set(0, y, -0.0041);
    group.add(f, b);
  }

  // ---- extremo del doblez: tornillo + mosquetón (siguen a la cinta) ----
  const extremo = new THREE.Group();
  group.add(extremo);
  const tornF = cabezaTornillo(false);
  tornF.position.set(0, 0.032, 0.0036); // sobre la cola recostada
  const tornB = cabezaTornillo(true);
  tornB.position.set(0, 0.032, -0.0014);
  extremo.add(tornF, tornB);

  const gatillo = await cargar('/models/mosqueton-gatillo.glb');
  {
    const box = new THREE.Box3().setFromObject(gatillo);
    const c = box.getCenter(new THREE.Vector3());
    gatillo.position.sub(c);
    const alto = box.getSize(new THREE.Vector3()).y;
    const s = 0.07 / alto; // mosquetón real ~7 cm
    const wrap = new THREE.Group();
    wrap.add(gatillo);
    wrap.scale.setScalar(s);
    wrap.position.set(0, -0.043, 0.004); // colgado del ojo en la vuelta
    extremo.add(wrap);
  }

  function colocarExtremo(t: number) {
    centroLarga(U_TURN + Math.PI * M.radioDoblez * 0.5, t, tmp); // ápice
    extremo.position.set(tmp.c.x, tmp.c.y, tmp.c.z - M.radioDoblez);
  }
  colocarExtremo(0);

  // ---- D-ring: barra prensada en la costura, la CURVA hacia afuera ----
  const dring = await cargar('/models/d-ring.glb');
  {
    const box = new THREE.Box3().setFromObject(dring);
    const c = box.getCenter(new THREE.Vector3());
    // la barra vive en el borde maxZ del modelo; se ancla al pivote y se
    // voltea el aro para que la curva salga de la costura hacia el frente
    dring.position.set(-c.x, -c.y, -box.max.z);
    const flip = new THREE.Group();
    flip.rotation.y = Math.PI;
    flip.add(dring);
    const wrap = new THREE.Group();
    wrap.add(flip);
    wrap.scale.setScalar(0.085);
    wrap.rotation.x = 0.5; // el aro cae natural
    wrap.position.set(0, -0.21, -0.0012); // la costura, entre barrenos
    group.add(wrap);
  }

  // ---- slider (eslabón infinito), opcional ----
  const slider = new THREE.Group();
  group.add(slider);
  const ocho = await cargar('/models/eslabon-infinito.glb');
  {
    const box = new THREE.Box3().setFromObject(ocho);
    const c = box.getCenter(new THREE.Vector3());
    ocho.position.sub(c);
    const wrap = new THREE.Group();
    wrap.add(ocho);
    wrap.scale.setScalar(0.13);
    wrap.rotation.x = Math.PI / 2; // plano contra la cara de la tira
    slider.add(wrap);
  }
  const U_SLIDER = 0.72;
  function colocarSlider(t: number) {
    centroLarga(U_SLIDER, t, tmp);
    slider.position.set(tmp.c.x, tmp.c.y, tmp.c.z + 0.0028);
    slider.rotation.x = Math.atan2(
      centroLargaDz(U_SLIDER + 0.01, t) - centroLargaDz(U_SLIDER - 0.01, t),
      0.02
    );
  }
  function centroLargaDz(u: number, t: number) {
    centroLarga(u, t, tmp);
    return tmp.c.z;
  }
  slider.visible = opts.conSlider;
  colocarSlider(0);

  return {
    group,
    setColorCorta: (hex) => matCorta.color.set(hex),
    setColorLarga: (hex) => matLarga.color.set(hex),
    setSlider: (v) => {
      slider.visible = v;
    },
    animar: (t) => {
      drapearLarga(t);
      colocarExtremo(t);
      colocarSlider(t);
    },
  };
}

// ---------- Nombre atravesado en la tira (ej. "KENNA") ----------
// Pieza tipo Tinkercad (mm, no metros): la palabra completa trae un canal
// recto ya calibrado contra la tira real (19mm de ancho x 2mm de grosor)
// que corre a lo largo del eje X del archivo, de punta a punta de la
// palabra. Medido a mano sobre el mesh: el canal cae en Y 63..83mm (el
// ancho de la tira) y en Z 3.0..5.61mm (el grosor de la tira), con el
// centro de la palabra en X -21.5mm. Estos tres números son el "cero" de
// la pieza: todo se centra ahí antes de escalar y enhebrar.
const CANAL_NOMBRE = { cx: -21.5, cy: 73, cz: 4.3 };

// Enhebra el modelo cargado (una palabra completa) en el centro de su
// canal, listo para colocarse sobre cualquier punto recto de una tira:
// su eje de enhebrado (X del archivo) queda alineado al eje Y (el largo
// de la tira), su ancho de letra (Y del archivo) al eje X (el ancho de
// la tira) y su grosor (Z del archivo) al eje Z (el grosor de la tira).
export async function crearNombreEnCorrea(cargar: Cargar, src: string) {
  const nombre = await cargar(src);
  const matNombre = laton(); // herrajes siempre dorados; el material Tinkercad llega sin color
  nombre.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (mesh.isMesh) mesh.material = matNombre;
  });
  const centrado = new THREE.Group();
  centrado.add(nombre);
  centrado.position.set(-CANAL_NOMBRE.cx, -CANAL_NOMBRE.cy, -CANAL_NOMBRE.cz);
  const mm = new THREE.Group();
  mm.add(centrado);
  mm.scale.setScalar(0.001); // mm -> m
  const wrap = new THREE.Group();
  wrap.rotation.z = Math.PI / 2;
  wrap.add(mm);
  return wrap;
}
