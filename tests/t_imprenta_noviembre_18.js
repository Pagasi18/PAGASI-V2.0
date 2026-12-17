// Noviembre ordinario: el RIF congelado puede tener un dígito más que la cédula.
const assert = require('node:assert/strict');
const Modelo = require('../logic/imprenta-modelo-18.js');
(async () => {
  const { flujoProduccion18 } = await import('../bot/imprenta-18-emision.mjs');
  const periodo = '2026-11', revision = 1;
  const documentos = Array.from({length:202},(_,i)=>({
    id:'PAG-'+i, fechaEmision:i<19?'2026-11-01':'2026-11-02',rif:'V-12345678-9',
    lineas:[{k:'intereses',monto:100,iva:0}],exento:100,base:0,iva:0,igtf:0,total:100
  }));
  // El libro puede guardar el identificador numérico con guion sin prefijo.
  documentos[201].rif='12345678-9';
  const pendientes = documentos.slice(2);
  const ficha = {cedula:'12345678',rif:'V123456789',nombre:'Prueba',email:'prueba@example.com'};
  const modelo = (d,fechaEmision=d.fechaEmision)=>Modelo.documento({d:{...d,pagoId:d.id,fecha:d.fechaEmision,numero:'0000000001'},
    ficha,fechaEmision,lineasEnBs:true,esBs:true}).documento.DocumentoElectronico;
  const lote = {periodo,revision,operaciones:pendientes.map(x=>x.id),documentos:pendientes.map(x=>modelo(x))};
  assert.equal(lote.documentos[0].Encabezado.Comprador.NumeroIdentificacion,'123456789');
  assert.throws(()=>modelo({...pendientes[0],rif:'E-123456789'}),/identificación/);
  const cab = {estado:'precierre',revision,partes:1,numeradas:2};
  const parte = {revision,contenido:JSON.stringify({proyecto:'pagasi-v2',periodo,documentos})};
  const leer = async k=>k.endsWith('/partes/1-0')?parte:k.endsWith('/'+periodo)?{...cab}:null;
  const datos = new Map([['modo',{ambiente:'produccion'}],['ultimaEmitida',{numero:'0000001812',control:'00-00001228',fecha:'2026-11-01'}]]);
  const storage={get:async k=>datos.get(k),put:async(k,v)=>datos.set(k,v),delete:async k=>datos.delete(k),transaction:f=>f(storage)};
  let hoy='2026-12-16', ultimo=1812;
  const hka=async(ruta,d)=>{
    const r=(codigo,otros)=>({http:200,respuesta:{codigo,...otros}});
    if(ruta.endsWith('UltimoDocumento'))return r(200,{numeroDocumento:ultimo,numeroControl:'00-'+(ultimo-584)});
    if(ruta.endsWith('ConsultaNumeraciones'))return r(200,{numeraciones:[{estado:'True',tipoDocumento:'TODOS',desde:1201,hasta:4200}]});
    if(ruta.endsWith('EstadoDocumento'))return r(203,{validaciones:['Documento no encontrado en nuestra base de datos']});
    assert.equal(ruta,'/api/Emision');
    const id=d.documentoElectronico.Encabezado.IdentificacionDocumento;
    assert.equal(+id.NumeroDocumento,++ultimo);
    assert.equal(id.FechaEmision,ultimo<1830?'01/11/2026':'02/11/2026');
    return r(200,{resultado:{numeroDocumento:ultimo,numeroControl:'00-'+(ultimo-584),transaccionId:id.TransaccionId}});
  };
  const app=flujoProduccion18(storage,leer,hka,()=>hoy);
  const mala=structuredClone(lote);
  mala.documentos[0].Encabezado.Comprador.NumeroIdentificacion=ficha.cedula;
  await assert.rejects(app.revisarLote(mala),/RIF del comprador.*PAG-2/);
  mala.documentos[0]=lote.documentos[0];
  mala.documentos[199].Encabezado.Totales.TotalAPagar='1';
  await assert.rejects(app.revisarLote(mala),/totales.*PAG-201/);
  hoy='2026-12-17';
  await assert.rejects(app.revisarLote(lote),/fecha de emisión/);
  const vigente={...lote,fechaLote:'2026-11-02',documentos:pendientes.map(d=>modelo(d,'2026-11-02'))};
  assert.equal((await app.revisarLote(vigente)).validadas,200);
  await assert.rejects(app.revisarLote({...vigente,fechaLote:'2026-11-03'}),/fecha/);
  hoy='2026-12-16';
  const sec=await app.revisarLote(lote);
  assert.equal(sec.disponibles,2972);
  assert.equal(ultimo,1812);
  assert.equal(datos.size,2);
  for(const [i,operacion] of lote.operaciones.entries()){
    const req={operacion,periodo,revision,numeroEsperado:+sec.numero+i,documento:{DocumentoElectronico:lote.documentos[i]}};
    const recibo=await app.emitir(req);
    assert.equal(+recibo.numero,1813+i);
    assert.deepEqual(await app.emitir(req),recibo);
    cab.numeradas++;
  }
  assert.equal(ultimo,2012);
  console.log('OK noviembre: RIF, fechas, revisión del último documento y 200 emisiones simuladas sin duplicar');
})().catch(e=>{console.error(e);process.exitCode=1;});
