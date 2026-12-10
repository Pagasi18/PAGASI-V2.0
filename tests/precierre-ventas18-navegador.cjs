// Navegador real con Firebase ficticio. Bloquea toda conexión a producción.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright'), raiz=path.resolve(__dirname,'..');
const out=process.env.PAGASI_PRECIERRE_OUTPUT || '/tmp/pagasi-precierre-navegador';fs.mkdirSync(out,{recursive:true});
const fixture=fs.readFileSync(path.join(__dirname,'navegador/datos-libros.js'),'utf8');
const fake=fs.readFileSync(path.join(__dirname,'navegador/fake-firebase.js'),'utf8');
const servidor=http.createServer((req,res)=>{
  const nombre=decodeURIComponent(new URL(req.url,'http://localhost').pathname), archivo=path.resolve(raiz,'.'+nombre);
  if(!archivo.startsWith(raiz+path.sep)){res.writeHead(403).end();return;}
  try{let cuerpo=fs.readFileSync(archivo);
    if(nombre==='/admin.html')cuerpo=Buffer.from(cuerpo.toString().replace(/<script\b[^>]*src="https:[\s\S]*?<\/script>/g,'').replace(/<head>/,'<head><script>'+fixture+'\n'+fake+'</script>'));
    res.setHeader('Content-Type',nombre.endsWith('.html')?'text/html':nombre.endsWith('.js')?'text/javascript':nombre.endsWith('.css')?'text/css':'application/octet-stream');res.end(cuerpo);
  }catch{res.writeHead(404).end();}
});
(async()=>{
 await new Promise(r=>servidor.listen(0,'127.0.0.1',r));
 const origen='http://127.0.0.1:'+servidor.address().port, navegador=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const ancho of [390,1440]){
   const contexto=await navegador.newContext({viewport:{width:ancho,height:1000}});
   await contexto.route('**/*',r=>new URL(r.request().url()).origin===origen?r.continue():r.abort());
   const page=await contexto.newPage(),errores=[];page.on('pageerror',e=>errores.push(e.message));page.on('dialog',d=>d.accept());
   await page.goto(origen+'/admin.html');await page.waitForFunction(()=>typeof S!=='undefined'&&S.currentUser&&typeof CV18UI!=='undefined');
   await page.evaluate(()=>{
    S.currentUser={uid:'u-prueba',nombre:'Admin Prueba',rol:'Administrador',permisos:['reportes','conta','config']};
    S.creds=[{id:'CRED-100',cli:'CLIENTE PRUEBA',clienteId:1,fecha:'2026-09-01',estado:'activo',precio:1000,ini:400,cuotaQ:50,totalCuotas:24,total:1200}];
    S.clientes=[{id:1,nombre:'CLIENTE PRUEBA',cedula:'V-12345678'}];
    S.pagos=[{id:'PAG-PRUEBA',cred:'CRED-100',fecha:'2026-10-30',monto:50,estado:'confirmado',metodo:'Binance'}];S.facturas=[];
    window.__precierre=null;window.__exportaciones=[];
    DB.getPrecierreVentas18=async p=>p==='2026-10'&&window.__precierre ? JSON.parse(JSON.stringify(window.__precierre)) : null;
    DB.getPrecierresVentas18Anteriores=async()=>[];
    DB.getFuenteVentas18=async()=>({version:1,proyecto:'pagasi-v2',periodo:'2026-10',criterio:'excel-declarado',archivo:'Excel de prueba',hoja:'Reporte',aprobadoPor:'Contador',aprobadoEl:'2026-12-10',sha256Archivo:'prueba',
      columnas:['fecha','id','cred','cliente','cuenta','monto','capitalUSD','tasa','capitalBs','interesBs','protectBs','otrosBs','ivaBs'],
      filas:[['2026-10-30','PAG-PRUEBA','CRED-100','CLIENTE PRUEBA','Binance',50,25,100,2500,2500,0,0,0]],grupos:[['PAG-PRUEBA',['PAG-PRUEBA']]],excluidos:[],totalesDeclarados:{base:0,iva:0,exento:2500,total:2500}});
    DB.guardarPrecierreVentas18=async(d,revision,motivo)=>{window.__precierre={cabecera:{revision:revision+1,estado:'precierre',por:'Admin Prueba',motivo},datos:JSON.parse(JSON.stringify(d))};};
    _tasasCargar=async()=>({'2026-10-30':{usd:100,eur:120}});
    EnsayoImprenta18.hoy=()=> '2026-12-09';
    xlsxEscribir=(nombre,hojas)=>window.__exportaciones.push({nombre,hojas});
    S.lbPeriodo='2026-10';S.qbPeriodo='2026-10';S.reportesTab='libroventas';S.page='reportes';
    document.getElementById('cnt').innerHTML=_renderLibroVentas();
   });
   await page.getByRole('button',{name:'Preparar vista previa en Bs',exact:true}).click();
   await page.getByRole('button',{name:'Guardar precierre y bloquear el mes',exact:true}).waitFor();
   assert(await page.locator('#cv18-panel').innerText().then(s=>s.includes('1 documentos')&&s.includes('Bs 2.500,00')));
   await page.getByRole('button',{name:'Guardar precierre y bloquear el mes',exact:true}).click();
   await page.waitForFunction(()=>!!window.__precierre);
   await page.getByRole('button',{name:'Actualizar lectura',exact:true}).waitFor();
   await page.locator('#cv18-buscar').fill('cliente');assert(await page.locator('#cv18-tabla').innerText().then(s=>s.includes('CLIENTE PRUEBA')));
   await page.locator('#cv18-buscar').fill('');
   await page.getByRole('button',{name:'Excel del libro en Bs',exact:true}).click();
   await page.waitForFunction(()=>window.__exportaciones.length===1);
   const exportacion=await page.evaluate(()=>window.__exportaciones[0]);
   assert(exportacion.hojas[0].rows.flat().some(c=>c==='Bolívares (VES)'||(c&&c.v==='Bolívares (VES)')));
   await page.evaluate(()=>{S.reportesTab='quickbooks';S.qbVista='facturas';document.getElementById('cnt').innerHTML=_renderQuickBooks();});
   assert(await page.locator('#cv18-panel').innerText().then(s=>s.includes('1 documentos')&&s.includes('Bs 2.500,00')));
   await page.evaluate(()=>{S.reportesTab='imprentaensayo';nav('reportes');});
   await page.getByRole('button',{name:'Estado',exact:true}).click();
   await page.waitForFunction(()=>document.getElementById('imp18-salida').textContent.includes('Pendiente de número fiscal vinculado'));
   await page.getByRole('button',{name:'Ver estado del lote',exact:true}).click();
   await page.waitForFunction(()=>document.getElementById('imp18-salida').textContent.includes('1 pendientes de vincular'));
   await page.locator('#cv18-panel input[type=month]').fill('2026-11');
   await page.waitForFunction(()=>document.getElementById('cv18-panel').dataset.periodo==='2026-11');
   await page.getByRole('button',{name:'Ver estado del lote',exact:true}).click();
   await page.waitForFunction(()=>document.getElementById('imp18-salida').textContent.includes('para ver las operaciones de 2026-11'));
   await page.locator('#cv18-panel input[type=month]').fill('2026-10');
   await page.evaluate(()=>{S.reportesTab='quickbooks';S.qbVista='facturas';document.getElementById('cnt').innerHTML=_renderQuickBooks();});
   await page.evaluate(()=>{__precierre.datos.documentos[0].numero='0000000585';__precierre.datos.documentos[0].control='00-585';__precierre.cabecera.estado='cerrado';});
   await page.getByRole('button',{name:'Actualizar lectura',exact:true}).click();await page.waitForFunction(()=>document.getElementById('cv18-panel').innerText.includes('0000000585'));
   await page.getByRole('button',{name:'Excel para QuickBooks en Bs',exact:true}).click();
   await page.waitForFunction(()=>window.__exportaciones.length===2);
   const qb=await page.evaluate(()=>window.__exportaciones[1]);assert.equal(qb.hojas[0].rows[1][0],'0000000585');assert.equal(qb.hojas[0].rows[1][12],'VES');
   await page.evaluate(()=>{
     firebase.auth().currentUser.getIdToken = async()=> 'token-de-prueba';
     const fetchOriginal = window.fetch;
     window.fetch = async (url,opts)=>{
       if(!String(url).includes('pagasi18-imprenta')) return fetchOriginal(url,opts);
       window.__consultaImprenta = JSON.parse(opts.body);
       return {ok:true,json:async()=>({ok:true,respuesta:{mensaje:'Emitida',resultado:{numeroControl:'00-585'}}})};
     };
     S.reportesTab='imprentaensayo';nav('reportes');
   });
   await page.getByRole('button',{name:'Estado',exact:true}).click();
   await page.waitForFunction(()=>document.getElementById('imp18-salida').textContent.includes('Factura 0000000585 · Emitida'));
   assert.deepEqual(await page.evaluate(()=>[__consultaImprenta.accion,__consultaImprenta.datos.numeroDocumento]),['estado','0000000585']);
   await page.screenshot({path:path.join(out,'precierre-'+ancho+'.png'),fullPage:true});
   assert.deepEqual(errores,[]);
   console.log('OK   '+ancho+'px: precierre, exportación, cambio de mes, estado del lote y consulta HKA simulada por cobro');
   await contexto.close();
  }
 }finally{await navegador.close();servidor.close();}
})().catch(e=>{console.error(e);servidor.close();process.exitCode=1;});
