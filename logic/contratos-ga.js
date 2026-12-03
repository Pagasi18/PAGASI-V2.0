// ══════════════════════════════════════════════════════════════════════════
// CONTRATO DE FINANCIAMIENTO CON GARANTÍAS Y GASTO ADMINISTRATIVO
// (versión del abogado del 17-nov-2026, «Aceptación Anticipada», + anexo «USD únicamente» del 24-nov;
//  desde el 2-dic-2026, «USD Consolidado»: el anexo de dólares pasa a la 3.14 y la 3.15;
//  desde el 3-dic-2026, «Revisión fiscal»: cambia la cuenta. Ver más abajo cada una)
// ══════════════════════════════════════════════════════════════════════════
// Es el contrato v3 (contratos-protect.js) revisado por el abogado:
//   · sale el Programa «Pagasi Protect» y todo lo del GPS (dispositivos, apagado remoto,
//     geolocalización, 11.3 y 11.7); en su lugar va el GASTO ADMINISTRATIVO (cláusula 2 y Anexo B);
//   · entra la 3.20: ajuste de cuotas con aceptación anticipada del Comprador;
//   · entra la 3.14 bis, en hoja firmada aparte: la deuda se paga solo en dólares;
//   · lo demás es igual: 12 % anual sistema francés, mora 3 % desde el día 6, 5 días de gracia.
// Las cláusulas que no cambiaron son copia literal de las del v3; las que cambiaron traen el texto
// del abogado tal cual. La comparación palabra por palabra con el documento recibido se hizo a mano al
// montarlo; tests/t_contrato_ga.js guarda la huella del cuerpo para que ningún cambio pase sin verse.
//
// 24-nov-2026, Adam: «este va a ser el contrato nuevo... quiero que lo montes». El documento que mandó
// ese día («USD únicamente») es el mismo del 17-nov, palabra por palabra, más UNA hoja: el anexo
// contractual «Pago exclusivo en dólares estadounidenses» (3.14 bis), que va firmado aparte.
//
// DESDE CUÁNDO Y DÓNDE: lo imprimen los créditos con fecha del 24-nov-2026 en adelante
// (_CONTRATO_GA_DESDE), y solo fuera de PAGASI 18: el documento es de PAGASI 26 y la 18 ya no vende.
// Va por la FECHA DEL CRÉDITO, esté o no marcado como firmado: un crédito anterior conserva la hoja
// que firmó (Protect) aunque le marquen la firma después. _contratoVersionDe() pregunta aquí
// (_contratoGaLeToca) antes que nada, salvo que el crédito traiga su versión grabada.
//
// Sigue sin respuesta del abogado: el desglose del Anexo B (salen renglones para llenar), si el GPS
// va en hoja aparte y la fianza (con fiador se conserva la cláusula 14 del v3 con el nombre cambiado).
//
// La cuenta es la misma del v3 (_protectFinanzas): la cuota ya la fijó el sistema; se despeja el
// Monto Financiado que esa cuota amortiza al 12 % y el Gasto Administrativo es lo que sobra entre
// ese monto y el saldo del precio que no cubrió la inicial.
var _CONTRATO_GA_DESDE = '2026-11-24';
// ── «USD Consolidado» (1-dic-2026) ──────────────────────────────────────
// Adam: «necesito que cambiemos el contrato otra vez... esta vez lo revisó el abogado y todo». El
// documento nuevo («Contrato_Pagasi_USD_Consolidado») es el mismo, palabra por palabra, salvo que la
// hoja suelta «Pago exclusivo en dólares» (3.14 bis) DESAPARECE: su contenido quedó dentro del cuerpo.
//   · 3.14 «Moneda del Contrato y de Pago»: el dólar es moneda de cuenta y de pago; bolívares u otra
//     moneda solo con autorización previa y escrita de Pagasi para ese pago;
//   · 3.15: un solo medio de pago, la cuenta custodia en dólares (banco, número y el WhatsApp para el
//     comprobante salen de Configuración → Empresa); ya no se listan bolívares, Pago Móvil ni billetera;
//   · 3.20 (a): los pagos en bolívares «autorizados o exigidos por norma imperativa» y «la Sección 3.14».
// Sigue siendo la versión 'ga' (misma opción del desplegable, mismas cuentas, mismos anexos A–D): lo
// único que cambia es el texto, y va por la FECHA DEL CRÉDITO, igual que el resto. Un crédito del
// 24-nov al día anterior al corte conserva la hoja que firmó, con su anexo de dólares. El corte es el
// día siguiente a la publicación (se publicó de noche): los créditos del 1-dic ya habían firmado.
// Si a un crédito ya firmado le cambian la «Fecha de inicio» cruzando el corte, cambia de hoja: el
// contenido es el mismo (lo que decía el anexo está ahora en la 3.14 y la 3.15).
var _CONTRATO_GA_CONSOLIDADO_DESDE = '2026-12-02';
function _gaConsolidado(c){
  var f = String((c && c.fecha) || '').slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(f) && f >= _CONTRATO_GA_CONSOLIDADO_DESDE;
}
// ── «Revisión fiscal» (abogado, 2-dic-2026) ─────────────────────────────
// Adam: «necesito cambiar el contrato otra vez», con este encargo: «cuando hemos subido contratos se cambian
// todos los viejos retroactivamente; con este fuera importante que no ocurra eso: que solo cambien hacia
// adelante». Esta vez cambia la CUENTA, no solo el texto:
//   · el principal es SOLO el saldo del vehículo (precio − inicial) y solo él paga el 12 % anual;
//   · el Gasto Administrativo pasa a ser un precio alzado, fuera del monto financiado y sin intereses,
//     «más IVA» (16 %), repartido en las cuotas;
//   · la cuota del cliente NO cambia: lo que la cuota trae por encima del principal y su interés es el
//     Gasto Administrativo con su IVA por dentro (base = resto ÷ 1,16), la misma regla que ya usan
//     Finanzas, QuickBooks y la factura digital (Adam, 23-sep-2026);
//   · cambian 1.1, 2, 3.3–3.5, 3.8, 3.12, 3.13, 3.16, 3.18, toda la 3.20 (ajuste del gasto por desfase
//     entre el INPC y la tasa BCV), la 9.4 y los Anexos A (tabla con principal, interés, gasto e IVA) y B.
// Lo imprimen los créditos desde _CONTRATO_GA_FISCAL_DESDE. Los anteriores conservan su texto Y SU CUENTA
// (la de _protectFinanzas, que aquí no se toca).
//
// PARA QUE NADA CAMBIE HACIA ATRÁS, tres candados:
//   1. Cada variante vive entera en este archivo y la decide la fecha del crédito (_gaVarianteDe).
//   2. EL SELLO: cada crédito nuevo nace con `contratoVersion` y `contratoTexto` grabados (_gaSelloNuevo,
//      desde logic/creditos.js al crearlo; logic/aprobaciones.js se lo pone, con la fecha DEL CRÉDITO, a
//      la solicitud que no lo traiga). El sello manda sobre la fecha, y la revisión fiscal solo la imprime
//      quien lleva su sello: un crédito anterior no puede pasar a la cuenta nueva ni cambiándole la fecha.
//   3. tests/t_contrato_ga.js guarda la huella del texto de cada variante (y del v3): si una letra de un
//      contrato viejo cambia, la prueba falla.
var _CONTRATO_GA_FISCAL_DESDE = '2026-12-03';
var _GA_TEXTOS = ['anexo', 'consolidado', 'fiscal'];
var _GA_IVA = 0.16;
// Qué texto le toca a un crédito: 'anexo' (24-nov, con su hoja de dólares), 'consolidado' (2-dic) o 'fiscal'.
// La revisión fiscal SOLO la lleva el crédito que nació con ella (su sello lo dice). Un crédito sin sello
// —todos los anteriores a este cambio, y también uno creado desde una pestaña vieja sin recargar— NUNCA
// pasa a la cuenta nueva, le pongan la fecha que le pongan: sigue por su fecha, hasta el consolidado.
function _gaVarianteDe(c){
  var sello = String((c && c.contratoTexto) || '').trim();
  if(_GA_TEXTOS.indexOf(sello) > -1) return sello;
  var f = String((c && c.fecha) || '').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(f)) return 'anexo';
  return f >= _CONTRATO_GA_CONSOLIDADO_DESDE ? 'consolidado' : 'anexo';
}
// Lo que se graba en un crédito al nacer, según SU fecha. null = no se graba nada (PAGASI 18, una fecha
// que no se entiende, o anterior al 24-nov): ese crédito sigue las reglas de siempre.
function _gaSelloNuevo(fecha){
  var f = String(fecha || '').slice(0,10);
  if(!_contratoGaLeToca({ fecha: f })) return null;
  return { contratoVersion: 'ga', contratoTexto: f >= _CONTRATO_GA_FISCAL_DESDE ? 'fiscal' : (f >= _CONTRATO_GA_CONSOLIDADO_DESDE ? 'consolidado' : 'anexo') };
}
// Y para un crédito que ya existe y no tiene sello (una solicitud que se aprueba): se le graba lo que YA imprimía,
// ni más ni menos. Si nació sin sello (antes de este cambio, o desde una pestaña sin recargar) no pasa a la
// revisión fiscal por aprobarse: se queda con el contrato que se le venía mostrando.
function _gaSelloDe(c){
  if(!c || !_contratoGaLeToca(c)) return null;
  if(_GA_TEXTOS.indexOf(String(c.contratoTexto || '').trim()) > -1) return null;
  return { contratoVersion: 'ga', contratoTexto: _gaVarianteDe(c) };
}
// La cuenta de la «Revisión fiscal». La cuota ya la fijó el sistema (c.cuotaQ) y no se toca: de cada cuota,
// una parte fija amortiza el principal al 12 % anual (sistema francés) y el resto es el Gasto Administrativo
// con su IVA por dentro. Cada fila se redondea a centavos y los totales del contrato son la suma de las filas.
function _gaFiscalFinanzas(c){
  var r2 = function(x){ return Math.round((Number(x) || 0) * 100) / 100; };
  var precio  = parseFloat(c.precio||0) || 0;
  var inicial = r2(parseFloat(c.ini)||0);
  var cuota   = parseFloat(c.cuotaQ||c.cuota||0) || 0;
  var n       = parseInt(c.totalCuotas||0,10) || ((parseInt(c.plazo||0,10)||12)*2);
  var i       = _PROTECT_I;                               // 12 % anual, períodos de 15 días, año de 360
  var principal = r2(precio - inicial); if(principal < 0) principal = 0;
  var pago = principal > 0 ? r2(principal * i / (1 - Math.pow(1+i, -n))) : 0;   // principal + interés de cada cuota
  var filas = [], saldo = principal, ini = c.fecha ? new Date(c.fecha+'T12:00:00') : new Date();
  var tCap = 0, tInt = 0, tGasto = 0, tIva = 0, tTotal = 0;
  for(var k=1; k<=n; k++){
    var interes = r2(saldo * i);
    var capital = (k===n) ? r2(saldo) : r2(pago - interes);
    if(capital > saldo) capital = r2(saldo);
    saldo = (k===n) ? 0 : r2(saldo - capital);
    var resto = r2(cuota - capital - interes); if(resto < 0) resto = 0;   // por si la cuota fuera menor que el 12 %
    var gasto = r2(resto / (1 + _GA_IVA)), iva = r2(resto - gasto);
    var total = r2(capital + interes + gasto + iva);
    tCap = r2(tCap + capital); tInt = r2(tInt + interes); tGasto = r2(tGasto + gasto); tIva = r2(tIva + iva); tTotal = r2(tTotal + total);
    filas.push({ n:k, fecha:new Date(ini.getTime() + k*15*24*60*60*1000), capital:capital, interes:interes, gasto:gasto, iva:iva, cuota:total, saldo:saldo, saldoGasto:0 });
  }
  var sg = tGasto;
  filas.forEach(function(f, j){ sg = (j === filas.length - 1) ? 0 : r2(sg - f.gasto); f.saldoGasto = sg; });
  // Si la cuota no alcanza para el principal y su interés (o no hay cuota), o si no queda principal que financiar
  // (inicial ≥ precio, o un precio mal guardado), las cifras no pueden cuadrar: el documento lo dice en rojo
  // arriba, para que nadie lo firme así. `descuadre` dice cuál de las dos cosas ('cuota' | 'principal' | '').
  var descuadre = !(principal > 0) ? 'principal' : ((!(cuota > 0) || pago > r2(cuota) + 0.004) ? 'cuota' : '');
  return { precio:precio, inicial:inicial, principal:principal, saldoPrecio:principal, pago:pago, cuota:cuota, n:n,
           capital:tCap, intereses:tInt, gasto:tGasto, iva:tIva, MTA:tTotal, filas:filas, dias:n*15, descuadre:descuadre };
}
// ¿Esta compañía firma el contrato nuevo? Todas menos PAGASI 18.
function _contratoGaAqui(){
  return !(typeof _esLaBaseDe18==='function' && _esLaBaseDe18());
}
// ¿A este crédito le toca el contrato nuevo? Por su fecha, firmado o no.
function _contratoGaLeToca(c){
  if(!c || !_contratoGaAqui()) return false;
  var f = String(c.fecha||'').slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(f) && f >= _CONTRATO_GA_DESDE;
}
// La opción del desplegable «Tipo de documento» (modules/contratos.js). Va al final de la lista y
// sale ELEGIDA cuando al crédito que la pantalla trae puesto (el primero) le toca este contrato: así
// «Descargar PDF» nunca saca una hoja que no es la del crédito por no haber pasado por «Vista Previa».
function _gaOpcionHtml(c){
  if(!_contratoGaAqui()) return '';
  var d = _CONTRATO_GA_DESDE.split('-'), M = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  var desde = parseInt(d[2],10)+'-'+M[parseInt(d[1],10)-1]+'-'+d[0];
  var elegida = (c && typeof _contratoVersionDe==='function' && _contratoVersionDe(c)==='ga') ? ' selected' : '';
  return '<option value="ga"'+elegida+'>Gasto Administrativo y pago en dólares — el que se firma desde el '+desde+'</option>';
}

function _gaDatos(credId){
  var D = _protectDatos(credId); if(!D) return null;
  D.gasto = D.protect;            // mismo número, otro nombre: US$ con dos decimales, en negrita
  // Qué texto le toca: el sello del crédito si lo trae, o su fecha. «consolidado» = ya sin la hoja de dólares.
  D.variante = _gaVarianteDe(D.c);
  D.consolidado = D.variante !== 'anexo';
  D.fiscal = D.variante === 'fiscal';
  if(D.fiscal){
    // La cuenta nueva: reemplaza las cifras que cambian (gasto, IVA, intereses) y deja las demás como estaban
    var FF = _gaFiscalFinanzas(D.c);
    D.FF = FF;
    D.gasto = D.USD(FF.gasto); D.iva = D.USD(FF.iva); D.intereses = D.USD(FF.intereses); D.MTA = D.USD(FF.MTA);
    D.mtaLetras = '<strong>' + ((typeof _numALetras === 'function') ? _numALetras(FF.MTA) : D.num(FF.MTA)) + '</strong>';
  }
  // Lo que la 3.15 consolidada necesita de Configuración → Empresa. Lo que falte sale «N/A» y la
  // pantalla avisa en Vista previa y Descargar PDF (_avisarEmpresaContrato; «Contratos del día» no avisa).
  var _e = _empCtr();
  var E = function(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); };
  D.empBancoUsd = D.V(E(_e.bancoUsd), 24); D.empCuentaUsd = D.V(E(_e.cuentaUsd), 24); D.empTel = D.V(E(_e.tel), 16);
  // El nombre y el RIF también: en la única forma de pago no puede quedar «a favor de , RIF ,»
  D.empNom = D.V(E(_e.nom), 20); D.empRif = D.V(E(_e.rif), 14);
  return D;
}

// ── El cuerpo del contrato ──────────────────────────────────────────────
var _GA_CUERPO = [
  // ── Preambulo ──
  function(D){ return 'El presente CONTRATO DE FINANCIAMIENTO PARA LA ADQUISICIÓN DE VEHÍCULO AUTOMOTOR, CON GARANTÍAS, FIANZA Y GASTO ADMINISTRATIVO (en lo sucesivo, el “Contrato”) se celebra el dia '+D.fechaLarga+', siendo las '+D.hora+' (la “Fecha de Celebración”), entre:'; },
  function(D){ return '(i) <strong>'+_empCtr().nom+'</strong>, sociedad mercantil domiciliada en Caracas, Distrito Capital, inscrita en el Registro Mercantil '+D.empRm+' de la Circunscripción Judicial '+D.empRmEstado+', bajo el N° '+D.empRmNum+', Tomo '+D.empRmTomo+', de fecha '+D.empRmFecha+', inscrita en el Registro de Información Fiscal (“RIF”) bajo el N° <strong>'+_empCtr().rif+'</strong> (en adelante “Pagasi”, y en su condición de otorgante del financiamiento y acreedor, también el “Financista”); y'; },
  function(D){ return '(ii) '+D.cliNom+', venezolano(a), mayor de edad, '+D.cliProfFrase+'domiciliado(a) en '+D.cliDir+', titular de la cédula de identidad venezolana N° '+D.cliCi+' y del RIF N° '+D.cliRif+' (el “Comprador” o “Deudor”, y conjuntamente con Pagasi, las “Partes” y cada una, una “Parte”).'; },
  function(D){ return D.hayFiador ? 'Asimismo interviene en el presente Contrato (iii) '+D.fiaNom+', venezolano(a), mayor de edad, '+D.fiaProfFrase+'domiciliado(a) en '+D.fiaDir+', titular de la cédula de identidad venezolana N° '+D.fiaCi+', quien actúa en su carácter de fiador solidario y principal pagador del Comprador (el “Fiador”), quedando comprendido dentro de la definición de “Partes” para todos los efectos de este Contrato.' : ''; },
  function(D){ return 'Todo ello de conformidad con lo previsto en los artículos 1.133, 1.159, 1.160, 1.167, 1.211, 1.215, 1.264, 1.266, 1.268, 1.269, 1.283, 1.296, 1.299, 1.300, 1.302, 1.735 y siguientes, y 1.804 y siguientes del Código Civil; la Ley de Transporte Terrestre; y demás normativa aplicable, en base a los términos y condiciones siguientes:'; },
  function(D){ return 'CONSIDERANDO QUE '+D.concNom+', sociedad mercantil, RIF N° '+D.concRif+' (el “Concesionario”), es una agencia distribuidora de motocicletas en los términos previstos en el artículo 18(1) del Reglamento Parcial de la Ley de Transporte Terrestre sobre el Uso y Circulación de Motocicletas en la Red Vial Nacional y el Transporte Público de Personas en la Modalidad Individual Moto Taxis, contenido en el Decreto Presidencial N° 8.495, publicado en Gaceta Oficial N° 39.772 del 5 de octubre de 2011 (el “Reglamento LTT—Motos”).'; },
  function(D){ return 'CONSIDERANDO QUE el Comprador ha celebrado, o celebra en esta misma fecha, un contrato de compraventa con el Concesionario, en virtud del cual adquiere de éste, para sí, un vehículo automotor de la clase motocicleta identificado con las siguientes características: marca: '+D.marca+'; modelo: '+D.modelo+'; año: '+D.anio+'; clase: <strong>MOTO</strong>; tipo: '+D.tipo+'; color: '+D.color+'; placa: '+D.placa+'; serial de carrocería o chasis: '+D.chasis+'; serial de motor: '+D.motor+'; uso: '+D.uso+'; N° de certificado de origen: '+D.certOrigenNum+'; según factura N° '+D.facturaNum+' de fecha '+D.facturaFecha+' emitida por el Concesionario (el “Vehículo” y la “Compraventa”, respectivamente).'; },
  function(D){ return 'CONSIDERANDO QUE el Comprador no dispone de los fondos necesarios para pagar de contado el precio del Vehículo, y ha solicitado a Pagasi el otorgamiento de un financiamiento con dicha finalidad, el cual Pagasi ha convenido en otorgar con recursos propios, en los términos y condiciones del presente Contrato.'; },
  function(D){ return 'CONSIDERANDO QUE, en ejecución de dicho financiamiento, Pagasi paga o pone a disposición del Concesionario, por cuenta, orden y en descargo del Comprador, la porción financiada del precio del Vehículo, quedando el Comprador obligado a reembolsar dicha suma a Pagasi, con sus intereses, en la forma prevista en la Cláusula 3.'; },
  function(D){ return 'CONSIDERANDO QUE es voluntad expresa del Comprador subrogar a Pagasi en todos los derechos, acciones, privilegios y garantías que el Concesionario tenga o pudiera tener contra él por razón del precio del Vehículo, de conformidad con el ordinal 2° del artículo 1.299 del Código Civil.'; },
  function(D){ return 'CONSIDERANDO QUE el Comprador ha sido informado del Gasto Administrativo asociado al Financiamiento, en los términos de la Cláusula 2 y del Anexo “B” de este Contrato.'; },
  function(D){ return 'CONSIDERANDO QUE el Comprador'+(D.hayFiador?' y el Fiador convienen':' conviene')+' en constituir a favor de Pagasi las garantías previstas en '+(D.hayFiador?'las Cláusulas 6 y 14':'la Cláusula 6')+', como mecanismo de aseguramiento del pago íntegro del Monto Total Adeudado.'; },
  function(D){ return 'Las Partes, por medio del presente Contrato, expresamente establecen lo siguiente:'; },

  // ── 1 ──
  function(D){ return '1. OBJETO DEL CONTRATO'; },
  function(D){ return D.fiscal
    ? '1.1\tOtorgamiento del Financiamiento. Pagasi otorga al Comprador, quien acepta, un financiamiento con destino único y exclusivo al pago del precio de adquisición del Vehículo al Concesionario, por el monto, en los términos y bajo las condiciones establecidos en la Cláusula 3 (el “Financiamiento”). El Comprador se obliga a reembolsar a Pagasi el Monto Total Adeudado en la forma, oportunidad y condiciones allí previstas.'
    : '1.1\tOtorgamiento del Financiamiento. Pagasi otorga al Comprador, quien acepta, un financiamiento con destino único y exclusivo al pago del precio de adquisición del Vehículo al Concesionario y del Gasto Administrativo, por el monto, en los términos y bajo las condiciones establecidos en la Cláusula 3 (el “Financiamiento”). El Comprador se obliga a reembolsar a Pagasi el Monto Total Adeudado en la forma, oportunidad y condiciones allí previstas.'; },
  function(D){ return '1.2\tDesembolso; Destino de los Fondos. El desembolso del Financiamiento se realiza en este acto mediante el pago directo por Pagasi al Concesionario de la cantidad de '+D.saldoPrecio+', por cuenta, orden y en descargo del Comprador, quien así lo instruye de manera expresa e irrevocable. El Comprador declara que dicho pago se efectúa exclusivamente con fondos provistos por Pagasi en virtud de este Contrato, y que el Financiamiento no podrá ser destinado a ninguna finalidad distinta.'; },
  function(D){ return '1.3\tRecaudos de la Compraventa. El Comprador se obliga a obtener del Concesionario y a entregar a Pagasi, en este acto o dentro de los '+D.b(4)+' días continuos siguientes: (a) la factura o documento de la Compraventa, en la cual deberá dejarse constancia expresa de que el precio fue pagado con fondos provenientes del financiamiento otorgado por '+_empCtr().nom+' conforme a este Contrato; (b) el recibo o finiquito de pago del precio emitido por el Concesionario, con idéntica mención y con indicación de si la venta se efectuó o no con reserva de dominio; y (c) el certificado de origen o documento de propiedad del Vehículo. Estos recaudos son requisito para la plena eficacia de la subrogación prevista en la Sección 6.1.'; },
  function(D){ return '1.4\tGasto Administrativo. El Comprador acepta el Gasto Administrativo asociado al Financiamiento, en los términos de la Cláusula 2 y del Anexo “B”.'; },
  function(D){ return '1.5\tPagasi no es Vendedora; Ausencia de Responsabilidad sobre el Vehículo. El Comprador reconoce y acepta expresamente que Pagasi no es vendedora, fabricante, ensambladora, importadora ni distribuidora del Vehículo, y que su única intervención consiste en el otorgamiento del Financiamiento. En consecuencia: (a) Pagasi no asume obligación alguna de entrega, saneamiento por evicción, saneamiento por vicios ocultos, garantía, calidad, idoneidad, funcionamiento, mantenimiento o reparación del Vehículo; (b) toda reclamación relativa al Vehículo, su estado, su documentación, su entrega o la garantía del fabricante deberá dirigirse exclusivamente contra el Concesionario o contra el garante que corresponda; y (c) ninguna incidencia, reclamación, controversia, retraso, defecto o litigio entre el Comprador y el Concesionario suspenderá, extinguirá, reducirá ni permitirá compensar las obligaciones de pago del Comprador frente a Pagasi bajo este Contrato, las cuales son autónomas, líquidas, exigibles e incondicionales.'; },
  function(D){ return '1.6\tRecepción del Vehículo. El Comprador declara que ha recibido el Vehículo del Concesionario, en este acto, previa inspección directa y personal a su entera satisfacción, conjuntamente con sus llaves, manuales, documentos y accesorios, todo lo cual hace constar en la Constancia de Recepción que se acompaña como Anexo “C” y forma parte integrante de este Contrato. Desde la recepción material, el Comprador asume la posesión, uso, guarda, custodia, conservación, mantenimiento ordinario y extraordinario, y la responsabilidad civil, administrativa, penal y de tránsito derivada del Vehículo.'; },
  function(D){ return '1.7\tLugar de Permanencia del Vehículo. Las Partes declaran que, mientras se mantengan vigentes las garantías previstas en la Cláusula 6, el Vehículo permanecerá y pernoctará habitualmente en la siguiente dirección: '+D.cliDir+'. El Comprador se obliga a notificar por escrito a Pagasi, dentro de los cinco (5) días continuos siguientes, cualquier cambio de dicha dirección, y a no trasladar el Vehículo fuera del territorio de la República Bolivariana de Venezuela.'; },
  function(D){ return '1.8\tUso y Mantenimiento del Vehículo. Durante el Período de Vigencia, el Comprador deberá usar el Vehículo de forma prudente, lícita y conforme a su destino natural, con la diligencia de un buen padre de familia, obligándose a: (a) mantenerlo en buen estado de funcionamiento y conservación; (b) realizar oportunamente el mantenimiento preventivo y correctivo; (c) abstenerse de modificar, alterar, borrar o sustituir seriales, placas, piezas esenciales o características de identificación; (d) abstenerse de destinarlo a actividades ilícitas o distintas de las autorizadas; y (e) cumplir estrictamente la Ley de Transporte Terrestre, el Reglamento LTT—Motos y el ordenamiento jurídico venezolano. El Comprador asumirá a su exclusivo cargo los costos de combustible, lubricantes, consumibles, mantenimiento, reparaciones (independientemente de su cuantía), neumáticos, accesorios, estacionamiento, multas, impuestos, tasas, daños o indemnizaciones a terceros derivadas de accidentes en los que haya estado involucrado el Vehículo, la Póliza de Seguro, y demás gastos, costos, cargas u obligaciones derivadas del uso, tenencia, circulación y custodia del Vehículo.'; },
  function(D){ return '1.9\tPóliza de Seguro. Durante el Período de Vigencia, el Comprador se obliga a mantener a su propia costa, debidamente pagada y vigente, la Póliza de Garantía y Responsabilidad Civil de Vehículos, o cualquier póliza sustancialmente equivalente exigida por la Ley de Transporte Terrestre, el Reglamento LTT—Motos y el ordenamiento jurídico venezolano (la “Póliza de Seguro”). El Comprador entregará a Pagasi copia de la(s) póliza(s) y de sus renovaciones dentro de los '+D.b(4)+' días continuos siguientes a su emisión.'; },
  function(D){ return '1.10\tDestino del Vehículo. El Comprador declara que el uso previsto del Vehículo es '+D.uso+'. Si el uso declarado corresponde al transporte público de personas en la modalidad individual moto taxi, o a cualquier actividad de reparto o delivery, el Comprador se obliga a obtener y mantener vigentes todas las autorizaciones, permisos, inscripciones y coberturas exigidas por el Reglamento LTT—Motos y la normativa aplicable. Cualquier cambio en el uso declarado deberá ser notificado previamente y por escrito a Pagasi.'; },

  // ── 2 ──
  // ── 2 ── (el Programa «Pagasi Protect» sale del contrato; en su lugar va el Gasto Administrativo)
  function(D){ return '2. GASTO ADMINISTRATIVO'; },
  function(D){ return D.fiscal
    ? '2.1\tConcepto. El Gasto Administrativo constituye una contraprestación convenida a precio alzado (forfait) por la estructuración y administración operativa del crédito, independiente del principal y de los intereses, sujeta únicamente a los ajustes de la Sección 3.20 y a la legislación aplicable.'
    : '2.1\tConcepto. El Gasto Administrativo corresponde a los costos administrativos asociados a la tramitación y administración del Financiamiento, en la medida en que sean efectivamente causados y legalmente exigibles.'; },
  function(D){ return D.fiscal
    ? '2.2\tMonto. El Gasto Administrativo inicial asciende a '+D.gasto+', más IVA a la alícuota legal aplicable (16% de referencia). Se paga fraccionadamente según el Anexo A, sin integrar el Monto Financiado ni generar intereses financieros.'
    : '2.2\tMonto. El monto único y total del Gasto Administrativo es la cantidad de '+D.gasto+', incluido dentro del Monto Financiado y pagadero de forma fraccionada como parte de las Cuotas Quincenales, en los términos de la Cláusula 3.'; },

  // ── 3 ──
  function(D){ return '3. MONTO DEL FINANCIAMIENTO, INTERESES Y CUOTAS'; },
  function(D){ return '3.1\tPrecio del Vehículo. El precio de adquisición del Vehículo pagadero al Concesionario, según la factura de la Compraventa, es la cantidad de '+D.precio+' (el “Precio del Vehículo”).'; },
  function(D){ return '3.2\tInicial. El Comprador paga en este acto, a Pagasi, la cantidad de '+D.inicial+' por concepto de cuota inicial (la “Inicial”), la cual se imputa al Precio del Vehículo. Pagasi declara recibir dicho monto a su entera y cabal satisfacción, sirviendo el presente Contrato como suficiente recibo y finiquito de la Inicial.'; },
  function(D){ return D.fiscal
    ? '3.3\tMonto Financiado. El principal asciende exclusivamente a '+D.saldoPrecio+', equivalente al Precio del Vehículo menos la Inicial y desembolsado al Concesionario conforme a la Sección 1.2. No incluye Gasto Administrativo, IVA ni intereses.'
    : '3.3\tMonto Financiado. El monto total financiado por Pagasi asciende a '+D.MF+' (el “Monto Financiado”), integrado por: (a) el saldo del Precio del Vehículo no cubierto por la Inicial, esto es, '+D.saldoPrecio+', desembolsado conforme a la Sección 1.2; y (b) el Gasto Administrativo, esto es, '+D.gasto+'.'; },
  function(D){ return D.fiscal
    ? '3.4\tIntereses Financieros. El principal insoluto devengará intereses a tasa fija del 12% anual, sobre base de 360 días y períodos de 15 días, mediante amortización francesa. El Gasto Administrativo y sus tributos no devengarán intereses financieros. Total previsto: '+D.intereses+', según Anexo A.'
    : '3.4\tIntereses Financieros. El Monto Financiado devengará intereses financieros a una tasa fija del doce por ciento (12%) anual, calculados sobre los saldos deudores de capital, sobre la base de un año de trescientos sesenta (360) días y períodos quincenales de quince (15) días continuos, mediante el sistema de amortización de cuota fija (sistema francés) (los “Intereses Financieros”). El monto total de Intereses Financieros a devengarse durante todo el plazo, calculado conforme al cronograma del Anexo “A”, asciende a '+D.intereses+'.'; },
  function(D){ return D.fiscal
    ? '3.5\tMonto Total Adeudado. Es la suma del principal, intereses financieros previstos y Gasto Administrativo, más los tributos legalmente aplicables, identificados separadamente: '+D.MTA+' ('+D.mtaLetras+')'+', sin perjuicio de ajustes válidos, mora y demás conceptos legalmente exigibles.'
    : '3.5\tMonto Total Adeudado. La suma del Monto Financiado y de los Intereses Financieros asciende a '+D.MTA+' ('+D.mtaLetras+') (el “Monto Total Adeudado”), sin perjuicio de los intereses moratorios, Impuestos, gastos y demás conceptos que resulten exigibles conforme a este Contrato.'; },
  function(D){ return '3.6\tReconocimiento de Deuda. El Comprador reconoce y declara adeudar a Pagasi el Monto Total Adeudado, y se obliga a pagarlo en la forma, plazos y condiciones establecidos en esta Cláusula 3 y en el cronograma del Anexo “A”, con expresa renuncia a oponer excepciones derivadas de su relación con el Concesionario, conforme a la Sección 1.5.'; },
  function(D){ return '3.7\tTransparencia del Costo del Financiamiento. El Comprador declara que, previamente a la celebración de este Contrato, le fueron informados y explicados de forma clara, desglosada y comprensible: el Precio del Vehículo, el Gasto Administrativo, la Inicial, el Monto Financiado, la tasa de Intereses Financieros, el monto total de los Intereses Financieros, el número y monto de las Cuotas Quincenales, la Tasa de Intereses Moratorios y el Monto Total Adeudado.'; },
  function(D){ return D.fiscal
    ? '3.8\tCuotas Quincenales. El Monto Total Adeudado será pagado por el Comprador a Pagasi mediante '+D.nCuotas+' ('+D.nCuotasLetras+')'+' cuotas quincenales consecutivas, cada una por el monto de '+D.cuota+' (cada una, una “Cuota Quincenal”), conforme al cronograma de pagos contenido en el Anexo “A”. Cada Cuota Quincenal comprende la amortización de capital, los Intereses Financieros del período y la porción del Gasto Administrativo y el IVA aplicable, identificados separadamente en el Anexo “A”.'
    : '3.8\tCuotas Quincenales. El Monto Total Adeudado será pagado por el Comprador a Pagasi mediante '+D.nCuotas+' ('+D.nCuotasLetras+')'+' cuotas quincenales consecutivas, cada una por el monto de '+D.cuota+' (cada una, una “Cuota Quincenal”), conforme al cronograma de pagos contenido en el Anexo “A”. Cada Cuota Quincenal comprende la amortización de capital, los Intereses Financieros del período y la porción proporcional del Gasto Administrativo, según el desglose del Anexo “A”.'; },
  function(D){ return '3.9\tVencimiento. La primera Cuota Quincenal vencerá a los quince (15) días continuos contados a partir de la Fecha de Celebración, y las sucesivas vencerán cada quince (15) días continuos siguientes, conforme al cronograma del Anexo “A”. Cada Cuota Quincenal podrá ser pagada en cualquier momento dentro del período quincenal que le corresponda, mediante uno o varios pagos parciales o abonos.'; },
  function(D){ return '3.10\tPeríodo de Gracia; Mora. El Comprador dispondrá de un período de gracia de cinco (5) días continuos contados a partir de la fecha de vencimiento de cada Cuota Quincenal, durante el cual no se causarán intereses moratorios ni recargo alguno. Transcurrido íntegramente dicho período de gracia sin que el pago se hubiere completado, el saldo insoluto causará intereses moratorios a partir del sexto (6°) día continuo siguiente a la fecha de vencimiento de la Cuota Quincenal, y hasta la fecha en que el pago se haga efectivo, a la Tasa de Intereses Moratorios indicada en la Sección 3.12.'; },
  function(D){ return '3.11\tExcedentes. Si los pagos efectuados dentro de un período quincenal exceden el monto de la Cuota Quincenal correspondiente, y no existieren montos vencidos e insolutos, el excedente se imputará automáticamente a la Cuota Quincenal inmediatamente siguiente, salvo instrucción escrita del Comprador de aplicarlo como abono a capital conforme a la Sección 3.16.'; },
  function(D){ return D.fiscal
    ? '3.12\tIntereses Moratorios. Las porciones de principal vencidas e insolutas de cada Cuota Quincenal generarán intereses moratorios a una tasa del tres por ciento (3%) anual de interés simple, o, en su defecto, a la tasa máxima permitida por la legislación venezolana aplicable si ésta resultare menor (la “Tasa de Intereses Moratorios”), calculados en proporción a los días continuos de mora efectivamente transcurridos. Los intereses moratorios se causarán de forma adicional y acumulativa a los Intereses Financieros previstos en la Sección 3.4, los cuales continuarán devengándose sobre el saldo deudor durante todo el período de mora. Los intereses moratorios no serán capitalizables ni generarán a su vez intereses.'
    : '3.12\tIntereses Moratorios. Los montos debidos e insolutos de cada Cuota Quincenal generarán intereses moratorios a una tasa del tres por ciento (3%) anual de interés simple, o, en su defecto, a la tasa máxima permitida por la legislación venezolana aplicable si ésta resultare menor (la “Tasa de Intereses Moratorios”), calculados en proporción a los días continuos de mora efectivamente transcurridos. Los intereses moratorios se causarán de forma adicional y acumulativa a los Intereses Financieros previstos en la Sección 3.4, los cuales continuarán devengándose sobre el saldo deudor durante todo el período de mora. Los intereses moratorios no serán capitalizables ni generarán a su vez intereses.'; },
  function(D){ return D.fiscal
    ? '3.13\tImputación de los Pagos. Todo pago recibido del Comprador se imputará en el siguiente orden: (i) en primer lugar, a los gastos de cobranza judicial y extrajudicial efectivamente causados y documentados; (ii) en segundo lugar, a los intereses moratorios causados y no pagados; (iii) en tercer lugar, a los Intereses Financieros vencidos y no pagados; (iv) en cuarto lugar, al capital de las Cuotas Quincenales vencidas e insolutas; (v) al Gasto Administrativo vencido y sus tributos legalmente exigibles; y (vi) a la Cuota Quincenal del período en curso. Una vez cubiertos esos conceptos, cualquier excedente se imputará conforme a la Sección 3.11. Esta imputación se conviene expresamente por las Partes a los efectos del artículo 1.302 del Código Civil.'
    : '3.13\tImputación de los Pagos. Todo pago recibido del Comprador se imputará en el siguiente orden: (i) en primer lugar, a los gastos de cobranza judicial y extrajudicial efectivamente causados y documentados; (ii) en segundo lugar, a los intereses moratorios causados y no pagados; (iii) en tercer lugar, a los Intereses Financieros vencidos y no pagados; (iv) en cuarto lugar, al capital de las Cuotas Quincenales vencidas e insolutas; y (v) en quinto lugar, a la Cuota Quincenal del período en curso. Una vez cubiertos esos conceptos, cualquier excedente se imputará conforme a la Sección 3.11. Esta imputación se conviene expresamente por las Partes a los efectos del artículo 1.302 del Código Civil.'; },
  // 22-oct-2026, Adam (lo pidió Alejandro): "quitar del contrato cualquier mención de tipo de cambio
  // que aceptamos; solo se menciona que el préstamo es en dólares". Salieron también el artículo 128
  // del preámbulo y el equivalente en bolívares de la 3.5 (artículo 130).
  function(D){ return D.consolidado
    ? '3.14\tMoneda del Contrato y de Pago. El Financiamiento se otorga en Dólares. El Precio del Vehículo, el Gasto Administrativo, la Inicial, el Monto Financiado, los Intereses Financieros, el Monto Total Adeudado y las Cuotas Quincenales se expresan en Dólares de los Estados Unidos de América (USD), moneda de cuenta y de pago. El Comprador deberá pagar y extinguir sus obligaciones exclusivamente mediante la entrega efectiva de USD a Pagasi, salvo autorización previa, expresa y escrita de Pagasi para un pago específico en Bolívares u otra moneda, activo o instrumento. La autorización indicará, cuando proceda, el medio, la tasa de conversión legalmente aplicable, la fecha de referencia y las condiciones de acreditación. La aceptación excepcional no constituirá renuncia ni autorización para pagos posteriores. Prevalecerán las normas imperativas venezolanas, incluidos los derechos irrenunciables del consumidor y cualquier facultad de pago en Bolívares que legalmente no pueda excluirse.'
    : '3.14\tMoneda del Contrato. El Financiamiento se otorga en Dólares. El Precio del Vehículo, el Gasto Administrativo, la Inicial, el Monto Financiado, los Intereses Financieros, el Monto Total Adeudado y las Cuotas Quincenales se encuentran expresados en Dólares, moneda que las Partes acuerdan como moneda de cuenta del presente Contrato.'; },
  function(D){ return D.consolidado
    ? '3.15\tMedios de Pago. Los pagos deberán realizarse exclusivamente a favor de '+D.empNom+', RIF '+D.empRif+', mediante transferencia o depósito en USD a su cuenta custodia en '+D.empBancoUsd+', N° '+D.empCuentaUsd+', u otros medios en USD autorizados por escrito por Pagasi. Los depósitos o transferencias en Bolívares, Pago Móvil y pagos mediante billetera digital u otros activos requerirán la autorización específica prevista en la Sección 3.14, salvo norma imperativa aplicable. El Comprador enviará el comprobante por WhatsApp al '+D.empTel+'. Pagasi podrá modificar, agregar o suprimir medios de pago, previa notificación conforme a la Cláusula 13 y con sujeción a la Sección 3.14. No se reputará válido ningún pago realizado a persona distinta de Pagasi —incluyendo al Concesionario— o por medios no autorizados, salvo disposición legal imperativa.'
    : '3.15\tMedios de Pago. Los pagos deberán realizarse exclusivamente a favor de Pagasi, a través de los siguientes medios: '+D.medios+'. Pagasi podrá modificar, agregar o suprimir medios de pago, previa notificación al Comprador conforme a la Cláusula 13. No se reputará válido ningún pago realizado a persona distinta de Pagasi —incluyendo al Concesionario— o por medios distintos de los aquí indicados o de los que Pagasi notifique por escrito.'; },
  function(D){ return D.fiscal
    ? '3.16\tPago Anticipado. El Comprador podrá, en cualquier momento y sin penalidad alguna, pagar anticipadamente la totalidad o parte del saldo de capital adeudado. En caso de pago anticipado total, el Comprador quedará liberado del pago de los Intereses Financieros no devengados a la fecha efectiva del pago. En caso de abono parcial a capital, las Partes acordarán por escrito si la reducción se aplicará al monto de las Cuotas Quincenales o al número de éstas, y Pagasi emitirá un cronograma de pagos ajustado. El Gasto Administrativo no será objeto de descuento por pago anticipado, por tratarse de una contraprestación a precio alzado, sin perjuicio de la Sección 3.20 y los derechos irrenunciables del Comprador.'
    : '3.16\tPago Anticipado. El Comprador podrá, en cualquier momento y sin penalidad alguna, pagar anticipadamente la totalidad o parte del saldo de capital adeudado. En caso de pago anticipado total, el Comprador quedará liberado del pago de los Intereses Financieros no devengados a la fecha efectiva del pago. En caso de abono parcial a capital, las Partes acordarán por escrito si la reducción se aplicará al monto de las Cuotas Quincenales o al número de éstas, y Pagasi emitirá un cronograma de pagos ajustado. El Gasto Administrativo no será objeto de descuento por pago anticipado, en la medida en que corresponda a gastos efectivamente causados y legalmente exigibles.'; },
  function(D){ return '3.17\tRecibos y Estados de Cuenta. Pagasi emitirá al Comprador un comprobante o recibo por cada pago recibido, dentro de los cinco (5) días hábiles siguientes, y pondrá a su disposición, cuando éste lo solicite y en todo caso al menos una vez al mes, un estado de cuenta que refleje los pagos recibidos, su imputación y el saldo pendiente. El Comprador dispondrá de diez (10) días continuos para formular observaciones a cada estado de cuenta; transcurrido dicho lapso sin observaciones, el estado de cuenta se tendrá por conforme, sin perjuicio de la corrección de errores materiales.'; },
  function(D){ return D.fiscal
    ? '3.18\tImpuestos. Cada Parte asumirá los tributos que legalmente le correspondan. La recuperación del principal no constituye contraprestación de Pagasi por servicios y se registrará separadamente. El Gasto Administrativo se facturará con IVA a la alícuota legal aplicable (16% de referencia), sin incorporar dicho impuesto al principal. El tratamiento de intereses e IGTF se sujetará a la legislación vigente; los tributos exigibles se identificarán separadamente, sin duplicación.'
    : '3.18\tImpuestos. Cada Parte tendrá la carga de pagar los impuestos, tasas o tributos (los “Impuestos”) que le correspondan bajo las transacciones previstas en este Contrato, conforme a la legislación aplicable. Cuando así corresponda según el ordenamiento jurídico vigente, a los montos pagados bajo este Contrato por concepto de Cuotas Quincenales, Gasto Administrativo, Intereses Financieros y/o intereses moratorios deberá aplicarse (a) el Impuesto al Valor Agregado (“IVA”) y (b) el Impuesto a las Grandes Transacciones Financieras (“IGTF”), los cuales deberán ser pagados por el Comprador a Pagasi, en la forma prevista legalmente y adicionalmente a los montos aquí estipulados.'; },
  function(D){ return '3.19\tInstrumentos Cambiarios. Las Partes declaran que NO se han emitido letras de cambio ni pagarés para el pago de las Cuotas Quincenales.'; },
  // 3.20: cláusula nueva del abogado (ajuste de cuotas con aceptación anticipada del Comprador)
  function(D){ return D.fiscal
    ? '3.20\tAjuste variable del Gasto Administrativo y preservación del equilibrio económico. El ajuste operará exclusivamente sobre el saldo no vencido e insoluto del Gasto Administrativo, sin alterar el principal ni la tasa de intereses.'
    : '3.20\tAjuste de Cuotas y Preservación del Equilibrio Económico Contractual. Sin modificar el Precio del Vehículo pagado al Concesionario ni la tasa fija de la Sección 3.4, las Partes acuerdan que las cuotas futuras podrán revisarse ante variaciones económicas, monetarias, cambiarias, inflacionarias, tributarias o regulatorias, en la medida permitida por la legislación aplicable.'; },
  function(D){ return D.fiscal
    ? '(a)\tDesfase interno. Se comparará la variación acumulada del INPC de Venezuela publicado por el BCV con la variación acumulada de la tasa oficial Bs/USD del BCV durante el mismo período, desde la fecha de contratación o el último ajuste. El factor de desfase será (INPC final / INPC inicial) / (tasa BCV final / tasa BCV inicial) menos uno. Se utilizarán fechas de referencia coincidentes con los períodos oficiales publicados. Solo procederá ajuste cuando el valor absoluto del desfase sea igual o superior al 5%. No se aplicarán índices extranjeros, tasas paralelas ni doble indexación. Se reconocerán igualmente las disminuciones. Si no existen datos oficiales comparables, no procederá ajuste automático.'
    : '(a)\tCriterios objetivos. El ajuste deberá sustentarse en indicadores oficiales, públicos y verificables, o en disposiciones normativas aplicables, y ser proporcional al impacto efectivo acreditado. Para obligaciones en Dólares se tomará como referencia de inflación el índice oficial de precios al consumidor de los Estados Unidos (CPI-U). Los pagos en Bolívares '+(D.consolidado?'autorizados o exigidos por norma imperativa se convertirán conforme a la tasa oficial aplicable y a la Sección 3.14':'se convertirán conforme a la tasa oficial aplicable')+'. No procederá una doble indexación ni un traslado de costos o tributos ya incluidos en la Sección 3.18.'; },
  function(D){ return D.fiscal
    ? '(b)\tCálculo. El saldo elegible del Gasto Administrativo se multiplicará por uno más el factor de desfase, distribuyendo el resultado entre las cuotas futuras y recalculando el IVA aplicable. El ajuste no tendrá límite porcentual contractual fijo, pero será proporcional, verificable y sujeto a los límites legales. No afectará cuotas vencidas o pagadas ni tendrá efecto retroactivo.'
    : '(b)\tProporcionalidad del ajuste. Los ajustes no estarán sujetos a un límite porcentual contractual predeterminado, sino que serán estrictamente proporcionales al impacto económico acreditado, conforme a la letra (a) y a los límites legales. Se reconocerán las disminuciones procedentes. Los tributos obligatorios se regirán por la ley.'; },
  function(D){ return D.fiscal
    ? '(c)\tNotificación y aceptación. El Comprador acepta anticipadamente los ajustes determinables conforme a esta cláusula, sin consentimiento adicional. Pagasi notificará su causa, fuentes, cálculo, saldo anterior y nuevo cronograma por los medios de la Cláusula 13, incluido WhatsApp con constancia de recepción, al menos cinco (5) días continuos antes del vencimiento de la primera cuota afectada.'
    : '(c)\tNotificación, aceptación anticipada y aplicación. Pagasi comunicará al Comprador, antes de aplicar el ajuste y sin plazo mínimo contractual de preaviso, su causa, fuente, cálculo, importe y cronograma actualizado del Anexo “A”. Podrá utilizar los medios de la Cláusula 13, incluido WhatsApp, siempre que conste la recepción efectiva. Mediante la firma del presente Contrato, el Comprador acepta expresamente y de manera anticipada los ajustes objetivamente determinables conforme a los criterios pactados, debidamente sustentados, proporcionales y legalmente admisibles, sin necesidad de consentimiento adicional para cada ajuste. Estos podrán aplicarse desde dicha notificación, incluso el mismo día.'; },
  function(D){ return D.fiscal
    ? '(d)\tPago anticipado. Dentro de los diez (10) días continuos siguientes a la recepción de la notificación, el Comprador podrá extinguir íntegramente la deuda al saldo anterior al ajuste, sin penalidad ni intereses financieros no devengados. Durante dicho plazo podrá pagar las cuotas al valor anterior sin mora por la diferencia; si no ejerce la opción, el ajuste regirá prospectivamente desde el primer vencimiento posterior al plazo, con el preaviso indicado. Los ajustes no determinables requerirán acuerdo escrito; su rechazo no constituirá incumplimiento. Prevalecerán las normas imperativas y los derechos irrenunciables del consumidor.'
    : '(d)\tRevisión extraordinaria. Ante circunstancias extraordinarias que alteren sustancialmente el equilibrio económico, Pagasi podrá iniciar su revisión inmediata. Si el ajuste no resulta suficientemente determinable conforme a los criterios pactados, requerirá acuerdo expreso y escrito conforme a la Sección 15.7. La falta de acuerdo no constituirá incumplimiento y regirá el cronograma vigente. No se aplicarán ajustes retroactivos, sobre cuotas vencidas o pagadas, ni recargos que excedan los límites legales del Financiamiento. Se mantendrá el derecho de pago anticipado de la Sección 3.16.'; },

  // ── 4 ──
  function(D){ return '4. VIGENCIA DEL CONTRATO'; },
  function(D){ return '4.1\tPeríodo de Vigencia. El Contrato estará vigente desde la Fecha de Celebración hasta: (a) la fecha de vencimiento de la última Cuota Quincenal conforme al cronograma del Anexo “A”, esto es, '+D.dias+' ('+D.diasLetras+') días continuos contados a partir de la Fecha de Celebración (el “Día de Vencimiento Previsto”); o (b) la fecha posterior al Día de Vencimiento Previsto en la que el Comprador cumpla con cualquier obligación de pago pendiente bajo la Cláusula 3, en caso de que al Día de Vencimiento Previsto se encontrare en mora; o (c) la fecha anterior al Día de Vencimiento Previsto en la que el Comprador haya pagado íntegra y anticipadamente el Monto Total Adeudado (en todos los casos anteriores, el “Período de Vigencia”).'; },
  function(D){ return '4.2\tNo Prorrogable. El Período de Vigencia no será prorrogable en ningún caso, salvo que medie acuerdo expreso y por escrito de las Partes. Cualquier prórroga, refinanciamiento, reestructuración o plan de pagos que Pagasi conceda al Comprador deberá constar por escrito y no implicará novación de las obligaciones aquí asumidas, ni afectará las garantías de la Cláusula 6 ni la Fianza, salvo pacto expreso en contrario.'; },
  function(D){ return '4.3\tEfectos de la Terminación. Terminado el Contrato por cualquier causa distinta al pago íntegro del Monto Total Adeudado, se procederá conforme a la Cláusula 9. Pagado íntegramente el Monto Total Adeudado, se extinguirán de pleno derecho todas las garantías constituidas bajo la Cláusula 6 y la Fianza, y Pagasi procederá conforme a la Cláusula 5.'; },

  // ── 5 ──
  function(D){ return '5. EXTINCIÓN DE LA DEUDA Y LIBERACIÓN DE GARANTÍAS'; },
  function(D){ return '5.1\tFiniquito. Pagado íntegramente el Monto Total Adeudado, incluyendo la totalidad de las Cuotas Quincenales, los Intereses Financieros, los intereses moratorios, los Impuestos y cualesquiera otros montos adeudados bajo este Contrato, Pagasi emitirá y entregará al Comprador, dentro de los diez (10) días hábiles siguientes, una constancia de cancelación total y finiquito.'; },
  function(D){ return '5.2\tLiberación de Garantías. Simultáneamente, Pagasi suscribirá todos los documentos y realizará todas las diligencias que resulten razonablemente necesarias para el levantamiento y cancelación de las garantías constituidas bajo la Cláusula 6, incluyendo la supresión de la nota u observación asentada en el título de propiedad del Vehículo ante el Instituto Nacional de Transporte Terrestre (“INTT”) o la autoridad competente, y la devolución de los documentos originales que tuviere en su poder conforme a la Sección 6.6.'; },
  function(D){ return '5.3\tGastos. Los gastos de la liberación y cancelación de las garantías serán por cuenta del Comprador, conforme a la Sección 10.2.'; },

  // ── 6 ── (6.4 hipoteca mobiliaria omitida; se conserva la numeracion porque 9.1(h) cita 6.5-6.7)
  function(D){ return '6. GARANTÍAS'; },
  function(D){ return '6.1\tSubrogación Convencional. De conformidad con el ordinal 2° del artículo 1.299 del Código Civil, el Comprador declara expresamente que: (a) ha tomado prestada de Pagasi la cantidad indicada en la Sección 1.2 con la finalidad exclusiva de pagar el precio del Vehículo debido al Concesionario; (b) dicho precio ha sido efectivamente pagado con esos fondos; y (c) subroga en este acto a Pagasi, de manera plena, expresa e irrevocable, en todos los derechos, acciones, privilegios, preferencias y garantías que correspondían o pudieran corresponder al Concesionario contra el Comprador por razón de dicho precio, incluyendo cualquier reserva de dominio, privilegio del vendedor o acción resolutoria. El Comprador se obliga a obtener del Concesionario los recaudos previstos en la Sección 1.3, en los cuales deberá constar expresamente el origen de los fondos y la finalidad del pago, a los efectos de la plena eficacia de esta subrogación.'; },
  function(D){ return '6.2\tReserva de Dominio Subrogada. En el supuesto de que la Compraventa hubiere sido celebrada con reserva de dominio a favor del Concesionario, Pagasi quedará subrogada en dicha reserva de dominio en virtud de la Sección 6.1, siéndole aplicables, en lo pertinente, las disposiciones de la Ley sobre Ventas con Reserva de Dominio, incluidos los límites y consecuencias previstos en sus artículos 9, 10, 13 y 14. En tal caso, el Comprador se obliga a que el título de propiedad del Vehículo emitido por el INTT incluya la nota correspondiente a favor de Pagasi, conforme a la Sección 6.5.'; },
  function(D){ return '6.3\tProhibición Convencional de Enajenar y Gravar. Mientras subsista cualquier saldo del Monto Total Adeudado, el Comprador se obliga expresamente a no ceder, vender, permutar, donar, transferir la propiedad ni la posesión, dar en usufructo, arrendamiento, comodato, prenda, hipoteca o cualquier otra garantía, ni trasladar fuera del territorio de la República Bolivariana de Venezuela, el Vehículo, sin el consentimiento previo y por escrito de Pagasi (la “Prohibición de Enajenar y Gravar”). La contravención de esta obligación constituirá un Supuesto de Incumplimiento y facultará a Pagasi para exigir el pago inmediato de la totalidad del saldo del Monto Total Adeudado, sin perjuicio de las acciones que le correspondan y de la eventual responsabilidad penal del Comprador.'; },
  function(D){ return '6.5\tNota en el Título de Propiedad. El Comprador se obliga a tramitar ante el INTT, dentro de los '+D.b(4)+' días continuos siguientes a la Fecha de Celebración, el título de propiedad del Vehículo a su nombre, y a gestionar que en dicho título se asiente la nota, observación o mención expresa correspondiente a la garantía constituida a favor de Pagasi (reserva de dominio subrogada) y a la Prohibición de Enajenar y Gravar. El Comprador entregará a Pagasi copia del título así emitido dentro de los '+D.b(4)+' días hábiles siguientes a su obtención. El Comprador autoriza expresamente a Pagasi a realizar por sí misma dichos trámites, y a solicitar información sobre el Vehículo ante el INTT y demás autoridades competentes.'; },
  function(D){ return '6.6\tDepósito de Documentos. El Comprador entrega a Pagasi, en calidad de depósito y como medida de conservación de sus derechos, el original del certificado de origen y demás documentos de propiedad del Vehículo, los cuales Pagasi conservará hasta el pago íntegro del Monto Total Adeudado y devolverá conforme a la Sección 5.2. Pagasi entregará al Comprador copia simple de dichos documentos, así como constancia escrita del depósito.'; },
  function(D){ return '6.7\tAutenticación y Fecha Cierta. Las Partes se obligan a otorgar el presente Contrato ante Notaría Pública, o a darle fecha cierta mediante su presentación para archivo ante un Juzgado o Notaría, dentro de los '+D.b(4)+' días continuos siguientes a la Fecha de Celebración. La fecha cierta es requisito para la oponibilidad de la subrogación y de las garantías frente a terceros. El incumplimiento de esta obligación por el Comprador constituirá un Supuesto de Incumplimiento.'; },
  function(D){ return '6.8\tGarantías Adicionales. Las garantías previstas en esta Cláusula 6 son concurrentes, independientes y no excluyentes entre sí'+(D.hayFiador?', ni respecto de la Fianza prevista en la Cláusula 14':'')+'. Pagasi podrá ejercerlas conjunta o separadamente, en el orden que estime conveniente.'; },

  // ── 7 ──
  function(D){ return '7. RIESGOS, RESPONSABILIDAD E INDEMNIDAD'; },
  function(D){ return '7.1\tResponsabilidad del Comprador. Las multas, infracciones de tránsito, impuestos, tasas, daños, accidentes, hechos ilícitos y responsabilidades civiles, penales, administrativas o de cualquier otra naturaleza que se originen con posterioridad a la fecha y hora de recepción material del Vehículo serán por cuenta exclusiva del Comprador.'; },
  function(D){ return '7.2\tTraslado del Riesgo. Las Partes convienen expresamente que el riesgo de pérdida, robo, hurto, deterioro, destrucción total o parcial del Vehículo corresponde al Comprador desde el momento de su recepción material. En consecuencia, la pérdida, robo, hurto, destrucción, decomiso, retención, inmovilización o no recuperación del Vehículo, por cualquier causa, NO extinguirá, suspenderá ni reducirá la obligación del Comprador de pagar íntegramente el Monto Total Adeudado, sin perjuicio de la aplicación de las indemnizaciones que, en su caso, sean pagadas por la aseguradora conforme a la Sección 1.9.'; },
  function(D){ return '7.3\tDeber de Denuncia y Notificación. En caso de robo, hurto, accidente, retención, inmovilización o decomiso del Vehículo, el Comprador se obliga a: (a) formular la denuncia correspondiente ante el órgano competente dentro de las veinticuatro (24) horas siguientes; (b) notificar a Pagasi dentro de las veinticuatro (24) horas siguientes al hecho, por cualquiera de los medios de la Cláusula 13; y (c) entregar a Pagasi copia de la denuncia y de todo recaudo relacionado dentro de los cinco (5) días continuos siguientes.'; },
  function(D){ return '7.4\tIndemnidad. El Comprador se obliga a indemnizar y mantener indemne a Pagasi, sus accionistas, administradores, empleados y proveedores, frente a cualquier hecho, reclamación, demanda, sanción, multa, indemnización, costo, gasto o daño de un tercero o de una autoridad, derivado del uso, tenencia, circulación, custodia o destino del Vehículo con posterioridad a su recepción material, o del incumplimiento por el Comprador de sus obligaciones bajo este Contrato.'; },

  // ── 8 ──
  function(D){ return '8. DECLARACIONES Y GARANTÍAS DEL COMPRADOR'+(D.hayFiador?' Y DEL FIADOR':''); },
  function(D){ return 'El Comprador'+(D.hayFiador?' y el Fiador declaran y garantizan':' declara y garantiza')+' a Pagasi, en la Fecha de Celebración y durante todo el Período de Vigencia, que:'; },
  function(D){ return '(a)\tTiene'+(D.hayFiador?'n':'')+' plena capacidad civil y legal para obligarse en los términos del presente Contrato, y no se encuentra'+(D.hayFiador?'n':'')+' sujeto'+(D.hayFiador?'s':'')+' a interdicción, inhabilitación ni limitación alguna.'; },
  function(D){ return '(b)\tToda la información, documentación y recaudos suministrados a Pagasi —incluyendo, sin limitación, identidad, domicilio, actividad económica, ingresos, referencias personales y comerciales, y los documentos de la Compraventa— son veraces, exactos, completos y se encuentran vigentes; y se obliga'+(D.hayFiador?'n':'')+' a informar a Pagasi cualquier cambio sustancial dentro de los cinco (5) días continuos siguientes.'; },
  function(D){ return '(c)\tEl Vehículo fue adquirido del Concesionario mediante operación real y lícita; se encuentra libre de gravámenes, prohibiciones y medidas judiciales o administrativas distintas de las constituidas bajo este Contrato; su documentación de origen es auténtica; y no ha sido objeto de ventas, cesiones ni actos de disposición previos que afecten la adquisición.'; },
  function(D){ return '(d)\tLos fondos empleados para el pago de la Inicial y de las Cuotas Quincenales provienen y provendrán de actividades lícitas, y no tienen su origen, ni serán destinados, a actividades relacionadas con la legitimación de capitales, el financiamiento al terrorismo, el financiamiento de la proliferación de armas de destrucción masiva, el narcotráfico, la corrupción ni cualquier otra actividad ilícita, en los términos de la Ley Orgánica contra la Delincuencia Organizada y Financiamiento al Terrorismo y demás normativa aplicable.'; },
  function(D){ return '(e)\tNO ostenta'+(D.hayFiador?'n':'')+' '+D.pepNo+' / SÍ ostenta'+(D.hayFiador?'n':'')+' '+D.pepSi+' la condición de Persona Expuesta Políticamente (PEP), ni son cónyuge, pariente dentro del segundo grado de afinidad o cuarto de consanguinidad, ni asociado cercano de una PEP. En caso afirmativo, indicar: '+D.pepDetalle+'.'; },
  function(D){ return '(f)\tAutoriza'+(D.hayFiador?'n':'')+' expresamente a Pagasi a verificar, consultar y validar la información suministrada ante fuentes públicas y privadas, incluyendo listas restrictivas nacionales e internacionales, registros públicos, el INTT, centrales de riesgo y referencias personales y comerciales, así como a realizar los procesos de debida diligencia y conocimiento del cliente que resulten aplicables.'; },
  function(D){ return '(g)\tEl Vehículo no será destinado, directa ni indirectamente, a la comisión de delitos, al transporte de sustancias o bienes de comercio prohibido, ni a actividad ilícita alguna.'; },
  function(D){ return '(h)\tHa'+(D.hayFiador?'n':'')+' contado con la oportunidad de leer íntegramente este Contrato y sus Anexos, formular preguntas y recibir asesoría legal independiente de su elección; y celebra'+(D.hayFiador?'n':'')+' el Contrato con pleno conocimiento y consentimiento libre de vicios.'; },
  function(D){ return '(i)\tNo existe en su contra procedimiento judicial, administrativo o de ejecución que pueda afectar sustancialmente el cumplimiento de las obligaciones aquí asumidas, salvo: '+D.b(24)+'.'; },
  function(D){ return 'La falsedad, inexactitud u omisión sustancial en cualquiera de las declaraciones anteriores constituirá un Supuesto de Incumplimiento conforme a la Sección 9.1.'; },

  // ── 9 ──
  function(D){ return '9. INCUMPLIMIENTOS Y REMEDIOS'; },
  function(D){ return '9.1\tSupuestos de Incumplimiento. Constituirán supuestos de incumplimiento del Comprador bajo este Contrato (cada uno, un “Supuesto de Incumplimiento”), sin que la enunciación sea limitativa: (a) la falta de pago total o parcial de una o más Cuotas Quincenales, una vez transcurrido el período de gracia previsto en la Sección 3.10; (b) la contravención de la Prohibición de Enajenar y Gravar prevista en la Sección 6.3; (d) la falta de contratación, mantenimiento o renovación de la Póliza de Seguro; (e) el traslado del Vehículo fuera del territorio nacional, o su traslado a una dirección distinta de la indicada en la Sección 1.7 sin la notificación allí prevista; (f) el uso del Vehículo para actividades ilícitas, o para un destino distinto del declarado en la Sección 1.10 sin la notificación previa allí prevista; (g) la falsedad, inexactitud u omisión sustancial en las declaraciones de la Cláusula 8; (h) el incumplimiento de las obligaciones de entrega de recaudos, autenticación, registro, nota en el título de propiedad y depósito de documentos previstas en las Secciones 1.3, 6.5, 6.6 y 6.7; (i) la constitución de gravámenes, o el decreto de medidas preventivas o ejecutivas de embargo, secuestro o prohibición sobre el Vehículo por causa imputable al Comprador; (j) la insolvencia manifiesta, cesación de pagos, o el decreto de medidas de ejecución sobre bienes del Comprador que comprometan sustancialmente el cumplimiento; y (k) el incumplimiento de cualquier otra obligación sustancial asumida bajo este Contrato, no subsanado dentro de los diez (10) días continuos siguientes al requerimiento escrito de Pagasi.'; },
  function(D){ return '9.2\tPérdida del Beneficio del Término. Verificado un Supuesto de Incumplimiento, y previa notificación escrita al Comprador conforme a la Cláusula 13, Pagasi podrá tener por decaído el beneficio del término y declarar de plazo vencido la totalidad del saldo insoluto del Monto Total Adeudado, el cual se hará líquido y exigible de inmediato, de conformidad con el artículo 1.215 del Código Civil.'; },
  function(D){ return '9.3\tRemedios de Pagasi. Ante la verificación de un Supuesto de Incumplimiento, Pagasi podrá, a su sola elección y de forma alternativa o acumulativa según proceda en derecho: (a) exigir y demandar el pago inmediato de las sumas vencidas, de la totalidad del saldo insoluto del Monto Total Adeudado, de los Intereses Financieros y moratorios causados, y de los daños y perjuicios; (b) ejecutar las garantías constituidas bajo la Cláusula 6, incluidas, según corresponda, las acciones derivadas de la reserva de dominio subrogada; (c) solicitar y hacer ejecutar medidas cautelares, asegurativas o anticipadas, incluyendo el embargo o secuestro del Vehículo, ante cualquier tribunal competente de la República Bolivariana de Venezuela en el que estuviere ubicado el Vehículo; '+(D.hayFiador?'(d) exigir al Fiador el cumplimiento íntegro de las obligaciones garantizadas conforme a la Cláusula 14; y/o (e)':'y/o (d)')+' dar por terminado anticipadamente el Contrato mediante comunicación escrita dada al Comprador, sin perjuicio de las acciones legales que correspondan.'; },
  function(D){ return D.fiscal
    ? '9.4\tLímite Legal cuando resulte aplicable la Reserva de Dominio Subrogada. En el supuesto de que Pagasi hubiere quedado subrogada en una reserva de dominio conforme a la Sección 6.2, y de conformidad con el artículo 13 de la Ley sobre Ventas con Reserva de Dominio —norma que se aplica no obstante convenio en contrario—, cuando la falta de pago se refiera a Cuotas Quincenales que no excedan en su conjunto de la octava parte (1/8) del precio total del Vehículo, ello no dará lugar a la resolución de la Compraventa ni a la restitución del Vehículo, sino únicamente al cobro de las cuotas insolutas y de los intereses moratorios, conservando el Comprador el beneficio del término respecto de las cuotas sucesivas. Igualmente, si se produjere la resolución y restitución del Vehículo, la liquidación entre las Partes se practicará conforme al artículo 14 de dicha Ley, deduciéndose una justa compensación por el uso del Vehículo, que las Partes estiman convencionalmente en el '+D.b(3)+' por ciento del Precio del Vehículo por cada mes o fracción de mes transcurrido, así como los intereses moratorios, los gastos razonables y documentados de recuperación, traslado, depósito, peritaje, reacondicionamiento y venta, el Gasto Administrativo legalmente exigible, y los daños y perjuicios acreditados; todo ello sujeto a la facultad de moderación judicial prevista en el citado artículo 14.'
    : '9.4\tLímite Legal cuando resulte aplicable la Reserva de Dominio Subrogada. En el supuesto de que Pagasi hubiere quedado subrogada en una reserva de dominio conforme a la Sección 6.2, y de conformidad con el artículo 13 de la Ley sobre Ventas con Reserva de Dominio —norma que se aplica no obstante convenio en contrario—, cuando la falta de pago se refiera a Cuotas Quincenales que no excedan en su conjunto de la octava parte (1/8) del precio total del Vehículo, ello no dará lugar a la resolución de la Compraventa ni a la restitución del Vehículo, sino únicamente al cobro de las cuotas insolutas y de los intereses moratorios, conservando el Comprador el beneficio del término respecto de las cuotas sucesivas. Igualmente, si se produjere la resolución y restitución del Vehículo, la liquidación entre las Partes se practicará conforme al artículo 14 de dicha Ley, deduciéndose una justa compensación por el uso del Vehículo, que las Partes estiman convencionalmente en el '+D.b(3)+' por ciento del Precio del Vehículo por cada mes o fracción de mes transcurrido, así como los intereses moratorios, los gastos razonables y documentados de recuperación, traslado, depósito, peritaje, reacondicionamiento y venta, el Gasto Administrativo efectivamente causado y legalmente exigible, y los daños y perjuicios acreditados; todo ello sujeto a la facultad de moderación judicial prevista en el citado artículo 14.'; },
  function(D){ return '9.5\tRestitución o Dación Voluntaria. El Comprador podrá, en cualquier momento, ofrecer a Pagasi la entrega voluntaria del Vehículo en pago o en garantía del saldo adeudado. Si Pagasi la aceptare por escrito, se practicará la liquidación correspondiente, dejándose constancia en acta suscrita por ambas Partes del estado del Vehículo, del saldo adeudado, del valor atribuido al Vehículo y del saldo resultante a favor o en contra del Comprador.'; },
  function(D){ return '9.6\tProhibición de Vías de Hecho. Pagasi se obliga a no recurrir a vías de hecho, intimidación, hostigamiento ni a ninguna forma de autotutela para la cobranza o la recuperación del Vehículo, y a ejercer sus derechos exclusivamente por las vías extrajudiciales lícitas y judiciales previstas en este Contrato y en la ley.'; },

  // ── 10 ──
  function(D){ return '10. ACTOS DE REGISTRO Y GASTOS'; },
  function(D){ return '10.1\tTrámites. El Comprador realizará, en los plazos previstos en la Cláusula 6, todos los trámites de autenticación, registro e inscripción necesarios para la constitución, publicidad y oponibilidad de las garantías otorgadas a favor de Pagasi, así como los relativos al título de propiedad del Vehículo ante el INTT.'; },
  function(D){ return '10.2\tGastos. El Comprador asumirá los gastos notariales, registrales, de autenticación, reconocimiento de firmas, copias certificadas, timbres y demás gastos derivados de la formalización, inscripción y posterior liberación de este Contrato y de las garantías, así como los del trámite del título de propiedad ante el INTT o cualquier otra autoridad competente.'; },

  // ── 11 ──
  function(D){ return '11. TRATAMIENTO DE DATOS'; },
  function(D){ return '11.1\tAutorización. El Comprador autoriza de manera expresa, libre, informada, específica e inequívoca a Pagasi y a los proveedores que ésta designe, a recolectar, consultar, almacenar, conservar, procesar y utilizar los datos personales e información suministrados con ocasión de la solicitud y ejecución de este Contrato.'; },
  function(D){ return '11.2\tFinalidades. Dicho tratamiento se realizará únicamente para las siguientes finalidades: la ejecución y administración ordinaria del Contrato; la protección de los derechos de Pagasi y la seguridad del Vehículo; la facilitación de su recuperación; la gestión de cobranza; la atención de requerimientos de autoridad competente; y el cumplimiento de obligaciones legales, incluidas las de prevención de legitimación de capitales.'; },
  function(D){ return '11.4\tConfidencialidad y Seguridad. Pagasi tratará dicha información con carácter confidencial y adoptará medidas técnicas y organizativas razonables para protegerla contra el acceso, uso, divulgación, alteración o pérdida no autorizados. Pagasi podrá compartir la información únicamente con sus asesores, aseguradoras, cesionarios de los créditos, autoridades administrativas, policiales o judiciales, tribunales competentes, o terceros que intervengan razonablemente en la protección, recuperación, defensa, ejecución o cumplimiento de este Contrato, quienes quedarán sujetos a obligaciones de confidencialidad equivalentes.'; },
  function(D){ return '11.5\tConservación. La información se conservará durante el Período de Vigencia y por el tiempo adicional razonable y prudente que resulte necesario para atender reclamos, investigaciones, obligaciones legales, procedimientos judiciales o administrativos, cobranza, recuperación del Vehículo o defensa de los derechos de las Partes; y en todo caso por el plazo mínimo exigido por la normativa aplicable en materia de prevención de legitimación de capitales.'; },
  function(D){ return '11.6\tDerechos del Comprador. De conformidad con el artículo 28 de la Constitución de la República Bolivariana de Venezuela, el Comprador podrá solicitar a Pagasi, en cualquier momento y mediante comunicación escrita dirigida a las direcciones de la Cláusula 13, el acceso a la información que sobre él conste en los registros de Pagasi, así como su actualización, rectificación o supresión cuando resultare inexacta o cuando hubiere cesado la finalidad que justificó su tratamiento. Pagasi atenderá la solicitud dentro de los diez (10) días hábiles siguientes.'; },

  // ── 12 ──
  function(D){ return '12. CONFIDENCIALIDAD'; },
  function(D){ return '12.1\tDeber de Confidencialidad. Las Partes se obligan a mantener estricta confidencialidad sobre la existencia, términos, condiciones y disposiciones de este Contrato, y no podrán revelarlos públicamente ni comunicarlos a terceros sin el consentimiento previo y por escrito de la(s) otra(s) Parte(s), salvo cuando la divulgación sea requerida por ley, reglamento, autoridad competente, tribunal, asesor legal, contable o financiero, aseguradora, entidad bancaria, cesionario o potencial cesionario de los créditos, o proveedor necesario para la ejecución del Contrato, o cuando sea razonablemente necesaria para ejercer derechos, cumplir obligaciones o defender intereses derivados de este Contrato. La Parte que realice una divulgación permitida deberá procurar que el receptor mantenga la información con carácter confidencial, en la medida en que ello sea razonablemente posible.'; },

  // ── 13 ──
  function(D){ return '13. NOTIFICACIONES'; },
  function(D){ return '13.1\tForma de las Notificaciones. Las notificaciones y comunicaciones entre las Partes se tendrán como válidas y perfeccionadas cuando se realicen por escrito y sean remitidas: (a) a las direcciones de correo electrónico (“E-Mail”) indicadas en la Sección 13.3, entendiéndose perfeccionadas al día hábil siguiente (a partir de las 00:00, hora de Venezuela, de ese día); o (b) a las direcciones físicas indicadas en la Sección 13.3, entendiéndose recibidas al día hábil siguiente de la fecha de recepción.'; },
  function(D){ return '13.2\tComunicaciones Operativas. Las Partes convienen que las comunicaciones de carácter operativo —tales como recordatorios de vencimiento, confirmaciones de pago, estados de cuenta, gestiones de cobranza extrajudicial— podrán ser válidamente remitidas mediante mensajería instantánea (WhatsApp) o mensajes de texto (SMS) a los números indicados en la Sección 13.3, teniendo pleno valor probatorio conforme al Decreto con Fuerza de Ley sobre Mensajes de Datos y Firmas Electrónicas. Las notificaciones relativas a incumplimientos, pérdida del beneficio del término, terminación anticipada, cesión y ejecución de garantías deberán realizarse conforme a la Sección 13.1.'; },
  function(D){ return '13.3\tDirecciones. Las Partes escogen como destino válido para practicar las notificaciones, comunicaciones, citaciones y/o entregas bajo este Contrato, las siguientes:'; },
  function(D){ return '(a)\tAl Comprador: (i) E-Mail: '+D.cliEmail+'; (ii) Dirección: '+D.cliDir+'; (iii) Teléfono / WhatsApp: '+D.cliTel+'.'; },
  function(D){ return D.hayFiador ? '(b)\tAl Fiador: (i) E-Mail: '+D.fiaEmail+'; (ii) Dirección: '+D.fiaDir+'; (iii) Teléfono / WhatsApp: '+D.fiaTel+'.' : ''; },
  // El correo, el domicilio y el telefono de Pagasi salen de Configuracion -> Empresa:
  // estaban escritos a mano y el contrato de la compania nueva mandaba al cliente a
  // llamar a la vieja (revisado el 22-sep-2026).
  function(D){ var _e=_empCtr(); return '('+(D.hayFiador?'c':'b')+')\tA Pagasi: (i) E-Mail: <strong>'+(_e.email||'N/A')+'</strong>; (ii) Dirección: <strong>'+(_e.dir||'N/A')+'</strong>; (iii) Teléfono / WhatsApp: <strong>'+(_e.tel||'N/A')+'</strong>.'; },
  function(D){ return 'Cualquier modificación de estas direcciones físicas, de E-Mail y de datos de contacto telefónicos será comunicada entre las Partes de inmediato y por escrito. Mientras no medie dicha comunicación, las notificaciones practicadas en las direcciones aquí indicadas se reputarán válidas.'; },

  // ── 14 ── (solo si hay fiador)
  function(D){ return D.hayFiador ? '14. FIANZA' : ''; },
  function(D){ return D.hayFiador ? '14.1\tConstitución de la Fianza. El Fiador se constituye en este acto en fiador solidario y principal pagador del Comprador frente a Pagasi, por todas y cada una de las obligaciones asumidas por el Comprador bajo el presente Contrato, incluyendo sin limitación el pago íntegro del Monto Total Adeudado, las Cuotas Quincenales, el Gasto Administrativo, los Intereses Financieros, los intereses moratorios, los Impuestos y cualesquiera otros montos, gastos, costos y costas derivados del mismo.' : ''; },
  function(D){ return D.hayFiador ? '14.2\tRenuncia a Beneficios. El Fiador renuncia expresamente a los beneficios de excusión y de división previstos en los artículos 1.812 y siguientes del Código Civil, así como a cualquier otro beneficio que pudiera corresponderle, de manera que Pagasi podrá exigirle el cumplimiento íntegro de las obligaciones garantizadas sin necesidad de requerir previamente al Comprador ni de ejecutar las garantías de la Cláusula 6.' : ''; },
  function(D){ return D.hayFiador ? '14.3\tVigencia de la Fianza. La fianza permanecerá vigente hasta la extinción total de las obligaciones garantizadas, y no se verá afectada ni extinguida por las prórrogas, modificaciones, refinanciamientos, planes o facilidades de pago que Pagasi pudiera conceder al Comprador, las cuales el Fiador acepta y autoriza desde ahora.' : ''; },
  function(D){ return D.hayFiador ? '14.4\tDeclaraciones del Fiador. El Fiador declara conocer íntegramente el contenido de este Contrato y de sus Anexos; que su patrimonio es suficiente para responder por las obligaciones garantizadas; y que le son aplicables, en lo pertinente, las declaraciones y garantías de la Cláusula 8 y las autorizaciones de tratamiento de datos de la Cláusula 11.' : ''; },
  function(D){ return D.hayFiador ? '14.5\tNotificaciones al Fiador. Las notificaciones al Fiador se practicarán en las direcciones indicadas en la Sección 13.3(b).' : ''; },

  // ── 15 ──
  function(D){ return '15. DISPOSICIONES GENERALES Y MISCELÁNEAS'; },
  function(D){ return '15.1\tLey Aplicable. El presente Contrato se regirá e interpretará de conformidad con las leyes de la República Bolivariana de Venezuela.'; },
  function(D){ return '15.2\tJurisdicción y Domicilio Especial. Para todos los efectos derivados de la interpretación, ejecución, cumplimiento, terminación o liquidación del presente Contrato, las Partes eligen como domicilio especial, único y excluyente la ciudad de Caracas, República Bolivariana de Venezuela, a la jurisdicción de cuyos tribunales declaran someterse, con renuncia expresa a cualquier otro fuero o domicilio que pudiera corresponderles; salvo respecto de las acciones reales, ejecutivas y de solicitud y práctica de medidas cautelares sobre el Vehículo previstas en la Sección 9.3, las cuales podrán intentarse ante los tribunales competentes del lugar donde se encuentre el Vehículo.'; },
  function(D){ return '15.3\tCesión. Pagasi podrá ceder, transferir, descontar, dar en garantía o titularizar, total o parcialmente, los derechos de crédito derivados de este Contrato, así como ceder su posición contractual, sin necesidad del consentimiento del Comprador'+(D.hayFiador?' ni del Fiador':'')+', bastando la notificación prevista en el artículo 1.550 del Código Civil, la cual podrá practicarse conforme a la Cláusula 13. El Comprador'+(D.hayFiador?' y el Fiador declaran':' declara')+' aceptar desde ahora dicha cesión y darse por notificado'+(D.hayFiador?'s':'')+' a todos los efectos legales, quedando entendido que las garantías de la Cláusula 6'+(D.hayFiador?' y la Fianza':'')+' se transmitirán conjuntamente con el crédito cedido. El Comprador no podrá ceder su posición contractual ni sus derechos y obligaciones bajo este Contrato sin el consentimiento previo y por escrito de Pagasi.'; },
  function(D){ return '15.4\tRecursos Propios. Pagasi declara que el Financiamiento se otorga exclusivamente con recursos propios, y que no realiza actividad de intermediación financiera ni capta recursos del público en los términos del Decreto con Rango, Valor y Fuerza de Ley de Instituciones del Sector Bancario.'; },
  function(D){ return '15.5\tFuerza Mayor. Ninguna de las Partes será responsable por el incumplimiento de sus obligaciones cuando éste obedezca a caso fortuito o fuerza mayor debidamente acreditado, mientras dure el impedimento. Esta disposición no aplicará a las obligaciones de pago de sumas de dinero del Comprador, las cuales subsistirán en todo caso.'; },
  function(D){ return '15.6\tAcuerdo Definitivo y Vinculante. El presente Contrato tiene la naturaleza de contrato definitivo y vinculante entre las Partes, conforme a los términos y condiciones establecidos en el Código Civil. Contiene la totalidad de los acuerdos, derechos de crédito, obligaciones, términos y condiciones que regirán las circunstancias y hechos objeto del mismo, y sustituye cualquier acuerdo, oferta, cotización o entendimiento previo, verbal o escrito. Sus efectos serán inmediatos y vinculantes entre las Partes desde la Fecha de Celebración, sin perjuicio del cumplimiento de los requisitos de fecha cierta, registro e inscripción necesarios para la oponibilidad de las garantías frente a terceros.'; },
  function(D){ return '15.7\tModificaciones y No Renuncia. Ninguna disposición de este Contrato podrá ser modificada, renunciada o rescindida tácitamente, sino mediante instrumento escrito firmado por la Parte contra la cual se solicita la ejecución de dicha modificación, renuncia o terminación. Ningún incumplimiento o demora de cualquiera de las Partes en el ejercicio de cualquier derecho operará como renuncia al mismo.'; },
  function(D){ return '15.8\tSeparabilidad. En caso de que cualquier parte o sección del presente Contrato fuera declarada nula, inválida o inoperante, el mismo deberá interpretarse omitiendo única y exclusivamente las disposiciones así declaradas, procurando preservar la validez y eficacia del resto del Contrato, conforme a la intención de las Partes y a la buena fe.'; },
  function(D){ return '15.9\tTítulos y Encabezados. Los encabezados y títulos de las cláusulas se establecen únicamente para facilitar la lectura e interpretación del Contrato, y no constituyen parte integrante del mismo.'; },
  function(D){ return '15.10\tAnexos. Forman parte integrante de este Contrato los siguientes Anexos: Anexo “A” — Cronograma de Pagos; Anexo “B” — Detalle del Gasto Administrativo; Anexo “C” — Constancia de Recepción del Vehículo; Anexo “D” — Recaudos y Declaración de Conocimiento del Cliente.'; },
  function(D){ return '15.11\tEjemplares. Este Contrato se extiende y suscribe en '+(D.hayFiador?'tres (3)':'dos (2)')+' ejemplares que se reputarán como originales: uno que queda en poder del Comprador, '+(D.hayFiador?'uno en poder del Fiador y ':'')+'uno en poder de Pagasi.'; },
  function(D){ return '15.12\tTérminos Definidos. Los términos escritos con mayúscula inicial que no estén expresamente definidos en el cuerpo de este Contrato tendrán el significado que se les atribuye en el lugar de su primera aparición. Adicionalmente: “Bolívar(es)” significa la moneda de curso legal en Venezuela; “Dólar(es)” significa Dólares de los Estados Unidos de América; “Día Hábil” significa un día distinto de sábado, domingo o feriado nacional, en el que los bancos comerciales están abiertos y prestan servicios en Venezuela; “Venezuela” significa la República Bolivariana de Venezuela.'; }
];

var _GA_CIERRE = 'Las Partes firman el presente Contrato en señal de conformidad y aceptación, en la Fecha de Celebración.-';

// ── Estilos: mas apretados que los del contrato dra ─────────────────────
// El contrato es largo (15 clausulas + 4 anexos). A la letra del dra salian 18
// hojas; a dos columnas y con la letra un punto mas chica salen ~10, que es lo
// que se puede imprimir por cada moto. Es letra de contrato: densa y legible.
function _gaEstilos(){
  var az='#2563EB', azD='#1D4ED8';
  return {
    az:az, azD:azD,
    doc:"font-family:'Nunito Sans','Segoe UI',Arial,sans-serif;color:#1f2937;max-width:820px;margin:0 auto;padding:14px 22px;background:#fff",
    h1:'background:'+az+';color:#fff;text-align:center;padding:8px 12px;border-radius:4px;margin:0 0 8px;border-bottom:3px solid '+azD+';font-size:12px;font-weight:900;letter-spacing:.3px;line-height:1.3;column-span:all;break-after:avoid',
    cl:'color:'+az+';font-weight:900;font-size:9.2px;text-transform:uppercase;letter-spacing:.2px;margin:7px 0 3px;padding-bottom:2px;border-bottom:1.5px solid '+az+';break-after:avoid',
    p:'font-size:8.1px;line-height:1.36;color:#222;margin:0 0 3px;text-align:justify',
    sub:'font-size:8.1px;line-height:1.36;color:#222;margin:0 0 3px 8px;text-align:justify',
    def:'font-size:7.6px;line-height:1.3;color:#333;margin:0 0 2px 14px;text-align:justify',
    // Texto corrido a lo ancho (Adam, 15-sep-2026: "se descargan divididos y no
    // corridos"). Antes iba a dos columnas tipo periodico para ahorrar hojas, pero
    // el ahorro de verdad vino de la letra chica: corrido son 9 hojas en vez de 8.
    // La letra se queda en 8,1 px, como la eligio el.
    cols:'',
    // Los anexos fluyen uno tras otro (B y C caben juntos en una hoja). Lo
    // unico que no se parte son los bloques de firma, que ya lo traen puesto.
    anexo:'margin-top:12px'
  };
}

// ── Bloque de firmas (2 o 3 segun haya fiador) ──────────────────────────
function _gaFirmas(D, incluirPagasi){
  var f = [];
  f.push(['Por el Comprador', D.cliNom, 'C.I. '+(_draCedulaTxt(D.cli.cedula||D.cli.ci) || 'V-________')]);
  if(D.hayFiador) f.push(['Por el Fiador', D.fiaNom, 'C.I. '+(_draCedulaTxt(D.cli.fiador_ci) || 'V-________')]);
  if(incluirPagasi!==false) f.push(['Por Pagasi', '<strong>'+_empCtr().nom+'</strong>', 'RIF '+_empCtr().rif]);
  var n = f.length;
  // break-before:avoid = la firma se va con el parrafo que la precede, nunca sola arriba de una hoja
  return '<div style="display:flex;gap:24px;margin-top:12px;align-items:flex-start;page-break-inside:avoid;break-before:avoid;page-break-before:avoid">'
       + f.map(function(x){ return _draFirma(x[0], x[1], x[2], n); }).join('') + '</div>';
}

// ── Anexo contractual: pago exclusivo en dólares (3.14 bis) ─────────────
// Hoja que el abogado agregó el 24-nov-2026 («USD únicamente»). El texto es el suyo, tal cual. En su
// documento es una hoja suelta con dos firmas; aquí es un bloque que no se parte entre dos hojas y
// va justo después de las firmas del contrato, antes del Anexo A, con las mismas firmas del resto
// (el Fiador también, cuando hay).
var _GA_USD = [
  '<strong>3.14 bis. Moneda de pago y liberación de la deuda.</strong> Las Partes acuerdan expresamente que el Dólar de los Estados Unidos de América (USD) constituye tanto la moneda de cuenta como la moneda de pago de todas las obligaciones derivadas del presente Contrato. En consecuencia, el Comprador deberá pagar y extinguir sus obligaciones exclusivamente mediante la entrega efectiva de dólares estadounidenses a Pagasi, a través de los medios de pago en dicha moneda que esta haya autorizado por escrito.',
  'El Comprador no podrá imponer la cancelación total o parcial de la deuda mediante bolívares ni mediante otra moneda, activo o instrumento de pago, salvo autorización previa, expresa y escrita de Pagasi para el pago específico correspondiente. Dicha autorización indicará, cuando proceda, el medio de pago, la tasa de conversión legalmente aplicable, la fecha de referencia y las condiciones de acreditación. La aceptación excepcional de un pago distinto de USD no constituirá renuncia ni autorización para pagos posteriores.',
  '<strong>Prelación e interpretación.</strong> Esta disposición complementa la Sección 3.14 y prevalece, en caso de contradicción, sobre la enumeración de medios de pago en bolívares, Pago Móvil u otros instrumentos contenida en la Sección 3.15. La sola inclusión de dichos medios en la Sección 3.15 no implica autorización general para utilizarlos. Las restantes disposiciones del Contrato, incluida la Sección 3.20 sobre ajustes, permanecen sin modificación.',
  '<strong>Salvedad legal.</strong> Lo anterior se aplicará únicamente en la medida permitida por las normas imperativas venezolanas vigentes, incluidas las reglas sobre obligaciones en moneda extranjera y los derechos irrenunciables del consumidor. Si una norma imperativa reconoce al Comprador una facultad de pago en bolívares que no pueda excluirse contractualmente, prevalecerá dicha norma.',
  'Las Partes aceptan expresamente esta estipulación y la integran al Contrato.'
];
function _gaAnexoUSD(D, S_, fecha){
  return '<div style="'+S_.h1+'">ANEXO CONTRACTUAL — PAGO EXCLUSIVO EN DÓLARES ESTADOUNIDENSES</div>'
    + '<p style="'+S_.p+';color:#555">Contrato N° <strong>'+D.c.id+'</strong> · Fecha: <strong>'+fecha+'</strong></p>'
    + _GA_USD.map(function(t){ return '<p style="'+S_.p+'">'+t+'</p>'; }).join('')
    + _gaFirmas(D);
}

// ── Anexo A: cronograma con capital, interes y saldo ────────────────────
function _gaCronograma(D, S_){
  var F = D.F, num = D.num;
  var M = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  var celda = 'display:flex;flex-direction:column;gap:1px;padding:4px 6px;background:#fff;border:1px solid #BFDBFE;border-radius:4px;break-inside:avoid';
  var badge = 'display:inline-flex;align-items:center;justify-content:center;min-width:17px;height:17px;background:'+S_.az+';color:#fff;font-size:8.5px;font-weight:800;border-radius:50%;flex-shrink:0';
  var h = '<div style="margin:6px 0 4px">'
    + '<div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:5px;padding:6px 10px;font-size:8.8px;line-height:1.55;margin-bottom:6px">'
    + '<strong>Resumen:</strong> Precio del Vehículo: <strong>US$ '+num(F.precio)+'</strong> · Gasto Administrativo: <strong>US$ '+num(F.protect)+'</strong> · Inicial: <strong>US$ '+num(F.inicial)+'</strong> · '
    + 'Monto Financiado: <strong>US$ '+num(F.MF)+'</strong> · Tasa de Intereses Financieros: <strong>12% anual</strong> · Total Intereses Financieros: <strong>US$ '+num(F.intereses)+'</strong> · '
    + 'Tasa de Intereses Moratorios: <strong>3% anual</strong> (adicional a los Intereses Financieros) · N° de Cuotas: <strong>'+F.n+'</strong> · '
    + 'Cuota Quincenal: <strong>US$ '+num(F.cuota)+'</strong> · Monto Total Adeudado: <strong>US$ '+num(F.MTA)+'</strong>.</div>'
    + '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px">';
  F.filas.forEach(function(r){
    h += '<div style="'+celda+'">'
       + '<div style="display:flex;align-items:center;gap:5px"><span style="'+badge+'">'+r.n+'</span>'
       + '<span style="font-size:8.8px;color:#444;font-weight:600;flex:1;line-height:1.1">'+r.fecha.getDate()+' '+M[r.fecha.getMonth()]+' '+String(r.fecha.getFullYear()).slice(-2)+'</span>'
       + '<span style="font-size:9.2px;font-weight:800;color:'+S_.azD+';white-space:nowrap">$'+num(r.cuota)+'</span></div>'
       + '<div style="font-size:7.3px;color:#6b7280;line-height:1.2;padding-left:22px">cap '+num(r.capital)+' · int '+num(r.interes)+' · saldo '+num(r.saldo)+'</div>'
       + '</div>';
  });
  h += '</div>'
     + '<div style="display:flex;justify-content:space-between;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:4px;padding:4px 10px;margin-top:5px;font-size:8.8px;font-weight:800">'
     + '<span>TOTALES</span><span>Capital '+num(F.MF)+' · Intereses '+num(F.intereses)+' · <span style="color:'+S_.azD+'">Total '+num(F.MTA)+'</span></span></div>'
     + '<p style="'+S_.p+';font-size:8.4px;color:#555;margin-top:4px">La porción del Gasto Administrativo financiada se encuentra incluida dentro de “cap” (capital).</p>'
     + '</div>';
  return h;
}

// ── Anexo B: detalle del Gasto Administrativo ───────────────────────────
// El monto sale de la misma cuenta del contrato (lo que la cuota tiene por encima del 12 %). El
// DESGLOSE (B.2) no lo sabe el sistema: lo define el abogado. Mientras tanto salen los renglones
// para llenarlo, o lo que traiga la ficha de la empresa en `gastoAdmDetalle` ([{concepto, monto}]).
function _gaAnexoB(D, S_){
  var sub = function(t){ return '<div style="font-weight:800;color:'+S_.azD+';font-size:9.4px;margin:6px 0 2px">'+t+'</div>'; };
  var p = function(t){ return '<p style="'+S_.p+'">'+t+'</p>'; };
  var E = function(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); };
  var emp = (typeof _empresa==='object' && _empresa) ? _empresa : {};
  var det = Array.isArray(emp.gastoAdmDetalle) ? emp.gastoAdmDetalle.filter(function(x){ return x && String(x.concepto||'').trim(); }) : [];
  var lbl = 'padding:3px 8px;font-size:8.8px;border-bottom:1px solid #DBEAFE';
  var val = 'padding:3px 8px;font-size:8.8px;border-bottom:1px solid #DBEAFE;text-align:right;white-space:nowrap;width:26%';
  var th  = 'background:'+S_.az+';color:#fff;font-size:8.6px;padding:3px 8px;text-align:left';
  var filas = det.length
    ? det.map(function(x){ return '<tr><td style="'+lbl+'">'+E(x.concepto)+'</td><td style="'+val+'">'+((x.monto!=null && x.monto!=='') ? 'US$ '+D.num(x.monto) : D.b(14))+'</td></tr>'; }).join('')
    : [1,2,3,4].map(function(){ return '<tr><td style="'+lbl+'">'+D.b(70)+'</td><td style="'+val+'">US$ '+D.b(14)+'</td></tr>'; }).join('');
  return '<div style="'+S_.h1+'">ANEXO “B” — DETALLE DEL GASTO ADMINISTRATIVO</div>'
    + p('El presente Anexo forma parte integrante del Contrato.')
    + sub('B.1 Monto')
    + p(D.gasto+', incluido en el Monto Financiado.')
    + sub('B.2 Desglose de gastos administrativos efectivamente causados')
    + '<table style="width:100%;border-collapse:collapse;border:1px solid #BFDBFE;margin:4px 0">'
    + '<tr><th style="'+th+'">Concepto</th><th style="'+th+';text-align:right">Importe</th></tr>'
    + filas
    + '<tr><td style="'+lbl+';font-weight:800;background:#EFF6FF">Total del Gasto Administrativo</td><td style="'+val+';font-weight:800;background:#EFF6FF">'+D.gasto+'</td></tr></table>'
    + sub('B.3 Declaración del Comprador')
    + p('El Comprador declara conocer el monto y su inclusión en el cronograma de pagos.')
    + '<div style="display:flex;gap:24px;align-items:flex-start;margin-top:14px;page-break-inside:avoid">'
    +   _draFirma('Por el Comprador', D.cliNom, 'C.I. '+(_draCedulaTxt(D.cli.cedula||D.cli.ci) || 'V-________'), 2)
    +   _draFirma('Por Pagasi', '<strong>'+_empCtr().nom+'</strong>', 'RIF '+_empCtr().rif, 2)
    + '</div>';
}

// ── Anexo C: constancia de recepcion ────────────────────────────────────
function _gaAnexoC(D, S_){
  // Una moto nueva sale del concesionario siempre igual: 0 km, 10 litros y UNA llave
  // (la otra se la queda Pagasi como garantia). Se imprime asi y lo que no aplique se
  // tacha a mano. Los cascos ya no van: no se entregan (Adam, 22-sep-2026).
  var S = function(t){ return '<strong>'+t+'</strong>'; };
  var filas = [
    ['Concesionario que entrega', D.concNom], ['Factura de la Compraventa N° / fecha', D.facturaNum+' / '+D.facturaFecha],
    ['Kilometraje al momento de la recepción', S('0 km (vehículo nuevo)')], ['Estado de carrocería y pintura', S('Nuevo, sin detalles')],
    ['Estado mecánico y de funcionamiento', S('Nuevo, en funcionamiento')], ['Estado eléctrico y de luces', S('Nuevo, operativo')],
    ['Estado de neumáticos', S('Nuevos')], ['Nivel de combustible', S('10 litros')],
    ['Llaves recibidas (cantidad)', S('1')],
    ['Manuales y documentos recibidos', S('Manual del propietario y documentos del Vehículo')], ['Accesorios recibidos', S('Los de fábrica')],
    ['Certificado de origen (N° / entregado a Pagasi en depósito)', D.certOrigenNum+' · '+S('original entregado a Pagasi en depósito')], ['Póliza de Seguro (compañía y N°)', D.poliza],
    ['Observaciones', S('Sin observaciones')]
  ];
  var lbl = 'background:#EFF6FF;color:'+S_.azD+';font-weight:700;font-size:8.8px;padding:3px 8px;width:44%;border-bottom:1px solid #DBEAFE';
  var val = 'padding:3px 8px;font-size:8.8px;border-bottom:1px solid #DBEAFE';
  return '<div style="'+S_.h1+'">ANEXO “C” — CONSTANCIA DE RECEPCIÓN DEL VEHÍCULO</div>'
    + '<p style="'+S_.p+'">En <strong>Caracas</strong>, a los '+D.diaNum+' días del mes de '+D.mesNom+' de '+D.anioNum+', siendo las '+D.hora+', el Comprador deja constancia de que ha recibido del Concesionario el Vehículo identificado en los Considerandos del Contrato, previa inspección directa y personal, a su entera y cabal satisfacción, en las condiciones que a continuación se detallan.</p>'
    + '<table style="width:100%;border-collapse:collapse;border:1px solid #BFDBFE;margin:8px 0">'
    + filas.map(function(r){ return '<tr><td style="'+lbl+'">'+r[0]+'</td><td style="'+val+'">'+r[1]+'</td></tr>'; }).join('')
    + '</table>'
    + '<p style="'+S_.p+'">El Comprador declara que Pagasi no es vendedora del Vehículo y que no asume responsabilidad alguna por su estado, entrega, documentación o garantía, conforme a la Sección 1.5 del Contrato.</p>'
    + '<div style="display:flex;gap:24px;align-items:flex-start;margin-top:14px;page-break-inside:avoid">'
    +   _draFirma('Por el Comprador', D.cliNom, 'C.I. '+(_draCedulaTxt(D.cli.cedula||D.cli.ci) || 'V-________'), 2)
    +   _draFirma('Recibido por Pagasi (a los solos efectos de constancia)', '<strong>'+_empCtr().nom+'</strong>', 'RIF '+_empCtr().rif, 2)
    + '</div>';
}

// ── Anexo D: recaudos y KYC ─────────────────────────────────────────────
function _gaAnexoD(D, S_){
  var sub = function(t){ return '<div style="font-weight:800;color:'+S_.azD+';font-size:9.4px;margin:6px 0 2px">'+t+'</div>'; };
  var p = function(t){ return '<p style="'+S_.p+'">'+t+'</p>'; };
  // La misma lista que el formulario de "Documentos del contrato"
  var recaudos = _docsRecaudosLista(D.hayFiador);
  var lbl = 'padding:2.5px 8px;font-size:8.6px;border-bottom:1px solid #DBEAFE';
  var val = 'padding:2.5px 8px;font-size:8.6px;border-bottom:1px solid #DBEAFE;white-space:nowrap;width:24%';
  var quien = D.hayFiador ? 'El Comprador y el Fiador declaran' : 'El Comprador declara';
  return '<div style="'+S_.h1+'">ANEXO “D” — RECAUDOS Y DECLARACIÓN DE CONOCIMIENTO DEL CLIENTE</div>'
    + p('El presente Anexo forma parte integrante del Contrato y documenta los recaudos y la debida diligencia realizada respecto del Comprador'+(D.hayFiador?' y del Fiador':'')+', a los efectos de las declaraciones de la Cláusula 8 y de la normativa aplicable en materia de prevención de legitimación de capitales y financiamiento al terrorismo.')
    + sub('D.1 Recaudos Consignados')
    + '<table style="width:100%;border-collapse:collapse;border:1px solid #BFDBFE;margin:4px 0">'
    + '<tr><th style="background:'+S_.az+';color:#fff;font-size:8.6px;padding:3px 8px;text-align:left">Recaudo</th><th style="background:'+S_.az+';color:#fff;font-size:8.6px;padding:3px 8px;text-align:left">Consignado</th></tr>'
    + recaudos.map(function(r){ return '<tr><td style="'+lbl+'">'+r[1]+'</td><td style="'+val+'">'+D.recaudo(r[0])+'</td></tr>'; }).join('')
    + '<tr><td style="'+lbl+'">Otros: '+D.otrosTexto+'</td><td style="'+val+'">'+D.recaudo('otros')+'</td></tr></table>'
    + sub('D.2 Declaración sobre el Origen de los Fondos')
    + p('El Comprador declara que la actividad económica de la cual provienen los fondos destinados al pago de la Inicial y de las Cuotas Quincenales es: '+D.actividad+', con un ingreso mensual aproximado de '+D.ingresoMensual+'. El Comprador declara que dichos fondos provienen de actividades lícitas y se obliga a suministrar a Pagasi, cuando ésta lo requiera razonablemente, los soportes que lo acrediten.')
    + sub('D.3 Declaración PEP')
    + p(quien+' que: NO ostenta'+(D.hayFiador?'n':'')+' '+D.pepNo+' / SÍ ostenta'+(D.hayFiador?'n':'')+' '+D.pepSi+' la condición de Persona Expuesta Políticamente, ni son cónyuge, pariente dentro del segundo grado de afinidad o cuarto de consanguinidad, ni asociado cercano de una PEP. En caso afirmativo, especificar: '+D.pepDetalle+'.')
    + sub('D.4 Verificaciones Realizadas por Pagasi')
    + p('Consulta en listas restrictivas: fecha '+D.verFecha+' · resultado '+D.verRes+'. Verificación de identidad: fecha '+D.verFecha+' · medio '+(D.docs.verificado?'<strong>cédula y RIF</strong>':'<strong>N/A</strong>')+'. Verificación de domicilio: fecha '+D.verFecha+' · medio '+(D.docs.verificado?'<strong>comprobante de domicilio</strong>':'<strong>N/A</strong>')+'. Verificación del Vehículo ante el INTT: fecha '+D.verFecha+' · resultado '+D.verRes+'. Analista responsable: '+D.analista+'. Aprobación del financiamiento: fecha '+D.fechaLarga+' · hora '+D.hora+' · aprobado por '+D.aprobadoPor+'.')
    + _gaFirmas(D);
}

// ── Ensamblado ──────────────────────────────────────────────────────────
function _htmlContratoGA(credId){
  var D = _gaDatos(credId); if(!D) return null;
  // La revisión fiscal tiene su propio documento (más abajo); de aquí para abajo es el de siempre, intacto.
  if(D.fiscal) return _gaProDoc(D);
  var S_ = _gaEstilos(), c = D.c;
  var logo = _draLogo();
  var fecha = c.fecha ? new Date(c.fecha+'T12:00:00').toLocaleDateString('es-VE',{day:'2-digit',month:'long',year:'numeric'}) : '';
  // El preambulo (partes + considerandos) se imprime parrafo a parrafo, SIN
  // el "page-break-inside:avoid" que _draCuerpo le pone a cada bloque. Son
  // ~una pagina de texto seguido sin ningun titulo de clausula que cierre el
  // bloque, asi que el navegador lo saltaba entero a la pagina 2 y dejaba la
  // primera en blanco. Las clausulas numeradas si van por _draCuerpo.
  // Todo el cuerpo parrafo a parrafo, SIN los bloques anti-salto de
  // _draCuerpo: a dos columnas esos bloques dejan huecos al pie de cada
  // columna. El texto legal fluye entre columnas y hojas, que es lo normal.
  var parrafos = _GA_CUERPO.map(function(fn){
    var t = fn(D); return (t && String(t).trim()) ? _draParrafo(t, S_) : '';
  }).filter(Boolean);
  // La última cláusula (15.12) va en el mismo bloque que la frase de cierre y las firmas: así las
  // firmas nunca abren una hoja sin texto del contrato encima (pasaba con fiador y direcciones largas).
  var ultima = parrafos.pop() || '';
  var cuerpo = parrafos.join('');
  var anexoEntero = function(html){ return '<div style="'+S_.anexo+';break-inside:avoid;page-break-inside:avoid">'+html+'</div>'; };

  return '<div class="cdoc" style="'+S_.doc+'">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">'
    +   (logo?'<img src="'+logo+'" style="height:40px;object-fit:contain">':'<div></div>')
    +   '<div style="font-size:10.5px;color:#555;text-align:right;line-height:1.7">'
    +     '<strong>N° de Contrato:</strong> '+c.id+'<br><strong>Fecha:</strong> <strong>'+fecha+'</strong></div></div>'
    + '<div style="'+S_.h1+'">CONTRATO DE FINANCIAMIENTO PARA LA ADQUISICIÓN DE VEHÍCULO AUTOMOTOR, CON GARANTÍAS'+(D.hayFiador?', FIANZA':'')+' Y GASTO ADMINISTRATIVO</div>'
    + '<div style="'+S_.cols+'">' + cuerpo + '</div>'
    + '<div style="break-inside:avoid;page-break-inside:avoid">'
    +   ultima
    +   '<div style="margin-top:10px">' + _draParrafo(_GA_CIERRE, S_) + '</div>'
    +   _gaFirmas(D)
    + '</div>'
    // ── Anexo contractual «pago exclusivo en dólares»: entero en una hoja, nunca partido ──
    // (en el «USD Consolidado» esta hoja ya no existe: su contenido está en la 3.14 y la 3.15)
    + (D.consolidado ? '' : anexoEntero(_gaAnexoUSD(D, S_, fecha)))
    // ── Anexos: fluyen uno tras otro; cada uno evita partirse, pero no fuerza hoja nueva ──
    // El Anexo A va entero: cuando empieza debajo de las firmas del contrato (siempre, ya sin la hoja de
    // dólares; antes, solo con fiador y direcciones largas) el cronograma quedaba partido entre dos hojas.
    + anexoEntero('<div style="'+S_.h1+'">ANEXO “A” — CRONOGRAMA DE PAGOS</div>'
      + '<p style="'+S_.p+'">El presente Anexo forma parte integrante del Contrato y refleja el calendario de vencimiento de las Cuotas Quincenales a cargo del Comprador, con el desglose de capital, Intereses Financieros y saldo insoluto.</p>'
      + _gaCronograma(D, S_)
      + '<div style="break-inside:avoid;page-break-inside:avoid">'
      +   '<p style="'+S_.p+';margin-top:6px">El Comprador'+(D.hayFiador?' y el Fiador declaran':' declara')+' conocer y aceptar el presente cronograma de pagos.</p>'
      +   _gaFirmas(D, false)
      + '</div>')
    // El Anexo B es corto: va entero, para que «B.1 Monto» no quede al pie de una hoja y la cifra en la siguiente
    + anexoEntero(_gaAnexoB(D, S_))
    // El Anexo C tampoco se parte: con fiador y direcciones largas la firma quedaba sola en una hoja (revisión del 24-nov-2026)
    + anexoEntero(_gaAnexoC(D, S_))
    // El Anexo D (recaudos y KYC) va entero en su propia hoja: es el que se
    // llena a mano con el cliente delante y no puede quedar partido.
    + '<div style="page-break-before:always;break-inside:avoid">' + _gaAnexoD(D, S_) + '</div>'
    + '</div>';
}
// ══════════════════════════════════════════════════════════════════════════
// EL DOCUMENTO DE LA «REVISIÓN FISCAL»
// ══════════════════════════════════════════════════════════════════════════
// Adam, 2-dic-2026, al ver la muestra: «hazlo mejor visualmente... tiene que quedar súper profesional».
// El TEXTO es el del abogado, sin una palabra de más ni de menos (lo vigila la huella de las pruebas);
// lo que cambia es la presentación: encabezado, un cuadro con los datos de la operación (son las mismas
// cifras del contrato), títulos y tablas sobrios, firmas limpias y, en cada hoja impresa, un pie con la
// empresa, el número de contrato y «Página X de Y».
// Solo lo usa la revisión fiscal: los contratos anteriores siguen saliendo con el documento de siempre.
// Adam, al ver los dos primeros estilos: «me gustan pero es muy diferente al que teníamos... hazlo parecido pero
// mejor». Por eso el tema que se usa es «marca»: la barra azul del título, los títulos azules de las cláusulas, las
// barras de los anexos, las tablas y las firmas son los de siempre; lo nuevo es el cuadro de la operación, la tabla
// del cronograma y el pie de página. Los otros dos temas quedan disponibles por si se quiere cambiar.
var _GA_PRO_TEMA = 'marca';
var _GA_PRO_TEMAS = {
  marca:   { f:"'Nunito Sans','Segoe UI',Arial,sans-serif", ft:"'Nunito','Nunito Sans','Segoe UI',Arial,sans-serif", ink:'#222', str:'#111827', navy:'#1D4ED8', brand:'#2563EB', mut:'#64748B', line:'#BFDBFE', bg:'#EFF6FF', tam:'8.1px', alto:'1.38', barra:true },
  moderno: { f:"'Nunito Sans','Segoe UI',Arial,sans-serif", ft:"'Nunito','Nunito Sans','Segoe UI',Arial,sans-serif", ink:'#1E293B', str:'#0F172A', navy:'#0B2559', brand:'#2563EB', mut:'#64748B', line:'#CBD5E1', bg:'#F4F7FC', tam:'8.1px', alto:'1.4' },
  clasico: { f:"Georgia,'Times New Roman',serif", ft:"Georgia,'Times New Roman',serif", ink:'#1F2937', str:'#111827', navy:'#14213D', brand:'#9A7B4F', mut:'#6B7280', line:'#D4D4D8', bg:'#F7F6F3', tam:'7.9px', alto:'1.42' }
};
function _gaProEsc(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
// Un párrafo del cuerpo. Mismas reglas de siempre: título de cláusula, subcláusula con su titulillo, literal o párrafo.
function _gaProParrafo(txt){
  var m = /^(\d{1,2}\.)\s+([A-ZÁÉÍÓÚÑ].*)$/.exec(txt);
  if(m) return '<div class="cp-cl"><i>'+m[1]+'</i> '+m[2]+'</div>';
  if(/^\d{1,2}\.\d{1,2}\t?/.test(txt)) return '<p class="cp-sub">'+txt.replace(/^(\d{1,2}\.\d{1,2})\t?\s*([^.]{3,85}\.)/, '<b>$1 $2</b>')+'</p>';
  if(/^\((?:[a-z]|ii|iii)\)/.test(txt)) return '<p class="cp-sub">'+txt.replace(/^(\((?:[a-z]|ii|iii)\))\t?\s*/, '<b>$1</b> ')+'</p>';
  return '<p class="cp-p">'+txt.replace(/^CONSIDERANDO QUE/, '<b class="cp-con">CONSIDERANDO QUE</b>')+'</p>';
}
// Firmas: la raya, el rol en pequeño, el nombre y su identificación. `lista` = [[rol, nombre, identificación], ...]
function _gaProFirmas(lista){
  var T = _GA_PRO_TEMAS[_GA_PRO_TEMA] || _GA_PRO_TEMAS.marca;
  if(T.barra){
    // Las mismas firmas de los contratos anteriores (_draFirma); una sola va centrada, no de lado a lado
    var n = Math.max(2, lista.length);
    return '<div class="cp-firmas" style="gap:24px;margin-top:12px;align-items:flex-start'+(lista.length === 1 ? ';justify-content:center' : '')+'">'
      + lista.map(function(x){ return _draFirma(x[0], x[1], x[2], n); }).join('') + '</div>';
  }
  return '<div class="cp-firmas'+(lista.length === 1 ? ' una' : '')+'">' + lista.map(function(x){
    var rep = (x[0] === 'Por Pagasi' && typeof _firmaRepImg === 'function') ? _firmaRepImg('max-height:50px;max-width:88%;object-fit:contain;margin-bottom:-6px') : '';
    return '<div class="cp-f"><div class="esp">'+rep+'</div><div class="raya"><div class="rol">'+x[0]+'</div><div class="nom">'+x[1]+'</div><div>'+x[2]+'</div><div>Fecha: __________</div></div></div>';
  }).join('') + '</div>';
}
function _gaProQuienes(D, conPagasi, rolPagasi){
  var f = [['Por el Comprador', D.cliNom, 'C.I. '+(_draCedulaTxt(D.cli.cedula||D.cli.ci) || 'V-________')]];
  if(D.hayFiador) f.push(['Por el Fiador', D.fiaNom, 'C.I. '+(_draCedulaTxt(D.cli.fiador_ci) || 'V-________')]);
  if(conPagasi !== false) f.push([rolPagasi || 'Por Pagasi', '<strong>'+_empCtr().nom+'</strong>', 'RIF '+_empCtr().rif]);
  return f;
}
function _gaProTitulo(letra, titulo){
  return '<div class="cp-anh"><span>ANEXO “'+letra+'”</span> <b class="g">—</b> <b>'+titulo+'</b></div>';
}
function _gaProCss(T, pagina, pieIzq, pieCentro){
  var txt = function(x){ return String(x==null?'':x).replace(/[\\"<>\u0000-\u001f\u007f]/g, ' '); };
  var pie = 'font-family:Arial,Helvetica,sans-serif;font-size:6.6pt;color:#64748B';
  return '<style data-ctr-pie="1">'
    + '@page '+pagina+'{size:Letter;margin:12mm 14mm 16mm;'
    +   '@bottom-left{content:"'+txt(pieIzq)+'";'+pie+'}'
    +   '@bottom-center{content:"'+txt(pieCentro)+'";'+pie+'}'
    +   '@bottom-right{content:"Página " counter(page) " de " counter(pages);'+pie+'}}'
    + '.ctr-pro{font-family:'+T.f+';color:'+T.ink+';font-size:'+T.tam+';line-height:'+T.alto+';max-width:820px;margin:0 auto;padding:18px 26px;background:#fff}'
    // Al imprimir: sin márgenes propios (los pone la hoja). Y como cada contrato tiene su «hoja con nombre», el
    // navegador ya salta de página al empezar y al terminar: los saltos y el renglón suelto que el sistema pone
    // alrededor sobran, y dejarían una hoja en blanco. Solo donde el navegador tiene hojas con nombre (@supports):
    // en uno que no las tenga, los saltos de siempre se quedan.
    + '@media print{.ctr-pro{padding:0;max-width:none}}'
    + '@supports (page:auto){@media print{.ctr-pro~br{display:none}.ctr-pro+div[style*="break-before"]{display:none}div[style*="break-before"]:has(+.ctr-pro){display:none}}}'
    + '.ctr-pro strong{color:'+T.str+'}'
    + '.ctr-pro .cp-aviso{border:1.5px solid #DC2626;background:#FEF2F2;color:#991B1B;font-weight:800;font-size:9.5px;border-radius:5px;padding:8px 12px;margin:0 0 10px;text-align:center}'
    + '.ctr-pro .cp-top{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:9px;border-bottom:2px solid '+T.navy+'}'
    + '.ctr-pro .cp-top img{height:34px;object-fit:contain}'
    + '.ctr-pro .cp-ref{text-align:right;font-size:8.4px;color:'+T.mut+';line-height:1.5}'
    + '.ctr-pro .cp-ref b{display:block;font-family:'+T.ft+';color:'+T.navy+';font-size:12.5px;font-weight:900;letter-spacing:.8px;line-height:1.25}'
    + '.ctr-pro .cp-k{font-size:6.5px;font-weight:800;letter-spacing:1.1px;text-transform:uppercase;color:'+T.mut+'}'
    + '.ctr-pro .cp-tit{text-align:center;margin:15px 0 0}'
    + '.ctr-pro .cp-tit1{font-family:'+T.ft+';font-size:17px;font-weight:900;letter-spacing:2.4px;color:'+T.navy+';line-height:1.2}'
    + '.ctr-pro .cp-tit2{font-size:8.2px;font-weight:700;letter-spacing:1.1px;color:'+T.mut+';margin-top:4px}'
    + '.ctr-pro .cp-regla{height:2px;width:48px;background:'+T.brand+';margin:9px auto 12px}'
    + '.ctr-pro .cp-res{display:grid;grid-template-columns:1.3fr 1.2fr 1.1fr .9fr;border:1px solid '+T.line+';border-radius:6px;overflow:hidden;margin:0 0 12px;break-inside:avoid}'
    + '.ctr-pro .cp-res>div{padding:7px 10px 8px;border-right:1px solid '+T.line+';background:'+T.bg+'}'
    + '.ctr-pro .cp-res>div:last-child{border-right:none;background:'+T.navy+'}'
    + '.ctr-pro .cp-res>div:last-child .cp-k,.ctr-pro .cp-res>div:last-child .cp-s{color:rgba(255,255,255,.72)}'
    + '.ctr-pro .cp-res>div:last-child .cp-v,.ctr-pro .cp-res>div:last-child .cp-v strong{color:#fff}'
    + '.ctr-pro .cp-v{font-family:'+T.ft+';font-size:9.8px;font-weight:800;color:'+T.str+';margin-top:2px;line-height:1.25}'
    + '.ctr-pro .cp-s{font-size:7.4px;color:'+T.mut+';margin-top:1px}'
    + '.ctr-pro .cp-p{margin:0 0 3.2px;text-align:justify}'
    + '.ctr-pro .cp-sub{margin:0 0 3.2px 9px;text-align:justify}'
    + '.ctr-pro .cp-sub>b:first-child{color:'+T.navy+'}'
    + '.ctr-pro .cp-con{color:'+T.navy+';letter-spacing:.3px}'
    + '.ctr-pro .cp-cl{font-family:'+T.ft+';font-size:9.3px;font-weight:900;letter-spacing:.7px;color:'+T.navy+';margin:9px 0 4px;padding-bottom:2.5px;border-bottom:1px solid '+T.line+';break-after:avoid;page-break-after:avoid}'
    + '.ctr-pro .cp-cl i{font-style:normal;color:'+T.brand+'}'
    + '.ctr-pro .cp-an{margin-top:16px}'
    + '.ctr-pro .cp-entero{break-inside:avoid;page-break-inside:avoid}'
    + '.ctr-pro .cp-anh{border-top:2px solid '+T.navy+';border-bottom:1px solid '+T.line+';padding:7px 0 6px;margin:0 0 8px;break-after:avoid;page-break-after:avoid}'
    + '.ctr-pro .cp-anh span{font-family:'+T.ft+';font-size:7.8px;font-weight:900;letter-spacing:1.5px;color:#fff;background:'+T.navy+';border-radius:3px;padding:2.5px 7px}'
    + '.ctr-pro .cp-anh b{font-family:'+T.ft+';font-size:11px;font-weight:900;letter-spacing:.9px;color:'+T.navy+'}'
    + '.ctr-pro .cp-anh b.g{color:'+T.line+';font-weight:400}'
    + '.ctr-pro .cp-box{background:'+T.bg+';border:1px solid '+T.line+';border-left:3px solid '+T.brand+';border-radius:4px;padding:7px 11px;font-size:8.6px;line-height:1.6;margin:0 0 8px}'
    + '.ctr-pro .cp-t{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;margin:0 0 6px}'
    + '.ctr-pro .cp-t thead{display:table-header-group}'
    + '.ctr-pro .cp-t th{font-family:'+T.ft+';font-size:7px;font-weight:800;letter-spacing:.7px;text-transform:uppercase;color:'+T.navy+';text-align:right;padding:4.5px 6px;border-top:1px solid '+T.line+';border-bottom:1.5px solid '+T.navy+';background:'+T.bg+';white-space:nowrap}'
    + '.ctr-pro .cp-t td{font-size:8.3px;text-align:right;padding:2.5px 6px;border-bottom:1px solid #E5E9F0;white-space:nowrap}'
    + '.ctr-pro .cp-t th:first-child,.ctr-pro .cp-t td:first-child{text-align:left}'
    + '.ctr-pro .cp-t tr{break-inside:avoid;page-break-inside:avoid}'
    + '.ctr-pro .cp-t tr.tot td{font-weight:800;color:'+T.str+';border-top:1.5px solid '+T.navy+';border-bottom:none;background:'+T.bg+'}'
    + '.ctr-pro .cp-t td.fuerte{font-weight:800;color:'+T.navy+'}'
    + '.ctr-pro .cp-kv td{text-align:left;white-space:normal;padding:3.2px 8px}'
    + '.ctr-pro .cp-kv td:first-child{width:44%;font-weight:700;color:'+T.navy+';background:'+T.bg+'}'
    + '.ctr-pro .cp-kv td.si{width:24%;white-space:nowrap}'
    + '.ctr-pro .cp-h{font-family:'+T.ft+';font-weight:800;color:'+T.navy+';font-size:9.2px;margin:7px 0 2px}'
    + '.ctr-pro .cp-raya{border-bottom:1px solid #94a3b8;height:15px;margin:0 0 3px}'
    + '.ctr-pro .cp-firmas{display:flex;gap:28px;margin-top:8px;break-inside:avoid;page-break-inside:avoid;break-before:avoid;page-break-before:avoid}'
    + '.ctr-pro .cp-f{flex:1;text-align:center;font-size:8.6px;line-height:1.5}'
    + '.ctr-pro .cp-firmas.una{justify-content:center}.ctr-pro .cp-firmas.una .cp-f{flex:0 0 46%}'
    + (T.barra ? ''
      // «Parecido al de siempre»: barra azul para el título y los anexos, títulos de cláusula azules con su raya,
      // tablas con encabezado azul y celdas celestes. Colores y medidas de los contratos anteriores.
      + '.ctr-pro .cp-top{border-bottom:none;padding-bottom:0;align-items:center}.ctr-pro .cp-top img{height:40px}'
      + '.ctr-pro .cp-ref{font-size:9.4px;color:#555;line-height:1.55}.ctr-pro .cp-ref b{color:#111827;font-size:12.5px}'
      + '.ctr-pro .cp-bar{background:'+T.brand+';color:#fff;text-align:center;padding:9px 14px 8px;border-radius:5px;border-bottom:3px solid '+T.navy+';margin:12px 0 9px}'
      + '.ctr-pro .cp-bar .t1{font-family:'+T.ft+';font-size:14px;font-weight:900;letter-spacing:1.4px;line-height:1.25}'
      + '.ctr-pro .cp-bar .t2{font-size:8.2px;font-weight:700;letter-spacing:.7px;opacity:.93;margin-top:2px}'
      + '.ctr-pro .cp-res{border-color:'+T.line+';border-radius:5px}.ctr-pro .cp-res>div{border-right-color:'+T.line+'}.ctr-pro .cp-res>div:last-child{background:'+T.brand+'}'
      + '.ctr-pro .cp-cl{color:'+T.brand+';text-transform:uppercase;letter-spacing:.2px;font-size:9.2px;margin:7px 0 3px;padding-bottom:2px;border-bottom:1.5px solid '+T.brand+'}.ctr-pro .cp-cl i{color:'+T.brand+'}'
      + '.ctr-pro .cp-anh{background:'+T.brand+';border:none;border-bottom:3px solid '+T.navy+';border-radius:5px;padding:8px 12px;text-align:center;color:#fff}'
      + '.ctr-pro .cp-anh span,.ctr-pro .cp-anh b,.ctr-pro .cp-anh b.g{background:none;color:#fff;padding:0;font-family:'+T.ft+';font-size:12px;font-weight:900;letter-spacing:.3px}'
      + '.ctr-pro .cp-box{border-left:1px solid '+T.line+';border-radius:5px}'
      + '.ctr-pro .cp-t{border:1px solid '+T.line+'}'
      + '.ctr-pro .cp-t th{background:'+T.brand+';color:#fff;border-top:none;border-bottom:none;text-transform:none;letter-spacing:.2px;font-size:7.9px;padding:4px 6px}'
      + '.ctr-pro .cp-t td{border-bottom:1px solid #DBEAFE}'
      + '.ctr-pro .cp-t tbody tr:nth-child(even) td{background:#F8FAFF}'
      + '.ctr-pro .cp-t tr.tot td{border-top:none;background:'+T.bg+'}'
      + '.ctr-pro .cp-t td.fuerte{color:'+T.navy+'}'
      + '.ctr-pro .cp-kv tbody tr td{background:none}.ctr-pro .cp-kv td:first-child{background:'+T.bg+';color:'+T.navy+'}'
      : '')
    + '.ctr-pro .cp-f .esp{height:44px;display:flex;align-items:flex-end;justify-content:center}'
    + '.ctr-pro .cp-f .raya{border-top:1px solid '+T.str+';margin:0 8px;padding-top:4px}'
    + '.ctr-pro .cp-f .rol{font-size:6.6px;font-weight:800;letter-spacing:1.3px;text-transform:uppercase;color:'+T.mut+'}'
    + '.ctr-pro .cp-f .nom{font-family:'+T.ft+';font-weight:800;color:'+T.str+';font-size:9px}'
    + '</style>';
}
function _gaProDoc(D){
  var T = _GA_PRO_TEMAS[_GA_PRO_TEMA] || _GA_PRO_TEMAS.marca, c = D.c, F = D.FF, num = D.num, emp = _empCtr(), E = _gaProEsc;
  var M = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  var fecha = c.fecha ? new Date(c.fecha+'T12:00:00').toLocaleDateString('es-VE',{day:'2-digit',month:'long',year:'numeric'}) : '';
  var logo = _draLogo();
  var pagina = 'ctr' + (String(c.id == null ? '' : c.id).replace(/[^A-Za-z0-9]/g, function(ch){ return '_' + ch.charCodeAt(0).toString(16); }) || 'x');
  var p = function(t){ return '<p class="cp-p">'+t+'</p>'; }, h = function(t){ return '<div class="cp-h">'+t+'</div>'; };
  var anexo = function(letra, titulo, html, entero, hojaNueva){
    return '<div class="cp-an'+(entero ? ' cp-entero' : '')+'"'+(hojaNueva ? ' style="page-break-before:always;break-before:page"' : '')+'>'+_gaProTitulo(letra, titulo)+html+'</div>';
  };
  // ── El cuerpo: el mismo de _GA_CUERPO; la última cláusula va con el cierre y las firmas ──
  var parrafos = _GA_CUERPO.map(function(fn){ var t = fn(D); return (t && String(t).trim()) ? _gaProParrafo(String(t)) : ''; }).filter(Boolean);
  var ultima = parrafos.pop() || '';
  // ── Anexo A ──
  var filasA = F.filas.map(function(r){
    return '<tr><td><strong>'+r.n+'</strong> · '+r.fecha.getDate()+' '+M[r.fecha.getMonth()]+' '+String(r.fecha.getFullYear()).slice(-2)+'</td>'
      + '<td>'+num(r.capital)+'</td><td>'+num(r.interes)+'</td><td>'+num(r.gasto)+'</td><td>'+num(r.iva)+'</td><td class="fuerte">'+num(r.cuota)+'</td><td>'+num(r.saldo)+'</td><td>'+num(r.saldoGasto)+'</td></tr>';
  }).join('');
  var anexoA = '<div class="cp-box">Precio del Vehículo: <strong>US$ '+num(F.precio)+'</strong> · Inicial: <strong>US$ '+num(F.inicial)+'</strong> · Principal: <strong>US$ '+num(F.principal)+'</strong> · '
    + 'Intereses financieros (12% anual): <strong>US$ '+num(F.intereses)+'</strong> · Gasto Administrativo: <strong>US$ '+num(F.gasto)+'</strong> · IVA aplicable: <strong>US$ '+num(F.iva)+'</strong> · '
    + 'Total: <strong>US$ '+num(F.MTA)+'</strong>. Mora: <strong>3% anual</strong> conforme a la Sección 3.12. Número de cuotas: <strong>'+F.n+'</strong>.</div>'
    + '<table class="cp-t"><thead><tr><th>Cuota / fecha</th><th>Principal</th><th>Interés</th><th>Gasto adm.</th><th>IVA</th><th>Total</th><th>Saldo principal</th><th>Saldo gasto</th></tr></thead>'
    + '<tbody>'+filasA+'<tr class="tot"><td>Totales</td><td>'+num(F.capital)+'</td><td>'+num(F.intereses)+'</td><td>'+num(F.gasto)+'</td><td>'+num(F.iva)+'</td><td>'+num(F.MTA)+'</td><td></td><td></td></tr></tbody></table>'
    + '<div class="cp-entero">'
    +   p('La amortización del principal (recuperación de capital, no sujeta a IVA como servicio de Pagasi), los intereses y el Gasto Administrativo se registran independientemente. El IVA del Gasto Administrativo se desglosa a la alícuota legal aplicable. Otros tributos, si proceden, se detallarán separadamente. El Comprador'+(D.hayFiador?' y el Fiador declaran':' declara')+' conocer y aceptar el cronograma.')
    +   _gaProFirmas(_gaProQuienes(D, false))
    + '</div>';
  // ── Anexo B: tal cual lo numeró el abogado. El detalle de los servicios (B.2) sale de la ficha de la empresa
  //    (`gastoAdmServicios`, un texto) si está cargado; si no, quedan dos renglones para escribirlo. ──
  var ficha = (typeof _empresa==='object' && _empresa) ? _empresa : {};
  var serv = String(ficha.gastoAdmServicios == null ? '' : ficha.gastoAdmServicios).trim();
  var anexoB = p('<b>B.1</b> Contraprestación a precio alzado: '+D.gasto+', independiente del principal, más IVA aplicable: '+D.iva+'.')
    + p('<b>B.2</b> Servicios de estructuración y administración operativa del crédito: '+(serv ? E(serv)+'.' : ''))
    + (serv ? '' : '<div class="cp-raya"></div><div class="cp-raya"></div>')
    + p('<b>B.3</b> El Comprador acepta el monto y su pago fraccionado conforme al Anexo A y los ajustes de la Sección 3.20.')
    + _gaProFirmas([['Por el Comprador', D.cliNom, 'C.I. '+(_draCedulaTxt(D.cli.cedula||D.cli.ci) || 'V-________')], ['Por Pagasi', '<strong>'+emp.nom+'</strong>', 'RIF '+emp.rif]]);
  // ── Anexo C: lo mismo que el de siempre (una moto nueva sale igual del concesionario) ──
  var S = function(t){ return '<strong>'+t+'</strong>'; };
  var filasC = [
    ['Concesionario que entrega', D.concNom], ['Factura de la Compraventa N° / fecha', D.facturaNum+' / '+D.facturaFecha],
    ['Kilometraje al momento de la recepción', S('0 km (vehículo nuevo)')], ['Estado de carrocería y pintura', S('Nuevo, sin detalles')],
    ['Estado mecánico y de funcionamiento', S('Nuevo, en funcionamiento')], ['Estado eléctrico y de luces', S('Nuevo, operativo')],
    ['Estado de neumáticos', S('Nuevos')], ['Nivel de combustible', S('10 litros')],
    ['Llaves recibidas (cantidad)', S('1')],
    ['Manuales y documentos recibidos', S('Manual del propietario y documentos del Vehículo')], ['Accesorios recibidos', S('Los de fábrica')],
    ['Certificado de origen (N° / entregado a Pagasi en depósito)', D.certOrigenNum+' · '+S('original entregado a Pagasi en depósito')], ['Póliza de Seguro (compañía y N°)', D.poliza],
    ['Observaciones', S('Sin observaciones')]
  ];
  var anexoC = p('En <strong>Caracas</strong>, a los '+D.diaNum+' días del mes de '+D.mesNom+' de '+D.anioNum+', siendo las '+D.hora+', el Comprador deja constancia de que ha recibido del Concesionario el Vehículo identificado en los Considerandos del Contrato, previa inspección directa y personal, a su entera y cabal satisfacción, en las condiciones que a continuación se detallan.')
    + '<table class="cp-t cp-kv"><tbody>'+filasC.map(function(r){ return '<tr><td>'+r[0]+'</td><td>'+r[1]+'</td></tr>'; }).join('')+'</tbody></table>'
    + p('El Comprador declara que Pagasi no es vendedora del Vehículo y que no asume responsabilidad alguna por su estado, entrega, documentación o garantía, conforme a la Sección 1.5 del Contrato.')
    + _gaProFirmas([['Por el Comprador', D.cliNom, 'C.I. '+(_draCedulaTxt(D.cli.cedula||D.cli.ci) || 'V-________')], ['Recibido por Pagasi (a los solos efectos de constancia)', '<strong>'+emp.nom+'</strong>', 'RIF '+emp.rif]]);
  // ── Anexo D ──
  var recaudos = _docsRecaudosLista(D.hayFiador);
  var quien = D.hayFiador ? 'El Comprador y el Fiador declaran' : 'El Comprador declara';
  var anexoD = p('El presente Anexo forma parte integrante del Contrato y documenta los recaudos y la debida diligencia realizada respecto del Comprador'+(D.hayFiador?' y del Fiador':'')+', a los efectos de las declaraciones de la Cláusula 8 y de la normativa aplicable en materia de prevención de legitimación de capitales y financiamiento al terrorismo.')
    + h('D.1 Recaudos Consignados')
    + '<table class="cp-t cp-kv"><thead><tr><th>Recaudo</th><th style="text-align:left">Consignado</th></tr></thead><tbody>'
    + recaudos.map(function(r){ return '<tr><td style="font-weight:400;background:none;width:auto;color:inherit">'+r[1]+'</td><td class="si">'+D.recaudo(r[0])+'</td></tr>'; }).join('')
    + '<tr><td style="font-weight:400;background:none;width:auto;color:inherit">Otros: '+D.otrosTexto+'</td><td class="si">'+D.recaudo('otros')+'</td></tr></tbody></table>'
    + h('D.2 Declaración sobre el Origen de los Fondos')
    + p('El Comprador declara que la actividad económica de la cual provienen los fondos destinados al pago de la Inicial y de las Cuotas Quincenales es: '+D.actividad+', con un ingreso mensual aproximado de '+D.ingresoMensual+'. El Comprador declara que dichos fondos provienen de actividades lícitas y se obliga a suministrar a Pagasi, cuando ésta lo requiera razonablemente, los soportes que lo acrediten.')
    + h('D.3 Declaración PEP')
    + p(quien+' que: NO ostenta'+(D.hayFiador?'n':'')+' '+D.pepNo+' / SÍ ostenta'+(D.hayFiador?'n':'')+' '+D.pepSi+' la condición de Persona Expuesta Políticamente, ni son cónyuge, pariente dentro del segundo grado de afinidad o cuarto de consanguinidad, ni asociado cercano de una PEP. En caso afirmativo, especificar: '+D.pepDetalle+'.')
    + h('D.4 Verificaciones Realizadas por Pagasi')
    + p('Consulta en listas restrictivas: fecha '+D.verFecha+' · resultado '+D.verRes+'. Verificación de identidad: fecha '+D.verFecha+' · medio '+(D.docs.verificado?'<strong>cédula y RIF</strong>':'<strong>N/A</strong>')+'. Verificación de domicilio: fecha '+D.verFecha+' · medio '+(D.docs.verificado?'<strong>comprobante de domicilio</strong>':'<strong>N/A</strong>')+'. Verificación del Vehículo ante el INTT: fecha '+D.verFecha+' · resultado '+D.verRes+'. Analista responsable: '+D.analista+'. Aprobación del financiamiento: fecha '+D.fechaLarga+' · hora '+D.hora+' · aprobado por '+D.aprobadoPor+'.')
    + _gaProFirmas(_gaProQuienes(D));
  // ── El cuadro de la operación: las mismas cifras del contrato, a la vista ──
  var moto = [D.marca, D.modelo].join(' ');
  var cuadro = '<div class="cp-res">'
    + '<div><div class="cp-k">Comprador</div><div class="cp-v">'+D.cliNom+'</div><div class="cp-s">C.I. '+D.cliCi+'</div></div>'
    + '<div><div class="cp-k">Vehículo</div><div class="cp-v">'+moto+'</div><div class="cp-s">Año '+D.anio+' · Placa '+D.placa+'</div></div>'
    + '<div><div class="cp-k">Cuotas quincenales</div><div class="cp-v">'+D.nCuotas+' de '+D.cuota+'</div><div class="cp-s">Precio '+D.precio+' · Inicial '+D.inicial+'</div></div>'
    + '<div><div class="cp-k">Monto total adeudado</div><div class="cp-v">'+D.MTA+'</div><div class="cp-s">Principal US$ '+num(F.principal)+'</div></div>'
    + '</div>';
  var aviso = F.descuadre === 'principal'
    ? '<div class="cp-aviso">REVISAR ANTES DE FIRMAR: con el precio (US$ '+num(F.precio)+') y la inicial (US$ '+num(F.inicial)+') de este crédito no queda saldo que financiar. Corrige el precio o la inicial del crédito.</div>'
    : (F.descuadre ? '<div class="cp-aviso">REVISAR ANTES DE FIRMAR: la cuota de este crédito (US$ '+num(F.cuota)+') no alcanza para el principal y su interés al 12 % (US$ '+num(F.pago)+' por cuota). Corrige el precio, la inicial o la cuota del crédito.</div>' : '');
  // El nombre de la hoja va en el propio contrato (style="page:…"): en «Contratos del día» cada uno trae su
  // <style>, y si el nombre fuera en una regla común ganaría el del último: todos saldrían con su pie y pegados.
  return '<div class="ctr-pro cdoc" style="page:'+pagina+'">'
    + _gaProCss(T, pagina, emp.nom + ' · RIF ' + emp.rif, 'Contrato N° ' + c.id)
    + aviso
    + '<div class="cp-top">'+(logo ? '<img src="'+logo+'" alt="">' : '<div></div>')
    +   '<div class="cp-ref"><div class="cp-k">N° de Contrato</div><b>'+E(c.id)+'</b><div>Fecha: '+fecha+'</div></div></div>'
    + (T.barra
      ? '<div class="cp-bar"><div class="t1">CONTRATO DE FINANCIAMIENTO</div><div class="t2">PARA LA ADQUISICIÓN DE VEHÍCULO AUTOMOTOR, CON GARANTÍAS'+(D.hayFiador?', FIANZA':'')+' Y GASTO ADMINISTRATIVO</div></div>'
      : '<div class="cp-tit"><div class="cp-tit1">CONTRATO DE FINANCIAMIENTO</div><div class="cp-tit2">PARA LA ADQUISICIÓN DE VEHÍCULO AUTOMOTOR, CON GARANTÍAS'+(D.hayFiador?', FIANZA':'')+' Y GASTO ADMINISTRATIVO</div><div class="cp-regla"></div></div>')
    + cuadro
    + parrafos.join('')
    + '<div class="cp-entero">' + ultima + '<div style="margin-top:10px">' + _gaProParrafo(_GA_CIERRE) + '</div>' + _gaProFirmas(_gaProQuienes(D)) + '</div>'
    + anexo('A', 'CRONOGRAMA DE PAGOS', anexoA, F.n <= 30)
    + anexo('B', 'DETALLE DEL GASTO ADMINISTRATIVO', anexoB, true)
    + anexo('C', 'CONSTANCIA DE RECEPCIÓN DEL VEHÍCULO', anexoC, true)
    + anexo('D', 'RECAUDOS Y DECLARACIÓN DE CONOCIMIENTO DEL CLIENTE', anexoD, true, true)
    // Si se imprimen varios contratos juntos («Contratos del día») el total de páginas sería el de todos: ahí el pie
    // se queda con la empresa y el número de contrato, sin «Página X de Y». Se cuentan TODOS los contratos (.cdoc, los
    // de siempre también) y se mira otra vez cuando el documento ya está completo y justo antes de imprimir.
    + '<script>(function(){function f(){try{if(document.querySelectorAll(".cdoc").length<2)return;var s=document.querySelectorAll("style[data-ctr-pie]");for(var i=0;i<s.length;i++)s[i].textContent=s[i].textContent.replace(/@bottom-right\\{[^}]*\\}/g,"");}catch(e){}}f();setTimeout(f,0);if(window.addEventListener)window.addEventListener("beforeprint",f);})();<\/script>'
    + '</div>';
}

function _renderContratoGA(){ _pintarDoc(_htmlContratoGA()); }
