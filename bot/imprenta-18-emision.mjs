// Emisión manual de las operaciones que ya están guardadas en el precierre de PAGASI 18.
import Declarado from '../logic/ventas18-declarado.js';
import Modelo from '../logic/imprenta-modelo-18.js';
const CORREO_RESPALDO = 'pagos@pagasi.io';

// También cubre pestañas abiertas antes de actualizar la validación. Solo cambia
// el destinatario del documento en tránsito, nunca el cliente ni el precierre.
function prepararCorreo(factura, usarRespaldo = false) {
  const comprador = factura?.Encabezado?.Comprador;
  if (!comprador) return;
  const correos = comprador.Correo;
  if (correos != null && (!Array.isArray(correos) || correos.length > 1)) return;
  if (usarRespaldo || !Modelo.correoValido(correos?.[0])) comprador.Correo = [CORREO_RESPALDO];
}

function rechazoSoloCorreo(resultado) {
  const validaciones = resultado.respuesta?.validaciones;
  return resultado.http === 200 && String(resultado.respuesta?.codigo) === '203' &&
    Array.isArray(validaciones) && validaciones.length > 0 && validaciones.every(v =>
      typeof v === 'string' && /correo (?:electr[oó]nico )?(?:inv[aá]lido|no v[aá]lido|v[aá]lido)/i.test(v));
}
const fechaValida = /^\d{4}-(0[1-9]|1[0-2])-([012]\d|3[01])$/;
const periodoValido = /^\d{4}-(0[1-9]|1[0-2])$/;
const idValido = /^[\w-]{1,128}$/;
const numeroFiscal = n => String(n).padStart(10, '0');
const centavos = v => Math.round(Number(v) * 100);
const detalleHka = r => r.respuesta?.estado || r.respuesta?.resultado || r.respuesta || {};
const PRIMERA = 585;
const hoyCaracas = () => new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);

function fechaMinima(hoy) {
  const fecha = new Date(hoy + 'T12:00:00Z');
  fecha.setUTCDate(fecha.getUTCDate() - 45);
  return fecha.toISOString().slice(0, 10);
}

function fechaValidaParaEmitir(fecha, hoy) {
  if (typeof fecha !== 'string' || !fechaValida.test(fecha) || fecha < fechaMinima(hoy) || fecha > hoy) return false;
  const calendario = new Date(fecha + 'T12:00:00Z');
  return Number.isFinite(+calendario) && calendario.toISOString().slice(0, 10) === fecha;
}

function filaFiscalOctubre(fila, fecha, hoy) {
  if (!fecha) return Declarado.fiscal(fila);
  if (!fechaValidaParaEmitir(fecha, hoy)) {
    throw new Error('La fecha elegida para el lote debe estar entre ' + fechaMinima(hoy) + ' y ' + hoy + '.');
  }
  return Declarado.fiscal({ ...fila, fechaEmision: fecha });
}

// El precierre ordinario ya está expresado en bolívares. La pantalla exige
// una fecha explícita para las pendientes vencidas de noviembre.
function filaParaEmitir(fila, datos, hoy) {
  if (datos.periodo === '2026-10') return filaFiscalOctubre(fila, datos.fechaLote, hoy);
  if (!datos.fechaLote) return fila;
  if (datos.periodo !== '2026-11' || !fechaValidaParaEmitir(datos.fechaLote, hoy) ||
      !datos.fechaLote.startsWith('2026-11-')) throw new Error('Elige una fecha vigente de noviembre.');
  if (fila.fechaEmision >= fechaMinima(hoy)) return fila;
  if (!/^2026-11-(0[1-9]|[12]\d|30)$/.test(fila.fechaEmision)) throw new Error('Revisa la fecha guardada en noviembre.');
  return { ...fila, fechaEmision: datos.fechaLote };
}

function diferenciaFiscal(factura, operacion, hoy) {
  const encabezado = factura?.Encabezado;
  const id = encabezado?.IdentificacionDocumento, comprador = encabezado?.Comprador;
  if (!id || id.TipoDocumento !== '01' || id.Serie !== '' || id.Moneda !== 'BSD') return 'encabezado';
  if (!fechaValidaParaEmitir(operacion.fechaEmision, hoy) ||
      id.FechaEmision !== operacion.fechaEmision.split('-').reverse().join('/') || id.FechaVencimiento !== id.FechaEmision) return 'fecha de emisión';
  if (id.TransaccionId !== operacion.id.replace(/[^a-z0-9]/gi, '').slice(0, 50)) return 'identificador de la operación';
  if (!comprador?.NumeroIdentificacion || !Array.isArray(comprador.Correo) || comprador.Correo.length !== 1 ||
      !Modelo.correoValido(comprador.Correo[0])) return 'identificación o correo';
  if (operacion.rif) {
    const rif = String(comprador.TipoIdentificacion || '') + comprador.NumeroIdentificacion;
    const guardado = String(operacion.rif).replace(/[.\s-]/g, '').toUpperCase();
    // Igual que en el libro, la cédula sin letra se registra como V. Conservar todos los dígitos.
    const esperado = operacion.precisionFuente && /^\d+$/.test(guardado) ? 'V' + guardado : guardado;
    if (!/^[VEJGPC]\d+$/.test(rif) || rif !== esperado) return 'RIF del comprador';
  }
  const t = encabezado.Totales;
  if (!t) return 'totales';
  const items = factura.DetallesItems;
  if (!Array.isArray(items) || !items.length) return 'detalle';
  const esperadas = operacion.lineas.filter(l => l.k !== 'igtf' && centavos(l.monto) > 0);
  const claves = items.map(i => [String(i.CodigoPLU).toLowerCase(), centavos(i.PrecioItem), centavos(i.ValorIVA)].join(':')).sort();
  const canonicas = esperadas.map(l => [l.k, centavos(l.monto), centavos(l.iva)].join(':')).sort();
  if (JSON.stringify(claves) !== JSON.stringify(canonicas)) return 'líneas de la factura';
  return centavos(t.MontoExentoTotal) === centavos(operacion.exento) &&
    centavos(t.MontoGravadoTotal) === centavos(operacion.base) &&
    centavos(t.TotalIVA) === centavos(operacion.iva) &&
    centavos(t.TotalIGTF ?? 0) === centavos(operacion.igtf) &&
    centavos(t.TotalAPagar) === centavos(operacion.total) ? '' : 'totales';
}

function fiscalValido(factura, operacion, hoy) {
  return diferenciaFiscal(factura, operacion, hoy) === '';
}

async function leerPrecierre(leer, datos) {
  const { periodo, revision } = datos;
  if (!periodoValido.test(periodo) || periodo < '2026-10' || !Number.isInteger(revision)) {
    throw new Error('Selecciona una operación de un precierre guardado.');
  }
  const ruta = 'precierresVentas18/' + periodo;
  const cab = await leer(ruta);
  if (cab?.estado !== 'precierre' || cab.revision !== revision || !Number.isInteger(cab.partes) || cab.partes < 1 || cab.partes > 100) {
    throw new Error('El precierre cambió o ya está cerrado. Actualiza su lectura.');
  }
  const partes = [];
  for (let i = 0; i < cab.partes; i += 12) {
    const lote = await Promise.all(Array.from({ length: Math.min(12, cab.partes - i) }, (_, j) =>
      leer(ruta + '/partes/' + revision + '-' + (i + j))));
    if (lote.some(p => !p || p.revision !== revision || typeof p.contenido !== 'string')) {
      throw new Error('El precierre está incompleto.');
    }
    partes.push(...lote.map(p => p.contenido));
  }
  const snapshot = JSON.parse(partes.join(''));
  if (snapshot.proyecto !== 'pagasi-v2' || snapshot.periodo !== periodo ||
      (periodo === '2026-10' && snapshot.criterio !== 'excel-declarado')) throw new Error('No se encontró el precierre aprobado de PAGASI 18.');
  const vigente = await leer(ruta);
  if (vigente?.estado !== 'precierre' || vigente.revision !== revision || vigente.numeradas !== cab.numeradas)
    throw new Error('La revisión del precierre cambió.');
  if (periodo === '2026-10' && snapshot.fuenteDeclarada?.sha256Datos !== '7b6db484fbed548c8dfc2be8a8489afb2d71f05ab6bc41de6d1402fb3980c676')
    throw new Error('Verifica la fuente declarada del precierre de octubre.');
  return { documentos: snapshot.documentos, numeradas: cab.numeradas || 0 };
}

function rangosActivos(rangos) {
  if (String(rangos.respuesta?.codigo) !== '200' || (rangos.http && rangos.http !== 200)) return [];
  const lista = detalleHka(rangos).numeraciones;
  if (!Array.isArray(lista)) return [];
  return lista.filter(r => r &&
    /^(true|activo)$/i.test(String(r.estado)) && /^(?:todos|factura|01)$/i.test(String(r.tipoDocumento)) &&
    ['', 'no aplica'].includes(String(r.serie || '').trim().toLowerCase()));
}

function siguienteFiscal(ultimo, rangos, inicial) {
  const anterior = detalleHka(ultimo);
  const codigo = String(ultimo.respuesta?.codigo || '');
  const n = Number(anterior.numeroDocumento);
  const sinHistorial = ultimo.respuesta?.validaciones?.some?.(v =>
    /^Empresa no ha emitido un documento con la información proporcionada\.?$/i.test(String(v).trim()));
  const noEmitidas = ['203', '205'].includes(codigo) && !anterior.numeroControl && !anterior.numeroDocumento &&
    (sinHistorial || /^No existen documentos registrados\.?$/i.test(String(ultimo.respuesta?.mensaje || '')));
  const siguiente = codigo === '200' && Number.isSafeInteger(n) && n > 0 ? n + 1 : noEmitidas ? Number(inicial) : 0;
  if ((ultimo.http && ultimo.http !== 200) || (noEmitidas && siguiente !== PRIMERA) ||
      !Number.isSafeInteger(siguiente) || siguiente < PRIMERA || siguiente > 9999999999 ||
      !rangosActivos(rangos).length) {
    throw new Error('HKA no confirmó el siguiente correlativo dentro del rango de PAGASI 18.');
  }
  return numeroFiscal(siguiente);
}

// HKA asigna los controles. En PAGASI 18 la 585 recibió el 00-00000001.
function consecutivoControl(valor) {
  const m = /^(?:\d+-)?(\d+)$/.exec(String(valor ?? '').trim());
  return m && Number.isSafeInteger(Number(m[1])) ? Number(m[1]) : 0;
}
function ausenteEnHka(r) {
  const d = detalleHka(r);
  return r.http === 200 && String(r.respuesta?.codigo) === '203' &&
    !d.numeroControl && !d.numeroDocumento && !d.transaccionId &&
    r.respuesta.validaciones?.length === 1 &&
    r.respuesta.validaciones[0] === 'Documento no encontrado en nuestra base de datos';
}
function confirmadoEnHka(r, intento, consulta) {
  const d = detalleHka(r);
  return (!r.http || r.http === 200) && String(r.respuesta?.codigo) === '200' &&
    consecutivoControl(d.numeroControl) > 0 &&
    ((!consulta && !d.transaccionId) || d.transaccionId === intento.transaccion) &&
    (!d.numeroDocumento || Number(d.numeroDocumento) === Number(intento.numero));
}
function errorTemporal(texto) {
  return Object.assign(new Error(texto), { reintentar: true });
}

async function conexionHka(env, ambiente, llamar) {
  const A = ambiente;
  if (!env[A.usuario] || !env[A.clave]) throw new Error('Faltan credenciales de PAGASI 18 en este ambiente');
  const post = async (ruta, datos, token) => {
    const controller = new AbortController();
    const temporizador = setTimeout(() => controller.abort(), 20000);
    try {
      return await llamar(A.url + ruta, {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(datos)
      });
    } catch (error) {
      console.warn('Imprenta 18: error de transporte en', ruta, error.name);
      throw errorTemporal('No se pudo conectar con HKA (' + ruta.slice(5) + ').');
    } finally {
      clearTimeout(temporizador);
    }
  };
  const acceso = await post('/api/Autenticacion', { usuario: env[A.usuario], clave: env[A.clave] });
  const sesion = await acceso.json().catch(() => ({}));
  if (!acceso.ok || !sesion.token) throw new Error('La imprenta no aceptó la conexión de PAGASI 18');
  return async (ruta, cuerpo) => {
    const r = await post(ruta, cuerpo, sesion.token);
    return { http: r.status, respuesta: await r.json().catch(() => null) };
  };
}

export function flujoProduccion18(storage, leer, hka, hoy = hoyCaracas,
    esperar = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const consulta = { serie: '', tipoDocumento: '01' };
  // Solo lecturas. Cada intento exige ambas respuestas frescas, sin deducir
  // el número del precierre ni repetir una emisión por un fallo de consulta.
  async function leerSecuencia(inicial) {
    const pausas = [800, 2000];
    for (let intento = 0; ; intento++) {
      try {
        const [ultimo, rangos] = await Promise.all([
          hka('/api/UltimoDocumento', consulta), hka('/api/ConsultaNumeraciones', {})
        ]);
        try {
          return { ultimo, rangos, numero: siguienteFiscal(ultimo, rangos, inicial) };
        } catch (error) {
          const respuestas = [ultimo, rangos];
          const estado = r => [r.http || '-', String(r.respuesta?.codigo || '').match(/^\d{3}$/)?.[0] || '-'].join('/');
          const detalle = ' Última factura y rangos (HTTP/HKA): ' + estado(ultimo) + ' y ' + estado(rangos) + '.';
          const temporal = respuestas.some(r => [408, 429].includes(r.http) || r.http >= 500 ||
            (!r.http || r.http === 200) && ['', '203', '204', '205', '429', '500', '503'].includes(String(r.respuesta?.codigo ?? '')));
          const incompleta = respuestas.every(r => (!r.http || r.http === 200) && String(r.respuesta?.codigo) === '200') &&
            (!detalleHka(ultimo).numeroDocumento || !rangosActivos(rangos).length);
          if (!temporal && !incompleta) throw new Error(error.message + detalle);
          throw errorTemporal(error.message + detalle);
        }
      } catch (error) {
        if (!error.reintentar || intento >= pausas.length) throw error;
        await esperar(pausas[intento]);
      }
    }
  }
  async function comprobarSecuencia(inicial, esperada) {
    const { ultimo, rangos, numero } = await leerSecuencia(inicial);
    if (esperada && Number(numero) !== esperada) throw new Error('La secuencia de HKA difiere de la del precierre. Actualiza la lectura.');
    let controlAnterior = 0;
    if (Number(numero) === PRIMERA) {
      const estado = await hka('/api/EstadoDocumento', { ...consulta, numeroDocumento: numero });
      if (!ausenteEnHka(estado))
        throw new Error('No se pudo descartar una emisión previa de la 585 en HKA.');
    } else {
      const previa = numeroFiscal(Number(numero) - 1);
      const guardada = await storage.get('ultimaEmitida');
      const controlLocal = guardada?.numero === previa && guardada.control ? guardada.control :
        (await leer('numeracionVentas18/' + previa))?.control;
      const controlHka = detalleHka(ultimo).numeroControl;
      if (controlHka && controlLocal && consecutivoControl(controlHka) !== consecutivoControl(controlLocal))
        throw new Error('El último control de HKA difiere del registrado en PAGASI 18.');
      controlAnterior = consecutivoControl(controlHka || controlLocal);
      if (!controlAnterior) throw new Error('Falta el control de la factura anterior ' + previa + '.');
    }
    return validarControl(numero, controlAnterior, rangos);
  }

  async function validarControl(numero, controlAnterior, rangos) {
    if (await leer('numeracionVentas18/' + numero)) throw new Error('Ese número fiscal ya está vinculado en PAGASI 18.');
    const control = controlAnterior + 1;
    const rango = rangosActivos(rangos).find(r => Number(r.desde) <= control && control <= Number(r.hasta));
    if (!rango) throw new Error('HKA no muestra un rango activo para el control ' + control + '. Revisa la disponibilidad en la imprenta.');
    return { numero, hasta: Number(rango.hasta), control, disponibles: Number(rango.hasta) - controlAnterior };
  }

  async function siguienteConRecibo(esperada, ultima) {
    const controlAnterior = consecutivoControl(ultima?.control);
    if (!controlAnterior || ultima.numero !== numeroFiscal(esperada - 1)) {
      return comprobarSecuencia(PRIMERA, esperada);
    }
    // El recibo confirmado fija el correlativo siguiente, igual que en el lote de 26.
    // Verifica el número exacto antes de enviarlo y comprueba el rango de controles.
    const numero = numeroFiscal(esperada);
    const [estado, rangos] = await Promise.all([
      hka('/api/EstadoDocumento', { ...consulta, numeroDocumento: numero }),
      hka('/api/ConsultaNumeraciones', {})
    ]);
    if (!ausenteEnHka(estado)) {
      if (String(estado.respuesta?.codigo) === '200' && detalleHka(estado).numeroControl) {
        throw new Error('La factura ' + numero + ' ya existe en HKA. Concilia su operación antes de continuar.');
      }
      throw errorTemporal('HKA no confirmó que la factura ' + numero + ' esté disponible.');
    }
    if (String(rangos.respuesta?.codigo) !== '200' || (rangos.http && rangos.http !== 200) ||
        !Array.isArray(detalleHka(rangos).numeraciones)) {
      throw errorTemporal('HKA no confirmó los rangos de control en este momento.');
    }
    return validarControl(numero, controlAnterior, rangos);
  }

  async function verificarPendiente(intento) {
    const estado = await hka('/api/EstadoDocumento', { ...consulta, numeroDocumento: intento.numero });
    if (confirmadoEnHka(estado, intento, true)) return String(detalleHka(estado).numeroControl);
    if (ausenteEnHka(estado) && !intento.noReenviar) return '';
    const mensaje = 'HKA no confirmó la factura ' + intento.numero + ' para la misma operación. No se reenvió.';
    if ([408, 429].includes(estado.http) || estado.http >= 500 ||
        ['', '204', '429', '500', '503'].includes(String(estado.respuesta?.codigo ?? ''))) throw errorTemporal(mensaje);
    throw new Error(mensaje);
  }

  async function revisarOctubre(datos) {
    if (datos.periodo !== '2026-10') throw new Error('Se requiere el lote de octubre.');
    return revisarLote(datos);
  }

  async function revisarLote(datos) {
    const octubre = datos.periodo === '2026-10';
    if (!Array.isArray(datos.documentos) || !datos.documentos.length) throw new Error('Se requiere un lote.');
    if (!octubre && (!Array.isArray(datos.operaciones) || datos.operaciones.length !== datos.documentos.length ||
        new Set(datos.operaciones).size !== datos.operaciones.length)) throw new Error('Revisa las operaciones del lote.');
    const { documentos, numeradas } = await leerPrecierre(leer, datos);
    const fecha = hoy();
    const ultima = await storage.get('ultimaEmitida');
    if (octubre && datos.fechaLote && ultima?.fecha && datos.fechaLote < ultima.fecha) {
      throw new Error('La fecha elegida es anterior a la última factura fiscal de PAGASI 18 (' + ultima.fecha + ').');
    }
    const diferencias = new Map();
    const indice = new Map(documentos.map(f => [f.id, f]));
    const seleccion = octubre ? documentos.slice(numeradas) : datos.operaciones.map(id => indice.get(id));
    let fechaAnterior = ultima?.fecha || '';
    for (const [i, factura] of datos.documentos.entries()) {
      const fila = seleccion[i];
      prepararCorreo(factura);
      const original = fila && filaParaEmitir(fila, datos, fecha);
      const motivo = !fila || fila.numero || fila.control ? 'numeración' :
        diferenciaFiscal(factura, original, fecha) ||
        (original.fechaEmision < fechaAnterior ? 'orden de fechas de emisión' : '');
      if (original) fechaAnterior = original.fechaEmision;
      if (motivo) {
        const grupo = diferencias.get(motivo) || { primera: fila?.id || i + 1, cantidad: 0 };
        grupo.cantidad++;
        diferencias.set(motivo, grupo);
      }
    }
    if (diferencias.size) throw new Error(Array.from(diferencias, ([motivo, grupo]) =>
      'Revisa ' + motivo + ' en ' + grupo.cantidad + ' documento(s) de ' + datos.periodo + '. Primera operación ' + grupo.primera + '.').join(' '));
    const fila = seleccion[0], clave = datos.periodo + '/' + fila.id;
    if (!octubre && await leer('precierresVentas18/' + datos.periodo + '/numeros/' + fila.id))
      throw new Error('La operación ya tiene factura. Actualiza la lectura.');
    const pendiente = await storage.get('pendiente');
    const anterior = await storage.get('emitida:' + clave);
    const intento = anterior || pendiente;
    let recuperar = false;
    if (intento) {
      if (intento.clave !== clave || intento.revision !== datos.revision || (octubre && Number(intento.numero) !== PRIMERA + numeradas) ||
          intento.transaccion !== datos.documentos[0].Encabezado.IdentificacionDocumento.TransaccionId)
        throw new Error('Concilia primero la operación ' + intento.operacion + ' de la factura ' + intento.numero + '.');
      const control = anterior?.control || await verificarPendiente(intento);
      // Un corte entre HKA y el libro no debe impedir recuperar el recibo en el próximo lote.
      if (control) return { numero: intento.numero, fechaVincular: intento.fecha, vincular: true, validadas: datos.documentos.length };
      recuperar = true;
      if (intento.correoRechazado) prepararCorreo(datos.documentos[0], true);
    }
    const secuencia = await comprobarSecuencia(PRIMERA, octubre ? PRIMERA + numeradas : undefined);
    if (!octubre && ultima?.numero && Number(secuencia.numero) !== Number(ultima.numero) + 1)
      throw new Error('Revisa el correlativo y la fecha de la última factura en PAGASI 18.');
    if (intento && intento.numero !== secuencia.numero) throw new Error('Concilia la factura pendiente antes de continuar.');
    const respaldo = datos.documentos.map(f => f.Encabezado.Comprador.Correo[0] === CORREO_RESPALDO);
    return { ...secuencia, recuperar, validadas: datos.documentos.length,
      conRespaldo: respaldo.filter(Boolean).length, primeraConRespaldo: respaldo[0] };
  }

  async function emitir(datos) {
    const modo = await storage.get('modo');
    if (modo?.ambiente !== 'produccion') throw new Error('Primero pasa Imprenta de PAGASI 18 a Producción.');
    const clave = datos.periodo + '/' + datos.operacion;
    const anterior = await storage.get('emitida:' + clave);
    if (anterior) {
      if (anterior.revision !== datos.revision) throw new Error('La operación se emitió con otra revisión. Concilia el registro antes de continuar.');
      return anterior;
    }
    const pendiente = await storage.get('pendiente');
    if (pendiente && (pendiente.clave !== clave || pendiente.revision !== datos.revision)) {
      throw new Error('Hay una factura pendiente de confirmar en HKA: ' + pendiente.numero + '.');
    }
    let intento = pendiente;
    let control = pendiente && await verificarPendiente(pendiente);
    if (!control) {
      if (pendiente && (datos.recuperar !== true || Date.now() < (pendiente.revisarDesde || 0)))
        throw errorTemporal('HKA no confirmó la factura ' + pendiente.numero + '. Revisa el mismo número antes de reintentar.');
      if (!idValido.test(datos.operacion)) throw new Error('Operación inválida.');
      const [{ documentos, numeradas }, vinculada] = await Promise.all([
        leerPrecierre(leer, datos),
        periodoValido.test(datos.periodo) ? leer('precierresVentas18/' + datos.periodo + '/numeros/' + datos.operacion) : null
      ]);
      const octubre = datos.periodo === '2026-10';
      const fila = octubre ? documentos[numeradas] : documentos.find(d => d.id === datos.operacion);
      if (!fila || fila.id !== datos.operacion || fila.numero || fila.control || vinculada)
        throw new Error('Selecciona la siguiente operación pendiente del precierre.');
      const fechaHoy = hoy();
      const original = filaParaEmitir(fila, datos, fechaHoy);
      const factura = datos.documento?.DocumentoElectronico;
      prepararCorreo(factura, pendiente?.correoRechazado);
      const motivo = diferenciaFiscal(factura, original, fechaHoy);
      if (motivo) throw new Error('Revisa ' + motivo + ' del precierre para ' + fila.id +
        (motivo === 'totales' ? '. Los importes no coinciden.' : '.'));
      const ultimoRegistrado = await storage.get('ultimaEmitida');
      const esperado = octubre ? PRIMERA + numeradas : datos.numeroEsperado;
      if (esperado != null && (!Number.isSafeInteger(esperado) || esperado < PRIMERA || esperado > 9999999999))
        throw new Error('Correlativo inválido.');
      const { numero } = esperado ? await siguienteConRecibo(esperado, ultimoRegistrado) :
        await comprobarSecuencia(modo.inicial);
      if (datos.numeroEsperado != null && Number(numero) !== datos.numeroEsperado)
        throw new Error('Cambió el correlativo. Actualiza el lote.');
      if (ultimoRegistrado && (numero <= ultimoRegistrado.numero || original.fechaEmision < ultimoRegistrado.fecha)) {
        throw new Error('La fecha o el correlativo quedan antes de la última factura registrada en PAGASI 18.');
      }
      intento = { clave, revision: datos.revision, numero, operacion: datos.operacion, periodo: datos.periodo,
        transaccion: factura.Encabezado.IdentificacionDocumento.TransaccionId, fecha: original.fechaEmision };
      // verificarPendiente ya exigió respuesta explícita de documento ausente.
      const puedeActualizarFecha = datos.fechaLote && pendiente?.fecha < fechaMinima(fechaHoy);
      if (pendiente && (numero !== pendiente.numero || intento.transaccion !== pendiente.transaccion ||
          (intento.fecha !== pendiente.fecha && !puedeActualizarFecha) || intento.operacion !== pendiente.operacion))
        throw new Error('Cambió la identidad de la factura pendiente. Se canceló el reenvío.');
      factura.Encabezado.IdentificacionDocumento.NumeroDocumento = numero;
      if (pendiente?.correoRechazado) intento.correoRechazado = true;
      intento.conRespaldo = factura.Encabezado.Comprador.Correo[0] === CORREO_RESPALDO;
      intento.revisarDesde = Date.now() + 30000;
      if (original.fechaEmision < fechaMinima(hoy())) throw new Error('La fecha de emisión venció durante la consulta del correlativo.');
      await storage.put('pendiente', intento);
      const resultado = await hka('/api/Emision', { documentoElectronico: factura }).catch(() => ({}));
      const codigo = String(resultado.respuesta?.codigo || resultado.http || '');
      if (confirmadoEnHka(resultado, intento, false)) {
        control = String(detalleHka(resultado).numeroControl);
      } else {
        // Un duplicado o una respuesta positiva incompleta solo se concilia, jamás se vuelve a emitir.
        if (codigo === '201' || String(resultado.respuesta?.codigo) === '200' || detalleHka(resultado).numeroControl) {
          intento.noReenviar = true;
          await storage.put('pendiente', intento);
        }
        control = await verificarPendiente(intento);
        if (!control) {
          // verificarPendiente exige una ausencia explícita. El reintento vuelve
          // a consultar estado y correlativo y conserva la misma transacción.
          if (!intento.conRespaldo && rechazoSoloCorreo(resultado)) {
            await storage.put('pendiente', { ...intento, correoRechazado: true });
            throw errorTemporal('HKA rechazó el correo. Se usará ' + CORREO_RESPALDO + ' para la factura ' + numero + '.');
          }
          const info = resultado.respuesta || {};
          const detalle = [info.mensaje, ...(Array.isArray(info.validaciones) ? info.validaciones : [])]
            .filter(Boolean).map(v => typeof v === 'string' ? v : JSON.stringify(v)).join(' · ').slice(0,450);
          const mensaje = 'HKA no confirmó la factura ' + numero + ' (' + (codigo || 'sin respuesta') + '). ' + detalle;
          if (!codigo || codigo === '204' || codigo === '500' || resultado.http >= 500) throw errorTemporal(mensaje);
          throw new Error(mensaje);
        }
      }
    }
    const { revisarDesde, noReenviar, ...identidad } = intento;
    const recibo = { ...identidad, control };
    await storage.transaction(async tx => {
      await tx.put('emitida:' + clave, recibo);
      await tx.put('ultimaEmitida', { numero: recibo.numero, fecha: recibo.fecha, control });
      await tx.delete('pendiente');
    });
    return recibo;
  }
  return { emitir, revisarOctubre, revisarLote };
}

export { conexionHka, detalleHka, siguienteFiscal, fiscalValido };
