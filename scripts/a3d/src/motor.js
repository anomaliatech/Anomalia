// Motor de la «A» de la portada (paso 4): una secuencia renderizada en Blender que se pasa con el scroll.
// Se compila con `npm run construir --prefix scripts/a3d` a assets/a3d/motor-<huella>.js.
// Lo carga /a3d.js (raíz), solo en la portada, después de `load`. No hay WebGL ni three.js: un lienzo 2D que pinta
// imágenes ya renderizadas (assets/a3d/sec-<huella>/, las prepara scripts/a3d/secuencia.js).
//
// El recorrido. Hay dos avances: g, lineal con el scroll, y f = película(g), el de las pantallas (motion.js puede
// meter una pausa: data-mk-pausa; el mapa g ↔ f es suyo, `_mkMapa`, y aquí solo se usa). Todo es función de g:
// subir deshace lo mismo.
//   entrada   la «A» plana se funde con el render. Si la secuencia trae s0 (inicio a tres cuartos) gira de frente a
//             tres cuartos, por tiempo, una vez; si no (inicio de frente) gira con el scroll desde el primer fotograma.
//   f 0 → 1   la «A» da una vuelta entera, rígida (s1: un fotograma por ángulo, sin sombra), y viaja de la entrada al
//             sitio de la «A» plana de «Crecer» (.an-a3d). La sombra de contacto va aparte (una imagen): se pinta
//             debajo, pegada a la «A», y se desvanece y encoge en f 0 → 0,15: la «A» despega al girar.
//   f 1       la «A» es la de «Crecer»: va pegada a esa pantalla y se va con ella (s2: el cuerpo sin el pie).
//   g 1 → llegada   solo el pie vuela, en su lienzo pequeño (.a3d-pie), «tipo alfombra»: sigue un camino medido sobre
//             el titular de la tercera pantalla (vuelo.js) a velocidad constante por longitud de arco, se ladea en las
//             curvas, enseña el lado hacia el que va (s3: barrido de guiñada) y frena solo al final, al encajar en su
//             punto (.z-sello .an-punto). Detrás o delante del texto = el z-index de ese lienzo (0 o 1): cambia en
//             las claves de cruce, que caen donde no hay letras.
// En pantallas estrechas la «A» de «Crecer» va de fondo, plana y en el color de apoyo: el render se tiñe de ese color
// según viaja y en f 0,85 → 1 le releva la plana; el pie vuela como pieza plana, con el mismo lienzo y la misma regla.
// g no sale del scroll tal cual: lleva inercia (MUELLE) y, mientras la «A» gira, un tope de velocidad (TOPE); lo comparten el lienzo y la película (este motor llama al
// `_mkAplica` de motion.js con el f de ese mismo g, en el mismo fotograma). No se secuestra el scroll.
import SEC from './secuencia.json';
import { traza } from './vuelo.js';

// ---- medidas (del dibujo del logo, viewBox 0 0 1380 1060; 1 m del render = 1000 unidades = la altura de la «A») ----
const CAJA = { ancho: 1380, alto: 1060 };
const PIE = { cx: 200, cy: 930, ancho: 340, alto: 200 };       // el pie (el punto cortado), en unidades del dibujo
const PIE_POLI = [[110 / 340, 0], [1, 0], [230 / 340, 1], [0, 1]];   // su forma, en fracciones de su caja (la de .an-punto)
const REF = SEC.ref, FUERA = SEC.fuera;                        // encuadre del render: centro de la caja y px por metro, y descentre de la silueta en reposo

// ---- la película (copia de motion.css, .mk-tunnel y .mk-zshot: si cambia allí, cambia aquí) ----
const TUNEL = { paso: 820, perspectiva: 1100, origen: [0.5, 0.46] };
const lim = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const opacidadPantalla = (d) => Math.min(lim((d + 0.72) / 0.42), lim((0.5 - d) / 0.35));

// ---- el recorrido ----
const RUTA = {
  atraque: 0.7,          // (f) desde aquí el cuerpo va pegado a la «A» plana de «Crecer»
  palido: [0.12, 0.5],   // (f) en estrecho: tramo en que el render se tiñe del color de apoyo
  plana: [0.85, 1],      // (f) en estrecho: la «A» plana de «Crecer» releva al render
  sombra: 0.15,          // (f) la sombra de contacto se va, y encoge un 10 %, entre 0 y este f
  // el vuelo del pie: sale en g = 1 + `despega` y llega cuando la película está en `llega`. Lo demás va en partes del camino (0..1)
  despega: 0.15,         // (g) sigue pegado a la «A» este tramo tras g = 1 (la «A» aún no se ha empezado a fundir) y entonces sale
  vuelo: 2.4,            // en vuelo mide tantas veces el punto (así se le ve pasar por detrás y por delante de las letras)
  crece: 0.12,           // hasta aquí pasa de lo que mide en la «A» al tamaño de vuelo
  encoge: 0.93,          // desde aquí, al tamaño del punto
  frena: 0.05,           // solo frena en esta última parte del camino, al posarse: el resto va a velocidad constante
  liso: 0.955,           // desde aquí se funde con el punto plano
  ladeo: 8,              // grados que se ladea como mucho en las curvas (levita, no vuela)
  guinada: 25,           // grados del barrido de s3 a cada lado (el fotograma del medio es la pose de reposo)
  llega: 2,              // (f) el pie queda encajado en el punto final; de ahí a `aterriza` viaja con él
  aterriza: 2.08,        // (f) relevo: se enciende el punto plano y se vacían los lienzos
};
// la inercia (con ratón o rueda; con el dedo no hace falta): un muelle sin rebote. Arranca y frena poco a poco en cada
// golpe de rueda; un amortiguado simple salía de golpe a toda velocidad en cada uno, y se veía a tirones.
const MUELLE = 12;       // rapidez del muelle (1/s): va unas 2/12 de segundo por detrás del scroll
const TOPE = {           // lo más deprisa que gira la «A»: por rápido que vaya el scroll, la vuelta se ve entera y seguida
  normal: 1.3,           // (vueltas/s) unos 8 grados por fotograma a 60 por segundo
  lejos: 1.9,            // si el scroll se ha ido muy por delante, hasta aquí
  desde: 1.5,            // (g) a esta distancia del scroll empieza a acelerar
  avance: 2.6,           // (g/s) y al empezar y acabar la vuelta, que casi no gira, lo que avanza como mucho
  frena: 20,             // (g/s²) al volver hacia arriba frena antes de entrar en la vuelta, no de golpe
  fotograma: 1 / 30,     // (s) un fotograma que tarda más que esto no se recupera de un brinco
};
const INTRO = 1.5;       // segundos del giro de la entrada (de frente a tres cuartos)
const FUNDE = 0.4;       // segundos en que el render releva a la «A» plana de la entrada
const VENTANA_MAX = 10;  // fotogramas de s1 decodificados a cada lado del que toca, de media (menos si no caben en la memoria)
const DELANTE = 0.7;     // de esa ventana, la parte que va por delante en el sentido del scroll
const MEMORIA = { mucha: 256e6, poca: 96e6 };   // bytes de imágenes decodificadas que se permiten (poca: móviles y equipos modestos)
const DPR_MAX = 3;       // el lienzo va a píxel físico hasta aquí
const DECODIFICA = 4;    // imágenes que se decodifican a la vez, como mucho: las más cercanas primero
const FIJOS = 32;        // y uno de cada tantos, siempre: si el scroll salta lejos, hay algo cerca que pintar
// la vuelta ligera: uno de cada `paso` fotogramas, a menos tamaño y siempre decodificado. Es lo que se pinta cuando la
// «A» gira deprisa: a esa velocidad no da tiempo a decodificar los grandes, y se veían saltos de hasta 60 grados. Sale
// de las mismas imágenes ya bajadas (no descarga nada más). Al ir despacio y al parar siempre se pinta el grande.
const LIGERA = { paso: 2, ancho: 760, poca: 520, rapido: 2.5,
  inicio: 4 };           // y para la primera pasada, uno de cada tantos del juego más pequeño: llega enseguida y luego lo releva la ligera   // ancho del marco (px); rapido: fotogramas de la vuelta por fotograma de pantalla
const SIN_RUTA = 0.4;    // mientras no ha llegado todo el recorrido, la «A» se va con la entrada

// ---- colores: solo los de _BrandKIT/tokens/tokens.json (se leen de marca.css; estos son el respaldo) ----
const TOKENS = { apoyo: '#EBF3F5', acento: '#0A5468' };
function token(nombre) {
  let v = '';
  try { v = getComputedStyle(document.documentElement).getPropertyValue('--an-' + nombre).trim(); } catch { /* respaldo */ }
  return /^#[0-9a-f]{6}$/i.test(v) ? v : TOKENS[nombre];
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// curvas: todas empiezan y acaban despacio. suave5 además no tiene tirón en los extremos.
const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const suave5 = (t) => t * t * t * (t * (6 * t - 15) + 10);
// el giro con el scroll, en fracción de vuelta: una vuelta entre f = 0 y f = 1, lenta al empezar y al acabar.
// Los fotogramas de s1 son uniformes en ángulo: el índice sale del ángulo, no de f.
const vuelta = (f) => 0.5 * (1 - Math.cos(Math.PI * lim(f)));
// el avance por el camino (0..1) en la parte u del vuelo (0..1): velocidad constante y, al final, frena hasta parar
const U1 = (1 - RUTA.frena) / (1 + RUTA.frena), VEL = 2 / (1 + U1);
const avance = (u) => (u <= U1 ? VEL * u : 1 - VEL / (2 * (1 - U1)) * (1 - u) * (1 - u));
const IGUAL = (v) => v;

/**
 * Arranca el reproductor.
 * @param {object} o  escenario (.mk-film-stage), pantalla ([data-a3d]), lienzo y ctx (contexto 2D ya creado),
 *                    lienzoPie y ctxPie (el lienzo pequeño del pie y su contexto 2D),
 *                    prueba (sin amortiguado, sin presentación ni ratón: las medidas salen iguales cada vez),
 *                    n1 (prueba: usa solo ese número de fotogramas de s1),
 *                    listo (se llama una vez, cuando la vuelta entera ya se puede pintar: a3d.js suelta el scroll)
 */
export async function iniciar(o) {
  const { escenario, pantalla, lienzo, ctx, lienzoPie } = o;
  const ctxP = o.ctxPie;
  const raiz = document.documentElement;
  const pelicula = escenario.closest('.mk-film');
  const marcador = pantalla.querySelector('.a3d-entrada');
  const planaA = escenario.querySelector('.an-a3d');   // la «A» plana de «Crecer»: el sitio al que viaja el render
  const punto = escenario.querySelector('.z-sello .an-punto');   // el punto final de la frase: donde aterriza el pie
  const prueba = !!o.prueba;
  const conRuta = !!(pelicula && planaA && punto);
  const poco = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) < 4 || innerWidth < 700;
  const fino = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const inercia = !prueba && fino;
  const estrecho = matchMedia('(max-width:1099.98px)');   // el mismo corte que el CSS de .an-a3d
  const APOYO = token('apoyo'), ACENTO = token('acento'), cApoyo = rgb(APOYO), cAcento = rgb(ACENTO);

  const estado = {
    fotogramas: 0, activo: false, prueba, ruta: false, f: 0, viaje: false, juego: '', indice: 0, intro: 0,
    carga: { total: 0, bajados: 0, bytes: 0, deco: 0, fallos: 0 },
    juegos: {}, ligeras: 0, pintado: 0, ventana: VENTANA_MAX, dpr: 1, necesita: {},
    nitidez: { min: Infinity, peor: null },                          // píxeles de imagen por píxel físico de pantalla (≥ 1: nítido)
    punto: [0, 0, 0, 0],                                              // caja del punto final, tal como lo deja la película en este f
    cuerpo: { caja: [0, 0, 0, 0], opacidad: 1, palido: 0, plana: 0 }, // caja (px del lienzo) de la «A», su opacidad y, en estrecho, el tinte y el relevo
    // el pie en vuelo: su caja, cuánto lleva del punto plano, su profundidad en el túnel (zp; la del titular es zS), la
    // capa de su lienzo ('detras' o 'delante' del texto),
    // largo del camino (px), lo recorrido, los g de los cruces, el ladeo y la guiñada (grados) y su velocidad (px por px de scroll)
    pie: { vuela: false, caja: [0, 0, 0, 0], liso: 0, zp: 0, zS: 0, capa: 'detras', L: 0, s: 0, cruces: [], ang: 0, yaw: 0, vel: 0, gLlega: 0, claves: [] },
    g: 0,
    giro: (f) => SEC.giro + 360 * vuelta(f),                          // el giro que le toca a cada f (grados)
  };
  window.__a3d = estado;
  escenario.insertBefore(lienzo, escenario.firstChild);
  escenario.insertBefore(lienzoPie, lienzo.nextSibling);   // justo encima del cuerpo y antes de las pantallas

  // ---- medidas: todo lo que el motor necesita del documento se lee aquí (al arrancar, al cambiar de tamaño y al
  // llegar las fuentes), nunca dentro de un fotograma ----
  let W = 0, H = 0, dpr = 1, dpW = 0, dpH = 0;     // dpW, dpH: tamaño del lienzo en píxeles físicos (ResizeObserver, device-pixel-content-box)
  const E = { cx: 0, cy: 0, w: 1, h: 1 };              // la «A» de la entrada (su caja 1380×1060)
  const cA = { cx: 0, cy: 0, w: 1, h: 1 };             // .an-a3d, sin la escala del túnel
  const cS = { cx: 0, cy: 0, w: 1, h: 1 };             // el punto final, sin la escala del túnel
  const tunel = { p: TUNEL.perspectiva, ox: 0, oy: 0 };
  let zA = 1, zS = 2, conRaton = false, palido = false;
  let repinta = true, pintada = '';                    // (ver igualQueAntes)
  let peliY = 0, peliAlto = 0, vh = innerHeight, sy = scrollY;
  const pantallas = pelicula ? (parseFloat(pelicula.style.getPropertyValue('--mk-nshots')) || parseFloat(pelicula.dataset.mkShots) || 6) : 6;
  // el mapa de pausa es de motion.js (único sitio); sin pausa, la identidad
  const MAPA = (pelicula && pelicula._mkMapa) || { P: 0, peli: IGUAL, inv: IGUAL, deScroll: IGUAL, aScroll: IGUAL };
  const G = pantallas - 1 + MAPA.P;                    // lo que mide el scroll de la película, en unidades de g
  const g1 = MAPA.inv(1);                              // el g en que la película llega a «Crecer» (f = 1; con pausa ahí, al final de la pausa)
  const gSale = g1 + RUTA.despega;                     // el g en que el pie se suelta de la «A»
  const gLlega = MAPA.inv(RUTA.llega);                 // el g en que la película llega a `llega`: ahí encaja el pie
  const zi = (el, d) => { const z = el.closest('.mk-zshot'); const n = z ? parseFloat(z.style.getPropertyValue('--zi')) : NaN; return isFinite(n) ? n : d; };

  // la caja de maquetación de un elemento dentro del lienzo: sin las transformaciones de la película, con su `translate`
  function cajaDe(el, c) {
    let x = 0, y = 0;
    for (let n = el; n && n !== escenario; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    const w = el.offsetWidth, h = el.offsetHeight;
    const t = getComputedStyle(el).translate;
    if (t && t !== 'none') {
      const [a, b = '0'] = t.split(' ');
      x += a.endsWith('%') ? parseFloat(a) / 100 * w : parseFloat(a) || 0;
      y += b.endsWith('%') ? parseFloat(b) / 100 * h : parseFloat(b) || 0;
    }
    c.cx = x + w / 2; c.cy = y + h / 2; c.w = w; c.h = h;
  }
  function ajusta() {
    W = escenario.clientWidth; H = escenario.clientHeight; repinta = true;
    if (!W || !H) return false;
    // el lienzo, a píxel físico exacto (así el navegador no lo reescala ni lo emborrona); dpr = el que resulta de verdad
    const real = devicePixelRatio || 1;
    let lw = dpW && Math.abs(dpW / W - real) < 0.05 ? dpW : Math.round(W * real);
    let lh = dpH && Math.abs(dpH / H - real) < 0.05 ? dpH : Math.round(H * real);
    if (lw > W * DPR_MAX) { lw = Math.round(W * DPR_MAX); lh = Math.round(H * DPR_MAX); }
    dpr = lw / W; estado.dpr = +dpr.toFixed(4);
    if (lienzo.width !== lw || lienzo.height !== lh) { lienzo.width = lw; lienzo.height = lh; }
    cajaDe(marcador, E);
    if (!E.h) { E.h = H * 0.5; E.w = E.h * CAJA.ancho / CAJA.alto; E.cx = W / 2; E.cy = H / 2; }
    if (pelicula) {
      const ce = getComputedStyle(escenario);
      const po = ce.perspectiveOrigin.split(' ').map(parseFloat);
      tunel.p = parseFloat(ce.perspective) || TUNEL.perspectiva;
      tunel.ox = isFinite(po[0]) ? po[0] : W * TUNEL.origen[0];
      tunel.oy = isFinite(po[1]) ? po[1] : H * TUNEL.origen[1];
      const r = pelicula.getBoundingClientRect();
      peliY = r.top + scrollY; peliAlto = r.height;
      vh = H; sy = scrollY;                             // el alto del escenario (100vh), no el de la ventana: en el móvil ese cambia al esconderse la barra del navegador
    }
    if (conRuta) {
      cajaDe(planaA, cA); cajaDe(punto, cS);
      zA = zi(planaA, 1); zS = zi(punto, 2);
      palido = estrecho.matches;                        // la «A» de «Crecer» va de fondo, en el color de apoyo
      conRaton = !palido && fino && !prueba;            // en pantallas anchas la «A» plana sigue al ratón con --mx/--my
      if (!palido && rutaPuede !== undefined) pideVuelo();
      mideVuelo();
    }
    return true;
  }
  // ---- el vuelo del pie: el camino se mide aquí, sobre las cajas de las palabras del titular (.mk-w: no se mueven,
  // la animación va dentro), y queda como tabla por longitud de arco (vuelo.js), en coordenadas del escenario ----
  const V = { ax: 0, ay: 0, ancho0: 1, d: 2, sx: 0, sy: 0, s0: 1 };   // sx, sy, s0: sitio y escala del pie al soltarse (g = gSale)
  let R = null;                                        // la tabla del camino
  function mideVuelo() {
    const c = { cx: 0, cy: 0, w: 0, h: 0 };
    const h2 = punto.closest('.mk-split') || punto.parentNode;
    const lineas = [];                                 // las palabras, por líneas (las que salgan: con <br> o por ancho)
    h2.querySelectorAll('.mk-w').forEach((el) => {
      cajaDe(el, c);
      let l = lineas.find((q) => Math.abs(q.cy - c.cy) < c.h * 0.4);
      if (!l) lineas.push(l = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, cy: c.cy });
      l.x0 = Math.min(l.x0, c.cx - c.w / 2); l.x1 = Math.max(l.x1, c.cx + c.w / 2);
      l.y0 = Math.min(l.y0, c.cy - c.h / 2); l.y1 = Math.max(l.y1, c.cy + c.h / 2);
    });
    if (!lineas.length) { R = null; return; }
    lineas.sort((a, b) => a.cy - b.cy);
    const l1 = lineas[0], ult = lineas[lineas.length - 1];
    const bx0 = Math.min(...lineas.map((l) => l.x0)), bx1 = Math.max(cS.cx + cS.w / 2, ...lineas.map((l) => l.x1));
    const by0 = l1.y0, by1 = ult.y1, px = cS.cx, py = cS.cy;
    const lead = h2.parentNode.querySelector('.z-lead');
    let bajo = by1;
    if (lead) { cajaDe(lead, c); bajo = Math.max(bajo, c.cy + c.h / 2); }
    // de dónde sale: el pie en la «A» de «Crecer» (en ancho, donde lo pinta el render del cuerpo; en estrecho, el de la plana)
    const av = cS.w * RUTA.vuelo;
    V.s0 = tunel.p / Math.max(tunel.p - (MAPA.peli(gSale) - zA) * TUNEL.paso, 1);
    if (palido || !SEC.s3.length) {
      V.ax = cA.cx + (PIE.cx / CAJA.ancho - 0.5) * cA.w; V.ay = cA.cy + (PIE.cy / CAJA.alto - 0.5) * cA.h; V.ancho0 = PIE.ancho / CAJA.ancho * cA.w;
      V.d = Math.max(V.ancho0 * V.s0, av * 1.2) * 1.25 + 24;
    } else {
      const k0 = cA.w / (CAJA.ancho / 1000 * REF.pxu), p0 = SEC.s3[SEC.s3.length >> 1];
      V.ax = cA.cx - FUERA.x * cA.h + (p0[4] - REF.cx) * k0; V.ay = cA.cy - FUERA.y * cA.h + (p0[5] - REF.cy) * k0; V.ancho0 = PIE.ancho / 1000 * p0[6] * k0;
      let r2 = 0;                                      // el lienzo, cuadrado (el pie se ladea): lo que más se aleja de su centro cualquier fotograma de s3
      for (const q of SEC.s3) if (q) for (const x of [q[0] - q[4], q[0] + q[2] - q[4]]) for (const y of [q[1] - q[5], q[1] + q[3] - q[5]]) r2 = Math.max(r2, x * x + y * y);
      V.d = 2 * Math.sqrt(r2) / (PIE.ancho / 1000 * p0[6]) * Math.max(V.ancho0 * V.s0, av * 1.2) * 1.03 + 16;
    }
    const pd = Math.round(V.d * dpr);
    if (lienzoPie.width !== pd || lienzoPie.height !== pd) {
      lienzoPie.width = lienzoPie.height = pd;
      lienzoPie.style.width = lienzoPie.style.height = pd / dpr + 'px';
    }
    V.d = pd / dpr;
    // las claves (B-spline: tiran de la curva; solo pasa por la primera y la última): [x, y, profundidad respecto al
    // titular]. Sin profundidad = solo forma. La de cruce va a profundidad 0 y cae encima del titular, donde no hay
    // letras: ahí cambia de capa. La forma va en la caja del titular: x de 0 a 1 = su ancho; y en altos (0 = arriba).
    // Un solo bucle amplio, a derechas: sale de debajo del bloque, sube por la izquierda por detrás de las letras, da
    // la vuelta por encima y baja por la derecha por delante, hasta posarse como punto final.
    const K = [], ic = [];
    const hh = by1 - by0, bx9 = Math.max(...lineas.map((l) => l.x1));
    const k = (x, y, dz) => K.push({ x, y, dz });
    const enCaja = (x, y, dz) => k(bx0 + x * (bx9 - bx0), by0 + y * hh, dz);
    // sale de donde el túnel ha llevado el pie de la «A» cuando se suelta (g = gSale), no de donde estaba en g = 1
    const ax = V.sx = tunel.ox + (V.ax - tunel.ox) * V.s0, ay = V.sy = tunel.oy + (V.ay - tunel.oy) * V.s0;
    const techo = Math.max(by0 - 1.15 * hh, 64 + 0.2 * hh);   // la cima: un alto por encima del titular, sin meterse bajo el menú
    k(ax, ay, 0);
    if (!palido) {
      // baja suave de la «A» al punto de salida, con un arco abierto que ya gira hacia donde irá el bucle
      const sx = bx0 + 0.72 * (bx9 - bx0), sy = Math.min(H - 45, bajo + 1.1 * hh), d = Math.hypot(sx - ax, sy - ay) || 1;
      const ux = (sx - ax) / d, uy = (sy - ay) / d, r = d / 2, mx = (ax + sx) / 2 + uy * 1.2 * r, my = (ay + sy) / 2 - ux * 1.2 * r;
      k(mx - ux * 0.45 * r, my - uy * 0.45 * r); k(mx + ux * 0.45 * r, my + uy * 0.45 * r);
      k(sx, sy, 0.2);
      enCaja(0.44, (bajo - by0) / hh + 0.6);
    } else {
      // estrecho: la «A» va de fondo y su pie queda abajo a la izquierda, fuera de la vista: corre por el borde de abajo
      // (mientras el texto de «Crecer» se funde) y sale de debajo del bloque, ya hacia la izquierda
      const bw = bx9 - bx0;
      k(W * 0.3, H - 18); k(bx0 + 0.74 * bw, H - 24, 0.2); k(bx0 + 0.68 * bw, (H - 24 + bajo) / 2 + 0.2 * hh);
      enCaja(0.4, (bajo - by0) / hh + 0.5);
    }
    enCaja(0.3, 1.15, 0.25); enCaja(0.265, 0.45, 0.25); enCaja(0.285, -0.35);
    k(bx0 + 0.4 * (bx9 - bx0), techo + 0.15 * hh);
    ic.push(K.length); k(bx0 + 0.6 * (bx9 - bx0), techo, 0);
    enCaja(0.76, (techo - by0) / hh + 0.55); enCaja(0.79, 0.2, -0.15);
    k(px, py, 0);
    R = traza(K, { ladeo: RUTA.ladeo * Math.PI / 180, radio: 0.9 * hh, entra: hh, sale: 1.2 * hh });
    R.cruces = ic.map((i) => R.sK[i]);
    const ep = estado.pie;
    ep.zS = zS; ep.L = R.L; ep.gLlega = gLlega; ep.gSale = gSale;
    ep.cruces = R.cruces.map((sc) => {                 // el g de cada cruce (la inversa de `avance`)
      const t = sc / R.L, u = t <= VEL * U1 ? t / VEL : 1 - Math.sqrt((1 - t) * 2 * (1 - U1) / VEL);
      return +(gSale + u * (gLlega - gSale)).toFixed(4);
    });
    ep.vel = pelicula && peliAlto > vh ? R.L * VEL / ((gLlega - gSale) * (peliAlto - vh) / G) : 0;
    ep.claves = K.map((q) => [Math.round(q.x), Math.round(q.y)]);
    ep.camino = Array.from({ length: 129 }, (_, i) => { const j = Math.min(R.N - 1, Math.round(i / 128 * (R.N - 1))); return [Math.round(R.X[j]), Math.round(R.Y[j])]; });
  }
  // una caja de la pantalla zi, tal como la deja el túnel en el avance f (dx, dy: desplazamiento propio, en px)
  function proyecta(c, z, f, dx, dy, a) {
    const s = tunel.p / Math.max(tunel.p - (f - z) * TUNEL.paso, 1);
    a.cx = tunel.ox + (c.cx + dx - tunel.ox) * s; a.cy = tunel.oy + (c.cy + dy - tunel.oy) * s;
    a.w = c.w * s; a.h = c.h * s;
  }

  // ---- los fotogramas: se bajan por lotes (blob), y solo se decodifican (createImageBitmap, fuera del hilo) los
  // que hacen falta: los fijos y una ventana alrededor del que toca. Nunca se pinta una imagen sin decodificar. ----
  let rutaPuede;                                       // undefined hasta que hay juego; luego, ¿ha llegado todo el recorrido?
  ajusta();
  // ---- el juego de imágenes de cada secuencia: el más pequeño que, en lo más grande que se pinta, da al menos un píxel
  // de imagen por píxel físico de pantalla (nunca se agranda una imagen). Se elige una vez, al arrancar. ----
  const KM = CAJA.ancho / 1000 * REF.pxu;             // px del marco que mide la caja de la «A»
  function anchoMaxS1() {                             // lo más ancha que se pinta la «A» que gira (s1) en todo el viaje
    let mx = E.w; const tmp = { cx: 0, cy: 0, w: 1, h: 1 };
    if (!conRuta || !pelicula) return mx;
    for (let ff = 0; ff <= 1.5001; ff += 0.01) {
      const ww = suave5(lim(ff / RUTA.atraque));
      proyecta(cA, zA, ff, 0, 0, tmp);
      const an = E.w + (tmp.w - E.w) * ww;
      const opa = ff <= zA ? 1 : opacidadPantalla(ff - zA);
      if (opa <= 0.05) continue;
      if (palido) { if (suave5(lim((ff - RUTA.palido[0]) / (RUTA.palido[1] - RUTA.palido[0]))) >= 0.5) continue; }   // ya teñida: manda la plana
      else if (ff > 1) continue;                      // en ancho, pasado f 1 se pinta s2
      mx = Math.max(mx, an);
    }
    return mx;
  }
  const pieMin = SEC.s3.reduce((a, q) => (q ? Math.min(a, q[6]) : a), Infinity);
  const necesita = {                                   // ancho del juego (px) que pide cada secuencia
    s1: SEC.marco[0] * anchoMaxS1() / KM * dpr,
    s2: SEC.marco[0] * 1.6 * cA.w / KM * dpr,          // atracada crece con su pantalla hasta ×1,59 mientras se funde
    s3: isFinite(pieMin) ? SEC.marco[0] * Math.max(V.ancho0 * V.s0, cS.w * RUTA.vuelo) * 1.13 / (PIE.ancho / 1000 * pieMin) * dpr : 0,
  };
  necesita.s0 = necesita.sombra = Math.max(SEC.marco[0] * E.w / KM * dpr, 1);
  const lenta = (() => { try { return /^(slow-2g|2g|3g)$/.test(navigator.connection.effectiveType); } catch { return false; } })();
  function juegoDe(sec) {
    const js = SEC.juegos.filter((j) => !j.secs || j.secs.includes(sec)).sort((a, b) => a.ancho - b.ancho);
    let i = js.findIndex((j) => j.ancho >= necesita[sec]);
    if (i < 0) i = js.length - 1;
    if (lenta && i > 0) i--;                          // con conexión muy lenta, un juego menos (decisión del 16/12)
    return js[i];
  }
  const JUEGO = {};
  for (const s of ['s0', 's1', 's2', 's3', 'sombra']) { JUEGO[s] = juegoDe(s); estado.juegos[s] = JUEGO[s].id; estado.necesita[s] = Math.round(necesita[s]); }
  estado.juego = JUEGO.s1.id;
  const hace = (sec, nombre, c, i) => (c ? { i, c, sec, pie: c.length > 4 ? c.slice(4) : null, url: `${SEC.dir}/${JUEGO[sec].id}/${sec}-${nombre}.${SEC.ext || 'webp'}`, blob: null, bmp: null, pedido: false, deco: false, fijo: false, ven: false } : null);
  // la memoria: lo que siempre está decodificado (fijos de s1, s2, s3 y la sombra) y lo que cabe de ventana
  const bytesDe = (sec, c) => (c ? Math.ceil(c[2] * JUEGO[sec].ancho / SEC.marco[0]) * Math.ceil(c[3] * JUEGO[sec].ancho / SEC.marco[0]) * 4 : 0);
  const b1 = SEC.s1.reduce((a, c) => Math.max(a, bytesDe('s1', c)), 0) || 1;
  // (s2 y s3 solo se cargan en pantallas anchas: en estrechas no ocupan y ese sitio es para la ventana)
  const fijos = Math.ceil(SEC.s1.length / FIJOS) * b1 + (SEC.sombra ? bytesDe('sombra', SEC.sombra) : 0)
    + (palido ? 0 : (SEC.s2 ? bytesDe('s2', SEC.s2.a) : 0) + SEC.s3.reduce((a, c) => a + bytesDe('s3', c), 0));
  const VENTANA = Math.max(3, Math.min(VENTANA_MAX, Math.floor(((poco ? MEMORIA.poca : MEMORIA.mucha) - fijos) / b1 / 2)));
  estado.ventana = VENTANA;
  const num = (i) => String(i).padStart(3, '0');
  const N0 = SEC.s0.length, N1 = SEC.s1.length, N3 = SEC.s3.length;
  const salto = o.n1 > 0 && o.n1 < N1 ? Math.max(1, Math.round(N1 / o.n1)) : 1;
  const S0 = SEC.s0.map((c, i) => hace('s0', num(i), c, i));
  const S1 = SEC.s1.map((c, i) => (i % salto ? null : hace('s1', num(i), c, i)));
  const S2 = SEC.s2 ? hace('s2', 'a', SEC.s2.a, 0) : null;            // el cuerpo atracado, sin el pie (una sola pasada)
  const SOM = SEC.sombra ? hace('sombra', 'a', SEC.sombra, 0) : null;   // la sombra de contacto de la pose de reposo
  const S3 = SEC.s3.map((c, i) => hace('s3', num(i), c, i));
  const mod = (i) => ((i % N1) + N1) % N1;
  const DEL = Math.round(2 * VENTANA * DELANTE), DET = 2 * VENTANA - DEL;
  let centro = -1, sentido = 1, vivo = true;
  // a cuántos fotogramas queda k del que toca: por delante, d; por detrás, −d (en el sentido del scroll)
  const hasta = (k) => { const d = mod((k - centro) * sentido); return d <= N1 / 2 ? d : d - N1; };
  const dentro = (k) => { const d = hasta(k); return d <= DEL && d >= -DET; };

  const cola = []; let bajando = 0;
  function baja(fr, fijo) {
    if (!fr) return;
    if (fijo) fr.fijo = true;
    if (fr.pedido) { if (fijo) decodifica(fr); return; }
    fr.pedido = true; estado.carga.total++;
    cola.push(fr); bomba();
  }
  function bomba() {
    while (vivo && bajando < 6 && cola.length) {
      const fr = cola.shift();
      bajando++;
      fetch(fr.url, { priority: fr.fijo ? 'auto' : 'low' }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
        .then((b) => { fr.blob = b; estado.carga.bajados++; estado.carga.bytes += b.size; if (fr.fijo || fr.ven) decodifica(fr); revisa(); ligeras(); })
        .catch(() => { fr.fallo = true; estado.carga.fallos++; revisa(); })
        .finally(() => { bajando--; bomba(); });
    }
  }
  // ---- decodificar: en otro hilo. createImageBitmap ya es asíncrono, pero Safari descomprime la imagen en el hilo
  // que la pide: aquí sería el que mueve la página, y al hacer scroll daba tirones. Si no hay hilos, se hace aquí. ----
  let obreros = [];
  const aqui = (blob, opc) => (opc ? createImageBitmap(blob, opc) : createImageBitmap(blob));
  const encargos = new Map(); let nEncargo = 0, turno = 0;
  function sinObreros() {                              // algo falla con los hilos: lo pendiente se hace aquí
    for (const w of obreros) w.terminate();
    obreros = [];
    for (const [n, e] of [...encargos]) { encargos.delete(n); clearTimeout(e.reloj); aqui(e.blob, e.opc).then(e.ok, e.mal); }
  }
  try {
    const url = URL.createObjectURL(new Blob(['onmessage=async(e)=>{const{n,b,o}=e.data;try{const m=await(o?createImageBitmap(b,o):createImageBitmap(b));postMessage({n,m},[m])}catch{postMessage({n})}}'], { type: 'text/javascript' }));
    for (let i = 0; i < 2; i++) {
      const w = new Worker(url);
      w.onerror = sinObreros;
      w.onmessage = ({ data: { n, m } }) => {
        const e = encargos.get(n);
        if (!e) { if (m) m.close(); return; }
        encargos.delete(n); clearTimeout(e.reloj);
        if (m) e.ok(m); else aqui(e.blob, e.opc).then(e.ok, e.mal);
      };
      obreros.push(w);
    }
  } catch { obreros = []; }
  const abre = (blob, opc) => (obreros.length ? new Promise((ok, mal) => {
    const n = ++nEncargo;
    encargos.set(n, { blob, opc, ok, mal, reloj: setTimeout(sinObreros, 8000) });
    obreros[turno++ % obreros.length].postMessage({ n, b: blob, o: opc });
  }) : aqui(blob, opc));

  // ---- la vuelta ligera (ver LIGERA): de una en una, y solo cuando no hay ninguna grande esperando ----
  const LIG = S1.map(() => null);
  const anchoLig = Math.min(poco ? LIGERA.poca : LIGERA.ancho, JUEGO.s1.ancho);
  const ordenLig = [];                                 // primero salteadas y luego las de en medio: sirve desde el principio
  if (salto === 1) for (const p of [16, 8, 4, 2, 1]) if (p >= LIGERA.paso) for (let i = 0; i < N1; i += p) if (!ordenLig.includes(i)) ordenLig.push(i);
  let faltanIni = 0, avisado = false;
  function iniciales() {
    if (salto !== 1) return;
    const dir = SEC.juegos.filter((j) => !j.secs || j.secs.includes('s1')).reduce((a, j) => (j.ancho < a.ancho ? j : a)).id;
    for (let i = 0; i < N1; i += LIGERA.inicio) {
      faltanIni++;
      fetch(`${SEC.dir}/${dir}/s1-${num(i)}.${SEC.ext || 'webp'}`, { priority: 'high' }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
        .then((b) => abre(b)).then((b) => {
          if (!vivo || LIG[i]) { b.close(); return; }
          LIG[i] = { i, c: S1[i].c, sec: 's1', pie: null, bmp: b, ligera: true };
        }).catch(() => { /* queda la grande más cercana, como siempre */ }).then(() => { faltanIni--; revisa(); });
    }
  }
  let haciendoLig = false;
  function ligeras() {
    if (haciendoLig || !vivo || !entrada || porDeco.size) return;
    const j = ordenLig.findIndex((i) => S1[i] && S1[i].blob);
    if (j < 0) return;
    const i = ordenLig.splice(j, 1)[0], c = S1[i].c, e = anchoLig / SEC.marco[0];
    const opc = { resizeWidth: Math.round(c[2] * e), resizeHeight: Math.round(c[3] * e), resizeQuality: 'medium' };
    haciendoLig = true;
    abre(S1[i].blob, opc).then((b) => {
      if (!vivo || b.width > opc.resizeWidth + 1) { b.close(); ordenLig.length = 0; return; }   // el navegador no sabe reducir al decodificar: se queda como antes
      if (LIG[i]) LIG[i].bmp.close();
      LIG[i] = { i, c, sec: 's1', pie: null, bmp: b, ligera: true };
      estado.ligeras++;
    }, () => { ordenLig.length = 0; }).then(() => { haciendoLig = false; ligeras(); });
  }
  function ligera(i) {                                  // la ligera del ángulo que toca (a un fotograma como mucho)
    const j = Math.round(i / LIGERA.paso) * LIGERA.paso;
    return LIG[mod(j)] || LIG[mod(Math.round(i / LIGERA.inicio) * LIGERA.inicio)];
  }

  // la cola: primero lo que se pinta al entrar, luego los de la ventana (los más cercanos por delante) y al final los fijos
  const porDeco = new Set(); let decodificando = 0;
  const prisa = (fr) => {
    if (fr === SOM || (fr.sec === 's1' && fr.i === 0 && !entrada) || fr.sec === 's0') return -1;
    if (!fr.ven) return 1000;
    const d = hasta(fr.i);
    return d >= 0 ? d : 2 - 2 * d;
  };
  function decodifica(fr) {
    if (!fr || fr.bmp || fr.deco || !fr.blob) return;
    porDeco.add(fr); bombaDeco();
  }
  function bombaDeco() {
    while (vivo && decodificando < DECODIFICA && porDeco.size) {
      let fr = null, p = Infinity;
      for (const x of porDeco) { const y = prisa(x); if (y < p) { p = y; fr = x; } }
      porDeco.delete(fr);
      if (fr.bmp || fr.deco || !(fr.fijo || fr.ven)) continue;   // ya no hace falta: el scroll la ha dejado atrás
      decodificando++;
      abreUno(fr);
    }
    ligeras();
  }
  function abreUno(fr) {
    fr.deco = true;
    abre(fr.blob).finally(() => { decodificando--; bombaDeco(); }).then((b) => {
      fr.deco = false;
      if (!vivo || !(fr.fijo || fr.ven)) { b.close(); return; }
      fr.bmp = b; estado.carga.deco++;
      if (falta || !entrada || fr.sec !== 's1') repinta = true;
      revisa(); despierta();
    }, () => { fr.deco = false; estado.carga.fallos++; });
  }
  function suelta(fr) {
    if (!fr || fr.fijo) return;
    fr.ven = false;
    if (fr.bmp) { fr.bmp.close(); fr.bmp = null; estado.carga.deco--; }
  }
  // la ventana de s1 alrededor del fotograma que toca (los más cercanos se decodifican antes)
  function ventana(i) {
    if (i === centro) return;
    if (centro >= 0) sentido = hasta(i) * sentido < 0 ? -1 : 1;
    centro = i;
    for (const fr of S1) if (fr && fr.ven && !dentro(fr.i)) suelta(fr);
    for (let d = -DET; d <= DEL; d++) { const fr = S1[mod(i + d * sentido)]; if (fr) { fr.ven = true; decodifica(fr); } }
  }
  // el fotograma de s1 decodificado más cercano al que toca
  function cerca(i) {
    for (let d = 0; d <= N1 / 2; d++) {
      let fr = S1[mod(i + d)]; if (fr && fr.bmp) return fr;
      fr = S1[mod(i - d)]; if (fr && fr.bmp) return fr;
    }
    return null;
  }
  // el cuerpo atracado y el pie que cae: solo en pantallas anchas (en estrechas releva la «A» plana)
  let vueloPedido = false;
  function pideVuelo() {
    if (vueloPedido) return;
    vueloPedido = true;
    baja(S2, true); baja(S3[N3 >> 1], true);
    for (const fr of S3) baja(fr, true);
  }

  // ---- estado del movimiento ----
  let q = 0, qDest = 0, g = 0, f = 0;                  // q: parte del scroll de la película (0..1), amortiguada, y su destino; g = q · G; f = película(g)
  // sin s0 (inicio de frente) no hay presentación: la «A» gira con el scroll desde el primer fotograma
  let intro = prueba || !N0 ? 1 : 0, introHecha = false, entrada = false, tEntrada = 0, aEntrada = 0;
  let iAntes = 0, v = 0;                               // iVis del fotograma anterior; v: velocidad de q (1/s)
  let iVis = 0;                                        // índice de s1 que se pinta (persigue al que toca, sin saltos)
  let rutaLista = false;
  rutaPuede = false;
  let pieX = NaN, pieY = NaN, pieCapa = -1, pieVisto = false;   // el lienzo del pie: dónde está, en qué capa y si se ve
  let enPantalla = true, pintado = false, oculto = false, raf = 0, ultimo = 0, ratonHasta = 0, falta = false;
  const caja = { cx: 0, cy: 0, w: 1, h: 1 }, cP = { cx: 0, cy: 0, w: 1, h: 1 }, cT = { cx: 0, cy: 0, w: 1, h: 1 }, cR = { cx: 0, cy: 0, w: 1, h: 1 }, cQ = { cx: 0, cy: 0, w: 0, h: 0 };
  const aplica = pelicula && pelicula._mkAplica;       // motion.js: pone --mk-p y marca la pantalla viva
  if (pelicula && aplica) pelicula._mkGuia = true;     // desde aquí el avance de la película lo lleva este motor

  function revisa() {
    if (!entrada && S1[0] && S1[0].bmp && (!SOM || SOM.bmp || SOM.fallo) && (intro >= 1 || S0.every((fr) => !fr || fr.bmp))) {
      entrada = true; tEntrada = performance.now(); setTimeout(ligeras);
      if (f > 0.02) intro = 1;                          // si la página se abre a media película no hay presentación
    }
    if (!rutaPuede && conRuta) {
      rutaPuede = S1.every((fr, i) => !fr || i % 8 || fr.blob || LIG[i])
        && (palido || (S2 && S2.bmp && S3.every((fr) => !fr || fr.bmp)));
    }
    if (!avisado && entrada && !faltanIni && (rutaPuede || !conRuta)) { avisado = true; if (o.listo) o.listo(); }
  }
  function mideF() {
    if (!pelicula) { qDest = 0; return; }
    const total = peliAlto - vh;
    qDest = total > 0 ? lim((sy - peliY) / total) : 0;
  }

  // ---- pintar ----
  let mide = true;                                     // ¿cuenta este fotograma para la medida de nitidez? (en estrecho, no con la «A» ya teñida)
  // lo pintado en el lienzo grande (px físicos): se borra solo eso, y si no había nada ni se toca
  const sucio = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
  function mancha(x, y, w, h) {
    sucio.x0 = Math.min(sucio.x0, x * dpr); sucio.y0 = Math.min(sucio.y0, y * dpr);
    sucio.x1 = Math.max(sucio.x1, (x + w) * dpr); sucio.y1 = Math.max(sucio.y1, (y + h) * dpr);
  }
  function limpia() {
    if (sucio.x1 < sucio.x0) return;
    const x = Math.floor(sucio.x0) - 2, y = Math.floor(sucio.y0) - 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(x, y, Math.ceil(sucio.x1) + 2 - x, Math.ceil(sucio.y1) + 2 - y);
    sucio.x0 = sucio.y0 = 1e9; sucio.x1 = sucio.y1 = -1e9;
  }
  function dibuja(fr, cx, cy, k, alfa, cc = ctx) {
    const c = fr.c;
    if (cc === ctx) mancha(cx + (c[0] - REF.cx) * k, cy + (c[1] - REF.cy) * k, c[2] * k, c[3] * k);
    cc.globalAlpha = alfa;
    cc.imageSmoothingEnabled = true; cc.imageSmoothingQuality = 'high';
    cc.drawImage(fr.bmp, cx + (c[0] - REF.cx) * k, cy + (c[1] - REF.cy) * k, c[2] * k, c[3] * k);
    if (mide && alfa > 0.05 && !fr.ligera) {
      const r = fr.bmp.width / (c[2] * k * dpr), n = estado.nitidez;
      if (r < n.min) { n.min = +r.toFixed(3); n.peor = { sec: fr.sec, i: fr.i, f: +f.toFixed(3), alfa: +alfa.toFixed(2) }; }
    }
  }
  function poligono(cx, cy, ancho, alto, color, alfa) {   // en el lienzo del pie
    const x = cx - ancho / 2, y = cy - alto / 2;
    ctxP.globalAlpha = alfa; ctxP.fillStyle = color;
    ctxP.beginPath();
    PIE_POLI.forEach(([a, b], i) => (i ? ctxP.lineTo(x + a * ancho, y + b * alto) : ctxP.moveTo(x + a * ancho, y + b * alto)));
    ctxP.closePath(); ctxP.fill();
  }
  function sinPie() {
    if (!pieVisto) return;
    pieVisto = false; lienzoPie.style.visibility = '';
    ctxP.setTransform(1, 0, 0, 1, 0, 0); ctxP.clearRect(0, 0, lienzoPie.width, lienzoPie.height);
  }
  // las clases de <html>: a3d-listo (el render ya pinta: se va la plana de la entrada), a3d-recorre (el render hace el
  // recorrido: la plana de «Crecer» le deja el sitio) y a3d-viaje (el pie aún no ha aterrizado: el punto final plano espera oculto)
  const cls = { listo: false, recorre: false, viaje: false };
  let opPlana = '';
  function clases(listo) {
    const r = listo && rutaLista, vj = r && f < RUTA.aterriza;
    if (listo !== cls.listo) raiz.classList.toggle('a3d-listo', cls.listo = listo);
    if (r !== cls.recorre) raiz.classList.toggle('a3d-recorre', cls.recorre = r);
    if (vj !== cls.viaje) raiz.classList.toggle('a3d-viaje', cls.viaje = vj);
    estado.viaje = vj; estado.ruta = rutaLista;
  }
  function plana(t) {                                    // en estrecho: la opacidad de la «A» plana de «Crecer» mientras releva al render
    const v = t === null ? '' : t.toFixed(3);
    if (v !== opPlana) planaA.style.opacity = opPlana = v;
  }

  function pinta(dt, ahora) {
    // el recorrido entero empieza cuando ha llegado todo, y solo donde el cambio no se ve (arriba, o con la «A» ya ida)
    if (rutaPuede && !rutaLista && (f <= 0.02 || f >= SIN_RUTA || !entrada)) rutaLista = true;
    limpia();
    falta = false;
    if (!entrada) { sinPie(); clases(false); return; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    aEntrada = prueba ? 1 : lim((ahora - tEntrada) / (FUNDE * 1000));
    if (intro < 1) intro = Math.min(1, intro + dt / INTRO * (f > 0.02 ? 4 : 1));
    if (intro >= 1 && !introHecha) { introHecha = true; for (const fr of S0) if (fr) { fr.fijo = false; suelta(fr); } }
    estado.intro = intro;

    // --- el cuerpo: de la caja de la entrada a la de la «A» plana, tal como la mueve el túnel en este f ---
    let op = 1, m = 0, t = 0, w = 0, rx = 0, ry = 0;
    if (rutaLista) {
      w = suave5(lim(f / RUTA.atraque));                // 0 en la entrada → 1 pegada a la «A» de «Crecer»
      rx = conRaton ? (parseFloat(planaA.style.getPropertyValue('--mx')) || 0) * -12 : 0;
      ry = conRaton ? (parseFloat(planaA.style.getPropertyValue('--my')) || 0) * -9 : 0;
      proyecta(cA, zA, f, rx, ry, cP);
      caja.cx = E.cx + (cP.cx - E.cx) * w; caja.cy = E.cy + (cP.cy - E.cy) * w;
      caja.w = E.w + (cP.w - E.w) * w; caja.h = E.h + (cP.h - E.h) * w;
      op = f <= zA ? 1 : opacidadPantalla(f - zA);      // desde «Crecer», se va con su pantalla
      if (palido) {
        m = suave5(lim((f - RUTA.palido[0]) / (RUTA.palido[1] - RUTA.palido[0])));
        t = suave(lim((f - RUTA.plana[0]) / (RUTA.plana[1] - RUTA.plana[0])));
        plana(t);
      } else plana(null);
    } else if (pelicula) { caja.cx = E.cx; caja.cy = E.cy; caja.w = E.w; caja.h = E.h; op = lim((0.3 - f) / 0.3); }   // aún sin el recorrido: quieta en la entrada (sin crecer con el túnel) y se funde
    else { caja.cx = E.cx; caja.cy = E.cy; caja.w = E.w; caja.h = E.h; }
    const k = caja.w / (CAJA.ancho / 1000 * REF.pxu);  // px de la página por px del marco del render
    const bx = caja.cx - w * FUERA.x * caja.h, by = caja.cy - w * FUERA.y * caja.h;   // atracada, la silueta pintada queda centrada en la «A» plana
    const ec = estado.cuerpo;
    ec.caja[0] = caja.cx - caja.w / 2; ec.caja[1] = caja.cy - caja.h / 2; ec.caja[2] = caja.w; ec.caja[3] = caja.h;
    ec.opacidad = op; ec.palido = m; ec.plana = t;
    mide = m < 0.5;

    // el fotograma de la vuelta que toca: el índice sale del ángulo y se persigue sin saltos
    const toca = vuelta(f) * N1;
    if (intro < 1) iVis = 0;
    else if (prueba || inercia) iVis = toca;            // con inercia, el avance ya trae su tope de velocidad
    else { const tope = N1 / 40 * Math.max(dt * 60, 1); iVis += Math.max(-tope, Math.min(tope, toca - iVis)); }
    const idx = mod(Math.round(iVis / salto) * salto);
    estado.indice = idx;
    // la ventana de grandes: alrededor del que toca o, si el scroll se ha ido lejos, de donde va a parar la «A»
    const pasa = Math.abs(iVis - iAntes) * (dt > 0 ? 1 / (60 * dt) : 1); iAntes = iVis;
    const fin = vuelta(MAPA.deScroll(qDest) * (pantallas - 1)) * N1;
    const deprisa = pasa > LIGERA.rapido;
    ventana(deprisa && Math.abs(fin - iVis) > VENTANA ? mod(Math.round(fin / salto) * salto) : idx);

    const u = lim((g - gSale) / (gLlega - gSale));              // el vuelo del pie, de 0 a 1 (en g: sigue durante la pausa de la película)
    const alfa = aEntrada * op * (1 - t);
    if (alfa > 0.003) {
      const atracado = rutaLista && !palido && g > g1 && S2 && S2.bmp;
      if (atracado) dibuja(S2, bx, by, k, alfa);        // el cuerpo sin el pie
      else {
        let fr = null;
        if (intro < 1) { const i0 = Math.floor(suave(intro) * N0); fr = i0 < N0 ? S0[i0] : S1[0]; if (fr && !fr.bmp) fr = null; }
        if (!fr) {
          // despacio, la grande de ese ángulo; deprisa, o si aún no está, la ligera; y si tampoco, la más cercana que haya
          const gr = S1[idx], li = ligera(iVis);
          fr = gr && gr.bmp && !(deprisa && li) ? gr : li || cerca(idx);
          if (fr && fr !== gr) falta = true;
          if (fr) estado.pintado = fr.i;
        }
        if (fr) {
          dibuja(fr, bx, by, k, alfa);
          if (m > 0) {                                  // en estrecho se tiñe del color de apoyo (solo lo ya pintado)
            const c = fr.c;
            ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = m; ctx.fillStyle = APOYO;
            ctx.fillRect(bx + (c[0] - REF.cx) * k - 1, by + (c[1] - REF.cy) * k - 1, c[2] * k + 2, c[3] * k + 2);
            ctx.globalCompositeOperation = 'source-over';
          }
          // la sombra de contacto: debajo de lo pintado (y después del tinte), pegada a la «A»; se va y encoge al despegar
          const ks = SOM && SOM.bmp ? 1 - suave(lim(f / RUTA.sombra)) : 0;
          if (ks > 0.003) {
            const c = SOM.c, e = (0.9 + 0.1 * ks) * k, ws = c[2] * e, hs = c[3] * e;
            ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = alfa * ks;
            const xs = bx + (c[0] + c[2] / 2 - REF.cx) * k - ws / 2, ys = by + (c[1] + c[3] / 2 - REF.cy) * k - hs / 2;
            mancha(xs, ys, ws, hs);
            ctx.drawImage(SOM.bmp, xs, ys, ws, hs);
            ctx.globalCompositeOperation = 'source-over';
          }
        }
      }
    }

    // --- el pie: vuela solo, en su lienzo, del sitio que tiene en la «A» al punto final de la frase de la tercera
    // pantalla. Sitio, tamaño, profundidad, ladeo y capa son función de g: un salto de scroll da el estado de ese g,
    // y subir deshace lo mismo. ---
    const ep = estado.pie;
    ep.vuela = false; ep.liso = 0;
    const desde = palido ? RUTA.plana[0] : 1;
    mide = true;
    if (rutaLista && R && f > desde && f < RUTA.aterriza && (palido || S3[N3 >> 1])) {
      proyecta(cS, zS, f, 0, 0, cT);                    // el punto, donde lo tiene ahora la película
      let cx1, cy1, ancho, ang = 0, hx = 0, dz = 0, capa = 1, tt = 1;
      if (f >= RUTA.llega) { cx1 = cT.cx; cy1 = cT.cy; ancho = cT.w; }   // posado: va con el punto, en su caja exacta
      else if (g <= gSale) {                            // aún en la «A»: va con ella por el túnel (en estrecho, además, mientras la plana releva al render)
        cQ.cx = V.ax; cQ.cy = V.ay; cQ.w = V.ancho0; cQ.h = 0;
        proyecta(cQ, zA, f, rx, ry, cR);
        cx1 = cR.cx; cy1 = cR.cy; ancho = cR.w; capa = 0; tt = 0;
      } else {
        tt = avance(u);                                 // parte del camino recorrida: constante con g, y frena al final
        const x = tt * (R.N - 1), i = Math.min(R.N - 2, Math.floor(x)), r = x - i, de = (A) => A[i] + (A[i + 1] - A[i]) * r;
        dz = de(R.DZ); ang = de(R.ANG); hx = de(R.HX);
        const ata = 1 - suave(lim(u / 0.06));           // al salir aún lleva el vaivén que el ratón le da a la «A»
        const pega = suave(lim((u - 0.85) / 0.13));     // y al llegar se pega al punto, que aún se mueve un pelo con la película
        cx1 = de(R.X) + rx * V.s0 * ata + (cT.cx - cS.cx) * pega; cy1 = de(R.Y) + ry * V.s0 * ata + (cT.cy - cS.cy) * pega;
        const av = cS.w * RUTA.vuelo;                   // el ancho: «A» → vuelo → punto, y más pequeño cuanto más hondo
        const a0 = V.ancho0 * V.s0, base = tt < RUTA.encoge ? a0 + (av - a0) * suave5(lim(tt / RUTA.crece)) : av + (cS.w - av) * suave5(lim((tt - RUTA.encoge) / (1 - RUTA.encoge)));
        ancho = base * tunel.p / (tunel.p + dz * TUNEL.paso);
        let nc = 0;                                     // la capa: cambia en cada clave de cruce (detrás hasta la primera)
        for (const sc of R.cruces) if (tt * R.L >= sc) nc++;
        capa = nc & 1;
      }
      const alto = ancho * (palido ? PIE.alto / PIE.ancho + (cT.h / cT.w - PIE.alto / PIE.ancho) * suave5(u) : cT.h / cT.w);
      const liso = palido || f >= RUTA.llega ? 1 : suave5(lim((tt - RUTA.liso) / (1 - RUTA.liso)));
      // el lienzo va a píxel entero y el pie se pinta dentro con el resto: el aterrizaje sigue cuadrando al píxel
      const X = Math.round((cx1 - V.d / 2) * dpr), Y = Math.round((cy1 - V.d / 2) * dpr);
      if (X !== pieX || Y !== pieY) { pieX = X; pieY = Y; lienzoPie.style.transform = `translate(${X / dpr}px,${Y / dpr}px)`; }
      if (capa !== pieCapa) { pieCapa = capa; lienzoPie.style.zIndex = capa ? '1' : '0'; }
      ctxP.setTransform(1, 0, 0, 1, 0, 0);
      ctxP.clearRect(0, 0, lienzoPie.width, lienzoPie.height);
      ctxP.setTransform(dpr, 0, 0, dpr, -X, -Y);
      if (ang) { ctxP.translate(cx1, cy1); ctxP.rotate(ang); ctxP.translate(-cx1, -cy1); }   // se ladea en las curvas
      if (palido) {
        // la pieza plana: del color de apoyo (es parte de la «A» de fondo) al acento (el punto es acento)
        const gc = suave5(lim(u / 0.6));
        const color = `rgb(${cApoyo.map((a, i) => Math.round(a + (cAcento[i] - a) * gc)).join(',')})`;
        poligono(cx1, cy1, ancho, alto, color, f < 1 ? aEntrada * t : 1);
      } else {
        if (liso < 1) {
          const j = Math.round((hx + 1) / 2 * (N3 - 1));   // enseña el lado hacia el que va (guiñada); parado, de frente
          const fr = S3[j] && S3[j].bmp ? S3[j] : S3[N3 >> 1];
          if (fr && fr.bmp) { const kj = ancho / (PIE.ancho / 1000 * fr.pie[2]); dibuja(fr, cx1 + (REF.cx - fr.pie[0]) * kj, cy1 + (REF.cy - fr.pie[1]) * kj, kj, 1, ctxP); }
        }
        if (liso > 0) poligono(cx1, cy1, ancho, alto, ACENTO, liso);   // y se funde con el punto plano, en su caja exacta
      }
      ctxP.globalAlpha = 1;
      if (!pieVisto) { pieVisto = true; lienzoPie.style.visibility = 'visible'; }
      ep.vuela = g > gSale; ep.liso = liso; ep.zp = zS + dz; ep.capa = capa ? 'delante' : 'detras';
      ep.s = tt * R.L; ep.ang = ang * 180 / Math.PI; ep.yaw = hx * RUTA.guinada;
      ep.caja[0] = cx1 - ancho / 2; ep.caja[1] = cy1 - alto / 2; ep.caja[2] = ancho; ep.caja[3] = alto;
      const eq = estado.punto;
      eq[0] = cT.cx - cT.w / 2; eq[1] = cT.cy - cT.h / 2; eq[2] = cT.w; eq[3] = cT.h;
    } else sinPie();
    ctx.globalAlpha = 1;
    estado.fotogramas++;
    pintado = true;
    if (oculto) { oculto = false; lienzo.style.visibility = ''; }
    clases(true);                                       // en el mismo fotograma que el lienzo: el relevo con el punto plano no se ve
  }
  // nada que pintar (el pie ya aterrizó y el cuerpo se fue con su pantalla): el lienzo se vacía y se esconde
  function vacia() {
    limpia();
    pintado = false;
    sinPie();
    if (!oculto) { oculto = true; lienzo.style.visibility = 'hidden'; }
    if (rutaPuede && !rutaLista) rutaLista = true;
    if (rutaLista && palido) plana(1);
    clases(entrada);
  }

  const queda = () => !pelicula || f < (rutaLista ? RUTA.aterriza : SIN_RUTA);   // ¿queda algo de la «A» por pintar en este punto de la película?
  // ¿saldría lo mismo que ya está pintado? Con todo quieto solo cambia el ratón (y en la entrada ni eso): mover el ratón
  // no obliga a pintar otra vez. `repinta` lo ponen las imágenes que llegan y los cambios de tamaño.

  function igualQueAntes() {
    const quieta = q === qDest && entrada && aEntrada >= 1 && intro >= 1 && rutaLista === rutaPuede && Math.abs(vuelta(f) * N1 - iVis) <= 0.01;
    const clave = !quieta ? '' : f > 0 && conRaton ? `${q} ${planaA.style.getPropertyValue('--mx')} ${planaA.style.getPropertyValue('--my')}` : String(q);
    const igual = quieta && !repinta && clave === pintada;
    pintada = clave; repinta = false;
    return igual;
  }
  // el muelle (crítico, solución exacta: sale igual a 60 que a 144 fotogramas por segundo), con el tope de la vuelta
  function avanza(dt) {
    const e = q - qDest;
    if (Math.abs(e) < 2e-5 && Math.abs(v) < 2e-4) { q = qDest; v = 0; return; }
    const c = v + MUELLE * e, x = Math.exp(-MUELLE * dt);
    let nq = qDest + (e + c * dt) * x, nv = (v - MUELLE * c * dt) * x;
    const giro = q * G;
    if (rutaLista && (giro < g1 || nq * G < g1 || nv < 0)) {
      const vueltas = Math.min(TOPE.lejos, TOPE.normal + (TOPE.lejos - TOPE.normal) * Math.max(0, Math.abs(e) * G - TOPE.desde));
      const ritmo = Math.PI / 2 * Math.sin(Math.PI * lim(MAPA.peli(giro)));   // vueltas por unidad de g en este punto (la derivada de `vuelta`)
      const base = Math.min(TOPE.avance, vueltas / Math.max(ritmo, 1e-3));
      const tope = Math.sqrt(base * base + 2 * TOPE.frena * Math.max(0, giro - g1)) / G, d = tope * Math.min(dt, TOPE.fotograma);
      if (Math.abs(nq - q) > d) { nv = Math.sign(nq - q) * tope; nq = q + Math.sign(nq - q) * d; }
    }
    q = lim(nq); v = nv;
  }
  function cuadro(ahora) {
    raf = 0;
    if (!vivo) return;
    const dt = ultimo ? Math.min((ahora - ultimo) / 1000, 0.05) : 1 / 60;
    ultimo = ahora;
    mideF();
    // el avance amortiguado: el mismo valor mueve la película (CSS) y el lienzo, en este mismo fotograma
    if (inercia && enPantalla) avanza(dt); else { q = qDest; v = 0; }
    const p = MAPA.deScroll(q);
    if (aplica) aplica(pelicula, p);
    g = q * G; f = p * (pantallas - 1);
    estado.f = f; estado.g = g;
    if (queda()) { if (!igualQueAntes()) pinta(dt, ahora); } else { repinta = true; vacia(); }
    // ¿hay algo que siga moviéndose? Si no, el bucle para hasta el próximo scroll, ratón o imagen que llegue
    const sigue = q !== qDest || (entrada && queda() && (aEntrada < 1 || intro < 1 || Math.abs(vuelta(f) * N1 - iVis) > 0.01 || ahora < ratonHasta));
    estado.activo = sigue;
    if (sigue && !document.hidden) raf = requestAnimationFrame(cuadro); else ultimo = 0;
  }
  function despierta() {
    if (raf || !vivo || document.hidden) return;
    raf = requestAnimationFrame(cuadro);
  }

  // ---- scroll: solo se apunta la posición; la cuenta de f y todo lo demás se hace en el fotograma ----
  const limpiar = [];
  const oye = (quien, que, fn, opc) => { quien.addEventListener(que, fn, opc); limpiar.push(() => quien.removeEventListener(que, fn, opc)); };
  if (pelicula) {
    oye(window, 'scroll', () => { sy = scrollY; despierta(); }, { passive: true });
    const io = new IntersectionObserver((es) => { enPantalla = es[es.length - 1].isIntersecting; if (enPantalla) despierta(); });
    io.observe(pelicula);
    limpiar.push(() => io.disconnect());
    oye(document, 'visibilitychange', despierta);
    if (fino && !prueba) oye(window, 'pointermove', () => { if (enPantalla && pintado && !palido) { ratonHasta = performance.now() + 1500; despierta(); } }, { passive: true });
  }
  let primero = true;                                   // el ResizeObserver avisa una vez al empezar: ese no cuenta
  const ro = new ResizeObserver(() => {
    if (primero) { primero = false; return; }
    if (ajusta()) despierta();
  });
  ro.observe(escenario);
  try {                                                 // el tamaño del lienzo en píxeles físicos, el de verdad (zoom de Windows, DPR no entero)
    const rl = new ResizeObserver((es) => {
      const d = es[0].devicePixelContentBoxSize && es[0].devicePixelContentBoxSize[0];
      if (!d || (d.inlineSize === dpW && d.blockSize === dpH)) return;
      dpW = d.inlineSize; dpH = d.blockSize;
      if (ajusta()) despierta();
    });
    rl.observe(lienzo, { box: 'device-pixel-content-box' });
    limpiar.push(() => rl.disconnect());
  } catch { /* sin esa caja (Safari): se queda el redondeo de ancho × devicePixelRatio */ }
  if (pelicula) ro.observe(pelicula);
  limpiar.push(() => ro.disconnect());
  if (conRuta && document.fonts && document.fonts.ready) {
    // con las fuentes puestas el texto cambia de medida y el punto final de sitio: se vuelve a medir
    document.fonts.ready.then(() => { if (vivo && ajusta()) despierta(); });
  }

  // ---- primer fotograma ----
  mideF();
  q = qDest; g = q * G; f = MAPA.deScroll(q) * (pantallas - 1); estado.f = f; estado.g = g;
  iVis = iAntes = vuelta(f) * N1;
  if (f > 0.02) intro = 1;
  // lotes: lo de la entrada, luego uno de cada 8 de la vuelta y lo del vuelo, y después el resto (cada vez más fino)
  baja(S1[0], true); baja(SOM, true);
  if (intro < 1) for (const fr of S0) baja(fr, true);
  iniciales();
  for (let i = 0; i < N1; i += FIJOS) baja(S1[i], true);
  for (let i = 0; i < N1; i += 8) baja(S1[i]);
  if (conRuta && !palido) pideVuelo();
  for (const paso of [4, 2, 1]) for (let i = 0; i < N1; i += paso) baja(S1[i]);
  despierta();

  return {
    estado,
    parar() {
      vivo = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0; estado.activo = false;
      for (const fn of limpiar) fn();
      for (const w of obreros) w.terminate();
      for (const fr of [...S0, ...S1, ...LIG, ...S3, S2, SOM]) if (fr && fr.bmp) { fr.bmp.close(); fr.bmp = null; }
      if (pelicula && aplica) { pelicula._mkGuia = false; mideF(); aplica(pelicula, MAPA.deScroll(qDest)); }
      rutaLista = false; clases(false); plana(null);
      lienzo.remove(); lienzoPie.remove();
    },
  };
}
