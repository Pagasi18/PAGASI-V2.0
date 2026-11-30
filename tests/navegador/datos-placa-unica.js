/* Datos INVENTADOS para la prueba en navegador de «una sola placa» (30-nov-2026).
   M-901 y su moto M-P2 tienen la misma placa (AA123BC): sirve para corregirla en un sitio y ver que llega al otro.
   M-902 y su moto M-P3 YA tienen dos placas distintas (AB1C23D en el crédito, CD5678O en la ficha de la moto):
   sirve para ver el recuadro que muestra las dos y deja escoger.
   Se carga DESPUÉS de datos-contrato-nuevo.js (usa sus créditos y motos) y ANTES de fake-firebase.js.            */
(function(){
  var C = window.__DATOS_PRUEBA.colecciones;
  ['M-P1', 'M-P2', 'M-P3'].forEach(function(id){ C.motos[id].estado = 'financiada'; });
  C.motos['M-P2'].placa = 'AA123BC';   C.creditos['M-901'].placa = 'AA123BC';
  C.motos['M-P3'].placa = 'CD5678O';   C.creditos['M-902'].placa = 'AB1C23D';
  C.motos['M-P1'].placa = 'ZZ9Z99Z';   C.creditos['M-900'].placa = 'ZZ9Z99Z';
  // Sin firmar: así el botón «Editar» de Créditos abre la solicitud completa (con la casilla de la placa)
  C.creditos['M-901'].contratoFirmado = false; C.creditos['M-902'].contratoFirmado = false;
  ['M-900', 'M-901', 'M-902'].forEach(function(id){ var c = C.creditos[id]; c.serialChasis = C.motos[c.motoId].serialChasis; c.serialMotor = C.motos[c.motoId].serialMotor; c.color = 'NEGRO'; c.anio = '2026'; });
})();
