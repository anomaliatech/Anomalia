/* MOTION KIT v2 · Cazador de Webs — split-text, reveals, unveils,
   parallax, tilt 3D, contadores, marquee y barra de progreso.
   Vanilla, sin dependencias. Se activa solo al cargar la página. */
(function () {
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Barra de progreso de scroll (se crea sola)
  if (!reduced) {
    var bar = document.createElement("div");
    bar.className = "mk-progress";
    document.body.appendChild(bar);
    // lo que mide la página se lee al cambiar de tamaño, no en cada scroll (leerlo obliga a recalcular la maqueta)
    var h = document.documentElement, largo = 1;
    var onScroll = function () { bar.style.transform = "scaleX(" + scrollY / largo + ")"; };
    var mideLargo = function () { largo = h.scrollHeight - h.clientHeight || 1; onScroll(); };
    addEventListener("scroll", onScroll, { passive: true }); mideLargo();
    addEventListener("resize", mideLargo, { passive: true });
    addEventListener("load", mideLargo);
    if (window.ResizeObserver) new ResizeObserver(mideLargo).observe(document.body);
  }

  // Si no hay intro, los split-text no esperan al telón
  if (!document.querySelector(".mk-intro")) {
    document.documentElement.style.setProperty("--mk-split-base", "0.1s");
  }

  // Split-text: trocea .mk-split en palabras animables.
  // Si el titular trae <br>, respeta ese corte: cada línea en su propio bloque.
  document.querySelectorAll(".mk-split").forEach(function (el) {
    var lines = el.innerHTML.split(/<br\s*\/?>/i);
    var multiline = lines.length > 1;
    el.textContent = "";
    var i = 0;
    lines.forEach(function (lineHTML) {
      var tmp = document.createElement("div");
      tmp.innerHTML = lineHTML;
      var words = (tmp.textContent || "").trim().split(/\s+/).filter(Boolean);
      if (!words.length) return;
      var target = multiline ? document.createElement("span") : el;
      if (multiline) target.className = "mk-line";
      words.forEach(function (w) {
        var wrap = document.createElement("span");
        wrap.className = "mk-w";
        var inner = document.createElement("span");
        inner.textContent = w;
        inner.style.setProperty("--mk-i", i++);
        wrap.appendChild(inner);
        target.appendChild(wrap);
        target.appendChild(document.createTextNode(" "));
      });
      if (multiline) el.appendChild(target);
    });
  });

  // Reveals y unveils al scroll
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("mk-in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.18 });
  document.querySelectorAll(".mk-reveal, .mk-unveil").forEach(function (el) { io.observe(el); });

  // La «A» de cabecera (.an-marca-sube): sube cuando su parte visible entra en pantalla, no al cargar (en el móvil la
  // cabecera es muy alta y la «A» está abajo). Se mide la cabecera: la «A» escondida está fuera de ella y un
  // IntersectionObserver sobre la propia «A» no la vería nunca. Con «reducir movimiento» motion.css no la esconde.
  document.querySelectorAll(".an-marca-sube").forEach(function (a) {
    if (reduced) { a.classList.add("is-arriba"); return; }
    var caja = a.parentNode, hecho = false, pedido = false;
    var mira = function () {
      pedido = false;
      if (hecho) return;
      var r = caja.getBoundingClientRect();
      // lo de arriba de la parte visible de la «A» en su sitio (sale un 14 % por abajo) pasa del 90 % de la pantalla
      if (r.bottom - a.offsetHeight * 0.86 < innerHeight * 0.9 && r.bottom > 0) {
        hecho = true;
        removeEventListener("scroll", pide);
        removeEventListener("resize", pide);
        requestAnimationFrame(function () { a.classList.add("is-arriba"); });
      }
    };
    var pide = function () { if (!pedido) { pedido = true; requestAnimationFrame(mira); } };
    addEventListener("scroll", pide, { passive: true });
    addEventListener("resize", pide, { passive: true });
    requestAnimationFrame(mira);
  });

  // Contadores: <span class="mk-counter" data-value="1973" data-suffix=""></span>
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  var ioCount = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      ioCount.unobserve(e.target);
      var el = e.target;
      var target = parseFloat(el.dataset.value || "0");
      var suffix = el.dataset.suffix || "";
      var decimals = (el.dataset.value || "").includes(".") ? 1 : 0;
      var t0 = null;
      var step = function (ts) {
        if (!t0) t0 = ts;
        var p = Math.min((ts - t0) / 1400, 1);
        el.textContent = (target * easeOut(p)).toFixed(decimals) + suffix;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: 0.6 });
  document.querySelectorAll(".mk-counter").forEach(function (el) { ioCount.observe(el); });

  // Tilt 3D en cards
  if (!reduced) {
    document.querySelectorAll(".mk-card").forEach(function (card) {
      card.addEventListener("mousemove", function (ev) {
        var r = card.getBoundingClientRect();
        var x = (ev.clientX - r.left) / r.width - 0.5;
        var y = (ev.clientY - r.top) / r.height - 0.5;
        card.style.transform = "translateY(-4px) rotateX(" + (-y * 2.5) + "deg) rotateY(" + (x * 2.5) + "deg)";
      });
      card.addEventListener("mouseleave", function () { card.style.transform = ""; });
    });
  }

  // Marquee: duplica el contenido para el bucle infinito
  document.querySelectorAll(".mk-marquee-track").forEach(function (track) {
    track.innerHTML += track.innerHTML;
  });

  // Motor de scrollytelling: cada [data-mk-scrolly] recibe --mk-p (progreso 0→1)
  // según su posición en el viewport. Los patrones 3D del CSS beben de esa variable.
  var scrollies = document.querySelectorAll("[data-mk-scrolly]");
  if (scrollies.length) {
    if (reduced) {
      scrollies.forEach(function (s) { s.style.setProperty("--mk-p", 1); });
    } else {
      var ticking = false;
      // El túnel: las pantallas de una película y su profundidad, leídas una vez.
      var tunelDe = function (s) {
        if (s._mkTunel) return s._mkTunel;
        var zs = [].map.call(s.querySelectorAll(".mk-zshot"), function (el) {
          return { el: el, zi: parseFloat(el.style.getPropertyValue("--zi")) || 0, vivo: null, lejos: null };
        });
        return (s._mkTunel = {
          zs: zs, n: parseFloat(s.style.getPropertyValue("--mk-nshots")) || parseFloat(s.dataset.mkShots) || 10,
          // solo túnel: nadie más lee --mk-p en la película, así que no hace falta ponerlo en ella
          solo: zs.length > 0 && !s.querySelector(".mk-shot") && !s.hasAttribute("data-mk-rail")
        });
      };
      // Pone el avance p (0→1) en una sección: --mk-p y, en las películas, la pantalla viva.
      // En un túnel el avance va en cada pantalla (--mk-q, que no se hereda: motion.css) y solo en las que están cerca
      // de la cámara. Ponerlo en la película obligaba a recalcular los estilos de toda la portada en cada fotograma.
      var aplica = function (s, p) {
          if (s._mkP !== p) {
            s._mkP = p;
            var tn = s.classList.contains("mk-film") ? tunelDe(s) : null;
            if (!tn || !tn.solo) s.style.setProperty("--mk-p", p.toFixed(4));
            // Película: marca el shot en escena (interactividad solo del vivo)
            if (tn) {
              if (!tn.solo) s.querySelectorAll(".mk-shot").forEach(function (shot) {
                var inV = parseFloat(shot.style.getPropertyValue("--in")) || 0;
                var outV = parseFloat(shot.style.getPropertyValue("--out")) || 1;
                if (p >= inV && p <= outV) shot.setAttribute("data-live", "");
                else shot.removeAttribute("data-live");
              });
              // Túnel 3D: vivo cuando la cámara está cerca de su profundidad
              tn.zs.forEach(function (z) {
                var f = p * (tn.n - 1) - z.zi;
                // lejos = no se ve (opacidad 0 fuera de −0,72 … 0,5), con margen: se prepara antes de aparecer
                var lejos = f < -1.25 || f > 0.75, vivo = f > -0.6 && f < 0.5;
                if (!lejos) z.el.style.setProperty("--mk-q", p.toFixed(4));
                if (lejos !== z.lejos) { z.lejos = lejos; z.el.toggleAttribute("data-lejos", lejos); }
                if (vivo !== z.vivo) { z.vivo = vivo; z.el.toggleAttribute("data-live", vivo); }
              });
            }
          }
      };
      // Mapa de pausa de una película: data-mk-pausa="zi:P" alarga el scroll P pantallas y, en ese tramo, la pantalla
      // zi casi no se mueve (avanza 0,05: nunca se para del todo y la inversa es única). g = avance lineal con el
      // scroll (0 … n−1+P); f = avance de la película (0 … n−1). ÚNICO sitio: lo usan updateScrollies, el foco, el
      // raíl y la guía externa (a3d). Sin el atributo, las cuatro funciones son la identidad exacta y la altura no cambia.
      var igual = function (v) { return v; };
      var mapaDe = function (s) {
        if (s._mkMapa) return s._mkMapa;
        var n = parseFloat(s.style.getPropertyValue("--mk-nshots")) || parseFloat(s.dataset.mkShots) || 10;
        // una o varias pausas: "zi:P" o "zi:P,zi:P" (en orden de zi)
        var lista = [];
        (s.getAttribute("data-mk-pausa") || "").split(",").forEach(function (t) {
          var q = /^\s*(\d+(?:\.\d+)?)\s*:\s*(\d*\.?\d+)\s*$/.exec(t);
          if (q && parseFloat(q[2]) > 0) lista.push({ zi: parseFloat(q[1]), P: parseFloat(q[2]) });
        });
        lista.sort(function (x, y) { return x.zi - y.zi; });
        var P = lista.reduce(function (t, x) { return t + x.P; }, 0), zi = lista.length ? lista[0].zi : 0;
        if (!(P > 0) || !(n > 1) || !s.classList.contains("mk-film")) {
          return (s._mkMapa = { P: 0, zi: 0, n: n, peli: igual, inv: igual, deScroll: igual, aScroll: igual });
        }
        var G = n - 1 + P;
        // en cada pausa la pantalla zi avanza solo 0,05 (de zi − 0,05 a zi) mientras el scroll recorre P + 0,05
        var peli = function (g) {
          for (var i = 0, off = 0; i < lista.length; off += lista[i].P, i++) {
            var x = lista[i], a = x.zi - 0.05 + off, b = x.zi + x.P + off;
            if (g <= a) return g - off;
            if (g < b) return x.zi - 0.05 + (g - a) * 0.05 / (b - a);
          }
          return g - off;
        };
        var inv = function (f) {
          for (var i = 0, off = 0; i < lista.length; off += lista[i].P, i++) {
            var x = lista[i], a = x.zi - 0.05 + off, b = x.zi + x.P + off;
            if (f <= x.zi - 0.05) return f + off;
            if (f < x.zi) return a + (f - (x.zi - 0.05)) * (b - a) / 0.05;
          }
          return f + off;
        };
        // la película dura P pantallas más de scroll (lo que mide una: (alto − 100vh) / (n − 1))
        var shots = parseFloat(s.style.getPropertyValue("--mk-shots")) || parseFloat(s.dataset.mkShots) || 8;
        s.style.height = "calc(" + shots + " * 150vh + " + (P * (shots * 150 - 100) / (n - 1)).toFixed(3) + "vh)";
        return (s._mkMapa = {
          P: P, zi: zi, n: n, peli: peli, inv: inv,
          deScroll: function (q) { return peli(q * G) / (n - 1); },   // fracción del scroll → avance p de la película
          aScroll: function (p) { return inv(p * (n - 1)) / G; }      // y al revés
        });
      };
      var updateScrollies = function () {
        ticking = false;
        scrollies.forEach(function (s) {
          // Una guía externa (la «A» de la portada, a3d.js) puede llevar el avance de una película con su propio
          // suavizado: pone s._mkGuia y llama a s._mkAplica(s, p) en cada fotograma. Sin guía, todo sigue como siempre.
          if (s._mkGuia) return;
          var r = s.getBoundingClientRect();
          // 0 cuando la sección asoma por abajo; 1 cuando su final llega arriba.
          var total = r.height - innerHeight;
          var p = total > 0
            ? -r.top / total                             // sección alta (mk-pin/mk-film): la "película" dura todo el tramo sticky
            : (innerHeight - r.top) / (innerHeight + r.height); // sección normal: progreso al atravesar el viewport
          aplica(s, total > 0 ? mapaDe(s).deScroll(Math.max(0, Math.min(1, p))) : Math.max(0, Math.min(1, p)));
        });
      };
      scrollies.forEach(function (s) { s._mkAplica = aplica; mapaDe(s); });
      // data-mk-shots="10" → --mk-shots (duración de la película)
      scrollies.forEach(function (s) {
        if (s.dataset.mkShots) s.style.setProperty("--mk-shots", s.dataset.mkShots);
      });
      // Raíl de progreso a la derecha (solo si hay película)
      var film = document.querySelector(".mk-film");
      var rail = null;
      if (film && film.hasAttribute("data-mk-rail")) {   // la barra lateral ya no se crea por defecto
        rail = document.createElement("div");
        rail.className = "mk-rail";
        rail.innerHTML = '<div class="mk-rail-thumb"></div>';
        document.body.appendChild(rail);
        var syncRail = function () { rail.style.setProperty("--mk-p", film.style.getPropertyValue("--mk-p") || 0); };
        addEventListener("scroll", function () { requestAnimationFrame(syncRail); }, { passive: true });
        syncRail();
        // Scrubber: pinchar/arrastrar en el raíl mueve la película
        var dragging = false;
        var scrub = function (clientY) {
          var rr = rail.getBoundingClientRect();
          var ratio = Math.max(0, Math.min(1, (clientY - rr.top) / rr.height));
          var total = film.offsetHeight - innerHeight;
          scrollTo(0, film.offsetTop + mapaDe(film).aScroll(ratio) * total);
        };
        rail.addEventListener("pointerdown", function (e) {
          dragging = true; rail.classList.add("mk-dragging");
          rail.setPointerCapture(e.pointerId); scrub(e.clientY); e.preventDefault();
        });
        rail.addEventListener("pointermove", function (e) { if (dragging) scrub(e.clientY); });
        addEventListener("pointerup", function () { dragging = false; rail.classList.remove("mk-dragging"); });
      }
      addEventListener("scroll", function () {
        if (!ticking) { ticking = true; requestAnimationFrame(updateScrollies); }
      }, { passive: true });
      addEventListener("resize", updateScrollies, { passive: true });
      addEventListener("load", updateScrollies);
      // Teclado: si el foco cae en una pantalla del túnel que no está en escena,
      // la película se desplaza hasta ella para que el foco se vea (WCAG 2.4.7).
      scrollies.forEach(function (s) {
        if (!s.classList.contains("mk-film")) return;
        s.addEventListener("focusin", function (e) {
          var shot = e.target.closest && e.target.closest(".mk-zshot");
          if (!shot || shot.hasAttribute("data-live")) return;
          var n = parseFloat(s.style.getPropertyValue("--mk-nshots")) || parseFloat(s.dataset.mkShots) || 10;
          var zi = parseFloat(shot.style.getPropertyValue("--zi")) || 0;
          var total = s.offsetHeight - innerHeight;
          var top = s.getBoundingClientRect().top + scrollY;
          scrollTo(0, top + mapaDe(s).aScroll(n > 1 ? zi / (n - 1) : 0) * total);
          updateScrollies();
        });
      });
      updateScrollies();
    }
  }

  // Parallax suave en secciones .mk-parallax (fallback iOS ya en CSS)
  if (!reduced) {
    var pxs = document.querySelectorAll(".mk-parallax");
    if (pxs.length) {
      var onPx = function () {
        pxs.forEach(function (s) {
          var r = s.getBoundingClientRect();
          if (r.bottom > 0 && r.top < innerHeight) {
            s.style.backgroundPosition = "center " + (r.top * -0.15) + "px";
          }
        });
      };
      addEventListener("scroll", onPx, { passive: true }); onPx();
    }
  }
})();
