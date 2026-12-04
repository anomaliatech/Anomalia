// Cuestionario por pasos de la web: el visitante marca su negocio, qué quiere mejorar y
// cómo le contactamos, y aquí se manda el aviso al equipo por correo. Nunca se responde
// «recibido» sin haber enviado el aviso: si el correo no sale, 503 y el navegador ofrece
// WhatsApp con el resumen ya escrito. No se manda nada al visitante (así el formulario
// no sirve para enviar correos a terceros). El registro no guarda datos personales.
const crypto = require('crypto');
const { cargar } = require('../lib/config');
const email = require('../lib/email');
const registro = require('../lib/registro');
const { yaAvisado, olvidarAviso } = require('./lead-perdido');

const MIN_MS = 3000;   // nadie rellena cuatro pasos en menos de 3 s
const DEDUP_SEG = 600; // el mismo teléfono en 10 min: un solo aviso (doble clic, recarga)

async function cuestionario(d) {
  const negocio = cargar();
  const resumen = { negocio: d.negocio, intereses: d.intereses, pagina: d.pagina };

  // Trampa para robots: campo invisible relleno o envío imposible de rápido.
  // Se responde como si nada (el robot no aprende qué le delata) y no se envía.
  if (d.trampa || d.ms < MIN_MS) {
    await registro.anota('cuestionario_descartado', { ...resumen, motivo: d.trampa ? 'trampa' : 'rapido' }).catch(() => {});
    return { ok: true };
  }

  // En la caché no se guarda el teléfono tal cual: solo su huella (sha256).
  const clave = 'cuest:' + crypto.createHash('sha256').update(d.telefono.replace(/\D/g, '')).digest('hex').slice(0, 32);
  if (await yaAvisado(clave, DEDUP_SEG)) {
    await registro.anota('cuestionario', { ...resumen, enviado: false, duplicado: true }).catch(() => {});
    return { ok: true };
  }

  const dest = process.env.EMAIL_AVISOS || negocio.emailAvisos;
  try {
    if (!dest) throw new Error('sin destinatario (EMAIL_AVISOS / emailAvisos)');
    const p = email.plantillaCuestionario(d);
    const r = await email.enviar({ para: dest, asunto: p.asunto, texto: p.texto });
    if (!r || !r.enviado) throw new Error('correo sin configurar');
  } catch (e) {
    await olvidarAviso(clave);
    console.error('[cuestionario] no se pudo enviar el aviso:', e.message);
    await registro.anota('cuestionario', { ...resumen, enviado: false }).catch(() => {});
    const err = new Error('No hemos podido enviarlo ahora mismo. Escríbenos por WhatsApp y lo vemos al momento.');
    err.code = 503;
    throw err;
  }
  await registro.anota('cuestionario', { ...resumen, enviado: true }).catch(() => {});
  return { ok: true };
}

module.exports = { cuestionario };
