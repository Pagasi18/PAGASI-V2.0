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

  var urlPdf = '', modoFiscal = null, leyendoModo = false, ocupada = false, correoRespaldo = 'pagos@pagasi.io';
  var servidor18 = 'https://pagasi18-imprenta.pagasi-bot.workers.dev/imprenta';

  var ultimoMensaje = {}, esperas = [30,60,120];
  function salida(periodo){
    return function(mensaje){
      ultimoMensaje = { periodo:periodo, texto:mensaje };
      var el = typeof document === 'undefined' ? null : document.getElementById('imp18-salida');
      if(el && el.dataset.periodo === periodo) el.textContent = mensaje;
    };
  }

  // Igual que en 26, en orden. El servidor comprueba la operación antes de cada reintento.
  async function enviarConReintentos(datos, mostrar){
    for(var i = 0; ; i++){
      try{ return await llamar('emitir',datos); }
      catch(e){
        if(!e.reintentar || i >= esperas.length) throw e;
        mostrar(e.message + ' Verificación y reintento ' + (i+1) + ' de ' + esperas.length + ' en ' + esperas[i] + ' segundos…');
        await new Promise(function(resolve){ setTimeout(resolve,esperas[i]*1000); });
      }
    }
  }

  async function llamar(accion, datos, ambiente){
    var u = typeof firebase !== 'undefined' && firebase.auth().currentUser;
    if(!u || !isAdminUser()) throw new Error('Se requiere un administrador activo de PAGASI 18.');
    var token = await u.getIdToken(), r, x;
    try{
      r = await fetch(servidor18, {
        method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + token},
        body:JSON.stringify({accion:accion, ambiente:ambiente || 'produccion', datos:datos || {}})
      });
      x = await r.json();
    }catch(e){ throw Object.assign(new Error('Se perdió la respuesta del servidor de imprenta.'),{reintentar:true}); }
    if(!r.ok || !x.ok) throw Object.assign(new Error(x.error || 'No se pudo completar la operación.'),{
      reintentar:x.reintentar === true || r.status >= 500
    });
    return x.respuesta || {};
  }

  async function conexion(){
    var mostrar = salida(CV18UI.periodoActual());
    try{
      mostrar('Consultando la conexión de producción…');
      var r = await llamar('probarProduccion',{});
      var u = r.ultimaFactura || {}, n = r.numeraciones || {};
      var rangos = ((n.resultado || n).numeraciones || []).filter(x => /^(true|activo)$/i.test(String(x.estado)));
      mostrar('The Factory HKA · Última factura: ' + detalleConsulta(u) +
        ' · Rangos activos: ' + (rangos.map(x => x.desde + ' a ' + x.hasta + ' (' + x.serie + ' · ' + x.tipoDocumento + ')').join(', ') || 'sin rango confirmado'));
    }catch(e){ mostrar(e.message); }
  }

  function detalleConsulta(r){
    var d = r.estado || r.resultado || r;
    var validaciones = r.validaciones && JSON.stringify(r.validaciones).slice(0,500);
    return [d.numeroDocumento,r.codigo,r.mensaje,r.descripcion,validaciones].filter(Boolean).join(' · ') || 'sin respuesta';
  }

  function buscar(q, filas){
    q = String(q || '').trim();
    if(!q) return null;
    return /^\d{1,10}$/.test(q)
      ? filas.find(f => f.numero === Number(q)) || null
      : filas.find(f => f.abonos.some(a => String(a.pagoId).toUpperCase() === q.toUpperCase())) || null;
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

  function normalizarNumero(n){
    return /^\d{1,10}$/.test(n) && Number(n) > 0 ? n.padStart(10,'0') : '';
  }

  function buscarOperacion(q, documentos){
    var clave = String(q || '').trim().toUpperCase(), numero = normalizarNumero(clave);
    if(!clave) return null;
    return documentos.find(d => String(d.id).toUpperCase() === clave ||
      (d.pagoIds || []).some(id => String(id).toUpperCase() === clave) ||
      (numero && normalizarNumero(String(d.numero || '')) === numero)) || null;
  }

  async function consultaDocumento(accion, numero, documento, mostrar){
    try{
      mostrar(accion === 'pdf' ? 'Buscando PDF oficial…' : 'Consultando factura ' + numero + ' en The Factory HKA…');
      var r = await llamar(accion,{numeroDocumento:numero, serie:'', tipoDocumento:'01'});
      if(accion === 'estado'){
        var control = (r.estado || r.resultado || {}).numeroControl || r.numeroControl;
        mostrar('Factura ' + numero + ' · ' + detalleConsulta(r) +
          (control ? ' · Control en HKA ' + control : '') + (documento ? ' · Operación ' + documento.id : ''));
        return;
      }
      var b64 = base64Pdf(r,0);
      if(!b64){ mostrar('La imprenta no devolvió un PDF oficial para la factura ' + numero + '.'); return; }
      if(urlPdf) URL.revokeObjectURL(urlPdf);
      urlPdf = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], {type:'application/pdf'}));
      mostrar('PDF oficial de la factura ' + numero + ' disponible.');
      var el = document.getElementById('imp18-salida');
      if(!el || el.textContent !== 'PDF oficial de la factura ' + numero + ' disponible.') return;
      var a = document.createElement('a');
      a.href = urlPdf; a.download = 'FACTURA-' + numero + '.pdf'; a.textContent = ' Descargar PDF';
      el.appendChild(a);
    }catch(e){ mostrar(e.message); }
  }

  async function estado(operacion, accion){
    var periodo = CV18UI.periodoActual(), mostrar = salida(periodo);
    var campo = document.getElementById('imp18-nro');
    var q = operacion === '' ? '' : operacion || (campo ? campo.value.trim() : '');
    if(operacion && campo){ campo.value = operacion; campo.scrollIntoView({block:'nearest'}); }
    if(!q && accion === 'pdf'){ mostrar('Selecciona una operación vinculada o escribe el número fiscal emitido.'); return; }
    if(q && !normalizarNumero(q)) mostrar('Buscando operación en ' + periodo + '…');
    else mostrar('Consultando el precierre de ' + periodo + '…');
    var lectura = CV18.leer(periodo,!q);
    await lectura.promesa;
    if(lectura.error){ mostrar('No se pudo leer el precierre. ' + lectura.error); return; }
    var datos = CV18UI.datos(periodo);
    if(!q){
      if(!datos){ mostrar('Emisión en lote deshabilitada. Prepara la vista previa para ver las operaciones de ' + periodo + '.'); return; }
      var vinculadas = datos.documentos.filter(d => d.numero && d.control).length;
      mostrar(periodo + ' · ' + datos.documentos.length + ' operaciones · ' + vinculadas + ' con factura vinculada · ' +
        (datos.documentos.length - vinculadas) + ' pendientes de vincular.');
      return;
    }
    var doc = buscarOperacion(q,datos ? datos.documentos : []);
    if(doc && !doc.numero){
      mostrar('Operación ' + doc.id + ' · ' + doc.cliente + ' · Pendiente de número fiscal vinculado.');
      return;
    }
    var numero = normalizarNumero(String(doc ? doc.numero : q));
    if(!numero){ mostrar('No se encontró el cobro en ' + periodo + '. Revisa el mes o prepara su vista previa.'); return; }
    if(!isAdminUser()){
      mostrar(doc ? 'Operación ' + doc.id + ' · Factura vinculada ' + numero + (doc.control ? ' · Control ' + doc.control : '') :
        'Solo administración puede consultar en The Factory HKA por número fiscal.');
      return;
    }
    await consultaDocumento(accion || 'estado',numero,doc,mostrar);
  }

  function repintarControles(){
    var el = document.getElementById('imp18-controles');
    if(el){
      el.innerHTML = controlesFiscal();
      if(ocupada) el.querySelectorAll('button').forEach(function(b){ b.disabled = true; });
    }
  }

  function cargarModo(){
    if(typeof document === 'undefined' || modoFiscal || leyendoModo || !isAdminUser()) return;
    leyendoModo = true;
    llamar('modo').then(function(m){ modoFiscal = m; repintarControles(); })
      .catch(function(e){ salida(CV18UI.periodoActual())(e.message); })
      .finally(function(){ leyendoModo = false; });
  }

  function confirmarImprenta(titulo,texto,etiqueta,boton,inicial,maximo){
    return new Promise(function(resolve){
      var dialogo = document.createElement('dialog');
      dialogo.className = 'card';
      dialogo.style.cssText = 'width:min(460px,92vw);padding:24px;margin:auto;color:var(--ink)';
      dialogo.innerHTML = '<form method="dialog"><h3>' + esc(titulo) + '</h3><p>' + esc(texto) + '</p><label>' +
        esc(etiqueta) + '<input class="fi" required></label><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">' +
        '<button class="btn btn-g" type="button">Cancelar</button><button class="btn btn-p" value="aceptar">' + esc(boton) + '</button></div></form>';
      var campo = dialogo.querySelector('input');
      if(maximo){
        campo.type = 'number'; campo.min = '1'; campo.max = String(maximo); campo.value = String(inicial);
      } else if(etiqueta) campo.pattern = 'PRODUCCION';
      else { campo.required = false; campo.type = 'hidden'; campo.value = 'aceptar'; }
      dialogo.querySelector('button').onclick = function(){ dialogo.close(); };
      dialogo.onclose = function(){
        dialogo.remove();
        resolve(dialogo.returnValue === 'aceptar' ? campo.value : '');
      };
      document.body.appendChild(dialogo);
      dialogo.showModal();
    });
  }

  async function cambiarAmbiente(){
    if(!modoFiscal || ocupada || !isAdminUser()) return;
    var prod = modoFiscal.ambiente === 'produccion', confirmacion = '', inicial = '';
    if(prod){
      if(!confirm('¿Volver a pruebas en PAGASI 18?')) return;
    } else {
      confirmacion = await confirmarImprenta('Pasar a producción · PAGASI 18',
        'Los envíos serán fiscales. La primera factura digital inicia en 585 si HKA confirma que la serie está vacía.',
        'Escribe PRODUCCION','Pasar a producción');
      if(confirmacion !== 'PRODUCCION') return;
      inicial = String(PRIMERA);
    }
    var mostrar = salida(CV18UI.periodoActual());
    ocupada = true;
    try{
      modoFiscal = await llamar('cambiarAmbiente',{ambiente:prod ? 'demo' : 'produccion',confirmacion:confirmacion,inicial:inicial});
      repintarControles();
      mostrar(prod ? 'Imprenta de PAGASI 18 en pruebas.' : 'Producción activa · ' +
        (modoFiscal.siguiente ? 'Siguiente factura confirmada: ' + modoFiscal.siguiente : modoFiscal.aviso));
    }catch(e){ mostrar(e.message); }
    finally{ ocupada = false; repintarControles(); }
  }

  function prepararFiscal(fila, hoy, fuente){
    var pago = fuente.pagos.get(String(fila.id)), credito = fuente.creditos.get(String(fila.cred));
    if(!pago || !credito) throw new Error('Falta el pago o el crédito de la operación.');
    if(fila.fechaEmision < imprentaPrimeraFecha(hoy) || fila.fechaEmision > hoy)
      throw new Error('La fecha de emisión guardada (' + fila.fechaEmision + ') está fuera de la ventana. Revisa el precierre con el contador.');
    var cliente = _qbClienteDe(credito,fuente.clientes).ficha;
    var abonos;
    if(fuente.excel){
      if(fila.pagoIds.length > 1){
        abonos = Ventas18Declarado.abonos(fila,fuente.excel).map(function(a){
          var pagoOriginal = fuente.pagos.get(a.id);
          if(!pagoOriginal) throw new Error('Falta el pago original de un abono.');
          return Object.assign({},a,{pago:pagoOriginal,esBs:ModeloFiscalImprenta18.esBs(pagoOriginal,fuente.cuentas)});
        });
      }
      fila = Ventas18Declarado.fiscal(fila);
    }
    var d = Object.assign({},fila,{pagoId:fila.id,fecha:fila.fechaCobro,numero:'0000000001'});
    var modelo = ModeloFiscalImprenta18.documento({d:d,pago:pago,ficha:cliente,nombreCredito:credito.cli,tasa:fila.tasa,abonos:abonos,
      esBs:ModeloFiscalImprenta18.esBs(pago,fuente.cuentas),fechaEmision:fila.fechaEmision,lineasEnBs:true,correoRespaldo:correoRespaldo});
    if(!modelo.documento || modelo.avisos.length) throw new Error(modelo.avisos.join(' · ') || 'El documento no está listo.');
    if(!fuente.excel && fila.rif && cliente && cliente.cedula){
      var cedula = String(cliente.cedula).trim().toUpperCase(), comprador = modelo.documento.DocumentoElectronico.Encabezado.Comprador;
      if((/^[VEJGPC]/.exec(cedula) || ['V'])[0] + cedula.replace(/\D/g,'') !== comprador.TipoIdentificacion + comprador.NumeroIdentificacion)
        fuente.conRif.push(fila.id);
    }
    var r = modelo.resumen, centavos = function(v){ return Math.round(Number(v) * 100); };
    if(centavos(r.bs) !== centavos(fila.total) || centavos(r.gravadoBs) !== centavos(fila.base) ||
        centavos(r.exentoBs) !== centavos(fila.exento) || centavos(r.ivaBs) !== centavos(fila.iva) ||
        centavos(r.igtfBs) !== centavos(fila.igtf)) throw new Error('El documento de HKA difiere de los importes del precierre al redondear.');
    return modelo.documento;
  }

  function conciliacion(preparados,periodo,mostrar){
    var filas = [['Operación','Crédito','Cliente','Emisión prevista','Base Excel','Base fiscal','IVA Excel','IVA fiscal','Total Excel','Total fiscal','Diferencia Bs','Correo de respaldo','Abonos y tasas del Excel']];
    var respaldo = 0, distintos = 0, varias = 0, total = 0, declarado = 0, iva = 0, base = 0;
    preparados.forEach(function(x){
      var f = x.fila, e = x.documento.DocumentoElectronico.Encabezado, t = e.Totales;
      var usaRespaldo = e.Comprador.Correo[0] === correoRespaldo;
      var diferencia = Math.round(t.TotalAPagar * 100) - Math.round(f.total * 100);
      if(usaRespaldo) respaldo++;
      if(diferencia || Math.round(t.TotalIVA * 100) !== Math.round(f.iva * 100)) distintos++;
      if(f.tasa == null) varias++;
      total += Math.round(t.TotalAPagar * 100);
      base += Math.round(t.MontoGravadoTotal * 100);
      iva += Math.round(t.TotalIVA * 100);
      declarado += f.total;
      filas.push([f.id,f.cred,f.cliente,f.fechaEmision,f.base,Number(t.MontoGravadoTotal),f.iva,Number(t.TotalIVA),f.total,
        Number(t.TotalAPagar),diferencia/100,usaRespaldo ? 'Sí' : '',f.tasasOriginales.map(a=>a.pagoId+' · '+a.fecha+' · '+a.tasa).join(' / ')]);
    });
    var bs = n => (n/100).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
    mostrar(preparados.length + ' documentos listos · Base Bs ' + bs(base) + ' · IVA Bs ' + bs(iva) + ' · Total fiscal Bs ' + bs(total) +
      ' · Diferencia con el Excel Bs ' + bs(total-Math.round(declarado*100)) + ' · ' + distintos + ' con redondeo · ' +
      respaldo + ' al correo de respaldo · ' + varias + ' con varias tasas.');
    var el = document.getElementById('imp18-salida');
    if(!el || el.dataset.periodo !== periodo) return;
    var boton = document.createElement('button');
    boton.className = 'btn btn-g btn-sm';
    boton.textContent = 'Descargar conciliación de octubre';
    boton.onclick = function(){
      xlsxEscribir('PAGASI18_2026-10_conciliacion_fiscal.xlsx',[{name:'Pendientes en Bs',cols:[24,16,38,20,18,18,18,18,18,18,18,22,70],rows:filas}]);
    };
    el.appendChild(boton);
  }

  async function prepararLote(tipo){
    if(ocupada || !isAdminUser()) return;
    var periodo = CV18UI.periodoActual(), mostrar = salida(periodo), hoy = hoyCaracas();
    var q = (document.getElementById('imp18-nro') || {}).value;
    var fechaLote = periodo === MES || periodo === '2026-11' ? (document.getElementById('imp18-fecha-lote') || {}).value || '' : '';
    var fechaMinima = imprentaPrimeraFecha(hoy);
    ocupada = true;
    repintarControles();
    try{
      mostrar('Verificando el precierre guardado…');
      var guardado = await DB.getPrecierreVentas18(periodo);
      if(!guardado || guardado.cabecera.estado !== 'precierre') throw new Error('Selecciona un mes con precierre guardado y operaciones pendientes.');
      var pendientes = guardado.datos.documentos.filter(d => !d.numero && !d.control);
      if(!pendientes.length) throw new Error('El mes no tiene facturas pendientes.');
      if(fechaLote && (!/^\d{4}-\d{2}-\d{2}$/.test(fechaLote) || fechaLote < fechaMinima || fechaLote > hoy))
        throw new Error('Elige una fecha de emisión entre ' + _lbFechaVE(fechaMinima) + ' y ' + _lbFechaVE(hoy) + '.');
      if(periodo === MES && !fechaLote && pendientes[0].fechaEmision < fechaMinima)
        throw new Error('Venció la fecha guardada. Elige la fecha de emisión en Imprenta y vuelve a revisar el lote de octubre.');
      if(periodo === '2026-11' && pendientes[0].fechaEmision < fechaMinima && !fechaLote)
        throw new Error('Hay pendientes vencidas. Elige la fecha autorizada para esas operaciones de noviembre.');
      var seleccion = pendientes;
      if(tipo === 'una'){
        var siguiente = PRIMERA + (guardado.cabecera.numeradas || 0);
        var fila = !String(q || '').trim() || (periodo === MES && Number(q) === siguiente) ?
          pendientes[0] : buscarOperacion(q, pendientes);
        if(!fila || (periodo === MES && fila !== pendientes[0])){
          var encontrada = buscarOperacion(q,guardado.datos.documentos);
          var detalle = encontrada && encontrada.numero ? 'Ya está vinculada a la factura ' + encontrada.numero + '. ' :
            'La referencia no corresponde a la siguiente operación pendiente. ';
          throw new Error(detalle + 'Borra el campo de búsqueda para emitir la siguiente' +
            (periodo === MES ? ' (' + siguiente + ')' : '') + ' o usa «Emitir pendientes en lote».');
        }
        seleccion = [fila];
      } else if(tipo === 'lote') {
        // La cantidad se pide antes de preparar el lote. Un error posterior al corte no impide emitirlo.
        var maximo = Math.min(200,pendientes.length);
        var desde = periodo === MES ? ' Desde la factura ' + (PRIMERA + (guardado.cabecera.numeradas || 0)) + '.' : '';
        var cantidad = Number(await confirmarImprenta('Emitir pendientes en lote · PAGASI 18',
          pendientes.length + ' facturas pendientes del precierre ' + periodo + '.' + desde +
          ' Se enviarán en orden. Después de esta revisión podrás confirmar el envío.',
          'Cantidad de facturas (máximo ' + maximo + ')','Revisar lote',Math.min(20,maximo),maximo));
        if(!Number.isInteger(cantidad) || cantidad < 1 || cantidad > maximo){ mostrar('Lote cancelado.'); return; }
        seleccion = pendientes.slice(0,cantidad);
      }
      var fuente = {
        conRif:[], pagos:new Map((S.pagos || []).map(p => [String(p.id),p])),
        creditos:new Map((S.creds || []).map(c => [String(c.id),c])),
        clientes:_qbIndiceClientes(S.clientes || []), cuentas:typeof _cuentasBanc !== 'undefined' ? _cuentasBanc : []
      };
      if(periodo === MES){
        if(guardado.datos.criterio !== 'excel-declarado') throw new Error('Verifica el Excel declarado de octubre.');
        fuente.excel = Ventas18Declarado.indiceAbonos(await DB.getFuenteVentas18(periodo));
      }
      var fallas = new Map(), preparados = [];
      seleccion.forEach(function(fila){
        if(fechaLote && (periodo === MES || fila.fechaEmision < fechaMinima)) fila = Object.assign({},fila,{fechaEmision:fechaLote});
        try{ preparados.push({fila:fila, documento:prepararFiscal(fila,hoy,fuente)}); }
        catch(e){
          var estado = fallas.get(e.message) || {cantidad:0, primera:fila.id};
          estado.cantidad++; fallas.set(e.message, estado);
        }
      });
      var resumen = preparados.length + ' de ' + seleccion.length + ' documentos preparados en PAGASI. ';
      if(fuente.conRif.length) resumen += fuente.conRif.length + ' con RIF del precierre distinto de la cédula. Primera operación: ' + fuente.conRif[0] + '. ';
      if(fallas.size){
        mostrar(resumen + Array.from(fallas, ([error,d]) => d.cantidad + ' · ' + error + ' Primera operación: ' + d.primera).join(' · '));
        return;
      }
      var secuencia;
      {
        mostrar(resumen + 'Verificando el precierre, la numeración y las líneas en el servidor…');
        secuencia = await llamar(fuente.excel ? 'revisarOctubre' : 'revisarLote',{periodo:periodo,revision:guardado.cabecera.revision,
          operaciones:preparados.map(x=>x.fila.id),
          fechaLote:fechaLote,documentos:preparados.map(x=>x.documento.DocumentoElectronico)});
        if(secuencia.validadas !== preparados.length) throw new Error('El servidor no confirmó el lote completo.');
        resumen += 'Siguiente factura ' + secuencia.numero + '. ';
        if(secuencia.conRespaldo) resumen += secuencia.conRespaldo + ' con destino a pagos@pagasi.io' +
          (secuencia.primeraConRespaldo ? ' (incluida la ' + Number(secuencia.numero) + ')' : '') + '. ';
        if(secuencia.vincular) resumen += 'La primera ya se emitió' +
          (secuencia.fechaVincular ? ' el ' + _lbFechaVE(secuencia.fechaVincular) : '') + '. Se recuperará su control. ';
        else {
          if(!Number.isSafeInteger(secuencia.disponibles) || secuencia.disponibles < 1) throw new Error('No se pudo confirmar el rango de controles.');
          resumen += 'Hasta ' + secuencia.disponibles + ' controles disponibles en el rango actual. ';
          if(secuencia.recuperar) resumen += 'HKA no registra la factura pendiente. Se reintentará con el mismo número y operación. ';
          if(tipo !== 'ensayo' && preparados.length > secuencia.disponibles)
            throw new Error(resumen + 'Selecciona una cantidad que quepa en el rango.');
        }
      }
      if(tipo === 'ensayo'){
        if(fuente.excel) conciliacion(preparados,periodo,mostrar);
        else mostrar('Ensayo terminado.');
        if(secuencia){
          var salidaEnsayo = document.getElementById('imp18-salida');
          if(salidaEnsayo && salidaEnsayo.dataset.periodo === periodo)
            salidaEnsayo.prepend('Verificación del servidor completa · ' + resumen);
        }
        return;
      }
      if(!modoFiscal || modoFiscal.ambiente !== 'produccion') throw new Error('Primero pasa la Imprenta a Producción.');
      var tramo = secuencia ? ' De la ' + Number(secuencia.numero) + ' a la ' + (Number(secuencia.numero) + preparados.length - 1) +
        '. Fechas de emisión: ' + _lbFechaVE(preparados[0].fila.fechaEmision) + ' a ' +
        _lbFechaVE(preparados[preparados.length-1].fila.fechaEmision) + '.' : ' Con las fechas del precierre ' + periodo + '.';
      if(fechaLote) tramo += ' Se conservan cobros, tasas e importes del precierre ' + periodo + '.';
      var nuevas = preparados.length - (secuencia && secuencia.vincular ? 1 : 0);
      if(!await confirmarImprenta('Emisión fiscal real · PAGASI 18',resumen + tramo +
        ' Se emitirán ' + nuevas + ' facturas reales en HKA. Cada emisión consume un control y no se puede borrar. Mantén abierta esta pestaña.',
        '',nuevas ? 'Emitir en producción' : 'Recuperar control')){ mostrar('Lote cancelado.'); return; }
      var completadas = 0;
      for(var actual of preparados){
        var id = actual.fila.id;
        var numero = secuencia && Number(secuencia.numero) + completadas;
        var progreso = (numero ? 'Factura ' + numero + ' · ' : '') + (completadas+1) + ' de ' + preparados.length + ' · ' + id + ' · ';
        mostrar(progreso + 'Verificando y procesando en HKA…');
        try{
          if(hoyCaracas() !== hoy) throw new Error('Cambió el día. Verifica las fechas del precierre antes de seguir.');
          var recibo = await enviarConReintentos({periodo:periodo,revision:guardado.cabecera.revision,operacion:id,
            numeroEsperado:numero,fechaLote:fechaLote,documento:actual.documento,recuperar:true},function(aviso){ mostrar(progreso + aviso); });
          if(numero && Number(recibo.numero) !== numero) throw new Error('El número devuelto no corresponde al lote.');
          if(recibo.operacion !== id || !normalizarNumero(String(recibo.numero)) || !recibo.control) throw new Error('Se recibió un resultado fiscal inesperado.');
          if(recibo.revision !== guardado.cabecera.revision || recibo.periodo !== periodo) throw new Error('Revisa el período y la revisión de la factura.');
          await DB.vincularFacturaVentas18(periodo,id,String(recibo.numero),recibo.control,guardado,recibo.fecha);
          completadas++;
          mostrar(progreso + 'Vinculada con control ' + recibo.control + '.');
        }catch(e){ throw new Error('Lote detenido en ' + id + '. ' + completadas + ' facturas vinculadas. ' + e.message); }
      }
      mostrar('Emisión terminada · ' + completadas + ' facturas confirmadas y vinculadas.');
    }catch(e){ mostrar(e.message); }
    finally{
      ocupada = false;
      repintarControles();
      if(tipo !== 'ensayo') CV18.leer(periodo,true);
    }
  }

  function controlesFiscal(){
    if(!isAdminUser()) return '';
    var prod = modoFiscal && modoFiscal.ambiente === 'produccion';
    return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0">'
      + '<span class="bdg ' + (prod ? 'b-r">PRODUCCIÓN · facturas reales' : 'b-a">Ambiente de pruebas') + '</span>'
      + (modoFiscal ? '<button class="btn btn-g btn-sm" onclick="EnsayoImprenta18.cambiarAmbiente()">' + (prod ? 'Volver a pruebas' : 'Pasar a PRODUCCIÓN') + '</button>' : '')
      + '</div>' + (prod && modoFiscal.aviso ? '<p class="cs">' + esc(modoFiscal.aviso) + '</p>' : '')
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'
      + '<button class="btn btn-g btn-sm" onclick="EnsayoImprenta18.conexion()">Probar conexión</button>'
      + '<button class="btn btn-g btn-sm" onclick="EnsayoImprenta18.prepararLote(&quot;ensayo&quot;)">Ensayo: totales del mes</button>'
      + '<button class="btn btn-p btn-sm" onclick="EnsayoImprenta18.prepararLote(&quot;una&quot;)"' + (prod ? '' : ' disabled') + '>Emitir esta factura</button>'
      + '<button class="btn btn-p btn-sm" onclick="EnsayoImprenta18.prepararLote(&quot;lote&quot;)"' + (prod ? '' : ' disabled') + '>Emitir pendientes en lote</button>'
      + '<button class="btn btn-g btn-sm" onclick="EnsayoImprenta18.estado(null,&quot;pdf&quot;)">PDF oficial</button></div>';
  }

  function renderizar(){
    var periodo = CV18UI.periodoActual(), admin = isAdminUser();
    var hoy = hoyCaracas();
    cargarModo();
    return '<section class="card" data-noi18n style="margin-bottom:14px"><div class="ch"><div><div class="ct">Imprenta · PAGASI 18</div>' +
      '<div class="cs">Facturación fiscal · The Factory HKA</div></div></div>' +
      '<p>La emisión usa el precierre guardado de PAGASI 18. HKA asigna el control y la factura queda vinculada a la operación del Libro de ventas y QuickBooks.</p>' +
      '<label for="imp18-nro">N° de factura o ID del cobro (opcional)</label><input class="fi" id="imp18-nro" placeholder="Para emitir la siguiente factura, deja este campo vacío">' +
      (admin ? '<p class="cs">Para emitir en grupo, pulsa «Emitir pendientes en lote». No necesitas escribir ningún ID.</p>' +
        '<label for="imp18-correo">Correo de respaldo para clientes sin correo válido</label><input class="fi" type="email" id="imp18-correo" value="' + esc(correoRespaldo) +
        '" onchange="EnsayoImprenta18.correo(this.value)">' +
        (periodo === MES ? '<label for="imp18-fecha-lote">Fecha de emisión de las pendientes de octubre</label>' +
          '<input class="fi" type="date" id="imp18-fecha-lote" min="' + imprentaPrimeraFecha(hoy) + '" max="' + hoy +
          '"><p class="cs">Elige la fecha autorizada por contabilidad para este lote. Si dejas el campo vacío, se usa la fecha guardada.</p>' :
          periodo === '2026-11' && imprentaPrimeraFecha(hoy) > '2026-11-01' ?
          '<label for="imp18-fecha-lote">Fecha autorizada solo para las vencidas de noviembre</label>' +
          '<input class="fi" type="date" id="imp18-fecha-lote" min="' + imprentaPrimeraFecha(hoy) + '" max="2026-11-30">' +
          '<p class="cs">Las demás conservan su fecha. Se mantienen las tasas y los importes del precierre. Revisa el orden de fechas en el ensayo.</p>' : '') +
        '<div id="imp18-controles">' + controlesFiscal() + '</div>' : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
      '<button class="btn btn-g btn-sm" onclick="EnsayoImprenta18.estado()">Consultar estado</button>' +
      '<button class="btn btn-g btn-sm" onclick="EnsayoImprenta18.estado(&quot;&quot;)">Ver estado del lote</button></div>' +
      '<p id="imp18-salida" data-periodo="' + esc(periodo) + '" role="status">' +
      (ultimoMensaje.periodo === periodo ? esc(ultimoMensaje.texto) : '') + '</p></section>' + CV18UI.panel(periodo);
  }

  return {calcular:calcular, creditoPorCuota:_qbCreditoPorCuota, documentoGrupo:_qbDocGrupo,
    fechaEmision:imprentaFechaEmision, primeraFecha:imprentaPrimeraFecha, hoy:hoyCaracas,
    renderizar:renderizar, buscar:buscar, conexion:conexion, estado:estado,cambiarAmbiente:cambiarAmbiente,prepararLote:prepararLote,
    correo:function(v){ correoRespaldo = String(v || '').trim(); }};
})();
