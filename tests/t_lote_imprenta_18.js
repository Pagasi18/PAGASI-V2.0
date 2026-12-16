// Lote manual de la SPA contra el flujo real del servidor. Todas las dependencias externas son simuladas.
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const fuente = archivo => fs.readFileSync(path.join(__dirname,'..','logic',archivo),'utf8');

(async function(){
  const { flujoProduccion18 } = await import('../bot/imprenta-18-emision.mjs');
  const periodo = '2026-10', revision = 2, fecha = '2026-10-31';
  const filas = Array.from({length:1226}, (_,i)=>({
    id:'PAG-'+(585+i),pagoIds:['PAG-'+(585+i)],cred:'C-1',fechaEmision:fecha,fechaCobro:'2026-10-01',
    rif:'V-12345678',tasa:859,precisionFuente:true,exento:10,base:0,iva:0,igtf:0,total:10,
    lineas:[{k:'intereses',monto:10,iva:0}],numero:'',control:''
  }));
  const snapshot = {proyecto:'pagasi-v2',periodo,criterio:'excel-declarado',documentos:filas,
    fuenteDeclarada:{sha256Datos:'7b6db484fbed548c8dfc2be8a8489afb2d71f05ab6bc41de6d1402fb3980c676'}};
  const parte = {revision,contenido:JSON.stringify(snapshot)};
  let ahora = Date.parse('2026-12-15T20:00:00Z');
  const reloj = Date.now;
  Date.now = ()=>ahora;
  try{
    async function probar(caso,inicio=665){
      const fechaNueva=caso==='fechaLote'||caso==='fechaManipulada';
      const fechaHoy=fechaNueva||caso==='fechaVencida'?'2026-12-16':'2026-12-15';
      ahora=Date.parse(fechaHoy+'T20:00:00Z');
      const cab = {estado:'precierre',revision,partes:1,numeradas:inicio-585};
      const vistas = structuredClone(filas);
      const recibos = new Map();
      function vincular(n){
        const fila = vistas[n-585];
        fila.numero=String(n).padStart(10,'0');
        fila.control='00-'+String(n-584).padStart(8,'0');
        recibos.set('numeracionVentas18/'+fila.numero,{control:fila.control});
      }
      for(let i=585;i<inicio;i++) vincular(i);
      const numero=String(inicio).padStart(10,'0'), operacion='PAG-'+inicio;
      const intento={operacion,numero,transaccion:'PAG'+inicio,fecha,clave:periodo+'/'+operacion,periodo,revision};
      const datos = new Map([['modo',{ambiente:'produccion',inicial:'585'}],['pendiente',intento],
        ['ultimaEmitida',{numero:String(inicio-1).padStart(10,'0'),fecha}]]);
      const storage={get:async k=>datos.get(k),put:async(k,v)=>datos.set(k,v),delete:async k=>datos.delete(k),transaction:f=>f(storage)};
      const leer=async k=>k.endsWith('/partes/2-0')?parte:k==='precierresVentas18/'+periodo?{...cab}:recibos.get(k);
      const envios=[],esperas=[],preguntas=[],enlaces=[],destinos=[];
      const ficha = Object.freeze({cedula:'12345678',nombre:'Prueba',email:caso==='lote'?'cliente.@ejemplo.com':'cliente+1@ejemplo.com'});
      let ultimo=inicio-1, lecturas667=0, ultimos=0;
      const pausas=[];
      const hka=async(ruta,d)=>{
        const res=(codigo,otros={})=>({http:200,respuesta:{codigo,...otros}});
        if(ruta.endsWith('UltimoDocumento')){
          ultimos++;
          if(caso==='intermitente' && ultimo>=inicio) return {http:200,respuesta:null};
          return res(200,{numeroDocumento:ultimo});
        }
        if(ruta.endsWith('ConsultaNumeraciones') && caso==='intermitente' && ultimo===666 && lecturas667===2)
          return {http:429,respuesta:null};
        if(ruta.endsWith('ConsultaNumeraciones'))return res(200,{numeraciones:[{estado:'True',tipoDocumento:'TODOS',serie:'NO APLICA',desde:1,hasta:1200}]});
        if(ruta.endsWith('EstadoDocumento')){
          if(Number(d.numeroDocumento)===667 && ultimo===666){
            lecturas667++;
            if(caso==='intermitente' && lecturas667===1 || caso==='sinLectura')return {http:200,respuesta:null};
            if(caso==='desfase')return res(200,{estado:{numeroDocumento:667,numeroControl:'00-83',transaccionId:'OTRA'}});
          }
          if(caso==='incierto')return res(203,{mensaje:'Consulta no procesada'});
          if(caso==='ajena'||caso==='emitida')return res(200,{estado:{numeroDocumento:inicio,numeroControl:'00-81',transaccionId:caso==='ajena'?'OTRA':intento.transaccion}});
          return res(203,{validaciones:['Documento no encontrado en nuestra base de datos']});
        }
        assert.equal(ruta,'/api/Emision');
        const id=d.documentoElectronico.Encabezado.IdentificacionDocumento;
        const n=Number(id.NumeroDocumento);
        assert.equal(n,ultimo+1);
        assert.equal(id.TransaccionId,'PAG'+n);
        assert.equal(id.FechaEmision,fechaNueva?'01/11/2026':'31/10/2026');
        envios.push(n);
        destinos.push(d.documentoElectronico.Encabezado.Comprador.Correo[0]);
        if(caso==='correoHka' && n===inicio && envios.length===1)
          return res(203,{validaciones:['El campo no contiene algún correo válido']});
        if(caso==='mixto')return res(203,{validaciones:['Correo inválido','Otro error fiscal']});
        if(caso==='duplicado')return res(201);
        if(caso==='rechazo')return res(400,{validaciones:['Dato obligatorio']});
        if(caso==='lote' && envios.length<4)return res(envios.length===2?500:204);
        ultimo=n;
        return res(200,{resultado:{numeroDocumento:n,numeroControl:'00-'+(n-584),transaccionId:id.TransaccionId}});
      };
      const app=flujoProduccion18(storage,leer,hka,()=>fechaHoy,async ms=>pausas.push(ms));
      let cantidad=['lote','intermitente','sinLectura','desfase','fechaLote'].includes(caso)?200:caso==='correoHka'?2:1, estado={dataset:{periodo}}, secuencia;
      const contexto={console,Date:class extends Date{constructor(...a){super(...(a.length?a:[ahora]));}},
        document:{getElementById:id=>id==='imp18-salida'?estado:id==='imp18-fecha-lote'&&fechaNueva?{value:'2026-11-01'}:null,body:{appendChild(){}},createElement:()=>({
          style:{},campo:{},querySelector(k){return k==='input'?this.campo:{};},remove(){},
          showModal(){preguntas.push(this.innerHTML);if(this.campo.type==='number')this.campo.value=String(cantidad);
            this.returnValue=caso==='cancelar'&&preguntas.length===2?'':'aceptar';this.onclose();}
        })},isAdminUser:()=>true,_lbFechaVE:x=>x,CV18UI:{periodoActual:()=>periodo,panel:()=>''},CV18:{leer(){}},
        DB:{getPrecierreVentas18:async()=>({cabecera:{...cab},datos:{...snapshot,documentos:vistas}}),
          getFuenteVentas18:async()=>({filas:[]}),vincularFacturaVentas18:async(p,id,n,c,guardado,fechaConfirmada)=>{
            assert.equal(Number(n),585+cab.numeradas);assert.equal(id,'PAG-'+Number(n));assert.ok(c);
            assert.equal(fechaConfirmada,fechaNueva?'2026-11-01':fecha);
            assert.equal(vistas[0].fechaEmision,fecha);
            enlaces.push(Number(n));vincular(Number(n));cab.numeradas++;
          }},
        S:{pagos:filas.map(x=>({id:x.id,metodo:'Banco',moneda:'Bs'})),creds:[{id:'C-1',cli:'Prueba'}]},
        _qbIndiceClientes:()=>({}),_qbClienteDe:()=>({ficha}),
        firebase:{auth:()=>({currentUser:{getIdToken:async()=>'simulado'}})},
        setTimeout:(f,ms)=>{esperas.push(ms);ahora+=ms;f();},
        fetch:async(url,op)=>{
          assert.ok(url.includes('pagasi18-imprenta.'));
          const {accion,datos}=JSON.parse(op.body);
          if(caso==='fechaManipulada' && accion==='emitir')datos.fechaLote='2026-12-17';
          if(caso==='anterior' && accion!=='modo'){
            const doc=accion==='emitir'?datos.documento.DocumentoElectronico:datos.documentos[0];
            doc.Encabezado.Comprador.Correo=['cliente.@ejemplo.com'];
          }
          try{
            const respuesta=accion==='modo'?{ambiente:'produccion'}:accion==='revisarOctubre'?
              (secuencia=await app.revisarOctubre(datos)):await app.emitir(datos);
            return {ok:true,json:async()=>({ok:true,respuesta})};
          }catch(e){return {ok:false,status:409,json:async()=>({ok:false,error:e.message,reintentar:e.reintentar})};}
        }};
      vm.createContext(contexto);
      for(const file of ['ventas18-declarado.js','imprenta-modelo-18.js','imprenta-ensayo-18.js']) vm.runInContext(fuente(file),contexto);
      const ui=contexto.EnsayoImprenta18;
      ui.renderizar();
      await new Promise(resolve=>setImmediate(resolve));
      await ui.prepararLote(caso==='sinId'?'una':'lote');
      return {envios,esperas,pausas,ultimos,enlaces,secuencia,preguntas,destinos,mensaje:estado.textContent};
    }
    const lote=await probar('lote');
    assert.equal(lote.enlaces.length,200,lote.mensaje);
    assert.equal(lote.secuencia.disponibles,1120);
    assert.equal(lote.secuencia.recuperar,true);
    assert.deepEqual(lote.esperas,[30000,60000,120000]);
    assert.deepEqual(lote.enlaces,Array.from({length:200},(_,i)=>665+i));
    assert.equal(lote.preguntas.length,2);
    assert.match(lote.preguntas[1],/665 a la 864/);
    assert.ok(lote.destinos.every(x=>x==='pagos@pagasi.io'));
    assert.equal(lote.secuencia.primeraConRespaldo,true);
    const intermitente=await probar('intermitente');
    assert.deepEqual(intermitente.envios,lote.enlaces);
    assert.deepEqual(intermitente.enlaces,lote.enlaces);
    assert.equal(intermitente.ultimos,2);
    assert.deepEqual(intermitente.esperas,[30000,60000]);
    assert.deepEqual(intermitente.pausas,[]);
    const sinLectura=await probar('sinLectura');
    assert.deepEqual(sinLectura.envios,[665,666]);
    assert.deepEqual(sinLectura.esperas,[30000,60000,120000]);
    assert.match(sinLectura.mensaje,/no confirmó que la factura 0000000667 esté disponible/);
    const desfase=await probar('desfase');
    assert.deepEqual(desfase.envios,[665,666]);
    assert.deepEqual(desfase.pausas,[]);
    assert.deepEqual(desfase.esperas,[]);
    assert.match(desfase.mensaje,/ya existe en HKA/);
    const fechaLote=await probar('fechaLote',1479);
    assert.deepEqual(fechaLote.enlaces,Array.from({length:200},(_,i)=>1479+i),fechaLote.mensaje);
    assert.deepEqual(fechaLote.envios,fechaLote.enlaces);
    assert.match(fechaLote.preguntas[1],/2026-11-01/);
    assert.equal(fechaLote.secuencia.disponibles,306);
    const fechaVencida=await probar('fechaVencida',1479);
    assert.deepEqual(fechaVencida.envios,[]);
    assert.match(fechaVencida.mensaje,/Venció la fecha guardada/);
    const fechaManipulada=await probar('fechaManipulada',1479);
    assert.deepEqual(fechaManipulada.envios,[]);
    assert.match(fechaManipulada.mensaje,/fecha elegida para el lote debe estar entre/);
    console.log('OK reanuda un precierre parcial con fecha elegida; el servidor rechaza fechas fuera de rango');
    console.log('OK 665 a 864 sin consultar UltimoDocumento tras el primer recibo; pausa ante incertidumbre o número ocupado');
    assert.deepEqual((await probar('anterior')).destinos,['pagos@pagasi.io']);
    const sinId=await probar('sinId');
    assert.deepEqual(sinId.enlaces,[665]);
    assert.deepEqual(sinId.destinos,['cliente+1@ejemplo.com']);
    const recuperado=await probar('correoHka');
    assert.deepEqual(recuperado.destinos,['cliente+1@ejemplo.com','pagos@pagasi.io','cliente+1@ejemplo.com']);
    assert.deepEqual(recuperado.enlaces,[665,666]);
    assert.deepEqual((await probar('mixto')).envios,[665]);
    const {correoValido}=require('../logic/imprenta-modelo-18.js');
    for(const x of ['a.@ejemplo.com','.a@ejemplo.com','a..b@ejemplo.com','a@-b.com','a@b..com','a@b.c','a@b.com,otro@b.com','a@b.com.','a @b.com'])
      assert.equal(correoValido(x),false,x);
    console.log('OK correo con punto final, respaldo, pestaña anterior, rechazo específico de correo y siguiente sin ID');
    const limite=await probar('normal',1201);
    assert.deepEqual(limite.enlaces,[1201],limite.mensaje);
    assert.equal(limite.secuencia.disponibles,584);
    const agotado=await probar('normal',1785);
    assert.deepEqual(agotado.envios,[]);
    assert.match(agotado.mensaje,/rango activo/);
    for(const caso of ['incierto','ajena','cancelar','emitida','duplicado','rechazo']){
      const r=await probar(caso);
      assert.equal(r.envios.length,['duplicado','rechazo'].includes(caso)?1:0,caso+': '+r.mensaje);
      assert.deepEqual(r.enlaces,caso==='emitida'?[665]:[],caso+': '+r.mensaje);
      if(caso==='rechazo')assert.match(r.mensaje,/Dato obligatorio/);
    }
    console.log('OK lote de 200 desde 665, reintentos, controles, recuperación, duplicado, rechazo, identidad, cancelación y cupo');
  }finally{Date.now=reloj;}
})().catch(e=>{console.error(e);process.exitCode=1;});
