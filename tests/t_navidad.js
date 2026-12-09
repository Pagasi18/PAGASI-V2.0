const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const fuente = fs.readFileSync(path.join(__dirname, '../modules/navidad.js'), 'utf8');
let aprobadas = 0;
function probar(titulo, prueba) {
  prueba();
  aprobadas++;
  console.log('OK   ' + titulo);
}

function pagina(fecha) {
  let ahora = Date.parse(fecha), activo = null, reloj;
  const eventos = {};
  const escuchar = (tipo, fn) => { eventos[tipo] = fn; };
  const document = {
    documentElement: { classList: { toggle(clase, estado) { assert.equal(clase, 'pg-navidad'); activo = estado; } } },
    addEventListener: escuchar, hidden: false
  };
  vm.runInNewContext(fuente, {
    Date: { now: () => ahora, parse: Date.parse },
    document, window: { addEventListener: escuchar },
    setTimeout(fn, demora) { reloj = { fn, demora }; return 1; },
    clearTimeout() { reloj = undefined; }
  });
  return { document, eventos, get activo() { return activo; }, get reloj() { return reloj; },
    fijar(fechaNueva) { ahora = Date.parse(fechaNueva); } };
}

probar('la edición 2026 solo se muestra dentro del período navideño', () => {
  assert.equal(pagina('2026-12-08T03:59:59.999Z').activo, false);
  assert.equal(pagina('2026-12-08T04:00:00.000Z').activo, true);
  assert.equal(pagina('2027-01-01T03:59:59.999Z').activo, true);
  assert.equal(pagina('2027-01-01T04:00:00.000Z').activo, false);
  assert.equal(pagina('2027-12-24T04:00:00.000Z').activo, false);
});

probar('una pestaña abierta recupera el logo habitual a medianoche de Caracas', () => {
  const p = pagina('2027-01-01T03:59:59.900Z');
  assert.equal(p.reloj.demora, 100);
  p.fijar('2027-01-01T04:00:00.000Z');
  p.reloj.fn();
  assert.equal(p.activo, false);
  assert.equal(p.reloj, undefined);
});

probar('volver a una pestaña dormida reevalúa el período', () => {
  const p = pagina('2026-12-30T20:00:00.000Z');
  p.document.hidden = true;
  p.fijar('2027-01-02T01:00:00.000Z');
  p.eventos.visibilitychange();
  assert.equal(p.activo, true);
  p.document.hidden = false;
  p.eventos.visibilitychange();
  assert.equal(p.activo, false);
});

console.log('\n' + aprobadas + ' OK · 0 fallas');
