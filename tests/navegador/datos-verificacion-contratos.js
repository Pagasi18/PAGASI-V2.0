/* Datos INVENTADOS para la prueba en navegador de los tres pedidos de Verificación (30-nov-2026): la alerta de
   contrato nuevo, las flechas de «Ver contrato» y el formato de placas. Se sirve como si fuera PAGASI 26.
   Por defecto entra alguien de Verificación (rol Vendedor con los permisos Contratos y Lista negra): ve los
   avisos. Con ?rol=admin entra un administrador (no los ve); con ?rol=sin, un vendedor sin «Lista negra».
   Hay cinco contratos: M-900 (hace dos días) … M-904 (hace cinco minutos). Para que se vean avisos sin esperar,
   la prueba deja dicho que esta persona «empezó» hace 26 horas: avisan M-901 a M-904. (De verdad, la primera
   vez arranca «desde ahora» y los contratos de antes no avisan.)
   window.__pruebaContratoNuevo() crea otro contrato en la base de mentira, para ver llegar su aviso.
   Las motos traen placas viejas (PRU001…), que no cumplen el formato: sirven para ver que no se tocan.
   ?ir=contratos abre esa pantalla sola; &accion=ver abre además el segundo contrato; ?ir=motos&accion=moto
   abre la ficha de una moto nueva. Con &accion=… la página no termina de cargar hasta pasados 6 s.          */
(function(){
  var rol = (/[?&]rol=([a-z]+)/.exec(location.search) || [])[1] || 'verificacion';
  var TODO = ['dash','clientes','motos','creditos','pagos','cobranza','contratos','notif','reportes','cuentas','plan','config','users','listanegra','perm_delete'];
  var usuario = rol === 'admin' ? { nombre: 'Adam Prueba', email: 'adam@pagasi.local', rol: 'Administrador', permisos: TODO, concesionarios: [] }
    : rol === 'sin' ? { nombre: 'Vendedor Prueba', email: 'vendedor@pagasi.local', rol: 'Vendedor', permisos: ['dash','clientes','motos','creditos','contratos'], concesionarios: [] }
    : { nombre: 'Verificador Prueba', email: 'verificacion@pagasi.local', rol: 'Vendedor', cargo: 'Analista de Contratos', permisos: ['dash','clientes','motos','creditos','contratos','listanegra'], concesionarios: [] };
  var ir = (/[?&]ir=([a-z]+)/.exec(location.search) || [])[1], accion = (/[?&]accion=([a-z]+)/.exec(location.search) || [])[1] || '';
  if(accion){ window.__espera = new Image(); window.__espera.src = '/__espera?ms=6000'; }
  var ahora = Date.now(), hace = function(min){ return new Date(ahora - min * 60000).toISOString(); };
  var dia = function(iso){ var d = new Date(iso), p = function(n){ return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  try { if(!localStorage.getItem('pagasi_ctr_alertas_u-prueba')) localStorage.setItem('pagasi_ctr_alertas_u-prueba', JSON.stringify({ desde: hace(26 * 60), cerrados: [] })); } catch(e){}
  function credito(id, n, creado, extra){
    return Object.assign({
      id: id, cli: 'CLIENTE PRUEBA ' + n, clienteId: 'CLI-P' + n, motoId: 'M-P' + n,
      modelo: 'OWEN 200S', marca: 'EMPIRE', vin: '8Z5PRUEBA000000' + n, estado: 'activo', fecha: dia(creado),
      cuotaQ: 97, cuota: 194, totalCuotas: 20, plazo: 10, pagado: 0, mora: 0,
      total: 1940, fin: 1000, precioFinanciado: 1000, precio: 1700, precioBaseReal: 1700, ini: 700, concesionarioId: 'CO-P',
      creado: creado, creadoPor: 'Prueba', frecuencia: 'quincenal', uso_moto: 'personal', pagosRegistrados: []
    }, extra || {});
  }
  function cliente(n){ return { id: 'CLI-P' + n, nombre: 'CLIENTE PRUEBA ' + n, cedula: 'V-9000000' + n, tel: '0414000000' + n, email: 'cliente' + n + '@ejemplo.com', dir: 'CALLE ' + n + ', CASA ' + n, ciudad: 'CARACAS', estado: 'MIRANDA', cargo: 'COMERCIANTE', ingreso: 600, concesionarioId: 'CO-P' }; }
  function moto(n, extra){ return Object.assign({ id: 'M-P' + n, marca: 'EMPIRE', modelo: 'OWEN 200S', anio: '2026', placa: 'PRU00' + n, color: 'NEGRO', estado: 'financiada', serialChasis: '8Z5PRUEBA000000' + n, serialMotor: 'MOTORPRUEBA00' + n, precio: 1700, cliente: 'CLIENTE PRUEBA ' + n, concesionarioId: 'CO-P' }, extra || {}); }
  window.__pruebaContratoNuevo = function(){
    var n = 5 + (window.__nuevos = (window.__nuevos || 0) + 1), id = 'M-90' + n;
    return firebase.firestore().collection('creditos').doc(id).set(credito(id, 1 + (n % 5), new Date().toISOString()));
  };
  if(ir){ var t = setInterval(function(){ if(typeof S !== 'undefined' && S.currentUser && typeof nav === 'function' && document.getElementById('cnt')){ clearInterval(t); setTimeout(function(){
    nav(ir);
    if(accion === 'ver') setTimeout(function(){ verContratoById('M-903'); }, 600);
    if(accion === 'moto') setTimeout(function(){ openAddMoto(); }, 600);
  }, 1500); } }, 200); }
  window.__DATOS_PRUEBA = {
    usuarioActual: { uid: 'u-prueba', email: usuario.email, displayName: usuario.nombre },
    colecciones: {
      usuarios: { 'u-prueba': usuario },
      config: {
        plan: { factor: 1.2, inicial: 0.45, tasaMensual: 0.05, plazo: 12, apy: 60, diasGracia: 5 },
        empresa: { nombre: 'PAGASI PRUEBA, C.A.', rif: 'J-00000000-0', direccion: 'AV. PRINCIPAL, CARACAS', ciudad: 'Caracas', tel: '0414-000-0000', email: 'contacto@ejemplo.com',
                   rm: 'Séptimo', rmEstado: 'Distrito Capital', rmNum: '8', rmTomo: '58-A', rmFecha: '14/07/2026',
                   bancoUsd: 'BANCO DE PRUEBA', cuentaUsd: '0000-0000-00-0000000001', cuentaBs: '0000-0000-00-0000000002', pagoMovil: '0414-000-0000', billetera: 'Binance', billeteraCuenta: 'usuario-de-prueba' },
        cuentasBanc: { lista: [ { nombre: 'Efectivo', tipo: 'Caja', moneda: 'USD' } ] }
      },
      concesionarios: { 'CO-P': { id: 'CO-P', nombre: 'CONCESIONARIO DE PRUEBA, C.A.', rif: 'J-11111111-1' } },
      clientes: { 'CLI-P1': cliente(1), 'CLI-P2': cliente(2), 'CLI-P3': cliente(3), 'CLI-P4': cliente(4), 'CLI-P5': cliente(5) },
      motos: { 'M-P1': moto(1), 'M-P2': moto(2), 'M-P3': moto(3), 'M-P4': moto(4), 'M-P5': moto(5), 'M-P6': moto(6, { estado: 'disponible', placa: '', cliente: '' }) },
      creditos: {
        'M-900': credito('M-900', 1, hace(2 * 24 * 60)), 'M-901': credito('M-901', 2, hace(22 * 60)),
        'M-902': credito('M-902', 3, hace(180)), 'M-903': credito('M-903', 4, hace(40)), 'M-904': credito('M-904', 5, hace(5))
      },
      pagos: {}, movimientos: {}, egresos: {}, facturas: {}, cuentasPendientes: {}, tareas: {}, recursos: {}, gps: {}, logs: {},
      listaNegra: {}, listaNegraAuto: {}, listaNegraIndice: {}, listaNegraAvisos: {}, listaNegraPases: {}, malapagas: {}
    }
  };
})();
