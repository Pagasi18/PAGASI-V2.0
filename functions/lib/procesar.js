/* Lo que pasa con cada mensaje que llega por el webhook (WhatsApp o Instagram). Todo lo externo
   entra por `deps` (bases de las dos companias, Storage, Meta, el cerebro, la hora), asi el flujo
   completo se prueba con piezas falsas (tests/t_whatsapp_webhook.js).

   WhatsApp = cobranza. La conversacion vive en la compania donde esta el cliente (el telefono se
   busca en indice_clientes de la 26 y despues de la 18); un numero que no es cliente se guarda en
   la 26. Id 'wa:' + telefono E.164.
   Instagram = ventas. Siempre en la 26 (la que vende), id 'ig:' + IGSID, sin ledger: el briefing
   es el catalogo y como solicitar; si quiere comprar queda un lead para el equipo.
   El id de cada mensaje es el id de Meta, asi un reenvio del webhook no se procesa dos veces.   */
'use strict';
const briefing = require('./briefing');
const { cedulaLimpia } = require('./cerebro');
const ventas = require('./ventas');

const EMPRESAS = ['26', '18'];
const CORTESIA = 'Disculpa, en este momento no puedo responderte bien. Un asesor de Pagasi te escribe en breve por aquí mismo.';
// Si el cerebro sigue caido (p. ej. sin saldo en OpenAI), la disculpa se manda UNA vez por
// conversacion: si el ultimo mensaje del asistente ya fue la disculpa hace menos de 12 h, no se
// repite (19-oct-2026: una persona recibio cuatro seguidas). La conversacion queda en atencion 'error'.
function yaDisculpado(historial, ahora) {
  const ult = [...(historial || [])].reverse().find(m => m && m.autor !== 'cliente' && m.direccion === 'saliente');
  return !!(ult && ult.autor === 'asistente' && ult.texto === CORTESIA && Date.parse(ahora) - Date.parse(ult.hora || 0) < 12 * 3600 * 1000);
}
const ACK_COMPROBANTE = '¡Gracias! Recibí tu comprobante y lo pasé al equipo de Pagasi para confirmarlo. En cuanto lo registren te aviso por aquí.';
// Con el recibo leido, se le dice al cliente lo que se anoto: queda recibido, sin confirmar
function ackRecibo(l) {
  if (l && !l.esComprobante) return 'Recibí tu imagen, pero no logro ver un pago en ella. Se la paso al equipo de Pagasi para que la revise; si era otra, envíame la foto del comprobante.';
  if (!l || !l.monto) return ACK_COMPROBANTE;
  const cifra = (l.moneda === 'BS' ? 'Bs. ' : '$') + l.monto.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `¡Gracias! Recibí tu comprobante por ${cifra}${l.referencia ? ', referencia ' + l.referencia : ''}. Queda como recibido, sin confirmar, hasta que el equipo de Pagasi lo revise. Te aviso por aquí.`;
}
const RAZON_A_ATENCION = { pide_persona: 'pide_persona', queja: 'queja', comprobante: 'comprobante', no_puede_pagar: 'pide_persona', descuento: 'pide_persona', no_cliente: 'pide_persona', lead: 'lead', otro: 'pide_persona' };

// Lo que escribe la persona en el chat y Paola anota (nombre, dirección, fiador…) se muestra en varias pantallas:
// sin los caracteres que podrían armar código en el navegador (auditoría del 24-oct-2026, A4)
function sinPeligro(v) { return String(v == null ? '' : v).replace(/[<>"'`\\&]/g, '').replace(/\s+/g, ' ').trim(); }
function telDe(waId) { const d = String(waId || '').replace(/\D/g, ''); return d ? '+' + d : ''; }
// La extensión del archivo que se guarda: por su tipo; si no se conoce, por el nombre que traía (un .docx ya no queda como .jpg)
const EXT_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf',
  'audio/ogg': 'ogg', 'audio/opus': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/amr': 'amr', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm',
  'video/mp4': 'mp4', 'video/3gpp': '3gp', 'video/quicktime': 'mov', 'video/webm': 'webm',
  'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.ms-excel': 'xls', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx', 'text/plain': 'txt', 'text/csv': 'csv' };
function extDe(mime, nombre) {
  const m = String(mime || '').split(';')[0].trim().toLowerCase();
  if (EXT_MIME[m]) return EXT_MIME[m];
  const x = /\.([a-z0-9]{1,5})$/i.exec(String(nombre || ''));
  if (x) return x[1].toLowerCase();
  return /^audio\//.test(m) ? 'ogg' : /^video\//.test(m) ? 'mp4' : (!m || /^image\//.test(m)) ? 'jpg' : 'bin';
}
function textoLista(m) { return m.texto || ({ imagen: '📷 Imagen', audio: m.medio && m.medio.voz ? '🎤 Nota de voz' : '🎤 Audio', documento: '📄 Documento', video: '🎬 Video', sticker: '🙂 Sticker', publicacion: '📌 Compartió una publicación', historia: '📣 Te mencionó en una historia', adjunto: '📎 Adjunto' })[m.tipo] || 'Mensaje'; }
// Sin los campos vacíos (Firestore no acepta undefined y no hace falta guardar '' ni false)
const limpio = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false));
// Lo que manda la persona se guarda en Storage para verlo o escucharlo en el panel (23-nov-2026: "no me deja… notas
// de voz"). Meta solo deja bajar un archivo de WhatsApp durante 7 días, y los enlaces de Instagram vencen en horas.
const TOPE_MEDIO = 25 * 1024 * 1024;
// El nombre del archivo sale del FINAL del id del mensaje: los ids de Instagram miden unos 164 caracteres y son iguales
// hasta el 89, así que con el principio todos los archivos de una persona caían en la misma ruta y se pisaban
// (revisión del 23-nov-2026; pasaba con las fotos desde el 24-oct).
function idCorto(metaId) { return String(metaId || '').replace(/[^\w.-]/g, '_').slice(-80) || 'sin-id'; }
function rutaMedio(carpeta, quien, metaId, mime, nombre) { return carpeta + '/' + (String(quien || '').replace(/[^\w.-]/g, '_') || 'sin') + '/' + idCorto(metaId) + '.' + extDe(mime, nombre); }
async function guardarMedioWa(deps, { empresa, tel, msgRef, m, em }) {
  try {
    const b = await ((em && em.bajarMedio) ? em : deps.meta).bajarMedio(m.medio.id, TOPE_MEDIO);
    const ruta = rutaMedio('redes_whatsapp', String(tel).replace('+', ''), m.metaId, b.mime, m.medio.nombre);
    const url = await deps.storage(empresa).subir(ruta, b.bytes, b.mime);
    const medio = limpio({ id: m.medio.id, url, path: ruta, mime: b.mime, nombre: m.medio.nombre, voz: m.medio.voz });
    await msgRef.set({ medio }, { merge: true });
    return medio;
  } catch (e) { deps.log('medio-fallo', { tipo: m.tipo, codigo: (e && e.codigo) || '', error: String(e && e.message || e).slice(0, 120) }); return null; }
}

async function docs(q) { const s = await q.get(); return (s.docs || []).map(d => Object.assign({ id: d.id }, d.data())); }

// En que compania esta este telefono (y que cliente es). Primero indice_clientes; como ese indice se llena a
// mano (portal "normalizar"), tambien se busca en las fichas por telefono (21-oct-2026: 75 clientes con credito
// no estaban). Entre todas las fichas con ese telefono gana la que tiene un credito vivo.
const telClave = t => { const d = String(t || '').replace(/\D/g, ''); return d.length >= 10 ? '+58' + d.slice(-10) : ''; };
const _fichas = new WeakMap();   // base -> { t, mapa: telefono -> [clienteId] }, 10 minutos
async function fichasPorTelefono(db, forzar) {
  const c = _fichas.get(db); if (!forzar && c && Date.now() - c.t < 10 * 60 * 1000) return c.mapa;
  const mapa = new Map();
  for (const x of await docs(db.collection('clientes'))) {
    if (x.eliminado) continue;
    new Set([x.telE164, x.tel, x.wa].map(telClave).filter(Boolean)).forEach(k => { if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(String(x.id)); });
  }
  _fichas.set(db, { t: Date.now(), mapa });
  return mapa;
}
async function tieneCreditoVivo(db, clienteId) {
  return (await docs(db.collection('creditos').where('clienteId', '==', clienteId))).some(c => !c.eliminado && ['activo', 'mora'].includes(c.estado));
}
async function ubicar(deps, tel) {
  const cands = [], k = telClave(tel);
  const sumar = (empresa, clienteId) => { if (clienteId && !cands.some(x => x.empresa === empresa && x.clienteId === clienteId)) cands.push({ empresa, clienteId }); };
  for (const emp of EMPRESAS) {
    const db = deps.bases[emp]; if (!db) continue;
    const d = await db.collection('indice_clientes').doc(tel).get();
    if (d.exists && d.data() && d.data().clienteId) sumar(emp, String(d.data().clienteId));
  }
  // Con la copia en memoria (10 min); si no aparece, se vuelve a leer al momento (cliente recien creado)
  for (const forzar of [false, true]) {
    let hallados = 0;
    for (const emp of EMPRESAS) {
      const db = deps.bases[emp]; if (!db || !k) continue;
      try { const ids = (await fichasPorTelefono(db, forzar)).get(k) || []; hallados += ids.length; ids.forEach(id => sumar(emp, id)); } catch (e) { /* sin fichas: queda el indice */ }
    }
    if (hallados || !k) break;
  }
  for (const c of cands) { try { if (await tieneCreditoVivo(deps.bases[c.empresa], c.clienteId)) return c; } catch (e) { /* sigue */ } }
  return cands[0] || { empresa: '26', clienteId: '' };
}

// Ficha y creditos del cliente, ya convertidos a cifras para el briefing
async function contexto(deps, empresa, clienteId, hoy) {
  const db = deps.bases[empresa];
  if (!clienteId) return { cliente: null, creditos: [], credActivo: null, comprobantesPendientes: 0 };
  const c = await db.collection('clientes').doc(clienteId).get();
  const cliente = c.exists ? Object.assign({ id: c.id }, c.data()) : null;
  const creds = (await docs(db.collection('creditos').where('clienteId', '==', clienteId))).filter(x => !x.eliminado && !['cancelado', 'pendiente_revision'].includes(x.estado));
  const estados = [];
  for (const cr of creds) {
    const pagos = (await docs(db.collection('pagos').where('cred', '==', cr.id))).filter(p => !p.eliminado);
    const e = briefing.estadoCredito(cr, pagos, hoy);
    if (e) estados.push(e);
  }
  const vivos = estados.filter(e => !e.completado);
  const comp = (await docs(db.collection('comprobantes').where('clienteId', '==', clienteId))).filter(x => x.estado === 'pendiente').length;
  return { cliente, creditos: estados, credActivo: vivos[0] || null, comprobantesPendientes: comp };
}

// Las dos líneas de Ventas van a la misma bandeja. El ID de Meta prevalece sobre el formato visible.
const NUMERO_VENTAS_ID = '1415108271676379';
const NUMERO_VENTAS_WEB_ID = '1008287572377548';
const LINEAS_VENTAS = Object.freeze({
  [NUMERO_VENTAS_ID]: '4142719914',
  [NUMERO_VENTAS_WEB_ID]: '4242177798'
});
function lineaVentas(deps, m) {
  const id = String(m.numeroId || '').trim();
  if (Object.hasOwn(LINEAS_VENTAS, id)) return id;
  if (id && id === deps.numeroCobranzaId) return '';
  const nacional = v => String(v || '').replace(/\D/g, '').replace(/^(?:58|0)/, '');
  const visible = nacional(m.telefonoNegocio);
  if (!visible) return '';
  const linea = Object.keys(LINEAS_VENTAS).find(k => LINEAS_VENTAS[k] === visible);
  if (linea) return linea;
  return visible === nacional(deps.cfg?.numeros?.ventas) ? NUMERO_VENTAS_ID : '';
}
function areaDe(deps, m) { return lineaVentas(deps, m) ? 'ventas' : 'cobranza'; }

function canalDe(conv) { return (conv && conv.canal) || 'whatsapp'; }
function emisor(deps, canal, conv) {
  if (canal === 'instagram') return deps.metaIG;
  if (conv?.area === 'ventas' && deps.metaPara) {
    return deps.metaPara(lineaVentas(deps, conv) || NUMERO_VENTAS_ID);
  }
  return deps.meta;
}
function destino(conv) { return canalDe(conv) === 'instagram' ? conv.igsid : conv.telE164; }

// Redes sociales (22-oct-2026): cada asistente se puede apagar por canal. Apagada, el mensaje igual
// llega al panel (con sus no leidos) y lo responde el equipo. La calidad escoge el modelo de OpenAI.
function responde(deps, donde) { const r = deps.cfg && deps.cfg.responde; return !r || r[donde] !== false; }
function calidadDe(deps, area) { const c = deps.cfg && deps.cfg.calidad; return (c && c[area]) || 'normal'; }

async function procesarMensaje(deps, m) {
  if ((m.canal || 'whatsapp') === 'instagram') return procesarInstagram(deps, m);
  const tel = telDe(m.de); if (!tel) return { saltado: 'sin-telefono' };
  const ahora = deps.ahora(), hoy = deps.hoy();
  const u = await ubicar(deps, tel);
  const db = deps.bases[u.empresa];
  // Cada numero con su propia conversacion: Paola y Patricia no leen lo que hablo la otra (Adam, 1-nov-2026)
  const numeroVentasId = lineaVentas(deps, m);
  const area = numeroVentasId ? 'ventas' : 'cobranza';
  const convId = (area === 'ventas' ? 'wav:' : 'wa:') + tel;
  const convRef = db.collection('conversaciones').doc(convId);
  const msgRef = convRef.collection('mensajes').doc(m.metaId);
  const entrante = { metaId: m.metaId, direccion: 'entrante', autor: 'cliente', tipo: m.tipo, texto: m.texto || '', medio: m.medio ? Object.assign({ id: m.medio.id, mime: m.medio.mime }, limpio({ nombre: m.medio.nombre, voz: m.medio.voz })) : null, estado: 'recibido', hora: m.hora || ahora };
  const numeroId = numeroVentasId || m.numeroId;
  if (numeroId) entrante.numeroId = numeroId;
  if (numeroVentasId === NUMERO_VENTAS_WEB_ID) {
    const anterior = await db.collection('conversaciones').doc('wa:' + tel).collection('mensajes').doc(m.metaId).get();
    if (anterior.exists) return { saltado: 'repetido', empresa: u.empresa };
  }
  try { await msgRef.create(entrante); } catch (e) { return { saltado: 'repetido', empresa: u.empresa }; }

  const convSnap = await convRef.get();
  const conv = convSnap.exists && convSnap.data().canal !== 'whatsapp_archivado' ? convSnap.data() : null;
  const ctx = await contexto(deps, u.empresa, u.clienteId, hoy);
  const base = { canal: 'whatsapp', area, telE164: tel, nombre: (conv && conv.nombre) || m.nombre || (ctx.cliente && ctx.cliente.nombre) || tel, clienteId: u.clienteId || (conv && conv.clienteId) || '', clienteNombre: (ctx.cliente && ctx.cliente.nombre) || (conv && conv.clienteNombre) || '',
    cred: ctx.credActivo ? ctx.credActivo.id : ((conv && conv.cred) || ''), modo: (conv && conv.modo) || 'bot', noLeidos: ((conv && conv.noLeidos) || 0) + 1, ultimoMensaje: textoLista(m), ultimoMensajeHora: entrante.hora, ultimoEntranteHora: entrante.hora, ultimoEntranteId: m.metaId, ultimoAutor: 'cliente', actualizado: ahora, empresa: u.empresa };
  if (numeroId) base.numeroId = numeroId;
  if (!conv) base.creado = ahora;
  await convRef.set(base, { merge: true });
  deps.log('entrante', { canal: 'whatsapp', area, empresa: u.empresa, tipo: m.tipo, cliente: !!u.clienteId });
  const emWa = emisor(deps, 'whatsapp', base);
  if (emWa.marcarLeido) emWa.marcarLeido(m.metaId).catch(() => {});
  // En cobranza la foto o el documento sigue su camino de comprobante (más abajo); todo lo demás —y todo lo que
  // llega al WhatsApp de ventas— se guarda aquí, antes de que conteste la asistente
  // La descarga corre A LA PAR de lo que sigue (no retrasa la respuesta de la asistente) y se espera al final:
  // guardarMedioWa nunca falla hacia afuera
  const pMedio = (m.medio && m.medio.id && (area === 'ventas' || !(m.tipo === 'imagen' || m.tipo === 'documento'))) ? guardarMedioWa(deps, { empresa: u.empresa, tel, msgRef, m, em: emWa }) : null;
  try {

  // VENTAS por WhatsApp: el mismo asistente que en Instagram, ya con el telefono de la persona
  if (area === 'ventas') {
    if (base.modo === 'humano') return { empresa: u.empresa, area, callado: true };
    if (!responde(deps, 'whatsappVentas')) return { empresa: u.empresa, area, callado: true, apagada: true };
    return await responderVentas(deps, { db, convRef, conv, base, canal: 'whatsapp', hoy, ahora, nombrePerfil: m.nombre, usuario: '', telefono: tel.replace('+', ''), leadId: 'wa:' + tel, convId, empresa: u.empresa, entranteId: m.metaId });
  }

  // Una imagen o un documento: posible comprobante. Se guarda y se le pasa al equipo.
  if (m.medio && (m.tipo === 'imagen' || m.tipo === 'documento')) {
    let medio = null, leido = null;
    try {
      const b = await deps.meta.bajarMedio(m.medio.id, TOPE_MEDIO);
      const ruta = 'comprobantes_whatsapp/' + tel.replace('+', '') + '/' + m.metaId + '.' + extDe(b.mime, m.medio.nombre);
      const url = await deps.storage(u.empresa).subir(ruta, b.bytes, b.mime);
      medio = Object.assign({ url, path: ruta, mime: b.mime }, limpio({ nombre: m.medio.nombre }));
      await msgRef.set({ medio }, { merge: true });
      if (u.clienteId && deps.cerebro && deps.cerebro.leerComprobante) { try { leido = await deps.cerebro.leerComprobante({ bytes: b.bytes, mime: b.mime }); } catch (e) { deps.log('recibo-fallo', { error: String(e && e.message || e).slice(0, 120) }); } }
    } catch (e) { deps.log('medio-fallo', { error: String(e && e.message || e).slice(0, 120) }); }
    // Solo entra a la lista de Cobranza lo que puede ser un pago (Adam, 3-dic-2026: la lista se llenó de cédulas y
    // recaudos). Una foto que la lectura dice que NO es un comprobante se queda en el chat, donde el equipo ya la ve.
    // Si la lectura falló (leido nulo) sí entra: mejor revisarla que perder un pago.
    // Y solo una foto o un PDF pueden ser un comprobante: un Excel, un Word o cualquier otro archivo no entra.
    if (u.clienteId && medio && /^(image\/|application\/pdf)/i.test(String(medio.mime || '')) && !(leido && !leido.esComprobante)) {
      // El mismo recibo mandado dos veces no debe registrarse dos veces: se marca para el equipo
      const refLeida = leido && leido.referencia;
      const repetido = !!refLeida && (await docs(db.collection('comprobantes').where('clienteId', '==', u.clienteId))).some(x => x.referencia === refLeida && x.estado !== 'rechazado');
      // El id sale del mensaje de WhatsApp: si Meta entrega el mismo mensaje dos veces, no se crea dos veces
      await db.collection('comprobantes').doc('wa-' + String(m.metaId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(-90)).set({ referenciaRepetida: repetido, clienteId: u.clienteId, clienteNombre: (ctx.cliente && ctx.cliente.nombre) || '', credId: ctx.credActivo ? ctx.credActivo.id : '', monto: leido && leido.esComprobante && leido.moneda !== 'BS' ? leido.monto : null, fecha: (leido && leido.fecha) || hoy, metodo: 'WhatsApp', referencia: (leido && leido.referencia) || '', leido: leido ? { esComprobante: leido.esComprobante, monto: leido.monto, moneda: leido.moneda, fecha: leido.fecha, referencia: leido.referencia, banco: leido.banco } : null, montoDicho: m.montoDicho || '', fotoUrl: medio.url, fotoPath: medio.path, estado: 'pendiente', origen: 'whatsapp', creadoEn: ahora, telE164: tel });
    }
    await convRef.set({ atencion: 'comprobante', actualizado: ahora }, { merge: true });
    if (base.modo === 'bot' && responde(deps, 'whatsappCobranza')) await responder(deps, convRef, base, u.clienteId ? ackRecibo(leido) : 'Recibí tu imagen. ¿Me dices tu nombre y si tienes un crédito con Pagasi? Un asesor te atiende en breve.', ahora, { resumen: 'Mandó una imagen (posible comprobante).' });
    return { empresa: u.empresa, comprobante: true };
  }

  // Con una persona atendiendo, el asistente se calla; y si Patricia esta apagada, tambien
  if (base.modo === 'humano') return { empresa: u.empresa, callado: true };
  if (!responde(deps, 'whatsappCobranza')) return { empresa: u.empresa, callado: true, apagada: true };

  // El cerebro
  const historial = await ultimosMensajes(convRef, 60, conv && conv.historialDesde);
  const freno = frenado(historial, ahora);
  if (freno) { deps.log('frenado', { canal: 'whatsapp', area: 'cobranza', motivo: freno }); await convRef.set({ atencion: 'revisar', actualizado: ahora }, { merge: true }); return { empresa: u.empresa, frenado: freno }; }
  const hablaron = yaHablaron(historial, ahora);
  const sistema = briefing.armar({ tasaEuro: deps.cfg.tasaEuro, fechaEuro: deps.cfg.fechaEuro, empresa: (deps.cfg.empresaNombre || {})[u.empresa] || 'Pagasi', cliente: ctx.cliente, creditos: ctx.creditos, instrucciones: deps.cfg.instrucciones, datosPago: u.empresa === '26' ? deps.cfg.datosPago26 : deps.cfg.datosPago, hoy, nombrePerfil: m.nombre, promesa: conv && conv.borrador && conv.borrador.tipo === 'promesa' ? conv.borrador : null, comprobantesPendientes: ctx.comprobantesPendientes, yaHablaron: hablaron });
  let r;
  try { r = await deps.cerebro.pensar({ sistema, mensajes: historial, calidad: calidadDe(deps, 'cobranza'), area: 'cobranza' }); }
  catch (e) {
    deps.log('cerebro-fallo', { error: String(e && e.message || e).slice(0, 160) });
    if (yaDisculpado(historial, ahora)) { await convRef.set({ atencion: 'error', actualizado: ahora }, { merge: true }); return { empresa: u.empresa, cerebro: 'fallo', disculpa: 'omitida' }; }
    await responder(deps, convRef, base, CORTESIA, ahora, { atencion: 'error' });
    return { empresa: u.empresa, cerebro: 'fallo' };
  }
  if (await llegoOtro(convRef, m.metaId)) { deps.log('rafaga', { canal: 'whatsapp', area: 'cobranza' }); return { empresa: u.empresa, rafaga: true }; }
  const cambios = {};
  if (r.summary) cambios.resumen = r.summary;
  if (r.draft && r.draft.tipo === 'promesa') cambios.borrador = r.draft;
  if (!u.clienteId) { r.handoff = true; r.handoffReason = r.handoffReason || 'no_cliente'; }
  if (r.handoff) cambios.atencion = RAZON_A_ATENCION[r.handoffReason] || 'pide_persona';
  if (cambios.atencion && !(conv && conv.atencion)) cambios.atencionDesde = ahora;   // desde cuándo espera a una persona
  await responder(deps, convRef, base, hablaron && ctx.cliente ? briefing.sinNombre(r.reply, ctx.cliente.nombre) : r.reply, ahora, cambios);
  return { empresa: u.empresa, respondido: true, handoff: !!r.handoff, draft: r.draft || null };
  } finally { if (pMedio) await pMedio; }
}

// Instagram: ventas. Siempre en la 26, sin cliente ni ledger.
async function procesarInstagram(deps, m) {
  const igsid = String(m.de || '').trim(); if (!igsid) return { saltado: 'sin-remitente' };
  if (!deps.metaIG) return { saltado: 'instagram-no-configurado' };
  const ahora = deps.ahora(), hoy = deps.hoy(), db = deps.bases['26'];
  const convRef = db.collection('conversaciones').doc('ig:' + igsid);
  const msgRef = convRef.collection('mensajes').doc(m.metaId);
  const entrante = { metaId: m.metaId, direccion: 'entrante', autor: 'cliente', tipo: m.tipo, texto: m.texto || '', medio: m.medio ? { url: m.medio.url, mime: m.medio.mime || '', tipoMeta: m.medio.tipoMeta || '' } : null, estado: 'recibido', hora: m.hora || ahora };
  try { await msgRef.create(entrante); } catch (e) { return { saltado: 'repetido', empresa: '26', canal: 'instagram' }; }
  // La foto (o la de la publicación compartida) se copia a Storage: el enlace de Meta vence en horas y después la
  // pantalla ya no la puede mostrar (24-oct-2026). Si falla, queda el enlace original.
  // 23-nov-2026: también los audios (notas de voz), los videos y los archivos, para escucharlos y verlos en el panel
  // Corre a la par de la respuesta de Paola y se espera al final. Un reel o una publicación de video que la persona
  // comparte no se copia (es público y pesa mucho): solo los videos que manda ella.
  const copiar = deps.bajarUrl && entrante.medio && entrante.medio.url && ['imagen', 'publicacion', 'audio', 'video', 'documento'].includes(m.tipo) && !(m.tipo === 'video' && entrante.medio.tipoMeta && entrante.medio.tipoMeta !== 'video');
  const pCopia = !copiar ? null : (async () => {
    try {
      const b = await deps.bajarUrl(entrante.medio.url, TOPE_MEDIO);
      const foto = m.tipo === 'imagen' || m.tipo === 'publicacion', mime = String((b && b.mime) || '');
      // cada tipo con lo suyo (una página de error de Meta no se guarda como si fuera el audio)
      const sirve = foto ? /^image\//.test(mime) && b.bytes.length <= 8 * 1024 * 1024 : (m.tipo === 'audio' ? /^(audio|video)\//.test(mime) : m.tipo === 'video' ? /^video\//.test(mime) : /^(application\/(pdf|msword|vnd\.)|text\/(plain|csv))/.test(mime)) && b.bytes.length <= TOPE_MEDIO;
      if (b && b.bytes && sirve) {
        const ruta = 'redes_instagram/' + igsid + '/' + idCorto(m.metaId) + '.' + extDe(b.mime);
        const url = await deps.storage('26').subir(ruta, b.bytes, b.mime);
        await msgRef.set({ medio: { url, path: ruta, mime: b.mime, original: entrante.medio.url, tipoMeta: entrante.medio.tipoMeta } }, { merge: true });
      }
    } catch (e) { deps.log('medio-ig-fallo', { error: String(e && e.message || e).slice(0, 120) }); }
  })();
  try {

  const convSnap = await convRef.get();
  const conv = convSnap.exists ? convSnap.data() : null;
  let perfil = { nombre: (conv && conv.nombre) || '', usuario: (conv && conv.usuario) || '' };
  if (!conv || (!conv.usuario && !conv.nombre)) { try { const p = await deps.metaIG.perfil(igsid); perfil = { nombre: p.nombre || perfil.nombre, usuario: p.usuario || perfil.usuario }; } catch (e) { /* sin perfil, no pasa nada */ } }
  const base = { canal: 'instagram', area: 'ventas', igsid, usuario: perfil.usuario || '', nombre: perfil.nombre || (perfil.usuario ? '@' + perfil.usuario : 'Instagram'), telE164: '', clienteId: '', clienteNombre: '', cred: '',
    modo: (conv && conv.modo) || 'bot', noLeidos: ((conv && conv.noLeidos) || 0) + 1, ultimoMensaje: textoLista(m), ultimoMensajeHora: entrante.hora, ultimoEntranteHora: entrante.hora, ultimoEntranteId: m.metaId, ultimoAutor: 'cliente', actualizado: ahora, empresa: '26' };
  if (!conv) base.creado = ahora;
  await convRef.set(base, { merge: true });
  deps.log('entrante', { canal: 'instagram', tipo: m.tipo });
  if (deps.metaIG.marcarLeido) deps.metaIG.marcarLeido(igsid).catch(() => {});
  if (base.modo === 'humano') return { empresa: '26', canal: 'instagram', callado: true };
  if (!responde(deps, 'instagram')) return { empresa: '26', canal: 'instagram', callado: true, apagada: true };

  return await responderVentas(deps, { db, convRef, conv, base, canal: 'instagram', hoy, ahora, nombrePerfil: perfil.nombre, usuario: perfil.usuario, telefono: '', leadId: 'ig:' + igsid, empresa: '26', entranteId: m.metaId });
  } finally { if (pCopia) await pCopia; }
}

// El asistente de ventas (WhatsApp o Instagram): briefing con el catalogo, respuesta, y el lead
// si la persona quiere comprar. Por WhatsApp el telefono ya se sabe y queda en el lead.
// Enlaces (20-oct-2026): uno por conversacion y solo si lo piden. Si el modelo mete uno de mas, se
// quita la frase que lo lleva (si queda algo que decir). Lo pedido: link, página, web, fotos, formulario.
const TIENE_ENLACE = /(https?:\/\/|www\.|pagasi\.io)/i;
const PIDE_ENLACE = /link|enlace|p[aá]gina|web|foto|imagen|formulario|d[oó]nde (lo )?(lleno|relleno|aplico|solicito)|cat[aá]logo|calculadora|simular|mi cuenta|saldo/i;
function recortarEnlaces(texto, o) {
  const t = String(texto || ''); if (!TIENE_ENLACE.test(t)) return t;
  const pidio = o && o.pedido && PIDE_ENLACE.test(String(o.pedido.texto || ''));
  if (pidio && !(o && o.yaEnlace)) {
    // Lo pidio y es el primero: se deja solo el primer enlace
    let visto = false;
    return t.split(/(?<=[.!?])\s+|\n+/).filter(f => { if (!TIENE_ENLACE.test(f)) return true; if (visto) return false; visto = true; return true; }).join(' ').replace(/\s{2,}/g, ' ').trim() || t;
  }
  if (pidio) return t;   // ya hubo uno, pero lo pide otra vez: se respeta
  const sin = t.split(/(?<=[.!?])\s+|\n+/).filter(f => !TIENE_ENLACE.test(f)).join('\n').trim();
  return sin.length >= 15 ? sin : t;
}

// ¿La respuesta repite uno de los 2 últimos mensajes de Paola? (misma pregunta final o >60% de las mismas palabras)
const palabras = t => new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter(w => w.length > 3));
const preguntaFinal = t => { const m = String(t || '').match(/¿[^?¿]*\?\s*$/); return m ? m[0].toLowerCase().replace(/\s+/g, ' ').trim() : ''; };
function repite(texto, historial) {
  const previos = (historial || []).filter(m => m && m.autor === 'asistente').slice(-2).map(m => m.texto || '');
  const a = palabras(texto), qa = preguntaFinal(texto);
  return previos.some(p => { if (qa && qa === preguntaFinal(p)) return true; const b = palabras(p); if (!a.size || !b.size) return false; let comun = 0; a.forEach(w => { if (b.has(w)) comun++; }); return comun / Math.min(a.size, b.size) > 0.6; });
}

// Los ÚLTIMOS mensajes de la conversación, en orden cronológico. Firestore con orderBy asc + limit da
// los PRIMEROS: con eso, pasados 40 mensajes Paola no veía lo nuevo (20-oct-2026, Liz Ospina).
// desde (conv.historialDesde): lo anterior no se le pasa al asistente; sirve para empezar una prueba de cero sin borrar nada
async function ultimosMensajes(convRef, n, desde) {
  const s = await docs(convRef.collection('mensajes').orderBy('hora', 'desc').limit(n || 60));
  return s.filter(m => !desde || String(m.hora || '') >= desde).sort((a, b) => String(a.hora || '').localeCompare(String(b.hora || '')));
}

// Patricia o Paola ya le escribió en las últimas 12 horas: el nombre y el saludo solo van al empezar (Adam, 1-nov-2026)
function yaHablaron(historial, ahora) {
  const desde = new Date(new Date(ahora).getTime() - 12 * 3600000).toISOString();
  return (historial || []).some(m => m.direccion === 'saliente' && String(m.hora || '') >= desde);
}

// Freno: Paola no manda mas de 3 mensajes en 10 minutos ni 20 en 24 horas a la misma conversacion
// (20-oct-2026: una tienda de cestas con bot mando 14 imagenes seguidas y Paola contesto las 14).
// Si se pasa, el mensaje entrante se guarda, la conversacion queda en atencion 'revisar' y se calla.
// 20-oct: con 3 y luego 8 en 10 min calló conversaciones reales que escribían rápido. Las ráfagas ya
// se contestan una sola vez (llegoOtro), así que el freno queda solo para bots que responden en bucle.
// 20-oct 11:10: una clienta real (Althea) llegó a 15 respuestas en 10 min conversando. Un bot en bucle
// va mucho más rápido (la tienda de cestas: 14 en 2 min), así que el freno mide ritmo: 10 en 3 minutos.
const FRENO = { porVentana: 10, ventanaMs: 3 * 60 * 1000, porDia: 80 };
// Ráfagas: si mientras Paola pensaba entró otro mensaje de la misma persona, esta respuesta se
// descarta; la del mensaje nuevo sale con todo el contexto. Así a 5 mensajes seguidos se contesta 1 vez.
async function llegoOtro(convRef, entranteId) {
  if (!entranteId) return false;
  try { const d = await convRef.get(); const u = d.exists ? (d.data() || {}).ultimoEntranteId : ''; return !!u && u !== entranteId; } catch (e) { return false; }
}
function frenado(historial, ahora) {
  const t = Date.parse(ahora), salientes = (historial || []).filter(m => m && m.autor === 'asistente' && m.hora);
  const ventana = salientes.filter(m => t - Date.parse(m.hora) < FRENO.ventanaMs).length;
  const dia = salientes.filter(m => t - Date.parse(m.hora) < 24 * 3600 * 1000).length;
  return ventana >= FRENO.porVentana ? 'ventana' : (dia >= FRENO.porDia ? 'dia' : '');
}
async function responderVentas(deps, x) {
  const { db, convRef, conv, base, canal, hoy, ahora } = x;
  const historial = await ultimosMensajes(convRef, 60, conv && conv.historialDesde);
  const freno = frenado(historial, ahora);
  if (freno) {
    deps.log('frenado', { canal, area: 'ventas', motivo: freno });
    await convRef.set({ atencion: 'revisar', actualizado: ahora }, { merge: true });
    return { empresa: x.empresa, canal, area: 'ventas', frenado: freno };
  }
  let cat = { motos: [], cond: null, sedes: [] };
  try { cat = await deps.ventas(); } catch (e) { deps.log('catalogo-fallo', { error: String(e && e.message || e).slice(0, 120) }); }
  const yaEnlace = historial.some(m => m && m.autor !== 'cliente' && TIENE_ENLACE.test(String(m.texto || '')));
  const sistema = ventas.armarVentas({ tasaEuro: deps.cfg.tasaEuro, fechaEuro: deps.cfg.fechaEuro, instrucciones: deps.cfg.instruccionesVentas, motos: cat.motos, cond: cat.cond, sedes: cat.sedes, hoy, nombrePerfil: x.nombrePerfil, usuario: x.usuario, canal, telefono: x.telefono, esCliente: !!base.clienteId, yaEnlace });
  let r;
  try { r = await deps.cerebro.pensar({ sistema, mensajes: historial, calidad: calidadDe(deps, 'ventas'), area: 'ventas' }); if (r && r.reply) r.reply = recortarEnlaces(r.reply, { yaEnlace, pedido: [...historial].reverse().find(m => m && m.autor === 'cliente') }); }
  catch (e) {
    deps.log('cerebro-fallo', { canal, area: 'ventas', error: String(e && e.message || e).slice(0, 160) });
    if (yaDisculpado(historial, ahora)) { await convRef.set({ atencion: 'error', actualizado: ahora }, { merge: true }); return { empresa: x.empresa, canal, area: 'ventas', cerebro: 'fallo', disculpa: 'omitida' }; }
    await responder(deps, convRef, base, CORTESIA, ahora, { atencion: 'error' });
    return { empresa: x.empresa, canal, area: 'ventas', cerebro: 'fallo' };
  }
  // Si repite lo que ya dijo, se le pide otra vez que atienda lo último que escribió la persona
  if (r && r.reply && repite(r.reply, historial)) {
    const ultimo = [...historial].reverse().find(m => m && m.autor === 'cliente');
    deps.log('repeticion', { canal, area: 'ventas' });
    try { const r2 = await deps.cerebro.pensar({ calidad: calidadDe(deps, 'ventas'), area: 'ventas', sistema: sistema + `\n\nATENCIÓN: tu borrador repetía tu mensaje anterior. Responde a lo último que escribió la persona («${String(ultimo && ultimo.texto || '').slice(0, 300)}») sin repetir tu pregunta anterior.`, mensajes: historial }); if (r2 && r2.reply && !repite(r2.reply, historial)) r = Object.assign(r2, { reply: recortarEnlaces(r2.reply, { yaEnlace, pedido: ultimo }) }); } catch (e) { /* se queda la primera */ }
  }
  if (await llegoOtro(convRef, x.entranteId)) { deps.log('rafaga', { canal, area: 'ventas' }); return { empresa: x.empresa, canal, area: 'ventas', rafaga: true }; }
  const cambios = {};
  if (r.summary) cambios.resumen = r.summary;
  if (r.draft && r.draft.tipo === 'lead') {
    const previo = (conv && conv.borrador && conv.borrador.tipo === 'lead') ? conv.borrador : {};
    const lead = Object.assign({}, previo, Object.fromEntries(Object.entries(r.draft).filter(([, v]) => v)));   // lo nuevo completa lo que ya habia
    Object.keys(lead).forEach(k => { if (typeof lead[k] === 'string') lead[k] = sinPeligro(lead[k]); });   // viene del chat: sin < > " ' ` \ &
    if (!lead.telefono && x.telefono) lead.telefono = x.telefono;
    if (lead.cedula) lead.cedula = cedulaLimpia(lead.cedula);   // V-12345678, aunque el modelo la mande con puntos
    cambios.borrador = lead;
    cambios.atencion = 'lead';
    if (!conv || !conv.etapa) cambios.etapa = 'interesado';   // etapa del cliente (24-oct-2026)
    const clienteLead = await clienteDesdeLead(deps, db, { canal, convId: x.convId || x.leadId, base, conv, lead, resumen: r.summary, ahora, motos: cat.motos });
    if (clienteLead) { cambios.clienteLead = clienteLead; lead.clienteLead = clienteLead; }
    await db.collection('leads').doc(x.leadId).set(Object.assign({ canal, convId: x.convId || x.leadId, usuario: base.usuario || '', nombrePerfil: base.nombre || '', telE164: base.telE164 || '', clienteId: base.clienteId || '', estado: 'nuevo', creado: ahora }, lead, { actualizado: ahora, resumen: r.summary || '' }), { merge: true });
  } else if (r.handoff) cambios.atencion = RAZON_A_ATENCION[r.handoffReason] || 'pide_persona';
  if (cambios.atencion && !(conv && conv.atencion)) cambios.atencionDesde = ahora;   // desde cuándo espera a una persona
  const asignado = cambios.atencion ? await repartir(deps, conv, cambios.atencion) : '';
  if (asignado) { cambios.vendedor = asignado; cambios.asignadoEn = ahora; deps.log('reparto', { canal, area: 'ventas' }); }
  const nombreSabido = (conv && conv.borrador && conv.borrador.nombre) || x.nombrePerfil;
  await responder(deps, convRef, base, yaHablaron(historial, ahora) ? briefing.sinNombre(r.reply, nombreSabido) : r.reply, ahora, cambios);
  return { empresa: x.empresa, canal, area: 'ventas', respondido: true, handoff: !!r.handoff || !!(r.draft && r.draft.tipo === 'lead'), draft: r.draft || null };
}

// Lo que el equipo anota en una conversación desde el panel (Adam, 24-oct-2026: "arranca con todo"). Pasa por el
// servidor porque las Reglas no dejan escribir las conversaciones desde el navegador.
//  · nota: notas internas que solo ve el equipo (las últimas 50)
//  · etapa: nuevo → interesado → solicitud → aprobado → vendido (o perdido)
//  · calificar: 👍/👎 a una respuesta de la asistente; las calificadas se listan en config/asistenteCalidad
const ETAPAS = ['nuevo', 'interesado', 'solicitud', 'aprobado', 'vendido', 'perdido'];
async function accionConversacion(deps, { empresa, convId, accion, quien, texto, etapa, msgId, voto }) {
  const db = deps.bases[empresa]; if (!db) throw Object.assign(new Error('Compañía desconocida'), { codigo: 'empresa' });
  const ref = db.collection('conversaciones').doc(String(convId || ''));
  const d = await ref.get(); if (!d.exists) throw Object.assign(new Error('Conversación no encontrada'), { codigo: 'conversacion' });
  const conv = d.data(), canal = canalDe(conv), ahora = deps.ahora(), por = (quien && quien.nombre) || 'Equipo';
  if (!puedeCanal(quien, canal, empresa)) throw Object.assign(new Error('No tienes el canal ' + (canal === 'instagram' ? 'Instagram' : 'WhatsApp')), { codigo: 'permiso' });
  if (accion === 'nota') {
    const t = sinPeligro(texto).slice(0, 600); if (!t) throw Object.assign(new Error('La nota está vacía'), { codigo: 'texto' });
    const notas = (Array.isArray(conv.notas) ? conv.notas : []).concat([{ texto: t, por, hora: ahora }]).slice(-50);
    await ref.set({ notas }, { merge: true });
    return { notas };
  }
  if (accion === 'etapa') {
    if (!ETAPAS.includes(etapa)) throw Object.assign(new Error('Etapa desconocida'), { codigo: 'etapa' });
    await ref.set({ etapa, etapaPor: por, etapaEn: ahora }, { merge: true });
    return { etapa };
  }
  if (accion === 'calificar') {
    if (!['bien', 'mal', ''].includes(voto)) throw Object.assign(new Error('Calificación desconocida'), { codigo: 'voto' });
    const mref = ref.collection('mensajes').doc(String(msgId || ''));
    const m = await mref.get(); if (!m.exists || m.data().autor !== 'asistente') throw Object.assign(new Error('Solo se califican las respuestas de la asistente'), { codigo: 'mensaje' });
    const nota = sinPeligro(texto).slice(0, 300);
    await mref.set({ calificacion: voto ? { voto, por, hora: ahora, nota } : null }, { merge: true });
    const cal = deps.bases['26'].collection('config').doc('asistenteCalidad'), c = await cal.get();
    const lista = ((c.exists && c.data().lista) || []).filter(x => !(x.conv === convId && x.msg === msgId));
    if (voto) lista.unshift({ conv: convId, msg: msgId, voto, por, hora: ahora, area: conv.area || (canal === 'instagram' ? 'ventas' : 'cobranza'), texto: String(m.data().texto || '').slice(0, 280), nota });
    await cal.set({ lista: lista.slice(0, 200), actualizado: ahora }, { merge: true });
    return { voto };
  }
  throw Object.assign(new Error('Acción desconocida'), { codigo: 'accion' });
}

// Seguimiento automático (Adam, 24-oct-2026: "sí, constrúyelo", con este texto aprobado). Paola le escribe UNA sola
// vez a quien mostró interés y no volvió a escribir: entre 20 y 23 horas después de su último mensaje (dentro de las
// 24 h en que Meta deja escribir sin plantilla). No a quien ya atiende una persona, ni a quien ya está en solicitud,
// aprobado, vendido o perdido. Se corre cada hora de 9 am a 7 pm (Caracas). Interruptor: config/asistente.seguimiento.
const SEGUIMIENTO_TEXTO = 'Hola {nombre} 👋 ¿Pudiste pensarlo? Si quieres, te hago la solicitud por aquí mismo, son unos datos cortos.';
function textoSeguimiento(plantilla, conv) {
  const L = (conv && conv.borrador && conv.borrador.tipo === 'lead') ? conv.borrador : {};
  let n = String(L.nombre || (conv && conv.nombre) || '').trim();
  n = /^@/.test(n) ? '' : (n.split(/\s+/)[0] || '');
  n = n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : '';
  return String(plantilla || SEGUIMIENTO_TEXTO).replace(/\s*\{nombre\}/g, n ? ' ' + n : '').replace(/^Hola\s+👋/, 'Hola 👋');
}
async function seguimientoVentas(deps) {
  const S = (deps.cfg && deps.cfg.seguimiento) || {};
  if (!S.activo) return { apagado: true };
  const db = deps.bases['26'], ahora = deps.ahora(), t = Date.parse(ahora);
  const desdeH = +S.desdeHoras || 20, hastaH = +S.hastaHoras || 23;
  const vistos = {}, candidatas = [];
  for (const [campo, valor] of [['etapa', 'interesado'], ['atencion', 'lead']]) {
    const snap = await db.collection('conversaciones').where(campo, '==', valor).get();
    (snap.docs || []).forEach(d => { if (!vistos[d.id]) { vistos[d.id] = 1; candidatas.push(Object.assign({ id: d.id }, d.data())); } });
  }
  let enviados = 0, saltados = 0;
  for (const c of candidatas) {
    const canal = canalDe(c), ventas = canal === 'instagram' || c.area === 'ventas';
    const hace = c.ultimoEntranteHora ? (t - Date.parse(c.ultimoEntranteHora)) / 3600000 : -1;
    const ok = ventas && c.modo !== 'humano' && !c.seguimientoEnviado && c.ultimoAutor === 'asistente'
      && hace >= desdeH && hace < hastaH && !['solicitud', 'aprobado', 'vendido', 'perdido'].includes(c.etapa)
      && responde(deps, canal === 'instagram' ? 'instagram' : 'whatsappVentas');
    if (!ok) { saltados++; continue; }
    if (enviados >= 30) break;   // tope por corrida
    const em = emisor(deps, canal, c); if (!em) { saltados++; continue; }
    const texto = textoSeguimiento(S.texto, c);
    try {
      const metaId = await em.enviarTexto(destino(c), texto);
      const ref = db.collection('conversaciones').doc(c.id);
      await ref.collection('mensajes').doc(metaId || ('seg-' + Date.now())).set({ metaId, direccion: 'saliente', autor: 'asistente', tipo: 'seguimiento', texto, estado: 'enviado', error: '', hora: ahora });
      await ref.set({ seguimientoEnviado: ahora, ultimoMensaje: texto, ultimoMensajeHora: ahora, ultimoAutor: 'asistente', actualizado: ahora }, { merge: true });
      enviados++;
    } catch (e) { deps.log('seguimiento-fallo', { canal, error: String(e && e.message || e).slice(0, 120) }); }
  }
  return { enviados, saltados, revisadas: candidatas.length };
}

// Reparto entre vendedores (Adam, 24-oct-2026: "que nadie se quede esperando"). Cuando alguien quiere comprar o
// pide una persona y la conversación todavía no tiene vendedor (ni la está atendiendo alguien), se le asigna al
// siguiente de la lista, por turnos. La lista y el interruptor están en config/asistente.reparto (ventana de
// Paola): { activo, vendedores: [nombres], ultimo }. Devuelve el nombre asignado o ''.
const ATENCION_REPARTO = ['lead', 'pide_persona', 'queja'];
async function repartir(deps, conv, atencion) {
  const R = (deps.cfg && deps.cfg.reparto) || {};
  const lista = (Array.isArray(R.vendedores) ? R.vendedores : []).map(v => String(v || '').trim()).filter(Boolean);
  if (!R.activo || !lista.length || !ATENCION_REPARTO.includes(atencion)) return '';
  if (conv && (conv.vendedor || conv.modo === 'humano')) return '';
  const sig = lista[(lista.indexOf(String(R.ultimo || '')) + 1) % lista.length];
  R.ultimo = sig;   // por si en el mismo aviso llega otra
  try { await deps.bases['26'].collection('config').doc('asistente').set({ reparto: { ultimo: sig } }, { merge: true }); } catch (e) { deps.log('reparto-fallo', { error: String(e && e.message || e).slice(0, 120) }); }
  return sig;
}

// El lead del chat entra a Clientes como "Lead Instagram" / "Lead WhatsApp" (estado lead, igual que
// el Lead web de la solicitud publica) en cuanto hay nombre y telefono o cedula. Si ya existe un
// cliente con esa cedula o ese telefono, no se duplica: se le anota lo del chat. Devuelve el id.
const telNacional = v => String(v || '').replace(/\D/g, '').replace(/^58/, '').replace(/^0/, '');
// Mayúsculas y sin tildes, igual que en las pantallas (assets/public/mayusculas.js; Adam, 21-oct-2026). La Ñ se queda.
const mayus = v => String(v == null ? '' : v).replace(/[ñÑ]/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'Ñ').toUpperCase();

async function clienteDesdeLead(deps, db, o) {
  const { canal, convId, base, ahora } = o;
  // Los datos de la persona que anotó Paola, en mayúsculas y sin tildes. El modelo y la sede se quedan como en el catálogo,
  // y la ocupación también: va a clientes.trabajo, que en las pantallas es una opción (formal, comerciante…), no texto
  const lead = Object.assign({}, o.lead); ['nombre', 'ciudad', 'direccion', 'fiador', 'ref1', 'ref2'].forEach(k => { if (typeof lead[k] === 'string') lead[k] = mayus(lead[k]); });
  const nombre = String(lead.nombre || '').trim();
  const nac = telNacional(lead.telefono || (base && base.telE164) || '');
  const telLocal = nac.length >= 10 ? '0' + nac : '', telE164 = nac.length >= 10 ? '+58' + nac : '';
  const ced = String(lead.cedula || '');
  if (!nombre || (!telLocal && !ced)) return (o.conv && o.conv.clienteLead) || '';
  const usuario = (base && base.usuario) || '';
  const moto = (o.motos || []).find(m => m && lead.modelo && String(m.name || m.modelo || '').toLowerCase().includes(String(lead.modelo).toLowerCase().slice(0, 12)));
  const chat = { canal, convId, usuario, modelo: lead.modelo || '', sede: lead.sede || '', ciudad: lead.ciudad || '', inicial: lead.inicial || 0, ocupacion: lead.ocupacion || '', cedula: ced, telefono: telLocal, resumen: o.resumen || '', actualizado: ahora };
  // Lo de la solicitud que Paola recoge en el chat, con los nombres de la solicitud web
  const partes = v => String(v || '').split(/\s*[·|,;]\s*/).map(x => x.trim()).filter(Boolean);
  const telDe = arr => arr.find(x => String(x).replace(/\D/g, '').length >= 10) || '';
  const ciDe = arr => arr.find(x => cedulaLimpia(x)) ? cedulaLimpia(arr.find(x => cedulaLimpia(x)) ) : '';
  const fz = partes(lead.fiador), r1 = partes(lead.ref1), r2 = partes(lead.ref2);
  const solicitud = {};
  if (lead.direccion) solicitud.dir = lead.direccion;
  if (lead.ingreso) solicitud.ingreso = lead.ingreso;
  if (lead.fiador) Object.assign(solicitud, { fiador: 'si', fiador_nom: fz[0] || '', fiador_ci: ciDe(fz), fiador_tel: telDe(fz) });
  if (lead.ref1) solicitud.ref1 = { nom: r1[0] || '', ci: '', tel: telDe(r1), rel: '', obs: 'por chat' };
  if (lead.ref2) solicitud.ref2 = { nom: r2[0] || '', ci: '', tel: telDe(r2), rel: '', obs: 'por chat' };
  const completa = !!(nombre && ced && telLocal && lead.modelo && (lead.ciudad || lead.direccion) && lead.ocupacion && lead.ingreso && lead.fiador && lead.ref1 && lead.ref2);
  const buscar = async (campo, valores) => { for (const v of valores.filter(Boolean)) { const s = await db.collection('clientes').where(campo, '==', v).limit(1).get(); if (s.docs && s.docs.length) return Object.assign({ id: s.docs[0].id }, s.docs[0].data()); } return null; };
  let ex = null;
  if (o.conv && o.conv.clienteLead) { const d = await db.collection('clientes').doc(o.conv.clienteLead).get(); if (d.exists) ex = Object.assign({ id: d.id }, d.data()); }
  if (!ex && base && base.clienteId) { const d = await db.collection('clientes').doc(base.clienteId).get(); if (d.exists) ex = Object.assign({ id: d.id }, d.data()); }
  if (!ex && ced) ex = await buscar('cedula', [ced, ced.replace('-', ''), ced.split('-')[1]]);
  if (!ex && telLocal) ex = await buscar('tel', [telLocal, telE164, '+58 ' + nac.slice(0, 3) + '-' + nac.slice(3)]);
  const origenNombre = canal === 'instagram' ? 'Lead Instagram' : 'Lead WhatsApp';
  if (ex) {
    const cambios = { lead_chat: chat, editadoEn: ahora, editadoPor: 'Paola (asistente)' };
    if (!ex.origen) cambios.origen = canal;
    if (!ex.cedula && ced) cambios.cedula = ced;
    if (!ex.tel && telLocal) cambios.tel = telLocal;
    if (!ex.ciudad && lead.ciudad) cambios.ciudad = lead.ciudad;
    if (!ex.trabajo && lead.ocupacion) cambios.trabajo = lead.ocupacion;
    if (!ex.inicial_disponible && lead.inicial) cambios.inicial_disponible = lead.inicial;
    Object.entries(solicitud).forEach(([k, v]) => { const cur = ex[k]; if (cur === undefined || cur === '' || cur === 0 || cur === 'no' || (cur && typeof cur === 'object' && !cur.nom)) cambios[k] = v; });
    if (completa) cambios.solicitud_chat_completa = true;
    if (!ex.moto_interes_modelo && lead.modelo) { cambios.moto_interes_modelo = lead.modelo; if (moto) { cambios.moto_interes_precio = +moto.precio || 0; cambios.moto_interes_sede = moto.sedeName || moto.sede || ''; } }
    await db.collection('clientes').doc(ex.id).set(cambios, { merge: true });
    return ex.id;
  }
  const id = ced ? 'WEB-' + ced.replace(/\D/g, '').replace(/^0+/, '') : (canal === 'instagram' ? 'IG-' + String(convId).replace(/^ig:/, '') : 'WA-' + telLocal);
  const notas = origenNombre + (usuario ? ' (@' + usuario + ')' : '') + ' · ' + (lead.modelo ? 'Interesado en ' + lead.modelo : 'sin moto específica') + (lead.inicial ? ' · inicial disponible $' + lead.inicial : '') + (o.resumen ? ' · ' + o.resumen : '');
  await db.collection('clientes').doc(id).set({
    nombre, cedula: ced, tel: telLocal, telE164, ciudad: lead.ciudad || '', email: '', direccion: '', trabajo: lead.ocupacion || '', notas,
    moto_interes_modelo: lead.modelo || '', moto_interes_precio: moto ? (+moto.precio || 0) : 0, moto_interes_sede: moto ? (moto.sedeName || moto.sede || '') : '', inicial_disponible: lead.inicial || 0,
    estado: 'lead', origen: canal, origen_detalle: canal === 'instagram' ? (usuario ? '@' + usuario : 'Instagram') : telLocal, conversacion: convId, lead_chat: chat, solicitud_chat_completa: completa,
    ...solicitud,
    creado: ahora, editadoEn: ahora, editadoPor: 'Paola (asistente)'
  });
  deps.log('lead-cliente', { canal, id });
  return id;
}

// Manda el texto por el canal que toque, lo guarda como mensaje del asistente y actualiza la conversacion
async function responder(deps, convRef, conv, texto, ahora, cambios) {
  let metaId = '', estado = 'enviado', error = '';
  try { metaId = await emisor(deps, canalDe(conv), conv).enviarTexto(destino(conv), texto); } catch (e) { estado = 'fallo'; error = String(e && e.message || e).slice(0, 160); deps.log('envio-fallo', { canal: canalDe(conv), error }); }
  const msg = { metaId, direccion: 'saliente', autor: 'asistente', tipo: 'texto', texto, estado, error, hora: ahora };
  if (metaId) await convRef.collection('mensajes').doc(metaId).set(msg); else await convRef.collection('mensajes').add(msg);
  await convRef.set(Object.assign({ ultimoMensaje: texto, ultimoMensajeHora: ahora, ultimoAutor: 'asistente', actualizado: ahora }, cambios || {}), { merge: true });
}

// Estados que manda Meta de nuestros mensajes (enviado, entregado, leido, fallo)
async function procesarEstado(deps, s) {
  const ig = s.canal === 'instagram';
  const ids = ig ? ['ig:' + String(s.para || '')] : ['wa:' + telDe(s.para), 'wav:' + telDe(s.para)];
  for (const emp of ig ? ['26'] : EMPRESAS) {
    const db = deps.bases[emp]; if (!db) continue;
    for (const convId of ids) {
      const ref = db.collection('conversaciones').doc(convId).collection('mensajes').doc(s.metaId);
      const d = await ref.get();
      if (!d.exists) continue;
      const orden = { enviado: 1, entregado: 2, leido: 3, fallo: 4 };
      if ((orden[d.data().estado] || 0) > (orden[s.estado] || 0) && s.estado !== 'fallo') return { empresa: emp, ignorado: true };
      try {
        await ref.update({ estado: s.estado, error: s.error || '' });
        return { empresa: emp, actualizado: true };
      } catch (e) {
        if (e.code !== 5 && e.code !== 'not-found') throw e;
      }
    }
  }
  return { ignorado: true };
}

async function procesarAviso(deps, parsed) {
  const res = { mensajes: [], estados: [], comentarios: [] };
  for (const c of parsed.comentarios || []) { try { res.comentarios.push(await procesarComentario(deps, c)); } catch (e) { deps.log('comentario-fallo', { error: String(e && e.message || e).slice(0, 160) }); res.comentarios.push({ error: true }); } }
  for (const m of parsed.mensajes || []) { try { res.mensajes.push(await procesarMensaje(deps, m)); } catch (e) { deps.log('mensaje-fallo', { error: String(e && e.message || e).slice(0, 160) }); res.mensajes.push({ error: true }); } }
  for (const s of parsed.estados || []) { try { res.estados.push(await procesarEstado(deps, s)); } catch (e) { res.estados.push({ error: true }); } }
  return res;
}

// Un comentario en una publicacion de Instagram: Paola contesta en publico (corto, sin listas) y, si
// es una pregunta o un reclamo, tambien por privado (abre el DM). Se guarda en comentarios_ig.
const PREGUNTA = /\?|precio|cuota|inicial|cuánto|cuanto|requisit|cómo|como|dónde|donde|sede|quiero|info|financ|crédito|credito|disponib|tienen|hay /i;
const RECLAMO = /nadie|nunca (me )?(respond|contest)|no (me )?(respond|contest)|no obtengo|sin respuesta|estafa|mentira|engaño|queja|reclamo|pésim|pesim|malo|mal servicio|llevo .* (d[ií]as|semanas)|esperando/i;
// Tope por persona en comentarios: 2 respuestas públicas y 1 privada cada 24 h (una misma persona
// dejó 5 comentarios iguales en 3 publicaciones y Paola le habría contestado 10 veces).
const TOPE_COMENTARIOS = { publicos: 2, privados: 1 };
async function contarComentarios(db, usuario, ahora) {
  if (!usuario) return { publicos: 0, privados: 0 };
  const s = await db.collection('comentarios_ig').where('usuario', '==', usuario).get();
  const t = Date.parse(ahora), dia = 24 * 3600 * 1000; let publicos = 0, privados = 0;
  (s.docs || []).forEach(d => { const x = d.data() || {}; if (x.estado === 'respondido' && x.respondidoEn && t - Date.parse(x.respondidoEn) < dia) publicos++; if (x.privado && x.privado.enviado && x.respondidoEn && t - Date.parse(x.respondidoEn) < dia) privados++; });
  return { publicos, privados };
}
// Abre el DM con quien comentó (respuesta privada de Meta: una sola vez por comentario) y deja la conversación de
// Instagram lista en el panel; desde ahí sigue como cualquier otra. extra: campos de más para la conversación.
async function abrirPrivado(deps, c, texto, extra, extraNueva) {
  const db = deps.bases['26'], ahora = deps.ahora();
  try {
    const p = await deps.metaIG.mensajePrivado(c.comentarioId, texto);
    if (p.igsid) {
      const convRef = db.collection('conversaciones').doc('ig:' + p.igsid);
      const conv = await convRef.get();
      await convRef.set(Object.assign({ canal: 'instagram', area: 'ventas', igsid: p.igsid, usuario: c.usuario || '', nombre: (conv.exists && conv.data().nombre) || (c.usuario ? '@' + c.usuario : 'Instagram'), modo: (conv.exists && conv.data().modo) || 'bot', ultimoMensaje: texto, ultimoMensajeHora: ahora, ultimoAutor: 'asistente', actualizado: ahora, empresa: '26', origenComentario: c.comentarioId }, conv.exists ? {} : Object.assign({ creado: ahora, noLeidos: 0 }, extraNueva || {}), extra || {}), { merge: true });
      await convRef.collection('mensajes').doc(p.metaId || ('cm-' + c.comentarioId)).set({ metaId: p.metaId, direccion: 'saliente', autor: 'asistente', tipo: 'texto', texto, estado: 'enviado', error: '', hora: ahora, desdeComentario: c.comentarioId });
    }
    return { enviado: true, metaId: p.metaId, igsid: p.igsid };
  } catch (e) { return { enviado: false, error: String(e && e.message || e).slice(0, 200) }; }
}

// ── "Comenta MOTO" (Adam, 24-oct-2026: "vamos a hacer esto") ──
// En las publicaciones se pide comentar una palabra (MOTO). A quien la comenta, Paola le escribe por privado con el
// precio de contado, la inicial y la cuota de la moto de esa publicación (el modelo sale del texto de la publicación
// y los números del catálogo, con la fórmula de pagasi.io) y le contesta corto en público. No pasa por OpenAI: es
// al instante y no cuesta. Si la persona responde el DM, sigue Paola como en cualquier conversación.
// Interruptor y palabras: config/asistente.comentaMoto { activo, palabras } (ventana de Paola).
const COMENTA_PALABRAS = ['moto'];
const COMENTA_PUBLICO = ['¡Listo! Te escribí por mensaje directo 📩', 'Te acabo de escribir por privado con el precio y las cuotas 🙌', '¡Revisa tus mensajes! Ahí te pasé todo 📲', 'Ya te mandé la información por mensaje directo ✅'];
const COMENTA_PUBLICO_REPETIDO = 'Ya te escribí por mensaje directo: revisa tus mensajes 📩';
const COMENTA_PUBLICO_SIN_DM = '¡Hola! Escríbenos por mensaje directo y te paso el precio y las cuotas 📩';
const sinAcentos = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
// La palabra cuenta si el comentario es corto (hasta 5 palabras) y la trae: "MOTO", "motos", "moto 🙌", "Moto por favor"
function palabraClave(texto, cfg) {
  const C = (cfg && cfg.comentaMoto) || {};
  if (!C.activo) return '';
  const lista = (Array.isArray(C.palabras) && C.palabras.length ? C.palabras : COMENTA_PALABRAS).map(sinAcentos).filter(Boolean);
  const t = sinAcentos(texto);
  if (!t || t.split(' ').length > 5) return '';
  return lista.find(p => (' ' + t + ' ').includes(' ' + p + ' ') || (' ' + t + ' ').includes(' ' + p + 's ')) || '';   // MOTO o MOTOS
}
// La moto de la publicación: el modelo del catálogo cuyo nombre aparece en el texto (el más largo; si hay varias
// sedes con el mismo nombre, la que trae la marca de la sede en el texto y, si no, la más barata)
function motoDeTexto(texto, motos) {
  const t = ' ' + sinAcentos(texto) + ' ';
  let mejor = null;
  (motos || []).forEach(m => {
    if (!m || m.eliminado || m.disponible === false || !(+m.precio > 0)) return;
    const n = sinAcentos(m.modelo || m.name);
    if (n.length < 2 || !t.includes(' ' + n + ' ')) return;
    const marca = sinAcentos(m.sedeName || m.sede).split(' ')[0];
    const punto = n.length * 10 + (marca && marca.length > 1 && t.includes(' ' + marca + ' ') ? 5 : 0);
    if (!mejor || punto > mejor.punto || (punto === mejor.punto && +m.precio < +mejor.m.precio)) mejor = { m, punto };
  });
  return mejor ? mejor.m : null;
}
const _publicaciones = new Map();   // mediaId -> { t, texto }: el texto de una publicación no cambia seguido (1 hora)
async function textoPublicacion(deps, mediaId) {
  if (!mediaId) return '';
  const c = _publicaciones.get(mediaId);
  if (c && Date.now() - c.t < 3600 * 1000) return c.texto;
  let texto = '';
  if (deps.metaIG.publicacion) { try { texto = (await deps.metaIG.publicacion(mediaId)).texto || ''; } catch (e) { deps.log('publicacion-fallo', { error: String(e && e.message || e).slice(0, 120) }); } }
  if (!texto) {   // respaldo: las métricas guardan las últimas 24 publicaciones con su texto
    try { const d = await deps.bases['26'].collection('config').doc('redesMetricas').get(); const p = ((d.exists && d.data().instagram) || {}).posts || []; texto = ((p.find(x => String(x.id) === String(mediaId)) || {}).texto) || ''; } catch (e) { /* sin texto: va el mensaje general */ }
  }
  if (texto) _publicaciones.set(mediaId, { t: Date.now(), texto });
  return texto;
}
const dolares = n => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
function textoComentaMoto(moto, cond, motos) {
  const C = ventas.Cat, c = C.condValidas(cond || C.COND_BASE), meses = c.plazos[c.plazos.length - 1], pct = c.inicialMin / 100;
  if (moto) {
    const p = C.calcPlan(moto.precio, meses, pct, c), otros = c.plazos.filter(x => x !== meses).map(x => x + ' meses (' + dolares(C.calcPlan(moto.precio, x, pct, c).quincenal) + ')');
    return `Hola 👋 Soy Paola, de Pagasi. Te paso lo de la ${String(moto.name || moto.modelo).trim()}:\n· Precio de contado: ${dolares(moto.precio)}\n· Inicial desde ${dolares(p.inicial)} (${c.inicialMin}%)\n· ${p.totalCuotas} cuotas quincenales de ${dolares(p.quincenal)} (${meses} meses)${otros.length ? '\nTambién hay plan a ' + otros.join(' y a ') + ' por quincena.' : ''}\n¿En qué ciudad estás? Te digo dónde retirarla y te hago la solicitud por aquí mismo.`;
  }
  const qs = (motos || []).filter(m => m && !m.eliminado && m.disponible !== false && +m.precio > 0).map(m => C.calcPlan(m.precio, meses, pct, c).quincenal);
  return `Hola 👋 Soy Paola, de Pagasi. Vi tu comentario: financiamos motos nuevas con ${c.inicialMin}% de inicial y cuotas quincenales${qs.length ? ' desde ' + dolares(Math.min.apply(null, qs)) : ''}. ¿Qué moto te interesa y en qué ciudad estás? Te paso el precio, las cuotas y te hago la solicitud por aquí mismo.`;
}
async function comentaMoto(deps, c, ref, clave) {
  const db = deps.bases['26'], ahora = deps.ahora();
  const cuenta = await contarComentarios(db, c.usuario, ahora);
  if (cuenta.publicos >= TOPE_COMENTARIOS.publicos) { await ref.set({ estado: 'sin-respuesta', motivo: 'tope: ya se le respondió ' + cuenta.publicos + ' veces hoy', palabraClave: clave }, { merge: true }); return { comentarioId: c.comentarioId, respondido: false, motivo: 'tope-usuario', palabraClave: clave }; }
  let cat = { motos: [], cond: null };
  try { cat = await deps.ventas(); } catch (e) { /* sin catálogo: va el mensaje general */ }
  const moto = motoDeTexto(await textoPublicacion(deps, c.mediaId), cat.motos);
  const salida = { palabraClave: clave, via: 'palabra-clave', moto: moto ? String(moto.modelo || moto.name) : '', motoId: moto ? String(moto.id) : '', respondidoEn: ahora };
  // Primero el privado (Meta deja uno por comentario); la respuesta pública dice si se le escribió o no
  if (cuenta.privados < TOPE_COMENTARIOS.privados) {
    const privado = textoComentaMoto(moto, cat.cond, cat.motos);
    salida.privado = await abrirPrivado(deps, c, privado, { campana: { palabra: clave, mediaId: c.mediaId || '', moto: salida.moto, motoId: salida.motoId, hora: ahora } }, { etapa: 'interesado' });
  }
  const publico = salida.privado ? (salida.privado.enviado ? COMENTA_PUBLICO[[...String(c.comentarioId)].reduce((a, x) => a + x.charCodeAt(0), 0) % COMENTA_PUBLICO.length] : COMENTA_PUBLICO_SIN_DM) : COMENTA_PUBLICO_REPETIDO;
  let error = '';
  try { salida.respuestaId = await deps.metaIG.responderComentario(c.comentarioId, publico); } catch (e) { error = String(e && e.message || e).slice(0, 200); deps.log('comentario-envio-fallo', { error }); }
  Object.assign(salida, { estado: error ? 'fallo' : 'respondido', respuesta: publico, error });
  await ref.set(salida, { merge: true });
  deps.log('comentario-clave', { respondido: !error, privado: !!(salida.privado && salida.privado.enviado), moto: !!moto });
  return { comentarioId: c.comentarioId, respondido: !error, privado: !!(salida.privado && salida.privado.enviado), palabraClave: clave, moto: salida.moto };
}

async function procesarComentario(deps, c) {
  if (!deps.metaIG) return { saltado: 'instagram-no-configurado' };
  const db = deps.bases['26'], ahora = deps.ahora(), hoy = deps.hoy();
  const propio = (deps.instagramId && c.de === String(deps.instagramId)) || (deps.cfg && deps.cfg.instagram && c.usuario && c.usuario.toLowerCase() === String(deps.cfg.instagram).replace(/^@/, '').toLowerCase());
  if (propio) return { saltado: 'propio', comentarioId: c.comentarioId };
  if (c.parentId) return { saltado: 'respuesta-a-respuesta', comentarioId: c.comentarioId };
  const ref = db.collection('comentarios_ig').doc(c.comentarioId);
  try { await ref.create({ comentarioId: c.comentarioId, mediaId: c.mediaId, tipoMedia: c.tipoMedia, de: c.de, usuario: c.usuario, texto: c.texto, hora: c.hora, creado: ahora, estado: 'nuevo' }); } catch (e) { return { saltado: 'repetido', comentarioId: c.comentarioId }; }
  const texto = String(c.texto || '').trim();
  if (!texto || /^[\s\p{Emoji}\p{P}]+$/u.test(texto)) { await ref.set({ estado: 'sin-respuesta', motivo: 'solo emoji o vacío' }, { merge: true }); return { comentarioId: c.comentarioId, respondido: false, motivo: 'vacio' }; }
  const esReclamo = RECLAMO.test(texto), esPregunta = PREGUNTA.test(texto);
  const clave = esReclamo ? '' : palabraClave(texto, deps.cfg);
  if (clave) return comentaMoto(deps, c, ref, clave);
  if (!responde(deps, 'comentariosIg')) { await ref.set({ estado: 'sin-respuesta', motivo: 'Paola está apagada en los comentarios', reclamo: esReclamo }, { merge: true }); return { comentarioId: c.comentarioId, respondido: false, motivo: 'apagada' }; }
  const cuenta = await contarComentarios(db, c.usuario, ahora);
  if (cuenta.publicos >= TOPE_COMENTARIOS.publicos) { await ref.set({ estado: 'sin-respuesta', motivo: 'tope: ya se le respondió ' + cuenta.publicos + ' veces hoy', reclamo: esReclamo }, { merge: true }); return { comentarioId: c.comentarioId, respondido: false, motivo: 'tope-usuario' }; }
  let cat = { motos: [], cond: null, sedes: [] };
  try { cat = await deps.ventas(); } catch (e) { /* sin catalogo, Paola invita al DM */ }
  const instrucciones = `COMENTARIO PÚBLICO: la persona (@${c.usuario || 'alguien'}) comentó en una publicación de Instagram de Pagasi. Tu respuesta se publica debajo del comentario, la ve todo el mundo. Máximo 25 palabras, UNA frase o dos, sin listas, sin saludo largo, sin emojis. Si pregunta por un modelo concreto: precio y cuota en una línea. Si pregunta en general: una respuesta directa y "escríbeme por mensaje directo y te paso todo". Si es un reclamo o queja: disculpa en una línea y "te escribo por privado ahora mismo". Si es spam, otro negocio, una burla o no tiene nada que responder: reply exactamente "NO_RESPONDER". No pidas datos personales en público. NO saludes ni te presentes (en comentarios nunca va "Hola, soy Paola"): empieza directo por la respuesta, en UNA sola línea.`;
  const sistema = ventas.armarVentas({ tasaEuro: deps.cfg && deps.cfg.tasaEuro, fechaEuro: deps.cfg && deps.cfg.fechaEuro, instrucciones, motos: cat.motos, cond: cat.cond, sedes: cat.sedes, hoy, nombrePerfil: '', usuario: c.usuario, canal: 'instagram', telefono: '', esCliente: false });
  let r;
  try { r = await deps.cerebro.pensar({ sistema, mensajes: [{ autor: 'cliente', direccion: 'entrante', texto, hora: c.hora }], calidad: calidadDe(deps, 'ventas'), area: 'ventas' }); }
  catch (e) { deps.log('cerebro-fallo', { canal: 'instagram', area: 'comentario', error: String(e && e.message || e).slice(0, 160) }); await ref.set({ estado: 'fallo', error: String(e && e.message || e).slice(0, 200) }, { merge: true }); return { comentarioId: c.comentarioId, respondido: false, error: 'cerebro' }; }
  const respuesta = String(r.reply || '').replace(/^\s*hola[^.!\n]*(soy paola[^.!\n]*)?[.!]\s*/i, '').replace(/\s*\n+\s*/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 240);
  if (!respuesta || /^NO_RESPONDER/i.test(respuesta)) { await ref.set({ estado: 'sin-respuesta', motivo: 'Paola decidió no responder', resumen: r.summary || '' }, { merge: true }); return { comentarioId: c.comentarioId, respondido: false, motivo: 'no-responder' }; }
  let respuestaId = '', error = '';
  try { respuestaId = await deps.metaIG.responderComentario(c.comentarioId, respuesta); } catch (e) { error = String(e && e.message || e).slice(0, 200); deps.log('comentario-envio-fallo', { error }); }
  const salida = { estado: error ? 'fallo' : 'respondido', respuesta, respuestaId, error, resumen: r.summary || '', reclamo: esReclamo, respondidoEn: ahora };
  // Privado: si pregunta o reclama, se le abre el DM; el hilo sigue como cualquier conversacion de Instagram
  if ((esPregunta || esReclamo) && !error && cuenta.privados < TOPE_COMENTARIOS.privados) {
    const privado = esReclamo
      ? 'Hola, soy Paola, de Pagasi. Vi tu comentario y quiero resolverlo: cuéntame por aquí qué pasó y con quién hablaste, y lo escalo hoy mismo al equipo.'
      : 'Hola 👋 Soy Paola, asesora comercial de Pagasi. Vi tu comentario en la publicación; por aquí te paso precios, cuotas y la solicitud. ¿Qué moto te interesa o en qué ciudad estás?';
    salida.privado = await abrirPrivado(deps, c, privado, esReclamo ? { atencion: 'queja' } : {});
  }
  await ref.set(salida, { merge: true });
  deps.log('comentario', { usuario: c.usuario, respondido: !error, privado: !!(salida.privado && salida.privado.enviado), reclamo: esReclamo });
  return { comentarioId: c.comentarioId, respondido: !error, privado: !!(salida.privado && salida.privado.enviado), reclamo: esReclamo };
}

// El equipo escribe desde el panel. WhatsApp: solo dentro de la ventana de 24 h de Meta.
// Instagram: dentro de la ventana va normal; hasta 7 dias despues va como agente humano.
// Quién puede escribir o cambiar algo en una conversación (auditoría del 24-oct-2026, A3): un administrador, o quien
// tiene el permiso de ese canal y no es vendedor de concesionario, de su misma compañía.
function puedeCanal(quien, canal, empresa) {
  if (!quien) return false;
  if (quien.admin) return true;
  return quien.empresa === empresa && quien.rol !== 'Vendedor Concesionario' && (quien.permisos || []).includes(canal);
}
// El área, igual que en las Reglas de Firestore (veArea): con los permisos nuevos manda 'redes' (ventas: Instagram y el
// WhatsApp de ventas) o 'redescob' (el WhatsApp de cobranza); un usuario de antes, sin ninguno de los dos, entra con el
// permiso del canal. Antes el servidor solo miraba el canal: quien tenía Redes Cobranza podía escribir en una
// conversación de ventas si conocía su id (23-nov-2026, antes de sumar los adjuntos).
function puedeConv(quien, conv, empresa) {
  const canal = canalDe(conv);
  if (!puedeCanal(quien, canal, empresa)) return false;
  if (quien.admin) return true;
  const p = quien.permisos || [], nuevos = p.includes('redes') || p.includes('redescob');
  const cobranza = canal === 'whatsapp' && ((conv && conv.area) || 'cobranza') === 'cobranza';
  return cobranza ? (nuevos ? p.includes('redescob') : p.includes('whatsapp')) : (nuevos ? p.includes('redes') : p.includes(canal));
}
// Las fotos que manda el equipo: solo las del sitio (catálogo) o las de Firebase Storage
const FOTO_OK = /^https:\/\/((18\.)?pagasi\.io\/assets\/[\w\/.%-]+\.(jpe?g|png|webp)|firebasestorage\.googleapis\.com\/[^\s"'<>]+)$/i;
// Lo que adjunta el equipo desde el panel (23-nov-2026: "no me deja mandar fotos ni anexar documentos… notas de voz"):
// el panel lo sube a Storage, a la carpeta redes_equipo de la 18 o de la 26, y aquí llega el enlace. Solo esos dos
// depósitos y solo esa carpeta.
const ADJ_OK = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/(pagasi26-65ced|pagasi-v2)\.(firebasestorage\.app|appspot\.com)\/o\/redes_equipo%2F[\w.%-]+\?alt=media&token=[\w-]+$/;
const ADJ_ETIQUETA = { imagen: '📷 Foto', documento: '📄 Documento', audio: '🎤 Audio', video: '🎬 Video' };
function leerAdjunto(adjunto) {
  if (!adjunto || typeof adjunto !== 'object') return null;
  const adj = { url: String(adjunto.url || '').trim(), tipo: String(adjunto.tipo || ''), nombre: sinPeligro(adjunto.nombre).slice(0, 120), mime: String(adjunto.mime || '').toLowerCase().replace(/[^\w.+\/;=-]/g, '').slice(0, 100), voz: adjunto.voz === true };
  if (!ADJ_OK.test(adj.url) || !Object.prototype.hasOwnProperty.call(ADJ_ETIQUETA, adj.tipo)) throw Object.assign(new Error('Ese archivo no se puede mandar'), { codigo: 'adjunto' });
  return adj;
}
async function enviarEquipo(deps, { empresa, convId, texto, por, quien, imagen, adjunto }) {
  const db = deps.bases[empresa]; if (!db) throw Object.assign(new Error('Compañía desconocida'), { codigo: 'empresa' });
  texto = String(texto || '').trim(); imagen = String(imagen || '').trim();
  const adj = leerAdjunto(adjunto);
  if (imagen && !FOTO_OK.test(imagen)) throw Object.assign(new Error('Esa foto no se puede mandar'), { codigo: 'imagen' });
  if (!texto && !imagen && !adj) throw Object.assign(new Error('Sin texto'), { codigo: 'texto' });
  const ref = db.collection('conversaciones').doc(convId);
  const d = await ref.get(); if (!d.exists) throw Object.assign(new Error('Conversación no encontrada'), { codigo: 'conversacion' });
  const conv = d.data(), ahora = deps.ahora(), canal = canalDe(conv);
  if (quien && !puedeConv(quien, conv, empresa)) throw Object.assign(new Error(puedeCanal(quien, canal, empresa) ? 'No tienes acceso a esa conversación' : 'No tienes el canal ' + (canal === 'instagram' ? 'Instagram' : 'WhatsApp') + ' para escribir'), { codigo: 'permiso' });
  const desde = conv.ultimoEntranteHora ? Date.parse(ahora) - Date.parse(conv.ultimoEntranteHora) : Infinity;
  const limite = canal === 'instagram' ? 7 * 24 : 24;
  if (desde >= limite * 3600 * 1000) throw Object.assign(new Error(canal === 'instagram' ? 'Pasaron más de 7 días desde el último mensaje de la persona: hay que esperar a que vuelva a escribir.' : 'La ventana de 24 horas está cerrada: solo se puede escribir cuando el cliente vuelva a escribir.'), { codigo: 'ventana' });
  const em = emisor(deps, canal, conv); if (!em) throw Object.assign(new Error('Ese canal no está configurado'), { codigo: 'canal' });
  const humano = canal === 'instagram' && desde >= 24 * 3600 * 1000;
  let metaId;
  if (adj) {
    const para = destino(conv);
    if (canal === 'instagram') {
      // Instagram: el archivo y después el texto. De documentos solo acepta PDF.
      if (adj.tipo === 'documento' && adj.mime !== 'application/pdf') throw Object.assign(new Error('Por Instagram solo se pueden mandar documentos en PDF'), { codigo: 'adjunto' });
      metaId = adj.tipo === 'imagen' ? await em.enviarImagen(para, adj.url, { humano }) : await em.enviarAdjunto(para, adj.tipo === 'documento' ? 'file' : adj.tipo, adj.url, { humano });
      if (texto) await em.enviarTexto(para, texto, { humano });
    }
    // WhatsApp: el texto va como pie de la foto, del documento o del video; el audio no lleva pie
    else if (adj.tipo === 'imagen') metaId = await em.enviarImagen(para, adj.url, texto);
    else if (adj.tipo === 'documento') metaId = await em.enviarDocumento(para, adj.url, adj.nombre, texto);
    else if (adj.tipo === 'video') metaId = await em.enviarVideo(para, adj.url, texto);
    else { metaId = await em.enviarAudio(para, adj.url, adj.voz); if (texto) await em.enviarTexto(para, texto); }
  } else if (imagen) {
    // WhatsApp lleva el texto como pie de la foto; Instagram, la foto y después el texto
    if (canal === 'instagram') { metaId = await em.enviarImagen(destino(conv), imagen, { humano }); if (texto) await em.enviarTexto(destino(conv), texto, { humano }); }
    else metaId = await em.enviarImagen(destino(conv), imagen, texto);
  } else metaId = await em.enviarTexto(destino(conv), texto, { humano });
  const msg = { metaId, direccion: 'saliente', autor: 'equipo', tipo: adj ? adj.tipo : imagen ? 'imagen' : 'texto', texto, estado: 'enviado', error: '', hora: ahora, por: por || 'Equipo' };
  if (adj) msg.medio = limpio({ url: adj.url, mime: adj.mime, nombre: adj.nombre, voz: adj.voz });
  else if (imagen) msg.medio = { url: imagen };
  if (!texto) texto = adj ? (adj.voz ? '🎤 Nota de voz' : ADJ_ETIQUETA[adj.tipo]) : '📷 Foto';
  await ref.collection('mensajes').doc(metaId || ('eq-' + Date.now())).set(msg);
  // El primero del equipo que escribe queda como vendedor de la conversación (no se borra al devolverla a Paola).
  // Si esperaba a una persona, ya la atendieron: se quita la marca (24-oct-2026; antes solo con Visto o Atender yo).
  // Cuánto tardó el equipo en contestar a quien esperaba (para las métricas por vendedor)
  const respuesta = conv.atencion && conv.atencionDesde ? { ultimaRespuesta: { desde: conv.atencionDesde, hasta: ahora, por: por || 'Equipo' } } : {};
  await ref.set(Object.assign({ modo: 'humano', atendidoPor: por || 'Equipo', atencion: '', noLeidos: 0, ultimoMensaje: texto, ultimoMensajeHora: ahora, ultimoAutor: 'equipo', actualizado: ahora }, respuesta, conv.vendedor ? {} : { vendedor: por || 'Equipo' }), { merge: true });
  return { metaId };
}

// Bajar AHORA un archivo que mandó la persona y que no quedó guardado al llegar (los de antes del 23-nov-2026, o uno
// que falló): el panel lo pide al tocar «Bajar». WhatsApp lo deja bajar 7 días con su id; de Instagram queda el
// enlace de Meta, que vence en horas.
async function medioDeMensaje(deps, { empresa, convId, msgId, quien }) {
  const db = deps.bases[empresa]; if (!db) throw Object.assign(new Error('Compañía desconocida'), { codigo: 'empresa' });
  const ref = db.collection('conversaciones').doc(String(convId || ''));
  const d = await ref.get(); if (!d.exists) throw Object.assign(new Error('Conversación no encontrada'), { codigo: 'conversacion' });
  const conv = d.data(), canal = canalDe(conv);
  if (!quien || !puedeConv(quien, conv, empresa)) throw Object.assign(new Error('No tienes acceso a esa conversación'), { codigo: 'permiso' });
  const msgRef = ref.collection('mensajes').doc(String(msgId || ''));
  const md = await msgRef.get(); if (!md.exists) throw Object.assign(new Error('Mensaje no encontrado'), { codigo: 'mensaje' });
  const m = md.data(), medio = m.medio || {};
  if (medio.url && medio.path) return { medio };   // ya estaba guardado
  if (m.direccion !== 'entrante') throw Object.assign(new Error('Ese mensaje no tiene un archivo que bajar'), { codigo: 'mensaje' });
  let b, ruta;
  try {
    if (canal === 'instagram') {
      if (!medio.url || !deps.bajarUrl) throw Object.assign(new Error('sin enlace'), { codigo: 'vencido' });
      b = await deps.bajarUrl(medio.url, TOPE_MEDIO);
      if (!b || !b.bytes || !b.bytes.length || /^text\/html/.test(String(b.mime || ''))) throw Object.assign(new Error('enlace vencido'), { codigo: 'vencido' });
      ruta = rutaMedio('redes_instagram', conv.igsid, m.metaId || msgId, b.mime, medio.nombre);
    } else {
      if (!medio.id) throw Object.assign(new Error('sin archivo'), { codigo: 'vencido' });
      const em = emisor(deps, 'whatsapp', conv);
      b = await ((em && em.bajarMedio) ? em : deps.meta).bajarMedio(medio.id, TOPE_MEDIO);
      ruta = rutaMedio('redes_whatsapp', String(conv.telE164 || '').replace('+', ''), m.metaId || msgId, b.mime, medio.nombre);
    }
  } catch (e) {
    deps.log('medio-pedido-fallo', { canal, codigo: (e && e.codigo) || '', error: String(e && e.message || e).slice(0, 120) });
    if (e && e.codigo === 'grande') throw Object.assign(new Error('El archivo pesa más de 25 MB y no se guarda en el sistema.'), { codigo: 'grande' });
    throw Object.assign(new Error(canal === 'instagram' ? 'Instagram ya no deja bajar ese archivo: el enlace venció. Ábrelo en la app de Instagram.' : 'WhatsApp ya no deja bajar ese archivo: solo los guarda 7 días.'), { codigo: 'vencido' });
  }
  const url = await deps.storage(empresa).subir(ruta, b.bytes, b.mime);
  const nuevo = limpio(Object.assign({}, medio, { url, path: ruta, mime: b.mime }, canal === 'instagram' ? { original: medio.url } : {}));
  await msgRef.set({ medio: nuevo }, { merge: true });
  return { medio: nuevo };
}

// El vendedor de la conversación (Adam, 24-oct-2026: "necesito también filtros por vendedores"). Queda
// aunque la conversación se le devuelva a Paola; lo cambia ("Pasar a…") quien ve ese canal en su compañía.
// Vacío = sin vendedor. No toca 'actualizado' para no mover la conversación en la lista.
async function cambiarVendedor(deps, { empresa, convId, vendedor, quien }) {
  const db = deps.bases[empresa]; if (!db) throw Object.assign(new Error('Compañía desconocida'), { codigo: 'empresa' });
  if (!quien || (quien.empresa !== empresa && !quien.admin)) throw Object.assign(new Error('No puedes cambiar conversaciones de otra compañía'), { codigo: 'permiso' });
  const ref = db.collection('conversaciones').doc(String(convId || ''));
  const d = await ref.get(); if (!d.exists) throw Object.assign(new Error('Conversación no encontrada'), { codigo: 'conversacion' });
  const canal = canalDe(d.data());
  if (!puedeCanal(quien, canal, empresa)) throw Object.assign(new Error('No tienes el canal ' + (canal === 'instagram' ? 'Instagram' : 'WhatsApp')), { codigo: 'permiso' });
  const v = String(vendedor || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  await ref.set({ vendedor: v, vendedorCambiadoPor: quien.nombre || 'Equipo', vendedorCambiado: deps.ahora() }, { merge: true });
  return { vendedor: v };
}

module.exports = { palabraClave, motoDeTexto, textoComentaMoto, COMENTA_PUBLICO, mayus, textoLista, seguimientoVentas, textoSeguimiento, SEGUIMIENTO_TEXTO, procesarAviso, procesarMensaje, procesarInstagram, procesarComentario, procesarEstado, enviarEquipo, medioDeMensaje, extDe, ADJ_OK, puedeConv, cambiarVendedor, accionConversacion, ETAPAS, repartir, puedeCanal, sinPeligro, ubicar, telClave, contexto, areaDe, clienteDesdeLead, frenado, FRENO, llegoOtro, ultimosMensajes, yaHablaron, repite, recortarEnlaces, CORTESIA, ACK_COMPROBANTE, telDe, lineaVentas, NUMERO_VENTAS_ID, NUMERO_VENTAS_WEB_ID, LINEAS_VENTAS };
