// Validación y saneado de lo que llega del navegador. Todo lo que entra al backend
// pasa por aquí ANTES de tocar la IA o el calendario: tipos, tamaños y caracteres.
// Un payload inválido cuesta 0 ms de IA y responde 400.
const { cargar } = require('./config');

function error(msg) { const e = new Error(msg); e.code = 400; throw e; }

// Quita caracteres de control (menos salto de línea y tabulador), recorta y limita longitud.
function texto(v, max) {
  if (v == null) return '';
  if (typeof v !== 'string') v = String(v);
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max).trim();
}

function isoFecha(v, { maxDias = 90 } = {}) {
  if (v == null || v === '') return undefined;
  const s = texto(v, 40);
  const t = new Date(s).getTime();
  if (Number.isNaN(t)) error('Fecha no válida.');
  const ahora = Date.now();
  if (t < ahora - 86400000 || t > ahora + maxDias * 86400000) error('Fecha fuera de rango.');
  return s;
}

function sesion(b) { return texto(b.sessionId, 64).replace(/[^A-Za-z0-9_-]/g, '') || 'sin-id'; }

function historialSaneado(h) {
  let historial = Array.isArray(h) ? h.slice(-40) : [];
  historial = historial
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: texto(m.content, 4000) }))
    .filter((m) => m.content);
  // Presupuesto de contexto: acota el coste por petición aunque el cliente mande
  // un historial enorme. Se descarta por el principio (lo más antiguo).
  let total = historial.reduce((a, m) => a + m.content.length, 0);
  while (total > 16000 && historial.length) total -= historial.shift().content.length;
  return historial;
}

function chat(b = {}) {
  const mensaje = texto(b.mensaje, 1000);
  if (!mensaje) error('Falta el mensaje.');
  return { sessionId: sesion(b), historial: historialSaneado(b.historial), mensaje };
}

// Aviso de "casi cliente": el historial que guardó el navegador y por qué avisa.
function leadPerdido(b = {}) {
  const motivo = texto(b.motivo, 20).replace(/[^a-z_]/gi, '') || 'salida';
  return { sessionId: sesion(b), historial: historialSaneado(b.historial), motivo };
}

function disponibilidad(b = {}) {
  const out = {};
  const servicio = texto(b.servicio, 80);
  if (servicio) out.servicio = servicio;
  if (b.duracionMin != null) {
    const d = Number(b.duracionMin);
    if (!Number.isInteger(d) || d < 15 || d > 240) error('duracionMin debe ser un entero entre 15 y 240.');
    out.duracionMin = d;
  }
  const pref = isoFecha(b.preferencia);
  if (pref) out.preferencia = pref;
  return out;
}

function reservar(b = {}) {
  const negocio = cargar();
  const inicioISO = isoFecha(b.inicioISO);
  if (!inicioISO) error('Falta inicioISO.');
  const servicio = texto(b.servicio, 80);
  const lead = {};
  const permitidos = new Set((negocio.camposLead || []).map((c) => c.id));
  for (const [k, v] of Object.entries(b.lead || {})) {
    if (!permitidos.has(k)) continue;
    const s = texto(v, 200);
    if (s) lead[k] = s;
  }
  if (lead.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lead.email)) error('El email no es válido.');
  return { inicioISO, servicio, lead };
}

// Cuestionario por pasos: solo ids de la lista cerrada; los textos libres, recortados.
function cuestionario(b = {}) {
  const { OPCIONES: O } = require('./cuestionario');
  const tiene = (lista, s) => Object.prototype.hasOwnProperty.call(lista, s);
  // Solo texto: una lista o un número no valen como id (String(['crm']) daría 'crm').
  const id = (v) => (typeof v === 'string' ? texto(v, 20) : '');
  const uno = (v, lista, msg) => { const s = id(v); if (!tiene(lista, s)) error(msg); return s; };
  const negocio = uno(b.negocio, O.negocio, 'Elige qué negocio tienes.');
  // Una sola línea: lo escrito por el visitante no puede romper el asunto ni el cuerpo.
  const unaLinea = (v, max) => texto(v, max).replace(/[\r\n\t]+/g, ' ');
  const negocioOtro = negocio === 'otro' ? unaLinea(b.negocioOtro, 60) : '';
  const intereses = [...new Set((Array.isArray(b.intereses) ? b.intereses : []).map(id))];
  if (!intereses.length || intereses.length > 3 || intereses.some((i) => !tiene(O.intereses, i))) {
    error('Marca entre una y tres cosas que quieras mejorar.');
  }
  const equipo = uno(b.equipo, O.equipo, 'Dinos cuántos sois.');
  const plazo = uno(b.plazo, O.plazo, 'Dinos para cuándo lo necesitas.');
  // Contacto: el correo o el teléfono, el que prefiera (con uno basta). La página antigua en
  // caché manda siempre el correo y a veces el teléfono: si llegan los dos, valen los dos.
  // nombre, contacto, empresa y detalle ya no se piden: si llegan, se ignoran sin error.
  const email = typeof b.email === 'string' ? texto(b.email, 120) : '';
  const telefono = typeof b.telefono === 'string' ? unaLinea(b.telefono, 30) : '';
  if (!email && !telefono) error('Déjanos tu correo o tu teléfono para contactarte.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) error('Revisa el correo: no parece válido.');
  if (telefono) {
    const digitos = telefono.replace(/\D/g, '');
    if (digitos.length < 9 || digitos.length > 15) error('Revisa el teléfono: tiene que tener entre 9 y 15 cifras.');
  }
  if (b.consentimiento !== true) error('Marca la casilla de privacidad.');
  const pagina = texto(b.pagina, 80).toLowerCase().replace(/[^a-z0-9/-]/g, '') || '/';
  const utmIn = b.utm && typeof b.utm === 'object' ? b.utm : {};
  const utm = {};
  for (const k of ['source', 'medium', 'campaign', 'content']) {
    const s = texto(utmIn[k], 60).replace(/[^\w .-]/g, '');
    if (s) utm[k] = s;
  }
  return {
    negocio, negocioOtro, intereses, equipo, plazo, email, telefono, pagina, utm,
    trampa: texto(b.web, 200), ms: Math.max(0, Number(b.ms) || 0),
  };
}

module.exports = { chat, disponibilidad, reservar, 'lead-perdido': leadPerdido, cuestionario, texto };
