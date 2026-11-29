/* Datos INVENTADOS para la prueba en navegador de Lista negra → «Leer documentos» (28-nov-2026).
   Por defecto entra un administrador. Con ?rol=verificacion entra una empleada con los permisos «Clientes» y
   «Lista negra» (la gente de Verificación); con ?rol=sin, un vendedor sin «Lista negra» (no ve el módulo).
   La página de prueba se sirve como si fuera PAGASI 26 (en la 18 el módulo no aparece).
   El servidor de prueba responde POST /equipo-falso (mismo origen): NO llama a Claude; revisa los archivos con
   el mismo código del servidor de verdad y devuelve datos inventados. En la lista negra está V-70000001 (la
   «referencia 1» de los datos inventados), para ver el aviso de coincidencia.
   ?ir=listanegra abre la pantalla sola; &accion=subir pone dos archivos inventados (una «foto» grande dibujada
   aquí mismo y un PDF mínimo) para probar que el navegador los prepara bien; &accion=leer además los manda.
   Con &accion=… la página no termina de cargar hasta pasados 9 s (para capturas automáticas).              */
(function(){
  var rol = (/[?&]rol=([a-z]+)/.exec(location.search) || [])[1] || 'admin';
  var TODO = ['dash','clientes','motos','creditos','pagos','cobranza','contratos','notif','reportes','cuentas','plan','config','users','cumplimiento','listanegra','perm_delete'];
  var usuario = rol === 'verificacion' ? { nombre: 'Verificadora Prueba', email: 'verificacion@pagasi.local', rol: 'Empleado', permisos: ['dash', 'clientes', 'listanegra'], concesionarios: [] }
    : rol === 'sin' ? { nombre: 'Vendedor Prueba', email: 'vendedor@pagasi.local', rol: 'Vendedor', permisos: ['dash', 'clientes'], concesionarios: [] }
    : { nombre: 'Adam Prueba', email: 'adam@pagasi.local', rol: 'Administrador', permisos: TODO, concesionarios: [] };
  var ir = (/[?&]ir=([a-z]+)/.exec(location.search) || [])[1], accion = (/[?&]accion=([a-z]+)/.exec(location.search) || [])[1] || '';
  // Para sacar capturas solas: la página no termina de cargar hasta pasados 9 s (da tiempo a «leer»)
  if(accion){ window.__espera = new Image(); window.__espera.src = '/__espera?ms=9000'; }
  window._waCfg = { urlEquipo: '/equipo-falso' };          // el panel le habla al servidor de prueba, no al de verdad
  // Dos archivos de mentira, hechos aquí: una «foto» de 3000 × 2000 (para ver que se achica) y un PDF de una hoja
  window.__pruebaArchivos = function(){
    return new Promise(function(ok){
      var cv = document.createElement('canvas'); cv.width = 3000; cv.height = 2000;
      var g = cv.getContext('2d'); g.fillStyle = '#e8eef7'; g.fillRect(0, 0, 3000, 2000); g.fillStyle = '#1f2937'; g.font = 'bold 120px sans-serif';
      g.fillText('DOCUMENTO DE PRUEBA', 200, 400); g.font = '80px sans-serif'; g.fillText('No es de nadie: datos inventados', 200, 600);
      cv.toBlob(function(b){
        var pdf = '%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>endobj\ntrailer<< /Root 1 0 R >>\n%%EOF\n';
        ok([new File([b], 'cedula-de-prueba.png', { type: 'image/png' }), new File([pdf], 'expediente-de-prueba.pdf', { type: 'application/pdf' })]);
      }, 'image/png');
    });
  };
  if(ir){ var t = setInterval(function(){ if(typeof S !== 'undefined' && S.currentUser && typeof nav === 'function' && document.getElementById('cnt')){ clearInterval(t); setTimeout(function(){
    nav(ir);
    if(accion === 'subir' || accion === 'leer') setTimeout(function(){ lnTab('docs'); window.__pruebaArchivos().then(function(f){ lndAgregar(f); if(accion === 'leer') lndLeer(); }); }, 500);
  }, 1500); } }, 200); }
  window.__DATOS_PRUEBA = {
    usuarioActual: { uid: 'u-prueba', email: usuario.email, displayName: usuario.nombre },
    colecciones: {
      usuarios: { 'u-prueba': usuario },
      config: { plan: { factor: 1.2, inicial: 0.45, tasaMensual: 0.05, plazo: 12, apy: 60, diasGracia: 5 },
                empresa: { nombre: 'PAGASI PRUEBA, C.A.', rif: 'J-00000000-0', direccion: 'AV. PRINCIPAL, CARACAS' },
                tasa: { tasaBs: 360.5, fechaActualizacion: (function(){ var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })(), fuenteAuto: false },
                asistente: { conectado: false, instrucciones: '', urlEquipo: '/equipo-falso' } },
      concesionarios: { 'CO-P': { id: 'CO-P', nombre: 'CONCESIONARIO DE PRUEBA, C.A.' } },
      clientes: { 'CLI-P1': { id: 'CLI-P1', nombre: 'CLIENTE PRUEBA UNO', cedula: 'V-90000001', tel: '04140000001', estado: 'activo', concesionarioId: 'CO-P' } },
      motos: {}, creditos: {}, pagos: {}, movimientos: {}, egresos: {}, logs: {},
      listaNegra: { 'C70000001': { cedula: 'V-70000001', cedulaKey: 'C70000001', nombre: 'PERSONA ANOTADA A MANO', telefono: '0414-7000001', telKey: 'T4147000001', motivo: 'Documentos falsos', comentario: 'PRESENTO UNA CONSTANCIA DE TRABAJO FALSA', creado: '2026-11-20T14:00:00.000Z', creadoPor: 'Adam Prueba' } },
      listaNegraAuto: {},
      listaNegraIndice: { 'M-C70000001': { t: 'manual' }, 'M-T4147000001': { t: 'manual' } },
      listaNegraAvisos: {}, listaNegraPases: {}, malapagas: {}
    }
  };
})();
