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
  const vacia = {http:200,respuesta:{codigo:'203',mensaje:'Consulta no procesada',validaciones:['Empresa no ha emitido un documento con la información proporcionada']}};
  const ausente = {http:200,respuesta:{codigo:'203',validaciones:['Documento no encontrado en nuestra base de datos']}};
  assert.equal(siguienteFiscal(vacia,rango,585),'0000000585');
  assert.throws(()=>siguienteFiscal(vacia,rango,1), /correlativo/);
  assert.throws(()=>siguienteFiscal(ausente,rango,585), /correlativo/);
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
  let envios=0, ultimo=584, confirmar=true, estadoHka=ausente;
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
  const octubre = {...fila, id:'PAG-OCT',fechaEmision:'2026-10-31',precisionFuente:true,iva:8.001,
    total:158.009,base:50.004,exento:100.004,
    lineas:[{k:'intereses',monto:100.004,iva:0},{k:'protect',monto:50.004,iva:8.001}]};
  docs['precierresVentas18/2026-10'] = {estado:'precierre',revision:2,partes:1,numeradas:0};
  docs['precierresVentas18/2026-10/partes/2-0'] = {revision:2,contenido:JSON.stringify({
    proyecto:'pagasi-v2',periodo:'2026-10',criterio:'excel-declarado',documentos:[octubre],
    fuenteDeclarada:{sha256Datos:'7b6db484fbed548c8dfc2be8a8489afb2d71f05ab6bc41de6d1402fb3980c676'}})};
  const facturaOct = solicitud('PAG-OCT','2026-10-31').documento.DocumentoElectronico;
  const ficha = {cedula:'12345678',rif:'V-12345678-9',email:'prueba@example.invalid'};
  const conFicha = rif => ctx.ModeloFiscalImprenta18.documento({
    d:{...octubre,rif,pagoId:octubre.id,fecha:octubre.fechaEmision},ficha,esBs:true,lineasEnBs:true
  }).documento.DocumentoElectronico.Encabezado.Comprador;
  assert.equal(conFicha('V-123456789').NumeroIdentificacion,'123456789');
  assert.equal(conFicha('V-12345678').NumeroIdentificacion,'12345678');
  assert.throws(()=>conFicha('V-99887766'),/identificación fiscal/);
  assert.equal(ficha.cedula,'12345678');
  const {fiscalValido} = await import('../bot/imprenta-18-emision.mjs');
  const declarado = require('../logic/ventas18-declarado.js').fiscal(octubre);
  for(const rif of ['V-12345678','12.345.678','1234567-8'])
    assert.equal(fiscalValido(facturaOct,{...declarado,rif},'2026-12-15'),true);
  for(const rif of ['E-12345678','12345679','V-012345678','V12345678x'])
    assert.equal(fiscalValido(facturaOct,{...declarado,rif},'2026-12-15'),false);
  const lote = {periodo:'2026-10',revision:2,documentos:[facturaOct]};
  assert.equal((await app.revisarOctubre(lote)).numero,'0000000585');
  assert.equal(db.size,0);
  estadoHka={http:200,respuesta:{codigo:200,estado:{numeroControl:'00-1'}}};
  await assert.rejects(app.revisarOctubre(lote),/emisión previa/);
  estadoHka=ausente;
  facturaOct.Encabezado.Totales.TotalAPagar='158.01';
  await assert.rejects(app.revisarOctubre(lote),/operación/);
  assert.equal(envios,0);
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
