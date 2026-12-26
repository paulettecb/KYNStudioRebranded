/* Armar un set pieza por pieza.
   El boton "Armar este set" guarda la lista de piezas y abre la primera.
   En cada producto (?paso=N) el boton agrega la pieza al carrito y abre la siguiente.
   El descuento lo aplica Shopify en el carrito con los descuentos automaticos "Arma tu set". */
(function () {
  if (window.__kynSet) return;
  window.__kynSet = true;
  var KEY = 'kyn-set';

  function read() {
    try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { return null; }
  }
  function write(s) {
    try { sessionStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
  }
  function clear() {
    try { sessionStorage.removeItem(KEY); } catch (e) {}
  }
  function stepUrl(set, n) {
    return set.pieces[n - 1].url + '?paso=' + n;
  }

  /* Inicio: empieza el set */
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('[data-kyn-set-start]');
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var set;
    try { set = JSON.parse(link.getAttribute('data-kyn-set-start')); } catch (err) { return; }
    if (!set || !set.pieces || !set.pieces.length) return;
    set.done = 0;
    if (!write(set)) return;
    e.preventDefault();
    window.location.href = stepUrl(set, 1);
  });

  /* Producto: un paso del set */
  function setup() {
    var bar = document.querySelector('[data-kyn-set-bar]');
    if (!bar) return;
    var step = parseInt(new URLSearchParams(window.location.search).get('paso'), 10);
    var set = read();
    var piece = set && set.pieces && set.pieces[step - 1];
    var here = decodeURIComponent(window.location.pathname).split('/products/')[1];
    if (!piece || !here || here.replace(/\/$/, '') !== piece.handle) return;

    var form = document.getElementById(bar.getAttribute('data-form'));
    var btn = form && form.querySelector('.pdp-atc');
    if (!btn) return;
    var label = btn.querySelector('.pdp-atc__label');
    var errorEl = form.querySelector('.pdp-form__error');
    var total = set.pieces.length;
    var next = set.pieces[step];
    var busy = false;

    function fill(text) {
      return text.replace('[n]', step).replace('[t]', total).replace('[p]', next ? next.title : '');
    }
    function goNext() {
      if (next) { window.location.href = stepUrl(set, step + 1); return; }
      clear();
      window.location.href = bar.getAttribute('data-cart');
    }
    function render() {
      var saved = read();
      var done = saved ? saved.done : total;
      busy = false;
      bar.querySelector('[data-set-name]').textContent = set.name;
      bar.querySelector('[data-set-step]').textContent = fill(bar.getAttribute('data-text-step'));
      var list = bar.querySelector('[data-set-pieces]');
      list.textContent = '';
      set.pieces.forEach(function (p, i) {
        var li = document.createElement('li');
        li.textContent = p.title;
        if (i < done) li.className = 'is-done';
        if (i === step - 1) { li.className += ' is-now'; li.setAttribute('aria-current', 'step'); }
        list.appendChild(li);
      });
      var already = done >= step;
      var text = fill(bar.getAttribute(already
        ? (next ? 'data-text-skip' : 'data-text-cart')
        : (next ? 'data-text-next' : 'data-text-last')));
      btn.dataset.labelAdd = text;
      if (!btn.disabled) label.textContent = text;
      btn.removeAttribute('aria-busy');
      bar.querySelector('[data-set-already]').hidden = !already;
      bar.hidden = false;
      form.closest('.pdp-wrap').classList.add('is-set');
    }

    render();
    /* Al volver con el boton Atras la pagina puede salir de memoria: se actualiza */
    window.addEventListener('pageshow', function (e) { if (e.persisted) render(); });

    bar.querySelector('[data-set-exit]').addEventListener('click', function () {
      clear();
      window.location.href = window.location.pathname;
    });

    form.addEventListener('submit', function (e) {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (busy) return;
      var saved = read();
      if (!saved || saved.done >= step) { goNext(); return; }
      busy = true;
      btn.setAttribute('aria-busy', 'true');
      if (errorEl) errorEl.hidden = true;
      var data = new FormData(form);
      data.set('quantity', '1');
      fetch(bar.getAttribute('data-add'), {
        method: 'POST',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: data
      }).then(function (r) {
        return r.json().then(function (body) {
          if (!r.ok) throw new Error(body.description || '');
        });
      }).then(function () {
        saved.done = step;
        write(saved);
        goNext();
      }).catch(function (err) {
        busy = false;
        btn.removeAttribute('aria-busy');
        if (errorEl) {
          errorEl.textContent = err.message && err.name !== 'TypeError' && err.name !== 'SyntaxError' ? err.message : bar.getAttribute('data-text-error');
          errorEl.hidden = false;
        }
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
}());
