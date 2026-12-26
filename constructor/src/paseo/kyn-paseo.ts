// La escena del paseo para la tienda: monta el motor y sus controles sobre el
// HTML de sections/paseo-3d.liquid. No descarga nada hasta que se asoma.
import { montarCrossbody } from './crossbody3d';

type Config = { dracoPath: string; models: Record<string, string> };

function montar(raiz: HTMLElement) {
  const config: Config = JSON.parse(raiz.querySelector('script[type="application/json"]')!.textContent!);
  const marco = raiz.querySelector<HTMLElement>('.paseo__marco')!;
  const canvas = marco.querySelector('canvas')!;
  const estado = marco.querySelector<HTMLElement>('.paseo__estado')!;
  const corazon = marco.querySelector<HTMLButtonElement>('.paseo__asa')!;
  const colores = { corta: '#8a5a3c', larga: '#8795d2' };

  const api = montarCrossbody(canvas, {
    color: colores.corta,
    cuerpo: 'mono',
    dracoPath: config.dracoPath,
    modelUrl: (f) => config.models[f],
    alCambiar: () => {},
  });

  api.then(async (a) => {
    await a.ponerCorrea(colores);
    a.usar('crossbody');
    raiz.classList.add('paseo--lista');
    estado.hidden = true;

    // fuera de pantalla no gasta batería
    new IntersectionObserver(([e]) => (e.isIntersecting ? a.seguir() : a.pausar())).observe(marco);

    const seguir = () => {
      const p = a.puntoAsa();
      corazon.hidden = !p;
      if (p) {
        corazon.style.left = `${p.x * 100}%`;
        corazon.style.top = `${p.y * 100}%`;
        corazon.classList.toggle('paseo__asa--der', p.lado > 0);
      }
      requestAnimationFrame(seguir);
    };
    seguir();

    // acercarse (mouse o dedo) enseña qué hace el corazón
    let adios = 0;
    const cerca = (e: PointerEvent) => {
      const r = corazon.getBoundingClientRect();
      clearTimeout(adios);
      corazon.classList.toggle('paseo__asa--cerca', Math.hypot(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2) < 80);
    };
    const luego = () => {
      clearTimeout(adios);
      adios = window.setTimeout(() => corazon.classList.remove('paseo__asa--cerca'), 1600);
    };
    marco.addEventListener('pointermove', cerca);
    marco.addEventListener('pointerdown', cerca);
    marco.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && luego());
    marco.addEventListener('pointercancel', luego);
    marco.addEventListener('pointerleave', luego);

    const marcar = (grupo: ArrayLike<Element>, btn: Element) => {
      for (const b of Array.from(grupo)) b.setAttribute('aria-pressed', String(b === btn));
    };
    raiz.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest('button');
      if (!btn) return;
      const { zoom, hex, asa, tira, usar, panel, abrir } = btn.dataset;
      if (zoom !== undefined) {
        a.acercar((zoom || null) as Parameters<typeof a.acercar>[0]);
        marcar(btn.parentElement!.children, btn);
        marco.classList.toggle('paseo__marco--cerca', !!zoom);
        marco.classList.toggle('paseo--sincorazon', zoom === 'nombre' || zoom === 'collar');
      }
      // el botón de colores abre y cierra; acercarse lo cierra
      if (panel !== undefined || zoom !== undefined) {
        const hoja = raiz.querySelector<HTMLElement>('.paseo__panel')!;
        hoja.hidden = panel !== undefined ? !hoja.hidden : true;
        raiz.querySelector('[data-panel]')!.setAttribute('aria-expanded', String(!hoja.hidden));
      }
      if (abrir !== undefined) {
        // se apaga un momento y vuelve ya cambiada
        marco.classList.add('paseo--cambia');
        setTimeout(() => {
          btn.querySelector('span')!.textContent = a.alternarAsa() ? 'Cerrar asa' : 'Abrir asa';
          setTimeout(() => marco.classList.remove('paseo--cambia'), 120);
        }, 220);
      }
      if (asa || tira) {
        if (asa) colores.corta = asa;
        if (tira) colores.larga = tira;
        marcar(btn.parentElement!.querySelectorAll('button'), btn);
        a.ponerCorrea(colores);
      }
      if (hex) {
        a.pintar(hex);
        marcar(btn.parentElement!.querySelectorAll('button'), btn);
      }
      if (usar) {
        a.usar(usar as 'crossbody' | 'cintura');
        marcar(btn.parentElement!.children, btn);
      }
    });
  }).catch((e) => {
    console.error(e);
    estado.textContent = 'No se pudo cargar la escena en este dispositivo.';
  });
}

// se carga cuando la sección está por verse
function preparar(raiz: HTMLElement) {
  if (raiz.dataset.montado) return;
  const ojo = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting || raiz.dataset.montado) return;
      raiz.dataset.montado = '1';
      ojo.disconnect();
      // primero que termine de pintar la página: la escena pesa
      if (document.readyState === 'complete') montar(raiz);
      else window.addEventListener('load', () => montar(raiz), { once: true });
    },
    { rootMargin: '300px' },
  );
  ojo.observe(raiz);
}
const todas = () => document.querySelectorAll<HTMLElement>('[data-paseo]').forEach(preparar);
todas();
document.addEventListener('shopify:section:load', todas);
