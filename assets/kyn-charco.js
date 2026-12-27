/* KYN: la prueba del charco. Usado por sections/material-charco.liquid */
(function () {
  function iniciar(raiz) {
    if (raiz.dataset.listo) return;
    raiz.dataset.listo = '1';
    var pista = raiz.querySelector('.charco__pista');
    var lista = raiz.querySelector('[role="tablist"]');
    var botones = Array.prototype.slice.call(raiz.querySelectorAll('[role="tab"]'));
    if (!pista || !lista || !botones.length) return;

    function saltar() {
      pista.classList.remove('is-salto');
      void pista.getBoundingClientRect();
      pista.classList.add('is-salto');
    }

    function elegir(boton) {
      botones.forEach(function (b) {
        var activo = b === boton;
        b.setAttribute('aria-selected', activo ? 'true' : 'false');
        b.tabIndex = activo ? 0 : -1;
        var panel = document.getElementById(b.getAttribute('aria-controls'));
        if (panel) panel.hidden = !activo;
      });
      pista.dataset.prueba = boton.dataset.prueba;
    }

    lista.hidden = false;
    raiz.classList.add('charco--listo');
    elegir(botones[0]);

    botones.forEach(function (boton, i) {
      boton.addEventListener('click', function () { elegir(boton); saltar(); });
      boton.addEventListener('keydown', function (e) {
        var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: botones.length - 1 }[e.key];
        if (n === undefined) return;
        e.preventDefault();
        var otro = botones[(n + botones.length) % botones.length];
        elegir(otro); saltar(); otro.focus();
      });
    });

    if ('IntersectionObserver' in window) {
      var ojo = new IntersectionObserver(function (vistas) {
        if (!vistas[0].isIntersecting) return;
        ojo.disconnect();
        saltar();
      }, { threshold: 0.5 });
      ojo.observe(pista);
    }

    raiz.addEventListener('shopify:block:select', function (e) {
      var boton = raiz.querySelector('[aria-controls="' + e.target.id + '"]');
      if (boton) { elegir(boton); saltar(); }
    });
  }

  function todas() { document.querySelectorAll('[data-charco]').forEach(iniciar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', todas);
  else todas();
  document.addEventListener('shopify:section:load', todas);
})();
