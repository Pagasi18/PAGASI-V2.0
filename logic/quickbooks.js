// Exportar a QuickBooks (Adam, 23-oct-2026: "Tenemos un nuevo contador… nosotros también vamos a trabajar con
// QuickBooks… una nueva pestaña en finanzas… estudies profundamente estas Excel… dupliques esto… que se pueda
// imprimir igual que todo. En Excel, en PDF… para que le entre a QuickBooks… no hacer cálculos nuevos, sino
// agarrar lo que ya tenemos").
// Las plantillas de importación del contador, llenas con los datos del sistema:
//  01 Ficha de Clientes (.xlsx)              los clientes con crédito y lo que deben a la fecha de corte (motor contable)
//  02 Servicios (.xlsx)                      el catálogo del contador, con lo que se factura de verdad
//  03 Factura a clientes · Crédito (.csv)    una factura por cada abono: los cobros que no pagan una cuota completa
//                                            ellos solos (convenios, mora: varios pagos a una cuota)
//  04 Factura a clientes · Contado (.csv)    un recibo de venta por cada cobro que paga cuotas completas de una sola
//                                            vez, con la cuenta donde entró el dinero (el contador, 29-oct-2026: así
//                                            el cobro y la forma de pago quedan en un solo movimiento en QuickBooks)
//  05 Ficha de Proveedores (.xlsx)           los proveedores de los gastos (los del Libro de Compras)
//  06 Factura de Proveedor QB (.csv)         las facturas de proveedor del mes (las del Libro de Compras)
// Los CSV salen como los del contador: separados por ';', en Windows-1252 y con fin de línea CRLF.
// QuickBooks enlaza las facturas con el cliente y el proveedor por el NOMBRE: el mismo texto tiene que salir igual
// en los 6 archivos y en todos los meses (ver _qbNombresQB).
// Nada se guarda: la pestaña solo lee y exporta.

var QB_IVA_GENERAL = '16.0% S (16%)', QB_SIN_IVA = 'No VAT (0%)';
var QB_TERMINOS = 'Net 15', QB_DIAS_TERMINOS = 15;   // los términos de las dos plantillas de factura
var QB_MONEDA = 'USD';                               // créditos, pagos y gastos están en dólares
var QB_PAIS = 'Venezuela';

// El catálogo del contador: las 47 filas de su "01.Crear Servicios.xlsx" del 10-nov-2026 (QB_PLAN_SERVICIOS, en
// logic/categorias-egreso.js). Ya trae la regla de Adam del 23-sep: INTERESES DE FINANCIAMIENTO sin IVA e INGRESOS POR
// PAGASI PROTEC con el 16 %. Las facturas (03) y los recibos (04) usan exactamente esos nombres. Lo que no está en su catálogo y el sistema
// necesita (solo si aparece): OTROS SERVICIOS (PAGASI 18, contratos hasta el CRED-498) e IGTF PERCIBIDO.
// fila = las 19 columnas del 02; linea = la descripción en la factura; la tasa sale del código de IVA de ventas.
function _qbFilaPlan(nombre){ var r = (typeof QB_PLAN_SERVICIOS !== 'undefined' ? QB_PLAN_SERVICIOS : []).find(function(x){ return x[0] === nombre; }); return r ? r.slice() : [nombre, 'Income', 'Non-Inventory', '', nombre, '', '', '', '', '', '', '', '', QB_SIN_IVA, '', '', '', '', '']; }
function _qbTasaDe(codigo){ var m = /^([0-9.]+)%/.exec(String(codigo || '')); return m ? Math.round(parseFloat(m[1])) / 100 : 0; }
var QB_SERVICIOS = [
  { k: 'cartera', fila: _qbFilaPlan('CARTERA DE FINANCIAMIENTO'), linea: 'AMORTIZACION DE FINANCIAMIENTO' },
  { k: 'intereses', fila: _qbFilaPlan('INTERESES DE FINANCIAMIENTO'), linea: 'INTERESES POR FINANCIAMIENTO' },
  { k: 'mora', fila: _qbFilaPlan('COMISION POR MOROSIDAD'), linea: 'INGRESOS POR PAGO MOROSO' },
  { k: 'protect', fila: _qbFilaPlan('INGRESOS POR PAGASI PROTEC'), linea: 'INGRESOS POR PAGASI PROTEC' },
  { k: 'servicios', linea: 'OTROS SERVICIOS DEL CONTRATO', nuevo: true, soloSiHay: 'servicios',
    cambio: 'No está en el catálogo del contador. Solo PAGASI 18: en los contratos hasta el CRED-498 lo cobrado por encima de la moto es "otros servicios", sin IVA (como en Dashboard Finanzas).',
    fila: ['OTROS SERVICIOS', 'Income', 'Non-Inventory', '', 'OTROS SERVICIOS DEL CONTRATO (HASTA EL CRED-498)', '', '4201001 INGRESOS POR MORA EN FINANCIAMIENTO', '', '', '', '', '', '', QB_SIN_IVA, '', '', '', '', ''] },
  { k: 'igtf', linea: 'IGTF PERCIBIDO', nuevo: true, soloSiHay: 'igtf',
    cambio: 'No está en el catálogo del contador. El IGTF (3 %) que llevan algunas facturas fiscales no es ingreso: va en su línea, a la cuenta 2106008 de su plan.',
    fila: ['IGTF PERCIBIDO', 'Service', 'Non-Inventory', '', 'IGTF PERCIBIDO EN COBROS EN DIVISAS', '', '2106008 CUENTAS POR PAGAR IGTF PERCIBIDO POR ENTERAR', '', '', '', '', '', '', QB_SIN_IVA, '', '', '', '', ''] }
];
QB_SERVICIOS.forEach(function(s){ s.tasa = _qbTasaDe(s.fila[13]); });
// Qué parte de cada cobro va a qué servicio (las partes salen de qbPartirPago; el IGTF, de la factura fiscal)
var QB_PARTES = [['amortizacion', 'cartera'], ['intereses', 'intereses'], ['protect', 'protect'], ['servicios', 'servicios'], ['igtf', 'igtf']];
// La cuenta de cada gasto en QuickBooks (*Account del 06) sale de la categoría (logic/categorias-egreso.js, la columna
// "Cuenta de gastos" del contador). Una categoría sin cuenta va con su nombre y el 06 lo avisa.
function _qbCuentaGasto(categoria){
  var c = (typeof egresoCuentaQB === 'function') ? egresoCuentaQB(categoria) : '';
  if(c) return { cuenta: c, ok: true };
  var n = (typeof egresoCategoriaNombre === 'function') ? egresoCategoriaNombre(categoria) : String(categoria || '');
  return { cuenta: _qbTxt(n).toUpperCase() || 'OTROS', ok: false };
}
// Código de IVA de cada alícuota de compra. El 16 % y el 0 % son los del 02 del contador; 8 % y 31 % siguen el mismo
// formato y están por confirmar (la factura sale marcada).
var QB_CODIGO_COMPRA = { '0.16': QB_IVA_GENERAL, '0.08': '8.0% R (8%)', '0.31': '31.0% (31%)' };

var QB_ARCHIVOS = {
  clientes:    { n: '01', titulo: 'Ficha de Clientes', archivo: '01. Ficha de Clientes', hoja: '02. Importacion de Clientes', fmt: 'xlsx',
    enc: ['Nombre', 'Email', 'Telefono', 'Movil', 'Fax', 'Pagina Web', 'Direccion', 'Ciudad', 'Estado', 'Codigo postal', 'Pais', 'Balance de Apertura', 'Fecha', 'Numero de Registro', 'Divisa'],
    anchos: [34, 26, 14, 14, 10, 19.11, 40, 16, 16, 12.33, 12.33, 17.66, 12.33, 16, 10], montos: [11] },
  servicios:   { n: '02', titulo: 'Servicios', archivo: '02. Servicios', hoja: 'sample-products', fmt: 'xlsx',
    enc: ['Nombre del Servicio', 'Categoria', 'Tipo de Servicio', 'Unidad en stock', 'Descripcion de Ventas', 'Tarifa', 'Cuenta de ingresos', 'Descripcion en Compras', 'Costo de compra', 'Cuenta de gastos', 'Existencias', 'Cantidad a la fecha', 'Punto de reabastecimiento', 'Codigo IVA Ventas', 'La tasa de ventas incluye impuestos', 'Codigo IVA Compra', 'La tasa de compra incluye impuestos', 'Proveedor preferido', 'Cuenta de activos de inventario'],
    anchos: [26.33, 11.55, 19.11, 11.55, 38.55, 11.55, 46.22, 29, 15.44, 46.22, 11.55, 17.66, 24.11, 16.55, 32.11, 17.44, 33.22, 17.89, 27.89], montos: [] },
  facturas:    { n: '03', titulo: 'Factura de Servicios a clientes · Crédito', archivo: '03. Factura de Servicios a clientes Credito', hoja: '03. Facturas a Credito', fmt: 'csv',
    // Encabezados en inglés, tal cual los del archivo del contador del 13-nov-2026 (con sus espacios): así QuickBooks los reconoce solo
    enc: ['* Invoice No', '*Customer', '* Invoice Date', '* Due Date', 'Terms', 'Item(Product/Service)', 'ItemDescription', 'ItemQuantity', 'ItemRate', '*ItemAmount', '*ItemTaxCode', 'ItemTaxAmount', 'Currency', 'Service Date', 'Note to customer'],
    anchos: [19, 34, 12, 12, 9, 26, 30, 8, 10, 11, 15, 11, 9, 12, 40], montos: [8, 9, 11] },
  // La plantilla "03. Factura de Servicios a clientes Contado.csv" del contador (29-oct-2026): un recibo de venta
  // (Sales Receipt) lleva el cobro y la cuenta donde entró el dinero en un solo movimiento
  contado:     { n: '04', titulo: 'Factura de Servicios a clientes · Contado', archivo: '04. Factura de Servicios a clientes Contado', hoja: '04. Facturas de Contado', fmt: 'csv',
    enc: ['*SalesReceiptNo', 'Customer', '*SalesReceiptDate', '*DepositAccount', 'Location', 'Memo', 'Item(Product/Service)', 'ItemDescription', 'ItemQuantity', 'ItemRate', '*ItemAmount', '*ItemTaxCode', 'ItemTaxAmount', 'Currency', 'Service Date'],
    anchos: [19, 34, 12, 36, 9, 40, 26, 30, 8, 10, 11, 15, 11, 9, 12], montos: [9, 10, 12] },
  proveedores: { n: '05', titulo: 'Ficha de Proveedores', archivo: '05. Ficha de Proveedores', hoja: '05. Ficha de Proveedores', fmt: 'xlsx',
    enc: ['Persona Contacto', 'Nombre de la empresa', 'Correo', 'Telefono', 'Celular', 'Fax', 'Pagina Web', 'Calle', 'Ciudad', 'Estado', 'Codigo Postal', 'Pais', 'Fe. Creacion', 'RIF', 'Moneda'],
    anchos: [34, 34, 18, 14, 12, 10, 12, 34, 14, 12, 12, 12, 12, 15, 9], montos: [] },
  compras:     { n: '06', titulo: 'Factura de Proveedor', archivo: '06. Factura de Proveedor QB', hoja: '06. Factura de Proveedor QB', fmt: 'csv',
    enc: ['*BillNo', '*Supplier', '*BillDate', '*DueDate', 'Terms', 'Location', 'Memo', '*Account', 'LineDescription', '*LineAmount', '*LineTaxCode', 'LineTaxAmount', 'Currency'],
    anchos: [16, 32, 11, 11, 8, 9, 9, 22, 40, 11, 15, 12, 9], montos: [9, 11] }
};
var QB_ORDEN = ['clientes', 'servicios', 'facturas', 'contado', 'proveedores', 'compras'];
// Los archivos que van por mes (los demás son fichas o catálogo)
// PAGASI 26 (el contador, 3-dic-2026): "había contemplado dejar solo una plantilla, la 03". Con una factura por cuota
// todas las facturas van en el 03, en orden de número, y el 04 (recibos de contado) ya no sale. PAGASI 18 sigue con los 6.
function _qbOrden(){ return (typeof qbPorCuotaActivo === 'function' && qbPorCuotaActivo()) ? QB_ORDEN.filter(function(t){ return t !== 'contado'; }) : QB_ORDEN; }
// Con número primero y en orden de número; las que faltan por numerar, después, por fecha
function _qbOrdenNumero(a, b){
  var na = a.sinNumero || a.sinFactura ? 0 : Number(a.numero) || 0, nb = b.sinNumero || b.sinFactura ? 0 : Number(b.numero) || 0;
  if(na && nb) return na - nb;
  if(na || nb) return na ? -1 : 1;
  return _qbOrdenPago(a, b);
}
function _qbPorMes(tipo){ return tipo === 'facturas' || tipo === 'contado' || tipo === 'compras'; }

// La cuenta de QuickBooks donde entra cada cobro de contado (*DepositAccount del 04). Son las tres de la plantilla del
// contador, una por cada "Recibido en" del selector de pagos (_ORDEN_PAGO en logic/pagos.js), buscadas en el nombre de la
// cuenta del sistema tal como quedó en el pago (p.metodo). Un cobro en una cuenta que no esté aquí sale con el nombre
// de su cuenta y el 04 lo avisa: el contador la agrega a esta lista.
// Las cuentas validadas en QuickBooks por el contador (2-dic-2026), las mismas en el 04 y en el 07:
//  · 1101001 CAJA PRINCIPAL (OFICINA ADMINISTRATIVA): el efectivo que se recibe en la oficina administrativa
//  · 1102001 100% BANCO CTA. CTE Nº 68129: depósitos en 100% Banco
//  · 1104001 BINANCE: pagos de clientes y transferencias a concesionarios
//  · 1110002 DEPOSITOS POR CONTABILIZAR: el efectivo que se cobra en la oficina de Trujillo ("ese dinero se entrega al
//    concesionario eventualmente"). El sistema tiene una sola cuenta EFECTIVO: se sabe que es de Trujillo porque el
//    crédito es del concesionario de Trujillo (EK TRUJILLO, en Valera).
// (Antes, plantilla del 29-oct: 1103001 100% Banco, 1105001 Binance, 1102001 Caja USD.)
var QB_CUENTAS_DEPOSITO = [
  { match: '100% banco', cuenta: '1102001 100% BANCO CTA. CTE Nº 68129' },
  { match: 'binance',    cuenta: '1104001 BINANCE' },
  { match: 'efectivo',   cuenta: '1101001 CAJA PRINCIPAL (OFICINA ADMINISTRATIVA)', trujillo: '1110002 DEPOSITOS POR CONTABILIZAR' }
];
// ¿El crédito es del concesionario de Trujillo? (por su nombre o su ciudad)
function qbEsTrujillo(c){
  if(!c) return false;
  var S_ = (typeof S !== 'undefined' && S) || {}, m = (S_.motos || []).find(function(x){ return String(x.id) === String(c.motoId); }) || {};
  var id = c.concesionarioId || m.concesionarioId || '', k = (id && typeof _concGetById === 'function') ? (_concGetById(id) || {}) : {};
  return /TRUJILLO|VALERA/i.test([k.nombre, k.ciudad, k.estado, c.concesionario, m.concesionario].filter(Boolean).join(' '));
}
function _qbCuentaDeposito(metodo, trujillo){
  var norm = function(x){ return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }, n = norm(metodo);
  if(!/[a-z0-9]/.test(n)) return { cuenta: 'SIN CUENTA', ok: false };   // sin cuenta elegida el pago guarda '—'
  var m = QB_CUENTAS_DEPOSITO.find(function(x){ return n.indexOf(norm(x.match)) > -1; });
  if(m) return { cuenta: (trujillo && m.trujillo) ? m.trujillo : m.cuenta, ok: true };
  return { cuenta: _qbTxt(metodo).toUpperCase(), ok: false };
}

// ── Utilidades ──
var _QB_CP1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B,
  0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A,
  0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
var _qbR2 = function(n){ return Math.round((parseFloat(n) || 0) * 100) / 100; };
function _qbISO(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? m[1] + '-' + m[2] + '-' + m[3] : ''; }
function _qbMasDias(iso, n){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); if(!m) return ''; return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n)).toISOString().slice(0, 10); }
function _qbDMY(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }   // 03: 13/10/2026
function _qbMDY(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; }   // 06: 10/13/2026
function _qbSerial(iso){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 + 25569 : ''; }   // fecha de Excel
function _qbFinMesAnterior(periodo){ var m = /^(\d{4})-(\d{2})$/.exec(String(periodo || '')); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, 0)).toISOString().slice(0, 10) : ''; }
function _qbFinMes(periodo){ var m = /^(\d{4})-(\d{2})$/.exec(String(periodo || '')); return m ? new Date(Date.UTC(+m[1], +m[2], 0)).toISOString().slice(0, 10) : ''; }
function _qbEn1252(c){ return c < 0x80 || (c >= 0xA0 && c <= 0xFF) || !!_QB_CP1252[c]; }
// El texto tal como va a QuickBooks, igual en los Excel y en los CSV: sin caracteres invisibles (los que deja pegar
// desde WhatsApp), con los acentos compuestos, y sin nada que Windows-1252 no tenga (Ş → S; lo que no tiene letra
// base, como un emoji, se quita). Si no, el mismo nombre saldría distinto en el 01 y en el 03.
function _qbTxt(v){
  var s = String(v == null ? '' : v);
  if(s.normalize) s = s.normalize('NFC');
  s = s.replace(/[­​-‏⁠﻿]/g, '');
  var out = '';
  for(var i = 0; i < s.length; i++){
    var c = s.charCodeAt(i);
    if(_qbEn1252(c)){ out += s.charAt(i); continue; }
    if(c >= 0xD800 && c <= 0xDBFF){ i++; continue; }
    var d = s.charAt(i).normalize ? s.charAt(i).normalize('NFD') : '';
    for(var j = 0; j < d.length; j++){ var cc = d.charCodeAt(j); if(!(cc >= 0x300 && cc <= 0x36F) && _qbEn1252(cc)) out += d.charAt(j); }
  }
  return out.replace(/\s+/g, ' ').trim();
}
// Para comparar nombres como los compara QuickBooks: sin mayúsculas, acentos ni signos
function _qbClaveNombre(s){ return _qbTxt(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); }
function _qbServicio(k){ return QB_SERVICIOS.find(function(s){ return s.k === k; }) || QB_SERVICIOS[0]; }
function _qbEsInicial(p){ return !!(p && (p.esInicial || p.tipoOperacion === 'inicial_credito')); }
// Los pagos de un crédito, con un índice que se arma una vez (el motor recorre los pagos de cada crédito)
function _qbPagosDe(ctx, credId){
  if(!ctx._porCred){ ctx._porCred = {}; (ctx.pagos || []).forEach(function(p){ if(p){ var k = String(p.cred); (ctx._porCred[k] = ctx._porCred[k] || []).push(p); } }); }
  return ctx._porCred[String(credId)] || [];
}

// ══════════════ EL REPARTO DE UNA CUOTA COBRADA ══════════════
// Sin cálculos nuevos: las partes son las de la Nueva metodología (_metoDeCredito/_metoRepartir: recuperación del
// precio, interés al 12 % anual y Pagasi Protect, en la proporción del contrato). El Protect se queda con lo que
// falta para que las partes sumen exactamente lo cobrado.
// Donde la metodología no aplica se reparte como Dashboard Finanzas (principal / total del plan):
//  · PAGASI 18 hasta el CRED-498: el resto es "otros servicios".
//  · Sin cuota, con una cuota que no alcanza el 12 % (no queda Protect) o con precio menor que la inicial: el resto
//    es interés.
function qbPartirPago(c, monto){
  var m = _qbR2(monto);
  var principal = Math.max(0, (parseFloat(c && c.precio) || 0) - (parseFloat(c && c.ini) || 0));
  var porPlan = function(){
    var t = (typeof getCreditoTotalContrato === 'function') ? getCreditoTotalContrato(c) : (parseFloat(c && c.total) || 0);   // sin los cargos extra
    if(!(t > 0)) t = principal * ((c && parseFloat(c.factor)) || (typeof PLAN !== 'undefined' && PLAN && PLAN.factor) || 0);
    var a = _qbR2(m * (t > 0 ? Math.min(1, principal / t) : 1));
    return { amortizacion: a, resto: _qbR2(m - a) };
  };
  if(typeof _dfEsServicios === 'function' && _dfEsServicios(c)){
    var s = porPlan();
    return { amortizacion: s.amortizacion, intereses: 0, protect: 0, servicios: s.resto, como: 'servicios' };
  }
  var R = (typeof _metoDeCredito === 'function') ? _metoDeCredito(c) : null;
  if(R && R.recuperacion >= 0 && R.protect > 0 && R.total > 0 && Math.abs(R.recuperacion + R.intereses + R.protect - R.total) < 0.05){
    var p = _metoRepartir(R, m);
    var prot = _qbR2(m - p.recuperacion - p.intereses);
    if(prot >= 0) return { amortizacion: p.recuperacion, intereses: p.intereses, protect: prot, servicios: 0, como: 'metodologia' };
  }
  var x = porPlan();
  return { amortizacion: x.amortizacion, intereses: x.resto, protect: 0, servicios: 0, como: 'sin-protect' };
}

// Las líneas de la factura: una por servicio. En la línea con IVA, el IVA es el de la Nueva metodología
// (parte − parte ÷ 1,16) y el monto es una base con la que el 16 % da exactamente ese IVA: así, si QuickBooks lo
// recalcula desde el código, le da lo mismo. El centavo que eso mueva va a la línea sin IVA (Cartera), y la factura
// sigue sumando lo cobrado.
function qbLineas(partes){
  var porServ = {}, orden = [];
  QB_PARTES.forEach(function(pp){
    var v = _qbR2(partes[pp[0]]);
    if(!(Math.abs(v) > 0.004)) return;
    if(porServ[pp[1]] == null){ porServ[pp[1]] = 0; orden.push(pp[1]); }
    porServ[pp[1]] = _qbR2(porServ[pp[1]] + v);
  });
  var lineas = orden.map(function(k){ var s = _qbServicio(k); return { k: k, servicio: s.fila[0], desc: s.linea || s.fila[4], tasa: s.tasa || 0, monto: porServ[k], iva: 0, codigo: s.fila[13] || QB_SIN_IVA }; });
  var ajuste = 0;
  lineas.forEach(function(l){
    if(!l.tasa) return;
    var t = l.monto, iva = _qbR2(t - t / (1 + l.tasa)), b0 = _qbR2(t - iva), base = b0;
    for(var d = 0; d <= 10; d++){
      var hit = (d ? [b0 - d / 100, b0 + d / 100] : [b0]).map(_qbR2).find(function(b){ return _qbR2(b * l.tasa) === iva; });
      if(hit != null){ base = hit; break; }
    }
    l.monto = base; l.iva = iva; ajuste = _qbR2(ajuste + t - base - iva);
  });
  if(Math.abs(ajuste) > 0.004){
    var sin = lineas.find(function(l){ return !l.tasa && l.k !== 'igtf' && l.monto + ajuste >= 0; }) || lineas.find(function(l){ return l.tasa && l.monto + ajuste >= 0; });
    if(sin) sin.monto = _qbR2(sin.monto + ajuste);
  }
  return lineas.map(function(l){ return { k: l.k, servicio: l.servicio, desc: l.desc, monto: l.monto, iva: l.iva, codigo: l.codigo }; });
}

// ══════════════ CLIENTES ══════════════
// Crédito → cliente: primero clienteId, después cliId (la regla de _credEsDeCliente, logic/pagos.js) y por último el
// nombre. Por nombre no cuenta un lead web abierto, y si hay dos personas distintas con ese nombre el crédito no se
// le pega a ninguna: queda en la lista para ponerle el cliente.
function _qbIndiceClientes(clientes){
  var porId = {}, porNombre = {};
  (clientes || []).forEach(function(cl){
    if(!cl) return;
    porId[String(cl.id)] = cl;
    if(cl.origen === 'web' && cl.estado === 'lead' && cl.web_cerrado !== true) return;
    var n = _qbTxt(cl.nombre);
    if(n) (porNombre[n] = porNombre[n] || []).push(cl);
  });
  return { porId: porId, porNombre: porNombre };
}
function _qbCedula(cl){ return cl ? String(cl.cedula || cl.rif || '').replace(/\D/g, '') : ''; }
// De varias fichas de la misma persona: la que no está borrada y, entre esas, la más vieja (siempre la misma)
function _qbFichaPrincipal(fichas){
  return (fichas || []).slice().sort(function(a, b){
    if(!!a.eliminado !== !!b.eliminado) return a.eliminado ? 1 : -1;
    var na = parseFloat(a.id), nb = parseFloat(b.id);
    if(isFinite(na) && isFinite(nb) && na !== nb) return na - nb;
    return String(a.id).localeCompare(String(b.id));
  })[0] || null;
}
function _qbClienteDe(c, idx){
  var cid = (c.clienteId != null && String(c.clienteId) !== '') ? c.clienteId : c.cliId;
  if(cid != null && String(cid) !== '' && idx.porId[String(cid)]) return { ficha: idx.porId[String(cid)] };
  var cands = idx.porNombre[_qbTxt(c.cli)] || [], vivas = cands.filter(function(cl){ return !cl.eliminado; });
  if(!vivas.length) vivas = cands;
  var personas = {};
  vivas.forEach(function(cl){ var ced = _qbCedula(cl); personas[ced ? 'CI:' + ced : 'ID:' + cl.id] = 1; });
  if(Object.keys(personas).length > 1) return { ficha: null, ambiguo: true };
  return { ficha: _qbFichaPrincipal(vivas) };
}
function _qbCredCuenta(c){ return !!c && !c.eliminado && ['pendiente_revision', 'rechazado', 'rechazada'].indexOf(c.estado) === -1; }

// Lo que debe un crédito a la fecha de corte, con el motor contable (logic/credito-ledger.js): las cuotas que
// faltan con los pagos hechos hasta ese día. El motor no corta por fecha, así que se le pasan solo esos pagos, y el
// descuento de una liquidación cuenta solo si la liquidación ya se había hecho. Un crédito cerrado (completado) al
// corte debe 0, como en Pagos. Si el crédito no tiene cuota o número de cuotas el motor no puede armar el plan:
// entonces es total − cobrado, como en Pagos y Dashboard Finanzas, y queda marcado (info.sinCuota).
function qbSaldoCredito(c, pagos, corte, info){
  if(!_qbCredCuenta(c)) return null;
  if(c.fecha && _qbISO(c.fecha) > corte) return null;   // todavía no existía
  if(c.estado === 'cancelado') return 0;
  if(c.estado === 'completado' && _qbISO(c.fechaCompletado) && _qbISO(c.fechaCompletado) <= corte) return 0;
  var hasta = (pagos || []).filter(function(p){ return p && String(p.cred) === String(c.id) && _qbISO(p.fecha) && _qbISO(p.fecha) <= corte; });
  var desc = parseFloat(c.descuentoLiquidacion) || 0;
  var liq = hasta.some(function(p){ return !p.eliminado && (p.estado || 'confirmado') === 'confirmado' && (p.tipo === 'liquidacion' || p.referencia === 'LIQ-ANT'); })
    || (c.tipoCierre === 'liquidacion_anticipada' && desc > 0 && !!_qbISO(c.fechaCompletado) && _qbISO(c.fechaCompletado) <= corte);
  var L = (typeof CreditoLedger !== 'undefined') ? CreditoLedger : null;
  if(!L) return null;
  var e = L.generarEstadoCredito(c, hasta, { today: corte, liquidacionActiva: liq });
  if(!(e.totalCuotas > 0) || !(e.cuotaBase > 0)){
    if(info) info.sinCuota = true;
    var cobrado = hasta.filter(function(p){ return !p.eliminado && p.estado === 'confirmado' && !_qbEsInicial(p); }).reduce(function(a, p){ return a + (parseFloat(p.monto) || 0); }, 0);
    return _qbR2(Math.max(0, (parseFloat(c.total) || 0) - cobrado - (liq ? desc : 0)));
  }
  return _qbR2(e.saldoPendiente);
}

// El nombre en QuickBooks. QuickBooks no admite dos nombres iguales (sin distinguir mayúsculas ni acentos) y enlaza
// cada factura por el nombre, así que el nombre de alguien no puede cambiar de un mes a otro: entre los que se
// llaman igual, se queda con el nombre limpio el que llegó primero (el crédito o el gasto más antiguo) y los demás
// llevan su cédula o RIF. Los que llegan después no le cambian el nombre a nadie.
function _qbNombresQB(items, sufijo){
  var grupos = {};
  items.forEach(function(x){ var k = _qbClaveNombre(x.nombre); (grupos[k] = grupos[k] || []).push(x); });
  Object.keys(grupos).forEach(function(k){
    grupos[k].sort(function(a, b){ return a.primera < b.primera ? -1 : (a.primera > b.primera ? 1 : 0); })
      .forEach(function(x, i){ x.nombreQB = i === 0 ? x.nombre : x.nombre + ' (' + sufijo(x) + ')'; });
  });
}

function qbClientes(ctx){
  var idx = _qbIndiceClientes(ctx.clientes), porClave = {}, orden = [], ambiguos = [], sinCuota = [];
  var ponCred = function(c){
    var r = _qbClienteDe(c, idx), cl = r.ficha, ced = _qbCedula(cl);
    if(r.ambiguo) ambiguos.push(c);
    var clave = ced ? 'CI:' + ced : (cl ? 'ID:' + cl.id : 'NOM:' + _qbClaveNombre(c.cli) + (r.ambiguo ? '|' + c.id : ''));
    if(!porClave[clave]){ porClave[clave] = { clave: clave, fichas: [], creditos: [], saldo: 0, primera: '', nombreCred: _qbTxt(c.cli) }; orden.push(clave); }
    var x = porClave[clave];
    if(cl && x.fichas.indexOf(cl) === -1) x.fichas.push(cl);
    if(x.creditos.indexOf(String(c.id)) === -1){
      x.creditos.push(String(c.id));
      var orden1 = (_qbISO(c.fecha) || '9999-99-99') + '|' + String(c.id);
      if(!x.primera || orden1 < x.primera) x.primera = orden1;
      var info = {}, s = qbSaldoCredito(c, _qbPagosDe(ctx, c.id), ctx.corte, info);
      if(info.sinCuota) sinCuota.push(c);
      if(s != null) x.saldo = _qbR2(x.saldo + s);
    }
    return x;
  };
  var porCred = {};
  (ctx.creds || []).forEach(function(c){ if(_qbCredCuenta(c)) porCred[String(c.id)] = ponCred(c); });
  // Un cobro de un crédito que no cuenta (p. ej. sin aprobar) igual necesita su cliente
  (ctx.credsFacturados || []).forEach(function(c){ if(!porCred[String(c.id)]) porCred[String(c.id)] = ponCred(c); });
  var filas = orden.map(function(k){
    var x = porClave[k];
    x.ficha = _qbFichaPrincipal(x.fichas);
    x.nombre = _qbTxt(x.ficha ? x.ficha.nombre : x.nombreCred) || 'SIN NOMBRE';
    x.registro = _lbRifCliente(x.ficha ? (x.ficha.rif || x.ficha.cedula || '') : '');
    return x;
  });
  _qbNombresQB(filas, function(x){ return x.registro || (x.ficha && x.ficha.id != null ? 'ID ' + x.ficha.id : x.creditos[0]); });
  filas.sort(function(a, b){ return a.nombreQB.localeCompare(b.nombreQB); });
  return { filas: filas, porCred: porCred, ambiguos: ambiguos, sinCuota: sinCuota };
}

function _qbFilaCliente(x, corte){
  var f = x.ficha || {}, tel = _qbTxt(f.tel), wa = _qbTxt(f.wa);
  return [x.nombreQB, _qbTxt(f.email), tel, wa && wa !== tel ? wa : '', '', '', _qbTxt(f.dir || f.direccion), _qbTxt(f.ciudad), _qbTxt(f.estado_ubi), '', QB_PAIS,
    x.saldo > 0 ? x.saldo : '', x.saldo > 0 ? corte : '', x.registro, QB_MONEDA];
}

// ══════════════ COBROS A CLIENTES: FACTURAS A CRÉDITO (03) Y RECIBOS DE CONTADO (04) ══════════════
// Las cuotas confirmadas del mes, con el mismo filtro de Dashboard Finanzas y la Nueva metodología. La inicial no
// va: no la financia Pagasi y no lleva Protect. El N° y la fecha son los del pago: no cambian aunque después se
// emita su factura fiscal, y cada cobro está en uno solo de los dos archivos. El N° de la factura fiscal, si se
// emitió, va en la nota; y si esa factura cobró IGTF, el IGTF va en su propia línea.
// Reimportar un mes: QuickBooks reconoce el mismo N° dentro del mismo archivo, pero un cobro registrado o editado
// después de cerrar el mes ya no está en lo que el contador importó: los controles los cuentan para que los revise.
// Por cada pago: las cuotas que tocó (según el motor contable) y el primer vencimiento, para el Service Date; y la
// cuota del crédito, para saber si el cobro es de contado.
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
// Contado o crédito (el contador, 29-oct-2026): contado es "un solo pago por el total de la cuota". Se mira el MONTO del
// cobro contra la cuota del crédito: es de contado si paga una o varias cuotas completas (k × cuota, con hasta
// QB_TOLERANCIA_CONTADO de diferencia: quien paga 72 por una cuota de 71,51, o 58 por una de 58,33, pagó la cuota), y
// también la liquidación anticipada (un solo cobro que salda el crédito). Lo demás es crédito: el abono a una cuota y el
// cobro que paga más de una cuota sin ser cuotas completas. Se decide con el monto y no con el reparto del motor contable
// porque ese reparto cambia si después se registra un pago con fecha anterior, y un cobro ya importado en QuickBooks no
// puede cambiar de archivo; además, con el reparto, un solo pago redondeado volvía "abono" a todos los pagos siguientes.
var QB_TOLERANCIA_CONTADO = 1;   // dólares de diferencia con k × cuota que todavía cuentan como cuota completa
function _qbEsLiquidacion(p){ return !!(p && (p.tipo === 'liquidacion' || p.referencia === 'LIQ-ANT')); }
function _qbTipoCobro(p, cobrado, cuota, tocadas){
  if(!(tocadas > 0)) return { contado: false, mixto: false, liquidacion: false, sinAplicar: true, cuotasPagadas: 0, redondeo: 0 };   // el motor no lo aplicó a ninguna cuota (crédito ya saldado)
  if(_qbEsLiquidacion(p)) return { contado: true, mixto: false, liquidacion: true, sinAplicar: false, cuotasPagadas: tocadas, redondeo: 0 };
  if(!(cuota > 0)) return { contado: false, mixto: false, liquidacion: false, sinAplicar: false, cuotasPagadas: 0, redondeo: 0 };
  var k = Math.round(cobrado / cuota), dif = _qbR2(cobrado - k * cuota), entero = k >= 1 && Math.abs(dif) <= QB_TOLERANCIA_CONTADO + 0.0001;
  return { contado: entero, mixto: !entero && cobrado > cuota + QB_TOLERANCIA_CONTADO, liquidacion: false, sinAplicar: false, cuotasPagadas: entero ? k : 0, redondeo: entero ? dif : 0 };
}

// ══════════════ N° DE FACTURA CORRELATIVO (el contador, 16-nov-2026) ══════════════
// "Tenemos que comenzar a generar las facturas de número correlativo (10 dígitos)… este número [PAG-1790710635282] no
// podrá servir como correlativo… esta factura sería la Factura Nº 0000000001 (la primera emitida en pagasi 26)".
// Decidido con Adam el 16-nov-2026:
//  · Solo PAGASI 26 (la que va a QuickBooks). PAGASI 18 sigue con el número del cobro hasta que Coromoto confirme.
//  · Una sola numeración para el 03 y el 04, en el orden en que salen: por fecha del cobro y, el mismo día, por registro.
//  · El número se asigna una vez y no cambia nunca: un cobro eliminado deja su hueco, y uno anotado después con fecha
//    atrasada toma el siguiente número libre. Renumerar cambiaría números que ya están en QuickBooks.
//  · El Recibo de Caja impreso NO lleva este número ("el recibo de caja es una cosa y la factura otra").
// Los números NO se guardan en el pago: viven en contadores/facturas-AAAA ({ ultimo, nros: { idDelPago: n } }), donde
// las Reglas no dejan borrar ni bajar el contador, y editar un pago no los puede pisar. Los pagos no se tocan.
var QB_NRO_DIGITOS = 10;
var _qbNros = null, _qbNrosLeyendo = false, _qbNrosError = false;   // null = todavía no se leyeron
function qbCorrelativoActivo(){ try { var m = typeof _marcaEmpresa === 'function' ? _marcaEmpresa() : null; return !!(m && (m.marca === '18' || m.marca === '26')); } catch(e){ return false; } }
function _qbNroTxt(n){ n = parseInt(n, 10); return n > 0 ? String(n).padStart(QB_NRO_DIGITOS, '0') : ''; }
function _qbNroUltimo(nros){ var u = 0; Object.keys(nros || {}).forEach(function(k){ var n = parseInt(nros[k], 10); if(n > u) u = n; }); return u; }
// ¿Este cobro genera factura? Desde el 2-dic-2026 (el contador) la factura lleva solo ingresos: un cobro que es solo
// capital no genera factura ni recibe número (si lo recibiera, dejaría un salto en la numeración de la imprenta).
// Devuelve un mapa { idDelPago: true } con los que sí la generan, de todos los meses. Solo PAGASI 26.
var _qbFactCache = { pagos: null, n: -1, map: null };
function qbPagosFacturables(ctx){
  var pagos = ctx.pagos || [];
  if(_qbFactCache.pagos === pagos && _qbFactCache.n === pagos.length && _qbFactCache.map) return _qbFactCache.map;
  var map = {}, meses = {};
  pagos.forEach(function(p){ var m = String((p && p.fecha) || '').slice(0, 7); if(/^\d{4}-\d{2}$/.test(m)) meses[m] = 1; });
  Object.keys(meses).forEach(function(per){
    var F = qbFacturas({ creds: ctx.creds || [], pagos: pagos, facturas: ctx.facturas || [], periodo: per, nros: {} });
    F.docs.concat(F.contado).forEach(function(d){
      var ing = (d.lineas || []).filter(function(l){ return l.k !== 'cartera' && l.k !== 'igtf'; }).reduce(function(a, l){ return a + l.monto + (l.iva || 0); }, 0);
      if(ing > 0.004) map[String(d.pagoId)] = true;
    });
  });
  _qbFactCache = { pagos: pagos, n: pagos.length, map: map };
  return map;
}
// Los cobros que van al 03 o al 04 (de cualquier mes) y todavía no tienen número, en el orden en que se numeran
function qbSinNumerar(ctx){
  // Con factura por cuota (PAGASI 26) lo que se numera son facturas: devuelve el cobro que dispara cada una
  if(typeof qbPorCuotaActivo === 'function' && qbPorCuotaActivo()){
    var porId = {}; (ctx.pagos || []).forEach(function(p){ if(p) porId[String(p.id)] = p; });
    return qbFacturasSinNumerar(ctx).map(function(g){ return porId[String(g.id)]; }).filter(Boolean);
  }
  var credPorId = {}, nros = ctx.nros || {};
  (ctx.creds || []).forEach(function(c){ if(c) credPorId[String(c.id)] = c; });
  var fact = (typeof qbSinCapitalActivo === 'function' && qbSinCapitalActivo()) ? qbPagosFacturables(ctx) : null;
  return (ctx.pagos || []).filter(function(p){ return p && !p.eliminado && p.estado === 'confirmado' && !_qbEsInicial(p) && credPorId[String(p.cred || p.creditoId)] && !(parseInt(nros[p.id], 10) > 0) && (!fact || fact[String(p.id)]); })
    .sort(function(a, b){ return String(a.fecha).localeCompare(String(b.fecha)) || String(a.id).localeCompare(String(b.id)); });
}
// Qué número le tocaría a cada uno (para mostrarlo antes de guardar; el definitivo lo da la base, en una transacción)
function qbNumerarPlan(ctx){
  var u = _qbNroUltimo(ctx.nros);
  if(typeof qbPorCuotaActivo === 'function' && qbPorCuotaActivo()) return qbFacturasSinNumerar(ctx).map(function(g, i){ return { id: g.id, ids: g.ids, fecha: g.fecha, cred: g.cred, cli: g.cli, monto: _qbR2(g.monto), cobros: g.cobros, nro: u + i + 1 }; });
  return qbSinNumerar(ctx).map(function(p, i){ return { id: p.id, fecha: _qbISO(p.fecha), cred: p.cred || p.creditoId, cli: p.cli || '', monto: _qbR2(p.monto), nro: u + i + 1 }; });
}
function _qbCtxNros(){ return { creds: S.creds || [], pagos: S.pagos || [], facturas: S.facturas || [], nros: _qbNros || {} }; }
function _qbCargarNros(){
  if(!qbCorrelativoActivo() || _qbNros || _qbNrosLeyendo || typeof DB === 'undefined' || !DB.getNrosFactura) return;
  _qbNrosLeyendo = true;
  DB.getNrosFactura().then(function(n){ _qbNros = n || {}; _qbNrosError = false; }).catch(function(){ _qbNrosError = true; })
    .then(function(){ _qbNrosLeyendo = false; _qbRepintarTodo(); });
}
// El aviso de arriba del 03 y del 04
function _qbNrosAvisoHtml(D){
  if(!qbCorrelativoActivo()) return '';
  var caja = function(color, html){ return '<div style="margin:0 0 8px;padding:9px 11px;border-radius:8px;background:rgba(' + color + ',.10);border:1px solid rgba(' + color + ',.35);font-size:11.5px;color:var(--ink2);display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + html + '</div>'; };
  if(!_qbNros) return caja('245,158,11', _qbNrosError ? '<b>No se pudieron leer los números de factura</b> (¿sin conexión?). <a href="javascript:void(0)" onclick="_qbNrosError=false;_qbCargarNros()" style="font-weight:700">Reintentar</a>' : 'Leyendo los números de factura…');
  var pend = qbSinNumerar(_qbCtxNros()), u = _qbNroUltimo(_qbNros), admin = typeof isAdminUser === 'function' && isAdminUser();
  if(!pend.length) return '<div style="margin:0 0 8px;font-size:11px;color:var(--ink3)">N° de factura correlativo: todas las facturas están numeradas' + (u ? ', hasta la ' + _qbNroTxt(u) : '') + '.</div>';
  return caja('245,158,11', '<div style="flex:1;min-width:220px"><b>' + pend.length + ' factura' + (pend.length === 1 ? '' : 's') + ' sin N°.</b> Una factura por cuota completada: los abonos van en la factura del cobro que completa la cuota. El 03 y el 04 no se pueden bajar para QuickBooks hasta numerarlos' + (u ? ' (siguen desde la ' + _qbNroTxt(u + 1) + ')' : ' (empiezan en la ' + _qbNroTxt(1) + ')') + '. El número queda fijo: no se puede cambiar después.</div>'
    + (admin ? '<button class="btn btn-p btn-sm" onclick="qbNumerarAbrir()">Numerar facturas</button>' : '<span style="font-weight:700">Lo hace un administrador.</span>'));
}
function qbNumerarAbrir(){
  if(!(typeof isAdminUser === 'function' && isAdminUser())){ toast('Solo un administrador puede numerar las facturas', 'error'); return; }
  if(!_qbNros){ toast('Todavía no se leyeron los números de factura', 'error'); return; }
  var plan = qbNumerarPlan(_qbCtxNros());
  if(!plan.length){ toast('No hay cobros por numerar', 'info'); return; }
  var td = 'padding:4px 7px;border-bottom:1px solid var(--rim2);font-size:11px;white-space:nowrap';
  if(typeof setMicon === 'function') setMicon('factura');
  $('mtt').textContent = 'Numerar facturas';
  $('msb').textContent = plan.length + ' factura' + (plan.length === 1 ? '' : 's') + ' · de la ' + _qbNroTxt(plan[0].nro) + ' a la ' + _qbNroTxt(plan[plan.length - 1].nro);
  $('modal-box').className = 'modal';
  $('mbd').innerHTML = '<div style="background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.35);border-radius:9px;padding:11px;margin-bottom:12px;font-size:11.5px;color:var(--ink2);line-height:1.55"><b>El número queda fijo.</b> Una vez guardado no se puede cambiar ni reutilizar: si después se elimina un cobro, su número queda como hueco. <b>Una factura por cuota completada:</b> los abonos se juntan en la factura del cobro que completa la cuota; un abono que todavía no la completa espera. Se numeran por la fecha del cobro que completa y, el mismo día, por orden de registro.</div>'
    + '<div style="max-height:340px;overflow:auto;border:1px solid var(--rim);border-radius:9px"><table style="border-collapse:collapse;width:100%"><thead><tr>'
    + ['N° de factura', 'Fecha', 'Contrato', 'Cliente', 'Cobros', 'Monto'].map(function(h){ return '<th style="position:sticky;top:0;background:var(--gs);padding:6px 7px;font-size:10px;text-align:left">' + h + '</th>'; }).join('') + '</tr></thead><tbody>'
    + plan.map(function(x){ return '<tr><td style="' + td + ';font-family:var(--fd);font-weight:700">' + _qbNroTxt(x.nro) + '</td><td style="' + td + '">' + _qbDMY(x.fecha) + '</td><td style="' + td + '">' + _lbEsc(x.cred) + '</td><td style="' + td + '">' + _lbEsc(x.cli) + '</td><td style="' + td + ';text-align:center">' + (x.cobros || 1) + '</td><td style="' + td + ';text-align:right">' + fmt(x.monto) + '</td></tr>'; }).join('')
    + '</tbody></table></div>';
  $('mft').innerHTML = '<button class="btn btn-g" onclick="closeM()">Cancelar</button><button class="btn btn-p" id="qb-numerar-btn" onclick="qbNumerarGuardar()">Numerar ' + plan.length + ' factura' + (plan.length === 1 ? '' : 's') + '</button>';
  $('ov').style.display = 'flex';
}
function qbNumerarGuardar(){
  if(!(typeof isAdminUser === 'function' && isAdminUser()) || !_qbNros) return;
  var ids = qbNumerarPlan(_qbCtxNros()).map(function(x){ return x.ids || x.id; }), b = document.getElementById('qb-numerar-btn');
  if(!ids.length){ closeM(); return; }
  if(b){ if(b.disabled) return; b.disabled = true; b.textContent = 'Guardando…'; }
  DB.numerarFacturas(ids).then(function(nros){
    _qbNros = nros || _qbNros;
    closeM(); toast('Facturas numeradas hasta la ' + _qbNroTxt(_qbNroUltimo(_qbNros)), 'success'); _qbRepintarTodo();
  }).catch(function(e){
    console.error('[QuickBooks] numerar facturas:', e);
    if(b){ b.disabled = false; b.textContent = 'Reintentar'; }
    toast('No se pudieron guardar los números. No se numeró nada: inténtalo de nuevo.', 'error');
  });
}

// La factura de UN cobro (el reparto de siempre). venc = caché de _qbVencimientos por crédito.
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
    deposito: _qbCuentaDeposito(p.metodo || p.cuenta, qbEsTrujillo(c)),
    registrado: _qbISO(p.creadoEn), editado: _qbISO(edi),   // cuándo se anotó o se editó/restauró (la fecha de arriba es la del cliente)
    registradoEn: p.creadoEn || '', editadoEn: edi };        // con hora, para "solo lo nuevo desde la última descarga"
}
// Lo que una factura lleva de ingreso (todo menos el capital y el IGTF), con su IVA
function _qbIngresoDe(lineas){ return _qbR2((lineas || []).filter(function(l){ return l.k !== 'cartera' && l.k !== 'igtf'; }).reduce(function(a, l){ return a + l.monto + (l.iva || 0); }, 0)); }

// ══════════════ UNA FACTURA POR CUOTA (el contador, 3-dic-2026) ══════════════
// "Emitir una factura por cobro genera movimientos que no son muy coherentes… vamos a emitir la factura 151 por un
// valor de 0,55 $… el costo de la imprenta por cada número de control sería 0,18 $ más IVA… emito una factura por
// cuota y la compensación y diferencial cambiario queda en la cobranza… podríamos activar la factura cuando el estatus
// de la cuota pase de próxima a pagada."
// Cómo quedó (solo PAGASI 26, donde hay correlativo):
//  · El cobro que COMPLETA una cuota dispara la factura. Esa factura junta ese cobro y los abonos anteriores del mismo
//    crédito que todavía no estaban facturados. Fecha, tasa y N° son los del cobro que completa.
//  · Un cobro que paga varias cuotas de una vez sigue siendo UNA factura (no una por cuota: gastaría números).
//  · Los cobros del mismo día de un crédito van juntos. Una cuota cuenta como pagada con hasta 1 $ de diferencia
//    (QB_TOLERANCIA_CONTADO: quien paga 58 por una cuota de 58,33 pagó la cuota), como ya se hacía para el contado.
//  · Un abono que no completa la cuota no se factura todavía: espera al cobro que la complete. Si el crédito se cierra
//    (ya no está activo ni en mora) con abonos sueltos, se facturan con la fecha del último.
//  · El número se guarda en TODOS los cobros de la factura (el mismo número): así una factura ya numerada no cambia
//    aunque después se registre un cobro con fecha atrasada (ese entra en la factura siguiente).
//  · El capital sigue saliendo cobro por cobro en el 07, en el mes en que entró la plata. No cambia el reparto.
function qbPorCuotaActivo(){ return typeof qbCorrelativoActivo === 'function' && qbCorrelativoActivo(); }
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
// ¿Con qué cobro se factura este? Devuelve el id del cobro que dispara su factura; '' si es un abono que todavía
// espera su cuota; null donde no hay factura por cuota (o no se encuentra el cobro).
function qbCobroQueFactura(ctx, pagoId){
  if(!qbPorCuotaActivo()) return null;
  var p = (ctx.pagos || []).filter(function(x){ return x && String(x.id) === String(pagoId); })[0]; if(!p) return null;
  var c = (ctx.creds || []).filter(function(x){ return x && String(x.id) === String(p.cred || p.creditoId); })[0]; if(!c) return null;
  var facPorPago = {}; (ctx.facturas || []).forEach(function(f){ if(f && f.pagoId && !f.anulada) facPorPago[String(f.pagoId)] = f; });
  var R = _qbCreditoPorCuota(ctx, c, {}, facPorPago), d = R.cobros.filter(function(x){ return String(x.pagoId) === String(pagoId); })[0];
  return d ? d.disparador : null;
}
// Las facturas (de cualquier mes) que todavía no tienen número, en el orden en que se numeran: por la fecha del cobro
// que completa la cuota. Cada una: { ids: [cobros de la factura], id: el que la dispara, fecha, cred, cli, monto, cobros }.
var _qbGruposCache = { firma: '', lista: null };
function qbFacturasSinNumerar(ctx){
  var pagos = ctx.pagos || [], nros = ctx.nros || {};
  var firma = pagos.length + '|' + _qbR2(pagos.reduce(function(a, p){ return a + (p && !p.eliminado && p.estado === 'confirmado' ? (parseFloat(p.monto) || 0) : 0); }, 0)) + '|' + Object.keys(nros).length + '|' + (ctx.creds || []).length + '|' + (ctx.facturas || []).length;
  if(_qbGruposCache.pagos === pagos && _qbGruposCache.nros === nros && _qbGruposCache.firma === firma && _qbGruposCache.lista) return _qbGruposCache.lista;
  var facPorPago = {}, venc = {}, lista = [], x = { creds: ctx.creds || [], pagos: pagos, facturas: ctx.facturas || [], nros: nros };
  (ctx.facturas || []).forEach(function(f){ if(f && f.pagoId && !f.anulada) facPorPago[String(f.pagoId)] = f; });
  (ctx.creds || []).forEach(function(c){
    if(!c) return;
    _qbCreditoPorCuota(x, c, venc, facPorPago).facturas.forEach(function(f){
      if(f.sinNumero) lista.push({ id: f.pagoId, ids: f.pagoIds.slice(), fecha: f.fecha, cred: f.cred, cli: c.cli || '', monto: f.cobrado, cobros: f.pagoIds.length });
    });
  });
  lista.sort(function(a, b){ return String(a.fecha).localeCompare(String(b.fecha)) || String(a.id).localeCompare(String(b.id)); });
  _qbGruposCache = { pagos: pagos, nros: nros, firma: firma, lista: lista };
  return lista;
}

function qbFacturas(ctx){
  var credPorId = {}, facPorPago = {}, venc = {};
  (ctx.creds || []).forEach(function(c){ if(c) credPorId[String(c.id)] = c; });
  (ctx.facturas || []).forEach(function(f){ if(f && f.pagoId && !f.anulada) facPorPago[String(f.pagoId)] = f; });
  var delMes = (ctx.pagos || []).filter(function(p){ return _qbPagoVivo(p) && _lbEnPeriodo(p.fecha, ctx.periodo); });
  var iniciales = delMes.filter(_qbEsInicial);
  var cuotas = delMes.filter(function(p){ return !_qbEsInicial(p); })
    .sort(function(a, b){ return String(a.fecha).localeCompare(String(b.fecha)) || String(a.id).localeCompare(String(b.id)); });
  var docs = [], contado = [], sinCredito = [], credsFacturados = [], cobros = [], abonos = [];
  cuotas.forEach(function(p){
    var c = credPorId[String(p.cred || p.creditoId)];
    if(!c){ sinCredito.push(p); return; }
    if(credsFacturados.indexOf(c) === -1) credsFacturados.push(c);
  });
  if(!qbPorCuotaActivo()){
    // Una factura por cobro (PAGASI 18)
    cuotas.forEach(function(p){
      var c = credPorId[String(p.cred || p.creditoId)]; if(!c) return;
      var d = _qbDocCobro(ctx, p, c, venc, facPorPago);
      (d.contado ? contado : docs).push(d);
    });
    return { docs: docs, contado: contado, iniciales: iniciales, sinCredito: sinCredito, credsFacturados: credsFacturados, cobros: docs.concat(contado).sort(_qbOrdenPago), abonos: [], porCuota: false };
  }
  // Una factura por cuota completada (PAGASI 26): la factura cae en el mes del cobro que completa la cuota
  credsFacturados.forEach(function(c){
    var R = _qbCreditoPorCuota(ctx, c, venc, facPorPago);
    R.facturas.forEach(function(f){ if(_lbEnPeriodo(f.fecha, ctx.periodo)) docs.push(f); });   // todas en el 03 (ya no hay 04)
    R.cobros.forEach(function(d){ if(_lbEnPeriodo(d.fecha, ctx.periodo)){ cobros.push(d); if(d.rol === 'pendiente') abonos.push(d); } });
  });
  docs.sort(_qbOrdenNumero); cobros.sort(_qbOrdenPago); abonos.sort(_qbOrdenPago);
  return { docs: docs, contado: contado, iniciales: iniciales, sinCredito: sinCredito, credsFacturados: credsFacturados, cobros: cobros, abonos: abonos, porCuota: true };
}

// CÓMO SALEN LAS LÍNEAS EN LOS ARCHIVOS 03 Y 04 (el contador, 13-nov-2026, "Quickbooks cambios para factura de
// servicios.csv"). Dos cosas que pide QuickBooks, y que son solo del archivo: el reparto y el IVA se calculan igual.
//  · El servicio va con su ruta completa, como quedó creado en QuickBooks. Hay que respetar cada carácter y cada espacio.
//  · "Como el sistema está configurado en pleno con moneda USD, el IVA no se puede manejar como un tax": la línea
//    gravada sale sin impuesto (No VAT) y su IVA va en una línea aparte, como un servicio más: IVA DEBITO FISCAL.
// Un servicio que no esté en esta lista sale con su nombre de siempre.
var QB_ITEM_RUTA = {
  'CARTERA DE FINANCIAMIENTO': 'Income:CARTERA DE FINANCIAMIENTO',
  'INTERESES DE FINANCIAMIENTO': 'Service ( 59 ):INTERESES DE FINANCIAMIENTO',
  'INGRESOS POR PAGASI PROTEC': 'Service ( 60 ):INGRESOS POR PAGASI PROTEC'
};
var QB_ITEM_IVA_PREFIJO = 'Service ( 60 ):', QB_ITEM_IVA_DESC = 'IVA DEBITO FISCAL';
// El contador (2-dic-2026): "vamos a reestructurar el template de quickbooks para las facturas, vamos a quitar el monto
// que según la tabla de amortizaciones aplica para el capital… así el template de QuickBooks va a coincidir con la
// factura fiscal emitida, y cuando exista un pago solo a capital, no existirá obligación fiscal al respecto". La línea
// de Cartera (el capital) ya no sale en el 03 ni en el 04: va al archivo 07, Control de financiamiento
// (logic/quickbooks-control.js). Un cobro que es solo capital no deja filas en el 03/04. El reparto no cambia.
var QB_K_CAPITAL = 'cartera';
// Solo donde hay facturación con correlativo (PAGASI 26). En PAGASI 18 los archivos salen como siempre.
function qbSinCapitalActivo(){ return typeof qbCorrelativoActivo === 'function' && qbCorrelativoActivo(); }
function qbCapitalDe(d){ return _qbR2(((d && d.lineas) || []).filter(function(l){ return l.k === QB_K_CAPITAL; }).reduce(function(a, l){ return a + l.monto; }, 0)); }
function qbLineasArchivo(lineas, precisionFuente){
  var out = [];
  (lineas || []).forEach(function(l){
    if(l.k === QB_K_CAPITAL && qbSinCapitalActivo()) return;
    var iva = precisionFuente ? Number(l.iva) : _qbR2(l.iva);
    out.push({ item: QB_ITEM_RUTA[l.servicio] || l.servicio, desc: l.desc, monto: l.monto });
    if(iva > 0.004) out.push({ item: QB_ITEM_IVA_PREFIJO + l.codigo, desc: QB_ITEM_IVA_DESC, monto: iva });
  });
  return out;
}
function _qbFilasFactura(d){
  return qbLineasArchivo(d.lineas, d.precisionFuente).map(function(l, i){
    var cab = i === 0;
    return [d.numero, cab ? d.cliente : '', cab ? _qbDMY(d.fecha) : '', cab ? _qbDMY(d.vence) : '', cab ? QB_TERMINOS : '', l.item, l.desc, 1, l.monto, l.monto, QB_SIN_IVA, 0,
      cab ? QB_MONEDA : '', cab ? _qbDMY(d.servicio) : '', cab ? d.nota : ''];
  });
}
// El recibo de venta (04): como la factura, pero sin términos ni vencimiento y con la cuenta de depósito en cada línea
// (así viene en la plantilla del contador). N° = el del pago; fecha = la del cobro; Memo = contrato y factura fiscal.
function _qbFilasContado(d){
  return qbLineasArchivo(d.lineas).map(function(l, i){
    var cab = i === 0;
    return [d.numero, cab ? d.cliente : '', cab ? _qbDMY(d.fecha) : '', d.deposito.cuenta, '', cab ? d.nota : '', l.item, l.desc, 1, l.monto, l.monto, QB_SIN_IVA, 0,
      cab ? QB_MONEDA : '', cab ? _qbDMY(d.servicio) : ''];
  });
}

// ══════════════ PROVEEDORES Y SUS FACTURAS (los documentos del Libro de Compras) ══════════════
// Mismos documentos que el Libro de Compras (lbComprasDocumentos): sin nómina, comisiones, lo que "no lleva
// factura" ni las compras de motos (la sede no le factura cada moto a PAGASI). El proveedor es el de los datos
// fiscales del gasto; si no hay, el gasto no se inventa un proveedor: queda en la lista para completarlo en el
// Libro de Compras.
// Un proveedor es un RIF con un nombre (dos sedes con el mismo RIF y distinto nombre son dos proveedores). Un RIF
// de relleno ("N/A", "0") no es RIF: no junta a nadie. Un gasto sin RIF va con el proveedor del mismo nombre que sí
// lo tiene, si existe.
function _qbRifValido(rif){ var r = String(rif || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[VEJGPC]\d{5,10}$/.test(r) ? r : ''; }
function _qbProvDeDoc(g){ var f = g.fiscal || {}; return { nombre: _qbTxt(f.proveedor), rif: _qbTxt(f.rif).toUpperCase(), importacion: f.origen === 'IMPORTACION' }; }

function qbProveedores(docs, concesionarios){
  var porClave = {}, orden = [], porDoc = {}, rifMalos = [];
  var concs = (concesionarios || []).filter(function(c){ return c && !c.eliminado; });
  var sede = function(rv, nk){
    var mismoRif = rv ? concs.filter(function(c){ return _qbRifValido(c.rif) === rv; }) : [];
    return mismoRif.find(function(c){ return _qbClaveNombre(c.nombre) === nk; }) || mismoRif[0]
      || (!rv ? concs.find(function(c){ return _qbClaveNombre(c.nombre) === nk; }) : null) || null;
  };
  var agregar = function(k, g, p, rv){
    var nk = _qbClaveNombre(p.nombre), fecha = _qbISO(g.fecha);
    if(!porClave[k]){ porClave[k] = { clave: k, nombre: p.nombre, nombreClave: nk, rif: rv ? p.rif : '', conc: sede(rv, nk), desde: fecha, importacion: p.importacion, docs: 0, primera: '' }; orden.push(k); }
    var x = porClave[k], o = (fecha || '9999-99-99') + '|' + g.clave;
    x.docs++;
    if(fecha && (!x.desde || fecha < x.desde)) x.desde = fecha;
    if(!x.primera || o < x.primera) x.primera = o;
    porDoc[g.clave] = k;
  };
  var sinRif = [], sinProv = [];
  (docs || []).forEach(function(g){
    var p = _qbProvDeDoc(g);
    if(!p.nombre){ sinProv.push(g); return; }
    var rv = _qbRifValido(p.rif);
    if(p.rif && !rv && !p.importacion) rifMalos.push(p.nombre + ' (RIF "' + p.rif + '")');
    if(rv) agregar('R:' + rv + '|' + _qbClaveNombre(p.nombre), g, p, rv); else sinRif.push([g, p]);
  });
  sinRif.forEach(function(gp){
    var nk = _qbClaveNombre(gp[1].nombre), conRif = orden.find(function(k){ return porClave[k].nombreClave === nk; });
    agregar(conRif || 'N:' + nk, gp[0], gp[1], conRif ? porClave[conRif].rif : '');
  });
  var filas = orden.map(function(k){ return porClave[k]; });
  _qbNombresQB(filas, function(x){ return x.rif || 'SIN RIF'; });
  // Los gastos sin proveedor no se quedan por fuera (el contador, 28-oct-2026: "se deberían reflejar los egresos
  // registrados"): van a un proveedor de relleno, SIN PROVEEDOR, hasta que se complete la factura en el Libro de Compras
  if(sinProv.length){
    var k0 = 'N:SIN PROVEEDOR', x0 = { clave: k0, nombre: 'SIN PROVEEDOR', nombreClave: 'SIN PROVEEDOR', nombreQB: 'SIN PROVEEDOR', rif: '', conc: null, desde: '', importacion: false, docs: 0, primera: '', relleno: true };
    sinProv.forEach(function(g){ x0.docs++; var f = _qbISO(g.fecha); if(f && (!x0.desde || f < x0.desde)) x0.desde = f; porDoc[g.clave] = k0; });
    porClave[k0] = x0; filas.push(x0);
  }
  filas.sort(function(a, b){ return a.nombreQB.localeCompare(b.nombreQB); });
  return { filas: filas, porClave: porClave, porDoc: porDoc, rifMalos: rifMalos };
}

function _qbFilaProveedor(x){
  var c = x.conc || {};
  // La primera columna es el nombre con el que QuickBooks enlaza las facturas del 06 (*Supplier)
  return [x.nombreQB, x.nombre, '', _qbTxt(c.telefono), '', '', '', _qbTxt(c.direccion), _qbTxt(c.ciudad), '', '', x.importacion ? '' : QB_PAIS,
    _qbISO(c.createdAt) || x.desde, x.rif, QB_MONEDA];
}

function qbCompras(docs, periodo, provs){
  var porClaveDoc = {};
  (docs || []).forEach(function(g){ porClaveDoc[g.clave] = g; });
  var filas = lbComprasFilas(docs, periodo, { cierre: typeof cierreMesActual === 'function' ? cierreMesActual() : null });
  var bills = [], sinProveedor = [], notasCredito = [], usados = {};
  filas.forEach(function(f){
    var g = porClaveDoc[f.clave] || {}, fi = g.fiscal || {};
    if(typeof f.total === 'number' && f.total < 0){ notasCredito.push(f); return; }
    var prov = provs.porClave[provs.porDoc[f.clave]];
    if(!prov) return;
    var numero = _qbTxt(fi.numero) || ('EG-' + f.egresoIds[0]), avisos = [];
    if(prov.relleno){ sinProveedor.push(f); avisos.push('sin proveedor: va como SIN PROVEEDOR'); }
    if(!_qbTxt(fi.numero)) avisos.push('sin N° de factura del proveedor');
    var u = prov.clave + '|' + numero.toUpperCase();
    if(usados[u]){ numero = numero + '-' + (++usados[u]); avisos.push('N° de factura repetido'); } else usados[u] = 1;
    var cg = _qbCuentaGasto(g.categoria), cuenta = cg.cuenta, lineas = [];
    if(!cg.ok) avisos.push('categoría "' + cuenta + '" sin cuenta de QuickBooks: recategorízalo o que el contador diga la cuenta');
    if(typeof f.exento === 'number' && f.exento) lineas.push({ monto: f.exento, codigo: QB_SIN_IVA, iva: 0 });
    if(typeof f.base === 'number' && f.base){
      var cod = QB_CODIGO_COMPRA[String(f.alic)];
      if(f.alic === 0) cod = QB_SIN_IVA;
      else if(!cod){ cod = QB_SIN_IVA; avisos.push('base sin alícuota: va sin IVA'); }
      else if(f.alic !== 0.16) avisos.push('código de IVA del ' + Math.round(f.alic * 100) + '% por confirmar con el contador');
      lineas.push({ monto: f.base, codigo: cod, iva: cod === QB_SIN_IVA ? 0 : (typeof f.iva === 'number' ? f.iva : 0) });
    }
    if(!lineas.length){ lineas.push({ monto: _qbR2(f.total), codigo: QB_SIN_IVA, iva: 0 }); avisos.push('sin base ni IVA: va todo sin IVA'); }
    var fecha = _qbISO(f.fechaDoc), e0 = (g.egresos || [])[0] || {};
    lineas = _qbRepartirLineas(lineas, e0.reparto, avisos);
    bills.push({ numero: numero, proveedor: prov.nombreQB, fecha: fecha, vence: _qbMasDias(fecha, QB_DIAS_TERMINOS), cuenta: cuenta, desc: _qbTxt(g.concepto), lineas: lineas, avisos: avisos,
      monto: _qbR2(lineas.reduce(function(a, l){ return a + l.monto; }, 0)), iva: _qbR2(lineas.reduce(function(a, l){ return a + l.iva; }, 0)), clave: f.clave,
      registradoEn: e0.creadoEn || '', editadoEn: [e0.editadoEn, fi.actualizado].filter(Boolean).sort().pop() || '' });   // cuándo se anotó el gasto o se completó su factura, lo último ("solo lo nuevo")
  });
  return { bills: bills, sinProveedor: sinProveedor, notasCredito: notasCredito };
}

// Un gasto repartido en varias categorías (el contador, 10-nov-2026): cada línea de la factura (exento, base) se parte
// entre las categorías en la proporción de su monto, y cada parte va a la cuenta de su categoría. Los centavos del
// redondeo quedan en la primera (la principal), así la factura suma lo mismo que sin repartir.
function _qbRepartirLineas(lineas, reparto, avisos){
  var partes = (reparto || []).filter(function(x){ return x && x.categoria && +x.monto > 0; });
  if(partes.length < 2) return lineas;
  var total = partes.reduce(function(a, x){ return a + (+x.monto); }, 0), out = [];
  var cuentas = partes.map(function(x){ var cg = _qbCuentaGasto(x.categoria), av = 'categoría "' + cg.cuenta + '" sin cuenta de QuickBooks: recategorízalo o que el contador diga la cuenta'; if(!cg.ok && avisos.indexOf(av) < 0) avisos.push(av); return cg.cuenta; });
  var porParte = partes.map(function(){ return []; });
  lineas.forEach(function(l){
    var montos = partes.map(function(x){ return _qbR2(l.monto * (+x.monto) / total); }), ivas = partes.map(function(x){ return _qbR2(l.iva * (+x.monto) / total); });
    montos[0] = _qbR2(montos[0] + l.monto - montos.reduce(function(a, m){ return a + m; }, 0));
    ivas[0] = _qbR2(ivas[0] + l.iva - ivas.reduce(function(a, m){ return a + m; }, 0));
    partes.forEach(function(x, i){ if(montos[i] || ivas[i]) porParte[i].push({ monto: montos[i], codigo: l.codigo, iva: ivas[i], cuenta: cuentas[i] }); });
  });
  porParte.forEach(function(ls){ out = out.concat(ls); });
  return out;
}
function _qbFilasCompra(b){
  return b.lineas.map(function(l){ return [b.numero, b.proveedor, _qbMDY(b.fecha), _qbMDY(b.vence), QB_TERMINOS, '', '', l.cuenta || b.cuenta, b.desc, l.monto, l.codigo, l.iva, QB_MONEDA]; });
}

// ══════════════ TODO JUNTO (lo que se ve y lo que se exporta) ══════════════
function qbDatos(ctx){
  _qbPagosDe(ctx, '');   // el índice de pagos por crédito, una sola vez para todo
  var F = qbFacturas(ctx);
  var C = qbClientes(Object.assign({}, ctx, { credsFacturados: F.credsFacturados }));
  F.docs.concat(F.contado, F.porCuota ? F.cobros : []).forEach(function(d){ var x = C.porCred[String(d.cred)]; d.cliente = x ? x.nombreQB : ''; });
  var varios = F.docs.filter(function(d){ return (d.pagoIds || []).length > 1; }), viejos = F.abonos.filter(function(d){ return d.fecha < _qbMasDias(ctx.hoy || new Date().toISOString().slice(0, 10), -30); });
  var filasPorCuota = F.porCuota ? [
    { concepto: 'Una factura por cuota completada (el contador, 3-dic-2026): facturas de este mes que juntan varios cobros', estado: varios.length + ' · ' + varios.reduce(function(a, d){ return a + d.pagoIds.length; }, 0) + ' cobros' },
    { concepto: 'Abonos de este mes que todavía no completan su cuota (sin factura: van en la del cobro que la complete; su capital sí va al 07)', estado: F.abonos.length + ' · ' + fmt(_qbR2(F.abonos.reduce(function(a, d){ return a + d.cobrado; }, 0))) },
    { concepto: 'De esos, abonos con más de 30 días esperando', estado: viejos.length ? 'REVISAR: ' + viejos.length : 'OK' }
  ] : [];
  var docsCompra = lbComprasDocumentos(ctx.egresos || []);
  var P = qbProveedores(docsCompra, ctx.concesionarios);
  // En QuickBooks un nombre no puede ser a la vez cliente y proveedor: el proveedor lleva su RIF
  var nombresCli = {};
  C.filas.forEach(function(x){ nombresCli[_qbClaveNombre(x.nombreQB)] = 1; });
  var tambienClientes = P.filas.filter(function(x){ return nombresCli[_qbClaveNombre(x.nombreQB)]; });
  tambienClientes.forEach(function(x){ x.nombreQB = x.nombre + ' (' + (x.rif || 'PROVEEDOR') + ')'; });
  if(tambienClientes.length) P.filas.sort(function(a, b){ return a.nombreQB.localeCompare(b.nombreQB); });
  var B = qbCompras(docsCompra, ctx.periodo, P);
  var hay = {
    servicios: typeof _dfEsServicios === 'function' && (ctx.creds || []).some(function(c){ return c && !c.eliminado && _dfEsServicios(c); }),
    igtf: (ctx.facturas || []).some(function(f){ return f && !f.anulada && _qbR2(f.igtf) > 0; })
  };
  var servicios = QB_SERVICIOS.filter(function(s){ return !s.soloSiHay || hay[s.soloSiHay]; });
  var extras = servicios.filter(function(s){ return s.nuevo; });

  var filas = {
    clientes: C.filas.map(function(x){ return _qbFilaCliente(x, ctx.corte); }),
    servicios: (typeof QB_PLAN_SERVICIOS !== 'undefined' ? QB_PLAN_SERVICIOS.map(function(r){ return r.slice(); }) : servicios.filter(function(s){ return !s.nuevo; }).map(function(s){ return s.fila.slice(); })).concat(extras.map(function(s){ return s.fila.slice(); })),
    facturas: [].concat.apply([], F.docs.map(_qbFilasFactura)),
    contado: [].concat.apply([], F.contado.map(_qbFilasContado)),
    proveedores: P.filas.map(_qbFilaProveedor),
    compras: [].concat.apply([], B.bills.map(_qbFilasCompra))
  };

  var suma = function(arr, k){ return _qbR2((arr || []).reduce(function(a, x){ return a + (parseFloat(x[k]) || 0); }, 0)); };
  var cobrado = suma(F.docs, 'cobrado'), facturado = _qbR2(suma(F.docs, 'monto') + suma(F.docs, 'iva'));
  var cobradoCont = suma(F.contado, 'cobrado'), facturadoCont = _qbR2(suma(F.contado, 'monto') + suma(F.contado, 'iva'));
  var ivaExactoDe = function(docs){ return docs.every(function(d){ return d.lineas.every(function(l){ var s = _qbServicio(l.k); return !s.tasa || _qbR2(l.monto * s.tasa) === l.iva; }); }); };
  var ivaExacto = ivaExactoDe(F.docs), ivaExactoCont = ivaExactoDe(F.contado);
  var sinDeposito = F.contado.filter(function(d){ return !d.deposito.ok; });
  // Cobros del mes anotados o editados cuando el mes ya había terminado: si el contador ya importó ese mes, no los tiene
  var finMes = _qbFinMes(ctx.periodo), tardios = function(docs){ return docs.filter(function(d){ return (d.registrado && d.registrado > finMes) || (d.editado && d.editado > finMes); }); };
  var tardiosCred = tardios(F.docs), tardiosCont = tardios(F.contado);
  var ivaLibro = _qbR2((ctx.facturas || []).filter(function(f){ return f && !f.anulada && _lbEnPeriodo(f.fechaEmision, ctx.periodo); }).reduce(function(a, f){ return a + (parseFloat(f.iva) || 0); }, 0));
  var ok = function(c){ return c ? 'CUADRA' : 'REVISAR'; }, cuantos = function(n, mal){ return n ? (mal ? 'REVISAR: ' : '') + n : 'OK'; };
  // Las compras de motos del mes no van (la sede no las factura): se cuentan para que se vea de dónde sale la diferencia con Egresos
  var motosMes = (ctx.egresos || []).filter(function(e){ return e && !e.eliminado && !e.anuladoPorMoto && e.origenAuto === 'compra_moto' && _lbEnPeriodo(e.fecha, ctx.periodo); });
  var ctl = {
    clientes: [
      { concepto: 'Clientes con crédito', estado: String(C.filas.length) },
      { concepto: 'Con saldo por cobrar al ' + _qbDMY(ctx.corte), estado: String(C.filas.filter(function(x){ return x.saldo > 0; }).length) },
      { concepto: 'Saldo por cobrar total (cuotas que faltan según el motor contable)', estado: fmt(suma(C.filas, 'saldo')) },
      { concepto: 'Los créditos cancelados, cerrados, sin aprobar o creados después del corte no suman saldo', estado: 'OK' },
      { concepto: 'Créditos sin cuota o sin número de cuotas (su saldo es total − cobrado, como en Pagos)', estado: cuantos(C.sinCuota.length, true) },
      { concepto: 'Créditos sin cliente y con el nombre de dos personas distintas (ponles el cliente)', estado: cuantos(C.ambiguos.length, true) }
    ],
    servicios: [{ concepto: 'El catálogo del contador tal cual (01.Crear Servicios.xlsx del 10-nov-2026): ' + (typeof QB_PLAN_SERVICIOS !== 'undefined' ? QB_PLAN_SERVICIOS.length : 0) + ' servicios y categorías de gasto con su cuenta', estado: 'OK' }]
      .concat(extras.map(function(s){ return { concepto: s.fila[0] + ': ' + s.cambio, estado: 'AVISO' }; })),
    facturas: [
      { concepto: F.porCuota ? 'Todas las facturas del mes, en orden de número (una sola plantilla: ya no hay 04)' : 'Abonos del mes: cobros que no pagan cuotas completas (una factura por cada abono)', estado: F.docs.length + ' · ' + fmt(cobrado) },
      ].concat(F.porCuota ? [] : [{ concepto: 'Cobros de contado del mes (van en el 04, no aquí)', estado: F.contado.length + ' · ' + fmt(cobradoCont) },
      { concepto: 'Crédito (03) + Contado (04) = todos los cobros de cuotas del mes', estado: (F.docs.length + F.contado.length) + ' · ' + fmt(_qbR2(cobrado + cobradoCont)) }]).concat(filasPorCuota).concat([
      (qbSinCapitalActivo()
        ? { concepto: 'Lo facturado (ingresos + IVA) más el capital (va al 07, Control de financiamiento) es igual a lo cobrado', estado: ok(Math.abs(cobrado - facturado) < 0.005) + ' · facturado ' + fmt(_qbR2(facturado - suma(F.docs.map(function(d){ return { c: qbCapitalDe(d) }; }), 'c'))) + ' + capital ' + fmt(suma(F.docs.map(function(d){ return { c: qbCapitalDe(d) }; }), 'c')) }
        : { concepto: 'Lo facturado (montos + IVA) es igual a lo cobrado', estado: ok(Math.abs(cobrado - facturado) < 0.005) }),
      { concepto: 'El IVA de cada línea es el 16 % de su monto (si QuickBooks lo recalcula, da lo mismo)', estado: ok(ivaExacto) },
      { concepto: 'IVA del mes: 16 % del Pagasi Protect, por dentro de la cuota', estado: fmt(suma(F.docs, 'iva')) },
      { concepto: 'Con factura fiscal emitida (su N° va en la nota; el N° de la factura es el del pago)', estado: F.docs.filter(function(d){ return d.factura; }).length + ' de ' + F.docs.length },
      { concepto: 'IVA del mes en el Libro de Ventas (las facturas fiscales lo sacan del pago entero; incluye el contado)', estado: fmt(ivaLibro) },
      { concepto: 'IGTF de las facturas fiscales (va en su propia línea: no es ingreso)', estado: fmt(suma(F.docs, 'igtf')) },
      { concepto: 'Cobros que pagan más de una cuota sin ser cuotas completas (van aquí, a crédito)', estado: String(F.docs.filter(function(d){ return d.mixto; }).length) },
      { concepto: 'Cobros que el motor contable no aplica a ninguna cuota (el crédito ya estaba saldado): van aquí', estado: cuantos(F.docs.filter(function(d){ return d.sinAplicar; }).length, true) },
      { concepto: 'Cobros de este mes registrados o editados después de que terminó el mes (si ya lo importaste, revísalos en QuickBooks)', estado: cuantos(tardiosCred.length, true) },
      { concepto: 'Iniciales del mes (no van: no las financia Pagasi ni llevan Protect)', estado: F.iniciales.length + ' · ' + fmt(suma(F.iniciales, 'monto')) },
      { concepto: 'Cobros sin su crédito en el sistema (no se pueden facturar)', estado: cuantos(F.sinCredito.length, true) },
      { concepto: 'Repartidas sin la Nueva metodología (sin cuota, cuota bajo el 12 % o precio menor que la inicial)', estado: String(F.docs.filter(function(d){ return d.como === 'sin-protect'; }).length) }
    ]),
    contado: [
      { concepto: 'Cobros de contado del mes: cuotas completas pagadas de una sola vez (un recibo de venta por cobro)', estado: F.contado.length + ' · ' + fmt(cobradoCont) },
      { concepto: F.porCuota ? 'Facturas a crédito del mes (van en el 03)' : 'Abonos del mes (van en el 03, a crédito)', estado: F.docs.length + ' · ' + fmt(cobrado) },
      (qbSinCapitalActivo()
        ? { concepto: 'Lo facturado (ingresos + IVA) más el capital (va al 07, Control de financiamiento) es igual a lo cobrado', estado: ok(Math.abs(cobradoCont - facturadoCont) < 0.005) + ' · facturado ' + fmt(_qbR2(facturadoCont - suma(F.contado.map(function(d){ return { c: qbCapitalDe(d) }; }), 'c'))) + ' + capital ' + fmt(suma(F.contado.map(function(d){ return { c: qbCapitalDe(d) }; }), 'c')) }
        : { concepto: 'Lo facturado (montos + IVA) es igual a lo cobrado', estado: ok(Math.abs(cobradoCont - facturadoCont) < 0.005) }),
      { concepto: 'El IVA de cada línea es el 16 % de su monto (si QuickBooks lo recalcula, da lo mismo)', estado: ok(ivaExactoCont) },
      { concepto: 'IVA del mes: 16 % del Pagasi Protect, por dentro de la cuota', estado: fmt(suma(F.contado, 'iva')) },
      { concepto: 'Cuenta de depósito de QuickBooks según "Recibido en" (100% Banco, Binance, Efectivo)', estado: cuantos(sinDeposito.length, true) + (sinDeposito.length ? ' sin cuenta' : '') },
      { concepto: 'Cobros que pagan varias cuotas completas de una vez (un solo recibo con todo)', estado: String(F.contado.filter(function(d){ return d.cuotasPagadas > 1; }).length) },
      { concepto: 'Cobros con hasta ' + fmt(QB_TOLERANCIA_CONTADO) + ' de diferencia con la cuota (el cliente redondeó): cuentan como cuota completa', estado: String(F.contado.filter(function(d){ return Math.abs(d.redondeo) > 0.004; }).length) },
      { concepto: 'Liquidaciones anticipadas (un solo cobro que salda el crédito: van de contado)', estado: String(F.contado.filter(function(d){ return d.liquidacion; }).length) },
      { concepto: 'Cobros de este mes registrados o editados después de que terminó el mes (si ya lo importaste, revísalos en QuickBooks)', estado: cuantos(tardiosCont.length, true) },
      { concepto: 'Con factura fiscal emitida (su N° va en el Memo; el N° del recibo es el del pago)', estado: F.contado.filter(function(d){ return d.factura; }).length + ' de ' + F.contado.length },
      { concepto: 'IGTF de las facturas fiscales (va en su propia línea: no es ingreso)', estado: fmt(suma(F.contado, 'igtf')) }
    ],
    proveedores: [
      { concepto: 'Proveedores de los gastos (todos los meses)', estado: String(P.filas.length) },
      { concepto: 'Sedes (con teléfono, dirección y ciudad de su ficha)', estado: String(P.filas.filter(function(x){ return x.conc; }).length) },
      { concepto: 'RIF que no es RIF ("N/A", "0"…): van sin RIF; corrígelos en el Libro de Compras', estado: cuantos(P.rifMalos.length, true) },
      { concepto: 'Proveedores que también son clientes (en QuickBooks llevan su RIF en el nombre)', estado: String(tambienClientes.length) }
    ],
    compras: [
      { concepto: 'Facturas de proveedor del mes', estado: B.bills.length + ' · ' + fmt(_qbR2(suma(B.bills, 'monto') + suma(B.bills, 'iva'))) },
      { concepto: 'Gastos del mes sin proveedor (van como SIN PROVEEDOR: complétalos en el Libro de Compras)', estado: cuantos(B.sinProveedor.length, true) },
      { concepto: 'Gastos con una categoría sin cuenta de QuickBooks (recategorízalos)', estado: cuantos(B.bills.filter(function(b){ return b.avisos.some(function(a){ return /sin cuenta de QuickBooks/.test(a); }); }).length, true) },
      { concepto: 'Sin N° de factura del proveedor (van con EG- y el N° del gasto)', estado: String(B.bills.filter(function(b){ return b.avisos.indexOf('sin N° de factura del proveedor') > -1; }).length) },
      { concepto: 'Notas de crédito (no van aquí: en QuickBooks son créditos de proveedor)', estado: String(B.notasCredito.length) },
      { concepto: 'Compras de motos del mes (no van: la sede no le factura cada moto a PAGASI)', estado: motosMes.length + ' · ' + fmt(suma(motosMes, 'monto')) },
      { concepto: 'La nómina y las comisiones no son facturas de proveedor: no van', estado: 'OK' }
    ]
  };
  return { ctx: ctx, filas: filas, controles: ctl, clientes: C, facturas: F, proveedores: P, compras: B, servicios: servicios };
}

// ══════════════ ARCHIVOS ══════════════
// CSV como los del contador: ';', CRLF al final de cada línea y Windows-1252 (el 'º' de "Nº Factura" es el byte BA).
function _qbCampoCsv(v){
  var s = v == null ? '' : String(v);
  s = s.replace(/\r\n|\r|\n/g, ' ');
  return /[;"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function qbCsvTexto(enc, filas){ return [enc].concat(filas).map(function(r){ return r.map(_qbCampoCsv).join(';'); }).join('\r\n') + '\r\n'; }
function qbWin1252(texto){
  var s = String(texto == null ? '' : texto);
  if(s.normalize) s = s.normalize('NFC');
  var out = new Uint8Array(s.length), n = 0;
  for(var i = 0; i < s.length; i++){
    var c = s.charCodeAt(i);
    if(c >= 0xD800 && c <= 0xDBFF){ i++; out[n++] = 0x3F; continue; }   // fuera de Windows-1252: '?'
    if(c < 0x80 || (c >= 0xA0 && c <= 0xFF)) out[n++] = c;
    else out[n++] = _QB_CP1252[c] || 0x3F;
  }
  return out.subarray(0, n);
}

// La hoja de Excel: fila 1 los encabezados de la plantilla y desde la fila 2 los datos, sin títulos encima (QuickBooks
// lee la primera fila como encabezados). Las fechas del 01 y del 05 van como fecha de Excel, igual que en la plantilla.
function qbHoja(tipo, filas){
  var A = QB_ARCHIVOS[tipo], colFecha = { clientes: 12, proveedores: 12 }[tipo];
  return { name: A.hoja, cols: A.anchos, rows: [A.enc.map(function(h){ return { v: h, s: 'encabezado' }; })].concat(filas.map(function(r){
    return r.map(function(v, i){
      if(i === colFecha && v) return { v: _qbSerial(v), s: 'fecha' };
      if(typeof v === 'number' && A.montos.indexOf(i) > -1) return { v: v, s: 'montoSimple' };
      return v;
    });
  })) };
}

function _qbNombreArchivo(tipo, st){
  var A = QB_ARCHIVOS[tipo];
  if(tipo === 'clientes') return A.archivo + ' (corte ' + st.corte + ')';
  if(tipo === 'servicios' || tipo === 'proveedores') return A.archivo;
  return A.archivo + ' ' + st.periodo;
}
// QuickBooks no importa archivos de más de 1.000 líneas (el contador, 4-dic-2026): contando el encabezado, cada
// archivo lleva como mucho 1.000, y lo que pase sale solo en "… Parte 2", "… Parte 3". Un documento (una factura con
// sus líneas, un asiento con su debe y su haber) nunca se parte entre dos archivos: si no cabe entero, pasa al siguiente.
var QB_MAX_LINEAS = 1000;
function qbPartes(filas, claveDe, max){
  var tope = Math.max(1, (max || QB_MAX_LINEAS) - 1), grupos = [], ult = null;   // -1: la línea del encabezado
  (filas || []).forEach(function(r, i){
    var k = claveDe ? String(claveDe(r)) : 'f' + i;
    if(grupos.length && k === ult) grupos[grupos.length - 1].push(r); else { grupos.push([r]); ult = k; }
  });
  var partes = [[]];
  grupos.forEach(function(g){
    var p = partes[partes.length - 1];
    if(p.length && p.length + g.length > tope){ p = []; partes.push(p); }
    g.forEach(function(r){ p.push(r); });
  });
  return partes;
}
function _qbClaveDoc(tipo){
  if(tipo === 'facturas' || tipo === 'contado') return function(r){ return r[0]; };          // N° de factura, en todas sus líneas
  if(tipo === 'compras') return function(r){ return r[0] + '|' + r[1]; };                    // N° de factura + proveedor
  return null;                                                                               // una fila = un registro
}
function _qbNombreParte(nombre, i, n){ return n > 1 ? nombre + '. Parte ' + (i + 1) : nombre; }
function _qbDescargar(nombre, bytes, tipoMime){
  var blob = new Blob([bytes], { type: tipoMime }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
}

// ══════════════ REGISTRO DE DESCARGAS ══════════════
// El contador (2-nov-2026): "que refleje la última fecha de descarga de clientes, proveedores, facturas y egresos…
// que me indique cuál fue la última factura descargada, para que la actualización sea a partir de la siguiente".
// Cada descarga de un archivo (CSV o Excel) queda anotada en config/quickbooks: cuándo, quién, de qué período, cuántos
// documentos y hasta cuál llegó. Con eso la pantalla muestra la última descarga de cada archivo y, en el modo "solo lo
// nuevo", deja fuera lo que ya estaba en esa descarga: lo registrado o editado después de ella (y, si el registro no
// tiene hora de registro, lo fechado después). Nada de esto cambia los archivos: solo los filtra.
// { porClave: { 'facturas|2026-10': reg, 'clientes|2026-09-30': reg, 'servicios': reg }, porArchivo: { facturas: reg (la última
//   del archivo, de cualquier mes) }, historial: [reg…] }; null = todavía no se leyó
var _qbDescargas = null;
function _qbDescargasVacio(){ return { porClave: {}, porArchivo: {}, historial: [] }; }
function _qbDescargasDe(D){ return (D && D.descargas) || _qbDescargas || _qbDescargasVacio(); }
// La descarga que sirve de corte es la de ESTE archivo y ESTE período (03, 04 y 06): la de otro mes no cuenta, porque lo
// de este mes nunca estuvo en ella. Las fichas (01, 05) y el catálogo (02) se acumulan: cuenta la última del archivo (el
// corte del saldo del 01 se mueve con el mes y no define qué clientes ya están en QuickBooks). Una descarga hecha con
// búsqueda tampoco cuenta (era parcial): queda solo en el historial.
function _qbClaveDescarga(tipo, st){ return _qbPorMes(tipo) ? tipo + '|' + st.periodo : tipo; }
function _qbUltimaDescarga(D, tipo){
  var d = _qbDescargasDe(D), clave = _qbClaveDescarga(tipo, D.st), r = d.porClave[clave];
  if(!r || r.revisionPrecierre == null) return r || null;
  // Los Excel fiscales en Bs que figuraban como última descarga no son el corte del 03 en USD.
  return (d.historial || []).find(function(x){ return x.tipo === tipo && x.periodo === D.st.periodo && x.revisionPrecierre == null && !x.busqueda; }) || null;
}
function _qbUltimaDelArchivo(D, tipo){
  var d = _qbDescargasDe(D), r = d.porArchivo[tipo];
  if(!r || r.revisionPrecierre == null) return r || null;
  return (d.historial || []).find(function(x){ return x.tipo === tipo && x.revisionPrecierre == null && !x.busqueda; }) || null;
}
function _qbPonerDescarga(d, clave, reg){
  d.historial = [reg].concat(d.historial || []).slice(0, 100);
  if(reg.busqueda || reg.revisionPrecierre != null) return;
  d.porClave[clave] = reg; d.porArchivo[reg.tipo] = reg;
}
var _qbDescargasError = false;   // la última lectura de config/quickbooks falló (sin conexión): se avisa y se reintenta
function _qbCargarDescargas(){
  if(_qbDescargas || typeof DB === 'undefined' || !DB.getQuickbooks) return;
  _qbLeerDescargas(_qbDescargas = Object.assign(_qbDescargasVacio(), { cargando: true, locales: [] }));
}
function _qbLeerDescargas(local){
  DB.getQuickbooks().then(function(d){
    var leido = { porClave: (d && d.porClave) || {}, porArchivo: (d && d.porArchivo) || {}, historial: ((d && d.historial) || []).slice().reverse() };
    (local.locales || []).forEach(function(x){ _qbPonerDescarga(leido, x.clave, x.reg); });   // lo que se anotó mientras se leía
    _qbDescargas = leido; _qbDescargasError = false;
    _qbRepintarTodo();
  }).catch(function(){
    _qbDescargas = null; _qbDescargasError = true;   // la próxima pintada vuelve a leer; lo anotado quedó en la base (merge)
    if(typeof toast === 'function') toast('No se pudo leer el registro de descargas de QuickBooks (¿sin conexión?). Se vuelve a intentar al abrir la pestaña.', 'error');
    _qbRepintarTodo();
  });
}
// El registro de una descarga: qué archivo, en qué formato, cuándo, quién, de qué período, cuántos documentos y hasta
// cuál llegó (el último del archivo, en el orden en que sale: por fecha y N°)
function qbDescargaRegistro(tipo, formato, D, V, ahora, usuario){
  var A = QB_ARCHIVOS[tipo], filas = (V && V.filas) || [], ult = _qbUltimaDescarga(D, tipo), cantidad = 0, hasta = '';
  var docs = tipo === 'facturas' ? D.facturas.docs : (tipo === 'contado' ? D.facturas.contado : null);
  if(docs){
    var nums = {}; filas.forEach(function(r){ nums[r[0]] = 1; });
    var incl = docs.filter(function(d){ return nums[d.numero]; }), u = incl[incl.length - 1];
    cantidad = incl.length; if(u) hasta = u.numero + ' del ' + _qbDMY(u.fecha);
  } else if(tipo === 'compras'){
    var claves = {}; filas.forEach(function(r){ claves[r[0] + '|' + r[1]] = 1; });
    var inclB = D.compras.bills.filter(function(b){ return claves[b.numero + '|' + b.proveedor]; }), ub = inclB[inclB.length - 1];
    cantidad = inclB.length; if(ub) hasta = ub.numero + ' · ' + ub.proveedor + ' del ' + _qbDMY(ub.fecha);
  } else cantidad = filas.length;
  var nuevo = D.st.modo === 'nuevo' && !!ult;
  return { tipo: tipo, clave: _qbClaveDescarga(tipo, D.st), archivo: A.n + ' · ' + A.titulo, formato: formato, en: ahora || new Date().toISOString(), por: usuario || '',
    periodo: _qbPorMes(tipo) ? D.st.periodo : '', corte: tipo === 'clientes' ? D.st.corte : '', cantidad: cantidad, hasta: hasta,
    modo: nuevo ? 'nuevo' : 'todo', desde: nuevo ? ult.en : '', busqueda: String(D.st.q || '').trim() };
}
// Las claves de los documentos "nuevos" desde una descarga: registrados o editados después de ella; si el registro no
// tiene hora de registro (los viejos), cuenta su fecha. null = el archivo no se filtra (el catálogo 02).
function qbNuevosDesde(D, tipo, desde){
  if(!desde || tipo === 'servicios') return null;
  var fechaDesde = _qbFechaLocal(desde), out = {};
  // Sin hora de registro (los registros viejos) vale la fecha, y el mismo día de la descarga cuenta como nuevo: mejor un
  // documento repetido a la vista (QuickBooks avisa el N° duplicado) que uno perdido en silencio
  var nuevo = function(reg, edi, fecha){ return (!!reg && reg > desde) || (!!edi && edi > desde) || (!reg && !!fecha && fecha >= fechaDesde); };
  if(tipo === 'facturas' || tipo === 'contado'){ (tipo === 'facturas' ? D.facturas.docs : D.facturas.contado).forEach(function(d){ if(nuevo(d.registradoEn, d.editadoEn, d.fecha)) out[d.numero] = 1; }); return out; }
  if(tipo === 'compras'){ D.compras.bills.forEach(function(b){ if(nuevo(b.registradoEn, b.editadoEn, b.fecha)) out[b.numero + '|' + b.proveedor] = 1; }); return out; }
  if(tipo === 'clientes'){
    // Nuevo: su primer crédito es de después, o alguno de sus créditos se creó después (los créditos guardan "creado",
    // aunque su fecha sea anterior). Un cliente que ya está en QuickBooks no se repite solo porque tenga cobros nuevos.
    var creado = {}; (D.ctx.creds || []).forEach(function(c){ if(c && c.creado) creado[String(c.id)] = String(c.creado); });
    D.clientes.filas.forEach(function(x){
      if(nuevo('', '', String(x.primera || '').slice(0, 10)) || (x.creditos || []).some(function(id){ return creado[id] && creado[id] > desde; })) out[x.nombreQB] = 1;
    });
    return out;
  }
  if(tipo === 'proveedores'){
    // Nuevo: su primer gasto es de después, o tiene facturas nuevas en el 06 (cargadas después, aunque su fecha sea anterior)
    var nB = qbNuevosDesde(D, 'compras', desde), conFactura = {};
    D.compras.bills.forEach(function(b){ if(nB[b.numero + '|' + b.proveedor]) conFactura[b.proveedor] = 1; });
    D.proveedores.filas.forEach(function(x){ if(conFactura[x.nombreQB] || nuevo('', '', String(x.primera || x.desde || '').slice(0, 10))) out[x.nombreQB] = 1; });
    return out;
  }
  return out;
}
function _qbFechaLocal(iso){
  var d = iso ? new Date(iso) : null;
  if(!d || isNaN(d.getTime())) return '';
  var p = function(n){ return String(n).padStart(2, '0'); };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function _qbFechaHora(iso){
  var d = iso ? new Date(iso) : null;
  if(!d || isNaN(d.getTime())) return '';
  var p = function(n){ return String(n).padStart(2, '0'); };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
// El rótulo que pidió el contador (2-nov-2026): verde si ya se descargó a QuickBooks, gris si no
function _qbSello(r){
  return r ? '<span class="bdg b-g" style="font-size:10px">YA DESCARGADO A QUICKBOOKS</span>' : '<span class="bdg" style="font-size:10px;background:var(--surf2);color:var(--ink3)">NO DESCARGADO</span>';
}
// Borra el registro (solo administradores): para el día en que QuickBooks se reinicie y se migre de verdad, o si
// las descargas que hay fueron pruebas
function qbReiniciarDescargas(){
  if(!(typeof isAdminUser === 'function' && isAdminUser())){ toast('Solo un administrador puede reiniciar el registro', 'error'); return; }
  if(!confirm('¿Reiniciar el registro de descargas? Todos los archivos pasan a "NO DESCARGADO" y "Solo lo nuevo" vuelve a traer todo. Hazlo solo si lo descargado hasta ahora no se importó de verdad en QuickBooks.')) return;
  _qbDescargas = _qbDescargasVacio(); _qbDescargasError = false;
  if(typeof DB !== 'undefined' && DB.borrarDescargasQuickbooks) DB.borrarDescargasQuickbooks();
  toast('Registro de descargas reiniciado: todo queda como no descargado', 'success');
  _qbRepintarTodo();
}
function _qbDescargaTexto(r){
  if(!r) return 'todavía no se ha descargado';
  var que = { clientes: ['cliente', 'clientes'], proveedores: ['proveedor', 'proveedores'], servicios: ['servicio', 'servicios'], compras: ['factura de proveedor', 'facturas de proveedor'], contado: ['recibo', 'recibos'], facturas: ['factura', 'facturas'] }[r.tipo] || ['documento', 'documentos'];
  return _qbFechaHora(r.en) + (r.por ? ' · ' + r.por : '') + ' · ' + String(r.formato || '').toUpperCase() + (r.periodo ? ' · ' + _lbPeriodoVE(r.periodo) : '') + (r.corte ? ' · corte ' + _qbDMY(r.corte) : '')
    + ' · ' + r.cantidad + ' ' + que[r.cantidad === 1 ? 0 : 1] + (r.hasta ? ' · hasta ' + r.hasta : '') + (r.modo === 'nuevo' ? ' · solo lo nuevo desde el ' + _qbFechaHora(r.desde) : '') + (r.busqueda ? ' · búsqueda "' + r.busqueda + '"' : '');
}
// Anota la descarga en la memoria viva (no en la foto que trae D: "Descargar los 6" comparte el mismo D para los seis) y en
// la base campo por campo, con merge, para que dos personas con la pestaña abierta no se pisen el registro
function _qbAnotarDescarga(tipo, formato, D, V){
  var reg = qbDescargaRegistro(tipo, formato, D, V, new Date().toISOString(), (typeof S !== 'undefined' && S.currentUser && S.currentUser.nombre) || '');
  var clave = _qbClaveDescarga(tipo, D.st);
  if(!_qbDescargas){   // la lectura falló o no se hizo: se anota igual y se vuelve a leer para mezclar
    _qbDescargas = Object.assign(_qbDescargasVacio(), { cargando: true, locales: [] });
    if(typeof DB !== 'undefined' && DB.getQuickbooks) _qbLeerDescargas(_qbDescargas);
  }
  _qbPonerDescarga(_qbDescargas, clave, reg);
  if(_qbDescargas.cargando) _qbDescargas.locales.push({ clave: clave, reg: reg });
  D.descargas = _qbDescargas;
  if(typeof DB !== 'undefined' && DB.anotarDescargaQuickbooks) DB.anotarDescargaQuickbooks(reg.busqueda ? '' : clave, reg);
  _qbRepintarTodo();
  return reg;
}
// Lo que estaba en una descarga y se eliminó después ya no sale en ningún modo: el contador tiene que anularlo en
// QuickBooks. Solo lo que de verdad fue al archivo: cobros confirmados con su crédito, del archivo que les tocaba (03 o
// 04, según el monto), y gastos que el Libro de Compras incluía; y registrados antes de la descarga (lo anotado y borrado
// después nunca se bajó)
function _qbEliminadosTras(D, tipo, desde){
  var ctx = D.ctx, antesDe = function(x){ return !x.creadoEn || x.creadoEn <= desde; }, out = [];
  if(tipo === 'compras'){
    (ctx.egresos || []).forEach(function(e){
      if(!e || !e.eliminado || !e.eliminadoEn || e.eliminadoEn <= desde || !_lbEnPeriodo(e.fecha, D.st.periodo) || !antesDe(e)) return;
      var doc = lbComprasDocumentos([Object.assign({}, e, { eliminado: false })])[0];
      if(!doc) return;
      var f = doc.fiscal || {};
      out.push(_qbDMY(e.fecha) + ' · ' + (f.numero ? 'factura ' + _qbTxt(f.numero) : 'EG-' + e.id) + (f.proveedor ? ' · ' + _qbTxt(f.proveedor) : '') + ' · ' + _qbTxt(e.concepto || '') + ' · ' + fmt(e.monto) + ' · eliminado el ' + _qbFechaHora(e.eliminadoEn) + (e.eliminadoRazon ? ' (' + e.eliminadoRazon + ')' : ''));
    });
    return out;
  }
  var credPorId = {}; (ctx.creds || []).forEach(function(c){ if(c) credPorId[String(c.id)] = c; });
  (ctx.pagos || []).forEach(function(p){
    if(!p || !p.eliminado || !p.eliminadoEn || p.eliminadoEn <= desde || p.estado !== 'confirmado' || _qbEsInicial(p) || !_lbEnPeriodo(p.fecha, D.st.periodo) || !antesDe(p)) return;
    var c = credPorId[String(p.cred || p.creditoId)]; if(!c) return;
    var t = _qbTipoCobro(p, _qbR2(p.monto), _qbVencimientos(c, _qbPagosDe(ctx, c.id)).cuota, 1);
    if(!qbPorCuotaActivo() && (tipo === 'contado') !== !!t.contado) return;
    out.push(_qbDMY(p.fecha) + ' · ' + p.id + ' · ' + c.id + ' · ' + fmt(p.monto) + ' · eliminado el ' + _qbFechaHora(p.eliminadoEn) + (p.eliminadoRazon ? ' (' + p.eliminadoRazon + ')' : ''));
  });
  return out;
}
// Las facturas de proveedor corregidas después de la descarga salen en "solo lo nuevo" como si fueran nuevas; el contador
// necesita saber qué decían antes para editar o anular la que ya importó
function _qbCorregidosTras(D, desde){
  var out = [], r2 = function(v){ return (v === '' || v == null) ? null : _qbR2(v); };
  (D.ctx.egresos || []).forEach(function(e){
    if(!e || e.eliminado || !_lbEnPeriodo(e.fecha, D.st.periodo)) return;
    (e.historial || []).forEach(function(h){
      if(!h || !h.en || h.en <= desde || !h.antes) return;
      var a = h.antes, fa = a.fiscal || {}, fn = e.fiscal || {}, cambios = [];
      if(_qbTxt(fa.numero) !== _qbTxt(fn.numero)) cambios.push('N° ' + (_qbTxt(fa.numero) || '—') + ' → ' + (_qbTxt(fn.numero) || '—'));
      if(_qbClaveNombre(fa.proveedor) !== _qbClaveNombre(fn.proveedor)) cambios.push('proveedor ' + (_qbTxt(fa.proveedor) || '—') + ' → ' + (_qbTxt(fn.proveedor) || '—'));
      if(Math.abs((parseFloat(a.monto) || 0) - (parseFloat(e.monto) || 0)) > 0.005) cambios.push('monto ' + fmt(a.monto) + ' → ' + fmt(e.monto));
      if(a.fecha && e.fecha && a.fecha !== e.fecha) cambios.push('fecha ' + _qbDMY(a.fecha) + ' → ' + _qbDMY(e.fecha));
      if(r2(fa.base) !== r2(fn.base) || r2(fa.iva) !== r2(fn.iva) || r2(fa.exento) !== r2(fn.exento)) cambios.push('base, IVA o exento');
      if(!cambios.length) return;
      out.push(_qbDMY(e.fecha) + ' · EG-' + e.id + ' · ' + _qbTxt(e.concepto || '') + ' · corregido el ' + _qbFechaHora(h.en) + (h.por ? ' por ' + _qbTxt(h.por) : '') + ': ' + cambios.join(', '));
    });
  });
  return out;
}

// ══════════════ PANTALLA ══════════════
function _qbEstado(){
  if(!S.qbPeriodo){ var d = new Date(); S.qbPeriodo = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  if(!S.qbCorte) S.qbCorte = _qbFinMesAnterior(S.qbPeriodo);
  if(!S.qbVista || !QB_ARCHIVOS[S.qbVista] || _qbOrden().indexOf(S.qbVista) < 0) S.qbVista = 'facturas';
  return { periodo: S.qbPeriodo, corte: S.qbCorte, vista: S.qbVista, q: S.qbQ || '', modo: S.qbModo === 'nuevo' ? 'nuevo' : 'todo' };
}
function _qbCalcular(){
  var st = _qbEstado();
  var D = qbDatos({ creds: S.creds || [], pagos: S.pagos || [], clientes: S.clientes || [], facturas: S.facturas || [], egresos: S.egresos || [],
    motos: S.motos || [], concesionarios: S.concesionarios || [], periodo: st.periodo, corte: st.corte, nros: qbCorrelativoActivo() ? (_qbNros || {}) : {} });
  D.st = st; D.empresa = (typeof getEmpresa === 'function' ? getEmpresa() : {}) || {}; D.descargas = _qbDescargasDe(null);
  return D;
}
// Lo de la vista elegida, con la búsqueda y el modo "solo lo nuevo" aplicados: lo que se ve es lo que se exporta (como
// en los libros). En las facturas (03, 04 y 06) se eligen facturas enteras: si algo de una factura coincide, van todas
// sus líneas.
function _qbVer(D, tipo){
  var filas = D.filas[tipo], q = String(D.st.q || '').trim();
  var ult = D.st.modo === 'nuevo' ? _qbUltimaDescarga(D, tipo) : null, nuevos = ult ? qbNuevosDesde(D, tipo, ult.en) : null;
  var norm = function(s){ return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase(); }, Q = norm(q);
  var porDoc = _qbPorMes(tipo), clave = function(r){ return tipo === 'compras' ? r[0] + '|' + r[1] : r[0]; }, docs = [];
  filas.forEach(function(r){ var u = docs[docs.length - 1]; if(porDoc && u && u.k === clave(r)) u.filas.push(r); else docs.push({ k: clave(r), filas: [r] }); });
  var elegidos = docs.filter(function(d){ return (!nuevos || nuevos[d.k]) && (!Q || norm(d.filas.map(function(r){ return r.join(' '); }).join(' ')).indexOf(Q) > -1); });
  return { filas: [].concat.apply([], elegidos.map(function(d){ return d.filas; })), filtrado: !!(Q || nuevos), nuevo: !!nuevos, desde: ult ? ult.en : '', docs: elegidos.length, totalDocs: docs.length };
}

function _qbTablaHtml(D, tipo, V){
  var A = QB_ARCHIVOS[tipo];
  var th = 'padding:6px 7px;border:1px solid var(--rim);font-size:9.5px;font-weight:800;text-align:center;vertical-align:middle;line-height:1.25;background:var(--gs);color:var(--ink2);white-space:nowrap';
  var celda = function(v, i){
    var esMonto = A.montos.indexOf(i) > -1;
    var txt = v === '' || v == null ? '' : (esMonto && typeof v === 'number' ? fmt(v) : ((tipo === 'clientes' || tipo === 'proveedores') && i === 12 ? _qbDMY(v) : _lbEsc(v)));
    return '<td style="padding:5px 7px;border:1px solid var(--rim2);font-size:11px;' + (esMonto || typeof v === 'number' ? 'text-align:right;font-family:var(--fd);' : '') + 'white-space:nowrap">' + txt + '</td>';
  };
  var marcado = tipo === 'servicios' ? D.servicios.reduce(function(m, s){ m[s.fila[0]] = !!(s.nuevo || s.cambio); return m; }, {}) : {};
  var cuerpo = V.filas.map(function(r){
    var estilo = (tipo === 'servicios' && marcado[r[0]]) ? 'background:rgba(245,158,11,.08)' : (((tipo === 'facturas' || tipo === 'contado') && r[1]) || tipo === 'compras' ? 'border-top:2px solid var(--rim)' : '');
    return '<tr style="' + estilo + '">' + r.map(celda).join('') + '</tr>';
  }).join('');
  var vacio = !V.filas.length ? '<tr><td colspan="' + A.enc.length + '" style="padding:22px;text-align:center;color:var(--ink3);font-size:12px">'
    + (D.st.q ? 'Nada coincide con la búsqueda.' : V.nuevo ? 'Nada nuevo desde la última descarga (' + _lbEsc(_qbFechaHora(V.desde)) + ').' : { clientes: 'No hay clientes con crédito.', servicios: '', facturas: 'No hay abonos (cobros a crédito) en ' + _lbPeriodoVE(D.st.periodo) + '.', contado: 'No hay cobros de contado (cuotas completas pagadas de una vez) en ' + _lbPeriodoVE(D.st.periodo) + '.', proveedores: 'Ningún gasto tiene proveedor todavía. Se completan en el Libro de Compras.', compras: 'No hay facturas de proveedor en ' + _lbPeriodoVE(D.st.periodo) + '.' }[tipo]) + '</td></tr>' : '';
  var tot = '';
  var sumCol = function(i){ return _qbR2(V.filas.reduce(function(a, r){ return a + (typeof r[i] === 'number' ? r[i] : 0); }, 0)); };
  var cols = { facturas: [9, 11], contado: [10, 12], compras: [9, 11], clientes: [11] }[tipo];
  if(cols){
    tot = '<tr>' + A.enc.map(function(h, i){
      var td = 'padding:7px;border:1px solid var(--rim);font-weight:800;background:rgba(16,185,129,.08);font-size:11px;';
      if(i === cols[0] - 1) return '<td style="' + td + 'text-align:right">TOTALES</td>';
      if(cols.indexOf(i) > -1) return '<td style="' + td + 'text-align:right;font-family:var(--fd);white-space:nowrap">' + fmt(sumCol(i)) + '</td>';
      return '<td style="' + td + '"></td>';
    }).join('') + '</tr>';
  }
  return '<div style="overflow-x:auto;border:1px solid var(--rim);border-radius:10px"><table id="qb-tabla-' + tipo + '" style="border-collapse:collapse;width:100%"><thead><tr>'
    + A.enc.map(function(h){ return '<th style="' + th + '">' + _lbEsc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + (vacio || cuerpo) + tot + '</tbody></table></div>';
}

// Los cobros del período anotados o editados cuando el mes ya había cerrado (los mismos que cuenta el control)
function _qbTardios(D, docs){
  var fin = _qbFinMes(D.st.periodo);
  return docs.filter(function(d){ return (d.registrado && d.registrado > fin) || (d.editado && d.editado > fin); })
    .map(function(d){ return _qbDMY(d.fecha) + ' · ' + d.numero + ' · ' + d.cred + ' · ' + fmt(d.cobrado) + (d.registrado > fin ? ' · registrado el ' + _qbDMY(d.registrado) : ' · editado el ' + _qbDMY(d.editado)); });
}
function _qbListaHtml(titulo, items){
  if(!items.length) return '';
  return '<details style="margin-top:10px"><summary style="cursor:pointer;font-size:12px;font-weight:800;color:var(--amber)">' + _lbEsc(titulo) + ' (' + items.length + ')</summary>'
    + '<ul style="margin:8px 0 0 18px;font-size:11.5px;color:var(--ink2);line-height:1.6">' + items.map(function(t){ return '<li>' + _lbEsc(t) + '</li>'; }).join('') + '</ul></details>';
}

function _qbCuerpoHtml(D){
  D = D || _qbCalcular();
  var tipo = D.st.vista, A = QB_ARCHIVOS[tipo], V = _qbVer(D, tipo);
  var estadoHtml = function(e){ var mal = /^(REVISAR|AVISO)/.test(e); return '<b style="color:' + (mal ? (e === 'AVISO' ? 'var(--amber)' : 'var(--red)') : 'var(--ink)') + '">' + _lbEsc(e) + '</b>'; };
  var controles = '<table style="width:100%;border-collapse:collapse;font-size:11.5px"><thead><tr><th style="padding:7px 8px;border:1px solid var(--rim);background:var(--gs);font-size:10px;text-align:left">Control</th><th style="padding:7px 8px;border:1px solid var(--rim);background:var(--gs);font-size:10px;text-align:right">Resultado</th></tr></thead><tbody>'
    + D.controles[tipo].map(function(c){ return '<tr><td style="padding:6px 8px;border:1px solid var(--rim2)">' + _lbEsc(c.concepto) + '</td><td style="padding:6px 8px;border:1px solid var(--rim2);text-align:right;white-space:nowrap">' + estadoHtml(c.estado) + '</td></tr>'; }).join('')
    + '</tbody></table>';
  var listas = '';
  if(tipo === 'clientes'){
    listas += _qbListaHtml('Créditos sin cuota o sin número de cuotas', D.clientes.sinCuota.map(function(c){ return c.id + ' · ' + _qbTxt(c.cli); }));
    listas += _qbListaHtml('Créditos con el nombre de dos personas distintas', D.clientes.ambiguos.map(function(c){ return c.id + ' · ' + _qbTxt(c.cli); }));
  }
  if(tipo === 'facturas'){
    listas += _qbListaHtml('Cobros sin su crédito', D.facturas.sinCredito.map(function(p){ return _qbDMY(p.fecha) + ' · ' + p.id + ' · crédito ' + (p.cred || '—') + ' · ' + fmt(p.monto); }));
    listas += _qbListaHtml('Cobros que pagan más de una cuota sin ser cuotas completas', D.facturas.docs.filter(function(d){ return d.mixto; }).map(function(d){ return _qbDMY(d.fecha) + ' · ' + d.numero + ' · ' + d.cred + ' · cuotas ' + d.cuotas.join(', ') + ' · ' + fmt(d.cobrado); }));
    listas += _qbListaHtml('Cobros registrados o editados después de que terminó el mes', _qbTardios(D, D.facturas.docs));
  }
  if(tipo === 'contado'){
    listas += _qbListaHtml('Cobros sin cuenta de QuickBooks para el depósito (su "Recibido en" no es 100% Banco, Binance ni Efectivo)', D.facturas.contado.filter(function(d){ return !d.deposito.ok; }).map(function(d){ return _qbDMY(d.fecha) + ' · ' + d.numero + ' · ' + d.cred + ' · recibido en "' + d.deposito.cuenta + '" · ' + fmt(d.cobrado); }));
    listas += _qbListaHtml('Cobros registrados o editados después de que terminó el mes', _qbTardios(D, D.facturas.contado));
  }
  if(tipo === 'proveedores') listas += _qbListaHtml('RIF que no es RIF', D.proveedores.rifMalos);
  if(tipo === 'compras'){
    listas += _qbListaHtml('Gastos sin proveedor (van como SIN PROVEEDOR)', D.compras.sinProveedor.map(function(f){ return _qbDMY(f.fechaDoc) + ' · ' + (f.concepto || '') + ' · ' + fmt(f.total); }));
    listas += _qbListaHtml('Notas de crédito', D.compras.notasCredito.map(function(f){ return _qbDMY(f.fechaDoc) + ' · ' + f.nombre + ' · ' + (f.ndnc || '') + ' · ' + fmt(f.total); }));
    listas += _qbListaHtml('Facturas con algo por revisar', D.compras.bills.filter(function(b){ return b.avisos.length; }).map(function(b){ return b.numero + ' · ' + b.proveedor + ': ' + b.avisos.join('; '); }));
  }
  var nota = {
    clientes: 'Balance de Apertura = lo que cada cliente debe al ' + _qbDMY(D.st.corte) + ' (fecha de corte): las cuotas que le faltan con los pagos hechos hasta ese día, con el mismo motor contable de Pagos. Un cliente sin saldo va con el balance y la fecha en blanco. Las cuotas que se cobren después del corte ya están dentro de ese saldo: si también se importan los cobros de después del corte (03 y 04), en QuickBooks hay que aplicarlos contra ese saldo (las facturas del 03 como pago del saldo; los recibos del 04 no lo rebajan por sí solos).',
    servicios: 'El catálogo del contador tal cual (su 02. Servicios.xlsx): servicios de ingreso y categorías de gasto con su cuenta. Lo marcado en amarillo no estaba en su catálogo. Las facturas (03) y los recibos (04) usan exactamente estos nombres.',
    facturas: 'A crédito van los abonos: los cobros que no pagan cuotas completas (convenios, mora: varios pagos a una cuota). Una factura por cada abono, partida como en la Nueva metodología: Cartera de financiamiento (lo que recupera del precio de la moto), Intereses (12 % anual, sin IVA) y Pagasi Protect, con el IVA del 16 % por dentro. Lo facturado (montos + IVA) es igual a lo cobrado. N° = el correlativo de la factura (en PAGASI 26; si no, el del cobro) · Fecha Factura = la del cobro · Service Date = el vencimiento de la cuota que pagó. El pago de estas facturas se registra aparte en QuickBooks. Si un mes ya se importó y después se registró o editó un cobro de ese mes, el control de abajo lo cuenta: revísalo allá antes de volver a importar.',
    contado: 'De contado van los cobros que pagan una o varias cuotas completas de una sola vez (la mayoría; con hasta ' + fmt(QB_TOLERANCIA_CONTADO) + ' de diferencia por redondeo) y las liquidaciones anticipadas. Un recibo de venta por cobro, con las mismas líneas de la factura y la cuenta de QuickBooks donde entró el dinero según el "Recibido en" del pago (100% Banco, Binance o Efectivo): el cobro y su depósito quedan en un solo movimiento. N° = el correlativo de la factura (en PAGASI 26; si no, el del cobro) · fecha = la del cobro · Memo = contrato y factura fiscal · Service Date = el vencimiento de la cuota que pagó. Si un mes ya se importó y después se registró o editó un cobro de ese mes, el control de abajo lo cuenta.',
    proveedores: 'Los proveedores salen de los datos fiscales de cada gasto (Libro de Compras). Las compras de motos no van: la sede no le factura cada moto a PAGASI. Si un gasto trae el RIF o el nombre de una sede, la ficha toma su teléfono, dirección y ciudad. Fe. Creación = la de la sede o la del primer gasto.',
    compras: 'Los gastos del mes con factura de proveedor (por su fecha), como en el Libro de Compras de ' + _lbPeriodoVE(D.st.periodo) + ': la parte exenta va en una línea "' + QB_SIN_IVA + '" y la base en otra con su IVA. La cuenta (*Account) es la de la categoría del gasto en el plan del contador. Las compras de motos, la nómina y las comisiones no van.'
  }[tipo];
  var ult = _qbUltimaDescarga(D, tipo), ultArch = _qbUltimaDelArchivo(D, tipo), porMes = _qbPorMes(tipo), que = 'este período';
  if(ult && (tipo === 'facturas' || tipo === 'contado')) listas += _qbListaHtml('Cobros de este archivo eliminados después de la última descarga (anúlalos en QuickBooks)', _qbEliminadosTras(D, tipo, ult.en));
  if(ult && tipo === 'compras'){
    listas += _qbListaHtml('Gastos eliminados después de la última descarga (anula sus facturas en QuickBooks)', _qbEliminadosTras(D, 'compras', ult.en));
    listas += _qbListaHtml('Facturas corregidas después de la última descarga (edita o anula en QuickBooks la que ya importaste)', _qbCorregidosTras(D, ult.en));
  }
  var lineaDesc = _qbSello(ult) + ' ' + (ult ? '<b>Última descarga' + (porMes ? ' de ' + que : '') + ':</b> ' + _lbEsc(_qbDescargaTexto(ult))
    : '<b>' + (porMes ? 'Este período todavía no se ha descargado' : 'Todavía no se ha descargado') + '</b>' + (ultArch ? ' · última del archivo: ' + _lbEsc(_qbDescargaTexto(ultArch)) : ''));
  return ((tipo === 'facturas' || tipo === 'contado') ? _qbNrosAvisoHtml(D) : '')
    + (_qbDescargasError ? '<div style="margin:0 0 8px;padding:8px 11px;border-radius:8px;background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.35);font-size:11.5px;color:var(--ink2)"><b>No se pudo leer el registro de descargas</b> (¿sin conexión?): lo que se ve es solo lo de esta sesión. Se vuelve a intentar al abrir la pestaña.</div>' : '')
    + (V.nuevo ? '<div style="margin:0 0 8px;padding:8px 11px;border-radius:8px;background:rgba(37,99,235,.07);font-size:11.5px;color:var(--ink2)"><b>Solo lo nuevo</b> desde la última descarga de este archivo' + (porMes ? ' y ' + que : '') + ' (' + _lbEsc(_qbFechaHora(V.desde)) + '): ' + V.docs + ' de ' + V.totalDocs + '. Los totales y lo que se exporta son solo de lo que se ve.</div>'
      : (D.st.modo === 'nuevo' && tipo !== 'servicios' ? '<div style="margin:0 0 8px;padding:8px 11px;border-radius:8px;background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.35);font-size:11.5px;color:var(--ink2)"><b>Solo lo nuevo:</b> ' + (porMes ? que : 'este archivo') + ' todavía no se ha descargado, así que se muestra todo.</div>' : ''))
    + (V.filtrado && D.st.q ? '<div style="margin:0 0 8px;padding:8px 11px;border-radius:8px;background:rgba(37,99,235,.07);font-size:11.5px;color:var(--ink2)">Filtrado: los totales y lo que se exporta son solo de lo que se ve.</div>' : '')
    + '<div class="ch" style="flex-wrap:wrap;gap:10px;margin-bottom:8px"><div><div class="ct" style="font-size:14px">' + A.n + '. ' + _lbEsc(A.titulo) + '</div><div class="cs">' + _lbEsc(nota) + '</div>'
    +   '<div style="font-size:11px;margin-top:4px;color:' + (ult ? 'var(--ink2)' : 'var(--ink3)') + '">' + lineaDesc + '</div></div>'
    +   '<div style="display:flex;gap:6px;margin-left:auto;flex-wrap:wrap">'
    +     (A.fmt === 'csv' ? '<button class="btn btn-p btn-sm" onclick="qbExportar(\'' + tipo + '\',\'csv\')">⬇ CSV para QuickBooks</button>' : '')
    +     '<button class="btn ' + (A.fmt === 'csv' ? 'btn-g' : 'btn-p') + ' btn-sm" onclick="qbExportar(\'' + tipo + '\',\'excel\')">⬇ Excel</button>'
    +     (tipo === 'compras' ? '<button class="btn btn-p btn-sm" onclick="qbZipFacturasProveedor()" title="Un PDF por cada factura, todos dentro de un zip, para subirlos a QuickBooks">🗜 ZIP: un PDF por factura</button>' : '')
    +     '<button class="btn btn-g btn-sm" onclick="qbExportar(\'' + tipo + '\',\'pdf\')">📄 PDF</button></div></div>'
    + ((tipo === 'facturas' || tipo === 'contado' || tipo === 'compras') && typeof cierreBarraHtml === 'function' ? cierreBarraHtml(D.st.periodo) : '')
    + (tipo === 'facturas' ? '<details id="qb-detalle-facturas"><summary style="cursor:pointer;font-size:12px;font-weight:800;padding:8px 0">Ver / ocultar tabla de facturas (' + V.docs + ')</summary>' : '')
    + _qbTablaHtml(D, tipo, V)
    + (tipo === 'facturas' ? '</details>' : '')
    + '<div style="margin-top:14px"><div style="font-size:12px;font-weight:800;margin-bottom:6px">CONTROLES</div>' + controles + listas + '</div>'
    + ((tipo === 'facturas' || tipo === 'contado') && typeof qbControlHtml === 'function' ? '<div style="margin-top:16px">' + qbControlHtml(D) + '</div>' : '');   // 07, Control de financiamiento (solo PAGASI 26)
}

function _renderQuickBooks(){
  _qbCargarDescargas();   // la primera vez lee config/quickbooks y repinta cuando llega
  _qbCargarNros();        // y los números de factura correlativos (solo PAGASI 26)
  var st = _qbEstado(), emp = (typeof getEmpresa === 'function' ? getEmpresa() : {}) || {};
  var D = _qbCalcular();
  var descargas = _qbOrden().map(function(t){
    var r = _qbUltimaDelArchivo(D, t);
    return '<tr><td style="padding:5px 8px;border-bottom:1px solid var(--rim2);white-space:nowrap;font-weight:700">' + QB_ARCHIVOS[t].n + ' · ' + _lbEsc(QB_ARCHIVOS[t].titulo) + '</td><td style="padding:5px 8px;border-bottom:1px solid var(--rim2);color:' + (r ? 'var(--ink2)' : 'var(--ink3)') + '">' + _qbSello(r) + ' ' + _lbEsc(_qbDescargaTexto(r)) + '</td></tr>';
  }).join('');
  var admin = typeof isAdminUser === 'function' && isAdminUser();
  var chips = _qbOrden().map(function(t){
    var A = QB_ARCHIVOS[t], n = t === 'facturas' ? D.facturas.docs.length : (t === 'contado' ? D.facturas.contado.length : (t === 'compras' ? D.compras.bills.length : D.filas[t].length)), act = st.vista === t;
    return '<button class="btn ' + (act ? 'btn-p' : 'btn-g') + ' btn-sm" style="padding:6px 11px" onclick="qbVista(\'' + t + '\')">' + A.n + ' · ' + _lbEsc(A.titulo) + ' <span style="opacity:.75">(' + n + ')</span></button>';
  }).join('');
  return '<div id="qb-panel"><div class="card" style="margin-bottom:14px">'
    + '<div class="ch" style="flex-wrap:wrap;gap:10px"><div><div class="ct">Exportar a QuickBooks</div><div class="cs">Las plantillas de importación del contador, llenas con los datos del sistema · cifras en dólares (USD)</div></div>'
    +   '<div style="display:flex;gap:6px;margin-left:auto"><button class="btn btn-p btn-sm" onclick="qbDescargarTodo()">⬇ Descargar los ' + _qbOrden().length + ' archivos</button></div></div>'
    + '<div style="display:grid;grid-template-columns:auto 1fr;gap:2px 14px;font-size:12px;margin:2px 0 12px;padding:10px 12px;background:var(--gs);border-radius:9px">'
    +   '<span style="color:var(--ink3)">Empresa</span><b>' + _lbEsc(emp.nombre || '') + '</b>'
    +   '<span style="color:var(--ink3)">RIF</span><b>' + _lbEsc(emp.rif || '—') + '</b></div>'
    + '<div class="fgr" style="gap:10px;align-items:end;flex-wrap:wrap">'
    +   '<div class="fg" style="min-width:150px"><label>Período de las facturas (03, 04 y 06)</label><input class="fi" id="qb-periodo" type="month" value="' + st.periodo + '" onchange="qbPeriodo(this.value)"></div>'
    +   '<div class="fg" style="min-width:150px"><label>Corte del saldo de clientes (01)</label><input class="fi" id="qb-corte" type="date" value="' + st.corte + '" onchange="qbCorte(this.value)"></div>'
    +   '<div class="fg" style="min-width:230px"><label>Qué incluir</label><select class="fs" id="qb-modo" onchange="qbModo(this.value)"><option value="todo"' + (st.modo === 'todo' ? ' selected' : '') + '>Todo</option><option value="nuevo"' + (st.modo === 'nuevo' ? ' selected' : '') + '>Solo lo nuevo desde la última descarga de cada archivo</option></select></div>'
    +   '<div class="fg" style="flex:1;min-width:200px"><label>Buscar</label><input class="fi" id="qb-buscar" placeholder="Buscar por cliente, proveedor, RIF, N° de factura o contrato…" value="' + _lbEsc(st.q) + '" oninput="qbBuscar(this.value)"></div>'
    + '</div>'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px">' + chips + '</div>'
    + '<details open style="margin-top:12px"><summary style="cursor:pointer;font-size:12px;font-weight:800">Qué ya se descargó a QuickBooks</summary>'
    +   '<table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:6px"><tbody>' + descargas + '</tbody></table>'
    +   '<div style="font-size:10.5px;color:var(--ink3);margin-top:6px">Se anota cada vez que se baja un CSV, un Excel o el zip de PDF del 06 (el PDF para leer no cuenta). Con "Solo lo nuevo" cada archivo deja fuera lo que ya estaba en su última descarga del mismo período: lo registrado o editado después de ella. Una descarga con búsqueda es parcial y no cuenta como corte.'
    +   (admin ? ' <a href="javascript:void(0)" onclick="qbReiniciarDescargas()" style="font-weight:700;color:var(--red)">Reiniciar el registro (nada se ha migrado todavía)</a>' : '') + '</div></details></div>'
    + '<div class="card" style="margin-bottom:14px"><div id="qb-cuerpo">' + _qbCuerpoHtml(D) + '</div></div></div>';
}
function _qbRepintar(){ var el = document.getElementById('qb-cuerpo'); if(el) el.innerHTML = _qbCuerpoHtml(); }
// Vuelve a pintar el panel entero (llega la lectura del registro, se anota una descarga) sin perder lo que el usuario
// tenía: los <details> abiertos y el foco y el cursor en el buscador
function _qbRepintarTodo(){
  var el = (typeof document !== 'undefined') ? document.getElementById('qb-panel') : null;
  if(!el){ if(typeof _impRepintarPeriodo === 'function') _impRepintarPeriodo(); return; }
  var abiertos = [].map.call(el.querySelectorAll('details'), function(d){ return d.open; });
  var buscar = document.getElementById('qb-buscar'), foco = !!buscar && document.activeElement === buscar, pos = foco ? buscar.selectionStart : 0, val = foco ? buscar.value : null;
  el.outerHTML = _renderQuickBooks();
  var el2 = document.getElementById('qb-panel');
  if(!el2) return;
  [].forEach.call(el2.querySelectorAll('details'), function(d, i){ if(abiertos[i]) d.open = true; });
  if(foco){ var b2 = document.getElementById('qb-buscar'); if(b2){ if(val != null) b2.value = val; b2.focus(); try { b2.setSelectionRange(pos, pos); } catch(e){} } }
}
function qbVista(t){ if(QB_ARCHIVOS[t]){ S.qbVista = t; nav('reportes'); } }
function qbModo(v){ S.qbModo = v === 'nuevo' ? 'nuevo' : 'todo'; nav('reportes'); }
function qbPeriodo(v){
  if(!/^\d{4}-\d{2}$/.test(v)) return;
  var corteDef = S.qbCorte === _qbFinMesAnterior(S.qbPeriodo);   // si el corte era el de siempre, se mueve con el mes
  S.qbPeriodo = v; if(corteDef) S.qbCorte = _qbFinMesAnterior(v);
  nav('reportes');
}
function qbCorte(v){ if(/^\d{4}-\d{2}-\d{2}$/.test(v)){ S.qbCorte = v; nav('reportes'); } }
var _qbBuscarT = null;
function qbBuscar(v){ S.qbQ = v; clearTimeout(_qbBuscarT); _qbBuscarT = setTimeout(_qbRepintar, 180); }

// ══════════════ EXPORTAR ══════════════
function qbHtmlPdf(D, tipo, V){
  var A = QB_ARCHIVOS[tipo], emp = D.empresa || {};
  var th = 'border:1px solid #9ca3af;padding:3px 3px;font-size:6.6px;font-weight:800;text-align:center;vertical-align:middle;background:#f2f2f2;color:#111;text-transform:none;letter-spacing:0';
  var td = 'border:1px solid #cbd5e1;padding:2px 3px;font-size:7px;color:#111';
  var h = '<div style="font-size:10.5px;line-height:1.5;margin-bottom:8px"><b style="font-size:12.5px">' + _lbEsc(emp.nombre || '') + '</b><br>RIF: ' + _lbEsc(emp.rif || '') + '<br><b>QUICKBOOKS · ' + A.n + '. ' + _lbEsc(A.titulo.toUpperCase()) + '</b><br>'
    + (tipo === 'clientes' ? 'Balance de apertura al <b>' + _qbDMY(D.st.corte) + '</b>' : (_qbPorMes(tipo) ? 'Período: <b>' + _lbPeriodoVE(D.st.periodo) + '</b>' : 'Catálogo'))
    + ' · Cifras en dólares (USD)' + (V.nuevo ? '<br><i>Solo lo nuevo desde la descarga del ' + _lbEsc(_qbFechaHora(V.desde)) + ' (' + V.docs + ' de ' + V.totalDocs + ')</i>' : '') + (D.st.q ? '<br><i>Filtrado por: ' + _lbEsc(D.st.q) + '</i>' : '') + '</div>';
  h += '<table style="border-collapse:collapse;width:100%;table-layout:auto"><thead><tr>' + A.enc.map(function(x){ return '<th style="' + th + '">' + _lbEsc(x) + '</th>'; }).join('') + '</tr></thead><tbody>'
    + V.filas.map(function(r){ return '<tr>' + r.map(function(v, i){
        var num = typeof v === 'number', fecha = (tipo === 'clientes' || tipo === 'proveedores') && i === 12;
        return '<td style="' + td + ';white-space:nowrap' + (num ? ';text-align:right' : '') + '">' + (v === '' || v == null ? '' : (num && A.montos.indexOf(i) > -1 ? _qbMonto(v) : (fecha ? _qbDMY(v) : _lbEsc(v)))) + '</td>'; }).join('') + '</tr>'; }).join('')
    + '</tbody></table>';
  h += '<div style="margin-top:12px;break-inside:avoid"><div style="font-size:9px;font-weight:800;margin-bottom:4px">CONTROLES</div><table style="border-collapse:collapse;width:100%">'
    + D.controles[tipo].map(function(c){ return '<tr><td style="' + td + '">' + _lbEsc(c.concepto) + '</td><td style="' + td + ';font-weight:800;text-align:right;white-space:nowrap;color:' + (/^REVISAR/.test(c.estado) ? '#b91c1c' : '#111') + '">' + _lbEsc(c.estado) + '</td></tr>'; }).join('')
    + '</table></div>';
  return h;
}

// ══════════════ 06 EN PDF: UN DOCUMENTO POR FACTURA, TODOS EN UN ZIP ══════════════
// El contador (10-nov-2026): "necesito que al bajar la relación de las facturas de proveedores, genere un documento por
// factura… yo le subo todos los pdf a QuickBooks y él reconoce los proveedores y los montos… el formato de moneda sea
// 1,234.56". Adam: "si hay 1000 facturas, 1000 documentos… un solo zip". Cada PDF lleva texto de verdad (no una imagen),
// para que QuickBooks lo lea. Se arma a mano, sin librerías: una página carta con Helvetica.
function _qbMonto(n){ var p = (Math.round((Number(n) || 0) * 100) / 100).toFixed(2).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1]; }   // 1,234.56
function _qbPdfTxt(s){   // texto de PDF solo con ASCII: lo demás va en octal (WinAnsi), así el archivo pesa lo que mide
  return String(s == null ? '' : s).replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7E]/g, function(ch){
    var c = ch.charCodeAt(0); return c >= 0xA0 && c <= 0xFF ? '\\' + c.toString(8) : (c < 0x20 ? ' ' : '?'); });
}
// Anchos de Helvetica (del espacio a la ~), para medir y partir el texto de cada celda
var _QB_HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,
  667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,
  556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
function _qbPdfAncho(s, tam, negrita){ s = String(s); var w = 0; for(var i = 0; i < s.length; i++){ var c = s.charCodeAt(i); w += c >= 32 && c <= 126 ? _QB_HELV[c - 32] : 600; } return w * tam / 1000 * (negrita ? 1.07 : 1); }
function _qbPdfPartir(s, ancho, tam){   // parte un texto en líneas que caben en "ancho" puntos
  var out = [], l = '';
  String(s == null ? '' : s).split(/\s+/).filter(Boolean).forEach(function(w){
    while(_qbPdfAncho(w, tam) > ancho && w.length > 1){ var n = w.length - 1; while(n > 1 && _qbPdfAncho(w.slice(0, n), tam) > ancho) n--; if(l){ out.push(l); l = ''; } out.push(w.slice(0, n)); w = w.slice(n); }
    var j = l ? l + ' ' + w : w;
    if(_qbPdfAncho(j, tam) > ancho && l){ out.push(l); l = w; } else l = j;
  });
  if(l) out.push(l);
  return out;
}
// El PDF de UNA factura de proveedor para que QuickBooks lo lea al subirlo. El contador (13-nov-2026): con el membrete
// de Pagasi arriba, QuickBooks a veces tomaba a Pagasi por el proveedor, y no separaba el gasto del IVA. Ahora el
// documento es SOLO la tabla, sin logo, sin nombre ni RIF de la empresa, sin título ni período, y con los nombres de
// columna que él pidió para que QuickBooks registre dos movimientos: el gasto (Category + LineAmount) y el IVA
// (Category2 + LineAmount2, a la cuenta 1113004 IVA CREDITO FISCAL). Una línea sin IVA deja Category2 y LineAmount2 vacíos.
// Esto es solo el PDF del zip: el CSV, el Excel y el PDF de lista del 06 siguen con las columnas de la plantilla.
var QB_PDF_CUENTA_IVA = '1113004 IVA CREDITO FISCAL';
var QB_PDF_COLUMNAS = { '*Account': 'Category', '*LineTaxCode': 'Category2', 'LineTaxAmount': 'LineAmount2' };
function qbPdfFilasFactura(b){   // { enc, filas } tal como salen en el PDF
  var A = QB_ARCHIVOS.compras;
  return { enc: A.enc.map(function(e){ return QB_PDF_COLUMNAS[e] || e; }),
    filas: _qbFilasCompra(b).map(function(r){ var x = r.slice(), conIva = typeof x[11] === 'number' && x[11] > 0; x[10] = conIva ? QB_PDF_CUENTA_IVA : ''; if(!conIva) x[11] = ''; return x; }) };
}
// b: una factura de qbCompras
function qbPdfFactura(b){
  var A = QB_ARCHIVOS.compras, ops = [];
  var t = function(x, y, txt, tam, negrita){ ops.push('0.07 0.07 0.07 rg BT /' + (negrita ? 'F2' : 'F1') + ' ' + tam + ' Tf ' + (+x).toFixed(2) + ' ' + (+y).toFixed(2) + ' Td (' + _qbPdfTxt(txt) + ') Tj ET'); };
  // la tabla: una fila de encabezados y las líneas de la factura, con los montos como 1,234.56
  var W = [44, 96, 44, 44, 28, 34, 26, 88, 84, 48, 100, 52, 44], TAM = 6.5, ALTO = 8, y = 572;
  var fila = function(celdas, cab){
    var lineas = celdas.map(function(c, i){ var l = _qbPdfPartir(c.txt, W[i] - 6, TAM * (cab ? 1.07 : 1)); return l.length ? l : ['']; });
    var h = Math.max.apply(null, lineas.map(function(l){ return l.length; })) * ALTO + 5, x = 30;
    celdas.forEach(function(c, i){
      ops.push((cab ? '0.95 0.95 0.95 rg 0.61 0.64 0.69 RG' : '1 1 1 rg 0.80 0.84 0.88 RG') + ' 0.5 w ' + x + ' ' + (y - h) + ' ' + W[i] + ' ' + h + ' re B');
      lineas[i].forEach(function(l, k){
        var a = _qbPdfAncho(l, TAM, cab), tx = cab ? x + (W[i] - a) / 2 : (c.der ? x + W[i] - 3 - a : x + 3);
        t(tx, y - 8 - k * ALTO, l, TAM, cab);
      });
      x += W[i];
    });
    y -= h;
  };
  var F = qbPdfFilasFactura(b);
  fila(F.enc.map(function(e){ return { txt: e }; }), true);
  F.filas.forEach(function(r){ fila(r.map(function(v, i){ var num = typeof v === 'number'; return { txt: v === '' || v == null ? '' : (num && A.montos.indexOf(i) > -1 ? _qbMonto(v) : String(v)), der: num }; })); });
  var cont = ops.join('\n');
  var objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Length ' + cont.length + ' >>\nstream\n' + cont + '\nendstream'];
  var pdf = '%PDF-1.4\n', pos = [];
  objs.forEach(function(o, i){ pos.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  var xref = pdf.length;
  pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + pos.map(function(n){ return ('0000000000' + n).slice(-10) + ' 00000 n \n'; }).join('')
    + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return pdf;
}
// Los PDF de lo que se ve en el 06 (respeta "solo lo nuevo" y la búsqueda): [{ name, data }]
function qbPdfsCompras(D, V){
  var ver = {}, usados = {};
  V.filas.forEach(function(r){ ver[r[0] + '|' + r[1]] = 1; });
  return ((D.compras || {}).bills || []).filter(function(b){ return ver[b.numero + '|' + b.proveedor]; }).map(function(b){
    var base = (b.proveedor + ' - Factura ' + b.numero).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110) || 'Factura';
    var n = usados[base.toUpperCase()] = (usados[base.toUpperCase()] || 0) + 1;
    return { name: base + (n > 1 ? ' (' + n + ')' : '') + '.pdf', data: qbPdfFactura(b) };
  });
}
function qbZipFacturasProveedor(D){
  D = D || _qbCalcular();
  var V = _qbVer(D, 'compras'), archivos = qbPdfsCompras(D, V);
  if(!archivos.length){ if(typeof toast === 'function') toast('No hay facturas de proveedor para descargar', 'error'); return; }
  _qbDescargar(_qbNombreArchivo('compras', D.st) + ' (' + archivos.length + ' PDF).zip', new Blob(_zipStore(archivos)), 'application/zip');
  _qbAnotarDescarga('compras', 'zip', D, V);
  if(typeof toast === 'function') toast(archivos.length + ' PDF en un zip: uno por factura', 'success');
}

function qbExportar(tipo, formato, D){
  D = D || _qbCalcular();
  var A = QB_ARCHIVOS[tipo], V = _qbVer(D, tipo), nombre = _qbNombreArchivo(tipo, D.st);
  if(formato !== 'pdf' && (tipo === 'facturas' || tipo === 'contado') && qbCorrelativoActivo()){
    var sinN = _qbNros ? (tipo === 'facturas' ? D.facturas.docs : D.facturas.contado).filter(function(d){ return d.sinNumero; }).length : -1;
    if(sinN){ toast(sinN < 0 ? 'Todavía no se leyeron los números de factura: espera un momento y vuelve a bajar el ' + A.n : 'El ' + A.n + ' tiene ' + sinN + ' cobro' + (sinN === 1 ? '' : 's') + ' sin N° de factura: numéralos primero (botón "Numerar facturas")', 'error'); return; }
  }
  // Los archivos que le entran a QuickBooks (CSV y Excel) quedan anotados como descarga; el PDF es para leer
  if(formato === 'csv' || formato === 'excel'){
    var partes = qbPartes(V.filas, _qbClaveDoc(tipo));
    partes.forEach(function(filas, i){
      setTimeout(function(){
        var nom = _qbNombreParte(nombre, i, partes.length);
        if(formato === 'csv') _qbDescargar(nom + '.csv', qbWin1252(qbCsvTexto(A.enc, filas)), 'text/csv;charset=windows-1252');
        else xlsxEscribir(nom + '.xlsx', [qbHoja(tipo, filas)]);
      }, i * 500);
    });
    if(partes.length > 1 && typeof toast === 'function') toast('El ' + A.n + ' tiene ' + V.filas.length + ' líneas: sale en ' + partes.length + ' archivos de máximo ' + QB_MAX_LINEAS + ' (el navegador puede pedir permiso para bajar varios)', 'success');
    _qbAnotarDescarga(tipo, formato, D, V); return;
  }
  _abrirVentanaImpresion('QuickBooks · ' + A.n + '. ' + A.titulo + (_qbPorMes(tipo) ? ' ' + _lbPeriodoVE(D.st.periodo) : ''), qbHtmlPdf(D, tipo, V), { horizontal: true });
}
// Los 6 en el formato de cada plantilla (el navegador puede pedir permiso para bajar varios archivos)
function qbDescargarTodo(){
  var D = _qbCalcular();
  D.st = Object.assign({}, D.st, { q: '' });   // los 6 completos, aunque haya una búsqueda puesta
  _qbOrden().forEach(function(t, i){ setTimeout(function(){ qbExportar(t, QB_ARCHIVOS[t].fmt === 'csv' ? 'csv' : 'excel', D); }, i * 700); });
  if(typeof toast === 'function') toast('Bajando los ' + _qbOrden().length + ' archivos…', 'success');
}

if(typeof module !== 'undefined' && module.exports) module.exports = { qbPartirPago: qbPartirPago, qbLineas: qbLineas, qbSaldoCredito: qbSaldoCredito, qbClientes: qbClientes, qbFacturas: qbFacturas,
  qbProveedores: qbProveedores, qbCompras: qbCompras, qbDatos: qbDatos, qbPartes: qbPartes, qbCsvTexto: qbCsvTexto, qbWin1252: qbWin1252, qbHoja: qbHoja, QB_ARCHIVOS: QB_ARCHIVOS, QB_SERVICIOS: QB_SERVICIOS,
  qbDescargaRegistro: qbDescargaRegistro, qbNuevosDesde: qbNuevosDesde, qbLineasArchivo: qbLineasArchivo, qbSinNumerar: qbSinNumerar, qbAgruparCobros: qbAgruparCobros, qbFacturasSinNumerar: qbFacturasSinNumerar, qbCobroQueFactura: qbCobroQueFactura, qbPorCuotaActivo: qbPorCuotaActivo, qbNumerarPlan: qbNumerarPlan, _qbNroTxt: _qbNroTxt, _qbNroUltimo: _qbNroUltimo, qbCorrelativoActivo: qbCorrelativoActivo, qbPdfFactura: qbPdfFactura, qbPdfFilasFactura: qbPdfFilasFactura, qbPdfsCompras: qbPdfsCompras, _qbMonto: _qbMonto };
