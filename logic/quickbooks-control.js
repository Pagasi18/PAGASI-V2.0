// 07. Control de financiamiento — asientos de diario para QuickBooks (el contador Jesús Galarraga, 2-dic-2026).
// Solo PAGASI 26. Plantilla: "03. MODELO DE JOURNAL CARTERA DE FINANCIAMIENTO.csv".
//
// La factura (03/04 y la fiscal) ya no lleva el capital: "no se genera un ingreso para la empresa, lo que ocurre es la
// disminución de un cargo diferido que se presenta en el balance". Ese capital va aquí, como asiento:
//  · Por cada cobro: DEBE la cuenta de banco donde entró el dinero, HABER la Cartera de financiamiento a nombre del
//    cliente, por el capital que amortizó ese cobro (la línea "Cartera" del mismo reparto de siempre), con la factura
//    asociada en la descripción.
//  · Por cada transferencia de Pagasi a un concesionario: DEBE la Cartera a nombre del concesionario, HABER el banco
//    de donde salió ("las transferencias a los concesionarios que crea el financiamiento").
// No calcula nada nuevo: el capital sale de qbFacturas (qbCapitalDe) y las transferencias, de los movimientos de
// Cuentas (anticipos a concesionarios y compras de moto pagadas directo desde un banco). No toca datos.

var QBC_ENC = ['DATE', '* Journal No', 'ACCOUNT', 'DEBIT', ' CREDIT ', 'DESCRIPTION', 'NAME', 'VAT', 'LOCATION', 'CLASS', 'CURRENCY'];
var QBC_CUENTA_CARTERA = '1107004 CARTERA DE FINANCIAMIENTO PAGASI';
var QBC_CUENTA_CARTERA_ANTICIPOS = '11077004 CARTERA DE FINANCIAMIENTO';
var QBC_VAT = 'No VAT (0% Ventas)', QBC_MONEDA = 'USD';
// Dos archivos y no uno (el contador, 2-dic-2026): "a veces QuickBooks no permite que en un mismo asiento se usen
// clientes y proveedores… que se creen dos modelos de journal, uno para transferencia a concesionarios y otro para
// amortización de clientes".
var QBC_ARCHIVOS = { amortizacion: '07. Control de financiamiento - Amortizacion de clientes', concesionarios: '07. Control de financiamiento - Transferencias a concesionarios' };
// Las cuentas de banco son las del 04 (QB_CUENTAS_DEPOSITO en logic/quickbooks.js), validadas por el contador el
// 2-dic-2026: una sola lista para los dos archivos.
function _qbcR2(n){ return Math.round((parseFloat(n) || 0) * 100) / 100; }
function _qbcNorm(x){ return String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
function qbcCuentaBanco(nombre, trujillo){
  if(typeof _qbCuentaDeposito === 'function') return _qbCuentaDeposito(nombre, trujillo);
  return { cuenta: String(nombre || '').toUpperCase().trim() || 'SIN CUENTA', ok: false };
}
function _qbcDMY(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }

// Los asientos de amortización: uno por cobro con capital. docs = las facturas de qbFacturas (03 + 04), con d.cliente.
// metodoDe(pagoId) = la cuenta del sistema donde entró el cobro.
function qbControlAmortizacion(docs, metodoDe, trujilloDe){
  return (docs || []).map(function(d){
    var cap = (typeof qbCapitalDe === 'function') ? qbCapitalDe(d) : 0; if(!(cap > 0.004)) return null;
    // Con factura por cuota (3-dic-2026) el asiento sigue siendo uno por cobro. El cobro que dispara la factura lleva
    // AM- y su número; un abono (va en la factura de otro cobro, o todavía espera su cuota) lleva AB- y el número del
    // cobro, que no cambia nunca: así reimportar el mes no duplica el asiento cuando el abono reciba su factura.
    var abono = d.rol === 'abono' || d.rol === 'pendiente';
    var banco = qbcCuentaBanco(metodoDe ? metodoDe(d.pagoId) : '', trujilloDe ? trujilloDe(d) : false);
    var desc = abono ? 'ABONO A CUOTA - AMORTIZACION FINANCIAMIENTO PAGASI' + (d.conNumero ? ' FACTURA ' + d.numero : '') : 'AMORTIZACION FINANCIAMIENTO PAGASI FACTURA ' + d.numero;
    return { tipo: 'amortizacion', fecha: d.fecha, nro: abono ? 'AB-' + String(d.pagoId).replace(/[^0-9A-Za-z]/g, '').replace(/^PAG/i, '') : 'AM-' + d.numero, monto: cap, sinNumero: !!d.sinNumero, cuentaOk: banco.ok, nombre: d.cliente || '',
      // Depósitos por contabilizar (efectivo que luego se traslada al concesionario) lleva también el nombre del cliente:
      // en la conciliación es lo que identifica de quién era ese efectivo (el contador, 3-dic-2026).
      lineas: [{ cuenta: banco.cuenta, debe: cap, haber: '', desc: desc, nombre: /^1110002\b/.test(banco.cuenta) ? (d.cliente || '') : '' }, { cuenta: QBC_CUENTA_CARTERA, debe: '', haber: cap, desc: desc, nombre: d.cliente || '' }] };
  }).filter(Boolean).sort(function(a, b){ return String(a.fecha).localeCompare(String(b.fecha)) || String(a.nro).localeCompare(String(b.nro)); });
}
// Los asientos de las transferencias a concesionarios del mes. movs = movimientos de Cuentas.
// concDe(mov) = nombre del concesionario de ese movimiento ('' si no se sabe). cuentaAnticipos = la cuenta puente.
function qbControlConcesionarios(movs, periodo, concDe, cuentaAnticipos){
  var puente = _qbcNorm(cuentaAnticipos || 'Anticipos en concesionarios');
  return (movs || []).filter(function(m){
    if(!m || m.eliminado || m.anulado || String(m.fecha || '').slice(0, 7) !== String(periodo || '')) return false;
    if(m.tipoOperacion === 'anticipo_concesionario') return true;
    // compra de moto pagada directo desde un banco (no con un anticipo que ya había salido)
    // No: la que se pagó con un anticipo (ese dinero ya salió el día del anticipo) ni la parte que es la inicial del
    // cliente que se quedó el concesionario (no la financia Pagasi: no es cartera).
    var o = _qbcNorm(m.cuentaOrigen);
    return m.tipoOperacion === 'compra_moto' && o !== puente && o.indexOf('inicial en concesionario') < 0 && /[a-z0-9]/.test(o);
  }).map(function(m){
    var monto = _qbcR2(Math.abs(m.monto)); if(!(monto > 0.004)) return null;
    var devol = m.tipoOperacion === 'anticipo_concesionario' && _qbcNorm(m.cuentaOrigen) === puente;   // devolución: el dinero vuelve al banco
    return _qbcAsientoConcesionario({ id: m.id, fecha: m.fecha, monto: monto, devolucion: devol,
      cuenta: devol ? m.cuentaDestino : m.cuentaOrigen, nombre: concDe && concDe(m) }, QBC_CUENTA_CARTERA);
  }).filter(Boolean).sort(function(a, b){ return String(a.fecha).localeCompare(String(b.fecha)) || String(a.nro).localeCompare(String(b.nro)); });
}

function _qbcAsientoConcesionario(datos, cartera){
  var {id, fecha, monto, devolucion, cuenta, nombre, referencia} = datos;
  var banco = qbcCuentaBanco(cuenta);
  nombre = String(nombre || '').toUpperCase().trim();
  var descBanco = (devolucion ? 'DEVOLUCION ' : 'ABONO ') + 'CARTERA DE FINANCIAMIENTO PAGASI';
  if(referencia) descBanco += ' REF. ' + referencia;
  var lCart = { cuenta: cartera, debe: devolucion ? '' : monto, haber: devolucion ? monto : '', desc: 'CARTERA DE FINANCIAMIENTO', nombre: nombre };
  var lBanco = { cuenta: banco.cuenta, debe: devolucion ? monto : '', haber: devolucion ? '' : monto, desc: descBanco, nombre: '' };
  return { tipo: 'concesionario', fecha: String(fecha || '').slice(0, 10), nro: 'CO-' + String(id || '').replace(/^MOV-(ANT-)?/, '').slice(-14),
    monto: monto, cuentaOk: banco.ok, nombre: nombre, devolucion: devolucion, lineas: devolucion ? [lBanco, lCart] : [lCart, lBanco] };
}

// El reporte toma solo los anticipos de cada sede dentro del corte, tal como aparecen en «Anticipos enviados».
function qbControlAnticiposReporte(datos){
  var asientos = [];
  datos.forEach(function(d){
    d.antP.forEach(function(a){
      var importe = Number(a.monto);
      var monto = _qbcR2(Math.abs(importe));
      var id = a.movimientoId || (a.id && 'MOV-ANT-' + a.id);
      var etiqueta = (d.c.nombre || d.c.id) + ' · ' + a.fecha + (a.ref ? ' · ref. ' + a.ref : '');
      if(!id || !Number.isFinite(importe) || !monto || a.anulado) throw new Error('Revisa el anticipo de ' + etiqueta + '.');
      var asiento = _qbcAsientoConcesionario({ id: id, fecha: a.fecha, monto: monto, devolucion: importe < 0,
        cuenta: a.cuenta || a.metodo, nombre: d.c.nombre, referencia: a.ref }, QBC_CUENTA_CARTERA_ANTICIPOS);
      if(!asiento.cuentaOk || !asiento.nombre || asiento.nro === 'CO-' || !_qbcDMY(asiento.fecha)){
        throw new Error('Revisa la cuenta, sede, fecha y número del anticipo de ' + etiqueta + '.');
      }
      asientos.push(asiento);
    });
  });
  if(qbControlNumerosInvalidos(asientos).length) throw new Error('Hay anticipos con el mismo número de asiento.');
  return asientos.sort(function(a, b){ return a.fecha.localeCompare(b.fecha) || a.nro.localeCompare(b.nro); });
}
// Las filas del archivo: la fecha solo en la primera línea de cada asiento, como en la plantilla
function qbControlFilas(asientos){
  var filas = [];
  (asientos || []).forEach(function(a){ a.lineas.forEach(function(l, i){ filas.push([i === 0 ? _qbcDMY(a.fecha) : '', a.nro, l.cuenta, l.debe, l.haber, l.desc, l.nombre, QBC_VAT, '', '', QBC_MONEDA]); }); });
  return filas;
}
function qbControlTotales(asientos){
  var t = { asientos: (asientos || []).length, debe: 0, haber: 0, amortizado: 0, aConcesionarios: 0, sinCuenta: 0, sinNombre: 0, sinNumero: 0 };
  (asientos || []).forEach(function(a){
    a.lineas.forEach(function(l){ t.debe = _qbcR2(t.debe + (+l.debe || 0)); t.haber = _qbcR2(t.haber + (+l.haber || 0)); });
    if(a.tipo === 'amortizacion') t.amortizado = _qbcR2(t.amortizado + a.monto); else t.aConcesionarios = _qbcR2(t.aConcesionarios + (a.devolucion ? -a.monto : a.monto));
    if(!a.cuentaOk) t.sinCuenta++; if(!a.nombre) t.sinNombre++; if(a.sinNumero) t.sinNumero++;
  });
  return t;
}

// ── Lo ya descargado (el contador, 3-dic-2026: "este cuadro se registra diariamente, ¿cómo controlo que el Excel no
// traiga de nuevo lo que ya registré?"). Cada descarga anota qué asientos se llevó (número y monto) en
// config/qb-control-AAAA-MM; "Solo lo nuevo" baja los que no están anotados. Un asiento ya bajado cuyo monto cambió
// se avisa aparte: ese se corrige a mano en QuickBooks.
var _qbcBajados = {};   // periodo → { amortizacion: {nro: monto}, concesionarios: {…} } | 'leyendo'
function _qbcLeerBajados(periodo){
  if(_qbcBajados[periodo] || typeof DB === 'undefined' || !DB.getControlQuickbooks) return;
  _qbcBajados[periodo] = 'leyendo';
  DB.getControlQuickbooks(periodo).then(function(a){
    _qbcBajados[periodo] = { amortizacion: a.amortizacion || {}, concesionarios: a.concesionarios || {} };
    if(typeof _qbRepintarTodo === 'function') _qbRepintarTodo();
  }).catch(function(){ delete _qbcBajados[periodo]; });
}
function _qbcYa(periodo, cual){ var b = _qbcBajados[periodo]; return (b && b !== 'leyendo') ? b[cual] : null; }
function qbControlNuevos(asientos, ya){ return (asientos || []).filter(function(a){ return !ya || ya[a.nro] == null; }); }
function qbControlCambiados(asientos, ya){ return (asientos || []).filter(function(a){ return ya && ya[a.nro] != null && Math.abs((+ya[a.nro] || 0) - a.monto) > 0.004; }); }

// Se revisa una vez por asiento, no una vez por línea (Debe y Haber comparten número).
function qbControlNumerosInvalidos(asientos){
  var vistos = new Set(), problemas = new Set();
  (asientos || []).forEach(function(a){
    var numero = String(a.nro || '').trim().toUpperCase();
    if(!numero || vistos.has(numero)) problemas.add(numero || '(sin número)');
    vistos.add(numero);
  });
  return Array.from(problemas);
}

// La vista puede tener un historial en caché. La selección definitiva y su registro
// se hacen juntos en el servidor, antes de crear el archivo y sin cambiar su numeración.
function qbControlReservarTransferencias(firestore, periodo, asientos){
  var ref = firestore.collection('config').doc('qb-control-' + periodo);
  return firestore.runTransaction(function(tx){
    return tx.get(ref).then(function(snap){
      var historial = (snap.exists ? snap.data() : {}) || {};
      var ya = historial.concesionarios || {};
      var as = qbControlNuevos(asientos, ya), t = qbControlTotales(as);
      if(qbControlNumerosInvalidos(asientos).length) throw new Error('Hay números de asiento repetidos o vacíos');
      if(Math.abs(t.debe - t.haber) >= 0.005) throw new Error('El debe y el haber no cuadran');
      var nuevos = Object.fromEntries(as.map(function(a){ return [a.nro, a.monto]; }));
      if(as.length) tx.set(ref, {concesionarios: nuevos}, {merge: true});
      return {asientos: as, historial: Object.assign({}, ya, nuevos)};
    });
  });
}

// ── Pantalla: debajo de Exportar a QuickBooks ──
function qbControlActivo(){ return typeof qbSinCapitalActivo === 'function' && qbSinCapitalActivo(); }
function _qbcConcDe(m){
  var id = m.concesionarioId || '', c = null;
  if(!id && m.tipoOperacion === 'anticipo_concesionario'){ var t = /^(?:Devolución de anticipo · |Anticipo a )(.+)$/.exec(String(m.concepto || '')); if(t) return t[1]; }
  if(!id){   // compra directa: la moto del gasto que hizo este movimiento
    var eg = ((typeof S !== 'undefined' && S.egresos) || []).find(function(e){ return e && e.origenAuto === 'compra_moto' && !e.eliminado && e.fecha === m.fecha && _qbcR2(e.monto) === _qbcR2(m.monto) && String(m.concepto || '').indexOf(String(e.concepto || '\u0000')) > -1; });
    var mo = eg && ((typeof S !== 'undefined' && S.motos) || []).find(function(x){ return String(x.id) === String(eg.motoIdRef); });
    if(mo){ id = mo.concesionarioId || ''; if(!id && mo.concesionario) return mo.concesionario; }
  }
  if(id && typeof _concGetById === 'function') c = _concGetById(id);
  return (c && c.nombre) || '';
}
function _qbcDatos(D){
  D = D || (typeof _qbCalcular === 'function' ? _qbCalcular() : null); if(!D) return null;
  var porId = {}; ((typeof S !== 'undefined' && S.pagos) || []).forEach(function(p){ porId[String(p.id)] = p; });
  var credPorId = {}; ((typeof S !== 'undefined' && S.creds) || []).forEach(function(c){ credPorId[String(c.id)] = c; });
  var am = qbControlAmortizacion(D.facturas.porCuota ? D.facturas.cobros : D.facturas.docs.concat(D.facturas.contado), function(id){ var p = porId[String(id)] || {}; return p.metodo || p.cuenta || ''; }, function(d){ return typeof qbEsTrujillo === 'function' && qbEsTrujillo(credPorId[String(d.cred)]); });
  var co = qbControlConcesionarios((typeof S !== 'undefined' && S.movimientos) || [], D.st.periodo, _qbcConcDe, (typeof CUENTA_ANTICIPOS !== 'undefined') ? CUENTA_ANTICIPOS : '');
  var todos = am.concat(co);
  return { periodo: D.st.periodo, asientos: todos, amortizacion: am, concesionarios: co, tot: qbControlTotales(todos), filas: qbControlFilas(todos) };
}
function qbControlHtml(D){
  if(!qbControlActivo()) return '';
  var X = _qbcDatos(D); if(!X) return '';
  var t = X.tot, f = (typeof fmt === 'function') ? fmt : function(n){ return n; }, esc = (typeof _lbEsc === 'function') ? _lbEsc : function(x){ return String(x); };
  var td = 'padding:5px 8px;border:1px solid var(--rim2)', th = 'padding:7px 8px;border:1px solid var(--rim);background:var(--gs);font-size:10px;text-align:left';
  var avisos = [];
  if(t.sinNumero) avisos.push(t.sinNumero + ' cobro(s) todavía sin N° de factura: su asiento sale con el número del cobro. Numéralos antes de bajar el archivo.');
  if(t.sinCuenta) avisos.push(t.sinCuenta + ' asiento(s) con una cuenta de banco que no está en la plantilla del contador: salen con el nombre de la cuenta del sistema.');
  if(t.sinNombre) avisos.push(t.sinNombre + ' asiento(s) sin nombre de cliente o de concesionario.');
  var invalidos = qbControlNumerosInvalidos(X.asientos);
  if(invalidos.length) avisos.push('Números de asiento repetidos o vacíos: ' + invalidos.slice(0, 8).join(', ') + '. Revisa antes de exportar.');
  _qbcLeerBajados(X.periodo);
  var yaA = _qbcYa(X.periodo, 'amortizacion'), yaC = _qbcYa(X.periodo, 'concesionarios');
  var nA = yaA ? qbControlNuevos(X.amortizacion, yaA).length : null, nC = yaC ? qbControlNuevos(X.concesionarios, yaC).length : null;
  var camb = qbControlCambiados(X.amortizacion, yaA).concat(qbControlCambiados(X.concesionarios, yaC));
  if(camb.length) avisos.push(camb.length + ' asiento(s) ya descargado(s) cambiaron de monto después: corrígelos a mano en QuickBooks → ' + camb.slice(0, 15).map(function(a){ return a.nro + ' (ahora ' + f(a.monto) + ')'; }).join(', ') + (camb.length > 15 ? '…' : ''));
  var bajado = function(ya, n, total){ return ya ? (total - n) + ' ya descargado(s) · ' + n + ' nuevo(s)' : '…'; };
  var ver = X.filas.slice(0, 60);
  return '<div class="card" style="margin-bottom:14px" data-noi18n><div class="ch" style="flex-wrap:wrap;gap:10px"><div><div class="ct">07 · Control de financiamiento</div>'
    + '<div class="cs">Asientos de diario de ' + esc(typeof _lbPeriodoVE === 'function' ? _lbPeriodoVE(X.periodo) : X.periodo) + ': el capital que amortiza cada cobro (ya no va en la factura) y las transferencias a los concesionarios · USD</div></div>'
    + '<div style="display:flex;gap:6px;margin-left:auto;flex-wrap:wrap"><button class="btn btn-p btn-sm" onclick="qbControlDescargar(\'amortizacion\',true)" title="Solo los asientos que todavía no se han descargado">⬇ Amortización · solo lo nuevo' + (nA != null ? ' (' + nA + ')' : '') + '</button><button class="btn btn-g btn-sm" onclick="qbControlDescargar(\'amortizacion\')">Todo el mes</button>'
    + '<button class="btn btn-p btn-sm" onclick="qbControlDescargar(\'concesionarios\',true)" title="Solo los asientos que todavía no se han descargado">⬇ Concesionarios · solo lo nuevo' + (nC != null ? ' (' + nC + ')' : '') + '</button><button class="btn btn-g btn-sm" onclick="qbControlDescargar(\'concesionarios\')">Todo el mes</button></div></div>'
    + '<div style="display:grid;grid-template-columns:auto 1fr;gap:2px 14px;font-size:12px;margin:2px 0 10px;padding:10px 12px;background:var(--gs);border-radius:9px">'
    + '<span style="color:var(--ink3)">Capital amortizado por los cobros</span><b>' + f(t.amortizado) + ' · ' + X.amortizacion.length + ' asiento(s)</b>'
    + '<span style="color:var(--ink3)">Transferido a concesionarios (neto)</span><b>' + f(t.aConcesionarios) + ' · ' + X.concesionarios.length + ' asiento(s)</b>'
    + '<span style="color:var(--ink3)">Descargas de este mes</span><b>Amortización: ' + bajado(yaA, nA, X.amortizacion.length) + ' · Concesionarios: ' + bajado(yaC, nC, X.concesionarios.length) + '</b>'
    + ((nA || nC) ? '<span></span><span style="font-size:11px"><a href="javascript:void(0)" onclick="qbControlMarcar()">Ya registré en QuickBooks todo lo que hay hasta ahora: marcarlo como descargado, sin bajar archivo</a></span>' : '')
    + '<span style="color:var(--ink3)">Debe = Haber</span><b style="color:' + (Math.abs(t.debe - t.haber) < 0.005 ? 'var(--green)' : 'var(--red)') + '">' + f(t.debe) + ' = ' + f(t.haber) + (Math.abs(t.debe - t.haber) < 0.005 ? ' · CUADRA' : ' · REVISAR') + '</b></div>'
    + (avisos.length ? '<div style="font-size:11.5px;color:var(--amber);font-weight:700;margin-bottom:8px;line-height:1.5">' + avisos.map(esc).join('<br>') + '</div>' : '')
    + (ver.length ? '<div style="overflow:auto;max-height:360px"><table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr>' + QBC_ENC.slice(0, 7).map(function(h){ return '<th style="' + th + '">' + esc(h.trim()) + '</th>'; }).join('') + '</tr></thead><tbody>'
      + ver.map(function(r){ return '<tr' + (r[0] ? ' style="border-top:2px solid var(--rim)"' : '') + '>' + r.slice(0, 7).map(function(c, i){ return '<td style="' + td + ((i === 3 || i === 4) ? ';text-align:right' : '') + '">' + esc((i === 3 || i === 4) && c !== '' ? f(c) : c) + '</td>'; }).join('') + '</tr>'; }).join('')
      + '</tbody></table></div>' + (X.filas.length > ver.length ? '<div style="font-size:11px;color:var(--ink3);margin-top:6px">Se muestran las primeras ' + ver.length + ' de ' + X.filas.length + ' líneas. El archivo las trae todas.</div>' : '')
      : '<div style="font-size:12px;color:var(--ink3)">No hay asientos en este mes.</div>')
    + '</div>';
}
function qbControlDescargar(cual, soloNuevo){
  cual = cual === 'concesionarios' ? 'concesionarios' : 'amortizacion';
  var X = _qbcDatos(); if(!X){ toast('No se pudo calcular', 'error'); return; }
  if(cual === 'concesionarios' && soloNuevo) return _qbcDescargarTransferenciasNuevas(X);
  var ya = _qbcYa(X.periodo, cual), nombre = cual === 'concesionarios' ? 'transferencias a concesionarios' : 'amortizaciones de clientes';
  if(!ya){ toast('Todavía se está leyendo qué se descargó antes. Intenta en un momento.', 'error'); _qbcLeerBajados(X.periodo); return; }
  var as = soloNuevo ? qbControlNuevos(X[cual], ya) : X[cual], t = qbControlTotales(as);
  if(!as.length){ toast(soloNuevo ? 'No hay ' + nombre + ' nuevas desde la última descarga' : 'No hay ' + nombre + ' en este mes', soloNuevo ? 'success' : 'error'); return; }
  if(qbControlNumerosInvalidos(as).length){ toast('Hay números de asiento repetidos o vacíos: no se baja el archivo', 'error'); return; }
  if(Math.abs(t.debe - t.haber) >= 0.005){ toast('El debe y el haber no cuadran: no se baja el archivo', 'error'); return; }
  var repetidos = as.length - qbControlNuevos(as, ya).length;
  if(!soloNuevo && cual === 'concesionarios' && !confirm('«Todo el mes» incluye asientos que podrían estar contabilizados en QuickBooks. Úsalo para conciliación. No importes el archivo completo sin verificar qué asientos faltan.\n\n¿Bajar todo el mes para revisar?')) return;
  if(!soloNuevo && cual !== 'concesionarios' && repetidos && !confirm('«Todo el mes» trae ' + repetidos + ' asiento(s) que ya se descargaron antes: si los importas de nuevo en QuickBooks quedan duplicados.\n\nPara lo de hoy usa «solo lo nuevo».\n\n¿Bajar todo el mes de todas formas?')) return;
  if(t.sinNumero && !confirm(t.sinNumero + ' cobro(s) de este mes todavía no tienen N° de factura: su asiento saldría con el número del cobro.\n\n¿Bajar el archivo de todas formas?')) return;
  _qbcExportarArchivo(X.periodo, cual, soloNuevo, as);
  if(cual === 'concesionarios') return; // El archivo de conciliación no consume el lote «solo lo nuevo».
  // Se anota lo que se llevó (los que ya estaban conservan su monto anotado: así se sigue viendo si cambiaron)
  var nuevos = {}; as.forEach(function(a){ if(ya[a.nro] == null){ nuevos[a.nro] = a.monto; ya[a.nro] = a.monto; } });
  if(Object.keys(nuevos).length && typeof DB !== 'undefined' && DB.guardarControlQuickbooks){
    var datos = {}; datos[cual] = nuevos;
    DB.guardarControlQuickbooks(X.periodo, datos).then(function(){ if(typeof _qbRepintarTodo === 'function') _qbRepintarTodo(); })
      .catch(function(e){ toast('El archivo se bajó, pero no se pudo anotar la descarga: ' + (e && e.message), 'error'); });
  }
}

var _qbcReservandoTransferencias = new Set();
async function _qbcDescargarTransferenciasNuevas(X){
  if(_qbcReservandoTransferencias.has(X.periodo)) return;
  if(typeof DB === 'undefined' || !DB.reservarTransferenciasQuickbooks){ toast('No se pudo verificar el historial en el servidor. No se descargó el archivo.', 'error'); return; }
  _qbcReservandoTransferencias.add(X.periodo);
  try {
    var lote = await DB.reservarTransferenciasQuickbooks(X.periodo, X.concesionarios);
    var previo = _qbcBajados[X.periodo];
    if(previo && previo !== 'leyendo') previo.concesionarios = lote.historial;
    if(!lote.asientos.length){ toast('No hay transferencias a concesionarios nuevas desde la última descarga', 'success'); return; }
    _qbcExportarArchivo(X.periodo, 'concesionarios', true, lote.asientos);
  } catch(e){
    toast('No se pudo preparar la descarga de transferencias: ' + (e && e.message || 'error desconocido'), 'error');
  } finally {
    _qbcReservandoTransferencias.delete(X.periodo);
    if(typeof _qbRepintarTodo === 'function') _qbRepintarTodo();
  }
}

function _qbcExportarArchivo(periodo, cual, soloNuevo, as){
  var t = qbControlTotales(as);
  var hoy = new Date(), sello = soloNuevo ? ' nuevo ' + hoy.getFullYear() + '-' + ('0' + (hoy.getMonth() + 1)).slice(-2) + '-' + ('0' + hoy.getDate()).slice(-2) + ' ' + ('0' + hoy.getHours()).slice(-2) + ('0' + hoy.getMinutes()).slice(-2) : '';
  qbControlDescargarCsv(QBC_ARCHIVOS[cual] + ' ' + periodo + sello, as);
  if(typeof logActividad === 'function') logActividad('quickbooks_control_financiamiento', 'reportes', periodo + ' ' + cual + (soloNuevo ? ' (solo lo nuevo)' : ''), { asientos: t.asientos, debe: t.debe });
}

function qbControlDescargarCsv(base, as){
  var filas = qbControlFilas(as).map(function(r){ return r.map(function(c, i){ return ((i === 3 || i === 4) && c !== '') ? (+c).toFixed(2) : c; }); });
  // Máximo 1.000 líneas por archivo (el contador, 4-dic-2026); un asiento nunca queda partido entre dos archivos
  var partes = (typeof qbPartes === 'function') ? qbPartes(filas, function(r){ return r[1]; }) : [filas];
  partes.forEach(function(fp, i){ setTimeout(function(){ _qbDescargar((partes.length > 1 ? base + '. Parte ' + (i + 1) : base) + '.csv', qbWin1252(qbCsvTexto(QBC_ENC, fp)), 'text/csv'); }, i * 500); });
  if(partes.length > 1) toast('Son ' + filas.length + ' líneas: salen en ' + partes.length + ' archivos de máximo 1.000', 'success');
}

// Para arrancar: lo que ya se registró en QuickBooks antes de existir este control se marca sin bajar nada
function qbControlMarcar(){
  var X = _qbcDatos(); if(!X) return;
  var yaA = _qbcYa(X.periodo, 'amortizacion'), yaC = _qbcYa(X.periodo, 'concesionarios'); if(!yaA || !yaC){ toast('Todavía se está leyendo. Intenta en un momento.', 'error'); return; }
  var a = qbControlNuevos(X.amortizacion, yaA), c = qbControlNuevos(X.concesionarios, yaC);
  if(!a.length && !c.length){ toast('No hay nada nuevo que marcar', 'success'); return; }
  if(!confirm('Se marcan como ya registrados en QuickBooks, sin bajar archivo:\n\n· ' + a.length + ' asiento(s) de amortización de clientes\n· ' + c.length + ' de transferencias a concesionarios\n\nRevisa que sean los mismos que ya importaste. Desde ahora «solo lo nuevo» traerá lo que se registre después.\n\n¿Marcar?')) return;
  var datos = { amortizacion: {}, concesionarios: {} };
  a.forEach(function(x){ datos.amortizacion[x.nro] = x.monto; yaA[x.nro] = x.monto; }); c.forEach(function(x){ datos.concesionarios[x.nro] = x.monto; yaC[x.nro] = x.monto; });
  DB.guardarControlQuickbooks(X.periodo, datos).then(function(){
    if(typeof logActividad === 'function') logActividad('quickbooks_control_marcado', 'reportes', X.periodo, { amortizacion: a.length, concesionarios: c.length });
    toast('Marcado', 'success'); if(typeof _qbRepintarTodo === 'function') _qbRepintarTodo();
  }).catch(function(e){ toast('No se pudo marcar: ' + (e && e.message), 'error'); });
}

if(typeof module !== 'undefined' && module.exports) module.exports = { qbControlAmortizacion: qbControlAmortizacion, qbControlConcesionarios: qbControlConcesionarios, qbControlAnticiposReporte: qbControlAnticiposReporte, qbControlFilas: qbControlFilas, qbControlTotales: qbControlTotales, qbcCuentaBanco: qbcCuentaBanco, QBC_ENC: QBC_ENC, QBC_ARCHIVOS: QBC_ARCHIVOS, QBC_CUENTA_CARTERA: QBC_CUENTA_CARTERA, qbControlNuevos: qbControlNuevos, qbControlCambiados: qbControlCambiados, qbControlNumerosInvalidos: qbControlNumerosInvalidos, qbControlReservarTransferencias: qbControlReservarTransferencias };
