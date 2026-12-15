// Emisión manual de las operaciones que ya están guardadas en el precierre de PAGASI 18.
const fechaValida = /^\d{4}-(0[1-9]|1[0-2])-([012]\d|3[01])$/;
const periodoValido = /^\d{4}-(0[1-9]|1[0-2])$/;
const idValido = /^[\w-]{1,128}$/;
const numeroFiscal = n => String(n).padStart(10, '0');
const centavos = v => Math.round(Number(v) * 100);
const detalleHka = r => r.respuesta?.estado || r.respuesta?.resultado || r.respuesta || {};
const respuesta = (datos, status = 200) => Response.json(datos, { status });
const hoyCaracas = () => new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);

function fechaMinima(hoy) {
  const fecha = new Date(hoy + 'T12:00:00Z');
  fecha.setUTCDate(fecha.getUTCDate() - 45);
  return fecha.toISOString().slice(0, 10);
}

function fiscalValido(factura, operacion, hoy) {
  const encabezado = factura?.Encabezado;
  const id = encabezado?.IdentificacionDocumento, comprador = encabezado?.Comprador;
  if (!id || id.TipoDocumento !== '01' || id.Serie !== '' || id.Moneda !== 'BSD' ||
      !fechaValida.test(operacion.fechaEmision) || operacion.fechaEmision < fechaMinima(hoy) || operacion.fechaEmision > hoy ||
      id.FechaEmision !== operacion.fechaEmision.split('-').reverse().join('/') || id.FechaVencimiento !== id.FechaEmision ||
      id.TransaccionId !== operacion.id.replace(/[^a-z0-9]/gi, '').slice(0, 50)) return false;
  if (!comprador?.NumeroIdentificacion || !comprador?.Correo) return false;
  if (operacion.rif) {
    const rif = (String(comprador.TipoIdentificacion || '') + comprador.NumeroIdentificacion).replace(/[^a-z0-9]/gi, '').toUpperCase();
    if (rif !== operacion.rif.replace(/[^a-z0-9]/gi, '').toUpperCase()) return false;
  }
  const t = encabezado.Totales;
  if (!t) return false;
  const items = factura.DetallesItems;
  if (!t || !Array.isArray(items) || !items.length) return false;
  const esperadas = operacion.lineas.filter(l => l.k !== 'igtf' && centavos(l.monto) > 0);
  const claves = items.map(i => [String(i.CodigoPLU).toLowerCase(), centavos(i.PrecioItem), centavos(i.ValorIVA)].join(':')).sort();
  const canonicas = esperadas.map(l => [l.k, centavos(l.monto), centavos(l.iva)].join(':')).sort();
  return JSON.stringify(claves) === JSON.stringify(canonicas) &&
    centavos(t.MontoExentoTotal) === centavos(operacion.exento) &&
    centavos(t.MontoGravadoTotal) === centavos(operacion.base) &&
    centavos(t.TotalIVA) === centavos(operacion.iva) &&
    centavos(t.TotalIGTF ?? 0) === centavos(operacion.igtf) &&
    centavos(t.TotalAPagar) === centavos(operacion.total);
}

async function leerOperacion(leer, datos) {
  const { periodo, operacion, revision } = datos;
  if (!periodoValido.test(periodo) || periodo < '2026-10' || !idValido.test(operacion) || !Number.isInteger(revision)) {
    throw new Error('Selecciona una operación de un precierre guardado.');
  }
  const ruta = 'precierresVentas18/' + periodo;
  const cab = await leer(ruta);
  if (cab?.estado !== 'precierre' || cab.revision !== revision || !Number.isInteger(cab.partes) || cab.partes < 1 || cab.partes > 100) {
    throw new Error('El precierre cambió o ya está cerrado. Actualiza su lectura.');
  }
  if (await leer(ruta + '/numeros/' + operacion)) throw new Error('La operación ya tiene factura vinculada.');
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
  const fila = snapshot.documentos.find(d => d.id === operacion);
  if (!fila || fila.numero || fila.control) throw new Error('La operación ya tiene número o no pertenece al precierre.');
  const vigente = await leer(ruta);
  if (vigente?.estado !== 'precierre' || vigente.revision !== revision) throw new Error('La revisión del precierre cambió.');
  return fila;
}

function siguienteFiscal(ultimo, rangos, inicial) {
  const anterior = detalleHka(ultimo);
  const codigo = String(ultimo.respuesta?.codigo || '');
  const n = Number(anterior.numeroDocumento);
  const noEmitidas = ['203', '205'].includes(codigo) && /no (se encontr|hay|existen|posee|tiene).*document|sin document/i.test(String(ultimo.respuesta?.mensaje || ''));
  const siguiente = codigo === '200' && Number.isSafeInteger(n) && n > 0 ? n + 1 : noEmitidas ? Number(inicial) : 0;
  const activos = detalleHka(rangos).numeraciones || [];
  if (!Number.isSafeInteger(siguiente) || siguiente < 1 || siguiente > 9999999999 ||
      !activos.some(r => /^(true|activo)$/i.test(String(r.estado)) &&
        /^(?:todos|factura|01)$/i.test(String(r.tipoDocumento)) && ['', 'no aplica'].includes(String(r.serie || '').trim().toLowerCase()) &&
        Number(r.desde) <= siguiente && siguiente <= Number(r.hasta))) {
    throw new Error('HKA no confirmó el siguiente correlativo dentro del rango de PAGASI 18.');
  }
  return numeroFiscal(siguiente);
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
      throw new Error('No se pudo conectar con HKA (' + ruta.slice(5) + ').');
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

export function flujoProduccion18(storage, leer, hka, hoy = hoyCaracas) {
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
    const consulta = { serie: '', tipoDocumento: '01' };
    let factura, intento = pendiente, resultado;
    if (!intento) {
      const original = await leerOperacion(leer, datos);
      factura = datos.documento?.DocumentoElectronico;
      if (!fiscalValido(factura, original, hoy())) {
        throw new Error('La fecha de emisión venció o los datos no coinciden con los importes y la identificación del precierre.');
      }
      // El correlativo se pide a la cuenta de PAGASI 18, incluso si hubo una emisión fuera de este panel.
      const [ultimo, rangos] = await Promise.all([hka('/api/UltimoDocumento', consulta), hka('/api/ConsultaNumeraciones', {})]);
      const numero = siguienteFiscal(ultimo, rangos, modo.inicial);
      const ultimoRegistrado = await storage.get('ultimaEmitida');
      if (ultimoRegistrado && (numero <= ultimoRegistrado.numero || original.fechaEmision < ultimoRegistrado.fecha)) {
        throw new Error('La fecha o el correlativo quedan antes de la última factura registrada en PAGASI 18.');
      }
      intento = { clave, revision: datos.revision, numero, operacion: datos.operacion, periodo: datos.periodo,
        transaccion: factura.Encabezado.IdentificacionDocumento.TransaccionId, fecha: original.fechaEmision };
      factura.Encabezado.IdentificacionDocumento.NumeroDocumento = numero;
      await storage.put('pendiente', intento);
      resultado = await hka('/api/Emision', { documentoElectronico: factura }).catch(() => ({}));
    }
    let dato = detalleHka(resultado || {});
    let confirmado = String(resultado?.respuesta?.codigo) === '200' && dato.numeroControl &&
      (!dato.transaccionId || dato.transaccionId === intento.transaccion) &&
      (!dato.numeroDocumento || Number(dato.numeroDocumento) === Number(intento.numero));
    if (!confirmado) {
      const estado = await hka('/api/EstadoDocumento', { ...consulta, numeroDocumento: intento.numero }).catch(() => ({}));
      dato = detalleHka(estado);
      confirmado = !!dato.numeroControl && dato.transaccionId === intento.transaccion &&
        (!dato.numeroDocumento || Number(dato.numeroDocumento) === Number(intento.numero));
    }
    if (!confirmado) {
      throw new Error('HKA no confirmó la factura ' + intento.numero + ' (' + (resultado?.respuesta?.codigo || resultado?.http || 'respuesta pendiente') + '). Vuelve a consultar la misma operación.');
    }
    const recibo = { ...intento, control: String(dato.numeroControl) };
    await storage.transaction(async tx => {
      await tx.put('emitida:' + clave, recibo);
      await tx.put('ultimaEmitida', { numero: recibo.numero, fecha: recibo.fecha });
      await tx.delete('pendiente');
    });
    return recibo;
  }
  return { emitir };
}

export { conexionHka, detalleHka, siguienteFiscal, fiscalValido };
