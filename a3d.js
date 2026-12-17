// Cargador de la «A» de la portada. Pesa casi nada y no bloquea: el motor y las imágenes de la secuencia (la «A»
// renderizada en Blender, que se pasa con el scroll) solo se piden después de que la página haya cargado, y solo si
// hace falta. Con movimiento reducido, con ahorro de datos o sin lienzo se quedan las piezas planas: la «A» de la
// entrada (.a3d-entrada), la de «Crecer» (.an-a3d) y el punto final de la frase de la tercera pantalla (.an-punto).
// El nombre del motor lo escribe scripts/a3d/construir.js.
// Pruebas: ?a3d=no (fuerza la plana) · ?a3d=forzar (salta las comprobaciones)
//          ?a3d=prueba (como forzar, sin amortiguado, presentación ni ratón: las medidas salen iguales cada vez)
//          ?sec=96 (usa solo ese número de fotogramas de la vuelta: para comparar)
const MOTOR = /*motor*/'/assets/a3d/motor-6a1674ee.js'/*/motor*/;

const consulta = new URLSearchParams(location.search);
const modo = consulta.get('a3d');
const forzar = modo === 'forzar' || modo === 'prueba';

function arrancar() {
  const escenario = document.querySelector('.mk-film-stage');
  const pantalla = escenario && escenario.querySelector('[data-a3d]');
  if (!pantalla || modo === 'no') return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;   // la película va apilada y quieta: piezas planas
  if (!forzar && navigator.connection && navigator.connection.saveData) return;
  if (!window.createImageBitmap) return;
  // El lienzo lo crea este cargador y se lo pasa al motor: si no hay contexto 2D no se descarga nada.
  const lienzo = document.createElement('canvas');
  lienzo.className = 'a3d-lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  let ctx = null;
  try { ctx = lienzo.getContext('2d'); } catch { /* sin lienzo */ }
  if (!ctx) return;
  // El pie de la «A» vuela en su propio lienzo pequeño: así puede pasar por detrás y por delante del texto.
  const lienzoPie = document.createElement('canvas');
  lienzoPie.className = 'a3d-pie';
  lienzoPie.setAttribute('aria-hidden', 'true');
  let ctxPie = null;
  try { ctxPie = lienzoPie.getContext('2d'); } catch { /* sin lienzo */ }
  if (!ctxPie) return;
  import(MOTOR).then((m) => m.iniciar({ escenario, pantalla, lienzo, ctx, lienzoPie, ctxPie, prueba: modo === 'prueba', n1: parseInt(consulta.get('sec'), 10) || 0 }))
    .catch(() => { lienzo.remove(); lienzoPie.remove(); document.documentElement.classList.remove('a3d-listo', 'a3d-recorre', 'a3d-viaje'); });
}

const tranquilo = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 2000 }) : (f) => setTimeout(f, 200);
if (document.readyState === 'complete') tranquilo(arrancar);
else addEventListener('load', () => tranquilo(arrancar), { once: true });
