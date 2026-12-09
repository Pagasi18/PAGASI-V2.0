// Edición navideña 2026. Las horas del inicio y del cierre son de Caracas.
(function(){
  'use strict';
  const raiz = document.documentElement;
  if (!raiz || !raiz.classList) return;
  const inicio = Date.parse('2026-12-08T00:00:00-04:00');
  const fin = Date.parse('2027-01-01T00:00:00-04:00');
  let reloj;

  function actualizar(){
    const ahora = Date.now();
    const activo = ahora >= inicio && ahora < fin;
    raiz.classList.toggle('pg-navidad', activo);
    clearTimeout(reloj);
    if (ahora < fin) {
      const proximo = activo ? fin : inicio;
      reloj = setTimeout(actualizar, Math.min(proximo - ahora, 2147483647));
    }
  }

  actualizar();
  window.addEventListener?.('pageshow', actualizar);
  document.addEventListener?.('visibilitychange', () => {
    if (!document.hidden) actualizar();
  });
})();
