// KYN · Tornillo Chicago modelado a partir de fotos de la pieza real.
// `macho`: cabeza lisa con ranura y perno roscado. `hembra`: cabeza lisa y
// barril hueco. Eje en Y, la cara de afuera de la cabeza abajo (y = 0) y el
// poste hacia +Y; el grupo sale centrado. Unidades: las que se pasen (mm).
import * as THREE from 'three';

export type MedidasTornillo = { diametro: number; cabeza: number; alto: number };

export function tornilloChicago(tipo: 'macho' | 'hembra', { diametro, cabeza, alto }: MedidasTornillo) {
  const laton = new THREE.MeshStandardMaterial({ color: '#d9b166', metalness: 1, roughness: 0.3 });
  const fondo = new THREE.MeshStandardMaterial({ color: '#5c4517', metalness: 0.8, roughness: 0.6 });
  const R = diametro / 2;
  const b = cabeza * 0.14; // canto apenas redondeado
  const g = new THREE.Group();
  const torno = (perfil: [number, number][], mat: THREE.Material = laton) => {
    const geo = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), 72);
    // normales por cara donde el perfil hace esquina
    const plana = geo.toNonIndexed();
    plana.computeVertexNormals();
    g.add(new THREE.Mesh(plana, mat));
  };

  if (tipo === 'macho') {
    const hondo = cabeza * 0.45;
    const ancho = diametro * 0.14; // ancho de la ranura
    // base de la cabeza (su cara de abajo es el fondo de la ranura)
    torno([[0, hondo], [R - b * 0.3, hondo]], fondo);
    torno([[R, hondo], [R, cabeza - b], [R - b, cabeza], [0, cabeza]]);
    // las dos medias lunas que dejan la ranura en medio
    const a = Math.asin(ancho / 2 / (R - b));
    for (const lado of [1, -1]) {
      const media = new THREE.Shape();
      media.absarc(0, 0, R - b, a, Math.PI - a, false);
      media.closePath();
      const geo = new THREE.ExtrudeGeometry(media, {
        depth: hondo - b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: 0, bevelSegments: 2, curveSegments: 40,
      });
      geo.translate(0, 0, b);
      geo.rotateX(Math.PI / 2);
      geo.translate(0, hondo, 0);
      const m = new THREE.Mesh(geo, laton);
      if (lado < 0) m.rotation.y = Math.PI;
      g.add(m);
    }
    // perno con rosca
    const r = diametro * 0.16;
    const perfil: [number, number][] = [[r, cabeza]];
    const paso = (alto - cabeza) / 9;
    for (let i = 0; i < 8; i++) perfil.push([r, cabeza + paso * (i + 0.5)], [r * 0.82, cabeza + paso * (i + 1)]);
    perfil.push([r * 0.82, alto - paso * 0.3], [r * 0.6, alto], [0, alto]);
    torno(perfil);
  } else {
    torno([[0, 0], [R - b, 0], [R, b], [R, cabeza - b], [R - b, cabeza], [0, cabeza]]);
    const ro = diametro * 0.23;
    const ri = diametro * 0.17;
    torno([[ro, cabeza], [ro, alto - b], [ro - b * 0.6, alto], [ri + b * 0.4, alto], [ri, alto - b]]);
    torno([[ri, alto - b], [ri, cabeza + 0.01], [0, cabeza + 0.01]], fondo);
  }
  for (const m of g.children) m.position.y -= alto / 2;
  return g;
}
