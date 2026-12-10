// Prueba real de permisos, bloqueo y revisiones inmutables en el emulador oficial.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {initializeTestEnvironment,assertSucceeds,assertFails} = require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,deleteDoc,updateDoc,writeBatch,serverTimestamp} = require('firebase/firestore');
(async()=>{
  const env = await initializeTestEnvironment({projectId:'demo-pagasi-precierre',firestore:{host:'127.0.0.1',port:Number(process.env.PAGASI_EMULADOR_PUERTO || 8080),rules:fs.readFileSync(path.join(__dirname,'../../firestore.rules'),'utf8')}});
  try{
    await env.withSecurityRulesDisabled(async c=>{
      const db = c.firestore();
      await setDoc(doc(db,'usuarios/admin'),{rol:'Administrador'});
      await setDoc(doc(db,'usuarios/contador'),{rol:'Empleado',permisos:['conta','reportes']});
      await setDoc(doc(db,'usuarios/cobrador'),{rol:'Empleado',permisos:['pagos']});
      await setDoc(doc(db,'pagos/P1'),{id:'P1',fecha:'2026-10-03',monto:50,estado:'confirmado',cred:'CRED-1'});
    });
    const admin = env.authenticatedContext('admin').firestore(), contador = env.authenticatedContext('contador').firestore(), usuario = env.authenticatedContext('cobrador').firestore();
    const guardar = async(db,revision,motivo='Precierre revisado por contador')=>{
      const b = writeBatch(db), h = {periodo:'2026-10',estado:'precierre',revision,partes:1,en:serverTimestamp(),uid:db===admin?'admin':db===contador?'contador':'cobrador',por:'Prueba',motivo,version:1,numeradas:0,totales:{documentos:1,total:100,iva:0,base:0,exento:100,igtf:0}};
      b.set(doc(db,'precierresVentas18/2026-10'),h);
      b.set(doc(db,'precierresVentas18/2026-10/historial/'+revision),h);
      b.set(doc(db,'precierresVentas18/2026-10/partes/'+revision+'-0'),{revision,indice:0,contenido:'{"documentos":[]}'});
      return b.commit();
    };
    await assertFails(guardar(usuario,1));
    await assertSucceeds(guardar(contador,1)); console.log('OK   el contador crea el precierre y un cobrador no');
    await assertFails(guardar(contador,2)); await assertFails(guardar(admin,2,'corto'));
    await assertSucceeds(guardar(admin,2,'Configuración de imprenta revisada'));
    const viejo = await getDoc(doc(admin,'precierresVentas18/2026-10/historial/1')); assert(viejo.exists());
    console.log('OK   solo administración revisa con motivo y conserva el historial anterior');
    await assertFails(updateDoc(doc(admin,'precierresVentas18/2026-10/partes/1-0'),{contenido:'alterado'}));
    await assertFails(deleteDoc(doc(admin,'precierresVentas18/2026-10')));
    await assertFails(setDoc(doc(admin,'precierresVentas18/2026-10/partes/2-1'),{revision:2,indice:1,contenido:'extra'}));
    console.log('OK   ni un administrador puede sobrescribir, borrar ni agregar fragmentos fuera de la transacción');
    await assertFails(updateDoc(doc(usuario,'pagos/P1'),{estado:'pendiente'}));
    await assertFails(updateDoc(doc(usuario,'pagos/P1'),{fecha:'2026-11-03'}));
    await assertFails(setDoc(doc(usuario,'pagos/P2'),{id:'P2',fecha:'2026-10-20',monto:50,estado:'confirmado'}));
    await assertSucceeds(setDoc(doc(usuario,'pagos/P3'),{id:'P3',fecha:'2026-11-20',monto:50,estado:'confirmado'}));
    await assertSucceeds(updateDoc(doc(admin,'pagos/P1'),{monto:55}));
    console.log('OK   se bloquean altas y cambios de usuarios en el mes, con vía administrativa y sin bloquear otros meses');
    const b = writeBatch(admin), n = {periodo:'2026-10',operacion:'P1',numero:'0000000585',control:'00-585',revision:2,en:serverTimestamp(),uid:'admin'};
    b.set(doc(admin,'precierresVentas18/2026-10/numeros/P1'),n); b.set(doc(admin,'numeracionVentas18/0000000585'),n);
    b.update(doc(admin,'precierresVentas18/2026-10'),{numeradas:1,ultimaNumerada:'P1',estado:'cerrado'});
    await assertSucceeds(b.commit());
    await assertFails(updateDoc(doc(admin,'precierresVentas18/2026-10/numeros/P1'),{numero:'0000000586'}));
    await assertFails(guardar(admin,3));
    await assertFails(deleteDoc(doc(admin,'numeracionVentas18/0000000585')));
    console.log('OK   número y control inmutables; al numerar todo se cierra y ya no se recalcula');
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),'precierresVentas18/2026-10')));
    console.log('OK   una sesión sin autenticar no lee el cierre');
    await env.withSecurityRulesDisabled(async c=>{
      const db=c.firestore();
      await setDoc(doc(db,'config/ventas18-fuente-2026-10'),{datos:'detalle privado',sha256Datos:'prueba'});
      await setDoc(doc(db,'usuarios/vendedor'),{rol:'Vendedor Concesionario',concesionarios:['C1']});
    });
    await assertSucceeds(getDoc(doc(contador,'config/ventas18-fuente-2026-10')));
    await assertFails(setDoc(doc(admin,'config/ventas18-fuente-2026-10'),{datos:'alterado'}));
    await assertFails(getDoc(doc(env.authenticatedContext('vendedor').firestore(),'config/ventas18-fuente-2026-10')));
    console.log('OK   la fuente declarada solo la leen internos y ni un administrador la altera desde el navegador');
  }finally{ await env.cleanup(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
