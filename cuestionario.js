/* Cuestionario por pasos de Anomalia (componente compartido). Se monta solo en cada
   <div data-cuestionario>. Cuatro pasos: negocio, qué quiere mejorar, tamaño y plazo,
   y la llamada de diagnóstico (el correo o el teléfono, el que prefiera).
   Envía a /api/cuestionario y, si sale bien, lleva a /gracias.
   Atributos opcionales: data-cuestionario-titulo (nombre del formulario para lectores de
   pantalla), data-cuestionario-interes (id de interés que llega marcado, p. ej. "crm").
   En la página, ?interes=<id> y ?negocio=<id> en la URL marcan de entrada esas opciones.
   Las ids son las mismas que lib/cuestionario.js (lo comprueba scripts/prueba-backend.js). */
(function () {
  'use strict';
  var WA_NUM = '34601449173';
  var MAX_INTERESES = 3;
  var OPCIONES = {
    negocio: [
      ['reformas', 'Reformas y construcción'],
      ['piscinas', 'Piscinas'],
      ['solar', 'Placas solares e instalaciones'],
      ['clinica', 'Clínica o centro de salud'],
      ['pilates', 'Pilates, gimnasio o centro deportivo'],
      ['restaurante', 'Restaurante u hostelería'],
      ['hotel', 'Hotel o alojamiento'],
      ['inmobiliaria', 'Inmobiliaria'],
      ['comercio', 'Comercio o tienda'],
      ['despacho', 'Despacho o servicios profesionales'],
      ['otro', 'Otro']
    ],
    intereses: [
      ['escapan', 'Se me escapan clientes: llamadas o WhatsApps sin contestar'],
      ['presupuestos', 'Mando presupuestos y luego nadie los sigue'],
      ['crm', 'Llevo clientes, ventas y facturas en Excel, papel o de memoria'],
      ['web', 'Mi web no me trae clientes, o no tengo web'],
      ['horas', 'Pierdo horas en tareas repetitivas'],
      ['resenas', 'Quiero más reseñas y que los clientes vuelvan'],
      ['auditoria', 'No sé qué me frena: que alguien lo mire']
    ],
    equipo: [
      ['1', 'Solo yo'],
      ['2-5', '2 a 5'],
      ['6-15', '6 a 15'],
      ['16+', 'Más de 15']
    ],
    plazo: [
      ['ya', 'Cuanto antes'],
      ['1-3m', 'En 1-3 meses'],
      ['mirando', 'Solo estoy mirando']
    ]
  };
  // Iconos propios (viewBox 24, trazo 1.6, como los del pie). Uno por opción.
  var ICO = {
    reformas: 'M2.5 17.5h19M4.5 17.5V15a7.5 7.5 0 0 1 15 0v2.5M10 8.2V6.5h4v1.7M12 6.5V12',
    piscinas: 'M8 15V5.5a2 2 0 0 0-4 0M16 15V5.5a2 2 0 0 0-4 0M8 8.5h8M8 12h8M3 17.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M3 21c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0',
    solar: 'M7 11h14l-2.5 9.5h-14zM5.8 15.75h14M11.7 11l-2.5 9.5M16.3 11l-2.5 9.5M4 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 1v.5M6 8.5V9M2 5h-.5M10.5 5H10',
    clinica: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8v8M8 12h8',
    pilates: 'M5 7h3v10H5zM16 7h3v10h-3zM2.5 10v4M21.5 10v4M8 12h8',
    restaurante: 'M6.5 3v5.5a2.5 2.5 0 0 0 5 0V3M9 3v18M17.5 21V3c-2 1.5-3 4-3 7.5h3',
    hotel: 'M3 6v14M3 16h18v4M21 16v-3a3 3 0 0 0-3-3h-8v6M5 12a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0',
    inmobiliaria: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h5M13.8 14.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M16 16.7V21M16 19h1.6',
    comercio: 'M5 8h14l-1 13H6zM9 8V6.5a3 3 0 0 1 6 0V8',
    despacho: 'M3.5 8h17v11.5h-17zM9 8V5.5h6V8M3.5 13h17',
    otro: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 8v8M8 12h8',
    escapan: 'M6.6 3.5h-2a1.6 1.6 0 0 0-1.6 1.8 16 16 0 0 0 14.7 14.7 1.6 1.6 0 0 0 1.8-1.6v-2l-3.6-1.5-1.8 1.8a12 12 0 0 1-5.8-5.8l1.8-1.8zM15 3h6v6M21 3l-6.5 6.5',
    presupuestos: 'M12 21.5H5.5v-19H14l4.5 4.5v4M14 2.5V7h4.5M11.5 9.3a2.8 2.8 0 1 0 0 4.4M6.8 10.8h3.4M6.8 12.3h3.4M14 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M17.5 15.8v1.9l1.2.8',
    crm: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM10 3v18M10 9h9M10 15h9M14.5 3v18M3.5 7H6M3.5 12H6M3.5 17H6',
    web: 'M3 5h18v14H3zM3 9h18M6 7h.01M8.5 7h.01',
    horas: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4M12 8v4l2.5 2',
    resenas: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
    auditoria: 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.5 15.5l5 5'
  };
  // Cómo se ve cada respuesta en la ficha del paso 4 (corto, para los chips).
  var CORTO = {
    reformas: 'Reformas', piscinas: 'Piscinas', solar: 'Placas solares', clinica: 'Clínica', pilates: 'Pilates o gimnasio',
    restaurante: 'Hostelería', hotel: 'Hotel', inmobiliaria: 'Inmobiliaria', comercio: 'Comercio', despacho: 'Despacho',
    escapan: 'Se escapan clientes', presupuestos: 'Seguir presupuestos', crm: 'Clientes en Excel',
    web: 'Web que capte', horas: 'Tareas repetitivas', resenas: 'Más reseñas', auditoria: 'Que alguien lo mire',
    '1': 'Solo yo', '2-5': '2 a 5 personas', '6-15': '6 a 15 personas', '16+': 'Más de 15',
    ya: 'Cuanto antes', '1-3m': 'En 1 a 3 meses', mirando: 'Solo mirando'
  };
  var NOMBRES = ['Negocio', 'Qué mejorar', 'Tu equipo', 'Tu diagnóstico'];
  var TOTAL = 4;
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  var CHECK = SVG + ' class="cq-check"><path d="M6 12.5l3.8 3.8L18 8"/></svg>';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var n = 0; // para ids únicas si hay más de un cuestionario en la página

  function evento(nombre, datos) {
    if (typeof window.anomaliaEvento === 'function') { window.anomaliaEvento(nombre, datos || {}); return; }
    window.dataLayer = window.dataLayer || [];
    var e = { event: nombre }; for (var k in (datos || {})) e[k] = datos[k];
    window.dataLayer.push(e);
  }
  function etiqueta(grupo, id) {
    for (var i = 0; i < OPCIONES[grupo].length; i++) if (OPCIONES[grupo][i][0] === id) return OPCIONES[grupo][i][1];
    return id;
  }
  // Tarjeta: input real (invisible, nunca display:none), icono, texto y marca.
  function opciones(grupo, tipo, conIcono) {
    return OPCIONES[grupo].map(function (o) {
      return '<label class="cq-op cq-op-' + o[0].replace(/[^a-z0-9]/g, '') + '"><input type="' + tipo + '" name="' + grupo + '" value="' + o[0] + '">' +
        (conIcono ? SVG + ' class="cq-ico"><path d="' + ICO[o[0]] + '"/></svg>' : '') +
        '<span class="cq-txt">' + o[1] + '</span>' +
        (conIcono ? '<span class="cq-marca">' + CHECK + '</span>' : '') + '</label>';
    }).join('');
  }

  // Lo que tapa la parte de abajo de la pantalla: el aviso de cookies o la barra fija del
  // chat (los dos en bottom:0; el aviso queda encima). Se usa el mayor de los dos.
  function alto(el) { return el && el.classList.contains('show') ? Math.round(el.getBoundingClientRect().height) : 0; }
  function tapa() {
    var t = Math.max(alto(document.getElementById('cookie')), alto(document.querySelector('.agbar')));
    Array.prototype.forEach.call(document.querySelectorAll('.cq'), function (f) { f.style.setProperty('--cq-tapa', t + 'px'); });
    return t;
  }
  function vigilarTapa() {
    var mo = window.MutationObserver;
    tapa();
    window.addEventListener('resize', tapa);
    if (!mo) return;
    var vistos = [];
    function observar(el) {
      if (!el || vistos.indexOf(el) > -1) return;
      vistos.push(el);
      new mo(tapa).observe(el, { attributes: true, attributeFilter: ['class'] });
    }
    observar(document.getElementById('cookie'));
    // .agbar la crea agchat.js (con defer): si aún no está, se espera a que aparezca.
    var bar = document.querySelector('.agbar');
    if (bar) { observar(bar); return; }
    var espera = new mo(function () {
      var b = document.querySelector('.agbar');
      if (b) { observar(b); espera.disconnect(); tapa(); }
    });
    espera.observe(document.body, { childList: true });
  }

  function montar(host) {
    n++;
    var P = 'cq' + n + '-';
    var titulo = host.getAttribute('data-cuestionario-titulo') || 'Cuéntanos tu negocio en un minuto';
    var q = new URLSearchParams(location.search);
    var t0 = Date.now();
    var paso = 1;
    var iniciado = false;
    var enviando = false;
    var tramos = NOMBRES.map(function (nom, i) { return '<i class="cq-tramo' + (i ? '' : ' is-hecho is-act') + '"><b></b><span>' + nom + '</span></i>'; }).join('');

    host.innerHTML =
      '<form class="cq" novalidate>' +
        '<div class="cq-head">' +
          '<p class="cq-paso" aria-hidden="true"><span class="cq-num">Paso 1 de 4</span><span class="cq-nombre">' + NOMBRES[0] + '</span></p>' +
          '<div class="cq-tramos" role="progressbar" aria-label="Progreso del cuestionario" aria-valuemin="1" aria-valuemax="4" aria-valuenow="1" aria-valuetext="Paso 1 de 4: ' + NOMBRES[0] + '">' + tramos + '</div>' +
        '</div>' +
        '<p class="cq-sr" aria-live="polite"></p>' +
        '<fieldset class="cq-step" data-paso="1">' +
          '<legend class="cq-q" tabindex="-1">¿Qué <em>negocio</em> tienes?</legend>' +
          '<div class="cq-ops cq-ops-negocio">' + opciones('negocio', 'radio', true) + '</div>' +
          '<div class="cq-campo cq-otro" hidden><label for="' + P + 'otro">¿Cuál? <span class="cq-opc">(opcional)</span></label><input id="' + P + 'otro" name="negocioOtro" type="text" maxlength="60" autocomplete="organization-title"></div>' +
        '</fieldset>' +
        '<fieldset class="cq-step" data-paso="2" hidden>' +
          '<legend class="cq-q" tabindex="-1">¿Qué te gustaría <em>mejorar</em>?</legend>' +
          '<p class="cq-ayuda" id="' + P + 'ayuda2">Marca hasta tres · <span class="cq-cuenta" aria-live="polite">0 de 3</span></p>' +
          '<div class="cq-ops cq-ops-intereses" aria-describedby="' + P + 'ayuda2">' + opciones('intereses', 'checkbox', true) + '</div>' +
        '</fieldset>' +
        '<div class="cq-step" data-paso="3" hidden>' +
          '<p class="cq-q" tabindex="-1">Para hacernos <em>una idea</em></p>' +
          '<fieldset class="cq-grupo"><legend class="cq-sub">¿Cuántos sois?</legend><div class="cq-ops cq-ops-4">' + opciones('equipo', 'radio') + '</div></fieldset>' +
          '<fieldset class="cq-grupo"><legend class="cq-sub">¿Para cuándo?</legend><div class="cq-ops cq-ops-3">' + opciones('plazo', 'radio') + '</div></fieldset>' +
        '</div>' +
        '<div class="cq-step" data-paso="4" hidden>' +
          '<p class="cq-q" tabindex="-1">Tu llamada de <em>diagnóstico</em></p>' +
          '<div class="cq-ficha">' +
            '<p class="cq-ficha-t">30 minutos. Con lo que has marcado, te decimos:</p>' +
            '<ul class="cq-lleva"><li>' + CHECK + 'Las 3 cosas que cambiaríamos primero en tu negocio.</li><li>' + CHECK + 'Por dónde empezar.</li></ul>' +
            '<p class="cq-ficha-s">La preparamos con esto:</p>' +
            '<div class="cq-chips"></div>' +
          '</div>' +
          '<fieldset class="cq-grupo cq-via"><legend class="cq-sub">¿Cómo prefieres que te contactemos?</legend><div class="cq-ops cq-ops-2">' +
            '<label class="cq-op"><input type="radio" name="via" value="correo" checked><span class="cq-txt">Por correo</span></label>' +
            '<label class="cq-op"><input type="radio" name="via" value="telefono"><span class="cq-txt">Por teléfono</span></label></div></fieldset>' +
          '<div class="cq-campo cq-mailcampo"><label for="' + P + 'email">¿A qué correo te escribimos para fijar la hora?</label><input id="' + P + 'email" name="email" type="email" inputmode="email" maxlength="120" autocomplete="email" required></div>' +
          '<div class="cq-campo cq-telcampo" hidden><label for="' + P + 'tel">¿A qué número te llamamos o te escribimos por WhatsApp?</label><input id="' + P + 'tel" name="telefono" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" required></div>' +
          '<div class="cq-hp" aria-hidden="true"><label for="' + P + 'web">Deja este campo vacío</label><input id="' + P + 'web" name="web" type="text" tabindex="-1" autocomplete="off"></div>' +
          '<label class="cq-casilla"><input type="checkbox" name="consentimiento" required><span>He leído la <a href="/#legal-privacidad" target="_blank" rel="noopener">política de privacidad</a>.</span></label>' +
          '<p class="cq-legal">Responsable: Marcos Mompeán López (Anomalia). Para qué: contactarte por la vía que elijas, fijar contigo la llamada de diagnóstico y hacerla, por teléfono o por videollamada. Base legal: tu solicitud. Tus derechos: acceso, rectificación, supresión y los demás, en contacto@anomalia.business.</p>' +
        '</div>' +
        '<div class="cq-error" role="alert"></div>' +
        '<div class="cq-nav">' +
          '<button type="button" class="cq-atras" hidden>Atrás</button>' +
          '<button type="submit" class="btn-gold cq-sig">Siguiente</button>' +
        '</div>' +
        '<p class="cq-pie" hidden></p>' +
      '</form>';

    var form = host.querySelector('form');
    form.setAttribute('aria-label', titulo);
    var pasos = form.querySelectorAll('.cq-step');
    var num = form.querySelector('.cq-num');
    var nombre = form.querySelector('.cq-nombre');
    var barra = form.querySelector('.cq-tramos');
    var cadaTramo = barra.querySelectorAll('.cq-tramo');
    var vivo = form.querySelector('.cq-sr');
    var cuenta = form.querySelector('.cq-cuenta');
    var err = form.querySelector('.cq-error');
    var atras = form.querySelector('.cq-atras');
    var sig = form.querySelector('.cq-sig');
    var nav = form.querySelector('.cq-nav');
    var pie = form.querySelector('.cq-pie');
    var otro = form.querySelector('.cq-otro');
    var chips = form.querySelector('.cq-chips');
    var mailcampo = form.querySelector('.cq-mailcampo');
    var telcampo = form.querySelector('.cq-telcampo');

    function valor(nom) { var el = form.querySelector('input[name="' + nom + '"]:checked'); return el ? el.value : ''; }
    function marcados(nom) { return Array.prototype.map.call(form.querySelectorAll('input[name="' + nom + '"]:checked'), function (x) { return x.value; }); }
    function campo(nom) { return form.elements[nom]; }
    // Vía de contacto: un solo campo a la vista, el de la pastilla elegida.
    function porTel() { return valor('via') === 'telefono'; }
    function mostrarVia() {
      var t = porTel();
      mailcampo.hidden = t;
      telcampo.hidden = !t;
      pie.textContent = 'Te ' + (t ? 'llamamos o te escribimos por WhatsApp' : 'escribimos') + ' en menos de 24 h laborables para fijar la hora. Sin compromiso.';
    }

    // Estado de cada tarjeta también con clases (para navegadores sin :has()).
    function sincroniza() {
      var lleno = marcados('intereses').length >= MAX_INTERESES;
      Array.prototype.forEach.call(form.querySelectorAll('.cq-op input'), function (x) {
        if (x.name === 'intereses') x.disabled = lleno && !x.checked;
        x.parentNode.classList.toggle('is-on', x.checked);
        x.parentNode.classList.toggle('cq-off', x.disabled);
      });
      cuenta.textContent = marcados('intereses').length + ' de ' + MAX_INTERESES;
      otro.hidden = valor('negocio') !== 'otro';
    }

    // Marcas de entrada: atributo del componente o ?interes= / ?negocio= de la URL.
    function marca(grupo, id) {
      var el = id && form.querySelector('input[name="' + grupo + '"][value="' + String(id).replace(/[^a-z0-9+-]/gi, '') + '"]');
      if (el) el.checked = true;
    }
    marca('intereses', host.getAttribute('data-cuestionario-interes'));
    marca('intereses', q.get('interes'));
    marca('negocio', q.get('negocio'));
    sincroniza();
    mostrarVia();

    function limpiarErrores() {
      err.textContent = '';
      Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid]'), function (x) { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-errormessage'); });
    }
    function fallo(el, msg) {
      err.textContent = msg;
      err.id = err.id || P + 'error';
      if (el) {
        el.setAttribute('aria-invalid', 'true');
        el.setAttribute('aria-errormessage', err.id);
        el.focus();
      }
      return false;
    }

    function valido(p) {
      limpiarErrores();
      if (p === 1 && !valor('negocio')) return fallo(form.querySelector('input[name="negocio"]'), 'Elige qué negocio tienes.');
      if (p === 2 && !marcados('intereses').length) return fallo(form.querySelector('input[name="intereses"]'), 'Marca al menos una cosa que quieras mejorar.');
      if (p === 3) {
        if (!valor('equipo')) return fallo(form.querySelector('input[name="equipo"]'), 'Dinos cuántos sois.');
        if (!valor('plazo')) return fallo(form.querySelector('input[name="plazo"]'), 'Dinos para cuándo lo necesitas.');
      }
      if (p === 4) {
        var t = porTel(), c = campo(t ? 'telefono' : 'email'), v = c.value.trim(), dig = v.replace(/\D/g, '');
        if (!v) return fallo(c, t ? 'Déjanos tu teléfono para llamarte.' : 'Déjanos tu correo para escribirte.');
        if (t && (dig.length < 9 || dig.length > 15)) return fallo(c, 'Revisa el teléfono: tiene que tener entre 9 y 15 cifras.');
        if (!t && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return fallo(c, 'Revisa el correo: no parece válido.');
        if (!campo('consentimiento').checked) return fallo(campo('consentimiento'), 'Marca la casilla de privacidad para poder enviarlo.');
      }
      return true;
    }

    // La ficha del paso 4 se monta con lo marcado. Con textContent: «Otro» lo escribe el visitante.
    function ficha() {
      chips.textContent = '';
      var neg = valor('negocio');
      var otroTxt = campo('negocioOtro').value.trim();
      if (otroTxt.length > 19) otroTxt = otroTxt.slice(0, 18).trim() + '…';
      var lista = [[neg === 'otro' ? (otroTxt ? 'Otro: ' + otroTxt : 'Otro') : CORTO[neg], 1]];
      marcados('intereses').forEach(function (i) { lista.push([CORTO[i], 2]); });
      lista.push([CORTO[valor('equipo')], 3], [CORTO[valor('plazo')], 3]);
      lista.forEach(function (c, i) {
        if (!c[0]) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'cq-chip';
        b.textContent = c[0];
        b.setAttribute('aria-label', 'Cambiar: ' + c[0]);
        b.style.setProperty('--i', String(i));
        b.addEventListener('click', function () { ir(c[1]); });
        chips.appendChild(b);
      });
    }

    function ir(p) {
      form.setAttribute('data-dir', p > paso ? 'adelante' : 'atras');
      paso = p;
      if (p === TOTAL) ficha();
      Array.prototype.forEach.call(pasos, function (s) { s.hidden = Number(s.getAttribute('data-paso')) !== p; });
      var txt = 'Paso ' + p + ' de ' + TOTAL;
      num.textContent = txt;
      nombre.textContent = NOMBRES[p - 1];
      vivo.textContent = txt;
      barra.setAttribute('aria-valuenow', String(p));
      barra.setAttribute('aria-valuetext', txt + ': ' + NOMBRES[p - 1]);
      Array.prototype.forEach.call(cadaTramo, function (t, i) {
        t.classList.toggle('is-hecho', i < p);
        t.classList.toggle('is-act', i === p - 1);
      });
      atras.hidden = p === 1;
      sig.textContent = p === TOTAL ? 'Pedir mi llamada' : 'Siguiente';
      pie.hidden = p !== TOTAL;
      limpiarErrores();
      var r = form.getBoundingClientRect();
      if (r.top < 0) form.scrollIntoView({ block: 'start', behavior: 'instant' });
      var tit = form.querySelector('.cq-step[data-paso="' + p + '"] .cq-q');
      if (tit) tit.focus({ preventScroll: true });
      if (p > 1) evento('cuestionario_paso', { paso: p });
    }

    function enviar() {
      if (enviando) return;
      enviando = true;
      sig.disabled = true;
      sig.textContent = 'Enviando…';
      var intereses = marcados('intereses');
      var t = porTel();
      var utm = {};
      ['source', 'medium', 'campaign', 'content'].forEach(function (k) { var v = q.get('utm_' + k); if (v) utm[k] = v; });
      var cuerpo = {
        negocio: valor('negocio'), negocioOtro: campo('negocioOtro').value.trim(), intereses: intereses,
        equipo: valor('equipo'), plazo: valor('plazo'),
        // Solo viaja el dato de la vía elegida, aunque el otro campo tenga algo.
        email: t ? '' : campo('email').value.trim(), telefono: t ? campo('telefono').value.trim() : '',
        consentimiento: campo('consentimiento').checked, pagina: location.pathname, utm: utm,
        web: campo('web').value, ms: Date.now() - t0
      };
      fetch('/api/cuestionario', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); })
        .then(function (d) {
          if (d._status === 200 && d.ok) {
            evento('cuestionario_enviado', { negocio: cuerpo.negocio, intereses: intereses.join(','), pagina: cuerpo.pagina, via: t ? 'telefono' : 'correo' });
            sig.textContent = 'Enviado';
            // Un margen corto para que la medición salga antes de cambiar de página
            // (la conversión que cuenta de verdad es la visita a /gracias).
            setTimeout(function () { location.assign('/gracias?i=' + encodeURIComponent(intereses.join(',')) + (t ? '&v=tel' : '')); }, 300);
            return;
          }
          error(d._status, d.error, cuerpo);
        })
        .catch(function () { error(0, '', cuerpo); });
    }

    // Si no se pudo enviar, el contacto no se pierde: WhatsApp con el resumen ya escrito.
    function error(status, msg, c) {
      enviando = false;
      sig.disabled = false;
      sig.textContent = 'Pedir mi llamada';
      evento('cuestionario_error', { status: status || 0 });
      var minus = function (t) { return t.charAt(0).toLowerCase() + t.slice(1); };
      var tipo = c.negocio === 'otro' ? c.negocioOtro : etiqueta('negocio', c.negocio);
      var resumen = 'Hola. He intentado enviar el cuestionario de la web y no ha salido. ' + (tipo ? 'Tengo un negocio de ' + minus(tipo) : 'Tengo un negocio') +
        ' y quiero mejorar: ' + c.intereses.map(function (i) { return minus(etiqueta('intereses', i)); }).join('; ') +
        '. Me gustaría pedir la llamada de diagnóstico.' + (c.email ? ' Mi correo: ' + c.email + '.' : '') + (c.telefono ? ' Mi teléfono: ' + c.telefono + '.' : '');
      err.textContent = '';
      var p = document.createElement('span');
      p.textContent = (status === 400 && msg ? msg : 'No hemos podido enviarlo ahora mismo.') + ' ';
      var a = document.createElement('a');
      a.href = 'https://wa.me/' + WA_NUM + '?text=' + encodeURIComponent(resumen);
      a.target = '_blank'; a.rel = 'noopener';
      a.textContent = 'Mándanoslo por WhatsApp: ya va escrito';
      err.appendChild(p);
      if (status !== 400) err.appendChild(a);
      if (status === 400) {
        var cual = /privacidad/.test(msg) ? campo('consentimiento') : /correo|tel/i.test(msg) ? campo(porTel() ? 'telefono' : 'email') : null;
        if (cual) { cual.setAttribute('aria-invalid', 'true'); cual.focus(); }
      } else { a.focus(); }
    }

    function avanza() {
      if (!valido(paso)) return;
      if (paso < TOTAL) ir(paso + 1); else enviar();
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); avanza(); });
    atras.addEventListener('click', function () { if (paso > 1) ir(paso - 1); });

    // Intro sobre una opción avanza (con teclado no se salta de paso al moverse con las flechas).
    form.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || !e.target.matches('input[type="radio"],input[type="checkbox"]')) return;
      e.preventDefault();
      avanza();
    });

    form.addEventListener('change', function (e) {
      var t = e.target;
      if (!iniciado) { iniciado = true; evento('cuestionario_inicio', { pagina: location.pathname }); }
      form.classList.add('is-tocado');
      if (t.closest('.cq-op')) sincroniza();
      if (t.closest('.cq-ops')) limpiarErrores();
      // Al cambiar de pastilla no se borra lo escrito ni se mueve el foco (las flechas siguen en el grupo).
      if (t.name === 'via') mostrarVia();
    });
    // En los campos, el aviso se quita al escribir (no al salir del campo): así el botón
    // no se mueve entre que se pulsa y se suelta, y el toque no se pierde.
    form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid')) limpiarErrores(); });

    // Avance automático solo con clic de ratón o dedo (event.detail > 0): con teclado,
    // las flechas también disparan «click» pero con detail 0, y ahí no se avanza.
    // El retraso deja ver la selección antes de cambiar de paso.
    form.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.matches || !t.matches('input[type="radio"]') || e.detail === 0) return;
      var espera = RM.matches ? 200 : 380;
      if (paso === 1 && t.name === 'negocio' && t.value !== 'otro') setTimeout(function () { if (paso === 1) ir(2); }, espera);
      if (paso === 3 && valor('equipo') && valor('plazo')) setTimeout(function () { if (paso === 3) ir(4); }, espera);
    });

    // Foco con teclado en una tarjeta (reserva de :has(input:focus-visible)).
    form.addEventListener('focusin', function (e) {
      var t = e.target;
      var op = t.closest && t.closest('.cq-op');
      if (op) {
        var vis = true;
        try { vis = t.matches(':focus-visible'); } catch (x) { /* navegador antiguo */ }
        op.classList.toggle('is-focus', vis);
      }
      // Que el foco no quede debajo del aviso de cookies ni de la barra fija del formulario.
      if (nav.contains(t) || !t.getBoundingClientRect) return;
      var fija = getComputedStyle(nav).position === 'sticky';
      var lim = window.innerHeight - tapa() - (fija ? nav.offsetHeight : 0) - 12;
      var abajo = t.getBoundingClientRect().bottom;
      if (abajo > lim) window.scrollBy({ top: abajo - lim, behavior: RM.matches ? 'instant' : 'smooth' });
    });
    form.addEventListener('focusout', function (e) {
      var op = e.target.closest && e.target.closest('.cq-op');
      if (op) op.classList.remove('is-focus');
    });

    // Luz que sigue al ratón: solo en la tarjeta que está bajo el puntero.
    form.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var op = e.target.closest && e.target.closest('.cq-op');
      if (!op) return;
      var r = op.getBoundingClientRect();
      op.style.setProperty('--mx', Math.round(e.clientX - r.left) + 'px');
      op.style.setProperty('--my', Math.round(e.clientY - r.top) + 'px');
    });

    return form;
  }

  function init() {
    var hosts = document.querySelectorAll('[data-cuestionario]');
    Array.prototype.forEach.call(hosts, montar);
    if (hosts.length) vigilarTapa();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
