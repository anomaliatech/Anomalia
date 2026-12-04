// Envío de emails con Resend (fetch nativo, sin dependencias).
// responderA (opcional): dirección a la que va el «Responder» del aviso. Solo se pone si
// es una dirección ASCII sencilla, y si Resend la rechaza (4xx) se reenvía una vez sin
// ella: un reply_to raro nunca puede hacer perder el aviso.
const CORREO_SEGURO = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

async function enviar({ para, asunto, html, texto, responderA }) {
  const replyTo = typeof responderA === 'string' && CORREO_SEGURO.test(responderA) ? responderA : '';
  if (process.env.MODO_PRUEBA === 'si') {
    console.log(`[email:prueba] para=${para} asunto="${asunto}"${replyTo ? ' responder=' + replyTo : ''}`);
    return { enviado: true, id: 'prueba' };
  }
  const clave = process.env.RESEND_API_KEY;
  const remitente = process.env.EMAIL_REMITENTE;
  if (!clave || !remitente) {
    console.warn('[email] Falta RESEND_API_KEY o EMAIL_REMITENTE: no se envía el correo.');
    return { enviado: false, motivo: 'sin configurar' };
  }
  const mandar = (conReply) => fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(8000), // un email lento no puede retrasar la confirmación de la cita
    headers: { authorization: `Bearer ${clave}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: remitente,
      to: Array.isArray(para) ? para : [para],
      subject: asunto,
      html: html || undefined,
      text: texto || undefined,
      reply_to: conReply ? [replyTo] : undefined,
    }),
  });
  let r = await mandar(Boolean(replyTo));
  if (replyTo && r.status >= 400 && r.status < 500) {
    console.warn(`[email] Resend ${r.status} con reply_to: se reenvía sin él.`);
    r = await mandar(false);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Resend ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return { enviado: true, id: j.id };
}

function plantillaConfirmacion(negocio, { lead, servicio, etiqueta }) {
  const tel = negocio.telefonoContacto || '';
  const saludo = lead && lead.nombre ? `Hola ${escapar(lead.nombre)}` : 'Hola';
  const lineaTel = tel ? `<p style="color:#666;font-size:13px">Si surge cualquier inconveniente, puedes llamarnos al ${escapar(tel)}.</p>` : '';
  const lineaTelTexto = tel ? ` Si surge cualquier inconveniente, puedes llamarnos al ${tel}.` : '';
  return {
    asunto: `Cita confirmada - ${negocio.nombre}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:520px">
      <h2 style="color:${(negocio.widget && negocio.widget.color) || '#2563eb'}">Tu cita está confirmada</h2>
      <p>${saludo}, gracias por confiar en ${escapar(negocio.nombre)}.</p>
      <p><strong>${escapar(etiqueta)}</strong>${servicio ? ' - ' + escapar(servicio) : ''}</p>
      ${lineaTel}
    </div>`,
    texto: `${saludo}, gracias por confiar en ${negocio.nombre}. Tu cita queda confirmada: ${etiqueta}${servicio ? ' - ' + servicio : ''}.${lineaTelTexto}`,
  };
}

// tipo: '24h' | '2h' -- cambia solo el tono ("mañana" vs "en dos horas").
function plantillaRecordatorio(negocio, { nombre, etiqueta, tipo }) {
  const esProxima = tipo === '2h';
  const tel = negocio.telefonoContacto || '';
  const saludo = nombre ? `Hola ${escapar(nombre)}` : 'Hola';
  const linea = esProxima ? 'tu cita empieza dentro de unas 2 horas:' : 'te recordamos tu cita de mañana:';
  const lineaTel = tel ? `<p style="color:#666;font-size:13px">Si necesitas cambiarla, llámanos al ${escapar(tel)}.</p>` : '';
  const lineaTelTexto = tel ? ` Si necesitas cambiarla, llámanos al ${tel}.` : '';
  return {
    asunto: esProxima ? `Tu cita empieza en 2 horas - ${negocio.nombre}` : `Recordatorio: tu cita es mañana - ${negocio.nombre}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:520px">
      <h2 style="color:${(negocio.widget && negocio.widget.color) || '#2563eb'}">${esProxima ? 'Nos vemos en un rato' : 'Te esperamos mañana'}</h2>
      <p>${saludo}, ${linea}</p>
      <p><strong>${escapar(etiqueta)}</strong></p>
      ${lineaTel}
    </div>`,
    texto: `${saludo}, ${linea} ${etiqueta}.${lineaTelTexto}`,
  };
}

function plantillaAvisoInterno(negocio, { lead, servicio, etiqueta }) {
  const filas = (negocio.camposLead || []).map((c) => `${c.etiqueta}: ${lead[c.id] || '-'}`).join('\n');
  return {
    asunto: `Lead nuevo con cita - ${lead.nombre || 'sin nombre'}`,
    texto: `Nuevo lead con cita agendada.\n\n${filas}\nServicio: ${servicio || '-'}\nCuándo: ${etiqueta}`,
  };
}

function plantillaAvisoLlamada(negocio, { nombre, telefono, servicio, cuando }) {
  return {
    asunto: `Llamar a ${nombre || 'un visitante'} - lead web`,
    texto: `Un visitante de la web prefiere que le llaméis.\n\nNombre: ${nombre || '-'}\nTeléfono: ${telefono || '-'}\nServicio: ${servicio || '-'}\nCuándo le viene bien: ${cuando || 'no lo dijo'}\n\nCompromiso dado: llamada en menos de 24 h laborables.`,
  };
}

// "Casi cliente": dejó sus datos en el chat pero no llegó a reservar.
function plantillaCasiCliente(negocio, { lead, transcripcion, motivo }) {
  const l = lead || {};
  const quien = [l.nombre, l.telefono, l.email].filter(Boolean).join(' · ') || 'sin datos';
  const porQue = motivo === 'inactividad' ? 'lleva unos minutos sin escribir' : 'ha cerrado la página';
  return {
    asunto: `Casi cliente: ${l.nombre || 'sin nombre'}${l.telefono ? ' · ' + l.telefono : ''} - llámale`,
    texto: `Un visitante de la web dejó sus datos en el chat pero NO llegó a reservar ni a pedir que le llaméis (${porQue}). Merece una llamada.

` +
      `Nombre: ${l.nombre || '-'}
Teléfono: ${l.telefono || '-'}
Email: ${l.email || '-'}
Servicio: ${l.servicio || 'no lo dijo'}

` +
      `--- Conversación ---
${transcripcion || '(vacía)'}`,
  };
}

// Cuestionario por pasos de la web: aviso al equipo, en texto plano. Las etiquetas salen
// de la lista cerrada (lib/cuestionario.js); en el asunto no va nada escrito por el
// visitante. Su correo o su teléfono van solo en el cuerpo.
function plantillaCuestionario(d) {
  const { OPCIONES: O, ENCAJA, telefonoNormal } = require('./cuestionario');
  const negocio = d.negocio === 'otro' && d.negocioOtro ? `Otro: ${d.negocioOtro}` : O.negocio[d.negocio];
  const intereses = d.intereses.map((i) => O.intereses[i]);
  const wa = 'https://wa.me/' + telefonoNormal(d.telefono);
  const encaja = [...new Set(d.intereses.map((i) => ENCAJA[i] && `${ENCAJA[i][0]} (${ENCAJA[i][1]})`).filter(Boolean))];
  const utm = Object.entries(d.utm || {}).map(([k, v]) => `utm_${k}=${v}`).join(' · ');
  const corto = d.intereses.map((i) => ({ escapan: 'clientes que se escapan', presupuestos: 'presupuestos', crm: 'CRM', web: 'web', horas: 'tareas repetitivas', resenas: 'reseñas', auditoria: 'auditoría' }[i])).join(', ');
  // Sin correo: ha elegido el teléfono. Con los dos (página antigua): prefiere que le llaméis.
  const lineaTel = !d.telefono
    ? 'Teléfono: - (no lo ha dejado: escribidle al correo)'
    : `Teléfono: ${d.telefono} · WhatsApp: ${wa} · ${d.email ? 'Prefiere que le llaméis' : 'Ha elegido que le contactéis por teléfono'}`;
  const compromiso = d.telefono
    ? 'llamarle o escribirle por WhatsApp en menos de 24 h laborables'
    : 'escribirle en menos de 24 h laborables';
  return {
    asunto: `Cuestionario web: diagnóstico · ${O.negocio[d.negocio]} · ${corto}${d.telefono ? ' · quiere llamada' : ''}`,
    texto: `Alguien ha pedido la llamada de diagnóstico desde el cuestionario de la web.
Compromiso dado: ${compromiso} para fijar la hora de una llamada de 30 minutos
(las 3 cosas que cambiaríamos primero en su negocio y por dónde empezar).

` +
      `Correo: ${d.email || '- (no lo ha dejado: llamadle o escribidle por WhatsApp)'}
${lineaTel}

` +
      `Tipo de negocio: ${negocio}
Quiere mejorar:
${intereses.map((t) => '  - ' + t).join('\n')}
Cuántos son: ${O.equipo[d.equipo]}
Para cuándo: ${O.plazo[d.plazo]}

` +
      `Encaja con: ${encaja.join(' · ') || '-'}
Página de origen: ${d.pagina}${utm ? '\nEnlace de origen: ' + utm : ''}

` +
      `Para tenerlo en las cuentas del kit: /registrar lead.`,
  };
}

function escapar(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

module.exports = { enviar, plantillaConfirmacion, plantillaRecordatorio, plantillaAvisoInterno, plantillaAvisoLlamada, plantillaCasiCliente, plantillaCuestionario };
