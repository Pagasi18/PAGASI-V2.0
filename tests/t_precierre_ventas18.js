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
['logic/quickbooks.js','logic/tasas.js','logic/imprenta-modelo-18.js','logic/imprenta-ensayo-18.js','logic/ventas18-declarado.js','logic/cierre-ventas18.js'].forEach(run);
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

// Octubre declarado: tasas y componentes originales, sin dividir otra vez el
// Protect entre 1,16 ni sustituir las tasas por las de la emisión futura.
const fuente = {version:1,proyecto:'pagasi-v2',periodo:'2026-10',criterio:'excel-declarado',archivo:'Original.xlsx',hoja:'Reporte',
  aprobadoPor:'Contador',aprobadoEl:'2026-12-10',sha256Archivo:'prueba',
  columnas:['fecha','id','cred','cliente','cuenta','monto','capitalUSD','tasa','capitalBs','interesBs','protectBs','otrosBs','ivaBs'],
  filas:[['2026-10-01','P1','CRED-1','Cliente','Banco','50','20','100','2000','2.333','1.025','1.222','.164'],
    ['2026-10-03','P2','CRED-1','Cliente','Banco','50','20','200','4000','2.333','1.025','1.222','.164']],
  grupos:[['P1',['P1']],['P2',['P2']]],excluidos:[],totalesDeclarados:{base:'2.05',iva:'.33',exento:'7.11',total:'9.49'}};
const de=g.Ventas18Declarado.preparar(fuente,{hoy:'2026-12-10'});
assert.equal(de.totales.base,2.05);assert.equal(de.totales.iva,.33);assert.equal(de.documentos[0].base,1.025);
assert.equal(de.documentos[0].tasa,100);assert.equal(de.documentos[1].tasa,200);
assert.equal(de.fuenteDeclarada.diferenciaRedondeoIVA,.01);
assert.equal(JSON.stringify(g.Ventas18Declarado.preparar(fuente,{hoy:'2027-01-10'}).totales),JSON.stringify(de.totales));
console.log('OK   octubre conserva el Excel declarado, su precisión y tasas aunque cambie la fecha de emisión');
const reprogramado = cv.reprogramarOctubre(de,'2026-12-15');
assert(reprogramado.documentos.every(d=>d.fechaEmision==='2026-10-31'));
assert.equal(JSON.stringify({...reprogramado,documentos:reprogramado.documentos.map((d,i)=>({...d,fechaEmision:de.documentos[i].fechaEmision}))}), JSON.stringify(de));
assert.throws(()=>cv.reprogramarOctubre(de,'2026-12-16'),/fuera del período/);
assert.throws(()=>cv.reprogramarOctubre({...de,documentos:[{...de.documentos[0],control:'00-123'}]},'2026-12-15'),/vinculadas/);
console.log('OK   solo actualiza la fecha en el precierre de octubre y conserva la revisión original');
const bq=cv.filasQuickbooks(de),lb=cv.filasLibro(de);
assert.equal(Math.round(bq.filter(r=>r[6]==='IVA DEBITO FISCAL').reduce((s,r)=>s+r[9],0)*100),33);
assert.equal(Math.round(lb.reduce((s,r)=>s+r.iva,0)*100),33);
assert.equal(lb[0].fechaDoc,'2026-10-01');assert.equal(lb[0].quincena,1);
assert(de.documentos.every(d=>d.igtfNoInformado&&d.igtf===0));
console.log('OK   libro y plantilla QuickBooks conservan el IVA original completo y el período declarado');
const dup=JSON.parse(JSON.stringify(fuente));dup.grupos.push(['P1',['P1']]);assert.throws(()=>g.Ventas18Declarado.preparar(dup,{hoy:'2026-12-10'}),/repetido/);
assert.throws(()=>g.Ventas18Declarado.preparar(fuente,{hoy:'2026-12-10',excluidos:['P1']}),/repetido/);
const incompleta=JSON.parse(JSON.stringify(fuente));incompleta.grupos.pop();incompleta.excluidos=['P2'];assert.throws(()=>g.Ventas18Declarado.preparar(incompleta,{hoy:'2026-12-10'}),/omitir base ni IVA/);
console.log('OK   no duplica cobros entre meses ni omite IVA o base del Excel');
if(process.env.PAGASI_FUENTE_OCTUBRE){
  const real=JSON.parse(fs.readFileSync(process.env.PAGASI_FUENTE_OCTUBRE,'utf8'));
  const salida=g.Ventas18Declarado.preparar(real,{hoy:'2026-12-10'}),filasQB=cv.filasQuickbooks(salida);
  assert.equal(salida.totales.base,Number(real.totalesDeclarados.base));assert.equal(salida.totales.iva,Number(real.totalesDeclarados.iva));
  const incluidos=real.grupos.flatMap(g=>g[1]);
  assert.equal(salida.documentos.length,real.grupos.length);assert.equal(salida.documentos.reduce((s,d)=>s+d.pagoIds.length,0),incluidos.length);
  assert.equal(new Set(salida.documentos.flatMap(d=>d.pagoIds)).size,incluidos.length);
  assert.equal(Math.round(filasQB.filter(r=>r[6]==='IVA DEBITO FISCAL').reduce((s,r)=>s+r[9],0)*100),Math.round(Number(real.totalesDeclarados.iva)*100));
  assert.equal(Math.round(filasQB.reduce((s,r)=>s+r[9],0)*100),Math.round(salida.totales.total*100));
  console.log('OK   Excel real: cobros, documentos, base e IVA coinciden con la fuente aprobada, también en QuickBooks');
}
