// Ensayo local de la transición de talonarios a imprenta de PAGASI 18.
// Las funciones de agrupación y fecha vienen del flujo de PAGASI 26. Se mantienen
// aisladas para que el ensayo no cambie QuickBooks ni el cálculo de la cartera.
var EnsayoImprenta18 = (function(){
  var MES = '2026-10', CORTE = MES + '-01', PRIMERA = 585, QB_K_CAPITAL = 'cartera';
  var qbSinCapitalActivo = function(){ return true; };

  function _qbVencimientos(c, pagos){
    var L = (typeof CreditoLedger !== 'undefined') ? CreditoLedger : null, m = {};
    if(!L) return { pagos: m, cuota: 0 };
    var est = L.generarEstadoCredito(c, pagos, {});
    est.cuotas.forEach(function(cu){
      (cu.aplicaciones || []).forEach(function(a){
        var x = m[a.pagoId] || (m[a.pagoId] = { cuotas: [], fechaVence: '' });
        if(x.cuotas.indexOf(cu.numero) === -1) x.cuotas.push(cu.numero);
        if(cu.fechaVence && (!x.fechaVence || cu.fechaVence < x.fechaVence)) x.fechaVence = cu.fechaVence;
      });
    });
    // Qué cobro completa cada cuota (para la factura por cuota, 3-dic-2026): el primero con el que lo aplicado a la
    // cuota llega a su monto, con la misma tolerancia del contado (quien paga 58 por una cuota de 58,33 pagó la cuota).
    var completa = {};
    est.cuotas.forEach(function(cu){
      var acum = 0, hecho = false;
      (cu.aplicaciones || []).forEach(function(a){
        acum = _qbR2(acum + (parseFloat(a.monto) || 0));
        if(!hecho && acum >= _qbR2(cu.monto - QB_TOLERANCIA_CONTADO) - 0.0001){ hecho = true; completa[a.pagoId] = true; }
      });
    });
    return { pagos: m, cuota: _qbR2(est.cuotaBase), completa: completa };
  }
  function _qbDocCobro(ctx, p, c, venc, facPorPago){
    if(!venc[c.id]) venc[c.id] = _qbVencimientos(c, _qbPagosDe(ctx, c.id));
    var fac = facPorPago[String(p.id)], cobrado = _qbR2(p.monto), igtf = fac ? _qbR2(fac.igtf) : 0;
    if(!(igtf > 0 && igtf < cobrado)) igtf = 0;
    // Lo que este cobro pagó de un cargo extra (aceite, cauchos…) es capital que vuelve: va entero a amortización y
    // no entra en el reparto de intereses, servicios ni Protect (revisión del 23-nov-2026)
    var cgP = (typeof cargoDePago === 'function') ? _qbR2(cargoDePago(c, p, _qbPagosDe(ctx, c.id))) : 0;
    if(!(cgP > 0 && cgP <= cobrado - igtf)) cgP = 0;
    var partes = qbPartirPago(c, _qbR2(cobrado - igtf - cgP));
    if(cgP) partes.amortizacion = _qbR2(partes.amortizacion + cgP);
    if(igtf) partes.igtf = igtf;
    var lineas = qbLineas(partes), v = venc[c.id].pagos[p.id] || {}, fecha = _qbISO(p.fecha), edi = [p.editadoEn, p.restauradoEn].filter(Boolean).sort().pop() || '';
    var tipo = _qbTipoCobro(p, _qbR2(cobrado - cgP), venc[c.id].cuota, (v.cuotas || []).length);   // contra la cuota pactada, sin el cargo
    var nro = _qbNroTxt((ctx.nros || {})[p.id]);
    // Un cobro que es solo capital no lleva factura (2-dic-2026): no cuenta como "sin número"
    var sinFactura = (typeof qbSinCapitalActivo === 'function' && qbSinCapitalActivo()) && !(_qbIngresoDe(lineas) > 0.004);
    return { numero: nro || String(p.id), sinNumero: !nro && !sinFactura, sinFactura: sinFactura, pagoId: p.id, factura: fac ? String(fac.numero) : '', cred: c.id, fecha: fecha, vence: _qbMasDias(fecha, QB_DIAS_TERMINOS),
      servicio: v.fechaVence || fecha, cuotas: v.cuotas || [], nota: 'CONTRATO Nº ' + c.id + (fac ? ' · FACTURA FISCAL Nº ' + fac.numero : ''),
      cobrado: cobrado, igtf: igtf, como: partes.como, partes: partes, lineas: lineas,
      monto: _qbR2(lineas.reduce(function(a, l){ return a + l.monto; }, 0)), iva: _qbR2(lineas.reduce(function(a, l){ return a + l.iva; }, 0)),
      contado: tipo.contado, mixto: tipo.mixto, liquidacion: tipo.liquidacion, sinAplicar: tipo.sinAplicar, cuotasPagadas: tipo.cuotasPagadas, redondeo: tipo.redondeo,
      deposito: _qbCuentaDeposito(p.metodo || p.cuenta),
      registrado: _qbISO(p.creadoEn), editado: _qbISO(edi),   // cuándo se anotó o se editó/restauró (la fecha de arriba es la del cliente)
      registradoEn: p.creadoEn || '', editadoEn: edi };        // con hora, para "solo lo nuevo desde la última descarga"
  }
  // Lo que una factura lleva de ingreso (todo menos el capital y el IGTF), con su IVA
  function _qbIngresoDe(lineas){ return _qbR2((lineas || []).filter(function(l){ return l.k !== 'cartera' && l.k !== 'igtf'; }).reduce(function(a, l){ return a + l.monto + (l.iva || 0); }, 0)); }
  function _qbPagoVivo(p){ return !!p && !p.eliminado && p.estado === 'confirmado'; }
  function _qbOrdenPago(a, b){ return String(a.fecha).localeCompare(String(b.fecha)) || String(a.pagoId || a.id).localeCompare(String(b.pagoId || b.id)); }
  function _qbCredAbierto(c){ return !!c && (c.estado === 'activo' || c.estado === 'mora'); }
  // Los cobros de cuotas de un crédito (de todos los meses), en orden, con su reparto
  function _qbCobrosDeCredito(ctx, c, venc, facPorPago){
    if(!ctx._cuotasPorCred){
      ctx._cuotasPorCred = {};
      (ctx.pagos || []).forEach(function(p){ if(_qbPagoVivo(p) && !_qbEsInicial(p)){ var k = String(p.cred || p.creditoId); (ctx._cuotasPorCred[k] = ctx._cuotasPorCred[k] || []).push(p); } });
    }
    return (ctx._cuotasPorCred[String(c.id)] || []).map(function(p){ return _qbDocCobro(ctx, p, c, venc, facPorPago); }).sort(_qbOrdenPago);
  }
  // Agrupa los cobros de un crédito en facturas. cobros = los de _qbCobrosDeCredito; completa = { idDelPago: true }.
  // Devuelve { grupos: [{ nro, docs }], pendientes: [docs] } (pendientes = abonos que esperan su cuota).
  function qbAgruparCobros(cobros, nros, completa, abierto){
    var porNro = {}, grupos = [], pend = [], dispara = false;
    nros = nros || {}; completa = completa || {};
    var libres = cobros.filter(function(d){ return !(parseInt(nros[d.pagoId], 10) > 0); });
    cobros.forEach(function(d){
      var n = parseInt(nros[d.pagoId], 10);
      if(n > 0){ if(!porNro[n]){ porNro[n] = { nro: n, docs: [] }; grupos.push(porNro[n]); } porNro[n].docs.push(d); }
    });
    // Los cobros del mismo día van en la misma factura: 60,45 y 0,55 el mismo día son una factura de 61 (el ejemplo
    // del contador), aunque el primero ya alcance la cuota por la tolerancia del redondeo.
    libres.forEach(function(d, i){
      pend.push(d);
      if(completa[d.pagoId] || d.sinAplicar || d.liquidacion) dispara = true;
      var sig = libres[i + 1];
      if(dispara && !(sig && sig.fecha === d.fecha)){ grupos.push({ nro: 0, docs: pend }); pend = []; dispara = false; }
    });
    if(pend.length && !abierto){ grupos.push({ nro: 0, docs: pend }); pend = []; }
    return { grupos: grupos, pendientes: pend };
  }
  // La factura de un grupo: con un solo cobro es la de siempre; con varios, suma los repartos y arma las líneas una vez.
  // El capital de la factura es exactamente la suma del capital de sus cobros (lo que va al 07): el céntimo de
  // diferencia, si lo hay, queda en la línea de ingreso sin IVA.
  function _qbDocGrupo(g){
    var docs = g.docs, t = docs[docs.length - 1], nro = g.nro ? _qbNroTxt(g.nro) : '';
    if(docs.length === 1){ var u = Object.assign({}, t); u.pagoIds = [t.pagoId]; u.abonos = []; return u; }
    var partes = {}, cuotas = [], max = function(k){ return docs.map(function(d){ return d[k] || ''; }).sort().pop() || ''; };
    docs.forEach(function(d){
      Object.keys(d.partes || {}).forEach(function(k){ if(typeof d.partes[k] === 'number') partes[k] = _qbR2((partes[k] || 0) + d.partes[k]); });
      (d.cuotas || []).forEach(function(n){ if(cuotas.indexOf(n) === -1) cuotas.push(n); });
    });
    var lineas = qbLineas(partes), capCobros = _qbR2(docs.reduce(function(a, d){ return a + qbCapitalDe(d); }, 0));
    var lc = lineas.filter(function(l){ return l.k === 'cartera'; })[0], dif = _qbR2((lc ? lc.monto : 0) - capCobros);
    if(lc && Math.abs(dif) > 0.004){
      var dest = lineas.filter(function(l){ return l.k !== 'cartera' && l.k !== 'igtf' && !l.iva && l.monto + dif >= 0; })[0];
      if(dest){ dest.monto = _qbR2(dest.monto + dif); lc.monto = capCobros; }
    }
    var sinFactura = (typeof qbSinCapitalActivo === 'function' && qbSinCapitalActivo()) && !(_qbIngresoDe(lineas) > 0.004);
    var abonos = docs.map(function(d){ return { pagoId: d.pagoId, fecha: d.fecha, monto: d.cobrado }; });
    return Object.assign({}, t, { numero: nro || String(t.pagoId), sinNumero: !nro && !sinFactura, sinFactura: sinFactura,
      pagoIds: docs.map(function(d){ return d.pagoId; }), abonos: abonos, cuotas: cuotas.sort(function(a, b){ return a - b; }),
      servicio: docs.map(function(d){ return d.servicio; }).sort()[0] || t.servicio,
      nota: t.nota + ' · ' + docs.length + ' COBROS: ' + abonos.map(function(a){ return _qbDMY(a.fecha) + ' ' + a.monto.toFixed(2); }).join(' + '),
      cobrado: _qbR2(docs.reduce(function(a, d){ return a + d.cobrado; }, 0)), igtf: _qbR2(docs.reduce(function(a, d){ return a + d.igtf; }, 0)),
      partes: partes, lineas: lineas,
      monto: _qbR2(lineas.reduce(function(a, l){ return a + l.monto; }, 0)), iva: _qbR2(lineas.reduce(function(a, l){ return a + l.iva; }, 0)),
      contado: false, mixto: false, liquidacion: docs.some(function(d){ return d.liquidacion; }), sinAplicar: false, cuotasPagadas: 0, redondeo: 0,
      registrado: max('registrado'), editado: max('editado'), registradoEn: max('registradoEn'), editadoEn: max('editadoEn') });
  }
  // Todo lo de un crédito: sus facturas (por cuota), sus cobros uno por uno (con el papel de cada uno) y los abonos en espera
  function _qbCreditoPorCuota(ctx, c, venc, facPorPago){
    var cobros = _qbCobrosDeCredito(ctx, c, venc, facPorPago);
    var A = qbAgruparCobros(cobros, ctx.nros, (venc[c.id] || {}).completa, _qbCredAbierto(c));
    var facturas = A.grupos.map(_qbDocGrupo), rol = {};
    A.grupos.forEach(function(g, i){
      var f = facturas[i];
      g.docs.forEach(function(d){ rol[d.pagoId] = { rol: (d.pagoId === f.pagoId) ? 'factura' : 'abono', numero: g.nro ? f.numero : '', sinNumero: (d.pagoId === f.pagoId) && f.sinNumero, disparador: f.pagoId }; });
    });
    A.pendientes.forEach(function(d){ rol[d.pagoId] = { rol: 'pendiente', numero: '', sinNumero: false, disparador: '' }; });
    // Cobro por cobro (para el 07): cada uno con el N° de su factura, si ya la tiene
    var porCobro = cobros.map(function(d){ var r = rol[d.pagoId]; return Object.assign({}, d, { rol: r.rol, numero: r.numero || String(d.pagoId), conNumero: !!r.numero, sinNumero: r.sinNumero, disparador: r.disparador }); });
    return { facturas: facturas, cobros: porCobro, pendientes: porCobro.filter(function(d){ return d.rol === 'pendiente'; }) };
  }
  function qbCapitalDe(d){ return _qbR2(((d && d.lineas) || []).filter(function(l){ return l.k === QB_K_CAPITAL; }).reduce(function(a, l){ return a + l.monto; }, 0)); }
  var IMPRENTA_DIAS_ATRAS = 45;
  function imprentaPrimeraFecha(hoy, dias){
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(hoy || '')); if(!m) return '';
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] - (dias == null ? IMPRENTA_DIAS_ATRAS : dias))).toISOString().slice(0, 10);
  }
  function imprentaFechaEmision(fechaCobro, hoy){
    var f = String(fechaCobro || '').slice(0, 10), min = imprentaPrimeraFecha(hoy);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(f) || f > hoy) return hoy;
    return (min && f < min) ? min : f;
  }

  function calcular(datos, hoy){
    var ctx = { pagos: datos.pagos || [], nros: {} }, creditos = new Map(), facturas = Object.create(null);
    var involucrados = new Set(), venc = Object.create(null), filas = [], sinCredito = 0, pendientes = 0;
    var cruces = 0, abonosPrevios = 0, soloCapitalTrasCorte = 0;
    (datos.creds || []).forEach(c => { if(c) creditos.set(String(c.id), c); });
    (datos.facturas || []).forEach(f => { if(f && f.pagoId && !f.anulada) facturas[f.pagoId] = f; });
    ctx.pagos.forEach(p => {
      if(!_qbPagoVivo(p) || _qbEsInicial(p) || _qbISO(p.fecha).slice(0, 7) !== MES) return;
      var id = String(p.cred || p.creditoId);
      if(creditos.has(id)) involucrados.add(id);
      else sinCredito++;
    });
    involucrados.forEach(id => {
      var c = creditos.get(id), r = _qbCreditoPorCuota(ctx, c, venc, facturas);
      var cobrosPorId = new Map(r.cobros.map(p => [p.pagoId, p]));
      pendientes += r.pendientes.filter(d => d.fecha.slice(0, 7) === MES).length;
      r.facturas.forEach(d => {
        if(d.sinFactura || d.fecha.slice(0, 7) !== MES) return;
        var originales = d.abonos.length ? d.abonos : [{pagoId:d.pagoId, fecha:d.fecha, monto:d.cobrado}];
        var previos = originales.filter(a => a.fecha && a.fecha < CORTE);
        var abonos = originales.filter(a => a.fecha.slice(0, 7) === MES);
        // Los abonos de talonario siguen en el ledger y determinan qué cuota se completó.
        // Solo los cobros de octubre entran en las líneas, el capital y el total de esta factura.
        if(previos.length){
          cruces++; abonosPrevios += previos.length;
          d = _qbDocGrupo({nro:0, docs:abonos.map(a => cobrosPorId.get(a.pagoId))});
          if(d.sinFactura){ soloCapitalTrasCorte++; return; }
        }
        filas.push({
          cred: d.cred, cliente: c.cli || '', pagoId: d.pagoId, fecha: d.fecha,
          fechaFiscal: imprentaFechaEmision(d.fecha, hoy), totalCobrado: d.cobrado,
          estimadoUSD: _qbIngresoDe(d.lineas), abonos: abonos, previos: previos,
          doc: d
        });
      });
    });
    filas.sort(_qbOrdenPago);
    filas.forEach((fila, i) => { fila.numero = PRIMERA + i; });
    return {
      filas: filas, fechaMinima: imprentaPrimeraFecha(hoy), pendientes: pendientes, sinCredito: sinCredito,
      cruces: cruces, abonosPrevios: abonosPrevios, soloCapitalTrasCorte: soloCapitalTrasCorte
    };
  }

  function hoyCaracas(){
    var f = new Intl.DateTimeFormat('en-US', {timeZone:'America/Caracas', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(new Date());
    return ['year','month','day'].map(k => f.find(p => p.type === k).value).join('-');
  }

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  }

  var tamPagina = 30;
  var dinero = new Intl.NumberFormat('es-VE', { minimumFractionDigits:2, maximumFractionDigits:2 });
  var resultado = null, soloCruces = false, pagina = 0;
  var fuente = null, corriendoEnsayo = false, urlPdf = '';
  var servidor18 = 'https://pagasi18-imprenta.pagasi-bot.workers.dev/imprenta';

  function salida(mensaje){
    var el = document.getElementById('imp18-salida');
    if(el) el.textContent = mensaje;
  }

  async function llamar(accion, datos){
    if(!['probarProduccion','estado','pdf'].includes(accion)) throw new Error('La emisión no está habilitada.');
    var u = typeof firebase !== 'undefined' && firebase.auth().currentUser;
    if(!u || !isAdminUser()) throw new Error('Se requiere un administrador activo de PAGASI 18.');
    var r = await fetch(servidor18, {
      method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + await u.getIdToken()},
      body:JSON.stringify({accion:accion, ambiente:'produccion', datos:datos || {}})
    });
    var x = await r.json();
    if(!r.ok || !x.ok) throw new Error(x.error || 'No se pudo completar la operación.');
    return x.respuesta || {};
  }

  async function conexion(){
    try{
      salida('Consultando la conexión de producción. No se envían facturas.');
      var r = await llamar('probarProduccion',{});
      salida('Conexión de producción consultada. Código de numeraciones: ' + (r.numeraciones || {}).codigo +
        ' · Código de última factura: ' + (r.ultimaFactura || {}).codigo + '. No se envió nada.');
    }catch(e){ salida(e.message); }
  }

  function buscar(q, filas){
    q = String(q || '').trim();
    if(!q) return null;
    return /^\d{1,10}$/.test(q)
      ? filas.find(f => f.numero === Number(q)) || null
      : filas.find(f => f.abonos.some(a => String(a.pagoId).toUpperCase() === q.toUpperCase())) || null;
  }

  function textoControl(){
    return ((document.getElementById('imp18-nro') || {}).value || '').trim();
  }

  function contextoVista(datos){
    return {pagos:new Map(datos.pagos.map(p => [String(p.id),p])),
      creds:new Map(datos.creds.map(c => [String(c.id),c])),
      clientes:_qbIndiceClientes(datos.clientes || []),
      cuentas:typeof _cuentasBanc === 'undefined' ? [] : _cuentasBanc,
      correo:((document.getElementById('imp18-correo') || {}).value || 'pagos@pagasi.io').trim()};
  }

  function armarVista(f, ctx, mapa, hoy){
    var p = ctx.pagos.get(String(f.pagoId)), c = ctx.creds.get(String(f.cred));
    if(!p || !c) throw new Error('No se pudo resolver el cobro o su crédito.');
    var modelo = ModeloFiscalImprenta18, esBs = modelo.esBs(p, ctx.cuentas);
    var ficha = _qbClienteDe(c, ctx.clientes).ficha;
    var t = modelo.tasaCobro(p, mapa, hoy, esBs);
    if(!t) throw new Error('No hay tasa BCV para el cobro.');
    var r = modelo.documento({d:Object.assign({}, f.doc,{numero:String(f.numero).padStart(10,'0'),sinNumero:false}),
      ficha:ficha, nombreCredito:c.cli, pago:p, tasa:t.tasa, esBs:esBs, fechaEmision:f.fechaFiscal, correoRespaldo:ctx.correo});
    if(t.aproximada) r.avisos.push('Tasa aproximada · requiere revisión');
    if(f.abonos.some(a => {
      var abono = ctx.pagos.get(String(a.pagoId));
      return abono && (abono.fecha !== p.fecha || modelo.esBs(abono,ctx.cuentas) !== esBs);
    })) r.avisos.push('Varios días o monedas · revisar la tasa del grupo');
    return r;
  }

  function base64Pdf(o, profundidad){
    if(typeof o === 'string') return /^JVBER/.test(o) && o.length < 24000000 ? o : '';
    if(!o || typeof o !== 'object' || profundidad > 4) return '';
    for(var k of Object.keys(o)){
      var b64 = base64Pdf(o[k], profundidad + 1);
      if(b64) return b64;
    }
    return '';
  }

  async function consultaDocumento(accion){
    var n = textoControl();
    if(!/^\d{1,10}$/.test(n) || Number(n) < 1){ salida('Escribe el número fiscal de una factura ya emitida. El ID del cobro solo sirve para ver el ensayo.'); return; }
    n = n.padStart(10,'0');
    try{
      salida(accion === 'pdf' ? 'Buscando PDF oficial…' : 'Consultando estado en producción…');
      var r = await llamar(accion,{numeroDocumento:n, serie:'', tipoDocumento:'01'});
      if(accion === 'estado'){
        var control = (r.resultado || {}).numeroControl || r.numeroControl;
        salida('Factura ' + n + ' · ' + (r.mensaje || r.descripcion || ('Código ' + (r.codigo || 'sin respuesta'))) + (control ? ' · Control ' + control : ''));
        return;
      }
      var b64 = base64Pdf(r,0);
      if(!b64){ salida('La imprenta no devolvió un PDF oficial para la factura ' + n + '.'); return; }
      if(urlPdf) URL.revokeObjectURL(urlPdf);
      urlPdf = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], {type:'application/pdf'}));
      var el = document.getElementById('imp18-salida');
      if(!el) return;
      salida('Factura oficial encontrada · ');
      var a = document.createElement('a');
      a.href = urlPdf; a.download = 'FACTURA-' + n + '.pdf'; a.textContent = 'Descargar PDF';
      el.appendChild(a);
    }catch(e){ salida(e.message); }
  }

  async function totales(){
    if(!resultado || !fuente || corriendoEnsayo) return;
    corriendoEnsayo = true;
    try{
      var hoy = hoyCaracas(), ctx = contextoVista(fuente), filas = resultado.filas;
      var fechas = Array.from(new Set(filas.map(f => f.fecha)));
      salida('Armando facturas en bolívares. No se envía nada…');
      var mapa = {};
      for(var i=0;i<fechas.length;i+=5){
        var tasas = await Promise.all(fechas.slice(i,i+5).map(f => _tasasCargar(f)));
        tasas.forEach(t => Object.assign(mapa,t));
      }
      var porMes = {}, sinTasa = 0, revisar = 0;
      filas.forEach(f => {
        var r;
        try{ r = armarVista(f,ctx,mapa,hoy); } catch(e){ sinTasa++; return; }
        if(!r.resumen){ sinTasa++; return; }
        var s = r.resumen, mes = s.fechaEmision.slice(0,7);
        if(r.avisos.length) revisar++;
        var m = porMes[mes] || (porMes[mes] = {n:0, exento:0, gravado:0, iva:0, bs:0, usd:0});
        m.n++; m.exento += s.exentoBs; m.gravado += s.gravadoBs; m.iva += s.ivaBs; m.bs += s.bs; m.usd += s.usd;
      });
      var el = document.getElementById('imp18-salida');
      if(el) el.innerHTML = '<b>Ensayo: no se envió nada.</b> ' + revisar + ' para revisar · ' + sinTasa + ' sin total calculado. '
        + '<div style="overflow:auto"><table><thead><tr><th>Mes de emisión</th><th>Facturas</th><th>Exento Bs</th><th>Base gravada Bs</th><th>IVA Bs</th><th>Total Bs</th><th>Total USD</th></tr></thead><tbody>'
        + Object.keys(porMes).sort().map(k => {
          var m = porMes[k]; return '<tr><td>' + esc(k) + '</td><td>' + m.n + '</td>'
            + [m.exento,m.gravado,m.iva,m.bs,m.usd].map(v => '<td>' + dinero.format(v) + '</td>').join('') + '</tr>';
        }).join('') + '</tbody></table></div>';
    }catch(e){ salida(e.message); } finally{ corriendoEnsayo = false; }
  }

  function minimizar(){
    var cuerpo = document.getElementById('imp18-cuerpo'), boton = document.getElementById('imp18-min');
    if(!cuerpo || !boton) return;
    cuerpo.hidden = !cuerpo.hidden;
    boton.textContent = (cuerpo.hidden ? '▸' : '▾') + ' Imprenta digital · The Factory HKA';
    boton.setAttribute('aria-expanded', String(!cuerpo.hidden));
  }

  function caja(admin){
    var bt = (cls, fn, txt) => '<button class="btn ' + cls + ' btn-sm" onclick="EnsayoImprenta18.' + fn + '()">' + txt + '</button>';
    var bloqueado = txt => '<button class="btn btn-p btn-sm" disabled title="Emisión fiscal cerrada en PAGASI 18">' + txt + '</button>';
    return '<div data-noi18n style="margin:0 0 12px;padding:11px 13px;border:1px solid var(--rim);border-radius:10px;background:var(--gs)">'
      + '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><a href="javascript:void(0)" id="imp18-min" aria-controls="imp18-cuerpo" aria-expanded="true" onclick="EnsayoImprenta18.minimizar()" style="font-size:12.5px;font-weight:700;color:inherit;text-decoration:none">▾ Imprenta digital · The Factory HKA</a>'
      + '<span class="bdg b-a">PRODUCCIÓN · solo consulta</span></div><div id="imp18-cuerpo">'
      + '<p style="font-size:11px;color:var(--ink3);margin:4px 0 8px">Los números desde la 585 son del ensayo. El envío fiscal está deshabilitado.</p>'
      + '<div class="fgr" style="gap:8px;align-items:end;flex-wrap:wrap">'
      + '<div class="fg" style="min-width:170px"><label for="imp18-nro">N° de factura o del cobro</label><input class="fi" id="imp18-nro" placeholder="0000000585"></div>'
      + '<div class="fg" style="min-width:210px"><label for="imp18-correo">Correo para clientes sin correo</label><input class="fi" id="imp18-correo" type="email" value="pagos@pagasi.io"></div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap">'
      + (admin ? bt('btn-g','conexion','Probar conexión') : '')
      + bt('btn-g','ver','Ver la factura') + bloqueado('Emitir esta factura') + bloqueado('Emitir pendientes en lote')
      + bt('btn-g','totales','Ensayo: totales por mes')
      + (admin ? bt('btn-g','estado','Consultar estado') + bt('btn-g','pdf','PDF') : '')
      + '</div></div><div id="imp18-salida" role="status" style="margin-top:8px;font-size:11.5px;line-height:1.5"></div></div></div>';
  }

  async function previsualizar(numero){
    if(!resultado || !fuente) return;
    var f = buscar(numero == null ? textoControl() : numero, resultado.filas);
    if(!f){ salida('Escribe un número simulado o un cobro de octubre que esté incluido en el ensayo.'); return; }
    var datos = fuente;
    try{
      var entrada = document.getElementById('imp18-nro');
      if(entrada && numero != null) entrada.value = String(f.numero).padStart(10,'0');
      var panel = document.getElementById('imp18-salida'), cuerpo = document.getElementById('imp18-cuerpo');
      if(cuerpo && cuerpo.hidden) minimizar();
      salida('Calculando factura simulada ' + f.numero + '…');
      if(panel) panel.scrollIntoView({block:'nearest'});
      var ctx = contextoVista(datos), mapa = await _tasasCargar(f.fecha);
      var r = armarVista(f,ctx,mapa,hoyCaracas()), s = r.resumen, avisos = r.avisos;
      salida('Factura simulada ' + f.numero + (s ? ' · Base exenta Bs ' + dinero.format(s.exentoBs) +
        ' · Base gravada Bs ' + dinero.format(s.gravadoBs) + ' · IVA Bs ' + dinero.format(s.ivaBs) +
        ' · Total Bs ' + dinero.format(s.bs) + ' · Tasa ' + s.tasa : '') + (avisos.length ? ' · ' + avisos.join(' · ') : ''));
    }catch(e){ salida(e.message); }
  }

  function tabla(){
    var filas = soloCruces ? resultado.filas.filter(f => f.previos.length) : resultado.filas;
    var paginas = Math.max(1, Math.ceil(filas.length / tamPagina));
    pagina = Math.max(0, Math.min(pagina, paginas - 1));
    var filasHtml = filas.slice(pagina * tamPagina, (pagina + 1) * tamPagina).map(f => {
      var detalle = f.abonos.concat(f.previos).map(a => '<li>' + esc(_qbDMY(a.fecha)) + ' · ' + esc(a.pagoId) + ' · USD ' +
        dinero.format(a.monto) + (a.fecha < CORTE ? ' · talonario (excluido)' : ' · incluido en octubre') + '</li>').join('');
      return '<tr><td>' + f.numero + '</td><td>' + esc(f.cred) + '</td><td>' + esc(f.cliente) +
        '</td><td>' + esc(_qbDMY(f.fecha)) + '</td><td>' + esc(_qbDMY(f.fechaFiscal)) +
        '</td><td>USD ' + dinero.format(f.totalCobrado) + '</td><td>USD ' + dinero.format(f.estimadoUSD) +
        '</td><td>' + (f.previos.length ? '<span class="bdg b-b">Talonario excluido</span>' : 'Candidata') +
        '</td><td><details><summary>' + f.abonos.length + ' cobro(s) incluido(s)</summary><ul style="margin:6px 0 6px 16px">' +
        detalle + '</ul></details><button class="btn btn-sm" onclick="EnsayoImprenta18.previsualizar(' + f.numero + ')">Ver factura simulada</button></td></tr>';
    }).join('');
    return '<div style="overflow-x:auto"><table><thead><tr><th>N.º simulado</th><th>Crédito</th><th>Cliente</th>' +
      '<th>Último cobro</th><th>Fecha fiscal simulada</th><th>Cobrado</th><th>Factura estimada*</th><th>Estado</th><th>Detalle</th>' +
      '</tr></thead><tbody>' + (filasHtml || '<tr><td colspan="9">No hay grupos en esta vista.</td></tr>') + '</tbody></table></div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:12px">' +
      '<button class="btn btn-sm" onclick="EnsayoImprenta18.paso(-1)"' + (pagina === 0 ? ' disabled' : '') + '>Anterior</button>' +
      '<span>Página ' + (pagina + 1) + ' de ' + paginas + ' · ' + filas.length + ' grupos</span>' +
      '<button class="btn btn-sm" onclick="EnsayoImprenta18.paso(1)"' + (pagina + 1 >= paginas ? ' disabled' : '') + '>Siguiente</button></div>';
  }

  function pintarTabla(){
    var el = document.getElementById('ensayo-imprenta-18-tabla');
    if(el && resultado) el.innerHTML = tabla();
  }

  function renderizar(datos){
    if(typeof CreditoLedger === 'undefined') return '<div class="card">El motor del ensayo no terminó de cargar. Recarga la página.</div>';
    var hoy = hoyCaracas();
    resultado = calcular(datos, hoy);
    fuente = datos;
    pagina = 0;
    soloCruces = false;
    var admin = typeof isAdminUser === 'function' && isAdminUser();
    return '<section class="card" data-noi18n style="margin-bottom:14px"><div class="ch"><div><div class="ct">Imprenta</div>'
      + '<div class="cs">Facturación fiscal · The Factory HKA</div></div>'
      + '<label for="imp18-periodo">Mes de los cobros <input class="fi" id="imp18-periodo" type="month" value="' + MES + '" readonly></label></div>'
      + caja(admin) + '<h4>Ensayo de facturación</h4>' +
      '<p>Octubre de 2026 · Solo consulta · Arranque propuesto en la factura 585.</p>' +
      '<p>Si la emisión fuera el ' + esc(_qbDMY(hoy)) + ', la fecha más antigua del ensayo sería el ' +
      esc(_qbDMY(resultado.fechaMinima)) + '. La fecha original del cobro se conserva en el detalle.</p>' +
      '<p><strong>' + resultado.filas.length + ' candidatas</strong> · Talonario excluido de ' + resultado.cruces + ' grupos (' +
      resultado.abonosPrevios + ' abonos anteriores a octubre) · ' + resultado.pendientes +
      ' abonos en espera de completar cuota · ' + resultado.sinCredito + ' cobros sin crédito en la vista.</p>' +
      '<p>Importe estimado a facturar: <strong>USD ' + dinero.format(_qbR2(resultado.filas.reduce((s,f) => s + f.estimadoUSD, 0))) + '</strong></p>' +
      (resultado.soloCapitalTrasCorte ? '<p>' + resultado.soloCapitalTrasCorte + ' grupos quedan solo con capital y no generan factura tras excluir el talonario.</p>' : '') +
      '<p>* Estimación de ingreso e IVA en USD, sin capital ni IGTF. No es un documento fiscal. La numeración es de la vista, puede cambiar y no reserva números de factura ni de control.</p>' +
      '<label style="display:block;margin:12px 0"><input type="checkbox" onchange="EnsayoImprenta18.filtrar(this.checked)"> Mostrar solo grupos con talonario excluido</label>' +
      '<div id="ensayo-imprenta-18-tabla">' + tabla() + '</div></section>';
  }

  // El precierre comparte estas funciones puras con el ensayo; no altera el ledger ni reserva números.
  return { calcular:calcular, creditoPorCuota:_qbCreditoPorCuota, documentoGrupo:_qbDocGrupo,
    fechaEmision:imprentaFechaEmision, primeraFecha:imprentaPrimeraFecha, hoy:hoyCaracas,
    renderizar:renderizar, previsualizar:previsualizar,
    buscar:buscar, conexion:conexion, totales:totales, minimizar:minimizar,
    ver:() => previsualizar(), estado:() => consultaDocumento('estado'), pdf:() => consultaDocumento('pdf'),
    filtrar:function(v){ soloCruces = v; pagina = 0; pintarTabla(); },
    paso:function(n){ pagina += n; pintarTabla(); } };
})();
