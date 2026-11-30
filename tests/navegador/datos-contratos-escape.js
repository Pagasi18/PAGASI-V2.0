/* Datos INVENTADOS para la prueba en navegador del listado de Contratos (30-nov-2026): un cliente cuyo nombre trae
   una etiqueta que ejecuta código y un contrato cuyo número trae una comilla. Con el arreglo, el nombre se ve como
   texto, window.__colado sigue sin existir y los tres botones de la fila (la fila, «Ver» y «↓ PDF») abren ESE contrato.
   Se carga DESPUÉS de datos-contrato-nuevo.js (usa sus tres créditos normales) y ANTES de fake-firebase.js.          */
(function(){
  var D = window.__DATOS_PRUEBA, C = D.colecciones;
  var MALO = 'PEDRO <img src=x onerror="window.__colado=(window.__colado||0)+1"> "EL REY" O\'BRIEN';
  var ID = "M-9'03";
  C.clientes['CLI-P4'] = Object.assign({}, C.clientes['CLI-P1'], { id: 'CLI-P4', nombre: MALO, cedula: 'V-90000004' });
  C.motos['M-P4'] = Object.assign({}, C.motos['M-P1'], { id: 'M-P4', placa: 'PRU004', cliente: MALO, serialChasis: '8Z5PRUEBA0000004', serialMotor: 'MOTORPRUEBA004' });
  C.creditos[ID] = Object.assign({}, C.creditos['M-901'], { id: ID, cli: MALO, clienteId: 'CLI-P4', motoId: 'M-P4', vin: '8Z5PRUEBA0000004',
    modelo: 'OWEN <b>200S</b>', fecha: '2026-11-30', creado: '2026-11-30T15:00:00.000Z' });
  C.creditos['M-904'] = Object.assign({}, C.creditos['M-901'], { id: 'M-904', cli: MALO, clienteId: 'CLI-P4', fecha: '2026-11-10', creado: '2026-11-10T15:00:00.000Z', estado: 'cancelado' });
  C.concesionarios['CO-P'].nombre = 'CONCESIONARIO "DE PRUEBA" <i>C.A.</i>';
})();
