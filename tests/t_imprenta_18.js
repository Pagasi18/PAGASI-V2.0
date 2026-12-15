const assert = require('node:assert/strict');

(async () => {
  const { consultar } = await import('../bot/imprenta-18.mjs');
  const env = { HKA18_DEMO_USUARIO: 'demo-18', HKA18_DEMO_CLAVE: 'demo', HKA18_PROD_USUARIO: 'prod-18', HKA18_PROD_CLAVE: 'prod' };
  const token = proyecto => 'x.' + Buffer.from(JSON.stringify({ aud: proyecto, iss: 'https://securetoken.google.com/' + proyecto, sub: 'admin18' })).toString('base64url') + '.x';
  const pedido = (accion, ambiente, proyecto = 'pagasi-v2') => new Request('https://worker.example/imprenta', { method: 'POST',
    headers: { Origin: 'https://18.pagasi.io', Authorization: 'Bearer ' + token(proyecto) },
    body: JSON.stringify({ accion, ambiente, datos: { documento: { DocumentoElectronico: { Encabezado: {}, DetallesItems: [] } } } }) });
  const llamadas = [];
  const red = async (url, options) => {
    llamadas.push({ url, body: options.body && JSON.parse(options.body) });
    if(url.includes('firestore.googleapis.com')) return Response.json({ fields: { rol: { stringValue: 'Administrador' } } });
    if(url.endsWith('/api/Autenticacion')) return Response.json({ token: 'simulado' });
    return Response.json({ codigo: 200 });
  };
  assert.equal((await consultar(pedido('probar', 'demo', 'pagasi26-65ced'), env, red)).status, 403);
  assert.equal(llamadas.length, 0);
  assert.equal((await consultar(pedido('emitir', 'produccion'), env, red)).status, 503);
  assert.equal(llamadas.length, 1);
  const p = await consultar(pedido('probarProduccion', 'demo'), env, red);
  assert.equal((await p.json()).ok, true);
  assert.ok(llamadas.some(x => x.body?.usuario === 'prod-18'));
  assert.ok(llamadas.some(x => x.url.endsWith('/api/ConsultaNumeraciones')));
  assert.ok(llamadas.every(x => !x.url.endsWith('/api/Emision')));
  const d = await consultar(pedido('emitir', 'demo'), env, red);
  assert.equal((await d.json()).ambiente, 'DEMO');
  assert.ok(llamadas.some(x => x.body?.usuario === 'demo-18'));
  assert.equal(llamadas.at(-1).url, 'https://demoemisionv2.thefactoryhka.com.ve/api/Emision');
  const { flujoProduccion18, siguienteFiscal } = await import('../bot/imprenta-18-emision.mjs');
  const rango = { respuesta:{codigo:'200',numeraciones:[{ estado:'True',desde:'585',hasta:'1800',tipoDocumento:'TODOS',serie:'NO APLICA' }]} };
  const sinPrevias = { respuesta:{codigo:'203',mensaje:'No existen documentos registrados'} };
  assert.equal(siguienteFiscal(sinPrevias,rango,585),'0000000585');
  assert.equal(siguienteFiscal({respuesta:{codigo:200,numeroDocumento:585}},rango),'0000000586');
  assert.throws(() => siguienteFiscal(sinPrevias,rango,''), /correlativo/);
  assert.throws(() => siguienteFiscal({respuesta:{codigo:203,mensaje:'Error de consulta'}},rango,585), /correlativo/);

  const db = new Map();
  const storage = {
    get:async k=>db.get(k),put:async(k,v)=>db.set(k,v),delete:async k=>db.delete(k),
    transaction:fn=>fn(storage)
  };
  const fila = { id:'PAG-A', fechaEmision:'2026-12-15', rif:'V-12345678', numero:'',control:'',
    lineas:[{k:'intereses',monto:100,iva:0},{k:'protect',monto:50,iva:8}], exento:100,base:50,iva:8,igtf:0,total:158 };
  const filas = [fila,{...fila,id:'PAG-B'},{...fila,id:'PAG-C'}];
  const docs = { 'precierresVentas18/2026-12':{estado:'precierre',revision:1,partes:1},
    'precierresVentas18/2026-12/partes/1-0':{revision:1,contenido:JSON.stringify({proyecto:'pagasi-v2',periodo:'2026-12',documentos:filas})} };
  let envios=0, ultimo=584, confirmar=true, estadoHka={};
  const hka = async (ruta,datos) => {
    if(ruta==='/api/UltimoDocumento') return ultimo===584 ? sinPrevias : {respuesta:{codigo:200,numeroDocumento:ultimo}};
    if(ruta==='/api/ConsultaNumeraciones') return rango;
    if(ruta==='/api/EstadoDocumento') return estadoHka;
    envios++;
    const id=datos.documentoElectronico.Encabezado.IdentificacionDocumento;
    ultimo=Number(id.NumeroDocumento);
    return confirmar ? {respuesta:{codigo:200,resultado:{numeroControl:'00-'+ultimo,numeroDocumento:ultimo,transaccionId:id.TransaccionId}}} : {respuesta:{codigo:204}};
  };
  const fs = require('node:fs'), vm = require('node:vm');
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../logic/imprenta-modelo-18.js'),'utf8'),ctx);
  const solicitud = (id,fecha='2026-12-15') => {
    const documento=ctx.ModeloFiscalImprenta18.documento({
      d:{...fila,pagoId:id,numero:'0000000001',fecha:'2026-12-14'},ficha:{nombre:'Cliente ficticio',cedula:'V-12345678',email:'prueba@example.invalid'},
      pago:{metodo:'Efectivo'},fechaEmision:fecha,lineasEnBs:true,esBs:true
    });
    assert.equal(documento.avisos.length,0);
    return {operacion:id,periodo:'2026-12',revision:1,documento:documento.documento};
  };
  const app = flujoProduccion18(storage, async ruta=>docs[ruta], hka, ()=> '2026-12-15');
  await assert.rejects(app.emitir(solicitud('PAG-A')),/Primero pasa/);
  db.set('modo',{ambiente:'produccion',inicial:'585'});
  await assert.rejects(app.emitir(solicitud('PAG-A','2026-12-16')),/fecha de emisión/);
  const modificado = solicitud('PAG-A');
  modificado.documento.DocumentoElectronico.Encabezado.Totales.TotalAPagar='159.00';
  await assert.rejects(app.emitir(modificado),/importes/);
  assert.equal(envios,0);
  const f = await app.emitir(solicitud('PAG-A'));
  assert.equal(f.numero,'0000000585');
  assert.equal(f.control,'00-585');
  assert.equal((await app.emitir(solicitud('PAG-A'))).numero,f.numero);
  assert.equal(envios,1);
  confirmar=false;
  await assert.rejects(app.emitir(solicitud('PAG-B')),/no confirmó la factura 0000000586/);
  await assert.rejects(app.emitir(solicitud('PAG-C')),/pendiente de confirmar/);
  await assert.rejects(app.emitir(solicitud('PAG-B')),/no confirmó/);
  estadoHka={respuesta:{codigo:'200',estado:{numeroControl:'00-586',numeroDocumento:586,transaccionId:'PAGB'}}};
  assert.equal((await app.emitir(solicitud('PAG-B'))).numero,'0000000586');
  assert.equal(envios,2);
  console.log('OK   producción valida el precierre, toma el correlativo de HKA y concilia sin repetir el envío');
  console.log('OK   PAGASI 18 consulta producción y ensaya en demo con ambientes y cuentas separados');
})().catch(error => { console.error(error); process.exitCode = 1; });
