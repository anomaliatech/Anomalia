/* Cuestionario por pasos de Anomalia (componente compartido). Se monta solo en cada
   <div data-cuestionario>. Cuatro pasos: negocio, qué quiere mejorar, tamaño y plazo,
   y contacto. Envía a /api/cuestionario y, si sale bien, lleva a /gracias.
   Atributos opcionales: data-cuestionario-titulo (título), data-cuestionario-interes
   (id de interés que llega marcado, p. ej. "crm"). En la página, ?interes=<id> y
   ?negocio=<id> en la URL marcan de entrada esas opciones.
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
    ],
    contacto: [
      ['llamada', 'Llamada'],
      ['whatsapp', 'WhatsApp'],
      ['correo', 'Correo']
    ]
  };
  var TOTAL = 4;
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
  function opciones(grupo, tipo, pre) {
    return OPCIONES[grupo].map(function (o) {
      return '<label class="cq-op"><input type="' + tipo + '" name="' + grupo + '" value="' + o[0] + '"><span>' + o[1] + '</span></label>';
    }).join('');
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

    host.innerHTML =
      '<form class="cq" novalidate>' +
        '<div class="cq-head">' +
          '<p class="cq-paso" aria-hidden="true"><span class="cq-num">Paso 1 de 4</span></p>' +
          '<p class="cq-titulo"></p>' +
          '<div class="cq-barra" role="progressbar" aria-label="Progreso del cuestionario" aria-valuemin="1" aria-valuemax="4" aria-valuenow="1" aria-valuetext="Paso 1 de 4"><i></i></div>' +
        '</div>' +
        '<p class="cq-sr" aria-live="polite"></p>' +
        '<fieldset class="cq-step" data-paso="1">' +
          '<legend class="cq-q" tabindex="-1">¿Qué negocio tienes?</legend>' +
          '<div class="cq-ops cq-ops-2">' + opciones('negocio', 'radio') + '</div>' +
          '<div class="cq-campo cq-otro" hidden><label for="' + P + 'otro">¿Cuál? <span class="cq-opc">(opcional)</span></label><input id="' + P + 'otro" name="negocioOtro" type="text" maxlength="60" autocomplete="organization-title"></div>' +
        '</fieldset>' +
        '<fieldset class="cq-step" data-paso="2" hidden>' +
          '<legend class="cq-q" tabindex="-1">¿Qué te gustaría mejorar?</legend>' +
          '<p class="cq-ayuda" id="' + P + 'ayuda2">Marca hasta tres.</p>' +
          '<div class="cq-ops" aria-describedby="' + P + 'ayuda2">' + opciones('intereses', 'checkbox') + '</div>' +
        '</fieldset>' +
        '<div class="cq-step" data-paso="3" hidden>' +
          '<p class="cq-q" tabindex="-1">Para hacernos una idea</p>' +
          '<fieldset class="cq-grupo"><legend class="cq-sub">¿Cuántos sois?</legend><div class="cq-ops cq-ops-4">' + opciones('equipo', 'radio') + '</div></fieldset>' +
          '<fieldset class="cq-grupo"><legend class="cq-sub">¿Para cuándo?</legend><div class="cq-ops cq-ops-3">' + opciones('plazo', 'radio') + '</div></fieldset>' +
        '</div>' +
        '<div class="cq-step" data-paso="4" hidden>' +
          '<p class="cq-q" tabindex="-1">¿Con quién hablamos?</p>' +
          '<div class="cq-fila">' +
            '<div class="cq-campo"><label for="' + P + 'nombre">Nombre</label><input id="' + P + 'nombre" name="nombre" type="text" maxlength="80" autocomplete="name" required></div>' +
            '<div class="cq-campo"><label for="' + P + 'tel">Teléfono</label><input id="' + P + 'tel" name="telefono" type="tel" maxlength="30" autocomplete="tel" inputmode="tel" required></div>' +
          '</div>' +
          '<fieldset class="cq-grupo"><legend class="cq-sub">¿Cómo prefieres que te contactemos?</legend><div class="cq-ops cq-ops-3">' + opciones('contacto', 'radio') + '</div></fieldset>' +
          '<div class="cq-campo"><label for="' + P + 'email">Correo electrónico <span class="cq-opc cq-email-opc">(opcional)</span></label><input id="' + P + 'email" name="email" type="email" maxlength="120" autocomplete="email"></div>' +
          '<div class="cq-campo"><label for="' + P + 'empresa">Nombre del negocio o web <span class="cq-opc">(opcional)</span></label><input id="' + P + 'empresa" name="empresa" type="text" maxlength="100" autocomplete="organization"></div>' +
          '<div class="cq-campo"><label for="' + P + 'detalle">¿Algo más que debamos saber? <span class="cq-opc">(opcional)</span></label><textarea id="' + P + 'detalle" name="detalle" rows="3" maxlength="600"></textarea></div>' +
          '<div class="cq-hp" aria-hidden="true"><label for="' + P + 'web">Deja este campo vacío</label><input id="' + P + 'web" name="web" type="text" tabindex="-1" autocomplete="off"></div>' +
          '<label class="cq-check"><input type="checkbox" name="consentimiento" required><span>He leído la <a href="/#legal-privacidad" target="_blank" rel="noopener">política de privacidad</a>.</span></label>' +
          '<p class="cq-legal">Responsable: Marcos Mompeán López (Anomalia). Para qué: contactar contigo sobre lo que nos pides. Tus derechos: acceso, rectificación, supresión y los demás, en contacto@anomalia.business.</p>' +
        '</div>' +
        '<div class="cq-error" role="alert"></div>' +
        '<div class="cq-nav">' +
          '<button type="button" class="cq-atras" hidden>Atrás</button>' +
          '<button type="submit" class="btn-gold cq-sig">Siguiente</button>' +
        '</div>' +
        '<p class="cq-pie" hidden>Te respondemos en menos de 24 h laborables. Sin compromiso.</p>' +
      '</form>';

    var form = host.querySelector('form');
    host.querySelector('.cq-titulo').textContent = titulo;
    var pasos = form.querySelectorAll('.cq-step');
    var num = form.querySelector('.cq-num');
    var barra = form.querySelector('.cq-barra');
    var vivo = form.querySelector('.cq-sr');
    var err = form.querySelector('.cq-error');
    var atras = form.querySelector('.cq-atras');
    var sig = form.querySelector('.cq-sig');
    var pie = form.querySelector('.cq-pie');
    var otro = form.querySelector('.cq-otro');

    // Marcas de entrada: atributo del componente o ?interes= / ?negocio= de la URL.
    function marca(grupo, id) {
      var el = id && form.querySelector('input[name="' + grupo + '"][value="' + String(id).replace(/[^a-z0-9+-]/gi, '') + '"]');
      if (el) el.checked = true;
    }
    marca('intereses', host.getAttribute('data-cuestionario-interes'));
    marca('intereses', q.get('interes'));
    marca('negocio', q.get('negocio'));
    otro.hidden = !form.querySelector('input[name="negocio"][value="otro"]:checked');

    function valor(nombre) { var el = form.querySelector('input[name="' + nombre + '"]:checked'); return el ? el.value : ''; }
    function marcados(nombre) { return Array.prototype.map.call(form.querySelectorAll('input[name="' + nombre + '"]:checked'), function (x) { return x.value; }); }
    function campo(nombre) { return form.elements[nombre]; }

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

    function topeIntereses() {
      var lleno = marcados('intereses').length >= MAX_INTERESES;
      Array.prototype.forEach.call(form.querySelectorAll('input[name="intereses"]'), function (x) {
        x.disabled = lleno && !x.checked;
        x.parentNode.classList.toggle('cq-off', x.disabled);
      });
    }
    topeIntereses();

    function valido(p) {
      limpiarErrores();
      if (p === 1 && !valor('negocio')) return fallo(form.querySelector('input[name="negocio"]'), 'Elige qué negocio tienes.');
      if (p === 2 && !marcados('intereses').length) return fallo(form.querySelector('input[name="intereses"]'), 'Marca al menos una cosa que quieras mejorar.');
      if (p === 3) {
        if (!valor('equipo')) return fallo(form.querySelector('input[name="equipo"]'), 'Dinos cuántos sois.');
        if (!valor('plazo')) return fallo(form.querySelector('input[name="plazo"]'), 'Dinos para cuándo lo necesitas.');
      }
      if (p === 4) {
        if (!campo('nombre').value.trim()) return fallo(campo('nombre'), 'Dinos tu nombre.');
        var dig = campo('telefono').value.replace(/\D/g, '');
        if (dig.length < 9 || dig.length > 15) return fallo(campo('telefono'), 'Revisa el teléfono: tiene que tener entre 9 y 15 cifras.');
        if (!valor('contacto')) return fallo(form.querySelector('input[name="contacto"]'), 'Dinos cómo prefieres que te contactemos.');
        var em = campo('email').value.trim();
        if (valor('contacto') === 'correo' && !em) return fallo(campo('email'), 'Déjanos tu correo para escribirte.');
        if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return fallo(campo('email'), 'Revisa el correo: no parece válido.');
        if (!campo('consentimiento').checked) return fallo(campo('consentimiento'), 'Marca la casilla de privacidad para poder enviarlo.');
      }
      return true;
    }

    function ir(p) {
      paso = p;
      Array.prototype.forEach.call(pasos, function (s) { s.hidden = Number(s.getAttribute('data-paso')) !== p; });
      var txt = 'Paso ' + p + ' de ' + TOTAL;
      num.textContent = txt;
      vivo.textContent = txt;
      barra.setAttribute('aria-valuenow', String(p));
      barra.setAttribute('aria-valuetext', txt);
      barra.style.setProperty('--cq-p', String(p / TOTAL));
      atras.hidden = p === 1;
      sig.textContent = p === TOTAL ? 'Enviar' : 'Siguiente';
      pie.hidden = p !== TOTAL;
      limpiarErrores();
      var r = form.getBoundingClientRect();
      if (r.top < 0) form.scrollIntoView({ block: 'start' });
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
      var utm = {};
      ['source', 'medium', 'campaign', 'content'].forEach(function (k) { var v = q.get('utm_' + k); if (v) utm[k] = v; });
      var cuerpo = {
        negocio: valor('negocio'), negocioOtro: campo('negocioOtro').value.trim(), intereses: intereses,
        equipo: valor('equipo'), plazo: valor('plazo'),
        nombre: campo('nombre').value.trim(), telefono: campo('telefono').value.trim(), contacto: valor('contacto'),
        email: campo('email').value.trim(), empresa: campo('empresa').value.trim(), detalle: campo('detalle').value.trim(),
        consentimiento: campo('consentimiento').checked, pagina: location.pathname, utm: utm,
        web: campo('web').value, ms: Date.now() - t0
      };
      fetch('/api/cuestionario', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); })
        .then(function (d) {
          if (d._status === 200 && d.ok) {
            evento('cuestionario_enviado', { negocio: cuerpo.negocio, intereses: intereses.join(','), pagina: cuerpo.pagina });
            sig.textContent = 'Enviado';
            // Un margen corto para que la medición salga antes de cambiar de página
            // (la conversión que cuenta de verdad es la visita a /gracias).
            setTimeout(function () { location.assign('/gracias?i=' + encodeURIComponent(intereses.join(','))); }, 300);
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
      sig.textContent = 'Enviar';
      evento('cuestionario_error', { status: status || 0 });
      var minus = function (t) { return t.charAt(0).toLowerCase() + t.slice(1); };
      var tipo = c.negocio === 'otro' ? c.negocioOtro : etiqueta('negocio', c.negocio);
      var resumen = 'Hola, soy ' + c.nombre + '. ' + (tipo ? 'Tengo un negocio de ' + minus(tipo) + '.' : 'Tengo un negocio.') +
        ' Lo que quiero mejorar: ' + c.intereses.map(function (i) { return minus(etiqueta('intereses', i)); }).join('; ') + '. Mi teléfono: ' + c.telefono + '.';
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
        var cual = /privacidad/.test(msg) ? campo('consentimiento') : /correo/i.test(msg) ? campo('email') : /tel/i.test(msg) ? campo('telefono') : /nombre/i.test(msg) ? campo('nombre') : null;
        if (cual) { cual.setAttribute('aria-invalid', 'true'); cual.focus(); }
      } else { a.focus(); }
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!valido(paso)) return;
      if (paso < TOTAL) ir(paso + 1); else enviar();
    });
    atras.addEventListener('click', function () { if (paso > 1) ir(paso - 1); });

    // Intro sobre una opción avanza (con teclado no se salta de paso al moverse con las flechas).
    form.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || !e.target.matches('input[type="radio"],input[type="checkbox"]')) return;
      e.preventDefault();
      if (!valido(paso)) return;
      if (paso < TOTAL) ir(paso + 1); else enviar();
    });

    form.addEventListener('change', function (e) {
      var t = e.target;
      if (!iniciado) { iniciado = true; evento('cuestionario_inicio', { pagina: location.pathname }); }
      if (t.name === 'negocio') otro.hidden = t.value !== 'otro';
      if (t.name === 'intereses') topeIntereses();
      if (t.name === 'contacto') form.querySelector('.cq-email-opc').hidden = t.value === 'correo';
      if (t.getAttribute('aria-invalid')) limpiarErrores();
    });

    // Avance automático solo con clic de ratón o dedo (event.detail > 0): con teclado,
    // las flechas también disparan «click» pero con detail 0, y ahí no se avanza.
    form.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.matches || !t.matches('input[type="radio"]') || e.detail === 0) return;
      if (paso === 1 && t.name === 'negocio' && t.value !== 'otro') setTimeout(function () { if (paso === 1) ir(2); }, 260);
      if (paso === 3 && valor('equipo') && valor('plazo')) setTimeout(function () { if (paso === 3) ir(4); }, 260);
    });

    return form;
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-cuestionario]'), montar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
