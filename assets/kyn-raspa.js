/* KYN: raspa y compara. Usado por sections/material-raspa.liquid */
(function () {
  var calma = window.matchMedia('(prefers-reduced-motion: reduce)');

  function pieza(el) {
    var lienzo = el.querySelector('canvas');
    var ctx = lienzo.getContext('2d');
    var cuerpo = new Path2D('M150 140C92 140 58 184 58 240C58 300 98 340 150 340C202 340 242 300 242 240C242 184 208 140 150 140Z');
    var antes = null, camino = 0;

    function pintar() {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, 300, 372);
      var oro = ctx.createLinearGradient(40, 20, 260, 360);
      oro.addColorStop(0, '#E9CB7C'); oro.addColorStop(0.5, '#CFA143'); oro.addColorStop(1, '#B58430');
      ctx.strokeStyle = oro; ctx.lineCap = 'round';
      ctx.lineWidth = 23; ctx.beginPath(); ctx.arc(150, 56, 32, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 31; ctx.beginPath(); ctx.moveTo(150, 100); ctx.lineTo(150, 126); ctx.stroke();
      ctx.lineWidth = 47;
      ctx.stroke(cuerpo);
      antes = null; camino = 0;
      el.classList.remove('is-raspada');
    }

    function raspar(x, y) {
      if (!antes) antes = [x, y];
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000'; ctx.fillStyle = '#000'; ctx.lineCap = 'round';
      ctx.lineWidth = 15;
      ctx.beginPath(); ctx.moveTo(antes[0], antes[1]); ctx.lineTo(x, y); ctx.stroke();
      for (var i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30, 1 + Math.random() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineWidth = 47;
      /* solo cuenta lo que se raspa sobre el metal */
      if (ctx.isPointInStroke(cuerpo, x * 2, y * 2)) camino += Math.hypot(x - antes[0], y - antes[1]);
      antes = [x, y];
      if (camino > 90) el.classList.add('is-raspada');
    }

    function punto(e) {
      var r = lienzo.getBoundingClientRect();
      return [(e.clientX - r.left) * 300 / r.width, (e.clientY - r.top) * 372 / r.height];
    }

    lienzo.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' && !e.buttons) return;
      var p = punto(e); raspar(p[0], p[1]);
    });
    lienzo.addEventListener('pointerdown', function (e) { antes = null; var p = punto(e); raspar(p[0], p[1]); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) {
      lienzo.addEventListener(t, function () { antes = null; });
    });

    pintar();
    return { pintar: pintar, raspar: raspar, soltar: function () { antes = null; } };
  }

  function iniciar(raiz) {
    if (raiz.dataset.listo) return;
    raiz.dataset.listo = '1';
    raiz.classList.add('raspa--listo');
    var piezas = Array.prototype.map.call(raiz.querySelectorAll('.raspa__pieza'), pieza);
    var accion = raiz.querySelector('.raspa__accion');
    var boton = accion.querySelector('button');
    var raspados = false, corre = false;
    accion.hidden = false;

    function lugar(t) { return [40 + 220 * (0.5 + 0.5 * Math.sin(t * Math.PI * 13)), 176 + 160 * t]; }

    boton.addEventListener('click', function () {
      if (corre) return;
      if (raspados) {
        piezas.forEach(function (p) { p.pintar(); });
        raspados = false; boton.textContent = boton.dataset.raspar;
        return;
      }
      var paso = 0, total = 120;
      corre = true;
      piezas.forEach(function (p) { p.soltar(); });
      function avanzar(n) {
        for (var i = 0; i < n && paso <= total; i++, paso++) {
          var q = lugar(paso / total);
          piezas.forEach(function (p) { p.raspar(q[0], q[1]); });
        }
      }
      function fin() {
        piezas.forEach(function (p) { p.soltar(); });
        corre = false; raspados = true; boton.textContent = boton.dataset.reiniciar;
      }
      if (calma.matches) { avanzar(total + 1); fin(); return; }
      (function cuadro() { avanzar(2); if (paso > total) fin(); else requestAnimationFrame(cuadro); })();
    });
  }

  function todas() { document.querySelectorAll('[data-raspa]').forEach(iniciar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', todas);
  else todas();
  document.addEventListener('shopify:section:load', todas);
})();
