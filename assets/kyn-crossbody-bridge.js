/* KYN · Urban Crossbody en 3D: puente entre la galería del producto y
   assets/kyn-crossbody.js (se descarga solo al tocar "Ver en 3D"). El color lo
   manda la variante (evento `kyn:variant` de sections/main-product.liquid).
   Config y textos: snippets/pdp-3d-crossbody.liquid. */
(function () {
  'use strict';

  function webglOk() {
    try {
      return !!(window.WebGL2RenderingContext && document.createElement('canvas').getContext('webgl2'));
    } catch (e) {
      return false;
    }
  }

  function loadEngine(src) {
    return new Promise(function (resolve, reject) {
      if (window.KYNCROSS) { resolve(); return; }
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { if (window.KYNCROSS) resolve(); else reject(new Error('KYNCROSS missing')); };
      s.onerror = function () { reject(new Error('KYNCROSS load failed')); };
      document.head.appendChild(s);
    });
  }

  function init(layer) {
    var id = layer.getAttribute('data-section-id');
    var cfgEl = document.getElementById('kyncross-config-' + id);
    var section = document.getElementById('MainProduct-' + id);
    if (!cfgEl || !section) return;
    var cfg;
    try { cfg = JSON.parse(cfgEl.textContent); } catch (e) { return; }

    var gallery = section.querySelector('.pdp-gallery');
    var seg = section.querySelector('[data-kyncross-seg]');
    var tools = section.querySelector('[data-kyncross-tools]');
    var canvas = layer.querySelector('canvas');
    var status = layer.querySelector('[data-kyncross-status]');
    var hint = layer.querySelector('[data-kyncross-hint]');
    var thumbs = document.getElementById('pdp-thumbs-' + id);
    if (!gallery || !seg || !tools || !canvas || !webglOk()) return;

    var S = cfg.strings || {};
    var views = tools.querySelector('[data-kyncross-views]');
    var mode = 'photos';
    var api = null;
    var loading = false;
    var finish = cfg.initial;
    var look = 'liston'; // el único: listón rosa

    /* "liston" y "vestido" son otro cuerpo; los demás, el del hoodie con otra textura
       ("lila" es la que ya trae el modelo) */
    function vestir() {
      if (!api) return;
      var pedido = look;
      api.cambiarCuerpo(pedido === 'liston' || pedido === 'vestido' ? pedido : 'hoodie')
        .then(function () {
          if (pedido === look) return api.vestir((cfg.looks && cfg.looks[pedido]) || null);
        })
        .catch(function () {});
    }

    function hex() { return (cfg.finishes && cfg.finishes[finish]) || '#cccccc'; }
    function setStatus(text) {
      status.textContent = text || '';
      status.hidden = !text;
    }
    function pressUsar(value) {
      tools.querySelectorAll('[data-kyncross-usar]').forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-kyncross-usar') === value ? 'true' : 'false');
      });
    }

    var thumb = null;
    if (thumbs) {
      thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.className = 'pdp-thumb pdp-thumb--3d';
      thumb.setAttribute('aria-label', S.thumbLabel || '3D');
      thumb.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>' +
        '<path d="M3.3 7 12 12l8.7-5M12 22V12"/></svg><span>3D</span>';
      thumb.addEventListener('click', function () { setMode('3d'); });
      thumbs.insertBefore(thumb, thumbs.firstChild);
      thumbs.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('.pdp-thumb') : null;
        if (t && t !== thumb) setMode('photos');
      });
    }

    function fail() {
      loading = false;
      setStatus(S.unsupported || '');
      setTimeout(function () {
        setStatus('');
        setMode('photos');
        seg.hidden = true;
        if (thumb && thumb.parentNode) thumb.parentNode.removeChild(thumb);
      }, 2500);
    }

    function load() {
      loading = true;
      setStatus(S.loading || '');
      loadEngine(cfg.engine).then(function () {
        return window.KYNCROSS.mount(canvas, {
          color: hex(),
          cuerpo: 'liston',
          dracoPath: cfg.dracoPath,
          modelUrl: function (file) { return (cfg.models && cfg.models[file]) || file; },
          alCambiar: function (puesto) {
            views.hidden = !puesto;
            if (!puesto) pressUsar('');
            else if (!tools.querySelector('[data-kyncross-usar][aria-pressed="true"]')) pressUsar('crossbody');
          }
        });
      }).then(function (a) {
        api = a;
        loading = false;
        setStatus('');
        api.pintar(hex());
        vestir();
        if (mode !== '3d') api.pausar();
      }).catch(fail);
    }

    function setMode(next) {
      if (next === mode) return;
      mode = next;
      var on = next === '3d';
      if (on) {
        var header = document.querySelector('.site-header');
        gallery.style.setProperty('--pdp-sticky-top', ((header ? header.offsetHeight : 0) + 8) + 'px');
      }
      gallery.classList.toggle('is-3d', on);
      layer.hidden = !on;
      tools.hidden = !on;
      seg.querySelectorAll('[data-kyncross-mode]').forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-kyncross-mode') === next ? 'true' : 'false');
      });
      if (thumb) {
        if (on) thumbs.querySelectorAll('.pdp-thumb').forEach(function (t) { t.classList.remove('active'); });
        thumb.classList.toggle('active', on);
      }
      if (!on) { if (api) api.pausar(); return; }
      if (api) api.seguir();
      else if (!loading) load();
    }

    seg.hidden = false;
    gallery.classList.add('has-tools');
    seg.querySelectorAll('[data-kyncross-mode]').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-kyncross-mode')); });
    });
    tools.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var nuevo = b.getAttribute('data-kyncross-look');
      if (nuevo) {
        look = nuevo;
        tools.querySelectorAll('[data-kyncross-look]').forEach(function (o) {
          o.setAttribute('aria-pressed', o === b ? 'true' : 'false');
        });
        vestir();
        return;
      }
      if (!api) return;
      var usar = b.getAttribute('data-kyncross-usar');
      var ver = b.getAttribute('data-kyncross-ver');
      if (usar) {
        api.usar(usar);
        pressUsar(usar);
      }
      if (ver === 'repetir') api.repetir();
      else if (ver) api.enfocar(ver);
    });
    canvas.addEventListener('pointerdown', function () { if (hint) hint.hidden = true; }, { once: true });

    document.addEventListener('kyn:variant', function (e) {
      var d = e.detail || {};
      if (String(d.sectionId) !== String(id) || !d.selected) return;
      finish = d.selected[cfg.idx] || finish;
      if (api) api.pintar(hex());
      if (mode === '3d' && thumb) {
        thumbs.querySelectorAll('.pdp-thumb').forEach(function (t) { t.classList.remove('active'); });
        thumb.classList.add('active');
      }
    });
  }

  function boot() { document.querySelectorAll('[data-kyncross]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
