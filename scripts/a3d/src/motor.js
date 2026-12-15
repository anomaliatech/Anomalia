// Motor de la «A» 3D de la portada (paso 2: la escultura en la pantalla de entrada).
// Se compila con `npm run construir --prefix scripts/a3d` a assets/a3d/motor-<huella>.js.
// Lo carga /a3d.js (raíz), solo en la portada, después de `load` y con un contexto WebGL 2 ya creado.
// El recorrido con el scroll (viaje a la derecha, el pie hacia la tercera pantalla) es el paso 3:
// aquí la «A» solo flota en la entrada y se va con ella al bajar.
import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Group, Mesh, Shape, Vector2, ExtrudeGeometry,
  MeshPhysicalMaterial, MeshBasicMaterial, DirectionalLight, PointLight, AmbientLight, HemisphereLight, PMREMGenerator, Color,
  ACESFilmicToneMapping, NeutralToneMapping, NoToneMapping,
} from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// El dibujo exacto de la «A» del logo v3 (_BrandKIT/logos/v3/svg/anomalia-isotipo-pavo.svg, viewBox 0 0 1380 1060):
// el cuerpo y el pie, que es el punto cortado de la firma.
export const A_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1380 1060">'
  + '<polygon id="cuerpo" points="580,30 800,30 1350,1030 1120,1030 690,248.18 480,630 250,630"/>'
  + '<polygon id="pie" points="140,830 370,830 260,1030 30,1030"/></svg>';

// ---- medidas (1 unidad de escena = la altura de la «A» = 1000 unidades del SVG) ----
const CAJA = { ancho: 1380, alto: 1060 };          // viewBox; su centro es el centro del dibujo
const U = 1 / 1000;
const FONDO = 0.2;                                 // profundidad total: 20 % de la altura
const CANTO = 0.022;                               // radio del canto redondeado (bisel curvo)
const FOV = 24;                                    // objetivo largo: la pieza no se deforma
const GIRO = { y: 0.4, x: 0.09 };                  // vista de tres cuartos, ligera (radianes): se ven el canto izquierdo y el de arriba
// túnel de la película (motion.css): cada pantalla avanza 820 px por unidad, con perspectiva de 1100 px
const TUNEL = { paso: 820, perspectiva: 1100 };

// ---- colores: solo los de _BrandKIT/tokens/tokens.json (se leen de marca.css; estos son el respaldo) ----
const TOKENS = { blanco: '#FFFFFF', apoyo: '#EBF3F5', acento: '#0A5468', tinta: '#0C2530', 'acento-claro': '#91B2BB' };
function token(nombre) {
  let v = '';
  try { v = getComputedStyle(document.documentElement).getPropertyValue('--an-' + nombre).trim(); } catch { /* respaldo */ }
  return /^#[0-9a-f]{6}$/i.test(v) ? v : TOKENS[nombre];
}

// ---- las dos versiones del material (?a=prompt enseña la del prompt; por defecto, la fiel al manual) ----
function version(nombre) {
  if (nombre === 'prompt') {
    // Lo que pide el prompt: metal pulido con barniz e iridiscencia, luz clave cian y contra dorada.
    // Estos dos colores de luz NO son de la marca: solo existen en esta versión de muestra.
    return {
      nombre: 'prompt',
      // El prompt no dice el grosor de la película iridiscente: 220 nm la deja entre verde y azul (a 400, el valor de fábrica, tira a lila).
      material: { color: token('acento'), metalness: 0.85, roughness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.1, iridescence: 0.6, iridescenceIOR: 1.5, iridescenceThicknessMinimum: 100, iridescenceThicknessMaximum: 220 },
      tono: ACESFilmicToneMapping, exposicion: 1.25, entorno: 0.75,
      luces: [
        { color: '#4FC3D9', fuerza: 10, pos: [0.5, 1.0, 2.4], cerca: true },    // clave: pavo real hacia cian, de frente
        { color: '#F2B560', fuerza: 3.0, pos: [-2.2, 1.6, -2.0] },             // contra: cálida, dorada, desde atrás
      ],
    };
  }
  // Fiel al manual: pavo real satinado, sobrio. Sin iridiscencia, sin dorado; luces en blanco, apoyo y acento claro.
  return {
    nombre: 'manual',
    // Casi todo el color es difuso (el pavo real del token, sin velo gris); el brillo solo aparece como una línea en los cantos.
    // Sin mapa de entorno (entorno: 0): prepararlo bloqueaba el hilo ~240 ms en un portátil; la luz de ambiente de dos tonos da lo mismo.
    material: { color: token('acento'), metalness: 0.1, roughness: 0.3, specularColor: token('apoyo'), clearcoat: 0, iridescence: 0 },
    tono: NeutralToneMapping, exposicion: 1.0, entorno: 0,
    luces: [
      { color: token('apoyo'), suelo: token('acento-claro'), fuerza: 2.9 },            // ambiente de dos tonos (arriba apoyo, abajo acento claro): ninguna cara se va a negro
      { color: token('blanco'), fuerza: 4.2, pos: [-0.45, 0.8, 0.4] },                 // clave, alta y a la izquierda: aclara el canto izquierdo y el de arriba
      { color: token('apoyo'), fuerza: 2.4, pos: [-0.3, 1.1, 1.9], cerca: true },      // relleno de frente y cercano: deja la cara en el pavo real del token, con una caída muy leve
      { color: token('acento-claro'), fuerza: 1.6, pos: [-2.0, 2.6, -1.6] },           // contra: perfila los cantos de arriba
    ],
  };
}

// ---- geometría: el SVG del logo, extruido. Cuerpo y pie son mallas distintas (el pie viaja solo en el paso 3) ----
// Entre pieza y pieza se cede el hilo: así ninguna tarea del arranque pasa de unos milisegundos.
async function geometrias(segmentosCanto) {
  const piezas = {};
  const pared = FONDO - 2 * CANTO;
  for (const camino of new SVGLoader().parse(A_SVG).paths) {
    const id = camino.userData.node.id;
    const formas = camino.toShapes().map((f) => {
      const pts = f.getPoints().map((p) => new Vector2((p.x - CAJA.ancho / 2) * U, (CAJA.alto / 2 - p.y) * U)); // el SVG baja, la escena sube
      if (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-9) pts.pop();
      return new Shape(pts);
    });
    // bevelOffset = -bevelSize: el canto se come hacia dentro y la silueta de frente es la del SVG, sin engordar
    const g = new ExtrudeGeometry(formas, {
      depth: pared, steps: 1, curveSegments: 1, bevelEnabled: true,
      bevelThickness: CANTO, bevelSize: CANTO, bevelOffset: -CANTO, bevelSegments: segmentosCanto,
    });
    g.translate(0, 0, -pared / 2);
    normalesExactas(g, pared / 2, CANTO);
    g.deleteAttribute('uv');
    piezas[id] = g;
    await pausa();
  }
  return piezas;
}

// Normales calculadas, no promediadas: caras planas de verdad y canto redondo continuo (un cuarto de círculo
// tangente a la cara y a la pared), con arista viva en las esquinas del dibujo. Así el canto coge la luz en una línea limpia.
function normalesExactas(g, mitadPared, canto) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (const grupo of g.groups) {
    const fin = grupo.start + grupo.count;
    for (let i = grupo.start; i < fin; i += 3) {
      if (grupo.materialIndex === 0) {                       // tapas (frente y espalda)
        for (let k = 0; k < 3; k++) n.setXYZ(i + k, 0, 0, p.getZ(i + k) > 0 ? 1 : -1);
        continue;
      }
      // lateral: la normal de la arista del dibujo es la de la cara, proyectada en el plano
      const ax = p.getX(i), ay = p.getY(i), az = p.getZ(i);
      const ux = p.getX(i + 1) - ax, uy = p.getY(i + 1) - ay, uz = p.getZ(i + 1) - az;
      const vx = p.getX(i + 2) - ax, vy = p.getY(i + 2) - ay, vz = p.getZ(i + 2) - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz;
      const largo = Math.hypot(nx, ny) || 1; nx /= largo; ny /= largo;
      for (let k = 0; k < 3; k++) {
        const z = p.getZ(i + k), fuera = Math.abs(z) - mitadPared;
        if (fuera <= 1e-9) { n.setXYZ(i + k, nx, ny, 0); continue; }
        const c = Math.min(1, fuera / canto), s = Math.sqrt(1 - c * c);
        n.setXYZ(i + k, nx * s, ny * s, z > 0 ? c : -c);
      }
    }
  }
  n.needsUpdate = true;
}

const pausa = () => new Promise((r) => setTimeout(r, 0));
const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Arranca la escena.
 * @param {object} o  escenario (.mk-film-stage), pantalla ([data-a3d]), lienzo y gl (contexto WebGL 2 ya creado),
 *                    reducido (movimiento reducido), material ('manual' | 'prompt'), frente (prueba de silueta).
 */
export async function iniciar(o) {
  await pausa();                                       // el módulo acaba de evaluarse: el trabajo empieza en otra tarea
  const { escenario, pantalla, lienzo, gl } = o;
  const raiz = document.documentElement;
  const pelicula = escenario.closest('.mk-film');
  const marcador = pantalla.querySelector('.a3d-entrada');
  const frente = !!o.frente;
  const fijo = !!o.reducido || frente;                 // un solo fotograma, sin bucle
  const poco = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) < 4 || innerWidth < 700;
  const v = version(o.material);
  // depuración (barata): cuántas mallas hay, cuántos fotogramas se han pintado y con qué material
  const estado = { mallas: 0, fotogramas: 0, material: frente ? 'frente' : v.nombre, activo: false, ms: {} };
  let t0 = performance.now();
  const mide = (que) => { const t = performance.now(); estado.ms[que] = Math.round(t - t0); t0 = t; };
  window.__a3d = estado;

  // con movimiento reducido la película se apila (motion.css): el lienzo vive dentro de la pantalla de entrada
  const casa = o.reducido ? pantalla : escenario;
  casa.insertBefore(lienzo, casa.firstChild);

  const pintor = new WebGLRenderer({ canvas: lienzo, context: gl, antialias: true, alpha: true });
  pintor.setClearColor(0x000000, 0);
  pintor.toneMapping = frente ? NoToneMapping : v.tono;
  pintor.toneMappingExposure = v.exposicion;

  const escena = new Scene();
  const grupo = new Group();
  escena.add(grupo);

  await pausa();
  t0 = performance.now();
  const geo = await geometrias(poco ? 3 : 6);
  const material = frente
    ? new MeshBasicMaterial({ color: new Color(token('acento')) })
    : new MeshPhysicalMaterial({ ...v.material, color: new Color(v.material.color) });
  const mallas = {};
  for (const id of ['cuerpo', 'pie']) {
    const m = new Mesh(geo[id], material);
    m.name = id;
    grupo.add(m);
    mallas[id] = m;
  }
  estado.mallas = grupo.children.length;
  mide('geometria');

  const camara = frente ? new OrthographicCamera(-1, 1, 1, -1, 0.1, 20) : new PerspectiveCamera(FOV, 1, 0.1, 50);
  camara.position.set(0, 0, 6);

  // entorno de estudio para los reflejos (solo la versión del prompt: el metal pulido lo necesita)
  function entorno() {
    const pmrem = new PMREMGenerator(pintor);
    const sala = new RoomEnvironment();
    if (escena.environment) escena.environment.dispose();
    escena.environment = pmrem.fromScene(sala, 0.04, 0.1, 100, { size: poco ? 64 : 128 }).texture;
    escena.environmentIntensity = v.entorno;
    pmrem.dispose();
    sala.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); });
  }
  const conEntorno = !frente && v.entorno > 0;
  if (!frente) {
    for (const l of v.luces) {
      const color = new Color(l.color);
      const luz = l.suelo ? new HemisphereLight(color, new Color(l.suelo), l.fuerza) : !l.pos ? new AmbientLight(color, l.fuerza) : l.cerca ? new PointLight(color, l.fuerza, 0, 0) : new DirectionalLight(color, l.fuerza);
      if (l.pos) luz.position.set(...l.pos);
      escena.add(luz);
    }
    await pausa();
    t0 = performance.now();
    if (conEntorno) { entorno(); mide('entorno'); await pausa(); }
  }

  // ---- encuadre: la «A» 3D ocupa exactamente el sitio de la «A» plana (el marcador) ----
  const base = { x: 0, y: 0 };
  function ajusta() {
    const W = casa.clientWidth, H = casa.clientHeight;
    if (!W || !H) return false;
    pintor.setPixelRatio(Math.min(devicePixelRatio || 1, poco ? 1.5 : 2));
    pintor.setSize(W, H, false);
    if (frente) {
      // prueba de silueta: cámara ortográfica ajustada al viewBox, que cabe entero y centrado en el lienzo
      const px = Math.min(W / CAJA.ancho, H / CAJA.alto);
      camara.left = -W / px / 2 * U; camara.right = W / px / 2 * U;
      camara.top = H / px / 2 * U; camara.bottom = -H / px / 2 * U;
      camara.updateProjectionMatrix();
      return true;
    }
    const altoCaja = marcador.offsetHeight || H * 0.5;                    // px de la caja 1380×1060
    const pxPorUnidad = altoCaja / (CAJA.alto * U);
    camara.aspect = W / H;
    // la cara de delante (z = FONDO/2) es la que calca a la plana
    camara.position.z = FONDO / 2 + (H / pxPorUnidad) / (2 * Math.tan(FOV * Math.PI / 360));
    camara.updateProjectionMatrix();
    const cx = marcador.offsetLeft + marcador.offsetWidth / 2 - W / 2;
    const cy = marcador.offsetTop + marcador.offsetHeight / 2 - H / 2;
    base.x = cx / pxPorUnidad; base.y = -cy / pxPorUnidad;
    return true;
  }

  // ---- estado del movimiento ----
  let reloj = 0, intro = fijo ? 1 : 0;
  let rx = 0, ry = 0, mx = 0, my = 0;                  // ratón: valor amortiguado y destino (-1..1)
  let f = 0, opacidad = 1;                             // avance del túnel y opacidad del lienzo
  let enPantalla = true, perdido = false, listo = false, raf = 0, ultimo = 0;

  function coloca(dt) {
    if (frente) return;
    if (!fijo) {
      reloj += dt;
      if (intro < 1) intro = Math.min(1, intro + dt / 1.6);
      const k = 1 - Math.exp(-dt * 3.2);
      rx += (mx - rx) * k; ry += (my - ry) * k;
    }
    const e = suave(intro);                             // de frente (calca a la plana) a tres cuartos
    const vivo = fijo ? 0 : e;
    grupo.rotation.y = GIRO.y * e + vivo * (Math.sin(reloj * 0.62) * 0.075 + rx * 0.16);
    grupo.rotation.x = GIRO.x * e + vivo * (Math.sin(reloj * 0.47 + 1.3) * 0.028 + ry * 0.1);
    grupo.rotation.z = vivo * Math.sin(reloj * 0.38 + 0.6) * 0.008;
    // al bajar, la «A» se acerca como el resto de la pantalla de entrada (mismo túnel)
    grupo.scale.setScalar(TUNEL.perspectiva / (TUNEL.perspectiva - Math.max(0, f) * TUNEL.paso));
    grupo.position.set(
      base.x + vivo * rx * 0.02,
      base.y + vivo * (Math.sin(reloj * 0.9) * 0.014 - ry * 0.014),
      0,
    );
  }

  function pinta(dt) {
    coloca(dt);
    pintor.render(escena, camara);
    estado.fotogramas++;
    if (!listo) { listo = true; raiz.classList.add('a3d-listo'); }   // la «A» plana se funde
  }

  const debe = () => !fijo && !perdido && enPantalla && !document.hidden && opacidad > 0;
  function cuadro(ahora) {
    raf = 0;
    if (!debe()) { estado.activo = false; return; }
    const dt = ultimo ? Math.min((ahora - ultimo) / 1000, 0.05) : 1 / 60;
    ultimo = ahora;
    pinta(dt);
    raf = requestAnimationFrame(cuadro);
  }
  function despierta() {
    if (raf || !debe()) return;
    ultimo = 0; estado.activo = true;
    raf = requestAnimationFrame(cuadro);
  }

  // ---- scroll: en el paso 2 el lienzo se va con la pantalla de entrada. Su rampa acaba un poco antes que la de
  // .mk-zshot (0,15 → 0,5) para que la «A» ya no esté cuando asoma el texto de la pantalla siguiente (desde 0,28) ----
  const pantallas = pelicula ? (parseFloat(pelicula.style.getPropertyValue('--mk-nshots')) || parseFloat(pelicula.dataset.mkShots) || 6) : 6;
  function alDesplazar() {
    if (!enPantalla && opacidad === 0) return;          // lejos de la película no se mide nada
    const r = pelicula.getBoundingClientRect();
    const total = r.height - innerHeight;
    const p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
    f = p * (pantallas - 1);
    const op = Math.min(1, Math.max(0, (0.4 - f) / 0.32));
    if (op !== opacidad) {
      opacidad = op;
      lienzo.style.opacity = op.toFixed(3);
      lienzo.style.visibility = op > 0 ? '' : 'hidden';
    }
    despierta();
  }

  const limpiar = [];
  const oye = (quien, que, fn, opc) => { quien.addEventListener(que, fn, opc); limpiar.push(() => quien.removeEventListener(que, fn, opc)); };

  if (!fijo && pelicula) {
    oye(window, 'scroll', alDesplazar, { passive: true });
    const io = new IntersectionObserver((es) => { enPantalla = es[es.length - 1].isIntersecting; if (enPantalla) alDesplazar(); });
    io.observe(pelicula);
    limpiar.push(() => io.disconnect());
    oye(document, 'visibilitychange', despierta);
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      oye(window, 'pointermove', (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
      oye(raiz, 'pointerleave', () => { mx = 0; my = 0; });
    }
  }
  let primero = true;                                   // el ResizeObserver avisa una vez al empezar: ese no cuenta
  const ro = new ResizeObserver(() => {
    if (primero) { primero = false; return; }
    if (!ajusta()) return;
    if (!raf && listo && opacidad > 0 && !perdido) pinta(0);      // parado (o de un solo fotograma): se repinta al cambiar de tamaño
  });
  limpiar.push(() => ro.disconnect());

  // si el navegador retira el contexto, vuelve la «A» plana; si lo devuelve, se rehace el entorno y se sigue
  oye(lienzo, 'webglcontextlost', (e) => { e.preventDefault(); perdido = true; listo = false; raiz.classList.remove('a3d-listo'); });
  oye(lienzo, 'webglcontextrestored', () => {
    perdido = false;
    if (conEntorno) entorno();
    if (opacidad > 0) pinta(0);
    despierta();
  });

  // ---- primer fotograma: sombreadores compilados sin bloquear, y a pintar ----
  ajusta();
  if (!fijo && pelicula) alDesplazar();
  coloca(0);
  t0 = performance.now();
  try { await pintor.compileAsync(escena, camara); } catch { /* se compilan al pintar */ }
  mide('compilar');
  ro.observe(casa);
  if (fijo) pinta(0);
  else if (opacidad > 0) { pinta(0); despierta(); }
  mide('primero');

  return {
    estado, mallas,
    parar() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; estado.activo = false;
      for (const fn of limpiar) fn();
      raiz.classList.remove('a3d-listo');
      for (const id in geo) geo[id].dispose();
      material.dispose();
      if (escena.environment) escena.environment.dispose();
      pintor.dispose();
      lienzo.remove();
    },
  };
}
