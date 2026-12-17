// Formato de factura HKA compartido con el flujo de PAGASI 26. Sin acceso al servidor ni emisión.
var ModeloFiscalImprenta18 = (function(){
  var IMPRENTA_IVA = 0.16;
  var IMPRENTA_MONEDA_BS = 'BSD', IMPRENTA_MONEDA_USD = 'USD';
  var IMPRENTA_CIIU = '0000', IMPRENTA_UNIDAD = 'ZZ';   // la imprenta (Jheferson Peña): CIIU 0000; unidad genérica del catálogo
  var IMPRENTA_PLU = { cartera: 'CARTERA', intereses: 'INTERESES', protect: 'PROTECT', servicios: 'SERVICIOS', mora: 'MORA' };

  function _impR2(n){ return Math.round((Number(n) || 0) * 100) / 100; }
  function _impR4(n){ return Math.round((Number(n) || 0) * 10000) / 10000; }
  function _imp2(n){ return _impR2(n).toFixed(2); }
  function _impDMY(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  // El TransaccionId solo admite letras y números, sin ñ ni acentos (validación 1002 de la imprenta): PAG-123 → PAG123
  function _impId(s){ return String(s == null ? '' : s).normalize('NFD').replace(/[^A-Za-z0-9]/g, '').slice(0, 50); }
  function _impTxt(s, max){ s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return max ? s.slice(0, max) : s; }

  // "hh:mm:ss am" de 12 horas: el formato de 24 horas lo rechazan con el código 104
  function imprentaHora(d){
    d = d || new Date();
    var h = d.getHours(), ap = h >= 12 ? 'pm' : 'am', h12 = h % 12; if(h12 === 0) h12 = 12;
    var z = function(n){ return (n < 10 ? '0' : '') + n; };
    return z(h12) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()) + ' ' + ap;
  }

  // El monto en letras ("mil ciento sesenta bolivares con cero centimos"), sin acentos, como en sus ejemplos
  var _IMP_U = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
    'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiun', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve'];
  var _IMP_D = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  var _IMP_C = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  function _impHasta999(n){
    if(n === 100) return 'cien';
    var c = Math.floor(n / 100), r = n % 100, t = [];
    if(c) t.push(_IMP_C[c]);
    if(r){
      if(r < 30) t.push(_IMP_U[r]);
      else { var d = Math.floor(r / 10), u = r % 10; t.push(_IMP_D[d] + (u ? ' y ' + _IMP_U[u] : '')); }
    }
    return t.join(' ');
  }
  function _impEntero(n){
    n = Math.floor(n); if(n === 0) return 'cero';
    var mill = Math.floor(n / 1000000), mil = Math.floor((n % 1000000) / 1000), r = n % 1000, t = [];
    if(mill) t.push(mill === 1 ? 'un millon' : _impHasta999(mill) + ' millones');
    if(mil) t.push(mil === 1 ? 'mil' : _impHasta999(mil) + ' mil');
    if(r) t.push(_impHasta999(r));
    return t.join(' ');
  }
  function imprentaLetras(monto, moneda){
    var m = _impR2(Math.abs(monto)), ent = Math.floor(m + 1e-9), cen = Math.round((m - ent) * 100);
    if(cen === 100){ ent++; cen = 0; }
    var nombre = moneda === IMPRENTA_MONEDA_USD ? 'dolares' : 'bolivares';
    return (_impEntero(ent) + ' ' + nombre + ' con ' + _impEntero(cen) + ' centimos').slice(0, 255);
  }

  // La tasa (Bs por $) de un cobro: la que el cobro dejó guardada o, si no, el Euro BCV de su fecha.
  // mapa = historial de tasas (fecha → { usd, eur }). Devuelve { tasa, origen, fechaTasa, aproximada, nota } o null.
  function imprentaTasaCobro(p, mapa, hoy, esBs){
    if(p && p.moneda === 'BS' && parseFloat(p.montoBs) > 0 && parseFloat(p.tasaBs) > 1)
      return { tasa: _impR4(p.tasaBs), origen: 'cobro', moneda: p.tasaMoneda || '', fechaTasa: p.tasaFecha || String(p.fecha || '').slice(0, 10), aproximada: false, nota: 'La tasa que quedó guardada en el cobro' };
    // El contador (2-dic-2026): "que la factura salga en bolos y el sistema internamente realice los cambios sobre la
    // base del euro si es bolos y dólar si es zelle, binance o cash". esBs sin indicar = bolívares (euro), como antes.
    var mon = (esBs === false) ? 'usd' : 'eur', nombre = mon === 'usd' ? 'Dólar BCV' : 'Euro BCV';
    var fecha = String((p && p.fecha) || '').slice(0, 10);
    var r = (typeof tasasElegir === 'function') ? tasasElegir(fecha, mapa || {}, mon, hoy) : null;
    if(!r || !(r.tasa > 1)) return null;
    return { tasa: _impR4(r.tasa), origen: mon === 'usd' ? 'dolar-bcv' : 'euro-bcv', moneda: mon, fechaTasa: r.fechaTasa || fecha, aproximada: !!r.aproximada, nota: r.nota || (nombre + ' del ' + _impDMY(r.fechaTasa || fecha)) };
  }

  // ¿El cobro entró en bolívares? Sí, si guardó sus bolívares o si la cuenta donde entró es de bolívares.
  // Lo demás (Binance, Zelle, efectivo) es dólares (Adam, 1-dic-2026: "es dólares, punto y final").
  function imprentaEsBs(p, cuentas){
    if(p && p.moneda === 'BS' && parseFloat(p.montoBs) > 0) return true;
    var n = _impTxt(p && (p.metodo || p.cuenta)).toLowerCase(); if(!n) return false;
    return (cuentas || []).some(function(c){ return c && /^(BS\.?|BSD|VES|VEF|VED)$/i.test(_impTxt(c.moneda)) && _impTxt(c.nombre || c.id).toLowerCase() === n; });
  }

  // La misma validación corre al preparar el documento y antes de enviarlo a HKA.
  function correoValido(valor){
    if(typeof valor !== 'string' || valor.length > 254 || /\s/.test(valor)) return false;
    var partes = valor.split('@'), local = partes[0], dominio = partes[1];
    if(partes.length !== 2 || !local || local.length > 64 || !dominio || dominio.length > 253) return false;
    if(!local.split('.').every(function(s){ return /^[a-z0-9!#$%&'*+\/=?^_\x60{|}~-]+$/i.test(s); })) return false;
    var etiquetas = dominio.split('.');
    return etiquetas.length > 1 && /^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/i.test(etiquetas[etiquetas.length-1]) &&
      etiquetas.every(function(s){ return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s); });
  }
  function imprentaComprador(ficha, nombreCredito, correoRespaldo, rifPrecierre){
    ficha = ficha || {};
    var bruto = _impTxt(ficha.cedula || ficha.rif).toUpperCase();
    // El libro prioriza el RIF. Exigir que la identidad congelada siga en la ficha.
    if(rifPrecierre){
      var normalizar = function(v){
        var id = _impTxt(v).toUpperCase().replace(/[.\s-]/g,'');
        return /^\d+$/.test(id) ? 'V' + id : id;
      };
      var esperado = normalizar(rifPrecierre);
      if(!/^[VEJGPC]\d+$/.test(esperado) || ![ficha.rif,ficha.cedula].some(function(v){ return normalizar(v) === esperado; }))
        throw new Error('La identificación fiscal del precierre no coincide con el RIF ni con la cédula de la ficha.');
      bruto = esperado;
    }
    var letra = (/^[VEJGPC]/.exec(bruto) || ['V'])[0], num = bruto.replace(/\D/g, '');
    var dir = [ficha.dir, ficha.direccion, ficha.ciudad, ficha.estado_ve || ficha.estadoVe].map(function(x){ return _impTxt(x); }).filter(function(x, i, a){ return x && a.indexOf(x) === i; }).join(', ');
    var tel = _impTxt(ficha.tel || ficha.wa).replace(/[^\d+\-]/g, ''), correo = _impTxt(ficha.email).toLowerCase();
    if(!correoValido(correo)) correo = _impTxt(correoRespaldo).toLowerCase();
    if(!correoValido(correo)) correo = '';
    return {
      TipoIdentificacion: letra, NumeroIdentificacion: num, RazonSocial: _impTxt(ficha.nombre || nombreCredito, 255).toUpperCase(),
      Direccion: _impTxt(dir || 'VENEZUELA', 255).toUpperCase(), Ubigeo: null, Pais: 'VE', Notificar: null,
      Telefono: tel ? [tel] : null, Correo: correo ? [correo] : null, OtrosEnvios: null
    };
  }

  // La factura del cobro en el formato de la imprenta.
  //  o = { d: la factura de qbFacturas (numero, pagoId, cred, fecha, cobrado, lineas[{k, desc, monto, iva}], cuotas),
  //        pago, ficha (cliente), tasa (Bs por $), esBs (el cobro entró en bolívares),
  //        fechaEmision 'AAAA-MM-DD' (por defecto la del cobro), hora 'hh:mm:ss am', correoRespaldo }
  // Devuelve { documento, resumen, avisos[] }. Los dólares son los del sistema; los bolívares salen de multiplicar por
  // la tasa, línea por línea, y el céntimo que mueva el redondeo va a la línea exenta más grande: la factura en Bs
  // suma exactamente lo cobrado en Bs.
  function formaPago(p, fecha, esBs, monto, tasa){
    var descripcion = _impTxt(p.metodo || p.cuenta || (esBs ? 'Bolivares' : 'Divisas'),100);
    var formaBs = /efectivo/i.test(descripcion) ? '08' : /m[oó]vil/i.test(descripcion) ? '02' : '03';
    return {Descripcion:descripcion, Fecha:_impDMY(fecha), Forma:esBs ? formaBs : '09',
      Monto:_imp2(monto), Moneda:esBs ? IMPRENTA_MONEDA_BS : IMPRENTA_MONEDA_USD,
      TipoCambio:esBs ? '0.0000' : _impR4(tasa).toFixed(4)};
  }

  function imprentaDocumento(o){
    o = o || {};
    var d = o.d || {}, p = o.pago || {}, tasa = _impR4(o.tasa), avisos = [], enBs = o.lineasEnBs === true;
    var desglosar = enBs && Array.isArray(o.abonos) && o.abonos.length > 0;
    if(!(tasa > 1) && !(enBs && o.esBs) && !desglosar) return { documento: null, resumen: null, avisos: ['No hay tasa para la fecha de este cobro.'] };
    // El contador (2-dic-2026): "para efectos de la factura Fiscal el concepto de amortización de financiamiento no se
    // factura… no se genera un ingreso para la empresa, lo que ocurre es la disminución de un cargo diferido que se
    // presenta en el balance; se incluye en QuickBooks pero no se factura fiscalmente". La factura lleva solo los
    // ingresos (intereses, Pagasi Protect y su IVA); la amortización sigue en el 03/04 de QuickBooks.
    var NO_FACTURA = { cartera: 1 };
    var amortUsd = _impR2((d.lineas || []).filter(function(l){ return l && NO_FACTURA[l.k]; }).reduce(function(a, l){ return a + l.monto; }, 0));
    var lineasUsd = (d.lineas || []).filter(function(l){ return l && l.k !== 'igtf' && !NO_FACTURA[l.k] && Math.abs(l.monto) > 0.004; });
    if(!lineasUsd.length) return { documento: null, resumen: null, avisos: [amortUsd > 0 ? 'Este cobro es solo amortización de capital: no genera factura fiscal.' : 'El cobro no tiene líneas para facturar.'] };
    var igtfOriginal = _impR2((d.lineas || []).filter(function(l){ return l && l.k === 'igtf'; }).reduce(function(a, l){ return a + l.monto; }, 0));
    var divisor = enBs && tasa > 1 ? tasa : 1;
    var igtfUsd = _impR2(igtfOriginal / divisor);
    // dólares (tal como están en el 03/04)
    var exU = 0, grU = 0, ivU = 0;
    lineasUsd.forEach(function(l){ if(l.iva > 0.004){ grU = _impR2(grU + l.monto / divisor); ivU = _impR2(ivU + l.iva / divisor); } else exU = _impR2(exU + l.monto / divisor); });
    var conIvaU = _impR2(exU + grU + ivU), totalU = _impR2(conIvaU + igtfUsd);
    // bolívares
    var items = lineasUsd.map(function(l){
      var grav = l.iva > 0.004, base = _impR2(l.monto * (enBs ? 1 : tasa));
      return { k: l.k, desc: l.desc, grav: grav, usd: l.monto, base: base, iva: grav ? _impR2(base * IMPRENTA_IVA) : 0 };
    });
    var igtfBs = enBs ? igtfOriginal : _impR2(igtfUsd * tasa);
    // La factura ya no es todo el cobro (falta la amortización), así que no se ajusta contra los bolívares del cobro:
    // su total es la suma de sus líneas.
    var exB = 0, grB = 0, ivB = 0;
    items.forEach(function(i){ if(i.grav){ grB = _impR2(grB + i.base); ivB = _impR2(ivB + i.iva); } else exB = _impR2(exB + i.base); });
    var subB = _impR2(exB + grB), conIvaB = _impR2(subB + ivB), pagarB = _impR2(conIvaB + igtfBs);

    var impuestos = function(ex, gr, iv, igtf, baseIgtf){
      var a = [];
      if(igtf > 0.004) a.push({ CodigoTotalImp: 'IGTF', AlicuotaImp: '3.00', BaseImponibleImp: _imp2(baseIgtf), ValorTotalImp: _imp2(igtf) });
      if(gr > 0.004) a.push({ CodigoTotalImp: 'G', AlicuotaImp: '16.00', BaseImponibleImp: _imp2(gr), ValorTotalImp: _imp2(iv) });
      if(ex > 0.004) a.push({ CodigoTotalImp: 'E', AlicuotaImp: '0.00', BaseImponibleImp: _imp2(ex), ValorTotalImp: '0.00' });
      return a;
    };
    var esBs = !!o.esBs, fechaCobro = String(d.fecha || p.fecha || '').slice(0, 10), fechaEm = o.fechaEmision || fechaCobro;
    if(esBs && igtfUsd > 0.004) avisos.push('Este cobro entró en bolívares y tiene IGTF: el IGTF es solo de los pagos en divisas. Revísalo.');
    var formas = desglosar ? o.abonos.map(function(a){
      var monto = a.esBs ? a.monto : a.monto / a.tasa;
      if(!(a.tasa > 1) || !(_impR2(monto) > 0)) avisos.push('Revisar monto o tasa del abono ' + a.id);
      return formaPago(a.pago,a.fecha,a.esBs,monto,a.tasa);
    }) : [formaPago(p,fechaCobro,esBs,esBs ? pagarB : totalU,tasa)];
    var nroItems = String(items.length);
    var doc = { DocumentoElectronico: {
      Encabezado: {
        IdentificacionDocumento: {
          TipoDocumento: '01', NumeroDocumento: String(d.numero || ''), TipoProveedor: null, TipoTransaccion: null,
          NumeroPlanillaImportacion: null, NumeroExpedienteImportacion: null, SerieFacturaAfectada: null, NumeroFacturaAfectada: null,
          FechaFacturaAfectada: null, MontoFacturaAfectada: null, ComentarioFacturaAfectada: null, RegimenEspTributacion: null,
          FechaEmision: _impDMY(fechaEm), FechaVencimiento: _impDMY(fechaEm), HoraEmision: o.hora || imprentaHora(),
          Anulado: false, TipoDePago: 'Inmediato', Serie: _impTxt(o.serie, 20), TipoDeVenta: 'Interna',   // sin Sucursal: la imprenta pidió no mandar ese campo (Jheferson Peña, 1-dic-2026)
          Moneda: IMPRENTA_MONEDA_BS, TransaccionId: _impId(d.pagoId) || null, UrlPdf: null
        },
        FacturaGuia: null, Vendedor: null,
        Comprador: imprentaComprador(o.ficha, o.nombreCredito, o.correoRespaldo, (enBs || d.precisionFuente) && d.rif),
        SujetoRetenido: null, Tercero: null,
        Totales: {
          NroItems: nroItems, MontoGravadoTotal: _imp2(grB), MontoExentoTotal: _imp2(exB), MontoPercibidoTotal: '0.00',
          SubtotalAntesDescuento: _imp2(subB), TotalDescuento: null, TotalRecargos: null, Subtotal: _imp2(subB),
          TotalIVA: _imp2(ivB), MontoTotalConIVA: _imp2(conIvaB), TotalAPagar: _imp2(pagarB), MontoEnLetras: imprentaLetras(pagarB, IMPRENTA_MONEDA_BS),
          ListaRecargo: null, ListaDescBonificacion: null,
          ImpuestosSubtotal: impuestos(exB, grB, ivB, igtfBs, conIvaB), OtrosImpuestosSubtotal: null,
          FormasPago: formas,
          TotalIGTF: igtfBs > 0.004 ? _imp2(igtfBs) : null, TotalIGTF_VES: igtfBs > 0.004 ? _imp2(igtfBs) : null, MontoTotalOTI: null, MontoTotalIVAyOTI: null
        },
        TotalesRetencion: null,
        // Sin moneda de conversión (el contador, 2-dic-2026): con el equivalente en dólares la imprenta imprime "Tasa
        // B.C.V. … / USD" con la tasa que se le mande, y si es la del euro el papel dice algo que no es cierto.
        TotalesOtraMoneda: null,
        Orden: null, OtrosTercero: null
      },
      DetallesItems: items.map(function(i, n){
        return { NumeroLinea: String(n + 1), CodigoCIIU: IMPRENTA_CIIU, CodigoPLU: IMPRENTA_PLU[i.k] || _impTxt(i.k).toUpperCase(), IndicadorBienoServicio: '2',
          Descripcion: _impTxt(i.desc, 255), Cantidad: '1', UnidadMedida: IMPRENTA_UNIDAD, PrecioUnitario: _imp2(i.base), PrecioUnitarioDescuento: null,
          MontoBonificacion: null, DescripcionBonificacion: null, DescuentoMonto: '0.00', RecargoMonto: '0.00', PrecioItem: _imp2(i.base), PrecioAntesDescuento: _imp2(i.base),
          CodigoImpuesto: i.grav ? 'G' : 'E', TasaIVA: i.grav ? '16' : '0', ValorIVA: _imp2(i.iva), ValorTotalItem: _imp2(i.base + i.iva), InfoAdicionalItem: [], ListaItemOTI: null };
      }),
      DetallesRetencion: null, Viajes: null,
      InfoAdicional: [
        // La imprenta (2-dic-2026): "en el json deben enviar una info adicional llamada Formato para deshabilitar la
        // equivalencia": Formato = 1 es su formato de moneda nacional, sin el cuadro de moneda extranjera.
        { Campo: 'Formato', Valor: '1' },
        { Campo: 'Contrato', Valor: _impTxt(d.cred) },
        (d.cuotas && d.cuotas.length) ? { Campo: 'Cuota', Valor: d.cuotas.join(', ') } : null,
        { Campo: 'Fecha del pago', Valor: _impDMY(fechaCobro) },
        amortUsd > 0 ? { Campo: 'Amortizacion de capital (no facturable)', Valor: 'Bs ' + _imp2(amortUsd * tasa) } : null
      ].filter(Boolean),
      GuiaDespacho: null, Transporte: null, EsLote: null, EsMinimo: null
    } };
    if(!doc.DocumentoElectronico.Encabezado.Comprador.NumeroIdentificacion) avisos.push('El cliente no tiene cédula o RIF en su ficha.');
    if(!doc.DocumentoElectronico.Encabezado.Comprador.Correo) avisos.push('El correo del cliente falta o es inválido. Configura un correo de respaldo válido.');
    if(d.sinNumero) avisos.push('Este cobro todavía no tiene número de factura correlativo.');
    avisos = avisos.concat(imprentaRevisar(doc));
    return { documento: doc, avisos: avisos,
      resumen: { numero: String(d.numero || ''), tasa: tasa, esBs: esBs, usd: totalU, bs: pagarB, exentoBs: exB, gravadoBs: grB, ivaBs: ivB, igtfBs: igtfBs, fechaEmision: fechaEm, fechaCobro: fechaCobro } };
  }

  // Las mismas cuentas que hace la imprenta antes de aceptar (IT-21-01-10): si algo no cuadra aquí, allá lo rechazan.
  function imprentaRevisar(doc){
    var E = doc && doc.DocumentoElectronico && doc.DocumentoElectronico.Encabezado, I = (doc && doc.DocumentoElectronico && doc.DocumentoElectronico.DetallesItems) || [], m = [];
    if(!E) return ['Documento vacío'];
    var T = E.Totales, n = function(v){ return parseFloat(v) || 0; }, cerca = function(a, b){ return Math.abs(a - b) < 0.006; };
    var gr = 0, ex = 0, iv = 0;
    I.forEach(function(i){ if(i.CodigoImpuesto === 'E') ex += n(i.PrecioItem); else gr += n(i.PrecioItem); iv += n(i.ValorIVA); });
    if(!cerca(gr, n(T.MontoGravadoTotal))) m.push('El gravado no suma (1008)');
    if(!cerca(ex, n(T.MontoExentoTotal))) m.push('El exento no suma (1009)');
    if(!cerca(n(T.MontoGravadoTotal) + n(T.MontoExentoTotal), n(T.Subtotal))) m.push('El subtotal no suma (1010)');
    if(!cerca(iv, n(T.TotalIVA))) m.push('El IVA no suma (1011)');
    if(!cerca(n(T.Subtotal) + n(T.TotalIVA), n(T.MontoTotalConIVA))) m.push('El total con IVA no suma (1012)');
    if(!cerca(n(T.MontoTotalConIVA) + n(T.TotalIGTF), n(T.TotalAPagar))) m.push('El total a pagar no suma (1013)');
    var pagado = (T.FormasPago || []).reduce(function(a, f){ return a + n(f.Monto) * (f.Moneda === IMPRENTA_MONEDA_BS ? 1 : n(f.TipoCambio)); }, 0);
    if(Math.abs(pagado - n(T.TotalAPagar)) > 10) m.push('Las formas de pago no suman el total (1016)');
    var id = E.IdentificacionDocumento;
    if(!/^\d{2}\/\d{2}\/\d{4}$/.test(id.FechaEmision)) m.push('Fecha de emisión con mal formato (103)');
    if(!/^(0[1-9]|1[0-2]):[0-5]\d:[0-5]\d (am|pm)$/.test(id.HoraEmision)) m.push('Hora de emisión con mal formato (104)');
    return m;
  }
  return { documento:imprentaDocumento, revisar:imprentaRevisar, tasaCobro:imprentaTasaCobro, esBs:imprentaEsBs, correoValido:correoValido };
})();
if(typeof module !== 'undefined' && module.exports) module.exports = ModeloFiscalImprenta18;
