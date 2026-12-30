/* Página de links con Kenna: correa con física, boop, colores, zoomies y sonidos (apagados de inicio). */
(() => {
  const root = document.querySelector('[data-kl]');
  if (!root) return;
  const $ = (s, el = root) => el.querySelector(s), $$ = (s, el = root) => [...el.querySelectorAll(s)];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const col = $('.kl-col'), svg = $('.kl-correa'), kenna = $('.kl-kenna'), globo = $('.kl-globo'), asa = $('.kl-asa');
  const items = $$('.kl-item'), trazos = $$('path', svg), argollas = $('.kl-argollas');
  const frases = (k) => (root.dataset[k] || '').split(/<br\s*\/?>/).map((t) => t.trim()).filter(Boolean);
  const azar = (a) => a[Math.floor(Math.random() * a.length)];

  /* ---------- voz de Kenna ---------- */
  const di = (t) => {
    if (!t) return;
    globo.textContent = t;
    if (!quieto.matches) globo.animate([{ transform: 'translateX(-50%) scale(.85)' }, { transform: 'translateX(-50%) scale(1.06)' }, { transform: 'translateX(-50%)' }], { duration: 260, easing: 'ease-out' });
  };
  const relojes = {};
  const gesto = (c, ms) => { root.classList.add(c); clearTimeout(relojes[c]); relojes[c] = setTimeout(() => root.classList.remove(c), ms); };

  /* ---------- sonido ---------- */
  let ac = null, suena = false;
  const tono = (de, a, dur, tipo = 'sine', vol = 0.16, en = 0) => {
    if (!suena || !ac) return;
    const t = ac.currentTime + en, o = ac.createOscillator(), g = ac.createGain();
    o.type = tipo; o.frequency.setValueAtTime(de, t); o.frequency.exponentialRampToValueAtTime(a, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  };
  const fx = {
    chillon: () => { tono(700, 1500, 0.09, 'triangle'); tono(1400, 620, 0.13, 'triangle', 0.13, 0.1); },
    guau: () => { tono(420, 170, 0.12, 'sawtooth', 0.12); tono(460, 160, 0.14, 'sawtooth', 0.12, 0.19); },
    clic: () => { tono(2400, 1900, 0.05, 'square', 0.04); tono(3200, 2600, 0.07, 'sine', 0.07, 0.05); },
    zum: () => tono(240, 1100, 0.4, 'triangle', 0.12),
  };
  const son = $('.kl-son');
  son.addEventListener('click', () => {
    suena = !suena; son.setAttribute('aria-pressed', suena);
    if (suena) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { suena = false; }
      fx.guau(); di('¡Guau!');
    }
  });

  /* ---------- corazones KYN ---------- */
  const corazones = (x, y, n = 7) => {
    if (quieto.matches) return;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('span'); c.className = 'kl-cora';
      c.innerHTML = '<svg viewBox="0 0 40 44"><path d="M20 39C12 29 4 22 4 13 4 6 13 2 19 12c5-11 17-8 17 1 0 10-9 16-16 26z" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      c.style.left = x - 12 + 'px'; c.style.top = y - 12 + 'px'; root.appendChild(c);
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, d = 60 + Math.random() * 80;
      c.animate([{ transform: 'scale(.4)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(${(Math.random() - 0.5) * 70}deg) scale(1.1)`, opacity: 1, offset: 0.6 }, { transform: `translate(${Math.cos(a) * d * 1.2}px,${Math.sin(a) * d + 26}px) scale(.9)`, opacity: 0 }], { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.16,1,.3,1)' }).onfinish = () => c.remove();
    }
  };
  const centro = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  /* ---------- correa: cada punto vuelve a su lugar y arrastra a sus vecinos ---------- */
  let casa = [], u = [], amarres = [], vivo = false, agarre = null;
  const curva = (p) => { // Catmull-Rom a Bézier
    let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
    }
    return d;
  };
  const mide = () => {
    const W = col.clientWidth, e = $('.kl-escena'), y0 = e.offsetTop + 208, pie = e.offsetTop + e.offsetHeight, lista = $('.kl-lista').offsetTop;
    const nodos = [[W / 2 + 70, y0 - 28], [Math.min(W / 2 + 128, W - 34), y0 - 14], [W - 21, y0 + 26], [W - 19, pie]]; amarres = [];
    items.forEach((it, i) => {
      const der = i % 2 === 0, x = der ? it.offsetLeft + it.offsetWidth + 15 : it.offsetLeft - 15, y = lista + (it.offsetParent === col ? it.offsetTop - lista : it.offsetTop), h = it.offsetHeight;
      if (i) nodos.push([der ? x - 26 : x + 26, y - 15]);
      nodos.push([x, y + 14], [x, y + h - 14]);
      nodos.push([der ? x - 26 : x + 26, y + h + 15]); amarres.push({ it, y: y + h / 2, x });
    });
    const fin = $('.kl-fin').offsetTop + 10;
    nodos.push([W / 2, fin - 14], [W / 2, fin]);
    // puntos cada ~18 px sobre la curva
    trazos[0].setAttribute('d', curva(nodos));
    const L = trazos[0].getTotalLength(), n = Math.max(20, Math.round(L / 18));
    casa = Array.from({ length: n + 1 }, (_, i) => { const q = trazos[0].getPointAtLength((L * i) / n); return [q.x, q.y]; });
    u = casa.map(() => [0, 0, 0, 0]);
    amarres.forEach((m) => { m.i = casa.reduce((b, p, i) => (Math.hypot(p[0] - m.x, p[1] - m.y) < Math.hypot(casa[b][0] - m.x, casa[b][1] - m.y) ? i : b), 0); });
    argollas.innerHTML = amarres.map(() => '<circle r="10"/>').join('');
    pinta();
  };
  const pinta = () => {
    const p = casa.map((c, i) => [c[0] + u[i][0], c[1] + u[i][1]]), d = curva(p);
    trazos.forEach((t) => t.setAttribute('d', d));
    amarres.forEach((m, k) => {
      const c = argollas.children[k]; c.setAttribute('cx', p[m.i][0]); c.setAttribute('cy', p[m.i][1]);
      const s = k % 2 ? 1 : -1; // gira desde el lado contrario a la correa
      m.it.style.transform = `translate(${(u[m.i][0] * 0.35).toFixed(2)}px,${(u[m.i][1] * 0.35).toFixed(2)}px) rotate(${(-s * u[m.i][1] * 0.09 + u[m.i][0] * 0.05).toFixed(2)}deg)`;
    });
    const f = u[u.length - 1];
    asa.style.transform = `translate(${f[0].toFixed(1)}px,${f[1].toFixed(1)}px) rotate(${(-f[0] * 0.14).toFixed(1)}deg)`;
  };
  const paso = () => {
    const n = u.length - 1; let e = 0;
    for (let r = 0; r < 3; r++) {
      for (let i = 1; i <= n; i++) {
        const a = u[i], b = u[i - 1], c = i < n ? u[i + 1] : u[i];
        if (i === n && agarre) { a[0] += (agarre[0] - a[0]) * 0.5; a[1] += (agarre[1] - a[1]) * 0.5; a[2] = a[3] = 0; continue; }
        const k = i === n ? 0.02 : 0.0022;
        a[2] = (a[2] + 0.3 * (b[0] + c[0] - 2 * a[0]) - k * a[0]) * 0.972;
        a[3] = (a[3] + 0.3 * (b[1] + c[1] - 2 * a[1]) - k * a[1]) * 0.972;
      }
      for (let i = 1; i <= n; i++) { u[i][0] += u[i][2]; u[i][1] += u[i][3]; }
    }
    for (const q of u) e = Math.max(e, Math.abs(q[0]) + Math.abs(q[1]) + Math.abs(q[2]) + Math.abs(q[3]));
    if (e < 0.15 && !agarre) { u.forEach((q) => q.fill(0)); pinta(); vivo = false; return; }
    pinta(); requestAnimationFrame(paso);
  };
  const anima = () => { if (!vivo && !quieto.matches) { vivo = true; requestAnimationFrame(paso); } };
  const empuja = (i, x, y) => { for (let j = -3; j <= 3; j++) if (u[i + j]) { const g = 1 - Math.abs(j) / 4; u[i + j][2] += x * g; u[i + j][3] += y * g; } anima(); };

  /* ---------- jalar ---------- */
  let ini = null, jalones = 0, ultimo = 0;
  const jalon = () => {
    if (jugando) return;
    fx.guau(); gesto('feliz', 1100); gesto(jalones % 2 ? 'ladea' : 'ladea2', 700);
    corazones(...centro(kenna), 6);
    const f = frases('jalon');
    if (jalones < f.length) { di(f[jalones]); jalones++; } else { jalones = 0; zoomies(); }
  };
  asa.addEventListener('pointerdown', (e) => { ini = [e.clientX, e.clientY]; agarre = [0, 0]; asa.setPointerCapture(e.pointerId); fx.clic(); anima(); });
  asa.addEventListener('pointermove', (e) => {
    if (!ini) return;
    const dx = e.clientX - ini[0], dy = e.clientY - ini[1], d = Math.hypot(dx, dy) || 1, r = (130 * d) / (d + 110);
    agarre = [(dx / d) * r, (dy / d) * r];
  });
  const suelta = (e) => {
    if (!ini) return;
    const d = agarre ? Math.hypot(...agarre) : 0; ini = agarre = null; ultimo = Date.now();
    if (e.type === 'pointercancel') return anima();
    if (d < 12) empuja(u.length - 3, 0, 9); else anima();
    jalon();
  };
  asa.addEventListener('pointerup', suelta); asa.addEventListener('pointercancel', suelta);
  asa.addEventListener('click', (e) => { if (e.detail === 0 || Date.now() - ultimo > 600) { empuja(u.length - 3, 0, 9); jalon(); } }); // teclado y lectores

  /* ---------- boop, letras y colores ---------- */
  let nb = 0;
  kenna.addEventListener('click', () => {
    if (jugando) return;
    const f = frases('boop'); di(f[nb++ % f.length]);
    fx.chillon(); gesto('boop', 160); gesto('feliz', 600); gesto(nb % 2 ? 'ladea' : 'ladea2', 750); corazones(...centro(kenna), 5);
  });
  $$('.kl-letrero i').forEach((l, i) => l.addEventListener('click', () => {
    tono([392, 494, 587][i], [392, 494, 587][i] * 1.01, 0.25, 'triangle');
    if (!quieto.matches) l.animate([{ transform: 'none' }, { transform: 'translateY(-16px) rotate(-8deg)' }, { transform: 'scale(1.08,.9)' }, { transform: 'none' }], { duration: 480, easing: 'ease-out' });
  }));
  $$('.kl-color').forEach((b) => b.addEventListener('click', () => {
    const c = b.dataset.color, v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    root.style.setProperty('--correa', c);
    root.classList.toggle('noche', v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11 < 60);
    $$('.kl-color').forEach((o) => o.setAttribute('aria-pressed', o === b));
    fx.clic(); gesto('ladea', 600); di(b.dataset.frase); empuja(4, 5, 3); empuja(Math.floor(u.length / 2), -5, 3);
  }));

  /* ---------- sigue al dedo ---------- */
  const mira = (e) => { // se inclina hacia el dedo
    if (quieto.matches) return;
    const [x, y] = centro(kenna), dx = Math.max(-1, Math.min(1, (e.clientX - x) / 200)), dy = Math.max(-1, Math.min(1, (e.clientY - y) / 400));
    kenna.style.transform = `translate(${(dx * 7).toFixed(1)}px,${(dy * 2).toFixed(1)}px) rotate(${(dx * 3).toFixed(1)}deg)`;
  };
  addEventListener('pointermove', mira, { passive: true }); addEventListener('pointerdown', mira, { passive: true });
  let sy = scrollY;
  addEventListener('scroll', () => { const d = Math.max(-40, Math.min(40, scrollY - sy)); sy = scrollY; if (Math.abs(d) > 5 && !agarre) amarres.forEach((m, k) => empuja(m.i, (k % 2 ? -1 : 1) * Math.abs(d) * 0.012, d * 0.02)); }, { passive: true });

  /* ---------- zoomies: se asoma detrás de los links y hay que atraparla ---------- */
  let jugando = false;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const trote = new Image(); trote.src = root.dataset.trote; trote.alt = '';
  async function trota() { // cruza la pantalla dando brincos
    if (quieto.matches) return;
    const c = document.createElement('div'); c.className = 'kl-trote'; c.appendChild(trote);
    c.style.top = scrollY - col.getBoundingClientRect().top - scrollY + innerHeight * 0.42 + 'px'; col.appendChild(c);
    const W = col.clientWidth, b = trote.animate([{ transform: 'translateY(0) rotate(5deg)' }, { transform: 'translateY(-46px) rotate(-7deg)' }, { transform: 'translateY(0) rotate(5deg)' }], { duration: 290, iterations: Infinity, easing: 'ease-in-out' });
    await c.animate([{ transform: 'translateX(-260px)' }, { transform: `translateX(${W + 60}px)` }], { duration: 1050, easing: 'linear' }).finished; fx.zum();
    await c.animate([{ transform: `translateX(${W + 60}px) scaleX(-1)` }, { transform: 'translateX(-260px) scaleX(-1)' }], { duration: 850, easing: 'linear' }).finished;
    b.cancel(); c.remove();
  }
  async function zoomies() {
    if (!items.length) return;
    jugando = true; const total = 6; let n = 0, antes = -1;
    di(root.dataset.zoomies); fx.zum(); await espera(750);
    root.classList.add('fuera'); await trota();
    for (let v = 0; v < total; v++) {
      // solo detrás de links que están a la vista
      let ops = items.map((it, i) => i).filter((i) => { const r = items[i].getBoundingClientRect(); return i !== antes && r.top > 110 && r.top < innerHeight - 30; });
      if (!ops.length) ops = [items.length - 1];
      const i = azar(ops); antes = i;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'kl-asoma'; b.setAttribute('aria-label', 'Atrapar a Kenna');
      b.appendChild($('.kd', kenna).cloneNode(true)); b.style.left = 8 + Math.random() * (items[i].offsetWidth - 166) + 'px';
      items[i].prepend(b); b.getBoundingClientRect(); b.classList.add('arriba'); fx.zum();
      let ok = false;
      const atrapa = new Promise((r) => b.addEventListener('click', () => { if (ok) return; ok = true; n++; fx.chillon(); corazones(...centro(b), 8); di(root.dataset.atrapada); r(); }));
      await Promise.race([atrapa, espera(1250)]);
      if (ok) await espera(180);
      ok = true; b.classList.remove('arriba'); await espera(230); b.remove();
    }
    root.classList.remove('fuera'); await espera(250);
    di(root.dataset.fin.replace('[n]', n).replace('[t]', total)); fx.guau(); gesto('feliz', 1200); jugando = false;
    if (n) corazones(...centro(kenna), 4 + n * 2);
  }

  mide(); addEventListener('resize', mide); addEventListener('load', mide);
  if (document.fonts) document.fonts.ready.then(mide);
  setTimeout(() => empuja(amarres[0] ? amarres[0].i : 5, 5, 4), 900);
})();
