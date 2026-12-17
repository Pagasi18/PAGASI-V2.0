import { conexionHka, flujoProduccion18, siguienteFiscal } from './imprenta-18-emision.mjs';

// Conexión de PAGASI 18 con la imprenta. Worker separado, sin credenciales de PAGASI 26.
const ORIGEN = 'https://18.pagasi.io';
const PROYECTO = 'pagasi-v2';
const AMBIENTES = {
  demo: { url: 'https://demoemisionv2.thefactoryhka.com.ve', usuario: 'HKA18_DEMO_USUARIO', clave: 'HKA18_DEMO_CLAVE', nombre: 'DEMO' },
  produccion: { url: 'https://emisionv2.thefactoryhka.com.ve', usuario: 'HKA18_PROD_USUARIO', clave: 'HKA18_PROD_CLAVE', nombre: 'PRODUCCION' }
};
const LECTURAS = { ultimo: '/api/UltimoDocumento', estado: '/api/EstadoDocumento', pdf: '/api/DescargaArchivo' };

const FIRESTORE = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO + '/databases/(default)/documents/';

function valorFirestore(v) {
  if (v.mapValue) return objetoFirestore(v.mapValue.fields);
  if (v.arrayValue) return (v.arrayValue.values || []).map(valorFirestore);
  if (Object.hasOwn(v, 'integerValue')) return Number(v.integerValue);
  return v.stringValue ?? v.doubleValue ?? v.booleanValue ?? v.timestampValue ?? null;
}
function objetoFirestore(campos) {
  return Object.fromEntries(Object.entries(campos || {}).map(([k, v]) => [k, valorFirestore(v)]));
}

export class Imprenta18 {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.env = env;
    this.cola = Promise.resolve();
    this.partes = new Map();
  }

  fetch(request) {
    const respuesta = this.cola.then(() => this.atender(request));
    this.cola = respuesta.catch(() => {});
    return respuesta;
  }

  async atender(request) {
    try {
      const { accion, datos } = await request.json();
      const actual = await this.storage.get('modo') || { ambiente: 'demo' };
      if (accion === 'modo') return Response.json({ ok: true, respuesta: actual });
      if (accion === 'cambiarAmbiente') {
        if (await this.storage.get('pendiente')) throw new Error('Primero concilia la factura pendiente de HKA.');
        if (datos.ambiente === 'demo') {
          const modo = { ...actual, ambiente: 'demo' };
          await this.storage.put('modo', modo);
          return Response.json({ ok: true, respuesta: modo });
        }
        if (datos.ambiente !== 'produccion' || datos.confirmacion !== 'PRODUCCION') {
          throw new Error('Para pasar a Producción escribe PRODUCCION.');
        }
        const hka = await conexionHka(this.env, AMBIENTES.produccion, fetch);
        const inicial = '585';
        const [ultimo, rangos] = await Promise.all([
          hka('/api/UltimoDocumento', { serie: '', tipoDocumento: '01' }), hka('/api/ConsultaNumeraciones', {})
        ]);
        if (String(rangos.respuesta?.codigo) !== '200') throw new Error('HKA no confirmó los rangos de producción de PAGASI 18.');
        let siguiente = '', aviso = '';
        try { siguiente = siguienteFiscal(ultimo, rangos, inicial); }
        catch (error) { aviso = error.message; }
        // Cambiar de ambiente no asigna números. La emisión vuelve a verificar el siguiente con HKA.
        const modo = { ambiente: 'produccion', inicial: String(inicial), siguiente, aviso };
        await this.storage.put('modo', modo);
        return Response.json({ ok: true, respuesta: modo });
      }
      const hka = await conexionHka(this.env, AMBIENTES.produccion, fetch);
      const leer = async ruta => {
        // Las partes de una revisión son inmutables. Cabeceras y números siempre se consultan en vivo.
        const parte = ruta.includes('/partes/');
        if (parte && this.partes.has(ruta)) return this.partes.get(ruta);
        const controlador = new AbortController();
        const limite = setTimeout(() => controlador.abort(), 15000);
        let r;
        try {
          r = await fetch(FIRESTORE + ruta, {
            headers: { Authorization: request.headers.get('Authorization') }, signal: controlador.signal
          });
        } finally { clearTimeout(limite); }
        if (r.status === 404) return null;
        if (!r.ok) throw new Error('No se pudo verificar la operación de PAGASI 18 en Firestore.');
        const valor = objetoFirestore((await r.json()).fields);
        if (parte) {
          if (this.partes.size >= 100) this.partes.clear();
          this.partes.set(ruta, valor);
        }
        return valor;
      };
      const flujo = flujoProduccion18(this.storage, leer, hka);
      if (accion === 'revisarLote') return Response.json({ ok: true, respuesta: await flujo.revisarLote(datos) });
      if (accion === 'revisarOctubre') return Response.json({ ok: true, respuesta: await flujo.revisarOctubre(datos) });
      if (accion !== 'emitir') throw new Error('Acción de imprenta incorrecta.');
      return Response.json({ ok: true, respuesta: await flujo.emitir(datos) });
    } catch (e) {
      return Response.json({ ok: false, reintentar: e.reintentar === true, error: e.message || 'No se pudo completar el envío a Imprenta.' }, { status: 409 });
    }
  }
}

async function esAdmin18(request, llamar){
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get('Authorization') || '')?.[1];
  if(!token) return false;
  let datos;
  try {
    const parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    datos = JSON.parse(atob(parte));
  } catch { return false; }
  if(datos.aud !== PROYECTO || datos.iss !== 'https://securetoken.google.com/' + PROYECTO || !/^[A-Za-z0-9_-]{6,128}$/.test(datos.sub || '')) return false;
  // Firestore valida firma y vigencia del token al leer la ficha propia.
  const ficha = await llamar(`https://firestore.googleapis.com/v1/projects/${PROYECTO}/databases/(default)/documents/usuarios/${datos.sub}`, {
    headers: { Authorization: 'Bearer ' + token }
  });
  if(!ficha.ok) return false;
  const campos = (await ficha.json()).fields || {};
  return campos.rol?.stringValue === 'Administrador' && campos.estado?.stringValue !== 'suspendido'
    && campos.suspendido?.booleanValue !== true && campos.eliminado?.booleanValue !== true;
}

async function consultar(request, env, llamar = fetch){
  const cors = { 'Access-Control-Allow-Origin': ORIGEN, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Content-Type': 'application/json; charset=utf-8', Vary: 'Origin' };
  const respuesta = (json, status = 200) => new Response(JSON.stringify(json), { status, headers: cors });
  if(new URL(request.url).pathname !== '/imprenta') return respuesta({ ok: false, error: 'Ruta no encontrada' }, 404);
  if(request.headers.get('Origin') !== ORIGEN) return respuesta({ ok: false, error: 'Origen no autorizado' }, 403);
  if(request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if(request.method !== 'POST') return respuesta({ ok: false, error: 'Método no permitido' }, 405);
  try {
    if(!await esAdmin18(request, llamar)) return respuesta({ ok: false, error: 'Requiere un administrador activo de PAGASI 18' }, 403);
    const b = await request.json().catch(() => null);
    if(!b) return respuesta({ ok: false, error: 'Pedido sin JSON' }, 400);
    const modo = b.accion === 'probarProduccion' || b.ambiente === 'produccion' ? 'produccion' : 'demo';
    const A = AMBIENTES[modo], datos = b.datos || {};
    if (['modo', 'cambiarAmbiente', 'revisarOctubre', 'revisarLote'].includes(b.accion) || (modo === 'produccion' && b.accion === 'emitir')) {
      if (!env.IMPRENTA18) return respuesta({ ok: false, error: 'El servidor fiscal de PAGASI 18 no está configurado' }, 503);
      const stub = env.IMPRENTA18.get(env.IMPRENTA18.idFromName('pagasi-v2'));
      const r = await stub.fetch('https://interno.pagasi18/imprenta', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: request.headers.get('Authorization') },
        body: JSON.stringify({ accion: b.accion, datos })
      });
      return respuesta(await r.json(), r.status);
    }
    const consulta = b.accion === 'probar' || b.accion === 'probarProduccion';
    const ruta = Object.hasOwn(LECTURAS, b.accion) ? LECTURAS[b.accion] : '';
    const emitirDemo = modo === 'demo' && b.accion === 'emitir';
    if(!consulta && !ruta && !emitirDemo) return respuesta({ ok: false, error: 'Emisión fiscal deshabilitada en esta preparación' }, 403);
    const leer = await conexionHka(env, A, llamar);
    const serie = String(datos.serie || '').slice(0, 20), tipoDocumento = String(datos.tipoDocumento || '01');
    if(consulta){
      const [ultimo, rangos] = await Promise.all([
        leer('/api/UltimoDocumento', { serie, tipoDocumento: '01' }), leer('/api/ConsultaNumeraciones', {})
      ]);
      return respuesta({ ok: ultimo.http === 200 && rangos.http === 200, ambiente: A.nombre,
        respuesta: { ultimaFactura: ultimo.respuesta, numeraciones: rangos.respuesta } });
    }
    if(emitirDemo){
      const doc = datos.documento?.DocumentoElectronico;
      if(!doc?.Encabezado || !Array.isArray(doc.DetallesItems)) return respuesta({ ok: false, error: 'Falta el documento de prueba' }, 400);
      const r = await leer('/api/Emision', { documentoElectronico: doc });
      return respuesta({ ok: r.http === 200, ambiente: A.nombre, ...r });
    }
    const cuerpo = { serie, tipoDocumento };
    if(b.accion !== 'ultimo') cuerpo.numeroDocumento = String(datos.numeroDocumento || '');
    if(b.accion === 'pdf') cuerpo.tipoArchivo = 'PDF';
    const r = await leer(ruta, cuerpo);
    return respuesta({ ok: r.http === 200, ambiente: A.nombre, ...r });
  } catch (e) {
    const mensaje = String(e.message || '');
    const conocido = /^(Faltan credenciales de PAGASI 18 en este ambiente|La imprenta no aceptó la conexión de PAGASI 18|No se pudo conectar con HKA \([A-Za-z]+\)\.)$/.test(mensaje);
    return respuesta({ ok: false, error: conocido ? mensaje : 'No se pudo completar la consulta de imprenta' }, 502);
  }
}

export default { fetch: (request, env) => consultar(request, env) };
export { consultar };
