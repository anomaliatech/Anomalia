// Motor de la «A» 3D de la portada (paso 3b: la «A» integrada en la página y el pie como punto final).
// Se compila con `npm run construir --prefix scripts/a3d` a assets/a3d/motor-<huella>.js.
// Lo carga /a3d.js (raíz), solo en la portada, después de `load` y con un contexto WebGL 2 ya creado.
//
// El recorrido (todo es función de f, el avance de la película: subir deshace lo mismo):
//   f 0 → 1   la «A» da una vuelta entera sobre sí misma y viaja de la entrada al sitio de la «A» plana de
//             «Crecer» (.an-a3d); por el camino el pie se separa a lo largo de su pata y vuelve a encajar.
//   f 1       la «A» 3D es la «A» de «Crecer»: va pegada a esa pantalla y se va con ella.
//   f 1 → 2   solo el pie cae, pasa por debajo de la frase de la tercera pantalla y entra desde abajo en su punto final
//             (.z-sello .an-punto): llega plano, del tamaño y el color del punto, y el punto plano le releva.
// Alrededor de la «A», dentro del mismo lienzo: el eco (la «A» grande y plana en el color de apoyo, detrás), las líneas
// de construcción (prolongan los cantos de las patas) y dos o tres pies pequeños que flotan. Cada cosa se apaga con un
// parámetro (?eco=no, ?pies=no, ?lineas=no). Versiones: lisa (por defecto), con luz (?a=luz) y la del prompt (?a=prompt).
// No hay ScrollTrigger ni otro motor de scroll: f sale de la misma cuenta que hace motion.js para la película,
// así el lienzo y el CSS van siempre a la par.
import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Group, Mesh, Shape, Vector2, Vector3, Quaternion, Euler, ExtrudeGeometry,
  ShapeGeometry, PlaneGeometry, ShaderMaterial, MeshPhysicalMaterial, MeshBasicMaterial, DirectionalLight, PointLight, AmbientLight, HemisphereLight, PMREMGenerator, Color,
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
// el pie (el punto cortado): su centro y su caja en la escena, y la dirección de su pata (la del corte), hacia abajo
const PIE = { x: (200 - CAJA.ancho / 2) * U, y: (CAJA.alto / 2 - 930) * U, ancho: 340 * U, alto: 200 * U };
const PATA = { x: -110 / Math.hypot(110, 200), y: -200 / Math.hypot(110, 200) };

// ---- la película (copia de motion.css, .mk-tunnel y .mk-zshot: si cambia allí, cambia aquí) ----
// Cada pantalla va a translateZ((f − zi) · 820 px) con perspectiva de 1100 px y origen en (50 %, 46 %);
// la perspectiva y el origen se leen del CSS al medir, el paso no se puede leer y va aquí.
const TUNEL = { paso: 820, perspectiva: 1100, origen: [0.5, 0.46] };
const lim = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
// opacidad de una pantalla a distancia d = f − zi de su foco (la misma fórmula de .mk-zshot)
const opacidadPantalla = (d) => Math.min(lim((d + 0.72) / 0.42), lim((0.5 - d) / 0.35));

// ---- el recorrido, en unidades de f ----
const RUTA = {
  atraque: 0.7,          // desde aquí el cuerpo va pegado a la «A» plana de «Crecer» (cuando esa pantalla ya se ve entera)
  suaveGiro: 0.08,       // constante de tiempo (s) del único suavizado: el del giro. La posición no se suaviza nunca.
  separa: { fin: 0.9, largo: 0.105, fondo: 0.06, giro: 0.5 },   // campana del pie: 0 en f 0, máximo en 0,45, 0 en 0,9
  palido: [0.12, 0.5],   // en pantallas estrechas la «A» de «Crecer» va de fondo, en el color de apoyo: tramo en que se aclara
  llega: 1.9,            // el pie queda encajado en el punto final; de ahí a 2 viaja con él
  aterriza: 2,           // relevo: se enciende el punto plano y se apaga el pie 3D
  lineas: [0.7, 1],      // las líneas de construcción crecen al atracar
  pies: [1, 1.08],       // los pies pequeños se van antes de que el pie de verdad empiece a caer
};

// ---- lo de alrededor ----
// El eco: la «A» plana y grande, detrás (mismas cifras que .an-eco en la portada: el respaldo sin 3D calca esto)
const ECO = { escala: 1.45, dx: 0.12, dy: -0.04, raton: 5 / 12 };
// Las líneas de construcción: cantos del dibujo que se prolongan (puntos del SVG). `dos`: hacia los dos lados.
const LINEAS = [
  { a: [580, 30], b: [250, 630], dos: true },      // canto exterior de la pata izquierda
  { a: [800, 30], b: [1350, 1030], dos: true },    // canto exterior de la pata derecha
  { a: [480, 630], b: [260, 1030], dos: false },   // el corte: el canto interior de la pata izquierda, que es también el del pie
];
const MARGEN_TEXTO = 16;                            // px que las líneas dejan alrededor de los textos pequeños de «Crecer»
// Los pies pequeños: sitio respecto al centro de la «A» (en alturas de la «A»), tamaño, pose, giro lento y su paralaje
// (con el ratón y con el scroll). Todos del lado contrario al texto, o por encima.
const PIES = [
  { x: 0.63, y: 0.4, z: -0.22, s: 0.22, giro: [0.35, -0.7, 0.18], vel: 0.21, fase: 0.4, raton: 0.018, sube: 0.1 },
  { x: 0.76, y: -0.36, z: 0.18, s: 0.15, giro: [-0.3, 0.9, -0.25], vel: -0.16, fase: 2.1, raton: 0.045, sube: -0.08 },
  { x: -0.3, y: 0.61, z: -0.1, s: 0.16, giro: [0.5, 0.4, 0.5], vel: 0.27, fase: 4.0, raton: 0.022, sube: 0.16 },
];
// La sombra de contacto de la versión con luz: la silueta en tinta, desplazada abajo a la derecha y repartida en varias
// pasadas muy tenues alrededor (así el borde sale suave). Entre todas no pasan de 0,14 de opacidad.
const SOMBRA = { dx: 0.028, dy: 0.042, radio: 0.03, paso: 0.017,
  toques: [[0, 0], [0.45, 0.1], [-0.3, 0.36], [-0.12, -0.44], [1, 0], [0.31, 0.95], [-0.81, 0.59], [-0.81, -0.59], [0.31, -0.95]].slice(0, 8) };

// ---- colores: solo los de _BrandKIT/tokens/tokens.json (se leen de marca.css; estos son el respaldo) ----
const TOKENS = { blanco: '#FFFFFF', apoyo: '#EBF3F5', 'apoyo-fuerte': '#D0E0E4', linea: '#E2E5E6', acento: '#0A5468', 'acento-oscuro': '#0B4152', 'acento-claro': '#91B2BB', tinta: '#0C2530' };
function token(nombre) {
  let v = '';
  try { v = getComputedStyle(document.documentElement).getPropertyValue('--an-' + nombre).trim(); } catch { /* respaldo */ }
  return /^#[0-9a-f]{6}$/i.test(v) ? v : TOKENS[nombre];
}

// ---- la versión lisa: sin luz. Cada cara lleva un color de la marca según hacia dónde mira en el dibujo (no según la
// cámara: la «A» gira entera y cada cara conserva su color): tapas, paredes y lo que mira hacia arriba. En el canto
// redondo el corte entre tapa y pared es una línea nítida (un píxel de transición, sin degradado). ----
const LISO_V = 'centroid varying vec3 vN;void main(){vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
const LISO_F = `uniform vec3 cFrente;uniform vec3 cPared;uniform vec3 cArriba;uniform float opacity;centroid varying vec3 vN;
void main(){
  vec3 n=normalize(vN);
  float z=abs(n.z);
  float az=fwidth(z)*0.7+1e-5;
  float tapa=smoothstep(0.62-az,0.62+az,z);
  float p=n.y/max(length(n.xy),1e-4);
  float ap=fwidth(p)*0.7+1e-5;
  float arriba=smoothstep(0.75-ap,0.75+ap,p);
  gl_FragColor=vec4(mix(mix(cPared,cArriba,arriba),cFrente,tapa),opacity);
  #include <colorspace_fragment>
}`;

// ---- las versiones del material: lisa (por defecto), con luz (?a=luz, el material del manual) y la del prompt ----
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
  // Lisa: ilustración con volumen en tres colores de la marca. Sin luces, sin brillos y sin tono de película.
  if (nombre !== 'luz') return { nombre: 'liso', liso: true, material: { color: token('acento') }, tono: NoToneMapping, exposicion: 1, entorno: 0, luces: [] };
  // Con luz, fiel al manual: pavo real satinado, sobrio. Sin iridiscencia, sin dorado; luces en blanco, apoyo y acento claro.
  // `tope`: ningún punto sale más claro que el acento claro ni más oscuro que el acento oscuro (los colores de la página).
  // `sombra`: sombra de contacto sobre la página.
  return {
    nombre: 'luz', tope: true, sombra: true,
    // Casi todo el color es difuso (el pavo real del token, sin velo gris); el brillo solo aparece como una línea en los cantos.
    // Sin mapa de entorno (entorno: 0): prepararlo bloqueaba el hilo ~240 ms en un portátil; la luz de ambiente de dos tonos da lo mismo.
    material: { color: token('acento'), metalness: 0.1, roughness: 0.3, specularColor: token('apoyo'), clearcoat: 0, iridescence: 0 },
    tono: NeutralToneMapping, exposicion: 1.0, entorno: 0,
    // En pantallas estrechas la «A» de «Crecer» va de fondo, debajo del texto, en el color de apoyo. Ahí casi todo su
    // color es propio («emision», parte del color de apoyo que no depende de la luz) y la luz («palida» en cada foco) solo
    // insinúa el relieve: así la cara más oscura sigue dando 4,5:1 con el texto gris que lleva encima.
    emision: 0.83,
    luces: [
      { color: token('apoyo'), suelo: token('acento-claro'), fuerza: 2.9, palida: { fuerza: 0.5, color: token('blanco'), suelo: token('blanco') } },   // ambiente de dos tonos (arriba apoyo, abajo acento claro): ninguna cara se va a negro
      { color: token('blanco'), fuerza: 4.2, pos: [-0.45, 0.8, 0.4], palida: { fuerza: 0.8 } },                 // clave, alta y a la izquierda: aclara el canto izquierdo y el de arriba
      { color: token('apoyo'), fuerza: 2.4, pos: [-0.3, 1.1, 1.9], cerca: true, palida: { fuerza: 0 } },        // relleno de frente y cercano: deja la cara en el pavo real del token, con una caída muy leve
      { color: token('acento-claro'), fuerza: 1.6, pos: [-2.0, 2.6, -1.6], palida: { fuerza: 0 } },             // contra: perfila los cantos de arriba
    ],
  };
}

// ---- geometría: el SVG del logo, extruido. Cuerpo y pie son mallas distintas; el pie va centrado en su propio
// centro (gira sobre sí mismo cuando cae) y se coloca en su sitio de la «A» con PIE ----
// Entre pieza y pieza se cede el hilo: así ninguna tarea del arranque pasa de unos milisegundos.
async function geometrias(segmentosCanto) {
  const piezas = {}, todas = [];
  const pared = FONDO - 2 * CANTO;
  for (const camino of new SVGLoader().parse(A_SVG).paths) {
    const id = camino.userData.node.id;
    const formas = camino.toShapes().map((f) => {
      const pts = f.getPoints().map((p) => new Vector2((p.x - CAJA.ancho / 2) * U, (CAJA.alto / 2 - p.y) * U)); // el SVG baja, la escena sube
      if (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-9) pts.pop();
      return new Shape(pts);
    });
    todas.push(...formas);
    // bevelOffset = -bevelSize: el canto se come hacia dentro y la silueta de frente es la del SVG, sin engordar
    const g = new ExtrudeGeometry(formas, {
      depth: pared, steps: 1, curveSegments: 1, bevelEnabled: true,
      bevelThickness: CANTO, bevelSize: CANTO, bevelOffset: -CANTO, bevelSegments: segmentosCanto,
    });
    g.translate(id === 'pie' ? -PIE.x : 0, id === 'pie' ? -PIE.y : 0, -pared / 2);
    normalesExactas(g, pared / 2, CANTO);
    g.deleteAttribute('uv');
    piezas[id] = g;
    await pausa();
  }
  piezas.eco = new ShapeGeometry(todas);               // el dibujo entero, plano: el eco
  piezas.eco.deleteAttribute('uv'); piezas.eco.deleteAttribute('normal');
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
// curvas: todas empiezan y acaban despacio. suave5 además no tiene tirón en los extremos (empalma sin que se note).
const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const suave5 = (t) => t * t * t * (t * (6 * t - 15) + 10);
// el giro con el scroll: una vuelta entera entre f = 0 y f = 1, con curva de seno (responde desde el primer gesto)
const giroScroll = (f) => Math.PI * (1 - Math.cos(Math.PI * lim(f)));
// la campana de la separación del pie
const campana = (f) => Math.sin(Math.PI * lim(f / RUTA.separa.fin)) ** 2;

/**
 * Arranca la escena.
 * @param {object} o  escenario (.mk-film-stage), pantalla ([data-a3d]), lienzo y gl (contexto WebGL 2 ya creado),
 *                    reducido (movimiento reducido), material ('liso' | 'luz' | 'prompt'), frente (prueba de silueta),
 *                    prueba (sin vaivén ni ratón: las medidas salen iguales cada vez),
 *                    eco, pies, lineas (false apaga cada cosa de alrededor).
 */
export async function iniciar(o) {
  await pausa();                                       // el módulo acaba de evaluarse: el trabajo empieza en otra tarea
  const { escenario, pantalla, lienzo, gl } = o;
  const raiz = document.documentElement;
  const pelicula = escenario.closest('.mk-film');
  const marcador = pantalla.querySelector('.a3d-entrada');
  const planaA = escenario.querySelector('.an-a3d');   // la «A» plana de «Crecer»: el sitio al que viaja la 3D
  const punto = escenario.querySelector('.z-sello .an-punto');   // el punto final de la frase de la tercera pantalla: donde aterriza el pie
  // los textos pequeños de «Crecer» por detrás de los que no pasa ninguna línea
  const textos = ['.hx-try', '.hx-meta', '.hx-tel'].map((q) => escenario.querySelector('.hx ' + q)).filter(Boolean);
  const frente = !!o.frente, prueba = !!o.prueba;
  const fijo = !!o.reducido || frente;                 // un solo fotograma, sin bucle
  const conPeli = !fijo && !!pelicula;
  const conRuta = conPeli && !!(planaA && punto);     // sin la «A» de «Crecer» o sin el punto final, la «A» solo se va con la entrada
  const poco = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) < 4 || innerWidth < 700;
  const v = version(o.material);
  // lo de alrededor: nada en la prueba de silueta ni con movimiento reducido (allí quedan las piezas planas de la página)
  const extras = !frente && !fijo;
  const conEco = extras && o.eco !== false, conPies = extras && o.pies !== false;
  const conLineas = extras && conRuta && o.lineas !== false, conSombra = extras && !!v.sombra;
  // depuración (barata): mallas, fotogramas pintados, material y, del recorrido, lo que el motor usó en el último fotograma
  const estado = {
    mallas: 0, fotogramas: 0, material: frente ? 'frente' : v.nombre, activo: false, ms: {}, prueba, ruta: conRuta,
    f: 0, giroActual: 0, viaje: false,
    alrededor: { eco: conEco, pies: conPies, lineas: conLineas, sombra: conSombra },
    eco: [0, 0, 0, 0], ecoOpacidad: 0,                                // caja del eco (px del lienzo)
    lineas: LINEAS.map(() => [0, 0, 0, 0]),                           // cada línea: x0, y0, x1, y1 (px del lienzo; todo 0 si no se ve)
    pies: PIES.map(() => [0, 0, 0, 0]), piesOpacidad: 0,              // caja de cada pie pequeño
    punto: [0, 0, 0, 0],                                              // caja del punto final, tal como lo deja la película en este f
    cuerpo: { caja: [0, 0, 0, 0], opacidad: 1, palido: 0 },          // caja (px del lienzo) de la «A» y su opacidad
    pie: { x: 0, y: 0, z: 0, d: 0, vuela: false, caja: [0, 0, 0, 0] }, // separación del pie (en alturas de la «A») y su caja al caer
    giro: (f) => GIRO.y + giroScroll(f),                              // el giro que le toca a cada f (sin vaivén ni suavizado)
    separacion: (f) => campana(f) * Math.hypot(RUTA.separa.largo, RUTA.separa.fondo),
  };
  let t0 = performance.now();
  const mide = (que) => { const t = performance.now(); estado.ms[que] = Math.round(t - t0); t0 = t; };
  window.__a3d = estado;

  // con movimiento reducido la película se apila (motion.css): el lienzo vive dentro de la pantalla de entrada
  const casa = o.reducido ? pantalla : escenario;
  casa.insertBefore(lienzo, casa.firstChild);

  const pintor = new WebGLRenderer({ canvas: lienzo, context: gl, antialias: true, alpha: true });
  pintor.setClearColor(0x000000, 0);
  pintor.autoClear = false;                            // cada fotograma se limpia a mano: el cuerpo y el pie van en pasadas distintas
  pintor.toneMapping = frente ? NoToneMapping : v.tono;
  pintor.toneMappingExposure = v.exposicion;

  const escena = new Scene();
  const grupo = new Group();                           // el cuerpo: gira sobre el centro del dibujo
  const pieG = new Group();                            // el pie: lo coloca el motor (unido a la «A» o cayendo)
  escena.add(grupo, pieG);

  await pausa();
  t0 = performance.now();
  const geo = await geometrias(poco ? 3 : 6);
  // Cuerpo y pie con material propio (el cuerpo se funde con su pantalla; en pantallas estrechas cambian de color por separado).
  // Los dos son «transparentes» para compartir sombreador; a opacidad 1 pintan igual que uno opaco.
  const colorBase = new Color(v.material.color), colorDestino = colorBase.clone();
  const EMISION = frente ? 0 : v.emision || 0;         // parte del color de apoyo que la pieza lleva de suyo cuando va de fondo
  // Los tres colores de la pieza: [en su color, de fondo en pantallas estrechas]. De fondo, las paredes van en el color de
  // línea (da 4,7:1 con el texto gris que lleva encima; el apoyo fuerte se queda en 4,4) y lo que mira arriba, en blanco.
  // En la versión lisa son los colores de cada cara; en la de luz, el suelo y el techo de lo que la luz puede dar.
  const PAL = {
    frente: [colorBase, colorDestino],
    pared: [new Color(token('acento-oscuro')), new Color(token('linea'))],
    arriba: [new Color(token('acento-claro')), new Color(token('blanco'))],
  };
  const topes = { uSuelo: { value: PAL.pared[0].clone() }, uTope: { value: PAL.arriba[0].clone() } };
  function topar(sh) {
    sh.uniforms.uSuelo = topes.uSuelo; sh.uniforms.uTope = topes.uTope;
    sh.fragmentShader = 'uniform vec3 uSuelo;uniform vec3 uTope;\n' + sh.fragmentShader.replace('#include <colorspace_fragment>',
      'gl_FragColor.rgb=clamp(gl_FragColor.rgb,uSuelo,uTope);\n#include <colorspace_fragment>');
  }
  const material = () => {
    if (frente) return new MeshBasicMaterial({ color: new Color(token('acento')) });
    if (v.liso) {
      return new ShaderMaterial({
        uniforms: { cFrente: { value: new Color() }, cPared: { value: new Color() }, cArriba: { value: new Color() }, opacity: { value: 1 } },
        vertexShader: LISO_V, fragmentShader: LISO_F, transparent: true, toneMapped: false,
      });
    }
    const m = new MeshPhysicalMaterial({ ...v.material, color: new Color(v.material.color), transparent: true });
    if (v.tope) m.onBeforeCompile = topar;
    return m;
  };
  // el color de una pieza: m = 0 en su color, m = 1 de fondo (pantallas estrechas); op, su opacidad
  function tinte(mat, m, op) {
    if (frente) return;
    if (v.liso) {
      const u = mat.uniforms;
      u.cFrente.value.copy(PAL.frente[0]).lerp(PAL.frente[1], m);
      u.cPared.value.copy(PAL.pared[0]).lerp(PAL.pared[1], m);
      u.cArriba.value.copy(PAL.arriba[0]).lerp(PAL.arriba[1], m);
      u.opacity.value = op;
      return;
    }
    mat.color.copy(colorBase).lerp(colorDestino, m);
    if (EMISION) mat.emissive.copy(colorDestino).multiplyScalar(m * EMISION);
    mat.opacity = op;
  }
  const matCuerpo = material(), matPie = material();
  // el pie liso, en el color exacto del token y sin luz: se funde encima del pie al aterrizar, para que el relevo con el punto plano no se note
  const matLiso = frente ? null : new MeshBasicMaterial({ color: new Color(token('acento')), transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });
  const mallas = { cuerpo: new Mesh(geo.cuerpo, matCuerpo), pie: new Mesh(geo.pie, matPie) };
  mallas.cuerpo.name = 'cuerpo'; mallas.pie.name = 'pie';
  grupo.add(mallas.cuerpo);
  pieG.add(mallas.pie);
  pieG.position.set(PIE.x, PIE.y, 0);
  const liso = matLiso ? new Mesh(geo.pie, matLiso) : null;
  if (liso) { liso.renderOrder = 1; pieG.add(liso); }
  // los pies pequeños: el mismo pie del logo, en el material de la versión, cada uno con el suyo (se funden por separado)
  const sat = new Group();
  sat.visible = false;
  escena.add(sat);
  const pies = conPies ? PIES.map((d) => { const m = new Mesh(geo.pie, material()); m.scale.setScalar(d.s); sat.add(m); return m; }) : [];
  // lo plano, que va detrás y se pinta antes, sin profundidad y en px del lienzo: el eco y las líneas de construcción
  const plano = new Scene(), camPx = new OrthographicCamera(0, 1, 0, -1, 0, 2);
  camPx.position.z = 1;
  const basico = (nombre) => new MeshBasicMaterial({ color: new Color(token(nombre)), transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const ecoM = conEco ? new Mesh(geo.eco, basico('apoyo')) : null;
  if (ecoM) { ecoM.visible = false; plano.add(ecoM); }
  const matLinea = conLineas ? basico('apoyo-fuerte') : null, geoLinea = conLineas ? new PlaneGeometry(1, 1) : null;
  const lineasM = conLineas ? LINEAS.map(() => { const m = new Mesh(geoLinea, matLinea); m.renderOrder = 1; m.visible = false; plano.add(m); return m; }) : [];
  const matSombra = conSombra ? new MeshBasicMaterial({ color: new Color(token('tinta')), transparent: true, opacity: SOMBRA.paso, toneMapped: false }) : null;
  estado.mallas = 2;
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
  const luces = [];
  if (!frente) {
    for (const l of v.luces) {
      const color = new Color(l.color);
      const luz = l.suelo ? new HemisphereLight(color, new Color(l.suelo), l.fuerza) : !l.pos ? new AmbientLight(color, l.fuerza) : l.cerca ? new PointLight(color, l.fuerza, 0, 0) : new DirectionalLight(color, l.fuerza);
      if (l.pos) luz.position.set(...l.pos);
      escena.add(luz);
      const p = l.palida || {};
      luces.push({ luz, fuerza: l.fuerza, fuerzaP: p.fuerza == null ? l.fuerza : p.fuerza, color: color.clone(), colorP: p.color ? new Color(p.color) : null,
        suelo: l.suelo ? new Color(l.suelo) : null, sueloP: p.suelo ? new Color(p.suelo) : null });
    }
    await pausa();
    t0 = performance.now();
    if (conEntorno) { entorno(); mide('entorno'); await pausa(); }
  }
  // En el color de apoyo (la «A» de fondo de las pantallas estrechas) la luz baja: así la pieza no se quema a blanco
  // ni oscurece el texto que lleva encima. m = 0 la luz de siempre; m = 1 la del color de apoyo.
  let luzPuesta = -1;
  function luz(m) {
    if (m === luzPuesta) return;
    luzPuesta = m;
    if (v.tope) { topes.uSuelo.value.copy(PAL.pared[0]).lerp(PAL.pared[1], m); topes.uTope.value.copy(PAL.arriba[0]).lerp(PAL.arriba[1], m); }
    for (const l of luces) {
      l.luz.intensity = l.fuerza + (l.fuerzaP - l.fuerza) * m;
      if (l.colorP) l.luz.color.copy(l.color).lerp(l.colorP, m);
      if (l.sueloP) l.luz.groundColor.copy(l.suelo).lerp(l.sueloP, m);
    }
  }

  // ---- medidas: todo lo que el motor necesita del documento se lee aquí (al arrancar, al cambiar de tamaño y al
  // llegar las fuentes), nunca dentro de un fotograma ----
  let W = 0, H = 0;                                    // el lienzo, en px de CSS
  let K = 1, D = 6, P00 = 1, P11 = 1;                  // cámara: px por unidad a distancia 1, distancia al centro, y su proyección sin tocar
  const E = { cx: 0, cy: 0, w: 1, h: 1 };              // la «A» de la entrada (su caja 1380×1060)
  const cA = { cx: 0, cy: 0, w: 1, h: 1 };             // .an-a3d, sin la escala del túnel
  const cS = { cx: 0, cy: 0, w: 1, h: 1 };             // el punto final (.an-punto de la tercera pantalla), sin la escala del túnel
  const cTxt = textos.map(() => ({ cx: 0, cy: 0, w: 0, h: 0 }));   // los textos pequeños de «Crecer», sin la escala del túnel
  const tunel = { p: TUNEL.perspectiva, ox: 0, oy: 0 };
  let zA = 1, zS = 2, conRaton = false;
  let palido = false;                                  // ¿la «A» de «Crecer» va en otro color (el de apoyo) en este ancho?
  let peliY = 0, peliAlto = 0, vh = innerHeight, sy = 0;
  const pantallas = pelicula ? (parseFloat(pelicula.style.getPropertyValue('--mk-nshots')) || parseFloat(pelicula.dataset.mkShots) || 6) : 6;
  const zi = (el, d) => { const z = el.closest('.mk-zshot'); const n = z ? parseFloat(z.style.getPropertyValue('--zi')) : NaN; return isFinite(n) ? n : d; };

  // la caja de maquetación de un elemento dentro del lienzo: sin las transformaciones de la película, con su `translate`
  function cajaDe(el, c) {
    let x = 0, y = 0;
    for (let n = el; n && n !== casa; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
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
    W = casa.clientWidth; H = casa.clientHeight;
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
    camPx.right = W; camPx.bottom = -H; camPx.updateProjectionMatrix();
    cajaDe(marcador, E);
    if (!E.h) { E.h = H * 0.5; E.w = E.h * CAJA.ancho / CAJA.alto; E.cx = W / 2; E.cy = H / 2; }
    // La cámara no se mueve nunca: la «A» está siempre en el eje (así la luz y la perspectiva son las mismas en toda
    // la película) y se lleva a su sitio de la pantalla desplazando y ampliando la proyección (lente()).
    // Con ampliación 1, la cara de delante (z = FONDO/2) calca la caja de la entrada.
    K = H / (2 * Math.tan(FOV * Math.PI / 360));
    D = FONDO / 2 + K / (E.h / (CAJA.alto * U));
    camara.aspect = W / H;
    camara.position.z = D;
    camara.updateProjectionMatrix();
    P00 = camara.projectionMatrix.elements[0]; P11 = camara.projectionMatrix.elements[5];
    encaje();
    if (conPeli) {
      const ce = getComputedStyle(escenario);
      const po = ce.perspectiveOrigin.split(' ').map(parseFloat);
      tunel.p = parseFloat(ce.perspective) || TUNEL.perspectiva;
      tunel.ox = isFinite(po[0]) ? po[0] : W * TUNEL.origen[0];
      tunel.oy = isFinite(po[1]) ? po[1] : H * TUNEL.origen[1];
      const r = pelicula.getBoundingClientRect();
      peliY = r.top + scrollY; peliAlto = r.height;
      vh = innerHeight; sy = scrollY;
    }
    if (conRuta) {
      cajaDe(planaA, cA); cajaDe(punto, cS);
      zA = zi(planaA, 1); zS = zi(punto, 2);
      for (let i = 0; i < textos.length; i++) cajaDe(textos[i], cTxt[i]);
      const ca = getComputedStyle(planaA);
      conRaton = ca.transform !== 'none';              // en pantallas anchas la «A» plana sigue al ratón con --mx/--my
      colorDestino.setStyle(ca.backgroundColor);
      palido = colorDestino.getHex() !== new Color(token('acento')).getHex();
      if (!palido) colorDestino.copy(colorBase);
    }
    return true;
  }
  // En reposo la «A» va a tres cuartos y con perspectiva: lo que se pinta no cae centrado en su caja (el lado que se
  // aleja encoge y sube, el pie se acerca y baja). Aquí se mide ese descentre, en alturas de caja, proyectando la pieza
  // en su pose de reposo; al atracar en «Crecer» se corrige, para que la silueta pintada quede centrada en la «A» plana.
  const fuera = { x: 0, y: 0 };
  function encaje() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    q2.setFromEuler(eul.set(GIRO.x, GIRO.y, 0));
    for (const [g, ox, oy] of [[geo.cuerpo, 0, 0], [geo.pie, PIE.x, PIE.y]]) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v3.set(p.getX(i) + ox, p.getY(i) + oy, p.getZ(i)).applyQuaternion(q2);
        const k = K / (D - v3.z), x = v3.x * k, y = -v3.y * k;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    fuera.x = (x0 + x1) / 2 / E.h; fuera.y = (y0 + y1) / 2 / E.h;
  }
  const pxEn = (z, zoom) => zoom * K / (D - z);       // px de pantalla por unidad de escena, a profundidad z
  // una caja de la pantalla zi, tal como la deja el túnel en el avance f (dx, dy: desplazamiento propio, en px)
  function proyecta(c, z, f, dx, dy, a) {
    const s = tunel.p / Math.max(tunel.p - (f - z) * TUNEL.paso, 1);
    a.cx = tunel.ox + (c.cx + dx - tunel.ox) * s; a.cy = tunel.oy + (c.cy + dy - tunel.oy) * s;
    a.w = c.w * s; a.h = c.h * s;
  }
  // el eje de la cámara cae en (cx, cy) px del lienzo, con esa ampliación
  function lente(cx, cy, zoom) {
    const e = camara.projectionMatrix.elements;
    e[0] = P00 * zoom; e[5] = P11 * zoom;
    e[8] = 1 - 2 * cx / W; e[9] = 2 * cy / H - 1;
    camara.projectionMatrixInverse.copy(camara.projectionMatrix).invert();
  }

  // ---- estado del movimiento ----
  let reloj = 0, intro = fijo || prueba ? 1 : 0;
  let rx = 0, ry = 0, mx = 0, my = 0;                  // ratón: valor amortiguado y destino (-1..1)
  let f = 0, fGiro = 0;                                // avance de la película, y el mismo avance suavizado (solo para el giro)
  let enPantalla = true, perdido = false, listo = false, pintado = false, oculto = false, raf = 0, ultimo = 0;
  const caja = { cx: 0, cy: 0, w: 1, h: 1 }, cP = { cx: 0, cy: 0, w: 1, h: 1 }, cT = { cx: 0, cy: 0, w: 1, h: 1 }, cR = { cx: 0, cy: 0, w: 1, h: 1 };
  const pase = { cuerpo: { op: 1, cx: 0, cy: 0, zoom: 1, m: 0 }, pie: { ver: true, aparte: false, cx: 0, cy: 0, zoom: 1, liso: 0, m: 0, sombra: 0 }, pies: 0 };
  const cQ = { cx: 0, cy: 0, w: 0, h: 0 }, pts = [0, 0, 0, 0], cajasTxt = textos.map(() => [1, 1, 0, 0]);
  let ratonX = 0, ratonY = 0;                          // lo que el ratón desplaza la «A» plana de «Crecer» (px)
  const v3 = new Vector3(), q2 = new Quaternion(), eul = new Euler(), ejePata = new Vector3(PATA.x, PATA.y, 0);
  const SIN_RUTA = 0.4;                                // sin recorrido, la «A» se funde antes de que asome la pantalla siguiente
  // El pie acaba de frente (giro 0) tras una vuelta entera hacia el otro lado: así, a media vuelta enseña el canto que mira
  // a la luz (el de arriba a la izquierda) y no el de abajo, que queda en sombra.
  const VUELTA = 0;

  function mideF() {
    if (!conPeli) return;
    const total = peliAlto - vh;
    f = total > 0 ? lim((sy - peliY) / total) * (pantallas - 1) : 0;
    estado.f = f;
  }

  function coloca(dt) {
    if (frente) return;
    if (!fijo && !prueba) {
      reloj += dt;
      if (intro < 1) intro = Math.min(1, intro + dt / 1.6);
      const k = 1 - Math.exp(-dt * 3.2);
      rx += (mx - rx) * k; ry += (my - ry) * k;
    }
    if (dt > 0) fGiro += (f - fGiro) * (1 - Math.exp(-dt / RUTA.suaveGiro));
    if (Math.abs(f - fGiro) < 1e-5) fGiro = f;
    const e = suave(intro);                             // de frente (calca a la plana) a tres cuartos
    const vivo = fijo || prueba ? 0 : e;
    const w = conRuta ? suave5(lim(f / RUTA.atraque)) : 0;   // 0 en la entrada → 1 pegada a la «A» de «Crecer»
    const amp = vivo * (1 - 0.5 * w);                   // el vaivén, a la mitad cuando va pegada
    const libre = vivo * (1 - w);                       // lo que solo vale en la entrada (allí no hay nada que calcar)
    grupo.rotation.set(
      GIRO.x * e + amp * (Math.sin(reloj * 0.47 + 1.3) * 0.028 + ry * 0.1),
      GIRO.y * e + giroScroll(fGiro) + amp * (Math.sin(reloj * 0.62) * 0.075 + rx * 0.16),
      amp * Math.sin(reloj * 0.38 + 0.6) * 0.008,
    );
    estado.giroActual = grupo.rotation.y;

    // --- el cuerpo: de la caja de la entrada a la de la «A» plana, tal como la mueve el túnel en este f ---
    const c = pase.cuerpo;
    if (conRuta) {
      ratonX = conRaton ? (parseFloat(escenario.style.getPropertyValue('--mx')) || 0) * -12 : 0;
      ratonY = conRaton ? (parseFloat(escenario.style.getPropertyValue('--my')) || 0) * -9 : 0;
      proyecta(cA, zA, f, ratonX, ratonY, cP);
      caja.cx = E.cx + (cP.cx - E.cx) * w; caja.cy = E.cy + (cP.cy - E.cy) * w;
      caja.w = E.w + (cP.w - E.w) * w; caja.h = E.h + (cP.h - E.h) * w;
      c.op = f <= zA ? 1 : opacidadPantalla(f - zA);     // desde «Crecer», se va con su pantalla
      c.m = palido ? suave5(lim((f - RUTA.palido[0]) / (RUTA.palido[1] - RUTA.palido[0]))) : 0;
    } else if (conPeli) { proyecta(E, 0, f, 0, 0, caja); c.op = lim((SIN_RUTA - f) / 0.32); c.m = 0; }   // como en el paso 2: se va con la entrada
    else { caja.cx = E.cx; caja.cy = E.cy; caja.w = E.w; caja.h = E.h; c.op = 1; c.m = 0; }
    c.zoom = caja.h / E.h;
    const px = pxEn(FONDO / 2, c.zoom);
    c.cx = caja.cx - w * fuera.x * caja.h + libre * rx * 0.02 * px;
    c.cy = caja.cy - w * fuera.y * caja.h - (amp * Math.sin(reloj * 0.9) * 0.014 - libre * ry * 0.014) * px;
    tinte(matCuerpo, c.m, c.op);
    const ec = estado.cuerpo;
    ec.caja[0] = caja.cx - caja.w / 2; ec.caja[1] = caja.cy - caja.h / 2; ec.caja[2] = caja.w; ec.caja[3] = caja.h;
    ec.opacidad = c.op; ec.palido = c.m;
    alrededor(e, w, vivo);

    // --- el pie ---
    const p = pase.pie, ep = estado.pie, q = grupo.quaternion;
    if (!conRuta || f <= 1) {
      // unido a la «A»: se separa a lo largo de su pata (y un poco hacia delante), girando sobre ella, y vuelve
      const b = conRuta ? campana(f) : 0;
      const s = RUTA.separa;
      ep.x = PATA.x * s.largo * b; ep.y = PATA.y * s.largo * b; ep.z = s.fondo * b; ep.d = Math.hypot(ep.x, ep.y, ep.z);
      pieG.position.set(PIE.x + ep.x, PIE.y + ep.y, ep.z).applyQuaternion(q);
      pieG.quaternion.copy(q);
      if (b > 0) pieG.quaternion.multiply(q2.setFromAxisAngle(ejePata, s.giro * b));
      pieG.scale.set(1, 1, 1);
      p.ver = true; p.aparte = false; p.liso = 0; p.m = c.m;
      ep.vuela = false;
    } else if (f < RUTA.aterriza) {
      // cae solo: del sitio que tendría en la «A» (que sigue con su pantalla) al punto final de la frase de la tercera,
      // que viene del fondo con su pantalla
      const u = lim((f - 1) / (RUTA.llega - 1));
      v3.set(PIE.x, PIE.y, 0).applyQuaternion(q);       // su centro si siguiera unido
      const pxA = pxEn(v3.z, c.zoom);
      const ax = c.cx + v3.x * pxA, ay = c.cy - v3.y * pxA, anchoA = PIE.ancho * pxA;
      // El camino es una curva con dos guías, medidas en la pantalla del punto (van con ella, como el texto): cae por
      // debajo de la última línea (y del párrafo), sale por la derecha y entra en el punto desde abajo. `em` es el cuerpo
      // de letra del titular (el punto mide 0,3 em de ancho).
      proyecta(cS, zS, f, 0, 0, cT);                    // el punto, donde lo tiene ahora la película
      const em = cS.w / 0.3;
      let g1x, g1y;
      if (palido) { g1x = W * 0.95; g1y = H * 0.93; }   // en estrecho rodea por abajo a la derecha: no pasa por el botón de «Crecer»
      else { cQ.cx = cS.cx - 2.2 * em; cQ.cy = cS.cy + 2.2 * em; proyecta(cQ, zS, f, 0, 0, cR); g1x = cR.cx; g1y = cR.cy; }
      cQ.cx = cS.cx + (palido ? 2.5 : 0.9) * em; cQ.cy = cS.cy + (palido ? 1.5 : 1.3) * em;
      proyecta(cQ, zS, f, 0, 0, cR);
      const g2x = Math.min(cR.cx, W - 0.4 * em), g2y = cR.cy;
      const t = suave5(u), s = 1 - t;
      const k0 = s * s * s, k1 = 3 * s * s * t, k2 = 3 * s * t * t, k3 = t * t * t;
      const cx1 = k0 * ax + k1 * g1x + k2 * g2x + k3 * cT.cx, cy1 = k0 * ay + k1 * g1y + k2 * g2y + k3 * cT.cy;
      const ancho = anchoA * Math.pow(cT.w / anchoA, suave5(lim(u / 0.85)));
      const g = suave5(lim((u - 0.04) / 0.76));         // gira hasta quedar de frente
      const r = grupo.rotation;
      pieG.quaternion.setFromEuler(eul.set(r.x * (1 - g), r.y + (VUELTA - r.y) * g, r.z * (1 - g)));
      pieG.position.copy(v3).multiplyScalar(1 - suave5(lim(u / 0.55)));   // pasa a su propio eje: al llegar se ve de frente, sin canto
      pieG.scale.set(1, 1, 1 - 0.98 * suave5(lim((u - 0.78) / 0.22)));    // y se aplana: llega como el punto plano
      const z = pieG.position.z;
      p.zoom = ancho * (D - z) / (PIE.ancho * K);
      const pxP = ancho / PIE.ancho;
      p.cx = cx1 - pieG.position.x * pxP; p.cy = cy1 + pieG.position.y * pxP;
      p.ver = true; p.aparte = true;
      p.liso = suave5(lim((u - 0.7) / 0.3));
      p.m = c.m * (1 - suave5(lim(u / 0.6)));           // en estrecho vuelve del color de apoyo al acento (el punto es acento)
      p.sombra = 1 - suave5(lim(u / 0.6));              // la sombra se recoge según se acerca a la página
      const alto = ancho * PIE.alto / PIE.ancho;
      ep.x = ep.y = ep.z = ep.d = 0; ep.vuela = true;
      ep.caja[0] = cx1 - ancho / 2; ep.caja[1] = cy1 - alto / 2; ep.caja[2] = ancho; ep.caja[3] = alto;
      const eq = estado.punto;
      eq[0] = cT.cx - cT.w / 2; eq[1] = cT.cy - cT.h / 2; eq[2] = cT.w; eq[3] = cT.h;
    } else { p.ver = false; p.aparte = true; ep.vuela = false; }
    tinte(matPie, p.m, 1);
  }

  // ---- lo de alrededor: el eco, las líneas de construcción y los pies pequeños ----
  // un punto del dibujo (en unidades del SVG), en px del lienzo, con la pose y la lente del cuerpo en este fotograma
  function aPantalla(xs, ys, i) {
    v3.set((xs - CAJA.ancho / 2) * U, (CAJA.alto / 2 - ys) * U, FONDO / 2 - CANTO).applyQuaternion(grupo.quaternion);
    const k = pxEn(v3.z, pase.cuerpo.zoom);
    pts[i] = pase.cuerpo.cx + v3.x * k; pts[i + 1] = pase.cuerpo.cy - v3.y * k;
  }
  // hasta dónde llega una línea que sale de (px, py) hacia (dx, dy): el borde del lienzo o el primer texto pequeño
  function rayo(px, py, dx, dy) {
    let t = Infinity;
    if (dx > 1e-9) t = Math.min(t, (W - px) / dx); else if (dx < -1e-9) t = Math.min(t, -px / dx);
    if (dy > 1e-9) t = Math.min(t, (H - py) / dy); else if (dy < -1e-9) t = Math.min(t, -py / dy);
    if (!(t > 0) || t === Infinity) return 0;
    for (const b of cajasTxt) {
      if (b[0] > b[2]) continue;
      let t0 = 0, t1 = t;
      if (Math.abs(dx) < 1e-9) { if (px < b[0] || px > b[2]) continue; }
      else { const a = (b[0] - px) / dx, z = (b[2] - px) / dx; t0 = Math.max(t0, Math.min(a, z)); t1 = Math.min(t1, Math.max(a, z)); }
      if (Math.abs(dy) < 1e-9) { if (py < b[1] || py > b[3]) continue; }
      else { const a = (b[1] - py) / dy, z = (b[3] - py) / dy; t0 = Math.max(t0, Math.min(a, z)); t1 = Math.min(t1, Math.max(a, z)); }
      if (t0 <= t1) t = Math.min(t, t0);
    }
    return t;
  }
  function alrededor(e, w, vivo) {
    const c = pase.cuerpo;
    // El eco: la «A» plana, grande y en el color de apoyo, detrás y un poco a la derecha. Va con la caja de la «A» (no
    // gira) y con el ratón se mueve menos que ella: queda más al fondo. En estrecho se va cuando la propia «A» pasa a fondo.
    if (ecoM) {
      const op = c.op * e * (1 - c.m);
      ecoM.visible = op > 0.004;
      estado.ecoOpacidad = ecoM.visible ? op : 0;
      if (ecoM.visible) {
        const h = caja.h * ECO.escala, ancho = h * CAJA.ancho / CAJA.alto, k = h / (CAJA.alto * U);
        const x = caja.cx + ECO.dx * caja.w - w * ratonX * (1 - ECO.raton), y = caja.cy + ECO.dy * caja.h - w * ratonY * (1 - ECO.raton);
        ecoM.position.set(x, -y, 0); ecoM.scale.set(k, k, 1); ecoM.material.opacity = op;
        const ee = estado.eco;
        ee[0] = x - ancho / 2; ee[1] = y - h / 2; ee[2] = ancho; ee[3] = h;
      }
    }
    // Las líneas de construcción: de 1 px, prolongan los cantos de las patas tal como se ven en este fotograma (siguen
    // a la «A» si se mece). Crecen desde la «A» al atracar y se van con su pantalla. Solo en pantallas anchas.
    if (lineasM.length) {
      const g = palido ? 0 : suave5(lim((f - RUTA.lineas[0]) / (RUTA.lineas[1] - RUTA.lineas[0])));
      const ver = g > 0 && c.op > 0;
      if (ver) {
        matLinea.opacity = c.op;
        for (let i = 0; i < cTxt.length; i++) {
          const b = cajasTxt[i];
          if (!cTxt[i].w) { b[0] = 1; b[2] = 0; continue; }
          proyecta(cTxt[i], zA, f, 0, 0, cR);
          const mg = MARGEN_TEXTO * cR.w / cTxt[i].w;
          b[0] = cR.cx - cR.w / 2 - mg; b[1] = cR.cy - cR.h / 2 - mg; b[2] = cR.cx + cR.w / 2 + mg; b[3] = cR.cy + cR.h / 2 + mg;
        }
      }
      for (let i = 0; i < lineasM.length; i++) {
        const m = lineasM[i], L = LINEAS[i], el = estado.lineas[i];
        m.visible = false; el[0] = el[1] = el[2] = el[3] = 0;
        if (!ver) continue;
        aPantalla(L.a[0], L.a[1], 0); aPantalla(L.b[0], L.b[1], 2);
        let ux = pts[2] - pts[0], uy = pts[3] - pts[1];
        const largo = Math.hypot(ux, uy);
        if (largo < 1) continue;
        ux /= largo; uy /= largo;
        const ox = L.dos ? (pts[0] + pts[2]) / 2 : pts[0], oy = L.dos ? (pts[1] + pts[3]) / 2 : pts[1];
        const t1 = rayo(ox, oy, ux, uy) * g, t0 = L.dos ? rayo(ox, oy, -ux, -uy) * g : 0;
        if (t0 + t1 < 1) continue;
        const x0 = ox - ux * t0, y0 = oy - uy * t0, x1 = ox + ux * t1, y1 = oy + uy * t1;
        m.visible = true;
        m.position.set((x0 + x1) / 2, -(y0 + y1) / 2, 0); m.scale.set(t0 + t1, 1, 1); m.rotation.z = Math.atan2(-uy, ux);
        el[0] = x0; el[1] = y0; el[2] = x1; el[3] = y1;
      }
    }
    // Los pies pequeños: flotan despacio alrededor de la «A», cada uno a su profundidad (con el ratón y con el scroll se
    // mueven distinto que ella). Se van antes de que el pie de verdad empiece a caer, y en estrecho cuando la «A» pasa a fondo.
    const op = pies.length ? e * (1 - c.m) * (conRuta ? lim((RUTA.pies[1] - f) / (RUTA.pies[1] - RUTA.pies[0])) : c.op) : 0;
    pase.pies = op; estado.piesOpacidad = op;
    if (op > 0) {
      for (let i = 0; i < pies.length; i++) {
        const d = PIES[i], m = pies[i];
        const sube = conRuta ? d.sube * (lim(f) - 1) : 0;
        m.position.set(d.x - vivo * rx * d.raton, d.y + sube + vivo * (ry * d.raton + Math.sin(reloj * 0.5 + d.fase) * 0.012), d.z);
        m.rotation.set(d.giro[0] + vivo * Math.sin(reloj * 0.31 + d.fase) * 0.16, d.giro[1] + reloj * d.vel, d.giro[2]);
        tinte(m.material, c.m, op);
        const k = pxEn(d.z, c.zoom), lado = d.s * PIE.ancho * k, ep = estado.pies[i];
        ep[0] = c.cx + m.position.x * k - lado / 2; ep[1] = c.cy - m.position.y * k - lado / 2; ep[2] = ep[3] = lado;
      }
    }
  }
  // La sombra de contacto (solo la versión con luz, en pantallas anchas): la silueta de lo que esté visible, en tinta,
  // unas cuantas veces muy tenue alrededor de su sitio. Cada vez, primero la profundidad: así cada punto se mezcla una vez.
  function sombra(cx, cy, zoom, h, op) {
    if (op < 0.02) return;
    matSombra.opacity = SOMBRA.paso * op;
    escena.overrideMaterial = matSombra;
    for (const t of SOMBRA.toques) {
      pintor.clearDepth();
      lente(cx + (SOMBRA.dx + t[0] * SOMBRA.radio) * h, cy + (SOMBRA.dy + t[1] * SOMBRA.radio) * h, zoom);
      matSombra.colorWrite = false; pintor.render(escena, camara);
      matSombra.colorWrite = true; pintor.render(escena, camara);
    }
    escena.overrideMaterial = null;
    pintor.clearDepth();
  }

  // las clases de <html>: a3d-listo (la 3D ya pinta: se va la plana de la entrada), a3d-recorre (la 3D hace el
  // recorrido: se van la plana de «Crecer» y su eco) y a3d-viaje (el pie aún no ha aterrizado: el punto final plano espera oculto)
  const cls = { listo: false, recorre: false, viaje: false };
  function clases() {
    const a = listo && !perdido, r = a && conRuta, vj = r && f < RUTA.aterriza;
    if (a !== cls.listo) raiz.classList.toggle('a3d-listo', cls.listo = a);
    if (r !== cls.recorre) raiz.classList.toggle('a3d-recorre', cls.recorre = r);
    if (vj !== cls.viaje) raiz.classList.toggle('a3d-viaje', cls.viaje = vj);
    estado.viaje = vj;
  }

  function pinta(dt) {
    coloca(dt);
    pintor.clear();
    if (frente) pintor.render(escena, camara);
    else {
      const c = pase.cuerpo, p = pase.pie;
      if (c.op > 0) {
        if (ecoM || lineasM.length) pintor.render(plano, camPx);
        mallas.cuerpo.visible = true; mallas.pie.visible = p.ver && !p.aparte; liso.visible = false; sat.visible = false;
        if (matSombra && !palido) sombra(c.cx, c.cy, c.zoom, caja.h, c.op * c.op);
        luz(c.m);
        lente(c.cx, c.cy, c.zoom);
        // a medio fundir, primero solo la profundidad: así cada punto se mezcla una vez y no se transparentan las caras de dentro
        if (c.op < 1) { matCuerpo.colorWrite = false; pintor.render(escena, camara); matCuerpo.colorWrite = true; }
        sat.visible = pase.pies > 0;
        pintor.render(escena, camara);
        sat.visible = false;
      }
      if (p.ver && p.aparte) {
        mallas.cuerpo.visible = false; mallas.pie.visible = true; liso.visible = false;
        if (matSombra && !palido) sombra(p.cx, p.cy, p.zoom, p.zoom * E.h, p.sombra);
        pintor.clearDepth();
        luz(p.m);
        lente(p.cx, p.cy, p.zoom);
        liso.visible = p.liso > 0; matLiso.opacity = p.liso;
        pintor.render(escena, camara);
      }
    }
    estado.fotogramas++;
    pintado = true;
    if (oculto) { oculto = false; lienzo.style.visibility = ''; }
    if (!listo) listo = true;                           // la «A» plana se funde
    clases();                                           // en el mismo fotograma que el lienzo: el relevo con el punto plano no se ve
  }
  // nada que pintar (el pie ya aterrizó y el cuerpo se fue con su pantalla): el lienzo se vacía y se esconde
  function vacia() {
    if (pintado && !perdido) pintor.clear();
    pintado = false;
    if (!oculto) { oculto = true; lienzo.style.visibility = 'hidden'; }
    if (!perdido && !listo) listo = true;
    clases();
  }

  const queda = () => !conPeli || f < (conRuta ? RUTA.aterriza : SIN_RUTA);   // ¿queda algo de la «A» por pintar en este punto de la película?
  const debe = () => !fijo && !perdido && enPantalla && !document.hidden && queda();
  function cuadro(ahora) {
    raf = 0;
    mideF();
    if (!debe()) {
      estado.activo = false;
      if (!perdido && !queda()) vacia();
      return;
    }
    const dt = ultimo ? Math.min((ahora - ultimo) / 1000, 0.05) : 1 / 60;
    ultimo = ahora;
    estado.activo = true;
    pinta(dt);
    raf = requestAnimationFrame(cuadro);
  }
  function despierta() {
    if (raf || fijo || perdido || document.hidden) return;
    ultimo = 0;
    raf = requestAnimationFrame(cuadro);
  }
  // fuera del bucle (cambio de tamaño, contexto devuelto): un fotograma suelto con lo que toque
  function repinta() {
    if (perdido) return;
    mideF();
    if (fijo || queda()) pinta(0); else vacia();
  }

  // ---- scroll: solo se apunta la posición (el evento llega antes que el fotograma, con el documento ya medido);
  // la cuenta de f y todo lo demás se hace en el fotograma, a la vez que motion.js mueve la película ----
  function alDesplazar() {
    if (!enPantalla && !raf && !pintado) return;        // lejos de la película no se hace nada
    sy = scrollY; vh = innerHeight;
    despierta();
  }

  const limpiar = [];
  const oye = (quien, que, fn, opc) => { quien.addEventListener(que, fn, opc); limpiar.push(() => quien.removeEventListener(que, fn, opc)); };

  if (conPeli) {
    oye(window, 'scroll', alDesplazar, { passive: true });
    const io = new IntersectionObserver((es) => { enPantalla = es[es.length - 1].isIntersecting; if (enPantalla) alDesplazar(); });
    io.observe(pelicula);
    limpiar.push(() => io.disconnect());
    oye(document, 'visibilitychange', despierta);
    if (!prueba && matchMedia('(hover:hover) and (pointer:fine)').matches) {
      oye(window, 'pointermove', (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
      oye(raiz, 'pointerleave', () => { mx = 0; my = 0; });
    }
  }
  let primero = true;                                   // el ResizeObserver avisa una vez al empezar: ese no cuenta
  const ro = new ResizeObserver(() => {
    if (primero) { primero = false; return; }
    if (!ajusta()) return;
    if (!raf && listo) repinta();                       // parado (o de un solo fotograma): se repinta al cambiar de tamaño
  });
  limpiar.push(() => ro.disconnect());
  let vivo = true;
  if (conRuta && document.fonts && document.fonts.ready) {
    // con las fuentes puestas el texto cambia de medida y el punto final de sitio: se vuelve a medir
    document.fonts.ready.then(() => { if (vivo && ajusta() && !raf && listo) repinta(); });
  }

  // si el navegador retira el contexto, vuelven las piezas planas; si lo devuelve, se rehace el entorno y se sigue
  oye(lienzo, 'webglcontextlost', (e) => { e.preventDefault(); perdido = true; listo = false; pintado = false; estado.activo = false; clases(); });
  oye(lienzo, 'webglcontextrestored', () => {
    perdido = false;
    luzPuesta = -1;
    if (conEntorno) entorno();
    repinta();
    despierta();
  });

  // ---- primer fotograma: sombreadores compilados sin bloquear, y a pintar ----
  ajusta();
  mideF();
  fGiro = f;
  if (f > 0.02) intro = 1;                              // si la página se abre a media película no hay presentación
  coloca(0);
  t0 = performance.now();
  try { await pintor.compileAsync(escena, camara); } catch { /* se compilan al pintar */ }
  mide('compilar');
  ro.observe(casa);
  if (conPeli) { ro.observe(pelicula); sy = scrollY; vh = innerHeight; }
  repinta();
  despierta();
  mide('primero');

  return {
    estado, mallas,
    parar() {
      vivo = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0; estado.activo = false;
      for (const fn of limpiar) fn();
      listo = false; clases();
      for (const id in geo) geo[id].dispose();
      matCuerpo.dispose(); matPie.dispose(); if (matLiso) matLiso.dispose();
      for (const m of pies) m.material.dispose();
      if (ecoM) ecoM.material.dispose();
      if (matLinea) { matLinea.dispose(); geoLinea.dispose(); }
      if (matSombra) matSombra.dispose();
      if (escena.environment) escena.environment.dispose();
      pintor.dispose();
      lienzo.remove();
    },
  };
}
