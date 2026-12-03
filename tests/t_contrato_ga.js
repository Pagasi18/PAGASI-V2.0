// 18-nov-2026: el abogado mandó el contrato v3 revisado («Aceptación Anticipada»): sale Pagasi Protect
// y todo lo del GPS, entra el Gasto Administrativo (cláusula 2 y Anexo B) y la 3.20 de ajuste de cuotas.
// 24-nov-2026, Adam: «este va a ser el contrato nuevo... quiero que lo montes», con una hoja más del
// abogado: el anexo «Pago exclusivo en dólares estadounidenses» (3.14 bis). Desde ese día lo imprimen
// los créditos nuevos de PAGASI 26; los anteriores, y todos los de PAGASI 18, conservan su hoja.
// 1-dic-2026: «USD Consolidado»: el abogado metió esa hoja dentro de la 3.14 y la 3.15 (sección 10 de estas pruebas).
// 2-dic-2026: «Revisión fiscal»: cambia la cuenta (principal solo el vehículo, gasto con IVA aparte) y cada crédito
// nuevo lleva un sello para que su contrato no cambie nunca hacia atrás (sección 11).
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (l, v) => { if (v) { pass++; console.log('OK   ' + l); } else { fail++; console.log('FALLA ' + l); } };
function elemento(){ return { innerHTML:'', textContent:'', value:'', className:'', id:'', style:{}, dataset:{}, checked:false, classList:{add(){},remove(){},contains(){return false;},toggle(){}}, children:[], appendChild(){}, removeChild(){}, remove(){}, setAttribute(){}, getAttribute(){ return null; }, addEventListener(){}, removeEventListener(){}, focus(){}, closest(){ return null; }, querySelector(){ return null; }, querySelectorAll(){ return []; }, click(){} }; }
const els = {};
const doc = { getElementById(id){ return els[id] || (els[id] = elemento()); }, querySelector(){ return null; }, querySelectorAll(){ return []; }, createElement(){ return elemento(); }, head:elemento(), body:elemento(), documentElement:elemento(), addEventListener(){}, removeEventListener(){} };
const ctx = { console:{log(){},warn(){},error(){}}, setTimeout(){return 0;}, clearTimeout(){}, setInterval(){return 0;}, clearInterval(){}, requestAnimationFrame(){return 0;},
  document:doc, navigator:{userAgent:'node',language:'es'}, location:{href:'https://pagasi.io/admin.html',search:'',hash:'',pathname:'/admin.html'},
  localStorage:{getItem(){return null;},setItem(){},removeItem(){}}, sessionStorage:{getItem(){return null;},setItem(){},removeItem(){}},
  fetch(){ return Promise.resolve({ok:true,json:()=>Promise.resolve({})}); }, alert(){}, prompt(){ return ''; }, confirm(){ return true; },
  open(){ return { document:{ write(){}, close(){} } }; }, db:null, storage:null, firebase:undefined, innerWidth:1440, innerHeight:900, PG:{} };
ctx.MutationObserver=function(){return {observe(){},disconnect(){}};}; ctx.IntersectionObserver=function(){return {observe(){},disconnect(){},unobserve(){}};};
ctx.ResizeObserver=function(){return {observe(){},disconnect(){}};}; ctx.addEventListener=function(){}; ctx.removeEventListener=function(){};
ctx.matchMedia=function(){return {matches:false,addListener(){},addEventListener(){}};}; ctx.getComputedStyle=function(){return {getPropertyValue(){return '';}};};
ctx.scrollTo=function(){}; ctx.history={state:null,pushState(){},replaceState(){},back(){}}; ctx.window=ctx;
const archivos = [...fs.readFileSync(path.join(ROOT,'admin.html'),'utf8').matchAll(/src="((?:assets|logic|modules)\/[^"?]+\.js)/g)].map(m=>m[1]);
vm.createContext(ctx); vm.runInContext(archivos.map(f=>fs.readFileSync(path.join(ROOT,f),'utf8')).join('\n;\n'), ctx, {filename:'app.js'});
ctx.toast = () => {};
const admin = fs.readFileSync(path.join(ROOT, 'admin.html'), 'utf8');
ok('el sistema carga el contrato nuevo, después del v3 del que toma los datos y la cuenta',
  admin.indexOf('logic/contratos-ga.js') > admin.indexOf('logic/contratos-protect.js') && admin.indexOf('logic/contratos-protect.js') > 0 && typeof ctx._htmlContratoGA === 'function');
// Las pruebas corren igual en el repo de la 18 y en el de la 26: la compañía se fija aquí a mano.
const en26 = () => { ctx.FIREBASE_CONFIG.projectId = 'pagasi26-65ced'; };
const en18 = () => { ctx.FIREBASE_CONFIG.projectId = 'pagasi-v2'; };
en26();

ctx._empresa = { nombre:'PAGASI 26, C.A.', rif:'J-50856275-5', ciudad:'Caracas', tel:'0414-0000000', email:'contacto@ejemplo.com', direccion:'Av. de Ejemplo', rm:'Séptimo', rmEstado:'Distrito Capital', rmNum:'8', rmTomo:'58-A', rmFecha:'14/07/2026', bancoUsd:'BANCO', cuentaUsd:'0000', cuentaBs:'0001', pagoMovil:'0414', billetera:'Binance', billeteraCuenta:'x@y' };
const S = ctx.S;
S.concesionarios = [{ id:'CO', nombre:'CONCESIONARIO, C.A.', rif:'J-00000000-0' }];
S.motos = [{ id:1, marca:'EMPIRE', modelo:'OWEN 200S', anio:'2026', color:'NEGRO', placa:'AA0A00A', serialChasis:'CH1', serialMotor:'MO1' }];
S.gps = [{ creditoId:'M-1', idGps:'GPS-SERIAL-9', imei:'123456789012345' }];
const cli = extra => Object.assign({ id:'K1', nombre:'CLIENTE DE PRUEBA', cedula:'V-12345678', dir:'CALLE 1', ciudad:'CARACAS', cargo:'MECANICO', ingreso:600, email:'c@e.com', tel:'0412-0000000' }, extra || {});
S.clientes = [cli(), cli({ id:'K2', nombre:'CLIENTE CON FIADOR', fiador_nom:'FIADOR DE PRUEBA', fiador_ci:'V-87654321', fiador_dir:'CALLE 2' })];
const cred = (id, k) => ({ id, clienteId:k, cli:'X', motoId:1, concesionarioId:'CO', fecha:'2026-11-18', creado:'2026-11-18T14:30:00.000Z', precio:1700, ini:700, cuotaQ:97, totalCuotas:20, plazo:10, estado:'activo', uso_moto:'personal' });
S.creds = [cred('M-1', 'K1'), cred('M-2', 'K2')];
const limpio = h => h.replace(/<\/?(strong|span|b)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

// ════════ 1. La cuenta: la misma del v3, con otro nombre ════════
const D = ctx._gaDatos('M-1'), F = D.F;
ok('el Gasto Administrativo es lo que la cuota tiene por encima del 12 %: monto financiado − saldo del precio', F.MF === 1841.78 && F.saldoPrecio === 1000 && F.protect === 841.78 && /US\$ 841\.78/.test(D.gasto));
ok('...y la cuota y el total no cambian: 20 × 97 = 1.940', F.n === 20 && F.cuota === 97 && F.MTA === 1940 && F.intereses === 98.22);

// ════════ 2. El texto: lo que salió y lo que entró ════════
const h = ctx._htmlContratoGA('M-1'), t = limpio(h);
ok('el título es el del abogado', /CONTRATO DE FINANCIAMIENTO PARA LA ADQUISICIÓN DE VEHÍCULO AUTOMOTOR, CON GARANTÍAS Y GASTO ADMINISTRATIVO/.test(t));
ok('no queda nada de Pagasi Protect', !/Protect|PROTECT|Programa/.test(t));
ok('ni del GPS: dispositivos, apagado remoto, geolocalización', !/GPS|Dispositivo|apagado remoto|geolocalizaci|GPS-SERIAL-9/i.test(t));
ok('la cláusula 2 es el Gasto Administrativo, con su monto', /2\. GASTO ADMINISTRATIVO/.test(t) && /2\.1 Concepto\. El Gasto Administrativo corresponde a los costos administrativos/.test(t) && /2\.2 Monto\. El monto único y total del Gasto Administrativo es la cantidad de US\$ 841\.78/.test(t));
ok('la 3.3 arma el monto financiado con el saldo del vehículo y el gasto', /3\.3 Monto Financiado\. El monto total financiado por Pagasi asciende a US\$ 1,841\.78/.test(t) && /esto es, US\$ 1,000\.00, desembolsado conforme a la Sección 1\.2; y \(b\) el Gasto Administrativo, esto es, US\$ 841\.78/.test(t));
ok('la 3.8 trae las cuotas en número y en letras', /mediante 20 \(VEINTE\) cuotas quincenales consecutivas, cada una por el monto de US\$ 97\.00/i.test(t));
ok('la 3.16 dice que el gasto no se descuenta por pago anticipado', /El Gasto Administrativo no será objeto de descuento por pago anticipado, en la medida en que corresponda a gastos efectivamente causados y legalmente exigibles/.test(t));
ok('entra la 3.20 con sus cuatro literales', /3\.20 Ajuste de Cuotas y Preservación del Equilibrio Económico Contractual/.test(t) && /\(a\) Criterios objetivos\./.test(t) && /\(b\) Proporcionalidad del ajuste\./.test(t) && /\(c\) Notificación, aceptación anticipada y aplicación\./.test(t) && /\(d\) Revisión extraordinaria\./.test(t) && /CPI-U/.test(t));
ok('la 9.4 habla del gasto efectivamente causado', /el Gasto Administrativo efectivamente causado y legalmente exigible, y los daños y perjuicios acreditados/.test(t));
ok('salieron la 11.3 y la 11.7, y el título 11 quedó sin la geolocalización', /11\. TRATAMIENTO DE DATOS 11\.1/.test(t) && !/11\.3 /.test(t) && !/11\.7 /.test(t) && /11\.6 Derechos del Comprador/.test(t));
ok('lo que no cambió sigue igual: 12 % anual, mora 3 % desde el día 6, 5 días de gracia, sin letras de cambio', /doce por ciento \(12%\) anual/.test(t) && /tres por ciento \(3%\) anual/.test(t) && /período de gracia de cinco \(5\) días/.test(t) && /NO se han emitido letras de cambio ni pagarés/.test(t));
ok('se llena con los datos del sistema: empresa, cliente, concesionario y moto', /PAGASI 26, C\.A\./.test(t) && /Registro Mercantil Séptimo/.test(t) && /CLIENTE DE PRUEBA/.test(t) && /V-12345678/.test(t) && /CONCESIONARIO, C\.A\./.test(t) && /OWEN 200S/.test(t) && /AA0A00A/.test(t));

// ════════ 3. Los anexos ════════
ok('Anexo A: el resumen nombra el Gasto Administrativo y el cronograma cierra en cero', /Gasto Administrativo: US\$ 841\.78/.test(t) && /La porción del Gasto Administrativo financiada se encuentra incluida dentro de “cap”/.test(t) && F.filas.length === 20 && F.filas[19].saldo === 0);
ok('Anexo B: detalle del gasto, con el monto, los renglones para el desglose y el total', /ANEXO “B” — DETALLE DEL GASTO ADMINISTRATIVO/.test(t) && /B\.1 Monto US\$ 841\.78, incluido en el Monto Financiado\./.test(t) && /B\.2 Desglose de gastos administrativos efectivamente causados/.test(t) && /Total del Gasto Administrativo US\$ 841\.78/.test(t) && /B\.3 Declaración del Comprador/.test(t));
ctx._empresa.gastoAdmDetalle = [{ concepto:'Gestión <b>y</b> trámite', monto:500 }, { concepto:'Otro concepto', monto:341.78 }];
const conDet = ctx._htmlContratoGA('M-1');
ok('...y si la ficha de la empresa trae el desglose, lo imprime (sin dejar pasar código)', /Gestión &lt;b&gt;y&lt;\/b&gt; trámite/.test(conDet) && /US\$ 500\.00/.test(conDet) && /US\$ 341\.78/.test(conDet));
delete ctx._empresa.gastoAdmDetalle;
ok('Anexo C: la constancia de recepción ya no lleva las filas del GPS', /ANEXO “C” — CONSTANCIA DE RECEPCIÓN DEL VEHÍCULO/.test(t) && /Llaves recibidas/.test(t) && !/apagado remoto instalado/.test(t));
ok('los Anexos B y C van enteros: ninguno se parte entre dos hojas (la firma del C no puede quedar sola)', ['ANEXO “B” — DETALLE DEL GASTO ADMINISTRATIVO', 'ANEXO “C” — CONSTANCIA DE RECEPCIÓN DEL VEHÍCULO'].every(x => /break-inside:avoid;page-break-inside:avoid"><div[^>]*>$/.test(h.slice(0, h.indexOf(x)))));
ok('Anexo D: recaudos y conocimiento del cliente, como antes', /ANEXO “D” — RECAUDOS Y DECLARACIÓN DE CONOCIMIENTO DEL CLIENTE/.test(t) && /D\.3 Declaración PEP/.test(t));

// ════════ 4. Con fiador (el documento del abogado no trae la fianza: se conserva la del v3 mientras responde) ════════
const tf = limpio(ctx._htmlContratoGA('M-2'));
ok('con fiador, el título y la cláusula 14 de fianza siguen saliendo', /CON GARANTÍAS, FIANZA Y GASTO ADMINISTRATIVO/.test(tf) && /14\. FIANZA/.test(tf) && /FIADOR DE PRUEBA/.test(tf) && /las Cuotas Quincenales, el Gasto Administrativo, los Intereses Financieros/.test(tf) && !/Protect/.test(tf));
ok('sin fiador, no', !/14\. FIANZA/.test(t) && !/Fiador/.test(t.replace(/Y DEL FIADOR/g, '')));

// ════════ 5. El v3 no se tocó ════════
const v3 = limpio(ctx._htmlContratoProtect('M-1'));
ok('el contrato v3 sigue imprimiendo Pagasi Protect y el GPS, igual que antes', /PAGASI PROTECT/.test(v3) && /2\.7 Protocolo de Apagado Remoto/.test(v3) && /GPS-SERIAL-9/.test(v3) && !/3\.20 /.test(v3));

// ════════ 6. La hoja nueva: pago exclusivo en dólares (3.14 bis) ════════
const iFirma = t.indexOf('Las Partes firman el presente Contrato'), iUsd = t.indexOf('ANEXO CONTRACTUAL — PAGO EXCLUSIVO EN DÓLARES ESTADOUNIDENSES'), iA = t.indexOf('ANEXO “A” — CRONOGRAMA DE PAGOS');
ok('va después de las firmas del contrato y antes del Anexo A', iFirma > 0 && iUsd > iFirma && iA > iUsd);
ok('lleva el número del contrato y su fecha', /ESTADOUNIDENSES Contrato N° M-1 · Fecha: 18 de noviembre de 2026/.test(t));
ok('la 3.14 bis: el dólar es moneda de cuenta y de pago, y la deuda se extingue solo con dólares',
  /3\.14 bis\. Moneda de pago y liberación de la deuda\. Las Partes acuerdan expresamente que el Dólar de los Estados Unidos de América \(USD\) constituye tanto la moneda de cuenta como la moneda de pago de todas las obligaciones derivadas del presente Contrato\./.test(t)
  && /exclusivamente mediante la entrega efectiva de dólares estadounidenses a Pagasi, a través de los medios de pago en dicha moneda que esta haya autorizado por escrito\./.test(t));
ok('...el Comprador no puede imponer el pago en bolívares, salvo autorización escrita para ese pago',
  /El Comprador no podrá imponer la cancelación total o parcial de la deuda mediante bolívares ni mediante otra moneda, activo o instrumento de pago, salvo autorización previa, expresa y escrita de Pagasi para el pago específico correspondiente\./.test(t)
  && /La aceptación excepcional de un pago distinto de USD no constituirá renuncia ni autorización para pagos posteriores\./.test(t));
ok('...manda sobre la lista de medios de pago de la 3.15 y deja la 3.20 como está',
  /Prelación e interpretación\. Esta disposición complementa la Sección 3\.14 y prevalece, en caso de contradicción, sobre la enumeración de medios de pago en bolívares, Pago Móvil u otros instrumentos contenida en la Sección 3\.15\./.test(t)
  && /Las restantes disposiciones del Contrato, incluida la Sección 3\.20 sobre ajustes, permanecen sin modificación\./.test(t));
ok('...con la salvedad legal y la aceptación expresa',
  /Salvedad legal\. Lo anterior se aplicará únicamente en la medida permitida por las normas imperativas venezolanas vigentes/.test(t)
  && /Si una norma imperativa reconoce al Comprador una facultad de pago en bolívares que no pueda excluirse contractualmente, prevalecerá dicha norma\./.test(t)
  && /Las Partes aceptan expresamente esta estipulación y la integran al Contrato\./.test(t));
const usd = t.slice(iUsd, iA), usdF = tf.slice(tf.indexOf('ANEXO CONTRACTUAL — PAGO EXCLUSIVO'), tf.indexOf('ANEXO “A” — CRONOGRAMA DE PAGOS'));
ok('la firman el Comprador y Pagasi; con fiador, también el Fiador', /Por el Comprador/.test(usd) && /Por Pagasi/.test(usd) && !/Por el Fiador/.test(usd) && /Por el Fiador/.test(usdF) && /FIADOR DE PRUEBA/.test(usdF));
const bloque = h.slice(h.indexOf('ANEXO CONTRACTUAL — PAGO EXCLUSIVO') - 400, h.indexOf('ANEXO CONTRACTUAL — PAGO EXCLUSIVO'));
ok('la hoja no se parte entre dos páginas', /break-inside:avoid;page-break-inside:avoid">\s*<div[^>]*>$/.test(bloque));
ok('la 3.14 y la 3.15 del cuerpo siguen como las escribió el abogado', /3\.14 Moneda del Contrato\. El Financiamiento se otorga en Dólares\./.test(t) && /3\.15 Medios de Pago\. Los pagos deberán realizarse exclusivamente a favor de Pagasi/.test(t));
ok('el v3 no lleva esta hoja', !/3\.14 bis|PAGO EXCLUSIVO EN DÓLARES/.test(v3));

// ════════ 7. A quién le toca: créditos nuevos de PAGASI 26, por la fecha del crédito ════════
const V = ctx._contratoVersionDe;
ok('rige desde el 24-nov-2026', ctx._CONTRATO_GA_DESDE === '2026-11-24');
en26();
ok('PAGASI 26: un crédito del 24-nov lleva el contrato nuevo, firmado o no',
  V({ id:'M-5', fecha:'2026-11-24' }) === 'ga' && V({ id:'M-5', fecha:'2026-11-24', contratoFirmado:true, fechaContratoFirmado:'2026-11-24' }) === 'ga' && V({ id:'M-6', fecha:'2027-01-15' }) === 'ga');
ok('...uno del 23-nov conserva el de Protect, firmado o no', V({ id:'M-4', fecha:'2026-11-23' }) === 'protect' && V({ id:'M-4', fecha:'2026-11-23', contratoFirmado:true, fechaContratoFirmado:'2026-11-23' }) === 'protect');
ok('...y lo conserva aunque le marquen la firma días después (manda la fecha del crédito, no la de la marca)',
  V({ id:'M-3', fecha:'2026-11-20', contratoFirmado:true, fechaContratoFirmado:'2026-11-26' }) === 'protect');
ok('...si el crédito trae grabada su versión, esa manda', V({ id:'M-7', fecha:'2026-12-01', contratoVersion:'protect' }) === 'protect' && V({ id:'M-8', fecha:'2026-10-01', contratoVersion:'ga' }) === 'ga');
ok('...sin fecha, o con una fecha mal escrita, no cae en el nuevo', V({ id:'M-9' }) !== 'ga' && V({ id:'M-9', fecha:'24/11/2026' }) !== 'ga' && V(null) !== 'ga');
en18();
ok('PAGASI 18 nunca imprime el contrato nuevo', V({ id:'CRED-900', fecha:'2026-11-24' }) === 'protect' && V({ id:'CRED-901', fecha:'2027-03-01', contratoFirmado:true, fechaContratoFirmado:'2027-03-01' }) === 'protect' && ctx._contratoGaLeToca({ fecha:'2026-12-01' }) === false);
ok('...ni lo ofrece en el desplegable', ctx._gaOpcionHtml({ id:'CRED-900', fecha:'2026-11-24' }) === '');
en26();

// ════════ 8. La pantalla de Contratos y la impresión por lote ════════
const modSrc = fs.readFileSync(path.join(ROOT, 'modules/contratos.js'), 'utf8');
const lineaSel = modSrc.split('\n').find(l => l.indexOf('id="sel-tipo-doc"') > -1) || '';
ok('el desplegable «Tipo de documento» pide la opción nueva para el crédito que la pantalla trae puesto',
  /<\/option>\$\{typeof _gaOpcionHtml==='function' \? _gaOpcionHtml\(credsActivos\[0\]\) : ''\}<\/select>/.test(lineaSel));
ok('la opción dice desde cuándo se firma', /^<option value="ga">Gasto Administrativo y pago en dólares — el que se firma desde el 24-nov-2026<\/option>$/.test(ctx._gaOpcionHtml({ id:'M-4', fecha:'2026-11-23' })));
ok('...y sale elegida solo cuando al crédito le toca', /<option value="ga" selected>/.test(ctx._gaOpcionHtml({ id:'M-5', fecha:'2026-11-24' })) && !/selected/.test(ctx._gaOpcionHtml({ id:'M-4', fecha:'2026-11-23' })) && !/selected/.test(ctx._gaOpcionHtml(undefined)));
S.creds = [cred('M-1', 'K1'), cred('M-2', 'K2'), Object.assign(cred('M-3', 'K1'), { fecha:'2026-11-24' }), Object.assign(cred('M-4', 'K1'), { fecha:'2026-11-25', estado:'cancelado' })];
const pag = ctx.PG.contratos();
const selHtml = (pag.match(/<select class="fs" id="sel-tipo-doc"[\s\S]*?<\/select>/) || [''])[0];
ok('la pantalla pinta la opción nueva al final y deja elegida la del primer crédito (uno anterior: Protect)',
  /<option value="protect">[\s\S]*<option value="ga">[^<]*<\/option><\/select>$/.test(selHtml) && !/selected/.test(selHtml));
S.creds = [Object.assign(cred('M-3', 'K1'), { fecha:'2026-11-24' }), cred('M-1', 'K1')];
ok('...y si el primer crédito es nuevo, la opción nueva sale elegida', /<option value="ga" selected>/.test(ctx.PG.contratos()));
els['sel-cred'] = Object.assign(elemento(), { value:'M-3' }); els['sel-tipo-doc'] = Object.assign(elemento(), { value:'' }); els['cz'] = elemento();
ctx.onCredContratoChange();
ok('al elegir un crédito nuevo, el tipo pasa al contrato nuevo y la vista previa lo pinta', els['sel-tipo-doc'].value === 'ga' && /2\. GASTO ADMINISTRATIVO/.test(els['cz'].innerHTML) && /3\.14 bis/.test(els['cz'].innerHTML) && !/PAGASI PROTECT/.test(els['cz'].innerHTML));
els['sel-cred'].value = 'M-1';
ctx.onCredContratoChange();
ok('al elegir uno anterior, vuelve al de Protect', els['sel-tipo-doc'].value === 'protect' && /PAGASI PROTECT/.test(els['cz'].innerHTML) && !/3\.14 bis/.test(els['cz'].innerHTML));
S.creds = [Object.assign(cred('M-3', 'K1'), { fecha:'2026-11-24' }), Object.assign(cred('M-5', 'K2'), { fecha:'2026-11-24' })];
const lote = ctx._htmlContratosDelDia('2026-11-24');
ok('«Contratos del día» saca el contrato nuevo para los créditos de ese día', (lote.match(/3\.14 bis/g) || []).length === 2 && !/PAGASI PROTECT/.test(lote));
S.creds = [cred('M-1', 'K1')];
ok('...y el de Protect para los de un día anterior', /PAGASI PROTECT/.test(ctx._htmlContratosDelDia('2026-11-18')) && !/3\.14 bis/.test(ctx._htmlContratosDelDia('2026-11-18')));
en18();
S.creds = [Object.assign(cred('CRED-900', 'K1'), { fecha:'2026-11-24' })];
ok('en PAGASI 18 la pantalla no ofrece la opción nueva y el lote del día sigue con Protect', !/value="ga"/.test(ctx.PG.contratos()) && /PAGASI PROTECT/.test(ctx._htmlContratosDelDia('2026-11-24')));
en26();

// ════════ 9. «Descargar PDF» desde la lista: sale el contrato de ESE crédito y los desplegables quedan en él ════════
// Con dos contratos vivos en la misma compañía, el tipo de documento no puede quedarse en el del crédito anterior.
// Y un crédito archivado (cancelado o recuperado) no está en el desplegable: antes lo dejaba vacío y el PDF salía con
// el contrato del primer crédito de la lista bajo el nombre del que se pidió.
function selectFalso(vals){
  const s = elemento(); let v = vals[0] || '';
  s.options = vals.map(x => ({ value:x }));
  Object.defineProperty(s, 'value', { get(){ return v; }, set(x){ v = s.options.some(o => String(o.value) === String(x)) ? String(x) : ''; } });
  s.appendChild = o => { s.options.push(o); };
  return s;
}
en26();
S.creds = [cred('M-1', 'K1'), Object.assign(cred('M-3', 'K1'), { fecha:'2026-11-24' }), Object.assign(cred('M-4', 'K2'), { fecha:'2026-11-24', estado:'cancelado' })];
els['sel-cred'] = selectFalso(['M-1', 'M-3']); els['sel-tipo-doc'] = selectFalso(['protect', 'ga']); els['cz'] = elemento();
const impresos = []; ctx.open = () => { const d = { html:'' }; impresos.push(d); return { document:{ write(x){ d.html += x; }, close(){} } }; };
const tOrig = ctx.setTimeout; ctx.setTimeout = fn => { fn(); return 0; };
const num = d => ((d && d.html.match(/N° de Contrato:<\/strong> ([A-Z]+-\d+)/)) || ['', ''])[1];
ctx.descargarContratoPDFById('M-3');
ok('un crédito nuevo baja con el contrato nuevo y los desplegables quedan en él', num(impresos[0]) === 'M-3' && /3\.14 bis/.test(impresos[0].html) && els['sel-cred'].value === 'M-3' && els['sel-tipo-doc'].value === 'ga');
ctx.descargarContratoPDFById('M-1');
ok('uno anterior baja con el de Protect y el tipo NO se queda en el del crédito anterior', num(impresos[1]) === 'M-1' && /PAGASI PROTECT/.test(impresos[1].html) && !/3\.14 bis/.test(impresos[1].html) && els['sel-cred'].value === 'M-1' && els['sel-tipo-doc'].value === 'protect');
ctx.descargarContratoPDF();
ok('...así «Descargar PDF» saca después ese mismo crédito con su misma hoja', num(impresos[2]) === 'M-1' && /PAGASI PROTECT/.test(impresos[2].html) && !/3\.14 bis/.test(impresos[2].html));
ctx.descargarContratoPDFById('M-4');
ok('un crédito archivado baja con SU contrato, no con el del primero de la lista', num(impresos[3]) === 'M-4' && /CLIENTE CON FIADOR/.test(impresos[3].html) && /3\.14 bis/.test(impresos[3].html) && els['sel-cred'].value === 'M-4' && els['sel-tipo-doc'].value === 'ga');
ctx.setTimeout = tOrig;

// ════════ 10. «USD Consolidado» (1-dic-2026): la hoja de dólares pasa a la 3.14 y la 3.15 ════════
// El abogado mandó el contrato otra vez: el mismo, sin la hoja suelta «Pago exclusivo en dólares». Lo firman
// los créditos desde el 2-dic; los del 24-nov al 1-dic conservan la hoja que firmaron.
en26();
ctx.setTimeout = tOrig;
const CORTE = ctx._CONTRATO_GA_CONSOLIDADO_DESDE;
const vispera = (() => { const d = new Date(CORTE + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
ok('el consolidado rige desde el 2-dic-2026, por la fecha del crédito (los del día anterior ya firmaron la otra hoja)', CORTE === '2026-12-02' && vispera === '2026-12-01'
  && ctx._gaConsolidado({ fecha:CORTE }) === true && ctx._gaConsolidado({ fecha:'2027-02-10' }) === true
  && ctx._gaConsolidado({ fecha:vispera }) === false && ctx._gaConsolidado({ fecha:'2026-11-24' }) === false
  && ctx._gaConsolidado({ fecha:'15/12/2026' }) === false && ctx._gaConsolidado({}) === false && ctx._gaConsolidado(null) === false);
S.creds = [Object.assign(cred('M-20', 'K1'), { fecha:CORTE, creado:CORTE+'T14:30:00.000Z' }), Object.assign(cred('M-21', 'K2'), { fecha:CORTE }),
  Object.assign(cred('M-22', 'K1'), { fecha:vispera })];
ok('sigue siendo la misma versión del sistema: no hay opción nueva en el desplegable ni cambia a quién le toca', V(S.creds[0]) === 'ga' && V(S.creds[2]) === 'ga'
  && (ctx.PG.contratos().match(/<option value="ga"/g) || []).length === 1);
const hc = ctx._htmlContratoGA('M-20'), tc = limpio(hc);
ok('la 3.14 es «Moneda del Contrato y de Pago»: el dólar es moneda de cuenta y de pago',
  /3\.14 Moneda del Contrato y de Pago\. El Financiamiento se otorga en Dólares\./.test(tc)
  && /las Cuotas Quincenales se expresan en Dólares de los Estados Unidos de América \(USD\), moneda de cuenta y de pago\./.test(tc));
ok('...la deuda se paga solo entregando dólares, salvo autorización previa y escrita para un pago específico',
  /El Comprador deberá pagar y extinguir sus obligaciones exclusivamente mediante la entrega efectiva de USD a Pagasi, salvo autorización previa, expresa y escrita de Pagasi para un pago específico en Bolívares u otra moneda, activo o instrumento\./.test(tc)
  && /La autorización indicará, cuando proceda, el medio, la tasa de conversión legalmente aplicable, la fecha de referencia y las condiciones de acreditación\./.test(tc)
  && /La aceptación excepcional no constituirá renuncia ni autorización para pagos posteriores\./.test(tc)
  && /Prevalecerán las normas imperativas venezolanas, incluidos los derechos irrenunciables del consumidor y cualquier facultad de pago en Bolívares que legalmente no pueda excluirse\./.test(tc));
const c315 = tc.slice(tc.indexOf('3.15 Medios de Pago.'), tc.indexOf('3.16 Pago Anticipado.'));
ok('la 3.15 trae un solo medio: la cuenta custodia en dólares, con el banco y el número de la ficha de la empresa',
  /^3\.15 Medios de Pago\. Los pagos deberán realizarse exclusivamente a favor de PAGASI 26, C\.A\., RIF J-50856275-5, mediante transferencia o depósito en USD a su cuenta custodia en BANCO, N° 0000, u otros medios en USD autorizados por escrito por Pagasi\./.test(c315));
ok('...bolívares, Pago Móvil y billetera quedan sujetos a la autorización de la 3.14, y ya no se imprimen sus números',
  /Los depósitos o transferencias en Bolívares, Pago Móvil y pagos mediante billetera digital u otros activos requerirán la autorización específica prevista en la Sección 3\.14, salvo norma imperativa aplicable\./.test(c315)
  && !/Binance|x@y|0001/.test(c315) && !/\(i\) transferencia/.test(c315));
ok('...el comprobante va al WhatsApp de la empresa, y el cierre es el del abogado',
  /El Comprador enviará el comprobante por WhatsApp al 0414-0000000\. Pagasi podrá modificar, agregar o suprimir medios de pago, previa notificación conforme a la Cláusula 13 y con sujeción a la Sección 3\.14\./.test(c315)
  && /No se reputará válido ningún pago realizado a persona distinta de Pagasi —incluyendo al Concesionario— o por medios no autorizados, salvo disposición legal imperativa\. $/.test(c315));
ok('la 3.20 (a) habla de los pagos en bolívares «autorizados o exigidos por norma imperativa» y remite a la 3.14',
  /Los pagos en Bolívares autorizados o exigidos por norma imperativa se convertirán conforme a la tasa oficial aplicable y a la Sección 3\.14\. No procederá una doble indexación/.test(tc));
ok('la hoja suelta de dólares ya no sale: ni «3.14 bis» ni «Anexo contractual»', !/3\.14 bis/.test(tc) && !/ANEXO CONTRACTUAL/.test(tc) && !/Prelación e interpretación/.test(tc));
const jF = tc.indexOf('Las Partes firman el presente Contrato'), jA = tc.indexOf('ANEXO “A” — CRONOGRAMA DE PAGOS');
ok('después de las firmas del contrato viene directo el Anexo A', jF > 0 && jA > jF && !/ANEXO/.test(tc.slice(jF, jA)) && /Por el Comprador/.test(tc.slice(jF, jA)) && /Por Pagasi/.test(tc.slice(jF, jA)));
ok('los anexos A, B y C van enteros: ninguno se parte entre dos hojas (el cronograma no queda cortado)',
  ['ANEXO “A” — CRONOGRAMA DE PAGOS', 'ANEXO “B” — DETALLE DEL GASTO ADMINISTRATIVO', 'ANEXO “C” — CONSTANCIA DE RECEPCIÓN DEL VEHÍCULO'].every(x => /break-inside:avoid;page-break-inside:avoid"><div[^>]*>$/.test(hc.slice(0, hc.indexOf(x)))));
ok('lo demás no cambió: gasto administrativo, 12 % anual, mora 3 %, 3.20 completa, anexos B, C y D', /2\. GASTO ADMINISTRATIVO/.test(tc) && /US\$ 841\.78/.test(tc) && /doce por ciento \(12%\) anual/.test(tc)
  && /tres por ciento \(3%\) anual/.test(tc) && /\(d\) Revisión extraordinaria\./.test(tc) && /ANEXO “B” — DETALLE DEL GASTO ADMINISTRATIVO/.test(tc) && /ANEXO “C” — CONSTANCIA/.test(tc) && /ANEXO “D” — RECAUDOS/.test(tc)
  && !/Protect|GPS/.test(tc));
ok('ninguna casilla del abogado quedó sin llenar ni como texto de plantilla', !/\[[A-ZÁÉÍÓÚÑ /]{3,}\]/.test(tc) && !/undefined|NaN|\[object/.test(tc));
const tcf = limpio(ctx._htmlContratoGA('M-21'));
ok('con fiador: mismo texto nuevo, con su cláusula 14 y sin la hoja de dólares', /3\.14 Moneda del Contrato y de Pago\./.test(tcf) && /14\. FIANZA/.test(tcf) && /FIADOR DE PRUEBA/.test(tcf) && !/3\.14 bis/.test(tcf));
const tv = limpio(ctx._htmlContratoGA('M-22'));
ok('un crédito de la víspera conserva lo que firmó: la 3.14 y la 3.15 de antes y su hoja de dólares',
  /3\.14 Moneda del Contrato\. El Financiamiento se otorga en Dólares\./.test(tv) && /a través de los siguientes medios: \(i\) transferencia/.test(tv) && /3\.14 bis\. Moneda de pago y liberación de la deuda\./.test(tv)
  && /Los pagos en Bolívares se convertirán conforme a la tasa oficial aplicable\. No procederá/.test(tv) && !/Moneda del Contrato y de Pago/.test(tv));
const banco = ctx._empresa.bancoUsd, cuenta = ctx._empresa.cuentaUsd, tel = ctx._empresa.tel;
ctx._empresa.bancoUsd = ''; ctx._empresa.cuentaUsd = ''; ctx._empresa.tel = '';
const sin = limpio(ctx._htmlContratoGA('M-20'));
ok('si a la ficha de la empresa le falta el banco, la cuenta o el teléfono, sale N/A (nunca un hueco)',
  /a su cuenta custodia en N\/A, N° N\/A, u otros medios en USD/.test(sin) && /por WhatsApp al N\/A\./.test(sin));
ctx._empresa.bancoUsd = 'BANCO <b>X</b>'; ctx._empresa.cuentaUsd = cuenta; ctx._empresa.tel = tel;
ok('...y lo que venga de la ficha se imprime sin dejar pasar código', /cuenta custodia en <strong>BANCO &lt;b&gt;X&lt;\/b&gt;<\/strong>/.test(ctx._htmlContratoGA('M-20')));
ctx._empresa.bancoUsd = banco;
const loteC = ctx._htmlContratosDelDia(CORTE);
ok('«Contratos del día» del primer día saca los dos con el texto nuevo y sin hoja de dólares', (loteC.match(/Moneda del Contrato y de Pago\./g) || []).length === 2 && !/3\.14 bis/.test(loteC) && !/PAGASI PROTECT/.test(loteC));
ok('...y el de la víspera, con su hoja de dólares', /3\.14 bis/.test(ctx._htmlContratosDelDia(vispera)) && !/Moneda del Contrato y de Pago/.test(ctx._htmlContratosDelDia(vispera)));
en18();
ok('PAGASI 18 sigue sin imprimir este contrato', V({ id:'CRED-950', fecha:'2026-12-01' }) === 'protect' && ctx._gaOpcionHtml({ id:'CRED-950', fecha:'2026-12-01' }) === '');
en26();

// ── Las cláusulas que cambiaron, ENTERAS: una palabra de más o de menos tiene que notarse (revisión del 1-dic-2026) ──
const parr = (txt, desde, hasta) => txt.slice(txt.indexOf(desde), txt.indexOf(hasta)).trim();
const N314 = '3.14 Moneda del Contrato y de Pago. El Financiamiento se otorga en Dólares. El Precio del Vehículo, el Gasto Administrativo, la Inicial, el Monto Financiado, los Intereses Financieros, el Monto Total Adeudado y las Cuotas Quincenales se expresan en Dólares de los Estados Unidos de América (USD), moneda de cuenta y de pago. El Comprador deberá pagar y extinguir sus obligaciones exclusivamente mediante la entrega efectiva de USD a Pagasi, salvo autorización previa, expresa y escrita de Pagasi para un pago específico en Bolívares u otra moneda, activo o instrumento. La autorización indicará, cuando proceda, el medio, la tasa de conversión legalmente aplicable, la fecha de referencia y las condiciones de acreditación. La aceptación excepcional no constituirá renuncia ni autorización para pagos posteriores. Prevalecerán las normas imperativas venezolanas, incluidos los derechos irrenunciables del consumidor y cualquier facultad de pago en Bolívares que legalmente no pueda excluirse.';
const N315 = '3.15 Medios de Pago. Los pagos deberán realizarse exclusivamente a favor de PAGASI 26, C.A., RIF J-50856275-5, mediante transferencia o depósito en USD a su cuenta custodia en BANCO, N° 0000, u otros medios en USD autorizados por escrito por Pagasi. Los depósitos o transferencias en Bolívares, Pago Móvil y pagos mediante billetera digital u otros activos requerirán la autorización específica prevista en la Sección 3.14, salvo norma imperativa aplicable. El Comprador enviará el comprobante por WhatsApp al 0414-0000000. Pagasi podrá modificar, agregar o suprimir medios de pago, previa notificación conforme a la Cláusula 13 y con sujeción a la Sección 3.14. No se reputará válido ningún pago realizado a persona distinta de Pagasi —incluyendo al Concesionario— o por medios no autorizados, salvo disposición legal imperativa.';
const N320a = '(a) Criterios objetivos. El ajuste deberá sustentarse en indicadores oficiales, públicos y verificables, o en disposiciones normativas aplicables, y ser proporcional al impacto efectivo acreditado. Para obligaciones en Dólares se tomará como referencia de inflación el índice oficial de precios al consumidor de los Estados Unidos (CPI-U). Los pagos en Bolívares autorizados o exigidos por norma imperativa se convertirán conforme a la tasa oficial aplicable y a la Sección 3.14. No procederá una doble indexación ni un traslado de costos o tributos ya incluidos en la Sección 3.18.';
const tc2 = limpio(ctx._htmlContratoGA('M-20'));
ok('la 3.14 nueva sale completa, tal cual la escribió el abogado', parr(tc2, '3.14 Moneda', '3.15 Medios de Pago.') === N314);
ok('la 3.15 nueva sale completa, tal cual, con los datos de la empresa', parr(tc2, '3.15 Medios de Pago.', '3.16 Pago Anticipado.') === N315);
ok('la letra (a) de la 3.20 nueva sale completa, tal cual', parr(tc2, '(a) Criterios objetivos.', '(b) Proporcionalidad del ajuste.') === N320a);
const V314 = '3.14 Moneda del Contrato. El Financiamiento se otorga en Dólares. El Precio del Vehículo, el Gasto Administrativo, la Inicial, el Monto Financiado, los Intereses Financieros, el Monto Total Adeudado y las Cuotas Quincenales se encuentran expresados en Dólares, moneda que las Partes acuerdan como moneda de cuenta del presente Contrato.';
const V315 = '3.15 Medios de Pago. Los pagos deberán realizarse exclusivamente a favor de Pagasi, a través de los siguientes medios: (i) transferencia o deposito en bolivares a la cuenta de PAGASI 26, C.A. en BANCO, N° 0001; (ii) transferencia o deposito en dolares a la cuenta custodia de PAGASI 26, C.A. en BANCO, N° 0000; (iii) Pago Movil al 0414, RIF J-50.856.275-5, BANCO; y (iv) la billetera digital de PAGASI 26, C.A. en Binance, usuario x@y. Todo pago se hara a nombre de PAGASI 26, C.A., RIF J-50.856.275-5, y el Comprador enviara el comprobante por WhatsApp al 0414-0000000. Pagasi podrá modificar, agregar o suprimir medios de pago, previa notificación al Comprador conforme a la Cláusula 13. No se reputará válido ningún pago realizado a persona distinta de Pagasi —incluyendo al Concesionario— o por medios distintos de los aquí indicados o de los que Pagasi notifique por escrito.';
const tv2 = limpio(ctx._htmlContratoGA('M-22'));
ok('en los créditos anteriores la 3.14 y la 3.15 siguen completas como estaban', parr(tv2, '3.14 Moneda', '3.15 Medios de Pago.') === V314 && parr(tv2, '3.15 Medios de Pago.', '3.16 Pago Anticipado.') === V315);
ok('...y la letra (a) de la 3.20 también', parr(tv2, '(a) Criterios objetivos.', '(b) Proporcionalidad del ajuste.') === N320a.replace('autorizados o exigidos por norma imperativa se convertirán conforme a la tasa oficial aplicable y a la Sección 3.14.', 'se convertirán conforme a la tasa oficial aplicable.'));
ok('una fecha mal escrita no cae en el texto nuevo aunque «parezca» posterior', ctx._gaConsolidado({ fecha:'31/12/2026' }) === false && ctx._gaConsolidado({ fecha:'9999' }) === false && ctx._gaConsolidado({ fecha:20261215 }) === false);

// ── Los datos de la empresa en la 3.15: nunca un hueco, nunca código ──
const fichaOk = Object.assign({}, ctx._empresa);
Object.assign(ctx._empresa, { nombre:'PAGASI <b>26</b>', rif:'J-1<2', bancoUsd:'BANCO & <i>CIA</i>', cuentaUsd:'01<02>', tel:'0414<script>' });
const hx = ctx._htmlContratoGA('M-20'), x315 = hx.slice(hx.indexOf('Medios de Pago.'), hx.indexOf('Pago Anticipado.'));
ok('nombre, RIF, banco, cuenta y teléfono de la ficha se imprimen sin dejar pasar código',
  /a favor de <strong>PAGASI &lt;b&gt;26&lt;\/b&gt;<\/strong>, RIF <strong>J-1&lt;2<\/strong>/.test(x315) && /en <strong>BANCO &amp; &lt;i&gt;CIA&lt;\/i&gt;<\/strong>, N° <strong>01&lt;02&gt;<\/strong>/.test(x315)
  && /WhatsApp al <strong>0414&lt;script&gt;<\/strong>/.test(x315) && !/<b>|<i>|<script>/.test(x315));
Object.assign(ctx._empresa, fichaOk, { rif:'' });
ok('con la ficha a medias (sin RIF) la 3.15 dice N/A, no «RIF ,»', /a favor de PAGASI 26, C\.A\., RIF N\/A, mediante transferencia/.test(limpio(ctx._htmlContratoGA('M-20'))));
ctx._empresa = { nombre:'Pagasi', rif:'J-00000000-0', ciudad:'Caracas', tel:'', email:'', direccion:'' };
const vacia = limpio(ctx._htmlContratoGA('M-20')), v315 = parr(vacia, '3.15 Medios de Pago.', '3.16 Pago Anticipado.');
ok('con la ficha de fábrica (sin llenar) tampoco quedan huecos en la 3.15', /a favor de N\/A, RIF N\/A, mediante transferencia o depósito en USD a su cuenta custodia en N\/A, N° N\/A,/.test(v315) && /por WhatsApp al N\/A\./.test(v315) && !/ ,|undefined/.test(v315));
ctx._empresa = fichaOk;

// ── Las firmas nunca abren hoja sin texto del contrato: la última cláusula va en su mismo bloque ──
const hb = ctx._htmlContratoGA('M-20'), iBloque = hb.lastIndexOf('<div style="break-inside:avoid;page-break-inside:avoid">', hb.indexOf('Las Partes firman el presente Contrato'));
const bloqueF = hb.slice(iBloque, hb.indexOf('ANEXO “A”'));
ok('la 15.12, la frase de cierre y las firmas van en un solo bloque que no se parte', iBloque > 0 && /^<div style="break-inside:avoid;page-break-inside:avoid"><p[^>]*><strong[^>]*>15\.12 Términos Definidos\.<\/strong>/.test(bloqueF) && /Las Partes firman el presente Contrato/.test(bloqueF) && /Por el Comprador/.test(bloqueF) && /Por Pagasi/.test(bloqueF)
  && (hb.match(/15\.12 Términos Definidos\./g) || []).length === 1 && hb.indexOf('15.11') < iBloque);
const ordenTxt = h2 => limpio(h2).replace(/\s+/g, ' ');
ok('...sin cambiar el orden del texto: 15.11, 15.12, cierre, firmas, Anexo A', /15\.11 Ejemplares\..*15\.12 Términos Definidos\..*significa la República Bolivariana de Venezuela\. Las Partes firman el presente Contrato en señal de conformidad y aceptación, en la Fecha de Celebración\.- Por el Comprador/.test(ordenTxt(hb)));

// ── La huella del cuerpo: el texto legal no cambia por accidente ──
// Cada cláusula con «§» en el lugar de los datos. Si una de estas huellas cambia, alguien tocó el texto del
// contrato: compáralo con el documento del abogado antes de aceptar la huella nueva.
const crypto = require('crypto');
const huella = (consolidado, hayFiador, fiscal) => {
  const fijos = { hayFiador, consolidado, fiscal: !!fiscal, b(){ return '§'; } };
  const Dp = new Proxy(fijos, { get(o, k){ return (k in o) ? o[k] : '§'; } });
  const txt = ctx._GA_CUERPO.map(fn => fn(Dp)).filter(x => x && String(x).trim()).concat([ctx._GA_CIERRE]).join('\n').replace(/<[^>]+>/g, '');
  return crypto.createHash('sha256').update(txt).digest('hex').slice(0, 16);
};
const HUELLAS = { nuevo:'828131478941889e', nuevoFiador:'73143d2782a55eb8', anterior:'3e8dd21e19fc1504', anteriorFiador:'c5dbc14f521ce9dd' };
const hoy4 = { nuevo:huella(true, false, false), nuevoFiador:huella(true, true, false), anterior:huella(false, false, false), anteriorFiador:huella(false, true, false) };
ok('el cuerpo del contrato nuevo es el que se comparó con el documento del abogado (sin fiador y con fiador)', hoy4.nuevo === HUELLAS.nuevo && hoy4.nuevoFiador === HUELLAS.nuevoFiador);
ok('...y el de los créditos anteriores sigue siendo el que firmaron', hoy4.anterior === HUELLAS.anterior && hoy4.anteriorFiador === HUELLAS.anteriorFiador);
if (process.env.HUELLAS) console.log('HUELLAS ' + JSON.stringify(hoy4));

// ════════ 11. «Revisión fiscal» (2-dic-2026): cambia la cuenta, y SOLO hacia adelante ════════
// El abogado mandó el contrato otra vez. Ahora el principal es solo el saldo del vehículo, el Gasto Administrativo
// es un precio alzado fuera del monto financiado, sin intereses y con su IVA aparte, y la 3.20 es otra. El encargo:
// «cuando hemos subido contratos se cambian todos los viejos retroactivamente; con este que solo cambien hacia adelante».
// Por eso la revisión fiscal SOLO la imprime el crédito que lleva su sello; ninguno anterior puede pasar a ella.
en26();
const FISCAL = ctx._CONTRATO_GA_FISCAL_DESDE;
const antesDe = iso => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
const VAR = ctx._gaVarianteDe;
const limpioPro = x => limpio(String(x).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, ''));
ok('la revisión fiscal rige desde el 3-dic-2026, después del consolidado', FISCAL === '2026-12-03' && FISCAL > CORTE);

// ── El sello: la única puerta del contrato nuevo ──
ok('un crédito que nace recibe su sello según SU fecha: la versión y el texto de ese día', JSON.stringify(ctx._gaSelloNuevo(FISCAL)) === JSON.stringify({ contratoVersion:'ga', contratoTexto:'fiscal' })
  && JSON.stringify(ctx._gaSelloNuevo(antesDe(FISCAL))) === JSON.stringify({ contratoVersion:'ga', contratoTexto:'consolidado' }) && ctx._gaSelloNuevo('2026-11-28').contratoTexto === 'anexo' && ctx._gaSelloNuevo('2027-05-05T10:00:00').contratoTexto === 'fiscal');
ok('...sin fecha, con una fecha rara o antes del 24-nov no se graba nada', ctx._gaSelloNuevo('') === null && ctx._gaSelloNuevo('03/12/2026') === null && ctx._gaSelloNuevo('2026-11-20') === null && ctx._gaSelloNuevo(undefined) === null);
en18();
ok('...y en PAGASI 18 tampoco', ctx._gaSelloNuevo(FISCAL) === null);
en26();
ok('el sello manda: con sello «fiscal» imprime el nuevo; con «consolidado» o «anexo», el suyo, diga lo que diga la fecha',
  VAR({ fecha:'2026-11-25', contratoTexto:'fiscal' }) === 'fiscal' && VAR({ fecha:FISCAL, contratoTexto:'fiscal' }) === 'fiscal' && VAR({ fecha:'2027-03-01', contratoTexto:'consolidado' }) === 'consolidado' && VAR({ fecha:'2027-03-01', contratoTexto:'anexo' }) === 'anexo');
ok('SIN sello ningún crédito pasa a la revisión fiscal, ni con fecha de hoy ni cambiándosela después: sigue por su fecha hasta el consolidado',
  VAR({ fecha:FISCAL }) === 'consolidado' && VAR({ fecha:'2027-06-01' }) === 'consolidado' && VAR({ fecha:CORTE }) === 'consolidado' && VAR({ fecha:antesDe(CORTE) }) === 'anexo' && VAR({ fecha:'2026-11-24' }) === 'anexo');
ok('...un sello que no existe no se obedece, y una fecha que no se entiende cae en el más viejo', VAR({ fecha:FISCAL, contratoTexto:'otro' }) === 'consolidado' && VAR({ fecha:'31/12/2026' }) === 'anexo' && VAR({}) === 'anexo' && VAR(null) === 'anexo');
const creSrc = fs.readFileSync(path.join(ROOT, 'logic/creditos.js'), 'utf8'), aprSrc = fs.readFileSync(path.join(ROOT, 'logic/aprobaciones.js'), 'utf8');
const iNuevo = creSrc.indexOf('var newCred = {'), iPush = creSrc.indexOf('S.creds.push(newCred);');
ok('al CREAR un crédito se le pone el sello antes de guardarlo, a todos (también a la solicitud que va a Aprobaciones)',
  iNuevo > 0 && iPush > iNuevo && /\n  if\(typeof _gaSelloNuevo === 'function'\)\{\s*var _selloCtr = _gaSelloNuevo\(newCred\.fecha\);\s*if\(_selloCtr\) Object\.assign\(newCred, _selloCtr\);\s*\}\s*$/.test(creSrc.slice(iNuevo, iPush)));
const iAct = aprSrc.indexOf("c.estado = 'activo';"), iSave = aprSrc.indexOf('DB.saveCred(c)', iAct);
ok('al APROBAR una solicitud que no lo traiga se le graba el del contrato que YA imprimía (nunca el de hoy): aprobar no le cambia el contrato',
  iAct > 0 && iSave > iAct && /if\(typeof _gaSelloDe === 'function'\)\{\s*var _selloCtr = _gaSelloDe\(c\);\s*if\(_selloCtr\) Object\.assign\(c, _selloCtr\);/.test(aprSrc.slice(iAct, iSave)) && !/hoyLocalISO\(\)[^;]*\)\s*;\s*if\(_selloCtr\)/.test(aprSrc) && !/_gaSelloNuevo/.test(aprSrc));
// Lo mismo, pero ejecutándolo: lo que le pasa a un crédito de mentira en cada momento
const nace = (fecha, estado) => { const c = Object.assign(cred('M-X', 'K1'), { fecha, estado }); const s2 = ctx._gaSelloNuevo(c.fecha); if (s2) Object.assign(c, s2); return c; };
const aprueba = c => { const s2 = ctx._gaSelloDe(c); if (s2) Object.assign(c, s2); c.estado = 'activo'; return c; };
ok('una solicitud del día anterior, aprobada ya con el contrato nuevo en vigor, conserva el consolidado', VAR(aprueba(nace(antesDe(FISCAL), 'pendiente_revision'))) === 'consolidado'
  && VAR(aprueba(Object.assign(cred('M-Y', 'K1'), { fecha:antesDe(FISCAL), estado:'pendiente_revision' }))) === 'consolidado');
ok('...una de noviembre conserva su hoja de dólares, y una del 20-nov sigue con Protect', VAR(aprueba(Object.assign(cred('M-Y', 'K1'), { fecha:'2026-11-27', estado:'pendiente_revision' }))) === 'anexo'
  && V(aprueba(Object.assign(cred('M-Z', 'K1'), { fecha:'2026-11-20', estado:'pendiente_revision' }))) === 'protect');
ok('...una solicitud SIN sello con fecha de hoy (cargada desde una pestaña sin recargar) tampoco salta al nuevo al aprobarse: queda sellada con el consolidado que ya mostraba',
  (() => { const c = aprueba(Object.assign(cred('M-W', 'K1'), { fecha:FISCAL, estado:'pendiente_revision' })); return c.contratoTexto === 'consolidado' && c.contratoVersion === 'ga' && VAR(c) === 'consolidado'; })());
ok('...el sello que ya trae no se toca, y a quien no le toca este contrato no se le graba nada', ctx._gaSelloDe({ fecha:FISCAL, contratoTexto:'fiscal' }) === null && ctx._gaSelloDe({ fecha:'2026-11-20' }) === null && ctx._gaSelloDe(null) === null && JSON.stringify(ctx._gaSelloDe({ fecha:'2026-11-27' })) === JSON.stringify({ contratoVersion:'ga', contratoTexto:'anexo' }));
ok('...y una que nace con el contrato nuevo lo conserva al aprobarse y aunque después le cambien la fecha', (() => { const c = aprueba(nace(FISCAL, 'pendiente_revision')); c.fecha = '2026-11-28'; return VAR(c) === 'fiscal' && V(c) === 'ga'; })());
ok('editar un crédito no borra su sello: las dos ediciones mezclan los cambios sobre lo que ya tenía', /Object\.assign\(S\.creds\[_ei\], _upd\);/.test(creSrc) && !/contratoTexto\s*:/.test(creSrc.slice(creSrc.indexOf('S.saveFn = function(){\n    var upd = {'), creSrc.indexOf('S.saveFn = function(){\n    var upd = {') + 1500)));

// ── La cuenta nueva (moto de 1.700, inicial 700, 20 cuotas de 97) ──
const FF = ctx._gaFiscalFinanzas({ precio:1700, ini:700, cuotaQ:97, totalCuotas:20, fecha:FISCAL });
const r2 = x => Math.round(x * 100) / 100, suma = k => r2(FF.filas.reduce((a, f) => a + f[k], 0));
ok('el principal es SOLO el saldo del vehículo: 1.700 − 700 = 1.000', FF.principal === 1000 && FF.capital === 1000 && suma('capital') === 1000 && FF.filas[19].saldo === 0);
ok('solo el principal paga el 12 % anual (sistema francés): 53,32 de intereses, no 98,22', FF.pago === 52.67 && FF.intereses === 53.32 && suma('interes') === 53.32 && FF.filas[0].interes === 5 && FF.filas[0].capital === 47.67);
ok('el resto de cada cuota es el Gasto Administrativo con su IVA por dentro: 764,46 + 122,22', FF.gasto === 764.46 && FF.iva === 122.22 && suma('gasto') === 764.46 && suma('iva') === 122.22 && FF.filas[0].gasto === 38.22 && FF.filas[0].iva === 6.11);
ok('la cuota del cliente NO cambia: cada fila suma 97 y el total sigue siendo 1.940', FF.filas.every(f => f.cuota === 97 && r2(f.capital + f.interes + f.gasto + f.iva) === 97) && FF.MTA === 1940 && r2(FF.capital + FF.intereses + FF.gasto + FF.iva) === 1940 && FF.descuadre === '');
ok('el IVA de cada cuota es el 16 % de su gasto (al centavo)', FF.filas.every(f => Math.abs(f.iva - f.gasto * 0.16) < 0.011));
ok('los saldos bajan cuota a cuota y cierran en cero', FF.filas.every((f, j) => j === 0 || (f.saldo < FF.filas[j - 1].saldo && f.saldoGasto < FF.filas[j - 1].saldoGasto)) && FF.filas[19].saldoGasto === 0 && FF.filas[0].saldoGasto === r2(764.46 - 38.22));
ok('otros plazos también cuadran: 12, 18, 24, 36 y 48 cuotas', [12, 18, 24, 36, 48].every(n => { const x = ctx._gaFiscalFinanzas({ precio:2350, ini:900, cuotaQ:131.5, totalCuotas:n, fecha:FISCAL });
  return x.filas.length === n && x.filas[n - 1].saldo === 0 && x.filas[n - 1].saldoGasto === 0 && x.MTA === r2(131.5 * n) && r2(x.capital + x.intereses + x.gasto + x.iva) === x.MTA && x.capital === 1450 && !x.descuadre; }));
const raro = ctx._gaFiscalFinanzas({ precio:1700, ini:700, cuotaQ:50, totalCuotas:20, fecha:FISCAL }), sinCuota = ctx._gaFiscalFinanzas({ precio:1700, ini:700, totalCuotas:20, fecha:FISCAL });
ok('si la cuota no alcanza para el 12 % (o no hay cuota) el gasto no sale negativo y la cuenta queda marcada como descuadrada', raro.gasto === 0 && raro.iva === 0 && raro.descuadre === 'cuota' && sinCuota.descuadre === 'cuota');
ok('...también si no queda principal que financiar: inicial igual o mayor que el precio, o un precio mal guardado', ctx._gaFiscalFinanzas({ precio:700, ini:700, cuotaQ:97, totalCuotas:20 }).descuadre === 'principal' && ctx._gaFiscalFinanzas({ precio:'1,700', ini:700, cuotaQ:97, totalCuotas:20 }).descuadre === 'principal');
ok('...pero una cuota con más de dos decimales NO es descuadre: se cobra redondeada y la cuenta cierra', (() => { const x = ctx._gaFiscalFinanzas({ precio:1700, ini:700, cuotaQ:96.6667, totalCuotas:20 }); return x.descuadre === '' && x.filas.every(f => f.cuota === 96.67) && x.MTA === 1933.4; })());

// ── El contrato que imprime un crédito nuevo (con su sello) ──
const conSello = (c, fecha) => Object.assign(c, { fecha }, ctx._gaSelloNuevo(fecha) || {});
S.creds = [conSello(Object.assign(cred('M-30', 'K1'), { creado:FISCAL + 'T14:30:00.000Z' }), FISCAL), conSello(cred('M-31', 'K2'), FISCAL),
  Object.assign(cred('M-32', 'K1'), { fecha:antesDe(FISCAL) }), Object.assign(cred('M-33', 'K1'), { fecha:'2027-02-01', contratoVersion:'ga', contratoTexto:'consolidado' }),
  Object.assign(cred('M-34', 'K1'), { fecha:'2026-11-25', contratoVersion:'ga', contratoTexto:'fiscal' }), Object.assign(cred('M-35', 'K1'), { fecha:'2026-11-26' }),
  Object.assign(cred('M-36', 'K1'), { fecha:FISCAL }), Object.assign(conSello(cred('M-37', 'K1'), FISCAL), { cuotaQ:50 })];
const hf = ctx._htmlContratoGA('M-30'), tfz = limpioPro(hf);
ok('sigue siendo la misma versión del sistema (no hay opción nueva en el desplegable)', V(S.creds[0]) === 'ga' && (ctx.PG.contratos().match(/<option value="ga"/g) || []).length === 1);
ok('el título es el del abogado, y arriba van el número de contrato y la fecha', /CONTRATO DE FINANCIAMIENTO PARA LA ADQUISICIÓN DE VEHÍCULO AUTOMOTOR, CON GARANTÍAS Y GASTO ADMINISTRATIVO/.test(tfz) && /N° de Contrato M-30 Fecha: 03 de diciembre de 2026/.test(tfz));
ok('el cuadro de la operación repite las cifras del contrato, no otras', /Comprador CLIENTE DE PRUEBA C\.I\. V-12345678/.test(tfz) && /Vehículo EMPIRE OWEN 200S Año 2026 · Placa AA0A00A/.test(tfz) && /Cuotas quincenales 20 de US\$ 97\.00 Precio US\$ 1,700\.00 · Inicial US\$ 700\.00/.test(tfz) && /Monto total adeudado US\$ 1,940\.00 Principal US\$ 1,000\.00/.test(tfz));
ok('1.1: el financiamiento es solo para el precio del vehículo', /con destino único y exclusivo al pago del precio de adquisición del Vehículo al Concesionario, por el monto/.test(tfz) && !/al Concesionario y del Gasto Administrativo/.test(tfz));
ok('2: el Gasto Administrativo es un precio alzado, más IVA, fuera del monto financiado y sin intereses',
  /2\.1 Concepto\. El Gasto Administrativo constituye una contraprestación convenida a precio alzado \(forfait\) por la estructuración y administración operativa del crédito, independiente del principal y de los intereses, sujeta únicamente a los ajustes de la Sección 3\.20 y a la legislación aplicable\./.test(tfz)
  && /2\.2 Monto\. El Gasto Administrativo inicial asciende a US\$ 764\.46, más IVA a la alícuota legal aplicable \(16% de referencia\)\. Se paga fraccionadamente según el Anexo A, sin integrar el Monto Financiado ni generar intereses financieros\./.test(tfz));
ok('3.3 a 3.5: principal 1.000, intereses 53,32 y total 1.940',
  /3\.3 Monto Financiado\. El principal asciende exclusivamente a US\$ 1,000\.00, equivalente al Precio del Vehículo menos la Inicial y desembolsado al Concesionario conforme a la Sección 1\.2\. No incluye Gasto Administrativo, IVA ni intereses\./.test(tfz)
  && /3\.4 Intereses Financieros\. El principal insoluto devengará intereses a tasa fija del 12% anual, sobre base de 360 días y períodos de 15 días, mediante amortización francesa\. El Gasto Administrativo y sus tributos no devengarán intereses financieros\. Total previsto: US\$ 53\.32, según Anexo A\./.test(tfz)
  && /3\.5 Monto Total Adeudado\. Es la suma del principal, intereses financieros previstos y Gasto Administrativo, más los tributos legalmente aplicables, identificados separadamente: US\$ 1,940\.00 \([^)]*MIL NOVECIENTOS CUARENTA[^)]*\), sin perjuicio de ajustes válidos, mora y demás conceptos legalmente exigibles\./i.test(tfz));
ok('3.8, 3.12, 3.13 y 3.16 traen las frases nuevas', /la porción del Gasto Administrativo y el IVA aplicable, identificados separadamente en el Anexo “A”\./.test(tfz) && /3\.12 Intereses Moratorios\. Las porciones de principal vencidas e insolutas de cada Cuota Quincenal generarán/.test(tfz)
  && /\(v\) al Gasto Administrativo vencido y sus tributos legalmente exigibles; y \(vi\) a la Cuota Quincenal del período en curso\./.test(tfz) && /por tratarse de una contraprestación a precio alzado, sin perjuicio de la Sección 3\.20 y los derechos irrenunciables del Comprador\./.test(tfz));
ok('3.18: el gasto se factura con IVA, sin meterlo en el principal', /3\.18 Impuestos\. Cada Parte asumirá los tributos que legalmente le correspondan\. La recuperación del principal no constituye contraprestación de Pagasi por servicios y se registrará separadamente\. El Gasto Administrativo se facturará con IVA a la alícuota legal aplicable \(16% de referencia\), sin incorporar dicho impuesto al principal\./.test(tfz));
ok('3.20: la nueva, con el desfase entre el INPC y la tasa BCV y sus cuatro literales', /3\.20 Ajuste variable del Gasto Administrativo y preservación del equilibrio económico\./.test(tfz) && /\(a\) Desfase interno\. Se comparará la variación acumulada del INPC de Venezuela publicado por el BCV/.test(tfz)
  && /igual o superior al 5%/.test(tfz) && /\(b\) Cálculo\./.test(tfz) && /\(c\) Notificación y aceptación\./.test(tfz) && /\(d\) Pago anticipado\. Dentro de los diez \(10\) días continuos/.test(tfz) && !/CPI-U/.test(tfz) && !/Criterios objetivos/.test(tfz));
ok('9.4: «el Gasto Administrativo legalmente exigible»', /el Gasto Administrativo legalmente exigible, y los daños y perjuicios acreditados/.test(tfz) && !/Gasto Administrativo efectivamente causado/.test(tfz));
ok('la 3.14 y la 3.15 siguen siendo las del consolidado y no hay hoja suelta de dólares', parr(tfz, '3.14 Moneda', '3.15 Medios de Pago.') === N314 && parr(tfz, '3.15 Medios de Pago.', '3.16 Pago Anticipado.') === N315 && !/3\.14 bis|ANEXO CONTRACTUAL/.test(tfz));
const anexoA = tfz.slice(tfz.indexOf('ANEXO “A” — CRONOGRAMA DE PAGOS'), tfz.indexOf('ANEXO “B”'));
ok('Anexo A: el resumen con cada concepto aparte', /Precio del Vehículo: US\$ 1,700\.00 · Inicial: US\$ 700\.00 · Principal: US\$ 1,000\.00 · Intereses financieros \(12% anual\): US\$ 53\.32 · Gasto Administrativo: US\$ 764\.46 · IVA aplicable: US\$ 122\.22 · Total: US\$ 1,940\.00\. Mora: 3% anual conforme a la Sección 3\.12\. Número de cuotas: 20\./.test(anexoA));
const htmlA = hf.slice(hf.indexOf('<b>CRONOGRAMA DE PAGOS</b>'), hf.indexOf('<b>DETALLE DEL GASTO ADMINISTRATIVO</b>'));
ok('...la tabla con sus ocho columnas, una fila por cuota y los totales', /Cuota \/ fecha Principal Interés Gasto adm\. IVA Total Saldo principal Saldo gasto/.test(anexoA) && (htmlA.match(/<tr><td><strong>\d+<\/strong> · /g) || []).length === 20
  && /1 · \d+ dic 26 47\.67 5\.00 38\.22 6\.11 97\.00 952\.33 726\.24/.test(anexoA) && /Totales 1,000\.00 53\.32 764\.46 122\.22 1,940\.00/.test(anexoA));
ok('...el encabezado de la tabla se repite si un plazo largo la parte en dos hojas', /<table class="cp-t"><thead><tr><th>Cuota \/ fecha<\/th>/.test(htmlA) && /\.cp-t thead\{display:table-header-group\}/.test(hf));
ok('...y la nota del abogado, con la aceptación y la firma del Comprador', /La amortización del principal \(recuperación de capital, no sujeta a IVA como servicio de Pagasi\), los intereses y el Gasto Administrativo se registran independientemente\. El IVA del Gasto Administrativo se desglosa a la alícuota legal aplicable\. Otros tributos, si proceden, se detallarán separadamente\. El Comprador declara conocer y aceptar el cronograma\./.test(anexoA) && /Por el Comprador/.test(anexoA) && !/Completar una fila/.test(anexoA));
const anexoB = tfz.slice(tfz.indexOf('ANEXO “B”'), tfz.indexOf('ANEXO “C”'));
ok('Anexo B: tal cual lo numeró el abogado', /B\.1 Contraprestación a precio alzado: US\$ 764\.46, independiente del principal, más IVA aplicable: US\$ 122\.22\./.test(anexoB) && /B\.2 Servicios de estructuración y administración operativa del crédito:/.test(anexoB)
  && /B\.3 El Comprador acepta el monto y su pago fraccionado conforme al Anexo A y los ajustes de la Sección 3\.20\./.test(anexoB) && /Por Pagasi/.test(anexoB) && !/efectivamente causados|Aceptación del Comprador/.test(anexoB));
ctx._empresa.gastoAdmServicios = 'Análisis del expediente, <b>gestión</b> de cobranza y administración del crédito';
ok('...si la ficha de la empresa trae el detalle de los servicios, lo imprime (sin dejar pasar código)', /Análisis del expediente, &lt;b&gt;gestión&lt;\/b&gt; de cobranza y administración del crédito\./.test(ctx._htmlContratoGA('M-30')));
delete ctx._empresa.gastoAdmServicios;
// Los anexos C y D dicen lo mismo que los de siempre: solo cambia la presentación
const sinEspacios = x => x.replace(/\s+/g, ' ').trim();
const viejoC = sinEspacios(limpio(ctx._gaAnexoC(ctx._gaDatos('M-30'), ctx._gaEstilos())).replace(/ — /g, ' ')), nuevoC = sinEspacios(tfz.slice(tfz.indexOf('ANEXO “C”'), tfz.indexOf('ANEXO “D”')).replace(/ — /g, ' '));
const viejoD = sinEspacios(limpio(ctx._gaAnexoD(ctx._gaDatos('M-30'), ctx._gaEstilos())).replace(/ — /g, ' ')), nuevoD = sinEspacios(tfz.slice(tfz.indexOf('ANEXO “D”')).replace(/ — /g, ' '));
ok('el Anexo C dice palabra por palabra lo mismo que el de los contratos anteriores', viejoC.length > 600 && nuevoC === viejoC);
ok('...y el Anexo D también', viejoD.length > 900 && nuevoD === viejoD);
ok('cada anexo va entero y el D empieza en hoja nueva', (hf.match(/<div class="cp-an cp-entero"/g) || []).length === 4 && /<div class="cp-an cp-entero" style="page-break-before:always;break-before:page"><div class="cp-anh"><span>ANEXO “D”<\/span>/.test(hf));
ok('las firmas del contrato van en un bloque con la última cláusula: nunca abren hoja sin texto encima', /<div class="cp-entero"><p class="cp-sub"><b>15\.12 Términos Definidos\.<\/b>[\s\S]*?Las Partes firman el presente Contrato[\s\S]*?<div class="cp-firmas"/.test(hf));
ok('cada hoja impresa lleva su pie: la empresa, el número de contrato y «Página X de Y»', /@page ctrM_2d30\{size:Letter;[^@]*@bottom-left\{content:"PAGASI 26, C\.A\. · RIF J-50856275-5";/.test(hf) && /@bottom-center\{content:"Contrato N° M-30";/.test(hf) && /@bottom-right\{content:"Página " counter\(page\) " de " counter\(pages\);/.test(hf));
ok('...el nombre de su hoja va en el propio contrato, no en una regla común (en un lote ganaba la del último y todos salían con su pie)', /<div class="ctr-pro cdoc" style="page:ctrM_2d30">/.test(hf) && !/\.ctr-pro\{page:/.test(hf) && !/[;{]page:ctr/.test(hf.replace(/style="page:ctr[^"]*"/g, '')));
ok('...al imprimir varios juntos no queda una hoja en blanco entre contratos (solo donde el navegador tiene hojas con nombre)', /@supports \(page:auto\)\{@media print\{\.ctr-pro~br\{display:none\}/.test(hf) && /div\[style\*="break-before"\]:has\(\+\.ctr-pro\)\{display:none\}\}\}/.test(hf));
ok('...y con más de un contrato en la impresión (del estilo que sea) se quita «Página X de Y», que contaría las hojas de todos', /querySelectorAll\("\.cdoc"\)\.length<2\)return;/.test(hf) && /f\(\);setTimeout\(f,0\);/.test(hf) && /addEventListener\("beforeprint",f\)/.test(hf));
ok('dos números de contrato que solo cambian en un signo no comparten hoja', (() => { const a = ctx._htmlContratoGA('M-30'); S.creds[0].id = 'M30'; const b = ctx._htmlContratoGA('M30'); S.creds[0].id = 'M-30'; return /style="page:ctrM_2d30"/.test(a) && /style="page:ctrM30"/.test(b); })());
ok('ninguna casilla del abogado quedó como texto de plantilla', !/\[[A-ZÁÉÍÓÚÑ /]{3,}\]/.test(tfz) && !/undefined|NaN|\[object/.test(tfz));
ok('con la cuenta bien no hay aviso; si la cuota no alcanza para el 12 %, el documento lo dice en rojo arriba', !/REVISAR ANTES DE FIRMAR/.test(tfz) && /REVISAR ANTES DE FIRMAR: la cuota de este crédito \(US\$ 50\.00\) no alcanza para el principal y su interés al 12 % \(US\$ 52\.67 por cuota\)/.test(limpioPro(ctx._htmlContratoGA('M-37'))));
S.creds[7].cuotaQ = 97; S.creds[7].ini = 1700;
ok('...y si no queda saldo que financiar, también', /REVISAR ANTES DE FIRMAR: con el precio \(US\$ 1,700\.00\) y la inicial \(US\$ 1,700\.00\) de este crédito no queda saldo que financiar/.test(limpioPro(ctx._htmlContratoGA('M-37'))));
S.creds[7].ini = 700; S.creds[7].cuotaQ = 50;
const tff = limpioPro(ctx._htmlContratoGA('M-31'));
ok('con fiador: mismo texto y misma cuenta, con su cláusula 14 y el Fiador firmando y aceptando el cronograma', /CON GARANTÍAS, FIANZA Y GASTO ADMINISTRATIVO/.test(tff) && /14\. FIANZA/.test(tff) && /US\$ 764\.46/.test(tff) && /El Comprador y el Fiador declaran conocer y aceptar el cronograma\./.test(tff) && /3\.20 Ajuste variable/.test(tff) && /Por el Fiador FIADOR DE PRUEBA/.test(tff));
ctx._empresa.nombre = 'PAGASI "26" <b>'; const hRaro = ctx._htmlContratoGA('M-30'); ctx._empresa.nombre = 'PAGASI 26, C.A.';
ok('un nombre de empresa con comillas o signos no rompe el pie de página', /@bottom-left\{content:"PAGASI  26   b  · RIF J-50856275-5";/.test(hRaro));
ctx._empresa.nombre = 'PAGASI\f26\n</style>'; const hRaro2 = ctx._htmlContratoGA('M-30'); ctx._empresa.nombre = 'PAGASI 26, C.A.';
const estiloRaro = hRaro2.slice(hRaro2.indexOf('<style data-ctr-pie'), hRaro2.indexOf('</style>'));
ok('...ni un salto de hoja, de línea o un cierre de etiqueta escondido en el nombre: el estilo llega entero', /@bottom-left\{content:"PAGASI 26\s+\/style\s+· RIF/.test(estiloRaro) && !/[\f\n]/.test(estiloRaro) && /@bottom-right\{content:"Página "/.test(estiloRaro) && /\.ctr-pro \.cp-firmas/.test(estiloRaro) && /\.cp-kv td:first-child/.test(estiloRaro));
ok('el estilo que se usa es el de la marca: barra azul en el título y en los anexos, como los contratos de siempre', ctx._GA_PRO_TEMA === 'marca' && /<div class="cp-bar"><div class="t1">CONTRATO DE FINANCIAMIENTO<\/div>/.test(hf) && /\.cp-anh\{background:#2563EB;/.test(hf) && /\.cp-cl\{color:#2563EB;text-transform:uppercase/.test(hf));
vm.runInContext("_GA_PRO_TEMA = 'clasico'", ctx);
ok('el estilo es solo presentación: con otro tema el texto es exactamente el mismo', limpioPro(ctx._htmlContratoGA('M-30')) === tfz && /Georgia/.test(ctx._htmlContratoGA('M-30')));
vm.runInContext("_GA_PRO_TEMA = 'moderno'", ctx);
ok('...con el tercero también', limpioPro(ctx._htmlContratoGA('M-30')) === tfz);
vm.runInContext("_GA_PRO_TEMA = 'marca'", ctx);

// ── Y lo de antes NO cambia ──
const tAyer = limpio(ctx._htmlContratoGA('M-32'));
ok('un crédito del día anterior conserva su texto Y SU CUENTA: gasto 841,78 dentro del monto financiado de 1.841,78 e intereses 98,22',
  /2\.2 Monto\. El monto único y total del Gasto Administrativo es la cantidad de US\$ 841\.78, incluido dentro del Monto Financiado/.test(tAyer) && /asciende a US\$ 1,841\.78/.test(tAyer) && /asciende a US\$ 98\.22\./.test(tAyer)
  && /3\.20 Ajuste de Cuotas y Preservación del Equilibrio Económico Contractual/.test(tAyer) && /CPI-U/.test(tAyer) && !/precio alzado|IVA aplicable|Desfase interno|764\.46|ctr-pro/.test(tAyer) && parr(tAyer, '3.14 Moneda', '3.15 Medios de Pago.') === N314);
ok('...igual que uno de noviembre, con su hoja de dólares', (() => { const x = limpio(ctx._htmlContratoGA('M-35')); return /3\.14 bis/.test(x) && /US\$ 841\.78/.test(x) && !/precio alzado/.test(x); })());
ok('un crédito SIN sello con fecha de hoy (creado desde una pestaña vieja) sigue con el consolidado: no pasa solo a la cuenta nueva', (() => { const x = limpio(ctx._htmlContratoGA('M-36')); return /US\$ 841\.78/.test(x) && /CPI-U/.test(x) && !/precio alzado|ctr-pro/.test(x); })());
const tSello = limpio(ctx._htmlContratoGA('M-33'));
ok('un crédito con sello «consolidado» lo conserva aunque su fecha diga febrero de 2027', /US\$ 841\.78/.test(tSello) && /CPI-U/.test(tSello) && !/precio alzado|3\.14 bis/.test(tSello));
ok('...y uno con sello «fiscal» imprime el nuevo aunque su fecha sea de noviembre', (() => { const x = limpioPro(ctx._htmlContratoGA('M-34')); return /precio alzado/.test(x) && /US\$ 764\.46/.test(x) && !/3\.14 bis/.test(x); })());
S.creds[2].fecha = '2027-04-01';
ok('cambiarle la «Fecha de inicio» a un crédito de antes no lo pasa a la cuenta nueva', (() => { const x = limpio(ctx._htmlContratoGA('M-32')); return /US\$ 841\.78/.test(x) && !/precio alzado/.test(x); })());
S.creds[2].fecha = antesDe(FISCAL);
const loteHoy = ctx._htmlContratosDelDia(FISCAL);
ok('«Contratos del día»: cada crédito sale con el suyo (los sellados, el nuevo; el que no tiene sello, el consolidado)', (loteHoy.match(/class="ctr-pro cdoc"/g) || []).length === 3 && /CPI-U/.test(loteHoy) && /@page ctrM_2d30\{/.test(loteHoy) && /@page ctrM_2d31\{/.test(loteHoy));
ok('...y cada uno con SU hoja y su pie: su propio nombre de hoja en el contrato y su número en el pie', ['30', '31', '37'].every(n => new RegExp('<div class="ctr-pro cdoc" style="page:ctrM_2d' + n + '">').test(loteHoy) && new RegExp('@page ctrM_2d' + n + '\\{[^@]*@bottom-left\\{[^}]*\\}@bottom-center\\{content:"Contrato N° M-' + n + '";').test(loteHoy)));
en18();
ok('PAGASI 18 sigue sin imprimir ninguno de estos', V({ id:'CRED-960', fecha:FISCAL }) === 'protect' && ctx._gaOpcionHtml({ id:'CRED-960', fecha:FISCAL }) === '');
en26();

// ── Las huellas: el texto de CADA contrato, también los viejos ──
const HUELLAS_FISCAL = { fiscal:'072e69fe0066d878', fiscalFiador:'88cb1193c975ee00' };
ok('el cuerpo de la revisión fiscal es el que se comparó con el documento del abogado (sin fiador y con fiador)', huella(true, false, true) === HUELLAS_FISCAL.fiscal && huella(true, true, true) === HUELLAS_FISCAL.fiscalFiador);
ok('...y agregarla no movió una letra del consolidado ni del de noviembre', huella(true, false, false) === HUELLAS.nuevo && huella(true, true, false) === HUELLAS.nuevoFiador && huella(false, false, false) === HUELLAS.anterior && huella(false, true, false) === HUELLAS.anteriorFiador);
const huellaV3 = hayFiador => {
  const fn = () => '§', fijos = { hayFiador, b: fn, recaudo: fn, num: fn, V: fn, USD: fn, T: fn, fmt: fn };
  const Dp = new Proxy(fijos, { get(o, k){ return (k in o) ? o[k] : '§'; } });
  const txt = ctx._PROTECT_CUERPO.map(f => f(Dp)).filter(x => x && String(x).trim()).join('\n').replace(/<[^>]+>/g, '');
  return crypto.createHash('sha256').update(txt).digest('hex').slice(0, 16);
};
const HUELLAS_V3 = { protect:'0c46eda86449510b', protectFiador:'2c775de5ff530104' };
ok('el contrato de Pagasi Protect (el de los créditos hasta el 23-nov) tampoco cambia: su texto tiene huella', huellaV3(false) === HUELLAS_V3.protect && huellaV3(true) === HUELLAS_V3.protectFiador);
// EL CANDADO COMPLETO: el documento entero de cada contrato viejo (texto, cifras, cronograma y anexos), para créditos de
// ejemplo sin hora (la hora depende del reloj de la máquina). Si una de estas huellas cambia, cambió lo que imprime un
// contrato ya firmado: no se acepta la huella nueva sin saber por qué.
S.creds = [Object.assign(cred('M-40', 'K1'), { fecha:'2026-11-26', creado:'' }), Object.assign(cred('M-41', 'K2'), { fecha:'2026-11-26', creado:'' }),
  Object.assign(cred('M-42', 'K1'), { fecha:'2026-12-02', creado:'' }), Object.assign(cred('M-43', 'K2'), { fecha:'2026-12-02', creado:'', totalCuotas:24, plazo:12 }),
  Object.assign(cred('M-44', 'K1'), { fecha:'2026-11-10', creado:'' }), Object.assign(cred('M-45', 'K2'), { fecha:'2026-11-10', creado:'', totalCuotas:18, plazo:9 })];
const entero = (id, fnHtml) => crypto.createHash('sha256').update(limpio(fnHtml(id))).digest('hex').slice(0, 16);
const hoyEnteros = { anexo:entero('M-40', ctx._htmlContratoGA), anexoFiador:entero('M-41', ctx._htmlContratoGA), consolidado:entero('M-42', ctx._htmlContratoGA), consolidadoFiador24:entero('M-43', ctx._htmlContratoGA),
  protect:entero('M-44', ctx._htmlContratoProtect), protectFiador18:entero('M-45', ctx._htmlContratoProtect) };
const ENTEROS = { anexo:'20f5642c82ab57d5', anexoFiador:'1dccbcb3667305db', consolidado:'572aa4ef774643e1', consolidadoFiador24:'ddf56681b874666f', protect:'167537d3157f8cc2', protectFiador18:'736d8f41824a3db5' };
ok('el documento ENTERO de los contratos de noviembre (con su hoja de dólares) sale igual que siempre: texto, cifras, cronograma y anexos', hoyEnteros.anexo === ENTEROS.anexo && hoyEnteros.anexoFiador === ENTEROS.anexoFiador);
ok('...el del consolidado del 2-dic también', hoyEnteros.consolidado === ENTEROS.consolidado && hoyEnteros.consolidadoFiador24 === ENTEROS.consolidadoFiador24);
ok('...y el de Pagasi Protect también', hoyEnteros.protect === ENTEROS.protect && hoyEnteros.protectFiador18 === ENTEROS.protectFiador18);
if (process.env.HUELLAS) console.log('HUELLAS3 ' + JSON.stringify(hoyEnteros));

console.log('\n' + pass + ' pruebas OK, ' + fail + ' fallas');
process.exit(fail ? 1 : 0);
