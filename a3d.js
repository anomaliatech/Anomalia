// Cargador de la «A» de la portada. Pesa casi nada y no bloquea: el motor y las imágenes de la secuencia (la «A»
// renderizada en Blender, que se pasa con el scroll) solo se piden después de que la página haya cargado, y solo si
// hace falta. Con movimiento reducido, con ahorro de datos o sin lienzo se quedan las piezas planas: la «A» de la
// entrada (.a3d-entrada), la de «Crecer» (.an-a3d) y el punto final de la frase de la tercera pantalla (.an-punto).
// El nombre del motor lo escribe scripts/a3d/construir.js.
// Pruebas: ?a3d=no (fuerza la plana) · ?a3d=forzar (salta las comprobaciones)
//          ?a3d=prueba (como forzar, sin amortiguado, presentación ni ratón: las medidas salen iguales cada vez)
//          ?sec=96 (usa solo ese número de fotogramas de la vuelta: para comparar)
const MOTOR = /*motor*/'/assets/a3d/motor-8c5e92b7.js'/*/motor*/;

const consulta = new URLSearchParams(location.search);
const modo = consulta.get('a3d');
const forzar = modo === 'forzar' || modo === 'prueba';

// La primera pasada: mientras se prepara la vuelta de la «A», el scroll espera un momento arriba del todo (si no, quien
// baja nada más entrar la ve a saltos). Se suelta en cuanto está lista y nunca pasa de ESPERA. El aviso «Desliza» sale
// al soltarlo. No se retiene si la página no se abre por arriba, en ventanas y avisos (chat, cookies), al ampliar con
// los dedos ni con el teclado fuera de la portada.
const ESPERA = 2500;
let suelta = () => {};
function reten() {
  const raiz = document.documentElement;
  if (modo === 'prueba' || location.hash || scrollY > 4) return;
  const deLaPagina = (e) => { const t = e.target; return !(t instanceof Element) || t === raiz || t === document.body || !!t.closest('.mk-film,.bar'); };
  const para = (e) => { if (e.cancelable && !e.ctrlKey && !(e.touches && e.touches.length > 1) && scrollY <= 4 && deLaPagina(e)) e.preventDefault(); };
  const TECLAS = [' ', 'PageDown', 'ArrowDown', 'End'];
  const tecla = (e) => { if (TECLAS.includes(e.key) && !(e.target instanceof Element && e.target.closest('a,button,input,textarea,select,[contenteditable]'))) para(e); };
  const opc = { passive: false };
  addEventListener('wheel', para, opc); addEventListener('touchmove', para, opc); addEventListener('keydown', tecla);
  raiz.classList.add('a3d-espera');
  const reloj = setTimeout(() => suelta(), ESPERA);
  suelta = () => {
    clearTimeout(reloj); suelta = () => {};
    removeEventListener('wheel', para, opc); removeEventListener('touchmove', para, opc); removeEventListener('keydown', tecla);
    raiz.classList.remove('a3d-espera');
  };
}

function puede() {
  const escenario = document.querySelector('.mk-film-stage');
  const pantalla = escenario && escenario.querySelector('[data-a3d]');
  if (!pantalla || modo === 'no') return null;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;   // la película va apilada y quieta: piezas planas
  if (!forzar && navigator.connection && navigator.connection.saveData) return null;
  if (!window.createImageBitmap) return null;
  return { escenario, pantalla };
}
function arrancar({ escenario, pantalla }) {
  // El lienzo lo crea este cargador y se lo pasa al motor: si no hay contexto 2D no se descarga nada.
  const lienzo = document.createElement('canvas');
  lienzo.className = 'a3d-lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  let ctx = null;
  try { ctx = lienzo.getContext('2d'); } catch { /* sin lienzo */ }
  if (!ctx) { suelta(); return; }
  // El pie de la «A» vuela en su propio lienzo pequeño: así puede pasar por detrás y por delante del texto.
  const lienzoPie = document.createElement('canvas');
  lienzoPie.className = 'a3d-pie';
  lienzoPie.setAttribute('aria-hidden', 'true');
  let ctxPie = null;
  try { ctxPie = lienzoPie.getContext('2d'); } catch { /* sin lienzo */ }
  if (!ctxPie) { suelta(); return; }
  motor.then((m) => m.iniciar({ escenario, pantalla, lienzo, ctx, lienzoPie, ctxPie, prueba: modo === 'prueba', n1: parseInt(consulta.get('sec'), 10) || 0, listo: () => suelta() }))
    .catch(() => { suelta(); lienzo.remove(); lienzoPie.remove(); document.documentElement.classList.remove('a3d-listo', 'a3d-recorre', 'a3d-viaje'); });
}

// el motor (11 KB) se pide ya; las imágenes, cuando la página ha cargado
const donde = puede();
const motor = donde && import(MOTOR);
if (donde) {
  motor.catch(() => {});                                // su fallo se atiende en arrancar()
  reten();
  if (document.readyState === 'complete') arrancar(donde);
  else addEventListener('load', () => arrancar(donde), { once: true });
}
