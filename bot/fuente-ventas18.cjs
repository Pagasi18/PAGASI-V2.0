// Importa el Excel aprobado desde secretos temporales. Nunca imprime su detalle.
// Toda E/S de Firestore vive en DB. La fuente no se publica en GitHub Pages.
const crypto = require('node:crypto'), zlib = require('node:zlib');
const Declarado = require('../logic/ventas18-declarado.js');
const PROYECTO = 'pagasi-v2', RAIZ = 'projects/'+PROYECTO+'/databases/(default)/documents';
const HASH = '7b6db484fbed548c8dfc2be8a8489afb2d71f05ab6bc41de6d1402fb3980c676';
function valor(v){
  if('nullValue' in v) return null;
  if('integerValue' in v) return Number(v.integerValue);
  for(const k of ['doubleValue','stringValue','booleanValue','timestampValue']) if(k in v) return v[k];
  if(v.arrayValue) return (v.arrayValue.values || []).map(valor);
  if(v.mapValue) return campos(v.mapValue.fields);
  throw new Error('Tipo Firestore no admitido');
}
function campos(fs){ return Object.fromEntries(Object.entries(fs || {}).map(([k,v])=>[k,valor(v)])); }
function tipo(v){
  if(v===null) return {nullValue:null};
  if(Array.isArray(v)) return {arrayValue:{values:v.map(tipo)}};
  if(typeof v==='object') return {mapValue:{fields:codificar(v)}};
  if(typeof v==='number'){ if(!Number.isFinite(v)) throw new Error('Número no finito'); return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}; }
  if(typeof v==='boolean') return {booleanValue:v};
  return {stringValue:String(v)};
}
function codificar(o){ return Object.fromEntries(Object.entries(o).filter(([,v])=>v!==undefined).map(([k,v])=>[k,tipo(v)])); }
const DB = {
  async pedir(metodo,ruta,cuerpo){
    const emulador=process.env.FIRESTORE_EMULATOR_HOST;
    if(emulador && !/^(127\.0\.0\.1|localhost):[0-9]+$/.test(emulador)) throw new Error('El emulador debe ser local.');
    const url=emulador?'http://'+emulador+'/v1/':'https://firestore.googleapis.com/v1/';
    const r = await fetch(url+ruta,{method:metodo,
      headers:{Authorization:'Bearer '+process.env.TOKEN,'Content-Type':'application/json'},body:cuerpo?JSON.stringify(cuerpo):undefined});
    if(r.status===404) return null;
    if(!r.ok) throw new Error('Firestore rechazó '+metodo+' (HTTP '+r.status+')');
    return r.json();
  },
  get(ruta){ return this.pedir('GET',RAIZ+'/'+ruta); },
  commit(writes){ return this.pedir('POST',RAIZ+':commit',{writes}); }
};
function escritura(ruta,dato,condicion){ return {update:{name:RAIZ+'/'+ruta,fields:codificar(dato)},currentDocument:condicion || {exists:false}}; }
async function ejecutar(){
  if(!process.env.TOKEN) throw new Error('Falta la autenticación del despliegue.');
  const texto = zlib.gunzipSync(Buffer.from([1,2,3].map(n=>process.env['FUENTE_OCT_'+n] || '').join(''),'base64')).toString('utf8');
  if(crypto.createHash('sha256').update(texto).digest('hex')!==HASH) throw new Error('La fuente no coincide con el Excel aprobado.');
  const fuente = JSON.parse(texto); fuente.sha256Datos=HASH;
  const hoy = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const rutaFuente = 'config/ventas18-fuente-2026-10', rutaCierre = 'precierresVentas18/2026-10';
  const [docFuente,docCierre] = await Promise.all([DB.get(rutaFuente),DB.get(rutaCierre)]);
  const actual = docCierre && campos(docCierre.fields), anterior = docFuente && campos(docFuente.fields);
  if(anterior && (anterior.sha256Datos!==HASH || anterior.datos!==texto)) throw new Error('Ya existe otra fuente histórica. No se reemplazará.');
  const writes = [];
  if(!docFuente) writes.push(escritura(rutaFuente,{datos:texto,sha256Datos:HASH,sha256Archivo:fuente.sha256Archivo,aprobadoPor:fuente.aprobadoPor,aprobadoEl:fuente.aprobadoEl,archivo:fuente.archivo,hoja:fuente.hoja}));
  let opciones={hoy}, yaDeclarado=false;
  if(actual){
    const ps = await Promise.all(Array.from({length:actual.partes},(_,i)=>DB.get(rutaCierre+'/partes/'+actual.revision+'-'+i)));
    if(ps.some(p=>!p)) throw new Error('El precierre anterior está incompleto.');
    const datos = JSON.parse(ps.map(p=>campos(p.fields).contenido).join(''));
    yaDeclarado = datos.criterio==='excel-declarado' && datos.fuenteDeclarada?.sha256Datos===HASH;
    if(!yaDeclarado && (actual.numeradas>0 || actual.estado!=='precierre')) throw new Error('El cierre tiene numeración o ya es definitivo. Requiere conciliación del contador.');
    opciones.huellas=datos.fuente;
    opciones.metadatos=Object.fromEntries(datos.documentos.map(d=>[d.id,d]));
  }
  const nuevo = Declarado.preparar(fuente,opciones);
  console.log(JSON.stringify({modo:process.env.MODO || 'verificar',fuenteYaInstalada:!!docFuente,precierreExiste:!!actual,
    revisionAnterior:actual?.revision || 0,precierreYaDeclarado:yaDeclarado,importesVerificados:true,cobrosVerificados:true,hashDatos:HASH}));
  if(actual && !yaDeclarado){
    const revision = actual.revision+1, ahora = new Date().toISOString();
    const json = JSON.stringify(nuevo), partes=[];
    for(let i=0;i<json.length;){let fin=Math.min(i+100000,json.length);const c=json.charCodeAt(fin-1);if(c>=0xD800&&c<=0xDBFF)fin--;partes.push(json.slice(i,fin));i=fin;}
    const cab={periodo:'2026-10',estado:'precierre',revision,partes:partes.length,en:ahora,uid:'despliegue-autorizado',
      por:'Configuración PAGASI · autorización de Jesús',motivo:'Conserva el Excel con el que se declaró octubre; instrucción de Jesús del 10/12/2026.',totales:nuevo.totales,version:1,numeradas:0};
    writes.push(escritura(rutaCierre,cab,{updateTime:docCierre.updateTime}));
    writes.push(escritura(rutaCierre+'/historial/'+revision,cab));
    partes.forEach((contenido,i)=>writes.push(escritura(rutaCierre+'/partes/'+revision+'-'+i,{revision,indice:i,contenido})));
  }
  if(process.env.MODO!=='publicar'){console.log('VERIFICADO: no se escribió nada.');return;}
  if(writes.length) await DB.commit(writes);
  const comprobada = await DB.get(rutaFuente);
  if(campos(comprobada.fields).sha256Datos!==HASH) throw new Error('No se pudo verificar la fuente instalada.');
  if(actual && !yaDeclarado){
    const c = campos((await DB.get(rutaCierre)).fields);
    if(c.revision!==actual.revision+1 || c.totales.base!==nuevo.totales.base || c.totales.iva!==nuevo.totales.iva) throw new Error('No se pudo verificar la revisión conciliada.');
  }
  console.log(actual?'PUBLICADO: fuente instalada y precierre conciliado, conservando su historial.':'PUBLICADO: fuente instalada; no se activó ningún precierre ni se emitieron facturas.');
}
if(require.main===module) ejecutar().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={codificar,campos,ejecutar};
