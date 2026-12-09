// Precierre real: agrupación entre meses, exclusión del talonario, tasa de EMISIÓN,
// misma base para ambos reportes, y ningún efecto en pagos o en PAGASI 26.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const raiz = path.join(__dirname,'..'), src = f => fs.readFileSync(path.join(raiz,f),'utf8');
const g = {console,Math,JSON,Date,String,Number,Object,Array,Map,Set,Intl,Promise,parseFloat,parseInt,isNaN,isFinite,
  S:{currentUser:{uid:'admin'}},PLAN:{factor:2,plazo:12},FIREBASE_CONFIG:{projectId:'pagasi-v2'},
  _marcaEmpresa:()=>({marca:'18'}),fmt:String};
g.window = g; vm.createContext(g);
const run = f => vm.runInContext(src(f),g,{filename:f});
['logic/categorias-egreso.js','logic/exportar.js','logic/libros-iva.js'].forEach(run);
const pro = src('logic/contratos-protect.js'); vm.runInContext(pro.slice(0,pro.indexOf('function _protectDatos')),g);
['logic/metodologia.js','logic/credito-ledger.js'].forEach(run);
const rep = src('logic/reportes.js'); vm.runInContext(rep.slice(rep.indexOf('var _DF_SERVICIOS_HASTA'),rep.indexOf('// motos y total son los que ya usa el dashboard')),g);
['logic/quickbooks.js','logic/tasas.js','logic/imprenta-modelo-18.js','logic/imprenta-ensayo-18.js','logic/cierre-ventas18.js'].forEach(run);
const c = {id:'CRED-100',cli:'CLIENTE PRUEBA',clienteId:1,fecha:'2026-09-01',estado:'activo',precio:1000,ini:400,cuotaQ:50,totalCuotas:24,total:1200};
const p = (id,fecha,monto,extra) => Object.assign({id,fecha,monto,cred:c.id,estado:'confirmado',metodo:'Binance'},extra);
const datos = {creds:[c],clientes:[{id:1,nombre:c.cli,cedula:'V-12345678'}],facturas:[],pagos:[
  p('sept','2026-09-30',20),p('oct','2026-10-02',30),p('abono','2026-10-30',20),p('completa','2026-11-01',30),
  p('pendiente','2026-10-30',7,{estado:'pendiente'}),p('borrado','2026-10-30',50,{eliminado:true})]};
const antes = JSON.stringify(datos), tasas = {'2026-10-26':{usd:100,eur:120},'2026-10-30':{usd:110,eur:130},'2026-11-02':{usd:115,eur:135}};
const cv = g.CV18, octubre = cv.calcular(datos,'2026-10','2026-12-09',tasas,[],[]);
assert.equal(octubre.errores.length,0);
assert.equal(octubre.documentos.length,2);
assert.equal(octubre.documentos[0].fechaEmision,'2026-10-25');
assert.equal(octubre.documentos[0].tasa,100);
assert.deepEqual(Array.from(octubre.documentos.flatMap(d=>d.pagoIds)),['oct','abono']);
console.log('OK   octubre recupera el abono completado en noviembre y excluye septiembre, eliminados y pendientes');
const noviembre = cv.calcular(datos,'2026-11','2026-12-09',tasas,[],octubre.documentos.flatMap(d=>d.pagoIds));
assert.deepEqual(Array.from(noviembre.documentos.flatMap(d=>d.pagoIds)),['completa']);
assert(!noviembre.documentos.flatMap(d=>d.pagoIds).some(id=>octubre.documentos.some(d=>d.pagoIds.includes(id))));
console.log('OK   octubre y noviembre no comparten IDs de cobro');
const bs = JSON.parse(JSON.stringify(datos)); bs.pagos[1].moneda = 'BS'; bs.pagos[1].montoBs = 123; bs.pagos[1].tasaBs = 999;
const enBs = cv.calcular(bs,'2026-10','2026-12-09',tasas,[],[]);
assert.equal(enBs.documentos[0].tasa,120); assert.equal(enBs.documentos[0].tasaFecha,'2026-10-26');
assert.equal(enBs.documentos[0].tasaMoneda,'eur');
console.log('OK   usa la tasa de emisión y conserva la moneda de referencia del flujo; ignora la tasa antigua guardada en el cobro');
const sinTasa = cv.calcular(datos,'2026-10','2026-12-09',{},[],[]);
assert.equal(sinTasa.documentos.length,0); assert.equal(sinTasa.errores.length,2);
console.log('OK   una tasa ausente no se convierte en cero ni se incluye silenciosamente en los totales');
const aproximada = cv.calcular(datos,'2026-10','2026-12-09',{'2026-10-24':{usd:100}},[],[]);
assert(aproximada.errores.length > 0);
console.log('OK   una tasa aproximada bloquea la preparación del precierre');
const filas = cv.filasLibro(octubre), qb = cv.filasQuickbooks(octubre);
assert.equal(new Set(qb.map(r=>r[0])).size,filas.length);
assert.equal(Math.round(qb.reduce((s,r)=>s+r[9],0)*100),Math.round(octubre.totales.total*100));
assert.equal(Math.round(filas.reduce((s,f)=>s+f.total+(f.igtf || 0),0)*100),Math.round(octubre.totales.total*100));
assert(qb.filter(r=>r[12]).every(r=>r[12]==='VES'));
assert(qb.every(r=>!String(r[5]).includes('CARTERA DE FINANCIAMIENTO')));
console.log('OK   libro y QuickBooks tienen los mismos documentos e importes en Bs, sin capital en las facturas');
assert(octubre.documentos.every(d=>d.lineas.every(l=>l.k!=='servicios')));
assert.equal(JSON.stringify(datos),antes);
assert(cv.activo('2026-10')); assert(!cv.activo('2026-09'));
g._marcaEmpresa = ()=>({marca:'26'}); assert(!cv.activo('2026-10'));
console.log('OK   clasificación de intereses sin IVA, fuente intacta y PAGASI 26 sin cambios');
const fuenteGuardada = JSON.stringify(octubre);
datos.pagos[1].monto = 99; g.S.pagos = datos.pagos;
assert(cv.cambios(octubre)); assert.equal(JSON.stringify(octubre),fuenteGuardada);
console.log('OK   un cambio posterior se detecta sin recalcular el precierre guardado');
octubre.documentos[0].numero = '0000000585'; octubre.documentos[0].control = '00-585';
assert.equal(cv.filasLibro(octubre)[0].factura,'0000000585'); assert.equal(cv.filasQuickbooks(octubre)[0][0],'0000000585');
console.log('OK   al vincular el número aparece en ambos reportes sin cambiar montos');
// Datos con Protect: la base y el IVA del libro coinciden con las líneas exactas
// del documento HKA, incluso con bolívares que producen redondeo.
const nuevo = Object.assign({},c,{id:'CRED-600',fecha:'2026-09-23',precio:1350,ini:750,cuotaQ:53,total:1272});
const conIva = {creds:[nuevo],clientes:datos.clientes,facturas:[],pagos:[Object.assign(p('protect','2026-10-30',53),{cred:nuevo.id})]};
const f = cv.calcular(conIva,'2026-10','2026-12-09',tasas,[],[]);
assert(f.totales.iva > 0); assert.equal(f.totales.iva,Math.round(f.totales.base*0.16*100)/100);
assert.equal(Math.round(f.documentos[0].lineas.reduce((s,l)=>s+l.monto+l.iva,0)*100),Math.round(f.totales.total*100));
console.log('OK   Protect e IVA al centavo coinciden entre modelo fiscal, libro y QuickBooks');
