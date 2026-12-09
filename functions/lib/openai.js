'use strict';

const URL = 'https://api.openai.com/v1/responses';
const MODELOS = { economica: 'gpt-5.4-nano', normal: 'gpt-5.4-mini', maxima: 'gpt-5.4' };
// USD por millón de tokens: https://developers.openai.com/api/docs/pricing
const PRECIOS = {
  [MODELOS.economica]: { entrada: 0.20, leida: 0.02, salida: 1.25 },
  [MODELOS.normal]: { entrada: 0.75, leida: 0.075, salida: 4.50 },
  [MODELOS.maxima]: { entrada: 2.50, leida: 0.25, salida: 15 }
};

const gastoNuevo = () => ({ llamadas: 0, entrada: 0, salida: 0, cacheLeida: 0, cacheEscrita: 0, costo: 0 });
const error = (mensaje, codigo) => Object.assign(new Error(mensaje), { codigo });

function costoDe(modelo, entrada, salida, cache = 0) {
  const precio = PRECIOS[modelo];
  // En GPT-5.4 una entrada de más de 272.000 tokens cambia la tarifa de toda la solicitud.
  const larga = modelo === MODELOS.maxima && entrada > 272000;
  const costoEntrada = (entrada - cache) * precio.entrada + cache * precio.leida;
  return (costoEntrada * (larga ? 2 : 1) + salida * precio.salida * (larga ? 1.5 : 1)) / 1e6;
}

function sumarUso(gasto, uso, modelo) {
  const total = +uso.input_tokens || 0;
  const cache = Math.min(total, +(uso.input_tokens_details || {}).cached_tokens || 0);
  const salida = +uso.output_tokens || 0;
  gasto.llamadas++;
  gasto.entrada += total - cache;
  gasto.cacheLeida += cache;
  gasto.salida += salida;
  gasto.costo += costoDe(modelo, total, salida, cache);
}

function errorAPI(status, fallo = {}) {
  const tipo = [fallo.code, fallo.type].join(' ');
  if (status === 401 || /invalid_api_key|authentication/.test(tipo)) return error('La clave de OpenAI no es válida.', 'clave');
  if (status === 402 || /insufficient_quota|billing/.test(tipo)) return error('OpenAI rechazó la solicitud por cuota o facturación.', 'saldo');
  if ([429, 503, 529].includes(status) || /rate_limit|overloaded/.test(tipo)) return error('OpenAI está ocupado.', 'ocupado');
  if (status === 413 || /context_length_exceeded|file_too_large|request_too_large/.test(tipo)) return error('La solicitud supera el tamaño permitido.', 'grande');
  if (status === 403 || /model_not_found|permission_denied/.test(tipo)) return error('La clave de OpenAI necesita acceso al modelo y a la API de respuestas.', 'permisosAPI');
  return error('OpenAI no pudo procesar la solicitud (HTTP ' + status + ').', 'openai');
}

async function pedir(apiKey, cuerpo, { fetchImpl = fetch, gasto, ms = 30000 } = {}) {
  if (!apiKey || apiKey === 'pendiente') throw error('Falta la clave de OpenAI.', 'clave');
  const ctl = new AbortController();
  const reloj = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetchImpl(URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...cuerpo, store: false }),
      signal: ctl.signal
    });
    const j = await r.json().catch(e => { if (ctl.signal.aborted || e.name === 'AbortError') throw e; return {}; });
    if (gasto && j.usage) sumarUso(gasto, j.usage, cuerpo.model);
    if (!r.ok || j.status === 'failed' || j.error) throw errorAPI(r.status, j.error || {});
    return j;
  } catch (e) {
    if (e.codigo) throw e;
    if (ctl.signal.aborted || e.name === 'AbortError') {
      if (gasto) { gasto.llamadas++; gasto.cortadas = (gasto.cortadas || 0) + 1; }
      throw error('OpenAI tardó demasiado.', 'tiempo');
    }
    throw error('No se pudo hablar con OpenAI.', 'red');
  } finally { clearTimeout(reloj); }
}

const herramienta = ({ name, description, input_schema, strict = false }) => ({ type: 'function', name, description, parameters: input_schema, strict });
const obligar = name => ({ type: 'function', name });
const texto = text => ({ type: 'input_text', text });
function archivo(mime, b64, nombre) {
  const url = 'data:' + mime + ';base64,' + b64;
  if (mime !== 'application/pdf') return { type: 'input_image', image_url: url, detail: 'high' };
  const filename = /\.pdf$/i.test(nombre) ? nombre : nombre + '.pdf';
  return { type: 'input_file', filename, file_data: url };
}

function argumentos(s) {
  try { const x = JSON.parse(s); return x && typeof x === 'object' && !Array.isArray(x) ? x : null; }
  catch (_) { return null; }
}
function leer(j) {
  const items = Array.isArray(j.output) ? j.output : [];
  const bloques = items.flatMap(x => x.type === 'message' && Array.isArray(x.content) ? x.content : []);
  return {
    items,
    usos: items.filter(x => x.type === 'function_call' && x.call_id).map(x => ({ id: x.call_id, name: x.name, input: argumentos(x.arguments) })),
    texto: bloques.filter(x => x.type === 'output_text').map(x => x.text).join('\n').trim(),
    negada: bloques.some(x => x.type === 'refusal') || j.incomplete_details?.reason === 'content_filter',
    cortada: j.status === 'incomplete'
  };
}

module.exports = { MODELOS, PRECIOS, costoDe, gastoNuevo, error, pedir, herramienta, obligar, texto, archivo, leer, sumarUso };
