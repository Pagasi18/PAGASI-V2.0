// 07. Control de financiamiento (el contador, 2-dic-2026), solo PAGASI 26: el capital sale de la factura y va a
// asientos de diario; las transferencias a concesionarios también. Plantilla "03. MODELO DE JOURNAL CARTERA DE FINANCIAMIENTO.csv".
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..');
let pass=0, fail=0; const ok=(l,v)=>{ if(v){pass++;console.log('OK   '+l);} else {fail++;console.log('FALLA '+l);} };
const src=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
global.qbCapitalDe=d=>Math.round(((d&&d.lineas)||[]).filter(l=>l.k==='cartera').reduce((a,l)=>a+l.monto,0)*100)/100;
global._qbTxt=x=>String(x==null?'':x).trim();
(function(){ const qb=fs.readFileSync(path.join(ROOT,'logic/quickbooks.js'),'utf8'); const a=qb.indexOf('var QB_CUENTAS_DEPOSITO = ['), b=qb.indexOf('// ── Utilidades ──'); eval(qb.slice(a,b).replace(/^var /gm,'global.').replace(/^function (\w+)/gm,'global.$1 = function')); })();
const Q=require('../logic/quickbooks-control.js');

ok('encabezados idénticos a la plantilla del contador (con los espacios de " CREDIT ")', Q.QBC_ENC.join(';')==='DATE;* Journal No;ACCOUNT;DEBIT; CREDIT ;DESCRIPTION;NAME;VAT;LOCATION;CLASS;CURRENCY');
ok('cuentas validadas por el contador (2-dic): Cartera 1107004, 100% Banco 1102001, Binance 1104001, efectivo 1101001 Caja principal', Q.QBC_CUENTA_CARTERA==='1107004 CARTERA DE FINANCIAMIENTO PAGASI' && Q.qbcCuentaBanco('100% Banco 26').cuenta==='1102001 100% BANCO CTA. CTE Nº 68129' && Q.qbcCuentaBanco('Binance 26').cuenta==='1104001 BINANCE' && Q.qbcCuentaBanco('EFECTIVO').cuenta==='1101001 CAJA PRINCIPAL (OFICINA ADMINISTRATIVA)' && Q.qbcCuentaBanco('Otra').ok===false && Q.qbcCuentaBanco('').cuenta==='SIN CUENTA');
ok('el efectivo cobrado en Trujillo va a 1110002 Depósitos por contabilizar; un banco no cambia por ser de Trujillo', Q.qbcCuentaBanco('EFECTIVO',true).cuenta==='1110002 DEPOSITOS POR CONTABILIZAR' && Q.qbcCuentaBanco('100% Banco 26',true).cuenta==='1102001 100% BANCO CTA. CTE Nº 68129');
ok('Trujillo se reconoce por el concesionario del crédito (nombre o ciudad)', global.qbEsTrujillo({concesionario:'EK TRUJILLO'}) && global.qbEsTrujillo({concesionario:'X VALERA'}) && !global.qbEsTrujillo({concesionario:'TORO SANTA MONICA'}) && !global.qbEsTrujillo(null));

const docs=[{numero:'0000000001',pagoId:'P1',fecha:'2026-10-31',cliente:'WILMER JOSE LINARES ABREU',lineas:[{k:'cartera',monto:25},{k:'intereses',monto:3},{k:'protect',monto:10,iva:1.6}]},
  {numero:'0000000002',pagoId:'P2',fecha:'2026-10-20',cliente:'ANA',lineas:[{k:'intereses',monto:2}]},
  {numero:'PAG-9',sinNumero:true,pagoId:'P3',fecha:'2026-10-25',cliente:'LUIS',lineas:[{k:'cartera',monto:40},{k:'protect',monto:5,iva:0.8}]}];
const am=Q.qbControlAmortizacion(docs, id=>({P1:'100% Banco 26',P2:'Binance 26',P3:'Binance 26'})[id]);
ok('un asiento por cobro con capital; el cobro sin capital no deja asiento', am.length===2 && am.map(a=>a.nro).join()==='AM-PAG-9,AM-0000000001');
const a1=am.find(a=>a.nro==='AM-0000000001');
ok('el ejemplo del contador: DEBE banco 25, HABER Cartera 25 a nombre del cliente, "...FACTURA N°"', a1.lineas[0].cuenta==='1102001 100% BANCO CTA. CTE Nº 68129' && a1.lineas[0].debe===25 && a1.lineas[1].cuenta==='1107004 CARTERA DE FINANCIAMIENTO PAGASI' && a1.lineas[1].haber===25 && a1.lineas[1].nombre==='WILMER JOSE LINARES ABREU' && a1.lineas[0].desc==='AMORTIZACION FINANCIAMIENTO PAGASI FACTURA 0000000001');
const filas=Q.qbControlFilas(am);
ok('la fecha va solo en la primera línea de cada asiento, dd/mm/aaaa; VAT y moneda como la plantilla', filas.length===4 && filas[0][0]==='25/10/2026' && filas[1][0]==='' && filas[2][0]==='31/10/2026' && filas.every(r=>r[7]==='No VAT (0% Ventas)' && r[10]==='USD' && r.length===11));

const movs=[{id:'MOV-ANT-1',tipoOperacion:'anticipo_concesionario',monto:1500,cuentaOrigen:'Binance 26',cuentaDestino:'Anticipos en concesionarios',fecha:'2026-10-31',concepto:'Anticipo a EMPIRE BELLO MONTE'},
  {id:'MOV-ANT-2',tipoOperacion:'anticipo_concesionario',monto:200,cuentaOrigen:'Anticipos en concesionarios',cuentaDestino:'Binance 26',fecha:'2026-10-15',concepto:'Devolución de anticipo · HAOJIN'},
  {id:'MOV-3',tipoOperacion:'compra_moto',monto:1000,cuentaOrigen:'100% Banco 26',fecha:'2026-10-10',concepto:'Egreso · moto'},
  {id:'MOV-4',tipoOperacion:'compra_moto',monto:700,cuentaOrigen:'Anticipos en concesionarios',fecha:'2026-10-11',concepto:'Egreso · moto con anticipo'},
  {id:'MOV-5',tipoOperacion:'anticipo_concesionario',monto:99,cuentaOrigen:'Binance 26',fecha:'2026-11-01'},
  {id:'MOV-6',tipoOperacion:'anticipo_concesionario',monto:50,cuentaOrigen:'Binance 26',fecha:'2026-10-02',eliminado:true},
  {id:'MOV-7',tipoOperacion:'compra_moto',monto:300,cuentaOrigen:'Inicial en concesionario',fecha:'2026-10-12'}];
const co=Q.qbControlConcesionarios(movs,'2026-10',m=>({'MOV-ANT-1':'EMPIRE BELLO MONTE','MOV-ANT-2':'HAOJIN','MOV-3':'MOTOS TORO SABANA GRANDE'})[m.id]||'', 'Anticipos en concesionarios');
ok('concesionarios: anticipos y compras pagadas desde un banco; no la compra pagada con anticipo (ya salió), ni la inicial que se quedó el concesionario, ni otro mes, ni lo eliminado', co.length===3 && co.map(a=>a.monto).join()==='1000,200,1500');
const e1=co.find(a=>a.monto===1500);
ok('anticipo: DEBE Cartera a nombre del concesionario, HABER el banco (como la plantilla)', e1.lineas[0].cuenta==='1107004 CARTERA DE FINANCIAMIENTO PAGASI' && e1.lineas[0].debe===1500 && e1.lineas[0].nombre==='EMPIRE BELLO MONTE' && e1.lineas[1].cuenta==='1104001 BINANCE' && e1.lineas[1].haber===1500 && e1.lineas[1].desc==='ABONO CARTERA DE FINANCIAMIENTO PAGASI');
const dv=co.find(a=>a.monto===200);
ok('devolución de un concesionario: al revés (DEBE banco, HABER Cartera)', dv.devolucion && dv.lineas[0].cuenta==='1104001 BINANCE' && dv.lineas[0].debe===200 && dv.lineas[1].haber===200 && dv.lineas[1].nombre==='HAOJIN');
const t=Q.qbControlTotales(am.concat(co));
ok('debe = haber; totales de capital amortizado y transferido neto; cuenta los avisos', t.debe===t.haber && t.amortizado===65 && t.aConcesionarios===2300 && t.sinNumero===1 && t.sinCuenta===0);

const sede = {nombre:'EMPIRE BELLO MONTE'};
const anticipo = {id:'ANT-1795027636407', movimientoId:'MOV-ANT-ANT-1795027636407', fecha:'2026-11-12', monto:18017, cuenta:'Binance 26', ref:'32B86A'};
const devolucion = {id:'ANT-1795027710227', fecha:'2026-11-16', monto:-15.10, metodo:'EFECTIVO'};
const reportados = Q.qbControlAnticiposReporte([{c:sede, antP:[anticipo, devolucion], credsP:[{monto:99999}]}]);
const totalReporte = Q.qbControlTotales(reportados);
ok('reporte de anticipos: conserva números del 07, omite motos y usa la Cartera confirmada para este CSV', reportados.length===2 && reportados[0].nro==='CO--1795027636407' && reportados[1].nro==='CO--1795027710227' && reportados[0].lineas[0].cuenta==='11077004 CARTERA DE FINANCIAMIENTO' && reportados[0].lineas[0].nombre===sede.nombre);
ok('reporte de anticipos: el método determina la cuenta, conserva la referencia y una devolución reduce el neto', reportados[0].lineas[1].cuenta==='1104001 BINANCE' && reportados[0].lineas[1].haber===18017 && reportados[0].lineas[1].desc.endsWith('REF. 32B86A') && reportados[1].lineas[0].cuenta.startsWith('1101001') && reportados[1].lineas[1].haber===15.10 && totalReporte.debe===totalReporte.haber && totalReporte.aConcesionarios===18001.90);
let cuentaSinMapa, anticipoRepetido;
try { Q.qbControlAnticiposReporte([{c:sede, antP:[{...anticipo, cuenta:'Otra cuenta'}]}]); } catch(e){ cuentaSinMapa = e.message; }
try { Q.qbControlAnticiposReporte([{c:sede, antP:[anticipo, anticipo]}]); } catch(e){ anticipoRepetido = e.message; }
ok('reporte de anticipos: bloquea una cuenta sin mapa o un asiento duplicado', /32B86A/.test(cuentaSinMapa) && /mismo número/.test(anticipoRepetido));

const qb=src('logic/quickbooks.js'), cc=src('logic/quickbooks-control.js'), h=src('admin.html');
ok('el 03 deja el capital en el 07 cuando se usa factura por cuota', /if\(l\.k === QB_K_CAPITAL && qbSinCapitalActivo\(\)\) return;/.test(qb) && /function qbSinCapitalActivo\(\)\{ return typeof qbCorrelativoActivo === 'function' && qbCorrelativoActivo\(\); \}/.test(qb));
ok('el control del 03/04 cuenta facturado + capital = cobrado', /más el capital \(va al 07, Control de financiamiento\) es igual a lo cobrado/.test(qb));
ok('el 07 se ve debajo del 03 y del 04, y no baja si el debe no cuadra con el haber', /typeof qbControlHtml === 'function' \? '<div style="margin-top:16px">' \+ qbControlHtml\(D\)/.test(qb) && /if\(Math\.abs\(t\.debe - t\.haber\) >= 0\.005\)\{ toast\('El debe y el haber no cuadran/.test(cc));
ok('dos archivos: uno de amortización de clientes y otro de transferencias a concesionarios (QuickBooks no mezcla clientes y proveedores)', /Amortizacion de clientes/.test(Q.QBC_ARCHIVOS.amortizacion) && /Transferencias a concesionarios/.test(Q.QBC_ARCHIVOS.concesionarios) && /qbControlDescargar\(\\'amortizacion\\'\)/.test(cc) && /qbControlDescargar\(\\'concesionarios\\'\)/.test(cc) && /var as = soloNuevo \? qbControlNuevos\(X\[cual\], ya\) : X\[cual\]/.test(cc));
ok('cada archivo cuadra por separado (debe = haber)', Q.qbControlTotales(am).debe===Q.qbControlTotales(am).haber && Q.qbControlTotales(co).debe===Q.qbControlTotales(co).haber);
ok('no calcula el reparto; solo escribe el historial de descargas en config/qb-control-AAAA-MM', !/qbPartirPago|_metoRepartir|DB\.save|\.update\(/.test(cc) && (cc.match(/\.set\(/g)||[]).length===1 && (cc.match(/DB\.guardarControlQuickbooks\(X\.periodo, datos\)/g)||[]).length===2 && /tx\.set\(ref, \{concesionarios: nuevos\}/.test(cc));
// ── 3-dic-2026: nombre del cliente en Depósitos por contabilizar; solo lo nuevo ──
(function(){
  const doc=(n,cli)=>({ numero:n, pagoId:'PAG-'+n, fecha:'2026-12-02', cliente:cli, cred:'M-1', lineas:[{k:'cartera',monto:52.6}] });
  const tru=Q.qbControlAmortizacion([doc('0000000842','JOSE RUMALDO')], ()=> 'Efectivo', ()=>true)[0];
  const ban=Q.qbControlAmortizacion([doc('0000000843','ANA')], ()=> 'Efectivo', ()=>false)[0];
  ok('Depósitos por contabilizar lleva el nombre del cliente también en el debe', /^1110002 /.test(tru.lineas[0].cuenta) && tru.lineas[0].nombre==='JOSE RUMALDO' && tru.lineas[1].nombre==='JOSE RUMALDO');
  ok('las demás cuentas de banco siguen sin nombre en el debe', !/^1110002/.test(ban.lineas[0].cuenta) && ban.lineas[0].nombre==='' && ban.lineas[1].nombre==='ANA');
  const as=[tru,ban], ya={ 'AM-0000000842': 52.6 };
  ok('solo lo nuevo: no trae lo ya descargado', Q.qbControlNuevos(as, ya).length===1 && Q.qbControlNuevos(as, ya)[0].nro==='AM-0000000843' && Q.qbControlNuevos(as, {}).length===2);
  ok('un asiento ya descargado cuyo monto cambió se avisa', Q.qbControlCambiados(as, { 'AM-0000000842': 50 }).length===1 && Q.qbControlCambiados(as, ya).length===0);
})();
ok('admin.html carga quickbooks-control.js después de quickbooks.js', (()=>{ const a=h.indexOf('logic/quickbooks.js'), b=h.indexOf('logic/quickbooks-control.js'); return a>0 && b>a; })());

// ── 4-dic-2026: máximo 1.000 líneas por archivo ──
(function(){
  const QB=require('../logic/quickbooks.js');
  const filas=[]; for(let d=1; d<=400; d++) for(let l=0; l<3; l++) filas.push(['F'+d, l]);   // 400 facturas de 3 líneas = 1.200 líneas
  const P=QB.qbPartes(filas, r=>r[0]);
  ok('más de 1.000 líneas salen en varios archivos, cada uno con máximo 1.000 contando el encabezado', P.length===2 && P.every(p=>p.length+1<=1000) && P[0].length+P[1].length===1200);
  ok('ninguna factura queda partida entre dos archivos', P[0][P[0].length-1][0]!==P[1][0][0] && P[0].length===999 && P[0].filter(r=>r[0]==='F333').length===3);
  ok('si cabe en uno, sale uno solo y completo', QB.qbPartes(filas.slice(0,999), r=>r[0]).length===1 && QB.qbPartes([], null).length===1);
  ok('sin documento (clientes, proveedores) corta en la línea 999', QB.qbPartes(filas, null)[0].length===999);
  ok('el 07 también se parte por asiento', /qbPartes\(filas, function\(r\)\{ return r\[1\]; \}\)/.test(cc));
})();

async function probarHistorial(){
  ok('números distintos por asiento, aunque Debe y Haber usen el mismo', Q.qbControlNumerosInvalidos(co).length === 0);
  ok('bloquea colisión entre dos asientos y números vacíos', Q.qbControlNumerosInvalidos([co[0], {...co[1], nro:co[0].nro.toLowerCase()}, {nro:' '}]).join(',') === co[0].nro + ',(sin número)');
  let historial = {amortizacion:{'AM-123':25}, concesionarios:{[co[0].nro]:co[0].monto}}, escritos = 0;
  const assert = require('node:assert/strict');
  const db = {
    collection(n){ assert.equal(n,'config'); return {doc(id){assert.equal(id,'qb-control-2026-10'); return id;}}; },
    async runTransaction(fn){
      return fn({
        async get(){return {exists:true,data:()=>historial};},
        set(ref,datos,opts){
          assert.equal(opts.merge,true); escritos++;
          historial = {...historial, concesionarios:{...historial.concesionarios,...datos.concesionarios}};
        }
      });
    }
  };
  const primera = await Q.qbControlReservarTransferencias(db,'2026-10',co);
  const segunda = await Q.qbControlReservarTransferencias(db,'2026-10',co);
  ok('el lote se filtra por historial del servidor y una segunda sesión no recibe el mismo lote', primera.asientos.length === 2 &&
    !primera.asientos.some(x=>x.nro===co[0].nro) && segunda.asientos.length === 0 && escritos === 1);
  ok('preserva numeración y el historial de amortización', primera.asientos[0].nro === co[1].nro && historial.amortizacion['AM-123'] === 25);
  await assert.rejects(Q.qbControlReservarTransferencias(db,'2026-10',[co[0],co[0]]), /repetidos/);
  ok('no escribe el historial si el archivo tiene colisiones', escritos === 1);
}

probarHistorial().then(function(){
  console.log(''); console.log(pass+' pruebas OK, '+fail+' fallas'); if(fail) process.exitCode=1;
}).catch(function(e){ console.error(e); process.exitCode=1; });
