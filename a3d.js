// Cargador de la «A» 3D de la portada. Pesa casi nada y no bloquea: el motor (three) solo se descarga
// después de que la página haya cargado, y solo si este equipo puede pintarlo bien (WebGL 2 con tarjeta
// gráfica, sin ahorro de datos). Si no, se quedan las piezas planas: la «A» de la entrada (.a3d-entrada), la de
// «Crecer» (.an-a3d) con su eco (.an-eco) y el punto final de la frase de la tercera pantalla (.an-punto).
// El nombre del motor lo escribe scripts/a3d/construir.js.
// Pruebas: ?a3d=no (fuerza la plana) · ?a3d=forzar (salta las comprobaciones) · ?a3d=frente (silueta de frente)
//          ?a3d=prueba (como forzar, sin vaivén ni ratón y con el lienzo legible: las medidas salen iguales cada vez)
//          ?a=luz (con luz y sombra de contacto) · ?a=prompt (el material del prompt) · por defecto, la versión lisa
//          ?eco=no · ?pies=no · ?lineas=no (apagan, cada uno, una de las cosas de alrededor de la «A»)
const MOTOR = /*motor*/'/assets/a3d/motor-1d25f1eb.js'/*/motor*/;

const consulta = new URLSearchParams(location.search);
const modo = consulta.get('a3d');
const forzar = modo === 'forzar' || modo === 'frente' || modo === 'prueba';
const material = { luz: 'luz', prompt: 'prompt' }[consulta.get('a')] || 'liso';
if (consulta.get('eco') === 'no') document.documentElement.classList.add('a3d-sin-eco');   // también el eco plano de respaldo

function arrancar() {
  const escenario = document.querySelector('.mk-film-stage');
  const pantalla = escenario && escenario.querySelector('[data-a3d]');
  if (!pantalla || modo === 'no') return;
  if (!forzar && navigator.connection && navigator.connection.saveData) return;
  // El lienzo lo crea este cargador y se lo pasa al motor: un solo contexto, y si no lo hay no se descarga nada.
  const lienzo = document.createElement('canvas');
  lienzo.className = 'a3d-lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  let gl = null;
  try {
    gl = lienzo.getContext('webgl2', {
      alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true,
      failIfMajorPerformanceCaveat: !forzar,      // con WebGL por software iría a tirones: mejor la plana
      preserveDrawingBuffer: modo === 'frente' || modo === 'prueba',
    });
  } catch { /* sin WebGL */ }
  if (!gl) return;
  import(MOTOR).then((m) => m.iniciar({
    escenario, pantalla, lienzo, gl,
    reducido: matchMedia('(prefers-reduced-motion: reduce)').matches,
    material,
    eco: consulta.get('eco') !== 'no', pies: consulta.get('pies') !== 'no', lineas: consulta.get('lineas') !== 'no',
    frente: modo === 'frente',
    prueba: modo === 'prueba',
  })).catch(() => { lienzo.remove(); document.documentElement.classList.remove('a3d-listo', 'a3d-recorre', 'a3d-viaje'); });
}

const tranquilo = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 2000 }) : (f) => setTimeout(f, 200);
if (document.readyState === 'complete') tranquilo(arrancar);
else addEventListener('load', () => tranquilo(arrancar), { once: true });
