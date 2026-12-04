// Cuestionario por pasos de la web: la lista cerrada de opciones. Del navegador solo
// llegan los ids; aquí se traducen a etiquetas (nada de texto libre en el asunto del
// correo). cuestionario.js (navegador) tiene las mismas ids: prueba-backend.js
// comprueba que coinciden.
const OPCIONES = {
  negocio: {
    reformas: 'Reformas y construcción',
    piscinas: 'Piscinas',
    solar: 'Placas solares e instalaciones',
    clinica: 'Clínica o centro de salud',
    pilates: 'Pilates, gimnasio o centro deportivo',
    restaurante: 'Restaurante u hostelería',
    hotel: 'Hotel o alojamiento',
    inmobiliaria: 'Inmobiliaria',
    comercio: 'Comercio o tienda',
    despacho: 'Despacho o servicios profesionales',
    otro: 'Otro',
  },
  intereses: {
    escapan: 'Se me escapan clientes: llamadas o WhatsApps sin contestar',
    presupuestos: 'Mando presupuestos y luego nadie los sigue',
    crm: 'Llevo clientes, ventas y facturas en Excel, papel o de memoria',
    web: 'Mi web no me trae clientes, o no tengo web',
    horas: 'Pierdo horas en tareas repetitivas',
    resenas: 'Quiero más reseñas y que los clientes vuelvan',
    auditoria: 'No sé qué me frena: que alguien lo mire',
  },
  equipo: { '1': 'Solo yo', '2-5': '2 a 5', '6-15': '6 a 15', '16+': 'Más de 15' },
  plazo: { ya: 'Cuanto antes', '1-3m': 'En 1-3 meses', mirando: 'Solo estoy mirando' },
};

// Qué servicio encaja con cada cosa marcada (para que el aviso diga por dónde empezar).
const ENCAJA = {
  escapan: ['Asistente de WhatsApp y recepcionista telefónica', '/asistente-whatsapp-ia · /recepcionista-telefonica-ia'],
  presupuestos: ['CRM a medida (seguimiento de presupuestos)', '/crm-a-medida'],
  crm: ['CRM a medida', '/crm-a-medida'],
  web: ['Página web', '/paginas-web'],
  horas: ['Automatización e IA', '/automatizacion-ia'],
  resenas: ['Automatización e IA (reseñas y fidelización)', '/automatizacion-ia'],
  auditoria: ['Auditoría de negocio', '/auditoria-negocio'],
};

// Teléfono normalizado para los duplicados y el enlace de WhatsApp: solo cifras, sin 00
// delante y con 34 delante si quedan 9 (611 22 33 44, +34 611223344 y 0034611223344 son
// el mismo).
function telefonoNormal(t) {
  const d = String(t || '').replace(/\D/g, '').replace(/^00/, '');
  return d.length === 9 ? '34' + d : d;
}

module.exports = { OPCIONES, ENCAJA, telefonoNormal };
