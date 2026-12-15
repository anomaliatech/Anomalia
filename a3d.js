// Cargador de la «A» 3D de la portada. Pesa casi nada y no bloquea: el motor (three + gsap) solo se
// descarga después de que la página haya cargado, con WebGL y sin ahorro de datos.
// Paso 1: aún no lo enlaza ninguna página. El nombre del motor lo escribe scripts/a3d/construir.js.
const MOTOR = /*motor*/'/assets/a3d/motor-ea8693b2.js'/*/motor*/;

function puede() {
  if (navigator.connection && navigator.connection.saveData) return false;
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

function arrancar() {
  const hueco = document.querySelector('.an-a3d');
  if (!hueco || !puede()) return;
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  import(MOTOR).then((m) => m.iniciar(hueco, { reducido })).catch(() => {});
}

const tranquilo = window.requestIdleCallback || ((f) => setTimeout(f, 200));
if (document.readyState === 'complete') tranquilo(arrancar);
else addEventListener('load', () => tranquilo(arrancar), { once: true });
