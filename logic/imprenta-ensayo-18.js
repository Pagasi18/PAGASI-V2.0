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
  var fuente = null, enviandoDemo = false;
  var servidor18 = 'https://pagasi18-imprenta.pagasi-bot.workers.dev/imprenta';

  function salida(mensaje){
    var el = document.getElementById('imp18-salida');
    if(el) el.textContent = mensaje;
  }

  async function llamar(accion, datos, produccion){
    var u = typeof firebase !== 'undefined' && firebase.auth().currentUser;
    if(!u || !isAdminUser()) throw new Error('Se requiere un administrador activo de PAGASI 18.');
    var r = await fetch(servidor18, {
      method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + await u.getIdToken()},
      body:JSON.stringify({accion:accion, ambiente:produccion ? 'produccion' : 'demo', datos:datos || {}})
    });
    var x = await r.json();
    if(!r.ok || !x.ok) throw new Error(x.error || 'No se pudo completar la operación.');
    return x.respuesta || {};
  }

  async function conexion(){
    try{
      salida('Consultando la conexión de producción. No se envían facturas.');
      var r = await llamar('probarProduccion',{},true);
      salida('Conexión de producción consultada. Código de numeraciones: ' + (r.numeraciones || {}).codigo +
        ' · Código de última factura: ' + (r.ultimaFactura || {}).codigo + '. No se envió nada.');
    }catch(e){ salida(e.message); }
  }

  function facturaDemo(numero, hoy){
    var id = 'DEMO18' + numero;
    return ModeloFiscalImprenta18.documento({
      d:{numero:String(numero).padStart(10,'0'), pagoId:id, cred:'PRUEBA', fecha:hoy,
        lineas:[{k:'servicios', desc:'SERVICIO FICTICIO · SIN VALOR FISCAL', monto:1, iva:0}]},
      pago:{metodo:'Efectivo', fecha:hoy},
      ficha:{nombre:'CLIENTE FICTICIO', cedula:'V12345678', email:'pruebas@example.invalid'},
      tasa:100, esBs:false, fechaEmision:hoy
    });
  }

  async function demo(){
    if(enviandoDemo) return;
    var n = String((document.getElementById('imp18-demo-nro') || {}).value || '').trim();
    if(!/^\d{1,10}$/.test(n) || Number(n) < 1){ salida('Indica un número habilitado para el ambiente DEMO.'); return; }
    if(!confirm('Se enviará una factura ficticia al ambiente DEMO de PAGASI 18. No tiene valor fiscal. ¿Continuar?')) return;
    enviandoDemo = true;
    try{
      salida('Enviando factura ficticia a DEMO…');
      var f = facturaDemo(n, hoyCaracas());
      if(!f.documento || f.avisos.length) throw new Error(f.avisos.join(' · '));
      var r = await llamar('emitir',{documento:f.documento},false);
      salida('Respuesta de DEMO: ' + (r.codigo || 'sin código') + ' · ' + (r.mensaje || r.descripcion || 'Consulta con la imprenta.'));
    }catch(e){ salida(e.message); } finally{ enviandoDemo = false; }
  }

  async function previsualizar(numero){
    var f = resultado && resultado.filas.find(x => x.numero === numero);
    if(!f || !fuente) return;
    var datos = fuente;
    try{
      var p = datos.pagos.find(p => p.id === f.pagoId), c = datos.creds.find(c => c.id === f.cred);
      if(!p || !c) throw new Error('No se pudo resolver el cobro o su crédito.');
      salida('Calculando factura simulada ' + numero + '…');
      var panel = document.getElementById('imp18-salida');
      if(panel) panel.scrollIntoView({block:'nearest'});
      var modelo = ModeloFiscalImprenta18, cuentas = typeof _cuentasBanc === 'undefined' ? [] : _cuentasBanc;
      var esBs = modelo.esBs(p, cuentas);
      var ficha = _qbClienteDe(c, _qbIndiceClientes(datos.clientes || [])).ficha;
      var mapa = await _tasasCargar(f.fecha);
      var t = modelo.tasaCobro(p, mapa, hoyCaracas(), esBs);
      if(!t) throw new Error('No hay tasa BCV para el cobro.');
      var r = modelo.documento({d:Object.assign({}, f.doc,{numero:String(numero).padStart(10,'0'),sinNumero:false}),
        ficha:ficha, nombreCredito:c.cli, pago:p, tasa:t.tasa, esBs:esBs, fechaEmision:f.fechaFiscal, correoRespaldo:'pagos@pagasi.io'});
      var s = r.resumen;
      var avisos = r.avisos.slice();
      if(t.aproximada) avisos.push('Tasa aproximada · requiere revisión');
      if(f.abonos.some(a => {
        var abono = datos.pagos.find(p => p.id === a.pagoId);
        return abono && (abono.fecha !== p.fecha || modelo.esBs(abono,cuentas) !== esBs);
      })) avisos.push('Varios días o monedas · revisar la tasa del grupo');
      salida('Factura simulada ' + numero + (s ? ' · Base exenta Bs ' + dinero.format(s.exentoBs) +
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
    return '<section class="card" data-noi18n><h3>Imprenta · PAGASI 18</h3>' +
      '<p>Producción: solo consulta. El envío de facturas fiscales está bloqueado.</p>' +
      (admin ? '<div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap">' +
        '<button class="btn btn-sm" onclick="EnsayoImprenta18.conexion()">Consultar conexión de producción</button>' +
        '<label>N.º autorizado en DEMO <input class="fi" id="imp18-demo-nro" inputmode="numeric" maxlength="10"></label>' +
        '<button class="btn btn-sm" onclick="EnsayoImprenta18.demo()">Enviar factura ficticia a DEMO</button></div>' : '') +
      '<p id="imp18-salida" role="status"></p><h4>Ensayo de facturación</h4>' +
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

  return { calcular:calcular, renderizar:renderizar, previsualizar:previsualizar,
    conexion:conexion, demo:demo, facturaDemo:facturaDemo,
    filtrar:function(v){ soloCruces = v; pagina = 0; pintarTabla(); },
    paso:function(n){ pagina += n; pintarTabla(); } };
})();
