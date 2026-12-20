/* Detalles de interacción comunes a toda la web de Anomalia:
   - la luz de las tarjetas sigue al cursor (--cx / --cy),
   - el motivo del hero de las landings se desplaza con el cursor (--mx / --my),
   - las cifras de resultados cuentan hasta su valor al entrar en pantalla.
   Sin dependencias. Se apaga con "reducir movimiento" y en pantallas táctiles. */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fino = matchMedia('(hover:hover) and (pointer:fine)').matches;

  /* ---- cifras que cuentan ---- */
  var fmt = new Intl.NumberFormat('es-ES');
  var cifras = document.querySelectorAll('[data-pm-count]');
  if (cifras.length && !reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        var el = e.target, fin = Number(el.getAttribute('data-pm-count')) || 0, t0 = null;
        var paso = function (ts) {
          if (!t0) t0 = ts;
          var p = Math.min((ts - t0) / 1600, 1);
          var v = fin * (1 - Math.pow(1 - p, 4));
          el.textContent = fmt.format(Math.round(v / 100) * 100);
          if (p < 1) requestAnimationFrame(paso); else el.textContent = fmt.format(fin);
        };
        requestAnimationFrame(paso);
        setTimeout(function () { el.textContent = fmt.format(fin); }, 2200);
      });
    }, { threshold: 0.5 });
    cifras.forEach(function (el) { io.observe(el); });
  }

  if (!fino || reduce) return;

  /* ---- luz de las tarjetas ---- */
  var SEL = '.card,.price-card,.z-svc,.cases-grid article,.pm-stat';
  document.addEventListener('pointermove', function (e) {
    var t = e.target.closest && e.target.closest(SEL);
    if (!t) return;
    var r = t.getBoundingClientRect();
    t.style.setProperty('--cx', (e.clientX - r.left).toFixed(0) + 'px');
    t.style.setProperty('--cy', (e.clientY - r.top).toFixed(0) + 'px');
  }, { passive: true });

  /* ---- hero de las landings: el motivo de fondo acompaña al cursor ---- */
  var hero = document.querySelector('.hero');
  var motivo = hero && hero.querySelector('.hero-motif');
  if (motivo && getComputedStyle(motivo).display !== 'none') {   // escondido (premium.css): no se calcula nada
    var tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    var tick = function () {
      x += (tx - x) * .08; y += (ty - y) * .08;
      hero.style.setProperty('--mx', x.toFixed(4));
      hero.style.setProperty('--my', y.toFixed(4));
      raf = (Math.abs(tx - x) > .002 || Math.abs(ty - y) > .002) ? requestAnimationFrame(tick) : 0;
    };
    addEventListener('pointermove', function (e) {
      if (scrollY > innerHeight) return;
      tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: true });
  }
})();

/* ---- Menú móvil: el botón despliega el menú de servicios bajo la barra (se cierra con Escape, al elegir o al tocar fuera) ---- */
(function () {
  'use strict';
  var bar = document.getElementById('bar') || document.querySelector('.bar');
  if (!bar) return;
  var btn = bar.querySelector('.bar-menu'), nav = bar.querySelector('.bar-nav');
  if (!btn || !nav) return;
  if (!nav.id) nav.id = 'menu-servicios';
  btn.setAttribute('aria-controls', nav.id);
  btn.hidden = false;
  function pon(abierto) {
    bar.classList.toggle('menu-abierto', abierto);
    btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    btn.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
  }
  btn.addEventListener('click', function (e) {
    var abrir = !bar.classList.contains('menu-abierto');
    pon(abrir);
    // Abierto con el teclado (Enter o espacio: el clic llega con detail 0): el foco pasa al primer enlace,
    // porque en el HTML el menú va antes que el botón y el Tab saltaría fuera.
    if (abrir && e.detail === 0) {
      var primero = [].filter.call(nav.querySelectorAll('a'), function (a) { return a.offsetParent !== null; })[0];
      if (primero) primero.focus();
    }
  });
  // Si el foco sale de la barra con el Tab, el menú se cierra.
  bar.addEventListener('focusout', function (e) {
    if (bar.classList.contains('menu-abierto') && e.relatedTarget && !bar.contains(e.relatedTarget)) pon(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && bar.classList.contains('menu-abierto')) { pon(false); btn.focus(); }
  });
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) pon(false); });
  document.addEventListener('click', function (e) {
    if (bar.classList.contains('menu-abierto') && !bar.contains(e.target)) pon(false);
  });
  var ancho = matchMedia('(min-width:1040px)');
  var alCambiar = function (m) { if (m.matches) pon(false); };
  if (ancho.addEventListener) ancho.addEventListener('change', alCambiar); else if (ancho.addListener) ancho.addListener(alCambiar);
})();
