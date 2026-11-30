// 30-nov-2026 — Una sola placa. Lo encontró la revisión independiente de ese día (ya existía):
//   · Corregir la placa desde «Editar solicitud» no duraba: el crédito cambiaba, la ficha de la moto no, y la
//     siguiente vez que se pintaba el paso 3 (otra edición, o volver del paso 4) la casilla traía otra vez la de la
//     ficha de la moto y el crédito regresaba a la vieja sin que nadie lo decidiera.
//   · Corregirla en la ficha de la moto no cambiaba el contrato, que usa la del crédito.
// Decisión de Adam («sí, hazlo»):
//   1. Una sola placa: al guardarla en cualquiera de los dos sitios se copia sola al otro, y queda anotado quién la
//      cambió y cuál era la anterior.
//   2. Al editar un crédito la casilla no se pisa con la de la ficha de la moto.
//   3. Las que ya estaban distintas no se cambian solas: se muestran las dos y la persona escoge.
//   4. El formato de placas del 30-nov queda igual (las ya guardadas con otro formato no se tocan).
// Los seriales y el VIN no entran: ahí una diferencia puede querer decir que el crédito apunta a otra moto.
// Revisión independiente (mismo día, antes de publicar) — lo que cambió por ella:
//   · con la casilla vacía, la moto que el crédito ya tenía trae la placa del CRÉDITO (si no, vaciar la casilla y
//     volver del paso 4, o escoger otra moto y regresar, cambiaba la placa del crédito sin que nadie escogiera);
//   · dejar la ficha de la moto sin placa NO se la quita al crédito (la del contrato);
//   · el crédito que lleva la moto es el vigente (el pagado, «completado», lo es); el «cancelado» (así queda el que
//     se elimina o se rechaza) no;
//   · la placa que se acaba de reemplazar sigue contando como «ya guardada», para poder deshacer una corrección;
//   · cuando la copia no se hace, queda en el registro de actividad.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (l, v) => { if (v) { pass++; console.log('OK   ' + l); } else { fail++; console.log('FALLA ' + l); } };
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
process.on('unhandledRejection', e => { fail++; console.log('FALLA promesa rechazada: ' + (e && e.message)); });

// ── Un navegador de mentira: cualquier id existe (como en t_verificacion_contratos.js) ──
function elemento(id){ const e = { id: id || '', innerHTML: '', textContent: '', value: '', placeholder: '', className: '', style: {}, dataset: {}, attrs: {}, checked: false, disabled: false, parentNode: null, options: [], selectedIndex: -1, children: [],
  classList: { add(){}, remove(){}, contains(){ return false; }, toggle(){} },
  appendChild(h){ e.children.push(h); h.parentNode = e; }, removeChild(h){ e.children = e.children.filter(x => x !== h); h.parentNode = null; }, remove(){}, insertBefore(){},
  setAttribute(k, v){ e.attrs[k] = String(v); }, getAttribute(k){ return k in e.attrs ? e.attrs[k] : null; }, removeAttribute(k){ delete e.attrs[k]; },
  addEventListener(){}, removeEventListener(){}, click(){}, focus(){}, blur(){}, closest(){ return null; }, matches(){ return false; }, scrollIntoView(){},
  getBoundingClientRect(){ return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }; }, querySelector(){ return null; }, querySelectorAll(){ return []; } }; return e; }
let pag = {};
const doc = { getElementById(id){ return pag[id] || (pag[id] = elemento(id)); }, querySelector(){ return null; }, querySelectorAll(){ return []; }, createElement(){ return elemento(); }, createTextNode(){ return elemento(); },
  head: elemento(), body: elemento('body'), documentElement: elemento(), addEventListener(){}, removeEventListener(){}, activeElement: null };
const preguntas = [];
const ctx = { console: { log(){}, warn(){}, error(){} }, setTimeout(){ return 0; }, clearTimeout(){}, setInterval(){ return 0; }, clearInterval(){}, requestAnimationFrame(){ return 0; },
  document: doc, navigator: { userAgent: 'node', language: 'es' }, location: { href: 'https://pagasi.io/admin.html', search: '', hash: '', pathname: '/admin.html' },
  localStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} }, sessionStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} },
  fetch(){ return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }); }, alert(m){ preguntas.push('alert:' + m); }, prompt(){ return ''; }, confirm(m){ preguntas.push(String(m)); return true; },
  open(){ return { document: { write(){}, close(){} } }; }, db: null, storage: null, firebase: undefined, innerWidth: 1440, innerHeight: 900, PG: {} };
ctx.MutationObserver = function(){ return { observe(){}, disconnect(){} }; }; ctx.IntersectionObserver = function(){ return { observe(){}, disconnect(){}, unobserve(){} }; };
ctx.ResizeObserver = function(){ return { observe(){}, disconnect(){} }; }; ctx.addEventListener = function(){}; ctx.removeEventListener = function(){};
ctx.matchMedia = function(){ return { matches: false, addListener(){}, addEventListener(){} }; }; ctx.getComputedStyle = function(){ return { getPropertyValue(){ return ''; } }; };
ctx.scrollTo = function(){}; ctx.history = { state: null, pushState(){}, replaceState(){}, back(){} }; ctx.window = ctx;
const archivos = [...src('admin.html').matchAll(/src="((?:assets|logic|modules)\/[^"?]+\.js)/g)].map(m => m[1]);
vm.createContext(ctx); vm.runInContext(archivos.map(f => src(f)).join('\n;\n'), ctx, { filename: 'app.js' });

// Lo que el sistema «escribe en la base» y lo que dice en pantalla queda aquí
const avisos = [], bitacora = [], motosGuardadas = [], credsGuardados = [];
ctx.toast = (m, t) => { avisos.push((t || 'info') + ':' + m); };
ctx.logActividad = (accion, modulo, id, det) => { bitacora.push({ accion, modulo, id, det: JSON.parse(JSON.stringify(det || {})) }); };
ctx.nav = () => {}; ctx.closeM = () => {}; ctx.setMicon = () => {}; ctx._puedeVender = () => true;
ctx.DB.saveMoto = o => { motosGuardadas.push(JSON.parse(JSON.stringify(o))); return Promise.resolve(true); };
ctx.DB.updateCred = (id, u) => { credsGuardados.push({ id, u: JSON.parse(JSON.stringify(u)) }); return Promise.resolve(true); };
ctx.DB.saveCliente = () => Promise.resolve(true); ctx.DB.updateCliente = () => Promise.resolve(true);
const S = ctx.S, dentro = expr => vm.runInContext(expr, ctx), espera = () => new Promise(r => setTimeout(r, 30));
const limpiar = () => { avisos.length = 0; bitacora.length = 0; motosGuardadas.length = 0; credsGuardados.length = 0; preguntas.length = 0; };
const admin = () => { S.currentUser = { uid: 'U-1', nombre: 'Luis de prueba', email: 'x@ejemplo.com', rol: 'Administrador', permisos: ['creditos', 'motos', 'contratos'] }; };
admin();
const RASTRO = ['placaAnterior', 'placaCorregidaPor', 'placaCorregidaEn', 'placaCorregidaDesde'];
const sinRastro = o => RASTRO.every(k => !(k in o));
const moto = (id, placa, mas) => Object.assign({ id, modelo: 'MATRIX 150', marca: 'EMPIRE', precio: 1400, precioBaseReal: 1400, estado: 'financiada', placa, vin: 'VIN-DE-LA-MOTO', serialMotor: 'MOTOR-MOTO', serialChasis: 'CHASIS-MOTO', color: 'NEGRO', anio: 2026, concesionarioId: 'CO-1' }, mas || {});
const cred = (id, motoId, placa, mas) => Object.assign({ id, cli: 'CLIENTE DE PRUEBA', clienteId: 'C-1', estado: 'activo', motoId, placa, modelo: 'MATRIX 150', vin: 'VIN-DEL-CREDITO', precio: 1400, precioBaseReal: 1400, ini: 600, fin: 800, total: 1500, cuotaQ: 83, cuota: 83, plazo: 9, totalCuotas: 18, pagado: 0, fecha: '2026-11-20', concesionarioId: 'CO-1' }, mas || {});
const datos = (motos, creds) => { S.motos = motos; S.creds = creds; S.clientes = [{ id: 'C-1', nombre: 'CLIENTE DE PRUEBA', cedula: 'V-12345678', tel: '0414-0000000' }]; S.pagos = []; S.concesionarios = [{ id: 'CO-1', nombre: 'SEDE DE PRUEBA' }]; limpiar(); };

(async () => {
  // ════════ 1. Cómo se comparan dos placas y a qué crédito pertenece una moto ════════
  const K = ctx.placaClave;
  ok('dos placas son la misma aunque una tenga espacios, guiones o minúsculas', K(' ab-1c 23d ') === 'AB1C23D' && K('AB1C23D') === K('ab1c.23d'));
  ok('«—», «N/A», «S/N» y vacío cuentan como «sin placa»', ['', '   ', null, undefined, '—', 'N/A', 's/n', '-', 'SIN'].every(v => K(v) === ''));
  datos([moto('M-1', 'AA123BC')], [cred('A', 'M-1', 'AA123BC'), cred('B', 'M-1', 'X', { estado: 'recuperado' }), cred('C', 'M-1', 'X', { estado: 'rechazado' }), cred('D', 'M-1', 'X', { eliminado: true }), cred('E', 'M-2', 'X')]);
  const de = id => ctx.placaCreditosDeMoto(id).map(c => c.id).join(',');
  ok('el crédito que lleva una moto es el vigente; el recuperado, el rechazado y el eliminado no cuentan', de('M-1') === 'A' && de('M-2') === 'E' && de('M-9') === '' && de(null) === '' && de('') === '');
  S.creds[0].estado = 'mora'; ok('...un crédito en mora sigue llevando su moto', de('M-1') === 'A');
  S.creds[0].estado = 'pendiente_revision'; ok('...y uno que espera aprobación también', de('M-1') === 'A');
  S.creds[0].estado = 'completado'; ok('...y el ya pagado («completado»): su carta de finiquito lleva la placa', de('M-1') === 'A');
  S.creds[0].estado = 'cancelado'; ok('un crédito cancelado (así queda el que se elimina o se rechaza) ya no lleva la moto', de('M-1') === '');
  S.creds[0].estado = 'recuperado'; ok('...ni una moto recuperada arrastra ningún crédito', de('M-1') === '');

  // ════════ 2. Del crédito a la ficha de la moto ════════
  const aMoto = (c, quiso) => ctx.placaLlevarAMoto(c, quiso);
  datos([moto('M-1', 'AA123BC')], [cred('A', 'M-1', 'AB1C23D')]);
  let r = aMoto(S.creds[0], false);
  ok('si nadie cambió ni escogió, dos placas que ya estaban distintas se quedan como están', r.hecho === false && S.motos[0].placa === 'AA123BC' && motosGuardadas.length === 0 && bitacora.length === 0 && sinRastro(S.motos[0]));
  r = aMoto(S.creds[0], true);
  ok('al corregirla en el crédito, la ficha de la moto queda con la misma placa', r.hecho === true && r.antes === 'AA123BC' && S.motos[0].placa === 'AB1C23D' && motosGuardadas.length === 1 && motosGuardadas[0].id === 'M-1' && motosGuardadas[0].placa === 'AB1C23D');
  ok('...con la anterior anotada, quién la cambió, cuándo y desde qué crédito', motosGuardadas[0].placaAnterior === 'AA123BC' && motosGuardadas[0].placaCorregidaPor === 'Luis de prueba' && /^\d{4}-\d\d-\d\dT/.test(motosGuardadas[0].placaCorregidaEn) && motosGuardadas[0].placaCorregidaDesde === 'crédito A');
  ok('...y queda en el registro de actividad', bitacora.length === 1 && bitacora[0].accion === 'placa_corregida' && bitacora[0].modulo === 'motos' && bitacora[0].id === 'M-1' && bitacora[0].det.antes === 'AA123BC' && bitacora[0].det.ahora === 'AB1C23D' && bitacora[0].det.credito === 'A');
  ok('...y el resto de la ficha de la moto no cambia (VIN, seriales, estado)', motosGuardadas[0].vin === 'VIN-DE-LA-MOTO' && motosGuardadas[0].serialMotor === 'MOTOR-MOTO' && motosGuardadas[0].serialChasis === 'CHASIS-MOTO' && motosGuardadas[0].estado === 'financiada');
  limpiar(); r = aMoto(S.creds[0], true);
  ok('si ya son la misma, no se escribe nada', r.hecho === false && motosGuardadas.length === 0 && bitacora.length === 0);
  datos([moto('M-1', 'AA-123-BC')], [cred('A', 'M-1', 'aa123bc')]); r = aMoto(S.creds[0], true);
  ok('...tampoco si solo cambian los guiones o las mayúsculas (la ya guardada no se toca)', r.hecho === false && S.motos[0].placa === 'AA-123-BC' && motosGuardadas.length === 0);
  datos([moto('M-1', 'AA123BC')], [cred('A', 'M-1', '')]); r = aMoto(S.creds[0], true);
  ok('una placa vacía en el crédito no borra la de la moto', r.hecho === false && S.motos[0].placa === 'AA123BC' && motosGuardadas.length === 0);
  datos([moto('M-1', '')], [cred('A', 'M-1', 'AB1C23D')]); r = aMoto(S.creds[0], true);
  ok('si la moto no tenía placa, recibe la del crédito y no se anota ninguna «anterior»', r.hecho === true && S.motos[0].placa === 'AB1C23D' && sinRastro(motosGuardadas[0]) && bitacora.length === 1);
  datos([moto('M-1', 'AA123BC')], [cred('A', 'M-1', 'AB1C23D'), cred('B', 'M-1', 'ZZ9Z99Z', { estado: 'mora' })]); r = aMoto(S.creds[0], true);
  ok('si otro crédito vigente lleva esa misma moto, no se copia (no se sabe de quién es la placa) y se dice', r.hecho === false && r.porque === 'otros' && r.otros.length === 1 && r.otros[0].id === 'B' && S.motos[0].placa === 'AA123BC' && motosGuardadas.length === 0);
  ok('...y que no se copió queda en el registro de actividad (el aviso en pantalla dura tres segundos)', bitacora.length === 1 && bitacora[0].accion === 'placa_no_copiada' && bitacora[0].modulo === 'motos' && bitacora[0].id === 'M-1' && bitacora[0].det.credito === 'A' && bitacora[0].det.otros.join(',') === 'B');
  datos([moto('M-1', 'AA123BC', { eliminado: true })], [cred('A', 'M-1', 'AB1C23D')]);
  ok('una moto eliminada no se toca; un crédito sin moto, tampoco', aMoto(S.creds[0], true).hecho === false && aMoto(cred('Z', null, 'AB1C23D'), true).hecho === false && aMoto(cred('Z', '', 'AB1C23D'), true).hecho === false && aMoto(null, true).hecho === false && motosGuardadas.length === 0);

  // ════════ 3. De la ficha de la moto a su crédito ════════
  const aCred = (m, quiso) => ctx.placaLlevarACredito(m, quiso);
  datos([moto('M-1', 'AB1C23D')], [cred('A', 'M-1', 'AA123BC')]);
  r = aCred(S.motos[0], false);
  ok('si nadie cambió ni escogió, el crédito se queda con la suya', r.hecho === false && S.creds[0].placa === 'AA123BC' && credsGuardados.length === 0 && bitacora.length === 0);
  const placaContratoAntes = ctx._docCtx('A').mPlaca;
  r = aCred(S.motos[0], true);
  ok('al corregirla en la ficha de la moto, el crédito queda con la misma placa (la que usa el contrato)', r.hecho === true && r.antes === 'AA123BC' && r.cred.id === 'A' && S.creds[0].placa === 'AB1C23D' && credsGuardados.length === 1 && credsGuardados[0].id === 'A' && credsGuardados[0].u.placa === 'AB1C23D');
  ok('...al crédito solo se le escribe la placa y lo anotado de la anterior: nada más', Object.keys(credsGuardados[0].u).sort().join(',') === ['placa'].concat(RASTRO).sort().join(',') && credsGuardados[0].u.placaAnterior === 'AA123BC' && credsGuardados[0].u.placaCorregidaPor === 'Luis de prueba' && credsGuardados[0].u.placaCorregidaDesde === 'moto M-1');
  ok('...y queda en el registro de actividad', bitacora.length === 1 && bitacora[0].accion === 'placa_corregida' && bitacora[0].modulo === 'creditos' && bitacora[0].id === 'A' && bitacora[0].det.antes === 'AA123BC' && bitacora[0].det.ahora === 'AB1C23D' && bitacora[0].det.moto === 'M-1');
  ok('...el contrato de ese crédito, que salía con la vieja, sale ahora con la corregida', placaContratoAntes === 'AA123BC' && ctx._docCtx('A').mPlaca === 'AB1C23D');
  datos([moto('M-1', '')], [cred('A', 'M-1', 'AA123BC')]); r = aCred(S.motos[0], true);
  ok('dejar la ficha de la moto sin placa NO se la quita al crédito (es la del contrato): no se escribe nada y se dice', r.hecho === false && r.porque === 'vacia' && r.creds.length === 1 && r.creds[0].id === 'A' && S.creds[0].placa === 'AA123BC' && credsGuardados.length === 0 && bitacora.length === 0);
  datos([moto('M-1', '—')], [cred('A', 'M-1', 'AA123BC')]);
  ok('...tampoco con un «—» o un «N/A» en la ficha', aCred(S.motos[0], true).porque === 'vacia' && S.creds[0].placa === 'AA123BC' && credsGuardados.length === 0);
  datos([moto('M-1', 'AB1C23D')], [cred('A', 'M-1', '')]); r = aCred(S.motos[0], true);
  ok('si el crédito no tenía placa, recibe la de la moto y no se anota ninguna «anterior»', r.hecho === true && S.creds[0].placa === 'AB1C23D' && Object.keys(credsGuardados[0].u).join(',') === 'placa');
  datos([moto('M-1', 'AB1C23D')], [cred('A', 'M-1', 'AA123BC', { estado: 'recuperado' }), cred('B', 'M-1', 'AA123BC', { estado: 'completado' })]); r = aCred(S.motos[0], true);
  ok('un crédito ya pagado sí recibe la corrección (carta de finiquito); el recuperado no se toca', r.hecho === true && r.cred.id === 'B' && S.creds[1].placa === 'AB1C23D' && S.creds[0].placa === 'AA123BC' && credsGuardados.length === 1);
  datos([moto('M-1', 'AB1C23D', { estado: 'disponible' })], [cred('A', 'M-1', 'AA123BC', { estado: 'cancelado' }), cred('B', 'M-1', 'ZZ9Z99Z', { estado: 'cancelado' })]); r = aCred(S.motos[0], true);
  ok('una moto de inventario cuyos créditos se eliminaron o rechazaron («cancelado») no escribe en ninguno ni avisa de nada', r.hecho === false && !r.porque && S.creds[0].placa === 'AA123BC' && S.creds[1].placa === 'ZZ9Z99Z' && credsGuardados.length === 0 && bitacora.length === 0);
  datos([moto('M-1', 'AB1C23D')], [cred('A', 'M-1', 'AA123BC'), cred('B', 'M-1', 'AA123BC', { estado: 'mora' })]); r = aCred(S.motos[0], true);
  ok('si la moto aparece en dos créditos vigentes, no se copia a ninguno y se dice', r.hecho === false && r.porque === 'varios' && r.creds.length === 2 && S.creds.every(c => c.placa === 'AA123BC') && credsGuardados.length === 0 && bitacora.length === 1 && bitacora[0].accion === 'placa_no_copiada' && bitacora[0].det.creditos.join(',') === 'A,B');
  datos([moto('M-1', 'AB1C23D')], []);
  ok('una moto sin crédito (inventario) no escribe nada', aCred(S.motos[0], true).hecho === false && credsGuardados.length === 0 && aCred(null, true).hecho === false);
  // El vendedor de concesionario: las Reglas de la base solo le dejan tocar un crédito que siga en revisión
  S.currentUser = { uid: 'U-VC', nombre: 'Vendedora de sede', rol: 'Vendedor Concesionario', permisos: ['creditos', 'motos'], concesionarioId: 'CO-1' };
  datos([moto('M-1', 'AB1C23D')], [cred('A', 'M-1', 'AA123BC')]); r = aCred(S.motos[0], true);
  ok('el vendedor de concesionario no cambia la placa de un crédito ya activo (la base se lo negaría): se le avisa', r.hecho === false && r.porque === 'permiso' && S.creds[0].placa === 'AA123BC' && credsGuardados.length === 0 && bitacora.length === 1 && bitacora[0].accion === 'placa_no_copiada' && bitacora[0].modulo === 'creditos' && bitacora[0].id === 'A');
  datos([moto('M-1', 'AB1C23D')], [cred('A', 'M-1', 'AA123BC', { estado: 'pendiente_revision' })]); r = aCred(S.motos[0], true);
  ok('...pero sí la de su solicitud que sigue en revisión', r.hecho === true && S.creds[0].placa === 'AB1C23D');
  admin();

  // ════════ 4. Las dos placas que ya estaban distintas: se muestran y la persona escoge ════════
  const dos = (c, m) => ctx.placaDosDe(c, m);
  ok('solo hay «dos placas» si las dos están puestas y no son la misma', dos(cred('A', 'M-1', 'AA123BC'), moto('M-1', 'AB1C23D')).cred === 'AA123BC' && dos(cred('A', 'M-1', 'AA123BC'), moto('M-1', 'AB1C23D')).moto === 'AB1C23D'
    && dos(cred('A', 'M-1', 'AA123BC'), moto('M-1', 'aa-123-bc')) === null && dos(cred('A', 'M-1', ''), moto('M-1', 'AB1C23D')) === null && dos(cred('A', 'M-1', 'AA123BC'), moto('M-1', '—')) === null && dos(null, moto('M-1', 'X')) === null);
  ok('si además no coinciden el VIN o los seriales, el recuadro lo advierte: puede que el crédito apunte a otra moto', (() => {
    const igual = { vin: 'VIN-DE-LA-MOTO', serialMotor: 'MOTOR-MOTO', serialChasis: 'CHASIS-MOTO' };
    const limpio = dos(cred('A', 'M-1', 'AA123BC', igual), moto('M-1', 'AB1C23D')), raro = dos(cred('A', 'M-1', 'AA123BC', Object.assign({}, igual, { serialMotor: 'OTRO-MOTOR' })), moto('M-1', 'AB1C23D'));
    ctx.placaDosFijar('x_placa', limpio); const t1 = ctx.placaDosHtml('x_placa', ''); ctx.placaDosFijar('x_placa', null);
    ctx.placaDosFijar('x_placa', raro); const t2 = ctx.placaDosHtml('x_placa', ''); ctx.placaDosFijar('x_placa', null);
    return limpio.otros === '' && !/Ojo:/.test(t1) && raro.otros === 'serial de motor' && /Ojo: tampoco coincide el serial de motor\. Puede que este crédito apunte a otra moto: revísalo en Créditos → «Reparar motos» antes de escoger\./.test(t2);
  })());
  pag = {}; ctx.placaDosFijar('m_placa', null);
  ok('sin dos placas no se pinta ningún recuadro, pero el sitio está debajo de la casilla', ctx.placaDosHtml('m_placa', 'X') === '' && /<div id="m_placa_dos"><\/div>$/.test(ctx.placaCampoHtml('m_placa', 'AA123BC')));
  ctx.placaDosFijar('m_placa', dos(cred('M-901', 'M-P2', 'AA123BC'), moto('M-P2', 'AB1C23D')));
  let h = ctx.placaCampoHtml('m_placa', 'AB1C23D');
  ok('con dos placas, debajo de la casilla salen las dos con de dónde es cada una', /Esta moto tiene guardadas dos placas distintas/.test(h) && /<b>AA123BC<\/b> · crédito M-901/.test(h) && /<b>AB1C23D<\/b> · ficha de la moto M-P2/.test(h) && /Si no escoges, cada una se queda como está/.test(h));
  ok('...cada una es un botón con la placa en data-placa y un onclick fijo (ningún dato dentro del onclick)', (h.match(/onclick="placaElegir\(this\)"/g) || []).length === 2 && /data-casilla="m_placa" data-placa="AA123BC" onclick="placaElegir\(this\)"/.test(h) && /data-casilla="m_placa" data-placa="AB1C23D" onclick="placaElegir\(this\)"/.test(h));
  // una placa guardada con código dentro no se cuela
  ctx.placaDosFijar('m_placa', null); ctx.placaDosFijar('m_placa', dos(cred('M-9\'x"<b>', 'M-P2', '"><img src=x onerror=alert(1)>'), moto('M-P2', "A');alert(2);('")));
  h = ctx.placaDosHtml('m_placa', '');
  ok('una placa o un número de crédito con código dentro salen como texto', !/<img/.test(h) && !/<b>M-9/.test(h) && /&lt;img src=x onerror=alert\(1\)&gt;/.test(h) && /data-placa="&quot;&gt;&lt;img/.test(h) && /data-placa="A&#39;\);alert\(2\);\(&#39;"/.test(h) && (h.match(/onclick="[^"]*"/g) || []).every(x => x === 'onclick="placaElegir(this)"'));
  // escoger
  ctx.placaDosFijar('m_placa', null); ctx.placaDosFijar('m_placa', dos(cred('M-901', 'M-P2', 'AA123BC'), moto('M-P2', 'AB1234O')));
  pag = {}; doc.getElementById('m_placa').value = 'AB1234O'; doc.getElementById('zona_m_placa').value = 'margarita';
  ok('antes de escoger, no consta ninguna elección', ctx.placaEligio('m_placa', 'AB1234O') === false && ctx.placaEligio('m_placa', 'AA123BC') === false);
  ctx.placaElegir({ dataset: { casilla: 'm_placa', placa: 'AA123BC' } });
  ok('al tocar una, va a la casilla, la lista de formato la sigue y queda anotado que se escogió', pag.m_placa.value === 'AA123BC' && pag.zona_m_placa.value === 'nacional' && ctx.placaEligio('m_placa', 'AA123BC') === true && ctx.placaEligio('m_placa', 'aa-123-bc') === true && ctx.placaEligio('m_placa', 'AB1234O') === false);
  ok('...y el recuadro marca la escogida y dice en qué queda', /class="btn btn-p btn-xs"[^>]*data-placa="AA123BC"[^>]*>✓ /.test(pag.m_placa_dos.innerHTML) && /class="btn btn-g btn-xs"[^>]*data-placa="AB1234O"/.test(pag.m_placa_dos.innerHTML) && /Al guardar, <b>AA123BC<\/b> queda en los dos sitios/.test(pag.m_placa_dos.innerHTML));
  ok('...la placa escogida pasa la revisión del formato aunque sea de las viejas (ya estaba guardada)', (() => { S.motos = [moto('M-P2', 'AB1234O')]; S.creds = [cred('M-901', 'M-P2', 'AA123BC')]; return ctx.placaRevisarCampo('m_placa') === '' && pag.m_placa.value === 'AA123BC'; })());
  pag.m_placa.value = 'ZZ9Z99Z'; ctx.placaSync('m_placa');
  ok('si después escribe otra, lo escogido deja de contar y el recuadro vuelve a como estaba', ctx.placaEligio('m_placa', 'ZZ9Z99Z') === false && !/✓ /.test(pag.m_placa_dos.innerHTML) && /Si escribes otra, esa queda en los dos sitios/.test(pag.m_placa_dos.innerHTML));
  ctx.placaDosFijar('m_placa', dos(cred('M-901', 'M-P2', 'AA123BC'), moto('M-P2', 'AB1234O')));
  ok('volver a pintar las mismas dos placas no borra lo escogido (el paso 3 se repinta al ir y venir)', ctx.placaEligio('m_placa', 'AA123BC') === true);
  ctx.placaDosFijar('m_placa', dos(cred('M-901', 'M-P2', 'AA123BC'), moto('M-P2', 'CD5678O')));
  ok('...pero si las placas guardadas ya son otras, se empieza de nuevo', ctx.placaEligio('m_placa', 'AA123BC') === false);
  ctx.placaElegir({ dataset: { casilla: 'no_existe', placa: 'X' } });
  ok('un clic sobre una casilla que no tiene dos placas no hace nada', ctx.placaEligio('no_existe', 'X') === false);
  ctx.placaDosFijar('m_placa', null);

  // ════════ 5. La solicitud: el paso 3 ya no pisa la placa con la de la ficha de la moto ════════
  const sel = id => ({ value: id, selectedIndex: 0, options: [{ getAttribute(){ return '1400'; }, text: 'MATRIX 150 — $1.400' }] });
  const abrirEdicion = id => { pag = {}; ctx.window._wzEditando = null; ctx.editarCredSinFirma(id); };
  const paso3 = (valorCasilla) => { dentro('WZ.step = 3'); if (valorCasilla !== undefined) doc.getElementById('wz_placa').value = valorCasilla; else doc.getElementById('wz_placa').value = ctx.WZ.wz_placa || ''; ctx._wzPickMotoInv(sel(ctx.WZ.motoInvId)); };
  datos([moto('M-P2', 'AA123BC'), moto('M-P3', 'CD5678O'), moto('M-P4', '')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  abrirEdicion('M-901');
  ok('«Editar solicitud» abre con la placa del CRÉDITO en la casilla', ctx.window._wzEditando === 'M-901' && ctx.WZ.wz_placa === 'AB1C23D' && ctx.WZ.placa === 'AB1C23D' && String(ctx.WZ.motoInvId) === 'M-P2');
  paso3();
  ok('al pintarse el paso 3 la casilla conserva la placa del crédito: ya no entra la de la ficha de la moto', pag.wz_placa.value === 'AB1C23D' && ctx.WZ.placa === 'AB1C23D' && ctx.WZ.wz_placa === 'AB1C23D');
  ok('...los demás datos de la moto siguen viniendo de su ficha, como antes (VIN, seriales)', ctx.WZ.vin === 'VIN-DE-LA-MOTO' && ctx.WZ.serialMotor === 'MOTOR-MOTO' && ctx.WZ.serialChasis === 'CHASIS-MOTO');
  ok('...y como las dos placas ya estaban distintas, debajo salen las dos para escoger', /<b>AB1C23D<\/b> · crédito M-901/.test(pag.wz_placa_dos.innerHTML) && /<b>AA123BC<\/b> · ficha de la moto M-P2/.test(pag.wz_placa_dos.innerHTML));
  // la persona corrige la placa, sigue al paso 4 y vuelve al 3
  pag.wz_placa.value = 'ZZ9Z99Z'; dentro("WZ.placa = 'ZZ9Z99Z'; WZ.wz_placa = 'ZZ9Z99Z'; WZ.step = 4;"); paso3('ZZ9Z99Z');
  ok('volver del paso 4 al 3 deja la placa que la persona acababa de escribir (antes regresaba la de la moto)', pag.wz_placa.value === 'ZZ9Z99Z' && ctx.WZ.placa === 'ZZ9Z99Z');
  paso3('');
  ok('con la casilla vacía vuelve la placa del CRÉDITO, no la de la ficha de la moto (si no, al guardar cambiaba sola)', pag.wz_placa.value === 'AB1C23D' && ctx.WZ.placa === 'AB1C23D' && ctx.WZ.wz_placa === 'AB1C23D');
  paso3('—');
  ok('...igual si en la casilla hay un «—»', pag.wz_placa.value === 'AB1C23D' && ctx.WZ.placa === 'AB1C23D');
  // otra moto: sus datos, no los de la anterior
  doc.getElementById('wz_placa').value = 'ZZ9Z99Z'; ctx._wzPickMotoInv(sel('M-P3'));
  ok('al escoger OTRA moto la casilla trae la placa de esa moto (no arrastra la anterior) y la lista la sigue', pag.wz_placa.value === 'CD5678O' && ctx.WZ.placa === 'CD5678O' && String(ctx.WZ.motoInvId) === 'M-P3' && pag.zona_wz_placa.value === 'margarita');
  ok('...y el recuadro de las dos placas se quita: ya no es la moto que el crédito tenía', pag.wz_placa_dos.innerHTML === '');
  ctx._wzPickMotoInv(sel('M-P2'));
  ok('...al regresar a la moto que el crédito tenía vuelve la placa del CRÉDITO (no la de la ficha) y el recuadro de las dos', pag.wz_placa.value === 'AB1C23D' && ctx.WZ.placa === 'AB1C23D' && /ficha de la moto M-P2/.test(pag.wz_placa_dos.innerHTML) && !ctx.placaEligio('wz_placa', 'AB1C23D'));
  ctx._wzPickMotoInv(sel(''));
  ok('al quitar la moto («Ninguna») la casilla queda vacía y el recuadro se quita', pag.wz_placa.value === '' && ctx.WZ.placa === '' && ctx.WZ.motoInvId === null && pag.wz_placa_dos.innerHTML === '');
  ctx._wzPickMotoInv(sel('M-P2'));
  ok('...y al volver a escoger su moto, otra vez la placa del crédito con el recuadro', pag.wz_placa.value === 'AB1C23D' && ctx.WZ.placa === 'AB1C23D' && /ficha de la moto M-P2/.test(pag.wz_placa_dos.innerHTML));
  ctx._wzPickMotoInv(sel('M-P4'));
  ok('si la moto nueva no tiene placa, la casilla queda vacía', pag.wz_placa.value === '' && ctx.WZ.placa === '');
  // sin diferencias no hay recuadro
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AA123BC')]); abrirEdicion('M-901'); paso3();
  ok('si el crédito y la moto tienen la misma placa no sale ningún recuadro', pag.wz_placa.value === 'AA123BC' && pag.wz_placa_dos.innerHTML === '');
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', '')]); abrirEdicion('M-901'); paso3();
  ok('si el crédito no tiene placa y la moto sí, la casilla trae la de la moto y tampoco hay recuadro', pag.wz_placa.value === 'AA123BC' && pag.wz_placa_dos.innerHTML === '');
  const BORRADOR = { wizardDraft: { placa: 'AA123BC', wz_placa: 'AA123BC', motoInvId: 'M-P2' } };
  datos([moto('M-P2', 'ZZ9Z99Z')], [cred('M-901', 'M-P2', 'AB1C23D', BORRADOR)]); abrirEdicion('M-901'); paso3();
  ok('la placa que quedó en el borrador viejo del crédito no revive: manda la que el crédito tiene guardada', ctx.WZ.wz_placa === 'AB1C23D' && pag.wz_placa.value === 'AB1C23D' && ctx.WZ.placa === 'AB1C23D');
  datos([moto('M-P2', 'ZZ9Z99Z')], [cred('M-901', 'M-P2', '', BORRADOR)]); abrirEdicion('M-901');
  ok('un crédito SIN placa cuya moto sí tiene no abre con la del borrador viejo en la casilla', !ctx.WZ.wz_placa && !ctx.WZ.placa);
  paso3();
  ok('...en el paso 3 entra la de la ficha de la moto, como siempre', pag.wz_placa.value === 'ZZ9Z99Z' && ctx.WZ.placa === 'ZZ9Z99Z' && pag.wz_placa_dos.innerHTML === '');
  datos([moto('M-P2', '')], [cred('M-901', 'M-P2', '', BORRADOR)]); abrirEdicion('M-901'); paso3();
  ok('...y si la moto tampoco tiene placa, la del borrador se sigue ofreciendo (como antes)', pag.wz_placa.value === 'AA123BC' && ctx.WZ.placa === 'AA123BC');
  ctx._wzClose();
  // una solicitud NUEVA
  datos([moto('M-P2', 'AA123BC', { estado: 'disponible' })], []); pag = {}; ctx.window._wzEditando = null; ctx.openAddCred('M-P2');
  doc.getElementById('wz_placa').value = ''; dentro('WZ.step = 3'); ctx._wzPickMotoInv(sel('M-P2'));
  ok('en una solicitud nueva, al escoger la moto del inventario entra su placa (como siempre)', pag.wz_placa.value === 'AA123BC' && ctx.WZ.placa === 'AA123BC' && pag.wz_placa_dos.innerHTML === '');
  pag.wz_placa.value = 'ZZ9Z99Z'; ctx._wzPickMotoInv(sel('M-P2'));
  ok('...y si el vendedor la corrige y vuelve del paso 4, no se le pisa', pag.wz_placa.value === 'ZZ9Z99Z' && ctx.WZ.placa === 'ZZ9Z99Z');
  ctx._wzClose();
  pag = {}; ctx.openAddCred(); doc.getElementById('wz_placa').value = 'ZZ9Z99Z'; dentro('WZ.step = 3'); ctx._wzPickMotoInv(sel('M-P2'));
  ok('...al escoger una moto por PRIMERA vez entra la placa de su ficha aunque hubiera algo escrito (como siempre)', pag.wz_placa.value === 'AA123BC' && ctx.WZ.placa === 'AA123BC');
  ctx._wzClose();

  // ════════ 6. Guardar «Editar solicitud» ════════
  // Lo que hace el asistente antes de guardar: en el paso 3 la persona deja la placa en la casilla y sigue al 4
  const editarYGuardar = async (credId, hacer) => {
    abrirEdicion(credId); paso3();
    if (hacer) hacer();
    dentro("WZ.placa = document.getElementById('wz_placa').value; WZ.wz_placa = WZ.placa; WZ.step = 4;");
    limpiar(); ctx._wzGuardar(); await espera();
  };
  const credGuardado = id => credsGuardados.filter(x => x.id === id).pop();
  const escribir = v => () => { pag.wz_placa.value = v; ctx.placaSync('wz_placa'); };
  const escoger = v => () => ctx.placaElegir({ dataset: { casilla: 'wz_placa', placa: v } });

  // a) El caso de la revisión: crédito y moto con AA123BC, se corrige a AB1C23D
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AA123BC')]);
  await editarYGuardar('M-901', escribir('AB1C23D'));
  let g = credGuardado('M-901');
  ok('se guardó la edición', !!g && avisos.some(a => /Solicitud actualizada correctamente/.test(a)));
  ok('al corregir la placa en «Editar solicitud», el crédito queda con la nueva y con la anterior anotada', !!g && g.u.placa === 'AB1C23D' && S.creds[0].placa === 'AB1C23D' && g.u.placaAnterior === 'AA123BC' && g.u.placaCorregidaPor === 'Luis de prueba' && g.u.placaCorregidaDesde === 'Editar solicitud');
  let gm = motosGuardadas.filter(m => m.id === 'M-P2').pop();
  ok('...y la ficha de la moto también: ya no quedan dos placas', S.motos[0].placa === 'AB1C23D' && !!gm && gm.placa === 'AB1C23D' && gm.placaAnterior === 'AA123BC' && gm.placaCorregidaDesde === 'crédito M-901');
  ok('...se avisa en pantalla y queda en el registro de actividad (del crédito y de la moto)', avisos.some(a => /^success:Placa AB1C23D: quedó también en la ficha de la moto M-P2 \(antes AA123BC\)$/.test(a)) && bitacora.filter(b => b.accion === 'placa_corregida').map(b => b.modulo).sort().join(',') === 'creditos,motos');
  ok('...el contrato ya no tiene de qué avisar: las dos coinciden', (() => { avisos.length = 0; ctx._avisarSerialesContrato('M-901'); return !avisos.some(a => /placa/.test(a)); })());
  // la siguiente edición ya no devuelve la vieja
  await editarYGuardar('M-901');
  g = credGuardado('M-901');
  ok('la siguiente edición (sin tocar la placa) NO devuelve la vieja: el crédito sigue con la corregida', pag.wz_placa.value === 'AB1C23D' && !!g && g.u.placa === 'AB1C23D' && S.creds[0].placa === 'AB1C23D' && S.motos[0].placa === 'AB1C23D' && !('placaAnterior' in g.u));
  ok('...y no se anota ninguna corrección que no hubo', bitacora.filter(b => b.accion === 'placa_corregida').length === 0 && S.motos[0].placaAnterior === 'AA123BC' && S.creds[0].placaAnterior === 'AA123BC');

  // b) Ya estaban distintas y nadie escoge: no cambia nada
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  await editarYGuardar('M-901');
  g = credGuardado('M-901');
  ok('dos placas que ya estaban distintas: si nadie escoge, al guardar cada una se queda como está', !!g && g.u.placa === 'AB1C23D' && S.creds[0].placa === 'AB1C23D' && S.motos[0].placa === 'AA123BC' && !('placaAnterior' in g.u) && sinRastro(S.motos[0]) && bitacora.filter(b => b.accion === 'placa_corregida').length === 0 && !avisos.some(a => /Placa /.test(a)));
  // c) escoge la del crédito
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  await editarYGuardar('M-901', escoger('AB1C23D'));
  ok('...si escoge la del crédito, la ficha de la moto pasa a esa (con la suya anotada como anterior)', S.creds[0].placa === 'AB1C23D' && S.motos[0].placa === 'AB1C23D' && S.motos[0].placaAnterior === 'AA123BC' && !('placaAnterior' in credGuardado('M-901').u));
  // d) escoge la de la moto
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  await editarYGuardar('M-901', escoger('AA123BC'));
  g = credGuardado('M-901');
  ok('...si escoge la de la ficha de la moto, el crédito pasa a esa (con la suya anotada) y la moto no cambia', !!g && g.u.placa === 'AA123BC' && g.u.placaAnterior === 'AB1C23D' && S.creds[0].placa === 'AA123BC' && S.motos[0].placa === 'AA123BC' && sinRastro(S.motos[0]));
  // e) escribe una tercera
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  await editarYGuardar('M-901', escribir('ZZ9Z99Z'));
  ok('...y si escribe otra distinta de las dos, esa queda en los dos sitios', S.creds[0].placa === 'ZZ9Z99Z' && S.motos[0].placa === 'ZZ9Z99Z' && S.creds[0].placaAnterior === 'AB1C23D' && S.motos[0].placaAnterior === 'AA123BC');
  // f) escoge y después escribe otra cosa igual a la que ya tenía el crédito: lo escogido ya no cuenta
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  await editarYGuardar('M-901', () => { escoger('AA123BC')(); escribir('AB1C23D')(); });
  ok('...si escoge una y después vuelve a dejar la que tenía, no cambia nada', S.creds[0].placa === 'AB1C23D' && S.motos[0].placa === 'AA123BC' && sinRastro(S.motos[0]));

  // f2) los tres caminos que encontró la revisión: nadie escoge, pero la casilla pasa por «vacía»
  datos([moto('M-P2', 'AA123BC'), moto('M-P3', 'CD5678O', { estado: 'disponible' })], [cred('M-901', 'M-P2', 'AB1C23D')]);
  const nadaCambio = () => { const u = credGuardado('M-901'); return !!u && String(u.u.motoId) === 'M-P2' && u.u.placa === 'AB1C23D' && !('placaAnterior' in u.u) && S.creds[0].placa === 'AB1C23D' && S.motos[0].placa === 'AA123BC' && sinRastro(S.motos[0]) && S.motos[1].placa === 'CD5678O' && bitacora.filter(b => /^placa_/.test(b.accion)).length === 0; };
  await editarYGuardar('M-901', () => { pag.wz_placa.value = ''; dentro("WZ.placa = ''; WZ.wz_placa = ''; WZ.step = 4;"); paso3(''); });
  ok('...si vacía la casilla, va al paso 4, vuelve al 3 y guarda, tampoco cambia nada', nadaCambio());
  await editarYGuardar('M-901', () => { ctx._wzPickMotoInv(sel('M-P3')); ctx._wzPickMotoInv(sel('M-P2')); });
  ok('...ni si escoge otra moto, regresa a la suya y guarda', nadaCambio());
  await editarYGuardar('M-901', () => { ctx._wzPickMotoInv(sel('')); ctx._wzPickMotoInv(sel('M-P2')); });
  ok('...ni si escoge «Ninguna», vuelve a escoger la suya y guarda', nadaCambio());
  // f3) deshacer una corrección equivocada de una placa de formato viejo
  datos([moto('M-P2', 'VIEJA01')], [cred('M-901', 'M-P2', 'VIEJA01')]);
  await editarYGuardar('M-901', escribir('AB1C23D'));
  ok('después de una corrección, la placa anterior (aunque sea de formato viejo) se puede volver a poner: sigue contando como ya guardada', S.creds[0].placa === 'AB1C23D' && S.motos[0].placa === 'AB1C23D' && ctx.placaYaGuardada('VIEJA01') === true && ctx.placaError('VIEJA01', 'nacional') === '' && ctx.placaError('vieja-01', 'nacional') === '' && ctx.placaError('OTRA999', 'nacional') !== '');
  let errFormato = null, errOtra = null;
  await editarYGuardar('M-901', () => { escribir('OTRA999')(); errOtra = ctx.placaRevisarCampo('wz_placa'); escribir('VIEJA01')(); errFormato = ctx.placaRevisarCampo('wz_placa'); });
  ok('...al volver a ponerla pasa la revisión de formato del paso 3 (una inventada no) y queda otra vez en los dos sitios', errFormato === '' && /no tiene el formato/.test(errOtra) && S.creds[0].placa === 'VIEJA01' && S.motos[0].placa === 'VIEJA01' && S.creds[0].placaAnterior === 'AB1C23D' && S.motos[0].placaAnterior === 'AB1C23D');
  // f4) el borrador viejo no pisa la placa de la moto (segunda pasada de la revisión)
  datos([moto('M-P2', 'ZZ9Z99Z')], [cred('M-901', 'M-P2', '', { wizardDraft: { placa: 'AA123BC', wz_placa: 'AA123BC', motoInvId: 'M-P2' } })]);
  await editarYGuardar('M-901');
  ok('un crédito sin placa con un borrador viejo: al guardar sin tocar nada toma la de la ficha de la moto, y la moto no cambia', credGuardado('M-901').u.placa === 'ZZ9Z99Z' && S.creds[0].placa === 'ZZ9Z99Z' && S.motos[0].placa === 'ZZ9Z99Z' && sinRastro(S.motos[0]) && !bitacora.some(b => b.modulo === 'motos' && /^placa_/.test(b.accion)));

  // g) casilla vacía con la misma moto: el crédito no pierde su placa (como antes)
  datos([moto('M-P2', '')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  await editarYGuardar('M-901', escribir(''));
  g = credGuardado('M-901');
  ok('con la misma moto, dejar la casilla vacía no borra la placa del crédito (igual que antes)', !!g && g.u.placa === 'AB1C23D' && S.creds[0].placa === 'AB1C23D' && S.motos[0].placa === '' && motosGuardadas.every(m => m.placa === ''));
  // h) cambia a otra moto que no tiene placa: el crédito no se queda con la de la moto anterior
  datos([moto('M-P2', 'AA123BC'), moto('M-P4', '', { estado: 'disponible' })], [cred('M-901', 'M-P2', 'AA123BC')]);
  await editarYGuardar('M-901', () => ctx._wzPickMotoInv(sel('M-P4')));
  g = credGuardado('M-901');
  ok('si el crédito pasa a OTRA moto que no tiene placa, no se queda con la placa de la moto anterior', !!g && String(g.u.motoId) === 'M-P4' && g.u.placa === '' && S.creds[0].placa === '' && g.u.placaAnterior === 'AA123BC');
  ok('...ni se le pone a la moto nueva la placa de la anterior', S.motos[1].placa === '' && S.motos[0].placa === 'AA123BC' && motosGuardadas.filter(m => m.id === 'M-P4').every(m => m.placa === ''));
  // i) cambia a otra moto y corrige su placa
  datos([moto('M-P2', 'AA123BC'), moto('M-P3', 'CD5678O', { estado: 'disponible' })], [cred('M-901', 'M-P2', 'AA123BC')]);
  await editarYGuardar('M-901', () => { ctx._wzPickMotoInv(sel('M-P3')); });
  ok('si pasa a OTRA moto que sí tiene placa, el crédito toma la de esa moto y la moto no se toca', S.creds[0].placa === 'CD5678O' && S.motos[1].placa === 'CD5678O' && sinRastro(S.motos[1]) && S.motos[0].placa === 'AA123BC');
  // j) la moto también está en otro crédito vigente
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AA123BC'), cred('M-902', 'M-P2', 'AA123BC', { estado: 'mora' })]);
  await editarYGuardar('M-901', escribir('AB1C23D'));
  ok('si la moto está también en otro crédito vigente, la placa no se copia a la moto y se avisa', S.creds[0].placa === 'AB1C23D' && S.motos[0].placa === 'AA123BC' && S.creds[1].placa === 'AA123BC' && avisos.some(a => /^warn:La placa no se copió a la ficha de la moto M-P2: esa moto también está en el crédito M-902/.test(a)));

  // ════════ 7. Guardar la ficha de la moto ════════
  const editarMoto = async (id, placa, hacer) => {
    pag = {}; ctx.openAddMoto(id);
    const m = S.motos.find(x => x.id === id);
    const pon = (k, v) => { doc.getElementById(k).value = v == null ? '' : String(v); };
    pon('m_mod_sel', m.modelo); pon('m_pr', m.precio); pon('m_precio_base', m.precioBaseReal); pon('m_plan_mode', 'global'); pon('m_marca', m.marca); pon('m_color', m.color); pon('m_anio', m.anio);
    pon('m_vin', m.vin); pon('m_serial_motor', m.serialMotor); pon('m_serial_chasis', m.serialChasis); pon('m_est', m.estado); pon('m_placa', m.placa); pon('zona_m_placa', ctx.placaZonaDe(m.placa));
    if (placa !== undefined) { pon('m_placa', placa); ctx.placaSync('m_placa', true); }
    if (hacer) hacer();
    limpiar(); const res = S.saveFn(); if (res && res.then) await res; await espera();
  };
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AA123BC')]);
  await editarMoto('M-P2', 'AB1C23D');
  gm = motosGuardadas.filter(m => m.id === 'M-P2').pop(); g = credGuardado('M-901');
  ok('al corregir la placa en la ficha de la moto, la moto queda con la nueva y la anterior anotada', !!gm && gm.placa === 'AB1C23D' && gm.placaAnterior === 'AA123BC' && gm.placaCorregidaPor === 'Luis de prueba' && gm.placaCorregidaDesde === 'ficha de la moto' && S.motos[0].placa === 'AB1C23D');
  ok('...y el crédito de esa moto también (antes el contrato seguía con la vieja)', !!g && g.u.placa === 'AB1C23D' && g.u.placaAnterior === 'AA123BC' && g.u.placaCorregidaDesde === 'moto M-P2' && S.creds[0].placa === 'AB1C23D' && Object.keys(g.u).length === 5);
  ok('...se avisa en la misma línea de «Moto actualizada»', avisos.some(a => /^success:Moto actualizada · la placa AB1C23D quedó también en el crédito M-901 \(antes AA123BC\)$/.test(a)));
  ok('...y queda en el registro de actividad de los dos', bitacora.filter(b => b.accion === 'placa_corregida').map(b => b.modulo).sort().join(',') === 'creditos,motos');
  // guardar otra cosa de la ficha no toca la placa de nadie ni pierde lo anotado
  await editarMoto('M-P2', undefined, () => { doc.getElementById('m_color').value = 'ROJO'; });
  gm = motosGuardadas.filter(m => m.id === 'M-P2').pop();
  ok('guardar otro cambio de la ficha (el color) no toca la placa del crédito', !!gm && gm.color === 'ROJO' && gm.placa === 'AB1C23D' && credsGuardados.length === 0 && bitacora.length === 0 && avisos.some(a => /^success:Moto actualizada$/.test(a)));
  ok('...ni pierde lo anotado de la corrección anterior (esta ficha se guarda entera)', gm.placaAnterior === 'AA123BC' && gm.placaCorregidaDesde === 'ficha de la moto' && gm.placaCorregidaPor === 'Luis de prueba' && !!gm.placaCorregidaEn);
  // ya estaban distintas
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  pag = {}; ctx.openAddMoto('M-P2');
  ok('si ya estaban distintas, la ficha de la moto también muestra las dos para escoger', /<b>AB1C23D<\/b> · crédito M-901/.test(pag.mbd.innerHTML) && /<b>AA123BC<\/b> · ficha de la moto M-P2/.test(pag.mbd.innerHTML));
  await editarMoto('M-P2');
  ok('...si nadie escoge, guardar la ficha no cambia ninguna de las dos', S.motos[0].placa === 'AA123BC' && S.creds[0].placa === 'AB1C23D' && credsGuardados.length === 0 && sinRastro(motosGuardadas[0]));
  await editarMoto('M-P2', undefined, () => ctx.placaElegir({ dataset: { casilla: 'm_placa', placa: 'AA123BC' } }));
  ok('...si escoge la de la ficha de la moto, el crédito pasa a esa', S.motos[0].placa === 'AA123BC' && S.creds[0].placa === 'AA123BC' && credGuardado('M-901').u.placaAnterior === 'AB1C23D' && sinRastro(motosGuardadas[0]));
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AB1C23D')]);
  await editarMoto('M-P2', undefined, () => ctx.placaElegir({ dataset: { casilla: 'm_placa', placa: 'AB1C23D' } }));
  ok('...si escoge la del crédito, la moto pasa a esa y el crédito no se toca', S.motos[0].placa === 'AB1C23D' && S.motos[0].placaAnterior === 'AA123BC' && S.creds[0].placa === 'AB1C23D' && credsGuardados.length === 0);
  // dejar la ficha sin placa
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AA123BC', { wizardDraft: { placa: 'AA123BC', wz_placa: 'AA123BC', motoInvId: 'M-P2' } })]);
  await editarMoto('M-P2', '');
  ok('dejar la ficha de la moto sin placa no se la quita al crédito (el contrato la sigue teniendo), y se dice', S.motos[0].placa === '' && S.creds[0].placa === 'AA123BC' && credsGuardados.length === 0 && ctx._docCtx('M-901').mPlaca === 'AA123BC' && avisos.some(a => /^success:Moto actualizada · el crédito M-901 conserva su placa AA123BC$/.test(a)));
  abrirEdicion('M-901'); paso3();
  ok('...y en la siguiente «Editar solicitud» la casilla sigue con la placa del crédito', pag.wz_placa.value === 'AA123BC' && ctx.WZ.placa === 'AA123BC');
  ctx._wzClose();
  // una moto de inventario con un crédito eliminado
  datos([moto('M-P2', 'AA123BC', { estado: 'disponible' })], [cred('M-901', 'M-P2', 'AB1C23D', { estado: 'cancelado' })]);
  ok('una moto de inventario con un crédito eliminado o rechazado («cancelado») no muestra el recuadro de las dos placas', (() => { pag = {}; ctx.openAddMoto('M-P2'); return !/dos placas distintas/.test(pag.mbd.innerHTML); })());
  await editarMoto('M-P2', 'ZZ9Z99Z', () => { doc.getElementById('m_est').value = 'disponible'; });
  ok('...ni le escribe la corrección a ese crédito', S.motos[0].placa === 'ZZ9Z99Z' && S.creds[0].placa === 'AB1C23D' && credsGuardados.length === 0 && avisos.some(a => /^success:Moto actualizada$/.test(a)));
  // el vendedor de concesionario
  S.currentUser = { uid: 'U-VC', nombre: 'Vendedora de sede', rol: 'Vendedor Concesionario', permisos: ['creditos', 'motos'], concesionarioId: 'CO-1' };
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AA123BC')]);
  await editarMoto('M-P2', 'AB1C23D');
  ok('el vendedor de concesionario: su moto se guarda, el crédito ya activo no se toca, se le avisa y queda en el registro', S.motos[0].placa === 'AB1C23D' && S.creds[0].placa === 'AA123BC' && credsGuardados.length === 0 && avisos.some(a => /^warn:La placa del crédito M-901 no se cambió: ese crédito ya no está en revisión/.test(a)) && bitacora.some(b => b.accion === 'placa_no_copiada' && b.id === 'M-901'));
  admin();
  // una moto nueva
  datos([], [cred('M-901', 'M-P2', 'AA123BC')]);
  ok('abrir «Nueva unidad» no trae ningún recuadro de otra moto', (() => { pag = {}; ctx.openAddMoto(); return !/dos placas distintas/.test(pag.mbd.innerHTML); })());
  // dos créditos vigentes con la misma moto
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AA123BC'), cred('M-902', 'M-P2', 'AA123BC', { estado: 'mora' })]);
  await editarMoto('M-P2', 'AB1C23D');
  ok('si la moto aparece en dos créditos vigentes, se guarda la moto, no se toca ningún crédito y se avisa', S.motos[0].placa === 'AB1C23D' && S.creds.every(c => c.placa === 'AA123BC') && credsGuardados.length === 0 && avisos.some(a => /^warn:Esta moto aparece en más de un crédito \(M-901, M-902\): la placa no se copió a ninguno/.test(a)));

  // ════════ 7b. Un crédito NUEVO con una moto del inventario ════════
  const nuevos = []; ctx.DB.crearCred = o => { nuevos.push(JSON.parse(JSON.stringify(o))); return Promise.resolve(true); };
  const nuevaSolicitud = async placa => {
    pag = {}; ctx.window._wzEditando = null; ctx.openAddCred('M-P2');
    dentro("WZ.nom='CLIENTE NUEVO'; WZ.wz_nom=WZ.nom; WZ.ci='V-20111222'; WZ.wz_ci=WZ.ci; WZ.tel='0414-5550000'; WZ.wz_tel=WZ.tel; WZ.step = 3;");
    doc.getElementById('wz_placa').value = ''; ctx._wzPickMotoInv(sel('M-P2'));
    if (placa !== undefined) pag.wz_placa.value = placa;
    dentro("WZ.placa = document.getElementById('wz_placa').value; WZ.wz_placa = WZ.placa; WZ.vin = 'VIN-ESCRITO-A-MANO'; WZ.step = 4; WZ.precio = 0;");
    limpiar(); nuevos.length = 0; ctx._wzGuardar(); await espera(); await espera();
  };
  datos([moto('M-P2', 'AA123BC', { estado: 'disponible' })], []);
  await nuevaSolicitud();
  ok('un crédito nuevo se guarda con la placa de la moto del inventario y la moto no cambia', nuevos.length === 1 && nuevos[0].placa === 'AA123BC' && String(nuevos[0].motoId) === 'M-P2' && S.motos[0].placa === 'AA123BC' && sinRastro(S.motos[0]) && S.motos[0].estado === 'financiada');
  datos([moto('M-P2', 'AA123BC', { estado: 'disponible' })], []);
  await nuevaSolicitud('ZZ9Z99Z');
  ok('...si el vendedor corrige la placa en la solicitud, la moto queda con la nueva y la anterior anotada', nuevos.length === 1 && nuevos[0].placa === 'ZZ9Z99Z' && S.motos[0].placa === 'ZZ9Z99Z' && S.motos[0].placaAnterior === 'AA123BC' && S.motos[0].placaCorregidaDesde === 'crédito ' + nuevos[0].id && bitacora.some(b => b.accion === 'placa_corregida' && b.modulo === 'motos' && b.det.antes === 'AA123BC'));
  ok('...y el VIN escrito en la solicitud sigue sin pisar el de la moto (punto 29): va al crédito, no a la ficha', S.motos[0].vin === 'VIN-DE-LA-MOTO' && nuevos[0].vin === 'VIN-ESCRITO-A-MANO');
  datos([moto('M-P2', 'AA123BC', { estado: 'disponible' })], []);
  await nuevaSolicitud('N/A');
  ok('...un «N/A» escrito en la casilla no le borra la placa a la moto', nuevos.length === 1 && S.motos[0].placa === 'AA123BC' && sinRastro(S.motos[0]));
  datos([moto('M-P2', 'AA123BC', { estado: 'disponible' })], []);
  await nuevaSolicitud('');
  ok('...ni dejarla vacía', nuevos.length === 1 && S.motos[0].placa === 'AA123BC' && sinRastro(S.motos[0]));

  // ════════ 8. Lo que no cambia ════════
  const creditosSrc = src('logic/creditos.js'), motosSrc = src('logic/motos.js'), contratosSrc = src('logic/contratos.js');
  ok('el formato de placas del 30-nov sigue igual: una nueva mal escrita no pasa, una ya guardada sí', (() => { S.motos = [moto('M-1', 'VIEJA-01')]; S.creds = []; return ctx.placaError('MALA', 'nacional') !== '' && ctx.placaError('VIEJA-01', 'nacional') === '' && ctx.placaError('AB1C23D', 'nacional') === ''; })());
  ok('los seriales y el VIN no se copian solos: en el guardado de la edición la moto solo recibe la placa', !/placaLlevarAMoto[\s\S]{0,400}(serialMotor|serialChasis|\.vin)/.test(motosSrc.slice(motosSrc.indexOf('function placaLlevarAMoto'), motosSrc.indexOf('function placaLlevarACredito'))));
  ok('en un crédito nuevo el VIN que se escribe sigue sin pisar el de la moto (punto 29)', /if\(WZ\.vin && \(typeof _datoReal==='function' \? !_datoReal\(S\.motos\[mi\]\.vin\) : !S\.motos\[mi\]\.vin\)\) S\.motos\[mi\]\.vin=WZ\.vin;/.test(creditosSrc));
  ok('...y si su placa reemplaza la que la moto ya tenía, queda anotada la anterior', /if\(placaClave\(_plAntesMoto\) && placaClave\(_plAntesMoto\) !== placaClave\(WZ\.placa\)\)\{\s*\n\s*Object\.assign\(S\.motos\[mi\], placaRastro\(_plAntesMoto, 'crédito '\+newCred\.id\)\);/.test(creditosSrc));
  ok('lo escogido no viaja en el borrador del crédito (no vive en WZ)', !/WZ\.[A-Za-z_]*[Pp]laca(Dos|Elegida|Eleccion)/.test(creditosSrc) && /var _placaDos = \{\};/.test(motosSrc));
  ok('el recuadro se arranca de cero al abrir y al cerrar la solicitud', /placaDosFijar\('wz_placa', null\);\s*\n\s*WZ = \{ step:1/.test(creditosSrc) && /window\._wzEditando = null; \/\/ limpiar modo edición al cerrar\s*\n\s*if\(typeof placaDosFijar==='function'\) placaDosFijar\('wz_placa', null\);/.test(creditosSrc));
  // el aviso del contrato
  datos([moto('M-P2', 'AA123BC')], [cred('M-901', 'M-P2', 'AB1C23D')]); ctx._avisarSerialesContrato('M-901');
  ok('el aviso del contrato, para las que siguen distintas, dice dónde se arregla', avisos.some(a => /la placa del crédito \(AB1C23D\) no coincide con la de la moto \(AA123BC\): escoge la correcta en «Editar solicitud» o en la ficha de la moto/.test(a)));
  datos([moto('M-P2', 'aa-123-bc')], [cred('M-901', 'M-P2', 'AA123BC')]); ctx._avisarSerialesContrato('M-901');
  ok('...y no avisa por una diferencia que es solo de guiones o mayúsculas', !avisos.some(a => /placa/.test(a)));
  ok('...los seriales siguen con su aviso de siempre', /avisos\.push\('el '\+x\[0\]\+' del crédito \('\+enCred\+'\) no coincide con el de la moto \('\+enMoto\+'\)'\);/.test(contratosSrc));

  console.log('\n' + pass + ' OK · ' + fail + ' fallas');
  process.exit(fail ? 1 : 0);
})();
