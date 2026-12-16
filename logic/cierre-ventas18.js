// Precierre de ventas de PAGASI 18. Acuerdo con Jesús, 9-dic-2026:
// libro aun sin emitir, Bs a la fecha prevista de emisión, bloqueo para usuarios
// y revisiones administrativas auditadas durante la configuración de la imprenta.
// No emite, no reserva correlativos y no cambia el reparto del motor contable.
var CV18 = (function(){
  var cache = Object.create(null);
  function activo(periodo){
    var marca = typeof _marcaEmpresa === 'function' && _marcaEmpresa();
    return !!marca && marca.marca === '18' && /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) && periodo >= '2026-10';
  }
  function proyecto(){ return String(FIREBASE_CONFIG.projectId); }
  function hoy(){ return EnsayoImprenta18.hoy(); }
  function copia(x){ return JSON.parse(JSON.stringify(x)); }
  function r2(x){ return Math.round(Number(x) * 100) / 100; }
  function suma(xs, k){ return r2(xs.reduce(function(s,x){ return s + Number(x[k] || 0); },0)); }
  function siguiente(p){ return new Date(Date.UTC(+p.slice(0,4),+p.slice(5,7),1)).toISOString().slice(0,7); }
  function clave(periodo){ return proyecto() + '|' + ((S.currentUser || {}).uid || '') + '|' + periodo; }
  function leer(periodo, forzar){
    var k = clave(periodo);
    if(!forzar && cache[k]) return cache[k];
    var c = cache[k] = { cargando:true };
    c.promesa = Promise.resolve().then(function(){ return DB.getPrecierreVentas18(periodo); }).then(function(x){
      if(x && (x.datos.proyecto !== proyecto() || x.datos.periodo !== periodo || x.datos.version !== 1)) throw new Error('El precierre no corresponde a esta empresa o versión.');
      c.registro = x; c.cargando = false;
    }).catch(function(e){ c.cargando = false; c.error = e.message || 'No se pudo leer el precierre'; }).then(function(){
      if(typeof CV18UI !== 'undefined') CV18UI.repintar();
      return c;
    });
    return c;
  }
  function fuente(){ return { creds:S.creds || [], pagos:S.pagos || [], facturas:S.facturas || [], clientes:S.clientes || [] }; }
  function huellaPago(p){
    return [String(p.id),p.cred || p.creditoId || '',p.fecha || '',Number(p.monto || 0),p.estado || '',!!p.eliminado,
      p.metodo || p.cuenta || '',p.moneda || '',Number(p.montoBs || 0),Number(p.tasaBs || 0)];
  }
  // Agrupación ya probada en el ensayo de 18. Octubre recupera los abonos que
  // completaron cuota en noviembre; septiembre permanece en el talonario físico.
  // Los IDs incluidos en precierres anteriores nunca vuelven a facturarse.
  function grupos(datos, periodo, excluidos){
    var pagos = datos.pagos || [], porCred = new Map(), venc = {}, fac = {}, ctx = {pagos:pagos,nros:{}};
    (datos.creds || []).forEach(function(c){ porCred.set(String(c.id),c); });
    (datos.facturas || []).forEach(function(f){ if(f && f.pagoId && !f.anulada) fac[f.pagoId] = f; });
    var ids = new Set(pagos.filter(function(p){ return p && !p.eliminado && p.estado === 'confirmado' && !_qbEsInicial(p) && String(p.fecha).slice(0,7) === periodo; }).map(function(p){ return String(p.cred || p.creditoId); }));
    var filas = [], usados = new Set(excluidos || []), sinCredito = 0;
    ids.forEach(function(id){
      var c = porCred.get(id);
      if(!c){ sinCredito++; return; }
      var a = EnsayoImprenta18.creditoPorCuota(ctx,c,venc,fac), porPago = new Map(a.cobros.map(function(p){ return [p.pagoId,p]; }));
      a.facturas.forEach(function(d){
        var mes = d.fecha.slice(0,7);
        if(mes !== periodo && !(periodo === '2026-10' && mes === '2026-11')) return;
        var propios = (d.pagoIds || [d.pagoId]).filter(function(idPago){
          var p = porPago.get(idPago); return p && p.fecha.slice(0,7) === periodo && !usados.has(String(idPago));
        });
        if(!propios.length) return;
        var g = EnsayoImprenta18.documentoGrupo({nro:0,docs:propios.map(function(k){ return porPago.get(k); })});
        if(g.sinFactura) return;
        propios.forEach(function(k){ usados.add(String(k)); });
        filas.push(g);
      });
    });
    filas.sort(function(a,b){ return a.fecha.localeCompare(b.fecha) || String(a.pagoId).localeCompare(String(b.pagoId)); });
    var pendientes = pagos.filter(function(p){ return p && !p.eliminado && p.estado === 'confirmado' && !_qbEsInicial(p) && String(p.fecha).slice(0,7) === periodo && !usados.has(String(p.id)); }).map(function(p){ return String(p.id); });
    return { filas:filas, pendientes:pendientes, sinCredito:sinCredito };
  }
  // Función pura: Bs e IVA salen del mismo modelo que prepara el documento HKA.
  // La tasa se elige por FECHA DE EMISIÓN; nunca usa la tasa histórica del cobro.
  function calcular(datos, periodo, fechaHoy, tasas, cuentas, excluidos){
    var gs = grupos(datos,periodo,excluidos), indice = _qbIndiceClientes(datos.clientes || []);
    var pagos = new Map((datos.pagos || []).map(function(p){ return [String(p.id),p]; }));
    var creditos = new Map((datos.creds || []).map(function(c){ return [String(c.id),c]; }));
    var documentos = [], errores = [];
    gs.filas.forEach(function(g){
      var p = pagos.get(String(g.pagoId)), c = creditos.get(String(g.cred));
      var fecha = EnsayoImprenta18.fechaEmision(g.fecha,fechaHoy), esBs = ModeloFiscalImprenta18.esBs(p,cuentas || []);
      var moneda = esBs ? 'eur' : 'usd', tasa = tasasElegir(fecha,tasas,moneda,fechaHoy);
      if(!tasa || tasa.aproximada){ errores.push(g.pagoId + ': falta tasa verificada de emisión (' + fecha + ', ' + moneda + ')'); return; }
      var lineas = g.lineas.map(function(l){
        var x = Object.assign({},l);
        // Clasificación acordada: otros servicios históricos se presentan como intereses, sin inventar IVA.
        if(x.k === 'servicios'){ x.k = 'intereses'; x.servicio = 'INTERESES DE FINANCIAMIENTO'; x.desc = 'INTERESES DE FINANCIAMIENTO'; }
        return x;
      });
      var cliente = _qbClienteDe(c,indice).ficha;
      var fiscal = ModeloFiscalImprenta18.documento({d:Object.assign({},g,{numero:'',lineas:lineas}),pago:p,ficha:cliente,
        nombreCredito:c.cli,tasa:tasa.tasa,esBs:esBs,fechaEmision:fecha});
      if(!fiscal.documento){ errores.push(g.pagoId + ': no se pudo preparar el documento'); return; }
      var resumen = fiscal.resumen, items = fiscal.documento.DocumentoElectronico.DetallesItems;
      var bs = items.map(function(i){
        var k = String(i.CodigoPLU).toLowerCase(), s = k === 'protect' ? 'INGRESOS POR PAGASI PROTEC' : 'INTERESES DE FINANCIAMIENTO';
        return {k:k,servicio:s,desc:i.Descripcion,monto:Number(i.PrecioItem),iva:Number(i.ValorIVA),codigo:Number(i.ValorIVA) > 0 ? '16.0% S (16%)' : QB_SIN_IVA};
      });
      if(resumen.igtfBs) bs.push({k:'igtf',servicio:'IGTF',desc:'IGTF',monto:resumen.igtfBs,iva:0,codigo:QB_SIN_IVA});
      documentos.push({id:String(g.pagoId),pagoIds:g.pagoIds.map(String),cred:g.cred,cliente:c.cli || '',
        rif:_lbRifCliente(cliente && (cliente.rif || cliente.cedula) || ''),fechaCobro:g.fecha,fechaEmision:fecha,
        numero:'',control:'',tasa:tasa.tasa,tasaFecha:tasa.fechaTasa,tasaMoneda:moneda,
        total:resumen.bs,exento:resumen.exentoBs,base:resumen.gravadoBs,iva:resumen.ivaBs,igtf:resumen.igtfBs || 0,
        lineas:bs,capitalUSD:suma(g.lineas.filter(function(l){ return l.k === 'cartera'; }),'monto'),
        cobradoUSD:g.cobrado,cuotas:g.cuotas || []});
    });
    var huellas = (datos.pagos || []).filter(function(p){ return p && String(p.fecha).slice(0,7) === periodo; }).map(huellaPago).sort(function(a,b){ return a[0].localeCompare(b[0]); });
    return {version:1,proyecto:typeof FIREBASE_CONFIG !== 'undefined' ? proyecto() : 'pagasi-v2',periodo:periodo,
      fechaPreparacion:fechaHoy,moneda:'VES',documentos:documentos,errores:errores,pendientes:gs.pendientes,
      sinCredito:gs.sinCredito,fuente:huellas,totales:totales(documentos)};
  }
  function totales(ds){ return {documentos:ds.length,total:suma(ds,'total'),exento:suma(ds,'exento'),base:suma(ds,'base'),iva:suma(ds,'iva'),igtf:suma(ds,'igtf')}; }
  function filasLibro(datos){
    return datos.documentos.map(function(d,i){ return {oper:i+1,id:d.id,fechaDoc:d.fechaRegistro || d.fechaEmision,rif:d.rif,nombre:d.cliente,
      factura:d.numero || '',control:d.control || '',total:d.precisionFuente ? d.exento+d.base+d.iva : r2(d.exento+d.base+d.iva),exento:d.exento,
      base:d.base || '',iva:d.iva,alic:d.base > 0 ? 0.16 : '',igtf:d.igtf || '',quincena:_lbQuincena(d.fechaRegistro || d.fechaEmision),
      tipo:'01-REG',ndnc:'',afectada:'',exportacion:'',ret:'',comprobante:'',fechaComp:'',hasta:'',declExp:''}; });
  }
  function filasQuickbooks(datos){
    var filas = [];
    datos.documentos.forEach(function(d){
      var doc = {numero:d.numero || 'PEND-' + d.id,cliente:d.cliente,fecha:d.fechaEmision,vence:d.fechaEmision,
        servicio:d.fechaRegistro || d.fechaEmision,nota:'CONTRATO Nº ' + d.cred + ' · PRECIERRE ' + datos.periodo,lineas:d.lineas,precisionFuente:!!d.precisionFuente};
      if(d.fechaRegistro) doc.fecha = doc.vence = d.fechaRegistro;
      _qbFilasFactura(doc).forEach(function(r){ if(r[12]) r[12] = 'VES'; filas.push(r); });
    });
    return filas;
  }
  async function preparar(periodo){
    var c = leer(periodo); await c.promesa;
    if(c.error) throw new Error(c.error);
    // Leer los precierres anteriores desde el servidor, sin depender de la memoria de otro navegador.
    var previos = await DB.getPrecierresVentas18Anteriores(periodo), excluidos = [];
    previos.forEach(function(x){ x.datos.documentos.forEach(function(d){ excluidos.push.apply(excluidos,d.pagoIds); }); });
    if(periodo === '2026-10'){
      var origen = await DB.getFuenteVentas18(periodo), meta = {};
      var gsOct = grupos(fuente(),periodo,[]), indiceOct = _qbIndiceClientes(S.clientes || []), credsOct = new Map((S.creds || []).map(function(x){ return [String(x.id),x]; }));
      gsOct.filas.forEach(function(d){
        var cli = _qbClienteDe(credsOct.get(String(d.cred)),indiceOct).ficha;
        meta[d.pagoId] = {rif:_lbRifCliente(cli && (cli.rif || cli.cedula) || ''),cuotas:d.cuotas};
      });
      return Ventas18Declarado.preparar(origen,{hoy:hoy(),metadatos:meta,excluidos:excluidos,
        huellas:(S.pagos || []).filter(function(p){ return p && String(p.fecha).slice(0,7) === periodo; }).map(huellaPago).sort(function(a,b){ return a[0].localeCompare(b[0]); })});
    }
    var fechaHoy = hoy(), datos = copia(fuente()), gs = grupos(datos,periodo,excluidos), fechas = new Set();
    gs.filas.forEach(function(g){ fechas.add(EnsayoImprenta18.fechaEmision(g.fecha,fechaHoy)); });
    var mapa = {}, lista = Array.from(fechas);
    for(var i=0;i<lista.length;i+=5){
      var lote = await Promise.all(lista.slice(i,i+5).map(function(f){ return _tasasCargar(f); }));
      lote.forEach(function(t){ Object.assign(mapa,t); });
    }
    var resultado = calcular(datos,periodo,fechaHoy,mapa,typeof _cuentasBanc !== 'undefined' ? _cuentasBanc : [],excluidos);
    if(resultado.errores.length || resultado.sinCredito) throw new Error('Hay operaciones sin crédito o sin tasa verificada. ' + resultado.errores.slice(0,3).join('; '));
    if(!resultado.documentos.length) throw new Error('No hay operaciones facturables en ese período.');
    return resultado;
  }
  function vencidas(datos){ var min = EnsayoImprenta18.primeraFecha(hoy()); return datos.documentos.filter(function(d){ return !d.numero && !d.control && d.fechaEmision < min; }).length; }
  function reprogramarOctubre(datos, fechaHoy){
    var fecha = EnsayoImprenta18.primeraFecha(fechaHoy);
    if(datos.periodo !== '2026-10' || datos.criterio !== 'excel-declarado' || !fecha.startsWith(datos.periodo + '-'))
      throw new Error('La fecha más antigua disponible ya queda fuera del período aprobado.');
    if(datos.documentos.some(function(d){ return d.numero || d.control; }))
      throw new Error('Ya hay facturas vinculadas en el precierre.');
    return Object.assign({},datos,{documentos:datos.documentos.map(function(d){
      return Object.assign({},d,{fechaEmision:fecha});
    })});
  }
  function cambios(datos){
    var actuales = (S.pagos || []).filter(function(p){ return p && String(p.fecha).slice(0,7) === datos.periodo; }).map(huellaPago).sort(function(a,b){ return a[0].localeCompare(b[0]); });
    return JSON.stringify(actuales) !== JSON.stringify(datos.fuente);
  }
  return {activo:activo,leer:leer,preparar:preparar,calcular:calcular,grupos:grupos,totales:totales,
    filasLibro:filasLibro,filasQuickbooks:filasQuickbooks,vencidas:vencidas,reprogramarOctubre:reprogramarOctubre,cambios:cambios,hoy:hoy,copia:copia};
})();
