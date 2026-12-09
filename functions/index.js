/* Cloud Functions (proyecto pagasi26-65ced, region us-east1) — Cobranza por WhatsApp.
     whatsappWebhook   GET: verificacion de Meta · POST: aviso de Meta, de WhatsApp (cobranza) o de
                       Instagram (ventas): se guarda crudo, se responde 200 y se procesa ·
                       POST /equipo: el panel manda un mensaje como equipo por el canal que toque ·
                       POST /aliados: un administrador crea el acceso de un aliado o le cambia la clave.
     recordatoriosWhatsApp  todos los dias 8:30 am (Caracas): las plantillas de cuotas.
   Secretos (firebase functions:secrets:set): WHATSAPP_VERIFY_TOKEN, WHATSAPP_ACCESS_TOKEN,
   WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET, OPENAI_API_KEY; y para los mensajes de
   Instagram (ventas, misma app de Meta y mismo webhook): INSTAGRAM_ACCESS_TOKEN, INSTAGRAM_ACCOUNT_ID.
   Las dos companias: la app por defecto es la 26; la 18 se abre con su projectId (la cuenta de
   servicio de las funciones tiene datastore.user en pagasi-v2).                            */
'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { getAuth } = require('firebase-admin/auth');
const crypto = require('crypto');
const meta = require('./lib/meta');
const cerebro = require('./lib/cerebro');
const procesar = require('./lib/procesar');
const recordatorios = require('./lib/recordatorios');
const metricas = require('./lib/metricas');
const aliados = require('./lib/aliados');
const grupo = require('./lib/grupo');
const ai = require('./lib/ai');
const aiConsultas = require('./lib/ai-consultas');
const expediente = require('./lib/expediente');

const VERIFY = defineSecret('WHATSAPP_VERIFY_TOKEN');
const TOKEN = defineSecret('WHATSAPP_ACCESS_TOKEN');
const PHONE_ID = defineSecret('WHATSAPP_PHONE_NUMBER_ID');
const APP_SECRET = defineSecret('WHATSAPP_APP_SECRET');
const OPENAI = defineSecret('OPENAI_API_KEY');
const IG_TOKEN = defineSecret('INSTAGRAM_ACCESS_TOKEN');
const IG_CUENTA = defineSecret('INSTAGRAM_ACCOUNT_ID');
const PROYECTOS = { '26': 'pagasi26-65ced', '18': 'pagasi-v2' };
const BUCKETS = { '26': 'pagasi26-65ced.firebasestorage.app', '18': 'pagasi-v2.firebasestorage.app' };
// El valor limpio de un secreto: 'echo valor | firebase functions:secrets:set' guarda un salto de
// linea al final (paso con WHATSAPP_VERIFY_TOKEN, 19-oct-2026) y Meta compara el token exacto.
const sec = p => String(p.value() || '').trim();

const app26 = getApps().find(a => a.name === '[DEFAULT]') || initializeApp({ projectId: PROYECTOS['26'], storageBucket: BUCKETS['26'] });
const app18 = getApps().find(a => a.name === 'p18') || initializeApp({ projectId: PROYECTOS['18'], storageBucket: BUCKETS['18'] }, 'p18');
const apps = { '26': app26, '18': app18 };
const bases = { '26': getFirestore(app26), '18': getFirestore(app18) };

function hoyCaracas() { return new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10); }
async function cfgAsistente() {
  // config/tasa: la tasa del euro BCV que guarda el panel cada día (bolívares a tasa euro, Adam 21-oct-2026)
  const [d, t] = await Promise.all([bases['26'].collection('config').doc('asistente').get(), bases['26'].collection('config').doc('tasa').get().catch(() => null)]);
  const c = d.exists ? d.data() : {}, tasa = t && t.exists ? t.data() : {};
  return { tasaEuro: parseFloat(tasa.tasaEuro) || 0, fechaEuro: String(tasa.fechaEuro || tasa.fechaActualizacion || '').slice(0, 10), instrucciones: c.instrucciones || '', instruccionesVentas: c.instruccionesVentas || '', datosPago: c.datosPago || '', datosPago26: c.datosPago26 || '', recordatoriosLista: Array.isArray(c.recordatoriosLista) ? c.recordatoriosLista : undefined, plantillas: c.plantillas || {}, empresaNombre: { '18': 'PAGASI 18', '26': 'PAGASI 26' }, conectado: !!c.conectado, recordatorios: c.recordatorios !== false,
    // Redes sociales (22-oct-2026): donde contesta cada asistente (apagada, el mensaje llega y lo
    // atiende el equipo) y la calidad de OpenAI de cada una. Sin escoger, todo encendido y "normal".
    responde: Object.assign({ whatsappCobranza: true, whatsappVentas: true, instagram: true, comentariosIg: true, messenger: true, comentariosFb: true }, c.responde || {}),
    calidad: Object.assign({ cobranza: 'normal', ventas: 'normal' }, c.calidad || {}),
    // Módulo AI (21-nov-2026): lo más que se puede gastar en OpenAI por día con las preguntas (dólares)
    // 0 la apaga; sin escoger (o algo que no es número), 10
    topeAIdia: (c.topeAIdia === 0 || c.topeAIdia === '0') ? 0 : (isFinite(+c.topeAIdia) && +c.topeAIdia > 0 ? +c.topeAIdia : 10),
    // Lista negra → Leer documentos (28-nov-2026): lo más que se puede gastar en OpenAI por día leyendo documentos
    // (dólares). 0 lo apaga; sin escoger, 10. La calidad va en calidad.documentos ('normal' o 'maxima').
    topeDocsDia: (c.topeDocsDia === 0 || c.topeDocsDia === '0') ? 0 : (isFinite(+c.topeDocsDia) && +c.topeDocsDia > 0 ? +c.topeDocsDia : 10),
    // 24-oct-2026: reparto, seguimiento y "Comenta MOTO" se guardan desde la ventana de Paola; sin estas líneas el
    // servidor no los veía y los interruptores no hacían nada
    reparto: c.reparto || {}, seguimiento: c.seguimiento || {}, comentaMoto: c.comentaMoto || {}, instagram: c.instagram || '' };
}
// Lo que necesita el asistente de ventas (Instagram): el catalogo de pagasi.io y las sedes de la 26
// Modelos que cada sede ha financiado (créditos de la 26), con el precio del crédito más reciente.
// Sirve para las sedes que no tienen catálogo en la web (p. ej. EK Trujillo). Caché de 15 minutos.
let _vendidas = { t: 0, datos: {} };
async function vendidasPorSede() {
  if (Date.now() - _vendidas.t < 15 * 60 * 1000) return _vendidas.datos;
  const s = await bases['26'].collection('creditos').get();
  const datos = {};
  s.docs.map(d => d.data() || {}).filter(c => c.concesionarioId && c.modelo && +c.precio > 0 && !c.eliminado && !['cancelado', 'pendiente_revision'].includes(c.estado))
    .sort((a, b) => String(b.creado || b.fecha || '').localeCompare(String(a.creado || a.fecha || '')))
    .forEach(c => { const m = (datos[c.concesionarioId] = datos[c.concesionarioId] || {}); const k = String(c.modelo).trim().toUpperCase(); if (!m[k]) m[k] = { modelo: String(c.modelo).trim(), precio: +c.precio, n: 0 }; m[k].n++; });
  _vendidas = { t: Date.now(), datos };
  return datos;
}
async function catalogoVentas() {
  const [cat, conc] = await Promise.all([bases['26'].collection('catalogo').get(), bases['26'].collection('concesionarios').get()]);
  let cond = null; const motos = [];
  cat.docs.forEach(d => { const x = d.data() || {}; if (d.id === '_condiciones') cond = x; else motos.push(Object.assign({ id: d.id }, x)); });
  let vendidas = {}; try { vendidas = await vendidasPorSede(); } catch (e) { logger.warn('vendidas', { error: String(e && e.message || e).slice(0, 120) }); }
  const sedes = conc.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(c => c && c.activo !== false && !c.eliminado).map(c => ({ nombre: c.nombre || '', ciudad: c.ciudad || '', direccion: c.direccion || '', vendidas: Object.values(vendidas[c.id] || {}).sort((a, b) => b.n - a.n).slice(0, 12) }));
  return { motos, cond, sedes };
}
function storageDe(empresa) {
  // Se guarda con un token de descarga, igual que las fotos que sube el portal: la URL abre
  // desde el panel sin firmar nada ni dar permisos extra a la cuenta de las funciones.
  return { async subir(ruta, bytes, mime) {
    const bucket = getStorage(apps[empresa]).bucket(BUCKETS[empresa]);
    const token = crypto.randomUUID();
    await bucket.file(ruta).save(bytes, { contentType: mime, resumable: false, metadata: { cacheControl: 'private, max-age=0', metadata: { firebaseStorageDownloadTokens: token } } });
    return `https://firebasestorage.googleapis.com/v0/b/${BUCKETS[empresa]}/o/${encodeURIComponent(ruta)}?alt=media&token=${token}`;
  } };
}
function configurado(v) { return !!v && v !== 'pendiente'; }
function armarDeps(cfg) {
  const m = meta.cliente({ accessToken: sec(TOKEN), phoneNumberId: sec(PHONE_ID) });
  // Ventas contesta por su propio numero (1-nov-2026). Solo se aceptan los dos numeros de Pagasi
  const mVentas = meta.cliente({ accessToken: sec(TOKEN), phoneNumberId: '1415108271676379' });
  const metaPara = id => (id === '1415108271676379' ? mVentas : m);
  const ig = configurado(sec(IG_TOKEN)) && configurado(sec(IG_CUENTA)) ? meta.clienteInstagram({ accessToken: sec(IG_TOKEN), accountId: sec(IG_CUENTA) }) : null;
  // Bajar una foto por su enlace (las de Instagram) para guardarla en Storage antes de que venza
  // tope (bytes): si pesa más no se baja (23-nov-2026: también audios, videos y archivos)
  const bajarUrl = async (url, tope) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const grande = () => Object.assign(new Error('El archivo pesa más de lo que se puede guardar'), { codigo: 'grande' });
    if (tope && +r.headers.get('content-length') > tope) throw grande();
    const bytes = Buffer.from(await r.arrayBuffer()); if (tope && bytes.length > tope) throw grande();
    return { bytes, mime: String(r.headers.get('content-type') || '').split(';')[0] };
  };
  return { bases, storage: storageDe, bajarUrl, meta: m, metaPara, metaIG: ig, instagramId: configurado(sec(IG_CUENTA)) ? sec(IG_CUENTA) : '', ventas: catalogoVentas, cfg, ahora: () => new Date().toISOString(), hoy: hoyCaracas, log: (q, d) => logger.info(q, d || {}),
    cerebro: { leerComprobante: async ({ bytes, mime }) => { const r = await cerebro.leerComprobante({ apiKey: sec(OPENAI), bytes, mime }); anotarGasto('cobranza', r && r.gasto); return r; }, pensar: async ({ sistema, mensajes, calidad, area }) => { const r = await cerebro.pensar({ apiKey: sec(OPENAI), sistema, mensajes, calidad }); anotarGasto(area || 'ventas', r && r.gasto); return r; } } };
}
// Lo que gasta cada asistente por día, en config/asistenteUso de la 26 (23-oct-2026, Adam: "ya nos
// gastamos $40 en Paola y Patricia, ¿me ayudas a bajar los costos?"): así se ve el costo real en el
// panel y no un cálculo. dias.{fecha}.{ventas|cobranza}: llamadas, tokens y costo en dólares.
function anotarGasto(area, g) {
  if (!g || !g.llamadas) return;
  const inc = {}; ['llamadas', 'entrada', 'salida', 'cacheLeida', 'cacheEscrita'].forEach(k => { inc[k] = FieldValue.increment(g[k] || 0); });
  inc.costo = FieldValue.increment(Math.round((g.costo || 0) * 1e6) / 1e6);
  return bases['26'].collection('config').doc('asistenteUso').set({ dias: { [hoyCaracas()]: { [area === 'cobranza' ? 'cobranza' : area === 'ai' ? 'ai' : area === 'documentos' ? 'documentos' : 'ventas']: inc } }, actualizado: new Date().toISOString() }, { merge: true }).catch(e => logger.warn('gasto no anotado', { error: String(e && e.message || e).slice(0, 120) }));
}
// El tope diario de la AI (revisión 21-nov-2026): se lleva en uso_ai/{fecha} de la 26, que el navegador
// no puede leer ni escribir (las Reglas niegan toda colección que no nombran). Antes de llamar a OpenAI se
// APARTA lo más que podría costar la pregunta (así varias a la vez no pasan el tope) y al terminar se
// devuelve lo apartado y se suma lo que de verdad costó. Si el servidor se cae a mitad, lo apartado queda
// apartado ese día: falla del lado seguro.
// Se aparta lo que podría costar la pregunta, o lo que quede libre si es menos (con un tope chico la AI igual
// funciona); si no queda ni para una vuelta: 'topeDia' si ya se gastó, 'enCurso' si lo tienen apartado otras preguntas.
// Dónde se lleva la cuenta: la AI en uso_ai; leer documentos (28-nov-2026), aparte, en uso_docs. Ninguna de
// las dos colecciones está en las Reglas: el navegador no las puede leer ni escribir.
async function reservarAI(dia, tope, reserva, minimo, col) {
  const ref = (col === 'uso_docs' ? bases['26'].collection('uso_docs') : bases['26'].collection('uso_ai')).doc(dia);
  return bases['26'].runTransaction(async tx => {
    const d = await tx.get(ref), x = d.exists ? d.data() : {};
    const costo = Math.max(0, +x.costo || 0), reservado = Math.max(0, +x.reservado || 0);   // nada negativo ni raro regala tope
    const libre = Math.round((tope - costo - reservado) * 1e6) / 1e6;
    if (libre < minimo) return { motivo: costo + minimo > tope ? 'topeDia' : 'enCurso' };
    const aparta = Math.min(reserva, libre);
    // si se apartó menos de lo normal, por qué: lo gastado del día o lo que tienen apartado otras preguntas
    const recorte = aparta < reserva ? (costo + reserva > tope ? 'topeDia' : 'enCurso') : undefined;
    tx.set(ref, { costo, reservado: reservado + aparta, actualizado: new Date().toISOString() }, { merge: true });
    return { aparta, recorte };
  });
}
async function cerrarGastoAI(dia, reserva, g, col, area) {
  const cambio = { actualizado: new Date().toISOString() };
  if (reserva) cambio.reservado = FieldValue.increment(-reserva);
  if (g && g.llamadas) { cambio.costo = FieldValue.increment(Math.round((g.costo || 0) * 1e6) / 1e6); cambio.llamadas = FieldValue.increment(g.llamadas); }
  await Promise.all([
    (col === 'uso_docs' ? bases['26'].collection('uso_docs') : bases['26'].collection('uso_ai')).doc(dia).set(cambio, { merge: true }).catch(e => logger.warn('tope ai no anotado', { error: String(e && e.message || e).slice(0, 120) })),
    anotarGasto(area || 'ai', g)
  ]);
}

// Quien escribe desde el panel: su token de Firebase (de la 26 o de la 18) y su ficha en /usuarios
// Tope de mensajes del equipo por persona (auditoría del 24-oct-2026, A3): 20 por minuto en cada instancia
const _envios = new Map();
function topeEquipo(uid) { const t = Date.now(), l = (_envios.get(uid) || []).filter(x => t - x < 60000); if (l.length >= 20) return false; l.push(t); _envios.set(uid, l); return true; }
async function quienEscribe(req) {
  // Detrás de la puerta pública (API Gateway) el Authorization original del panel llega en
  // X-Forwarded-Authorization; directo a Cloud Run, en Authorization.
  const h = String(req.headers['x-forwarded-authorization'] || req.headers.authorization || ''); const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) return null;
  for (const emp of ['26', '18']) {
    try {
      const dec = await getAuth(apps[emp]).verifyIdToken(tok);
      const u = await bases[emp].collection('usuarios').doc(dec.uid).get();
      if (u.exists && u.data().rol !== 'Aliado' && u.data().suspendido !== true && u.data().eliminado !== true) return { empresa: emp, uid: dec.uid, nombre: u.data().nombre || dec.email || 'Equipo', admin: ['Administrador', 'admin'].includes(u.data().rol), rol: u.data().rol || '', permisos: Array.isArray(u.data().permisos) ? u.data().permisos : [] };
    } catch (e) { /* no es de esta compania */ }
  }
  return null;
}

// El API Gateway es el único invocador de Cloud Run. Aquí se valida la firma de Meta
// o el token de Firebase del usuario según la ruta.
// memory 1GiB (antes 512MiB): «Leer documentos» recibe hasta ~16 MB de archivos en un pedido y este mismo
// servicio atiende los avisos de Meta; con 512 dos lecturas pesadas a la vez lo podían tumbar (revisión 28-nov-2026)
exports.whatsappWebhook = onRequest({ region: 'us-east1', invoker: ['webhook-gateway@pagasi26-65ced.iam.gserviceaccount.com'], secrets: [VERIFY, TOKEN, PHONE_ID, APP_SECRET, OPENAI, IG_TOKEN, IG_CUENTA], memory: '1GiB', timeoutSeconds: 120, cors: true }, async (req, res) => {
  if (req.method === 'GET') {
    const reto = meta.verificacion(req.query, sec(VERIFY));
    if (reto) return res.status(200).send(reto);
    return res.status(403).send('verificacion rechazada');
  }
  if (req.method !== 'POST') return res.status(405).send('método no permitido');

  // El panel: POST /equipo { empresa, conv, texto, imagen?, adjunto? } · { empresa, conv, accion: 'vendedor', vendedor } (Pasar a…)
  //           POST /equipo { empresa, conv, accion: 'medio', msg } (bajar ahora el archivo de un mensaje)
  //           POST /equipo { accion: 'resumenGrupo', fresco? } (módulo PAGASI 18 + 26)
  //           POST /equipo { accion: 'preguntaAI', pregunta, historial } (módulo AI)
  //           POST /equipo { accion: 'leerDocumentos', archivos: [{ nombre, b64 }] } (Lista negra → Leer documentos)
  if (/\/equipo\/?$/.test(req.path || '')) {
    const tEntrada = Date.now();
    const quien = await quienEscribe(req);
    if (!quien) return res.status(401).json({ error: 'Sin sesión del sistema' });
    // PAGASI 18 + 26 (21-nov-2026): lo básico de las dos compañías juntas, calculado en el momento
    // en que alguien abre el módulo. Solo sumas: no sale ningún dato de clientes ni se guarda nada.
    if ((req.body || {}).accion === 'resumenGrupo') {
      if (!grupo.puedeVer(quien)) return res.status(403).json({ error: 'No tienes acceso a PAGASI 18 + 26', codigo: 'permiso' });
      try {
        const r = await grupo.resumenGrupo({ bases, hoy: hoyCaracas(), ahora: new Date().toISOString(), log: (q, d) => logger.info(q, d) }, { fresco: (req.body || {}).fresco === true });
        return res.status(200).json(Object.assign({ ok: true }, r));
      } catch (e) { logger.error('grupo', e); return res.status(500).json({ error: 'No se pudo calcular: ' + String(e && e.message || e).slice(0, 160) }); }
    }
    // AI (21-nov-2026): las preguntas de los administradores sobre los datos de las dos compañías.
    // OpenAI escoge las consultas (functions/lib/ai-consultas.js) y explica lo que dan. Solo lee.
    if ((req.body || {}).accion === 'preguntaAI') {
      if (!ai.puedeUsar(quien)) return res.status(403).json({ error: 'No tienes acceso a la AI', codigo: 'permiso' });
      if (!ai.tope(quien.uid)) return res.status(429).json({ error: 'Muchas preguntas seguidas: espera unos minutos.', codigo: 'tope' });
      const t0 = Date.now(), dia = hoyCaracas();
      let reserva = 0;
      try {
        const cfg = await cfgAsistente();
        if (!(cfg.topeAIdia > 0)) return res.status(503).json({ error: ai.MENSAJES.apagada, codigo: 'apagada' });
        // una pregunta de datos necesita al menos dos vueltas (la consulta y la respuesta): con menos no se empieza
        const reservaQ = ai.reservaDe(cfg.calidad.ai), minimoQ = Math.min(reservaQ, 2 * ai.costoVueltaDe(cfg.calidad.ai));
        const apartado0 = await reservarAI(dia, cfg.topeAIdia, reservaQ, minimoQ);
        if (!apartado0.aparta) return res.status(429).json({ error: ai.MENSAJES[apartado0.motivo], codigo: apartado0.motivo });
        reserva = apartado0.aparta;
        const r = await ai.preguntar({ apiKey: sec(OPENAI), datos: () => aiConsultas.cargar(bases, dia), datosEquipo: () => aiConsultas.cargarEquipo(bases, dia), esAdmin: !!quien.admin, hoy: dia, ahora: new Date(), calidad: cfg.calidad.ai, plazo: tEntrada + ai.PLAZO_MS, presupuesto: reserva, recorte: apartado0.recorte },
          { pregunta: (req.body || {}).pregunta, historial: (req.body || {}).historial });
        const apartado = reserva; reserva = 0;
        await cerrarGastoAI(dia, apartado, r.gasto);       // antes de responder: después Cloud Run congela lo pendiente
        const costo = Math.round((r.gasto.costo || 0) * 10000) / 10000;
        logger.info('ai', { ms: Date.now() - t0, llamadas: r.gasto.llamadas, consultas: r.consultas.length, graficos: r.graficos.length, costo });
        return res.status(200).json({ ok: true, respuesta: r.respuesta, graficos: r.graficos, consultas: r.consultas, costo });
      } catch (e) {
        const cod = e.codigo || 'error';
        if (reserva || (e.gasto && e.gasto.llamadas)) await cerrarGastoAI(dia, reserva, e.gasto);
        reserva = 0;
        logger.warn('ai-fallo', { codigo: cod, ms: Date.now() - t0, error: String(e && e.message || e).slice(0, 160) });
        return res.status(cod === 'entrada' ? 400 : ['clave', 'permisosAPI', 'saldo', 'ocupado', 'tiempo', 'red', 'apagada'].includes(cod) ? 503 : 500).json({ error: cod === 'entrada' ? e.message : (ai.MENSAJES[cod] || ai.MENSAJES.error), codigo: cod });
      }
    }
    // Lista negra → Leer documentos (28-nov-2026, lo pidió Luis Márquez): OpenAI lee los papeles del cliente
    // (PDF o fotos) y devuelve los datos de la ficha. Solo Verificación (permiso «Lista negra») y administradores.
    // No se guarda nada: ni los archivos ni lo leído; en el registro solo van cuentas (sin nombres ni cédulas).
    if ((req.body || {}).accion === 'leerDocumentos') {
      if (!expediente.puedeLeer(quien)) return res.status(403).json({ error: expediente.MENSAJES.permiso, codigo: 'permiso' });
      if (!expediente.tope(quien.uid)) return res.status(429).json({ error: expediente.MENSAJES.tope, codigo: 'tope' });
      const t0 = Date.now(), dia = hoyCaracas();
      let reserva = 0;
      try {
        const prep = expediente.preparar((req.body || {}).archivos);
        const cfg = await cfgAsistente();
        if (!(cfg.topeDocsDia > 0)) return res.status(503).json({ error: expediente.MENSAJES.apagada, codigo: 'apagada' });
        const calidad = cfg.calidad.documentos, reservaQ = expediente.reservaDe(prep.resumen, calidad);
        // si esta sola lectura ya no cabe en el tope del día, mañana tampoco va a caber: se dice eso, no «mañana vuelve»
        if (reservaQ > cfg.topeDocsDia) return res.status(413).json({ error: expediente.MENSAJES.topeChico, codigo: 'topeChico' });
        const apartado0 = await reservarAI(dia, cfg.topeDocsDia, reservaQ, reservaQ, 'uso_docs');
        if (!apartado0.aparta) return res.status(429).json({ error: expediente.MENSAJES[apartado0.motivo], codigo: apartado0.motivo });
        reserva = apartado0.aparta;
        const r = await expediente.leer({ apiKey: sec(OPENAI), calidad, plazo: tEntrada + expediente.PLAZO_MS, hoy: dia }, prep);
        const apartado = reserva; reserva = 0;
        await cerrarGastoAI(dia, apartado, r.gasto, 'uso_docs', 'documentos');       // antes de responder: después Cloud Run congela lo pendiente
        const costo = Math.round((r.gasto.costo || 0) * 10000) / 10000;
        logger.info('documentos', { ms: Date.now() - t0, archivos: prep.resumen.archivos, hojas: prep.resumen.paginas, mb: Math.round(prep.resumen.bytes / 104857.6) / 10, modelo: r.modelo, costo });
        return res.status(200).json({ ok: true, datos: r.datos, costo });
      } catch (e) {
        const cod = e.codigo || 'error';
        if (reserva || (e.gasto && e.gasto.llamadas)) await cerrarGastoAI(dia, reserva, e.gasto, 'uso_docs', 'documentos');
        reserva = 0;
        // un error de entrada trae el nombre del archivo (que suele ser el del cliente): al registro va solo el código
        logger.warn('documentos-fallo', { codigo: cod, ms: Date.now() - t0, error: cod === 'entrada' ? '' : String(e && e.message || e).slice(0, 160) });
        return res.status(cod === 'entrada' ? 400 : cod === 'grande' ? 413 : ['clave', 'permisosAPI', 'saldo', 'ocupado', 'tiempo', 'red'].includes(cod) ? 503 : 500).json({ error: cod === 'entrada' ? e.message : (expediente.MENSAJES[cod] || expediente.MENSAJES.error), codigo: cod });
      }
    }
    if ((req.body || {}).accion === 'vendedor') {
      try {
        const r = await procesar.cambiarVendedor({ bases, ahora: () => new Date().toISOString() }, { empresa: String((req.body || {}).empresa || quien.empresa), convId: String((req.body || {}).conv || ''), vendedor: (req.body || {}).vendedor, quien });
        return res.status(200).json(Object.assign({ ok: true }, r));
      } catch (e) { return res.status(e.codigo === 'permiso' ? 403 : 400).json({ error: e.message, codigo: e.codigo || '' }); }
    }
    // Notas internas, etapa del cliente y calificar a la asistente (24-oct-2026)
    if (['nota', 'etapa', 'calificar'].includes((req.body || {}).accion)) {
      try {
        const b = req.body || {};
        const r = await procesar.accionConversacion({ bases, ahora: () => new Date().toISOString() }, { empresa: String(b.empresa || quien.empresa), convId: String(b.conv || ''), accion: b.accion, texto: b.texto, etapa: b.etapa, msgId: b.msg, voto: b.voto, quien });
        return res.status(200).json(Object.assign({ ok: true }, r));
      } catch (e) { return res.status(e.codigo === 'permiso' ? 403 : 400).json({ error: e.message, codigo: e.codigo || '' }); }
    }
    if (!topeEquipo(quien.uid)) return res.status(429).json({ error: 'Demasiados mensajes seguidos: espera un minuto', codigo: 'tope' });
    // Bajar ahora la nota de voz, el video o el documento de un mensaje que no quedó guardado al llegar (23-nov-2026)
    if ((req.body || {}).accion === 'medio') {
      try {
        const b = req.body || {}, cfg = await cfgAsistente();
        const r = await procesar.medioDeMensaje(armarDeps(cfg), { empresa: String(b.empresa || quien.empresa), convId: String(b.conv || ''), msgId: String(b.msg || ''), quien });
        return res.status(200).json(Object.assign({ ok: true }, r));
      } catch (e) { return res.status(e.codigo === 'permiso' ? 403 : e.codigo === 'vencido' ? 410 : 400).json({ error: e.message, codigo: e.codigo || '' }); }
    }
    try {
      const cfg = await cfgAsistente();
      const r = await procesar.enviarEquipo(armarDeps(cfg), { empresa: String((req.body || {}).empresa || quien.empresa), convId: String((req.body || {}).conv || ''), texto: (req.body || {}).texto, imagen: (req.body || {}).imagen, adjunto: (req.body || {}).adjunto, por: quien.nombre, quien });
      return res.status(200).json({ ok: true, metaId: r.metaId });
    } catch (e) { return res.status(e.codigo === 'ventana' ? 409 : e.codigo === 'permiso' ? 403 : 400).json({ error: e.message, codigo: e.codigo || '' }); }
  }

  // El panel: POST /aliados { accion: 'crear' | 'clave' | 'acceso', ... } — accesos al portal de
  // aliados. Solo un administrador (de la 26 o de la 18); las cuentas se crean siempre en la 26.
  if (/\/aliados\/?$/.test(req.path || '')) {
    const quien = await quienEscribe(req);
    if (!quien || !quien.admin) return res.status(403).json({ error: 'Solo un administrador del sistema maneja los accesos de los aliados.' });
    try {
      const r = await aliados.accion({ auth: getAuth(apps['26']), db: bases['26'], ahora: () => new Date().toISOString() }, quien, req.body || {});
      logger.info('aliados', { accion: String((req.body || {}).accion || ''), por: quien.nombre, empresa: quien.empresa });
      return res.status(200).json(r);
    } catch (e) { return res.status(e.status || 500).json({ error: e.status ? e.message : 'No se pudo: ' + String(e.message || e).slice(0, 160), codigo: e.codigo || '' }); }
  }

  // El aviso de Meta: firma, guardar crudo, responder, procesar
  const crudo = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body || {});
  const secreto = sec(APP_SECRET) || '';
  if (!secreto || secreto === 'pendiente') { logger.warn('falta WHATSAPP_APP_SECRET: el aviso se rechaza'); return res.status(401).send('falta el secreto de la app'); }
  if (!meta.firmaValida(crudo, req.headers['x-hub-signature-256'], secreto)) { logger.warn('firma inválida'); return res.status(401).send('firma inválida'); }
  const cuerpo = req.body || {};
  const parsed = meta.parsearWebhook(cuerpo);
  const avisoRef = bases['26'].collection('webhooks_meta').doc();
  const nComentarios = (parsed.comentarios || []).length;
  await avisoRef.set({ recibido: new Date().toISOString(), objeto: parsed.objeto || '', mensajes: parsed.mensajes.length, estados: parsed.estados.length, comentarios: nComentarios, crudo: crudo.slice(0, 200000) }).catch(() => {});
  if (!parsed.mensajes.length && !parsed.estados.length && !nComentarios) return res.status(200).send('EVENT_RECEIVED');
  // Se procesa ANTES de responder: Cloud Run le quita la CPU al contenedor en cuanto sale la
  // respuesta y lo que quedaba pendiente (pensar, mandar) se congelaba (19-oct-2026). Meta espera
  // la respuesta unos segundos, asi que hay un tope: si no termina en 20 s se responde igual y
  // el resto sigue como pueda.
  const inicio = Date.now();
  const trabajo = (async () => {
    try {
      const cfg = await cfgAsistente();
      const r = await procesar.procesarAviso(armarDeps(cfg), parsed);
      await avisoRef.set({ procesado: new Date().toISOString(), ms: Date.now() - inicio, resultado: JSON.stringify(r).slice(0, 4000) }, { merge: true }).catch(() => {});
    } catch (e) { logger.error('procesar', e); await avisoRef.set({ error: String(e && e.message || e).slice(0, 500), ms: Date.now() - inicio }, { merge: true }).catch(() => {}); }
  })();
  await Promise.race([trabajo, new Promise(ok => setTimeout(ok, 20000))]);
  res.status(200).send('EVENT_RECEIVED');
});

exports.recordatoriosWhatsApp = onSchedule({ schedule: '30 8 * * *', timeZone: 'America/Caracas', region: 'us-east1', secrets: [TOKEN, PHONE_ID], memory: '1GiB', timeoutSeconds: 540 }, async () => {
  const cfg = await cfgAsistente();
  if (!cfg.conectado) { logger.info('recordatorios: Meta no está conectado, no se manda nada'); return; }
  // Interruptor aparte (config/asistente.recordatorios === false): el numero puede estar conectado
  // para conversar sin que salgan todavia las plantillas de cuotas (hace falta metodo de pago en la
  // cuenta de WhatsApp y el OK de Adam para escribirle a toda la cartera).
  if (!cfg.recordatorios) { logger.info('recordatorios: apagados en config/asistente (recordatorios=false)'); return; }
  const r = await recordatorios.correr(armarDeps(cfg), { plantillas: cfg.plantillas, lista: cfg.recordatoriosLista });
  logger.info('recordatorios', { resultado: r });
  await bases['26'].collection('recordatorios_corridas').add({ hoy: hoyCaracas(), corrido: new Date().toISOString(), resultado: r }).catch(() => {});
});

// Métricas de Instagram para Redes sociales (22-oct-2026): seguidores, publicaciones y los "me gusta"
// y comentarios de cada una, cada 2 horas, en config/redesMetricas de la 26 (lo lee el personal; son
// datos públicos de la cuenta). seguidoresDias guarda un número por día para ver cómo crece.
// Seguimiento automático de Paola (24-oct-2026): cada hora de 9 am a 7 pm. Solo manda si está encendido en
// config/asistente.seguimiento (ventana de Paola).
exports.seguimientoVentas = onSchedule({ schedule: '10 9-19 * * *', timeZone: 'America/Caracas', region: 'us-east1', secrets: [TOKEN, PHONE_ID, IG_TOKEN, IG_CUENTA], memory: '512MiB', timeoutSeconds: 300 }, async () => {
  const cfg = await cfgAsistente();
  const r = await procesar.seguimientoVentas(armarDeps(cfg));
  logger.info('seguimiento', { resultado: r });
});

exports.metricasRedes = onSchedule({ schedule: '15 */2 * * *', timeZone: 'America/Caracas', region: 'us-east1', secrets: [IG_TOKEN, IG_CUENTA], memory: '256MiB', timeoutSeconds: 120 }, async () => {
  const tok = sec(IG_TOKEN), cuenta = sec(IG_CUENTA);
  if (!configurado(tok) || !configurado(cuenta)) { logger.info('metricas: Instagram no está configurado'); return; }
  const ig = await metricas.instagram(fetch, { token: tok, cuenta });
  await bases['26'].collection('config').doc('redesMetricas').set({ instagram: ig, seguidoresDias: { [hoyCaracas()]: ig.seguidores }, actualizado: new Date().toISOString() }, { merge: true });
  logger.info('metricas', { seguidores: ig.seguidores, posts: ig.posts.length });
});
