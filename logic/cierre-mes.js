// Cierre de mes de compras (el contador Jesús Galarraga y Adam, 1-dic-2026).
//
// El problema: una factura de proveedor con fecha 26-nov, registrada el 1-dic, salía en el Libro de Compras y en el
// archivo 06 de DICIEMBRE, porque el mes lo decidía la fecha del gasto y no la de la factura. El contador:
//  · "El registro por defecto es el mismo el de la factura hasta que se cierre el mes; una vez cerrado, las facturas
//     registradas tarde deberán ser las primeras, por orden cronológico, del libro de compras del mes siguiente."
//  · "Cierra el contador o el administrador del sistema, y se podría abrir únicamente para efectos de cierres anuales."
//  · El IVA se declara dentro de los 15 días siguientes al cierre: en ese lapso lo rezagado todavía entra en su mes.
//
// Cómo queda:
//  · Mes ABIERTO: la factura va al mes de SU fecha (la del documento), aunque se registre después.
//  · Mes CERRADO: lo que ya estaba registrado se queda donde estaba; lo que se registre DESPUÉS del cierre va al primer
//    mes abierto que siga, marcado como "tarde" y de primero en el libro.
//  · Rige desde CIERRE_DESDE. Todo gasto anterior a ese mes queda exactamente como estaba (por la fecha del gasto):
//    los libros ya declarados no se mueven.
//  · No toca ningún monto, cuenta, crédito ni pago: solo en qué mes aparece cada factura de proveedor.
//  · Ventas: cerrar el mes NO impide registrar ni corregir cobros (eso cambiaría el trabajo de cobranza y la mora);
//    el 03 y el 04 ya listan los cobros registrados o editados después de terminado el mes.
// Los cierres se guardan en config/cierres: { meses: { 'AAAA-MM': { en, por } } }.

var CIERRE_DESDE = { '18': '2026-11', '26': '2026-11' };

function _cmMes(iso){ var m = /^(\d{4})-(\d{2})/.exec(String(iso || '')); return m ? m[1] + '-' + m[2] : ''; }
function _cmSiguiente(p){ var m = /^(\d{4})-(\d{2})$/.exec(String(p || '')); if(!m) return ''; var y = +m[1], n = +m[2] + 1; if(n > 12){ n = 1; y++; } return y + '-' + (n < 10 ? '0' : '') + n; }
var _CM_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function _cmNombre(p){ var m = /^(\d{4})-(\d{2})$/.exec(String(p || '')); return m ? _CM_MESES[+m[2] - 1] + ' de ' + m[1] : String(p || ''); }
function cierreEstaCerrado(cierre, periodo){ var x = cierre && cierre.meses && cierre.meses[periodo]; return !!(x && x.en); }

// En qué mes del Libro de Compras (y del 06) va un documento de compra. Función pura.
//  g = documento de lbComprasDocumentos ({ fecha: la del gasto, fiscal: { fecha: la de la factura }, egresos: [{ creadoEn }] })
//  cierre = { desde: 'AAAA-MM', meses: { 'AAAA-MM': { en: ISO } } } o null (sin cierre de mes: el mes del gasto, como siempre)
// Devuelve { periodo, tarde }.
function cierrePeriodoCompra(g, cierre){
  g = g || {};
  var G = _cmMes(g.fecha), f = g.fiscal || {}, M = _cmMes(f.fecha || g.fecha) || G;
  if(!cierre || !cierre.desde || !G || G < cierre.desde) return { periodo: G, tarde: false };
  var e0 = (g.egresos || [])[0] || {}, reg = String(e0.creadoEn || g.fecha || '');
  // cerrado PARA este documento: el mes está cerrado y el documento se registró después del cierre
  var cerrado = function(m){ var x = cierre.meses && cierre.meses[m]; return !!(x && x.en) && !(reg && reg <= x.en); };
  if(M >= cierre.desde && !cerrado(M)) return { periodo: M, tarde: false };
  var P = M < cierre.desde ? cierre.desde : _cmSiguiente(M);
  for(var i = 0; i < 60 && P; i++){ if(!cerrado(P)) return { periodo: P, tarde: true }; P = _cmSiguiente(P); }
  return { periodo: G, tarde: false };
}

// ── Lo que hay guardado ──
var _cm = { meses: null, leyendo: false, error: false, intento: 0 };
function cierreDesde(){ try { var m = typeof _marcaEmpresa === 'function' ? _marcaEmpresa() : null; return (m && CIERRE_DESDE[m.marca]) || ''; } catch(e){ return ''; } }
function _cmCargar(){
  if(_cm.meses || _cm.leyendo || typeof DB === 'undefined' || !DB.getCierresCompras) return;
  if(_cm.error && Date.now() - _cm.intento < 60000) return;   // si falló, no se reintenta en cada repintado: una vez por minuto
  _cm.leyendo = true; _cm.intento = Date.now();
  DB.getCierresCompras().then(function(meses){ _cm.meses = meses; _cm.error = false; })
    .catch(function(e){ _cm.error = true; console.warn('[Cierre de mes] No se pudo leer:', e && e.message); })
    .then(function(){ _cm.leyendo = false; if(_cm.meses && Object.keys(_cm.meses).length) _cmRepintar(); else _cmRepintarBarras(); });
}
// El cierre vigente, o null si esta compañía no lo usa
function cierreMesActual(){
  var d = cierreDesde(); if(!d) return null;
  _cmCargar();
  return { desde: d, meses: _cm.meses || {} };
}
function _cmRepintar(){ try { if(typeof S !== 'undefined' && S.page === 'reportes' && typeof nav === 'function') nav('reportes'); } catch(e){} }
function _cmRepintarBarras(){ try { [].forEach.call(document.querySelectorAll('[data-cm-barra]'), function(el){ el.outerHTML = cierreBarraHtml(el.getAttribute('data-cm-barra')); }); } catch(e){} }
function cierrePuede(){ return (typeof isAdminUser === 'function' && isAdminUser()) || (typeof hasModuleAccess === 'function' && (hasModuleAccess('conta') || hasModuleAccess('config'))); }
function _cmEsc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function _cmFecha(iso){ var d = new Date(iso); if(isNaN(d)) return ''; var z = function(n){ return (n < 10 ? '0' : '') + n; }; return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear(); }
function _cmHoyMes(){ var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1); }

// La franja que se ve arriba del Libro de Compras y de los archivos 03, 04 y 06
function cierreBarraHtml(periodo){
  var desde = cierreDesde(); if(!desde || !/^\d{4}-\d{2}$/.test(String(periodo || ''))) return '';
  var c = cierreMesActual(), x = c.meses[periodo], cerrado = !!(x && x.en), puede = cierrePuede(), admin = typeof isAdminUser === 'function' && isAdminUser();
  var caja = function(badge, texto, boton){ return '<div data-cm-barra="' + periodo + '" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding:9px 12px;border:1px solid var(--rim);border-radius:10px;background:var(--gs);font-size:11.5px;line-height:1.45">' + badge + '<span style="flex:1;min-width:220px">' + texto + '</span>' + (boton || '') + '</div>'; };
  if(_cm.meses === null) return caja('<span class="bdg b-b">Cierre de mes</span>', _cm.error ? 'No se pudo leer el estado del cierre. Recarga la página.' : 'Cargando…');
  if(periodo < desde) return caja('<span class="bdg b-b">Cierre de mes</span>', 'El cierre de mes rige desde ' + _cmNombre(desde) + '. ' + _cmNombre(periodo).replace(/^./, function(l){ return l.toUpperCase(); }) + ' queda como estaba: cada factura de proveedor en el mes de su gasto.');
  if(cerrado) return caja('<span class="bdg b-r">Mes cerrado</span>', '<b>' + _cmEsc(_cmNombre(periodo)) + '</b> se cerró el ' + _cmFecha(x.en) + (x.por ? ' (' + _cmEsc(x.por) + ')' : '') + '. Una factura de proveedor de este mes que se registre ahora va de primera en el mes siguiente.',
    admin ? '<button class="btn btn-g btn-sm" onclick="cierreReabrir(\'' + periodo + '\')">Reabrir</button>' : '');
  var actual = periodo >= _cmHoyMes();
  return caja('<span class="bdg b-g">Mes abierto</span>', '<b>' + _cmEsc(_cmNombre(periodo)) + '</b> está abierto: una factura de proveedor con fecha de este mes entra aquí aunque se registre después.' + (actual ? ' Se puede cerrar cuando el mes termine.' : ''),
    (puede && !actual) ? '<button class="btn btn-p btn-sm" onclick="cierreCerrar(\'' + periodo + '\')">Cerrar el mes</button>' : '');
}
function _cmGuardar(periodo, dato, accion){
  var meses = {}; meses[periodo] = dato;
  return DB.guardarCierresCompras(meses).then(function(){
    _cm.meses = Object.assign({}, _cm.meses || {}); _cm.meses[periodo] = dato;
    if(typeof logActividad === 'function') logActividad(accion, 'reportes', periodo, dato);
    _cmRepintar();
  });
}
function cierreCerrar(periodo){
  if(!cierrePuede()){ toast('Solo el contador o un administrador cierran el mes', 'error'); return; }
  var desde = cierreDesde();
  if(!desde || periodo < desde || periodo >= _cmHoyMes()){ toast('Ese mes no se puede cerrar todavía', 'error'); return; }
  if(_cm.meses === null){ toast('Todavía se está leyendo el estado del cierre', 'error'); return; }
  if(cierreEstaCerrado({ meses: _cm.meses }, periodo)){ toast('Ese mes ya está cerrado', 'error'); return; }
  if(!confirm('Cerrar ' + _cmNombre(periodo) + '.\n\nLas facturas de proveedor ya registradas se quedan en su mes. Las de ' + _cmNombre(periodo) + ' que se registren después de hoy irán de primeras en el mes siguiente.\n\nHazlo después de declarar el IVA de ese mes. Solo un administrador puede reabrirlo.\n\n¿Cerrar el mes?')) return;
  _cmGuardar(periodo, { en: new Date().toISOString(), por: (typeof S !== 'undefined' && S.currentUser && (S.currentUser.nombre || S.currentUser.email)) || '' }, 'mes_cerrado')
    .then(function(){ toast(_cmNombre(periodo) + ' quedó cerrado', 'success'); })
    .catch(function(e){ toast('No se pudo cerrar: ' + (e && e.message), 'error'); });
}
function cierreReabrir(periodo){
  if(!(typeof isAdminUser === 'function' && isAdminUser())){ toast('Solo un administrador reabre un mes', 'error'); return; }
  if(!confirm('Reabrir ' + _cmNombre(periodo) + '.\n\nEl contador pidió reabrir solo para cierres anuales. Al reabrir, las facturas de proveedor con fecha de ese mes que se habían pasado al mes siguiente VUELVEN a ' + _cmNombre(periodo) + ': si ese mes ya se declaró o se importó a QuickBooks, revísalo.\n\n¿Reabrir?')) return;
  _cmGuardar(periodo, { en: '', reabiertoEn: new Date().toISOString(), reabiertoPor: (typeof S !== 'undefined' && S.currentUser && (S.currentUser.nombre || S.currentUser.email)) || '' }, 'mes_reabierto')
    .then(function(){ toast(_cmNombre(periodo) + ' quedó abierto', 'success'); })
    .catch(function(e){ toast('No se pudo reabrir: ' + (e && e.message), 'error'); });
}

if(typeof module !== 'undefined' && module.exports) module.exports = { cierrePeriodoCompra: cierrePeriodoCompra, cierreEstaCerrado: cierreEstaCerrado, _cmSiguiente: _cmSiguiente, _cmNombre: _cmNombre, CIERRE_DESDE: CIERRE_DESDE };
