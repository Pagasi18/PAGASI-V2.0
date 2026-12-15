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
      const envios=[],esperas=[],preguntas=[],enlaces=[];
      let ultimo=inicio-1;
      const hka=async(ruta,d)=>{
        const res=(codigo,otros={})=>({http:200,respuesta:{codigo,...otros}});
        if(ruta.endsWith('UltimoDocumento'))return res(200,{numeroDocumento:ultimo});
        if(ruta.endsWith('ConsultaNumeraciones'))return res(200,{numeraciones:[{estado:'True',tipoDocumento:'TODOS',serie:'NO APLICA',desde:1,hasta:1200}]});
        if(ruta.endsWith('EstadoDocumento')){
          if(caso==='incierto')return res(203,{mensaje:'Consulta no procesada'});
          if(caso==='ajena'||caso==='emitida')return res(200,{estado:{numeroDocumento:inicio,numeroControl:'00-81',transaccionId:caso==='ajena'?'OTRA':intento.transaccion}});
          return res(203,{validaciones:['Documento no encontrado en nuestra base de datos']});
        }
        assert.equal(ruta,'/api/Emision');
        const id=d.documentoElectronico.Encabezado.IdentificacionDocumento;
        const n=Number(id.NumeroDocumento);
        assert.equal(n,ultimo+1);
        assert.equal(id.TransaccionId,'PAG'+n);
        envios.push(n);
        if(caso==='duplicado')return res(201);
        if(caso==='rechazo')return res(400,{validaciones:['Dato obligatorio']});
        if(caso==='lote' && envios.length<4)return res(envios.length===2?500:204);
        ultimo=n;
        return res(200,{resultado:{numeroDocumento:n,numeroControl:'00-'+(n-584),transaccionId:id.TransaccionId}});
      };
      const app=flujoProduccion18(storage,leer,hka,()=> '2026-12-15');
      let cantidad=caso==='lote'?200:1, estado={dataset:{periodo}}, secuencia;
      const contexto={console,Date:class extends Date{constructor(...a){super(...(a.length?a:[ahora]));}},
        document:{getElementById:id=>id==='imp18-salida'?estado:null,body:{appendChild(){}},createElement:()=>({
          style:{},campo:{},querySelector(k){return k==='input'?this.campo:{};},remove(){},
          showModal(){preguntas.push(this.innerHTML);if(this.campo.type==='number')this.campo.value=String(cantidad);
            this.returnValue=caso==='cancelar'&&preguntas.length===2?'':'aceptar';this.onclose();}
        })},isAdminUser:()=>true,_lbFechaVE:x=>x,CV18UI:{periodoActual:()=>periodo,panel:()=>''},CV18:{leer(){}},
        DB:{getPrecierreVentas18:async()=>({cabecera:{...cab},datos:{...snapshot,documentos:vistas}}),
          getFuenteVentas18:async()=>({filas:[]}),vincularFacturaVentas18:async(p,id,n,c)=>{
            assert.equal(Number(n),585+cab.numeradas);assert.equal(id,'PAG-'+Number(n));assert.ok(c);
            enlaces.push(Number(n));vincular(Number(n));cab.numeradas++;
          }},
        S:{pagos:filas.map(x=>({id:x.id,metodo:'Banco',moneda:'Bs'})),creds:[{id:'C-1',cli:'Prueba'}]},
        _qbIndiceClientes:()=>({}),_qbClienteDe:()=>({ficha:{cedula:'12345678',nombre:'Prueba'}}),
        firebase:{auth:()=>({currentUser:{getIdToken:async()=>'simulado'}})},
        setTimeout:(f,ms)=>{esperas.push(ms);ahora+=ms;f();},
        fetch:async(url,op)=>{
          assert.ok(url.includes('pagasi18-imprenta.'));
          const {accion,datos}=JSON.parse(op.body);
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
      await ui.prepararLote('lote');
      return {envios,esperas,enlaces,secuencia,preguntas,mensaje:estado.textContent};
    }
    const lote=await probar('lote');
    assert.equal(lote.enlaces.length,200,lote.mensaje);
    assert.equal(lote.secuencia.disponibles,1120);
    assert.equal(lote.secuencia.recuperar,true);
    assert.deepEqual(lote.esperas,[30000,60000,120000]);
    assert.deepEqual(lote.enlaces,Array.from({length:200},(_,i)=>665+i));
    assert.equal(lote.preguntas.length,2);
    assert.match(lote.preguntas[1],/665 a la 864/);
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
