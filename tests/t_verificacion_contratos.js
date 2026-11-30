// 30-nov-2026: tres pedidos del Sr. Luis Márquez (Verificación Documental), con las decisiones de Adam («dale como tú dices»):
//  1. Formato de placas: una lista «Territorio Nacional» (por defecto) / «Isla de Margarita» junto a la casilla.
//     Nacional: 2 letras, 1 número, 1 letra, 2 números y 1 letra. Margarita: 2 letras, 4 números y la letra O.
//     Adam: la placa se puede dejar vacía y las ya cargadas con otro formato no se tocan.
//  2. Alerta de contrato nuevo: en Contratos, abajo a la derecha, un aviso por cada contrato que se crea, con su hora;
//     no se quita hasta cerrarlo y se apilan. Adam: solo Verificación (no los administradores) y vuelven a salir si
//     la persona cerró el navegador sin cerrarlos.
//  3. Flechas en «Ver contrato»: anterior (más viejo) y siguiente (más nuevo), deshabilitadas en los extremos; con el
//     teclado, flecha izquierda y derecha (las de arriba y abajo quedan para subir y bajar el contrato); Esc cierra.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (l, v) => { if (v) { pass++; console.log('OK   ' + l); } else { fail++; console.log('FALLA ' + l); } };
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
process.on('unhandledRejection', e => { fail++; console.log('FALLA promesa rechazada: ' + (e && e.message)); });

// ── Un navegador de mentira: lo que «está en la página» vive en `pag`; con auto = true cualquier id existe ──
function elemento(id){ const e = { id: id || '', innerHTML: '', textContent: '', value: '', placeholder: '', className: '', style: {}, dataset: {}, attrs: {}, checked: false, disabled: false, parentNode: null, scrollTop: 0, options: [], children: [],
  classList: { add(){}, remove(){}, contains(){ return false; }, toggle(){} },
  appendChild(h){ e.children.push(h); h.parentNode = e; }, removeChild(h){ e.children = e.children.filter(x => x !== h); h.parentNode = null; }, remove(){}, insertBefore(){},
  setAttribute(k, v){ e.attrs[k] = String(v); }, getAttribute(k){ return k in e.attrs ? e.attrs[k] : null; }, removeAttribute(k){ delete e.attrs[k]; },
  addEventListener(){}, removeEventListener(){}, click(){}, focus(){}, blur(){}, closest(){ return null; }, matches(){ return false; },
  getBoundingClientRect(){ return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }; }, querySelector(){ return null; }, querySelectorAll(){ return []; } }; return e; }
const pag = {}; let auto = true, filas = [];
const teclas = [];
const cuerpo = elemento('body');
cuerpo.appendChild = h => { cuerpo.children.push(h); h.parentNode = cuerpo; if (h.id) pag[h.id] = h; };
cuerpo.removeChild = h => { cuerpo.children = cuerpo.children.filter(x => x !== h); h.parentNode = null; if (h.id && pag[h.id] === h) delete pag[h.id]; };
const doc = { getElementById(id){ if (pag[id]) return pag[id]; if (!auto) return null; return (pag[id] = elemento(id)); }, querySelector(){ return null; },
  querySelectorAll(q){ return q === '#ctr-tbody tr' ? filas : []; }, createElement(){ return elemento(); }, createTextNode(){ return elemento(); },
  head: elemento(), body: cuerpo, documentElement: elemento(), addEventListener(t, f){ if (t === 'keydown') teclas.push(f); }, removeEventListener(){}, activeElement: null };
const guardado = new Map(); let guardarFalla = false;
const ctx = { console: { log(){}, warn(){}, error(){} }, setTimeout(f){ return 0; }, clearTimeout(){}, setInterval(){ return 0; }, clearInterval(){}, requestAnimationFrame(){ return 0; },
  document: doc, navigator: { userAgent: 'node', language: 'es' }, location: { href: 'https://pagasi.io/admin.html', search: '', hash: '', pathname: '/admin.html' },
  localStorage: { getItem(k){ return guardado.has(k) ? guardado.get(k) : null; }, setItem(k, v){ if (guardarFalla) throw new Error('lleno'); guardado.set(k, String(v)); }, removeItem(k){ guardado.delete(k); } },
  sessionStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} },
  fetch(){ return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }); }, alert(){}, prompt(){ return ''; }, confirm(){ return true; },
  open(){ return { document: { write(){}, close(){} } }; }, db: null, storage: null, firebase: undefined, innerWidth: 1440, innerHeight: 900, PG: {} };
ctx.MutationObserver = function(){ return { observe(){}, disconnect(){} }; }; ctx.IntersectionObserver = function(){ return { observe(){}, disconnect(){}, unobserve(){} }; };
ctx.ResizeObserver = function(){ return { observe(){}, disconnect(){} }; }; ctx.addEventListener = function(){}; ctx.removeEventListener = function(){};
ctx.matchMedia = function(){ return { matches: false, addListener(){}, addEventListener(){} }; }; ctx.getComputedStyle = function(){ return { getPropertyValue(){ return ''; } }; };
ctx.scrollTo = function(){}; ctx.history = { state: null, pushState(){}, replaceState(){}, back(){} }; ctx.window = ctx;
const admin = src('admin.html');
const archivos = [...admin.matchAll(/src="((?:assets|logic|modules)\/[^"?]+\.js)/g)].map(m => m[1]);
vm.createContext(ctx); vm.runInContext(archivos.map(f => src(f)).join('\n;\n'), ctx, { filename: 'app.js' });
const avisos = []; ctx.toast = (m, t) => { avisos.push(t + ':' + m); }; ctx.logActividad = () => {}; ctx.setMicon = () => {};
const S = ctx.S, dentro = expr => vm.runInContext(expr, ctx);
const en26 = () => { ctx.FIREBASE_CONFIG.projectId = 'pagasi26-65ced'; }, en18 = () => { ctx.FIREBASE_CONFIG.projectId = 'pagasi-v2'; };
const como = (rol, permisos, uid) => { S.currentUser = { uid: uid || ('U-' + rol), nombre: rol + ' de prueba', email: 'x@ejemplo.com', rol, permisos: permisos || [] }; };
en26(); como('Vendedor', ['dash', 'clientes', 'motos', 'creditos', 'contratos', 'listanegra'], 'U-LUIS');

// ════════ 1. Formato de placas ════════
const P = { valida: ctx.placaValida, limpia: ctx.placaLimpia, zonaDe: ctx.placaZonaDe, error: ctx.placaError, campo: ctx.placaCampoHtml, ayuda: ctx.placaAyudaHtml };
S.motos = [{ id: 'M-1', placa: 'AA123BC' }, { id: 'M-2', placa: 'ab 1234 o' }, { id: 'M-3', placa: 'VIEJA99', eliminado: true }]; S.creds = [{ id: 'CRED-1', placa: 'XYZ-987' }];
ok('las dos listas son las que pidió Luis, con Territorio Nacional primero (por defecto)', dentro('PLACA_ZONAS.map(function(z){ return z.nombre; }).join("|")') === 'Territorio Nacional|Isla de Margarita' && dentro('placaZona("otra").id') === 'nacional' && dentro('placaZona(undefined).id') === 'nacional');
ok('Territorio Nacional: 2 letras, 1 número, 1 letra, 2 números y 1 letra', ['AB1C23D', 'ZZ9Z99Z', 'ab1c23d', 'AB-1C2-3D', ' AB1C 23D '].every(p => P.valida(p, 'nacional'))
  && ['AB1C23', 'AB1C23DD', 'A11C23D', 'AB1123D', 'AB1CC3D', 'AB1C2DD', 'AB1C233', '1B1C23D', 'AB1234O', 'AA123BC', 'ÑB1C23D', ''].every(p => !P.valida(p, 'nacional')));
ok('Isla de Margarita: 2 letras, 4 números y la letra O', ['AB1234O', 'zz0000o', 'AB-1234-O'].every(p => P.valida(p, 'margarita')) && ['AB1234A', 'AB12340', 'AB123O', 'AB12345O', 'A11234O', 'AB1C23D', ''].every(p => !P.valida(p, 'margarita')));
ok('la placa se compara y se guarda en mayúsculas y sin espacios, guiones ni puntos', P.limpia(' ab-1c.2 3d ') === 'AB1C23D' && P.limpia(null) === '' && P.limpia(12) === '12');
ok('la lista se sabe por la forma de la placa (no hace falta guardarla)', P.zonaDe('AB1234O') === 'margarita' && P.zonaDe('ab 1234 o') === 'margarita' && P.zonaDe('AB1C23D') === 'nacional' && P.zonaDe('') === 'nacional' && P.zonaDe('AA123BC') === 'nacional');
ok('vacía se puede guardar (la moto todavía no tiene placa)', P.error('', 'nacional') === '' && P.error('   ', 'margarita') === '' && P.error(null, 'nacional') === '');
ok('una placa nueva que cumple el formato de la lista escogida pasa', P.error('AB1C23D', 'nacional') === '' && P.error('AB1234O', 'margarita') === '');
const eN = P.error('AB123', 'nacional'), eM = P.error('AB123', 'margarita');
ok('una placa nueva que NO cumple se rechaza, diciendo el formato con un ejemplo', /no tiene el formato de Territorio Nacional: 2 letras, 1 número, 1 letra, 2 números y 1 letra \(por ejemplo AB1C23D\)\.$/.test(eN) && /no tiene el formato de Isla de Margarita: 2 letras, 4 números y la letra O \(por ejemplo AB1234O\)\.$/.test(eM));
ok('...y si tiene el formato de la OTRA lista, se le avisa que cambie la lista', /Tiene el de Isla de Margarita: si la moto es de allá, cámbialo en la lista\.$/.test(P.error('CD5678O', 'nacional')) && /Tiene el de Territorio Nacional/.test(P.error('AB1C23D', 'margarita')));
ok('las placas YA cargadas con otro formato no se tocan: se pueden volver a guardar como están (de una moto o de un crédito)', P.error('AA123BC', 'nacional') === '' && P.error('aa-123-bc', 'nacional') === '' && P.error('XYZ987', 'margarita') === '' && ctx.placaYaGuardada('xyz 987') === true);
ok('...pero una moto eliminada no «presta» su placa vieja', P.error('VIEJA99', 'nacional') !== '' && ctx.placaYaGuardada('VIEJA99') === false && ctx.placaYaGuardada('') === false);
let h = P.campo('m_placa', '');
ok('la casilla lleva su lista al lado, en Territorio Nacional, con el ejemplo del formato', /<select class="fs" id="zona_m_placa"[^>]*onchange="placaSync\('m_placa'\)"/.test(h) && /<option value="nacional" selected>Territorio Nacional<\/option><option value="margarita">Isla de Margarita<\/option>/.test(h)
  && /<input class="fi" id="m_placa" type="text" value="" placeholder="AB1C23D"/.test(h) && /id="m_placa_msg"/.test(h) && /Se puede dejar vacía/.test(h));
h = P.campo('wz_placa', 'ab1234o');
ok('al abrir una ficha con placa de Margarita, la lista sale en Isla de Margarita', /<option value="nacional">Territorio Nacional<\/option><option value="margarita" selected>Isla de Margarita<\/option>/.test(h) && /placeholder="AB1234O"/.test(h) && /id="zona_wz_placa"/.test(h) && /✓ Cumple el formato de Isla de Margarita/.test(h));
ok('la placa guardada va escapada dentro de la casilla (unas comillas no se salen)', /value="A&quot; onfocus=&quot;x"/.test(P.campo('m_placa', 'A" onfocus="x')) && !/onfocus="x"/.test(P.campo('m_placa', 'A" onfocus="x')));
ok('debajo de la casilla se dice el formato; al completarla, si cumple; y si es la que ya estaba, que se deja', /Formato: 2 letras, 1 número, 1 letra, 2 números y 1 letra · ej\. AB1C23D/.test(P.ayuda('AB1', 'nacional')) && /✓ Cumple el formato de Territorio Nacional/.test(P.ayuda('AB1C23D', 'nacional'))
  && /ya estaba guardada: se deja como está/.test(P.ayuda('AA123BC', 'nacional')) && /color:var\(--red\)/.test(P.ayuda('ABCDEFG', 'nacional')) && /no tiene el formato/.test(P.ayuda('ABCDEFG', 'nacional')));
ok('...y después de intentar guardar, lo que no cumple sale en rojo aunque esté a medio escribir', !/--red/.test(P.ayuda('AB1', 'nacional')) && /--red/.test(P.ayuda('AB1', 'nacional', true)) && /no tiene el formato de Territorio Nacional/.test(P.ayuda('AB1', 'nacional', true)));
// La casilla en la página
const pon = (id, v) => { pag[id] = elemento(id); pag[id].value = v; return pag[id]; };
pon('m_placa', ' ab-1c2-3d '); pon('zona_m_placa', 'nacional'); pon('m_placa_msg', '');
ok('antes de guardar, una placa NUEVA que cumple queda limpia en la casilla', ctx.placaRevisarCampo('m_placa') === '' && pag.m_placa.value === 'AB1C23D' && /✓ Cumple/.test(pag.m_placa_msg.innerHTML));
pon('m_placa', 'AB123'); pon('zona_m_placa', 'margarita');
ok('...una que no cumple devuelve la explicación, la deja como la escribió y la marca en rojo debajo', /Isla de Margarita/.test(ctx.placaRevisarCampo('m_placa')) && pag.m_placa.value === 'AB123' && /--red/.test(pag.m_placa_msg.innerHTML));
pon('m_placa', 'aa 123 bc'); pon('zona_m_placa', 'nacional');
ok('...y la que ya estaba guardada con otro formato no se cambia ni se rechaza', ctx.placaRevisarCampo('m_placa') === '' && pag.m_placa.value === 'aa 123 bc');
// Revisión independiente (30-nov-2026): una placa ya guardada que cumple pero está escrita con guiones se reescribía al
// guardar sin haberla tocado, y la ficha de la moto y el contrato quedaban escritos distinto.
S.motos.push({ id: 'M-4', placa: 'ZZ-9Z-99Z' }); pon('m_placa', 'ZZ-9Z-99Z');
ok('...ni se reescribe la que ya estaba guardada y cumple, aunque tenga guiones', ctx.placaRevisarCampo('m_placa') === '' && pag.m_placa.value === 'ZZ-9Z-99Z');
S.motos.pop();
pon('wz_placa', 'CD5678O'); pon('zona_wz_placa', 'nacional'); pon('wz_placa_msg', ''); ctx.placaSync('wz_placa', true);
ok('cuando el sistema llena la placa (una moto del inventario), la lista se pone sola según la placa', pag.zona_wz_placa.value === 'margarita' && pag.wz_placa.placeholder === 'AB1234O');
pag.zona_wz_placa.value = 'nacional'; ctx.placaSync('wz_placa');
ok('...pero si la persona cambia la lista a mano, se respeta y se le dice que no cumple', pag.zona_wz_placa.value === 'nacional' && /no tiene el formato de Territorio Nacional/.test(pag.wz_placa_msg.innerHTML) && pag.wz_placa.placeholder === 'AB1C23D');
// Revisión independiente: al cambiar a una moto SIN placa la lista se quedaba en Margarita y la ayuda, vieja
pag.zona_wz_placa.value = 'margarita'; pag.wz_placa.value = ''; pag.wz_placa_msg.innerHTML = 'Es la placa que ya estaba guardada'; ctx.placaSync('wz_placa', true);
ok('...y cuando el sistema VACÍA la placa (otra moto, sin placa), la lista vuelve a Territorio Nacional y la ayuda se pone al día', pag.zona_wz_placa.value === 'nacional' && pag.wz_placa.placeholder === 'AB1C23D' && /Se puede dejar vacía/.test(pag.wz_placa_msg.innerHTML));
pag.wz_placa.value = 'AB1234O'.replace('AB', 'EF'); pag.zona_wz_placa.value = 'nacional'; pag.wz_placa.attrs['aria-invalid'] = 'true'; const err = elemento('wz_placa-error'); err.parentNode = { removeChild(h2){ delete pag['wz_placa-error']; } }; pag['wz_placa-error'] = err;
ctx.placaSync('wz_placa'); const sigueMal = !!pag['wz_placa-error']; pag.zona_wz_placa.value = 'margarita'; ctx.placaSync('wz_placa');
ok('si la casilla tenía marcado un error, se quita en cuanto queda bien (también al cambiar la lista, no solo al escribir)', sigueMal && !pag['wz_placa-error'] && !('aria-invalid' in pag.wz_placa.attrs) && /✓ Cumple el formato de Isla de Margarita/.test(pag.wz_placa_msg.innerHTML));
// La ficha de la moto
const motos = src('logic/motos.js'), creditos = src('logic/creditos.js');
ok('la ficha de la moto usa la casilla con su lista y revisa la placa ANTES de guardar', /<label>Placa \(si aplica\)<\/label>\$\{placaCampoHtml\('m_placa', \(m&&m\.placa\)\|\|''\)\}/.test(motos) && !/id="m_placa" value=/.test(motos.replace(/placaCampoHtml[\s\S]{0,900}?placaAyudaHtml\(valor, z\.id\)/, ''))
  && /S\.saveFn=\(\)=>\{\s*const g=[^\n]*\n\s*\/\/[^\n]*\n\s*var _ePlaca = placaRevisarCampo\('m_placa'\);\s*if\(_ePlaca\)\{ toast\(_ePlaca,'error'\); return false; \}/.test(motos));
ctx.openAddMoto(); avisos.length = 0; pon('m_placa', 'MALA'); pon('zona_m_placa', 'nacional');
ok('...en la ficha, una placa nueva mal escrita no deja guardar y dice por qué', S.saveFn() === false && avisos.length === 1 && /^error:La placa no tiene el formato de Territorio Nacional/.test(avisos[0]));
avisos.length = 0; pon('m_placa', ''); let rv = S.saveFn();
ok('...y con la placa vacía sigue (lo que frena ya es otra cosa, no la placa)', !/placa/i.test(avisos.join(' ')));
ok('la solicitud usa la misma casilla con su lista y revisa la placa al seguir (el porqué queda en rojo debajo de la casilla)', /placaCampoHtml\('wz_placa', \(WZ && WZ\.wz_placa\) \|\| ''\)/.test(creditos) && !/_wzFg\('Placa/.test(creditos)
  && /var _ePlaca = placaRevisarCampo\('wz_placa'\); if\(_ePlaca\)\{ toast\(_ePlaca,'error'\);[^\n]*return false; \} \}\s*\n\s*WZ\.vin = g\('wz_vin'\); WZ\.color = g\('wz_color'\); WZ\.placa = g\('wz_placa'\);/.test(creditos));
ok('...al escoger una moto del inventario, o al quitarla, la lista sigue a la placa', /_setInp\('wz_placa',\s+moto\.placa\);\s*\n\s*if\(typeof placaSync==='function'\) placaSync\('wz_placa', true\);/.test(creditos)
  && /if\(el\) el\.value = '';\s*\n\s*\}\);\s*\n\s*if\(typeof placaSync==='function'\) placaSync\('wz_placa', true\);/.test(creditos));
// Revisión independiente: el asistente guarda en el borrador del crédito (que va a la base) toda lista cuyo id empiece por wz_
ok('la lista de la placa NO se guarda en la base: su id no empieza por wz_ y el asistente no la recoge', !/wz_placa_zona/.test(creditos) && !/wz_placa_zona/.test(motos) && /id="zona_' \+ id \+ '"/.test(motos) && /select\[id\^="wz_"\]/.test(creditos) && !/^wz_/.test('zona_wz_placa'));

// ════════ 2. Alerta de contrato nuevo ════════
const A = { momento: ctx.ctrAlMomento, pend: ctx.ctrAlPendientes, cerrar: ctx.ctrAlCerrarEn, hora: ctx.ctrAlHoraTxt };
const T = h2 => '2026-11-30T' + h2 + ':00.000Z';
const CREDS = [
  { id: 'CRED-501', cli: 'UNO', creado: T('13:00') }, { id: 'CRED-502', cli: 'DOS', creado: T('14:00') }, { id: 'CRED-503', cli: 'TRES <b>', creado: T('15:00') },
  { id: 'CRED-504', cli: 'POR APROBAR', creado: T('15:10'), estado: 'pendiente_revision' }, { id: 'CRED-505', cli: 'ANULADO', creado: T('15:20'), estado: 'cancelado' },
  { id: 'CRED-506', cli: 'BORRADO', creado: T('15:30'), eliminado: true }, { id: 'CRED-507', cli: 'SIN HORA' }, { id: 'CRED-508', cli: 'APROBADO', creado: T('09:00'), aprobadoEn: T('16:00'), estado: 'activo' },
  { id: 'CRED-400', cli: 'DE ANTES', creado: '2026-11-01T10:00:00.000Z' }];
ok('un contrato es una venta de verdad: no avisan las solicitudes por aprobar, las anuladas, las eliminadas ni las que no tienen hora', A.momento(CREDS[0]) === T('13:00') && [3, 4, 5, 6].every(i => A.momento(CREDS[i]) === '') && A.momento(null) === '' && A.momento({ creado: 'ayer' }) === '');
ok('...y lo que pasa por Aprobaciones cuenta desde que se aprueba, no desde que se pidió', A.momento(CREDS[7]) === T('16:00'));
const LUEGO = '2026-12-05T00:00:00.000Z';                                  // varios días después: lo de hoy ya tiene más de 24 horas
const ids = e => Object.keys(e.cerrados).join();
let est = { desde: T('12:00'), cerrados: {} };
ok('avisan los contratos creados DESPUÉS de que la persona empezó a usar el aviso, del más nuevo al más viejo', A.pend(CREDS, est).map(x => x.id).join() === 'CRED-508,CRED-503,CRED-502,CRED-501' && A.pend(CREDS, { desde: T('14:00'), cerrados: {} }).map(x => x.id).join() === 'CRED-508,CRED-503');
ok('...los de antes no avisan, y sin punto de partida no avisa ninguno', !A.pend(CREDS, est).some(x => x.id === 'CRED-400') && A.pend(CREDS, { cerrados: {} }).length === 0 && A.pend(CREDS, null).length === 0 && A.pend(null, est).length === 0);
est = A.cerrar(est, CREDS, ['CRED-502'], T('16:30'));
ok('al cerrar uno, ese no vuelve a salir y los demás siguen', A.pend(CREDS, est).map(x => x.id).join() === 'CRED-508,CRED-503,CRED-501' && ids(est) === 'CRED-502' && est.cerrados['CRED-502'] === T('14:00') && est.desde === T('12:00'));
est = A.cerrar(est, CREDS, ['CRED-501'], T('16:30'));
ok('lo cerrado se recuerda por su número; el punto de partida NO avanza mientras sea de las últimas 24 horas', est.desde === T('12:00') && ids(est) === 'CRED-501,CRED-502' && A.pend(CREDS, est).map(x => x.id).join() === 'CRED-508,CRED-503');
// Revisión independiente (30-nov-2026): la hora de un contrato la pone el reloj de quien vende, y un contrato puede llegar
// tarde. Antes el punto de partida saltaba a la hora del último cerrado y lo que llegara después con hora menor no avisaba nunca.
const tarde = CREDS.concat([{ id: 'CRED-510', cli: 'LLEGO TARDE', creado: T('13:30') }]);
ok('un contrato que llega DESPUÉS con una hora anterior a la de uno ya cerrado igual avisa (reloj adelantado o mala conexión)', A.pend(tarde, est).map(x => x.id).join() === 'CRED-508,CRED-503,CRED-510');
let viejo = A.cerrar(est, CREDS, [], LUEGO);
ok('...y pasadas 24 horas, lo cerrado se olvida solo y el punto de partida avanza hasta el primero sin cerrar (la lista no crece sin fin)', viejo.desde === T('14:00') && ids(viejo) === '' && A.pend(CREDS, viejo).map(x => x.id).join() === 'CRED-508,CRED-503');
viejo = A.cerrar(viejo, CREDS, ['CRED-508'], LUEGO);
ok('......sin saltarse uno más viejo que siga sin cerrar', viejo.desde === T('14:00') && ids(viejo) === 'CRED-508' && A.pend(CREDS, viejo).map(x => x.id).join() === 'CRED-503');
viejo = A.cerrar(viejo, CREDS, ['CRED-503'], LUEGO);
ok('cerrados todos, no queda ningún aviso', A.pend(CREDS, viejo).length === 0 && viejo.desde === T('16:00') && ids(viejo) === '');
// Revisión independiente: A sin cerrar, B cerrado; B se anula; se cierra C; B se restaura → B volvía a avisar
const abc = [{ id: 'CRED-A', creado: T('10:00') }, { id: 'CRED-B', creado: T('11:00') }, { id: 'CRED-C', creado: T('12:00') }];
let e3 = A.cerrar({ desde: T('09:00'), cerrados: {} }, abc, ['CRED-B'], T('13:00'));
e3 = A.cerrar(e3, [abc[0], Object.assign({}, abc[1], { estado: 'cancelado' }), abc[2]], ['CRED-C'], T('13:00'));
ok('un aviso ya cerrado no reaparece si el contrato se anula y después se restaura', ids(e3) === 'CRED-B,CRED-C' && A.pend(abc, e3).map(x => x.id).join() === 'CRED-A' && A.pend(abc, A.cerrar(e3, abc.slice(0, 1), [], LUEGO)).map(x => x.id).join() === 'CRED-A');
const mismos = [{ id: 'CRED-A', creado: T('17:00') }, { id: 'CRED-B', creado: T('17:00') }, { id: 'CRED-C', creado: T('18:00') }];
let e2 = A.cerrar({ desde: T('16:00'), cerrados: {} }, mismos, ['CRED-A'], LUEGO);
ok('dos contratos creados en el mismo instante: cerrar uno no se lleva el otro', A.pend(mismos, e2).map(x => x.id).join() === 'CRED-C,CRED-B' && ids(e2) === 'CRED-A' && e2.desde === T('16:00'));
e2 = A.cerrar(e2, mismos, ['CRED-B'], LUEGO);
ok('...y al cerrar el segundo avanza con los dos', e2.desde === T('17:00') && ids(e2) === '' && A.pend(mismos, e2).map(x => x.id).join() === 'CRED-C');
ok('cerrar algo que no existe, o nada, no rompe ni cambia los avisos', A.pend(CREDS, A.cerrar({ desde: T('12:00'), cerrados: {} }, CREDS, ['NO-EXISTE', '', null], T('16:30'))).length === 4 && Object.keys(A.cerrar(null, null, null).cerrados).length === 0);
ok('lo guardado con la forma de antes (una lista de números) se sigue entendiendo', A.pend(CREDS, { desde: T('12:00'), cerrados: ['CRED-502', 'CRED-501'] }).map(x => x.id).join() === 'CRED-508,CRED-503' && A.pend(CREDS, { desde: T('12:00'), cerrados: { constructor: T('13:00') } }).length === 4);
const ahora = new Date(2026, 10, 30, 18, 0, 0);
ok('la hora se dice como la diría una persona', A.hora(new Date(2026, 10, 30, 15, 45).toISOString(), ahora) === 'hoy a las 3:45 pm' && A.hora(new Date(2026, 10, 30, 0, 5).toISOString(), ahora) === 'hoy a las 12:05 am' && A.hora(new Date(2026, 10, 29, 9, 30).toISOString(), ahora) === 'ayer a las 9:30 am'
  && A.hora(new Date(2026, 10, 20, 12, 0).toISOString(), ahora) === 'el 20 nov a las 12:00 pm' && A.hora(new Date(2025, 11, 31, 23, 59).toISOString(), ahora) === 'el 31 dic 2025 a las 11:59 pm' && A.hora('no es fecha', ahora) === '');
// Quién los ve
ok('los ve Verificación: quien tiene el permiso «Lista negra» y no es administrador', ctx.ctrAlPuede() === true);
ok('...siempre que tenga acceso a Contratos (si se lo quitan, ya no hay dónde verlos)', (como('Vendedor', ['dash', 'clientes', 'listanegra'], 'U-LUIS'), ctx.ctrAlPuede() === false) && (como('Vendedor', ['dash', 'clientes', 'motos', 'creditos', 'contratos', 'listanegra'], 'U-LUIS'), ctx.ctrAlPuede() === true));
ok('...los administradores NO (decisión de Adam), ni quien no tiene el permiso, ni un vendedor de concesionario', (como('Administrador', ['listanegra']), ctx.ctrAlPuede() === false) && (como('Vendedor', ['contratos', 'clientes']), ctx.ctrAlPuede() === false)
  && (como('Vendedor Concesionario', ['listanegra']), ctx.ctrAlPuede() === false) && (S.currentUser = null, ctx.ctrAlPuede() === false));
como('Vendedor', ['contratos', 'listanegra'], 'U-LUIS'); en18();
ok('...y en PAGASI 18 (que ya no hace contratos) no hay avisos', ctx.ctrAlPuede() === false);
en26();
// En la página
auto = false; S.page = 'contratos';
S.creds = [{ id: 'CRED-400', cli: 'DE ANTES', creado: '2026-11-01T10:00:00.000Z' }, { id: 'CRED-401', cli: 'DE ANTES TAMBIEN', creado: '2026-11-15T10:00:00.000Z' }];   // lo que ya existía
const antes = Date.now(); let leido = ctx.ctrAlLeer();
ok('la primera vez arranca «desde ahora» (con 5 minutos de margen, por si el reloj de esta computadora va adelantado): los contratos que ya existían no avisan', Date.parse(leido.desde) >= antes - 5 * 60000 - 5 && Date.parse(leido.desde) <= antes - 5 * 60000 + 2000 && Object.keys(leido.cerrados).length === 0 && guardado.has('pagasi_ctr_alertas_U-LUIS') && (ctx.ctrAlPintar(), !pag['ctr-alertas']));
S.creds = CREDS.slice();
guardado.set('pagasi_ctr_alertas_U-LUIS', JSON.stringify({ desde: T('12:00'), cerrados: {} }));
ctx.ctrAlPintar();
const caja = pag['ctr-alertas'];
ok('en Contratos salen los avisos abajo a la derecha, apilados, por encima de la página', !!caja && caja.parentNode === cuerpo && /position:fixed;right:18px;bottom:18px/.test(caja.style.cssText) && /flex-direction:column/.test(caja.style.cssText) && (caja.innerHTML.match(/Contrato nuevo/g) || []).length === 4);
ok('...pero por DEBAJO de cualquier ventana abierta (fichas, la solicitud, «Ver contrato»): no tapan sus botones', /z-index:900;/.test(caja.style.cssText) && /id="ov"|#ov/.test(src('admin.html') + src('assets/pagasi.css')) && /z-index:2000/.test(src('logic/clientes.js')) && /z-index:3000/.test(src('logic/contratos.js')));
ok('cada aviso dice el contrato y la hora en que se creó, y tiene su botón para cerrarlo', /CRED-503 · TRES &lt;b&gt;/.test(caja.innerHTML) && /Creado (hoy|ayer|el \d+ [a-z]{3}( \d{4})?) a las \d{1,2}:\d{2} (am|pm)/.test(caja.innerHTML) && /data-id="CRED-503" onclick="ctrAlCerrar\(this\.dataset\.id\)"[^>]*>✕ Cerrar<\/button>/.test(caja.innerHTML)
  && /data-id="CRED-503" onclick="verContratoById\(this\.dataset\.id\)"/.test(caja.innerHTML));
ok('...el nombre del cliente va escapado y ningún dato va dentro de un onclick', !/<b>/.test(caja.innerHTML.replace(/<b style/g, '')) && (caja.innerHTML.match(/onclick="([^"]*)"/g) || []).every(x => /^onclick="(ctrAlCerrar\(this\.dataset\.id\)|verContratoById\(this\.dataset\.id\)|ctrAlCerrarTodos\(\))"$/.test(x)));
ok('...en el orden del listado: el más nuevo arriba', caja.innerHTML.indexOf('CRED-508') < caja.innerHTML.indexOf('CRED-503') && caja.innerHTML.indexOf('CRED-503') < caja.innerHTML.indexOf('CRED-501'));
ctx.ctrAlCerrar('CRED-503');
ok('al cerrar uno desaparece ese y quedan los demás; no se cierran solos', !/CRED-503/.test(pag['ctr-alertas'].innerHTML) && (pag['ctr-alertas'].innerHTML.match(/Contrato nuevo/g) || []).length === 3 && !/setTimeout\([^)]*ctrAl(Cerrar|Fuera)/.test(src('modules/contratos.js')));
ok('lo cerrado queda guardado en el navegador de esa persona: si cierra el navegador y vuelve, salen SOLO los que no cerró', Object.keys(JSON.parse(guardado.get('pagasi_ctr_alertas_U-LUIS')).cerrados).join() === 'CRED-503' && (ctx.ctrAlFuera(), !pag['ctr-alertas'])
  && (ctx.ctrAlPintar(), (pag['ctr-alertas'].innerHTML.match(/Contrato nuevo/g) || []).length === 3 && !/CRED-503/.test(pag['ctr-alertas'].innerHTML)));
S.creds = S.creds.concat([{ id: 'CRED-509', cli: 'RECIEN CREADO', creado: T('16:30') }]); ctx.ctrAlPintar();
ok('cuando se crea un contrato nuevo, su aviso se suma arriba de los que ya estaban', (pag['ctr-alertas'].innerHTML.match(/Contrato nuevo/g) || []).length === 4 && pag['ctr-alertas'].innerHTML.indexOf('CRED-509') < pag['ctr-alertas'].innerHTML.indexOf('CRED-508'));
S.page = 'creditos'; ctx.ctrAlPintar();
ok('solo salen en Contratos: al pasar a otra pantalla se quitan (y siguen pendientes)', !pag['ctr-alertas'] && (S.page = 'contratos', ctx.ctrAlPintar(), (pag['ctr-alertas'].innerHTML.match(/Contrato nuevo/g) || []).length === 4));
como('Administrador', ['listanegra'], 'U-ADMIN'); ctx.ctrAlPintar();
ok('a un administrador no le sale ninguno, aunque esté en Contratos', !pag['ctr-alertas'] && !guardado.has('pagasi_ctr_alertas_U-ADMIN'));
como('Vendedor', ['contratos', 'listanegra'], 'U-OTRA'); ctx.ctrAlPintar();
ok('otra persona de Verificación lleva su propia cuenta: lo que cerró Luis no le cierra nada a ella', guardado.has('pagasi_ctr_alertas_U-OTRA') && Object.keys(JSON.parse(guardado.get('pagasi_ctr_alertas_U-LUIS')).cerrados).join() === 'CRED-503');
como('Vendedor', ['contratos', 'listanegra'], 'U-LUIS');
S.creds = Array.from({ length: 9 }, (_, i) => ({ id: 'CRED-60' + i, cli: 'C' + i, creado: T('1' + i + ':30') })); guardado.set('pagasi_ctr_alertas_U-LUIS', JSON.stringify({ desde: T('09:00'), cerrados: {} })); ctx.ctrAlPintar();
ok('si se juntan muchos, se ven los 4 más nuevos y abajo dice cuántos más hay, con un botón para cerrarlos todos', (pag['ctr-alertas'].innerHTML.match(/Contrato nuevo/g) || []).length === 4 && /y 5 contratos más sin cerrar/.test(pag['ctr-alertas'].innerHTML) && /onclick="ctrAlCerrarTodos\(\)"[^>]*>Cerrar todos<\/button>/.test(pag['ctr-alertas'].innerHTML) && /CRED-608/.test(pag['ctr-alertas'].innerHTML) && !/CRED-604/.test(pag['ctr-alertas'].innerHTML));
ctx.ctrAlCerrar('CRED-608');
ok('...y al cerrar uno, entra el siguiente de los que esperaban', (pag['ctr-alertas'].innerHTML.match(/Contrato nuevo/g) || []).length === 4 && /CRED-604/.test(pag['ctr-alertas'].innerHTML) && /y 4 contratos más sin cerrar/.test(pag['ctr-alertas'].innerHTML));
ctx.ctrAlCerrarTodos();
ok('«Cerrar todos» los quita todos', !pag['ctr-alertas'] && ctx.ctrAlPendientes(S.creds, ctx.ctrAlLeer()).length === 0);
guardado.delete('pagasi_ctr_alertas_U-LUIS'); guardarFalla = true; dentro('_ctrAlMem = {}'); const p1 = ctx.ctrAlLeer(); S.creds = [{ id: 'CRED-700', cli: 'X', creado: new Date(Date.now() + 60000).toISOString() }]; ctx.ctrAlPintar();
ok('si el navegador no deja guardar (modo privado), los avisos funcionan igual mientras la pestaña esté abierta', !!pag['ctr-alertas'] && /CRED-700/.test(pag['ctr-alertas'].innerHTML) && (ctx.ctrAlCerrar('CRED-700'), !pag['ctr-alertas']) && ctx.ctrAlLeer().desde >= p1.desde);
guardarFalla = false;
guardado.set('pagasi_ctr_alertas_U-LUIS', '{dañado'); ok('...y si lo guardado está dañado, arranca de nuevo sin romper la pantalla', (ctx.ctrAlPintar(), true) && /^\d{4}-/.test(ctx.ctrAlLeer().desde));
ctx.innerWidth = 390; ctx.ctrAlFuera(); guardado.set('pagasi_ctr_alertas_U-LUIS', JSON.stringify({ desde: T('09:00'), cerrados: {} })); S.creds = Array.from({ length: 5 }, (_, i) => ({ id: 'CRED-80' + i, cli: 'C' + i, creado: T('1' + i + ':30') })); ctx.ctrAlPintar();
ok('en un teléfono se ven 3 como mucho (el resto se cuenta), para no tapar la pantalla, y van por encima del menú de abajo', (pag['ctr-alertas'].innerHTML.match(/Contrato nuevo/g) || []).length === 3 && /y 2 contratos más sin cerrar/.test(pag['ctr-alertas'].innerHTML) && /bottom:92px/.test(pag['ctr-alertas'].style.cssText));
ctx.innerWidth = 1440; ctx.ctrAlCerrarTodos();
const app = src('assets/pagasi-app.js');
ok('el aviso sale en cuanto llega el contrato, sin esperar a que la página se redibuje (pestaña en segundo plano, ventana abierta…)', /function scheduleRealtimeRender\(\)\{\s*if\(!S \|\| !S\.currentUser\) return;\s*(\/\/[^\n]*\n\s*)*try\{ if\(typeof ctrAlPintar==='function'\) ctrAlPintar\(\); \}catch\(e\)\{\}\s*_rtRenderPending = true;/.test(app));
ok('el panel los pinta cada vez que entra o redibuja una pantalla (también si la pantalla pedida no abre por falta de acceso)', /function nav\(p\)\{\s*var _navT0 = Date\.now\(\);\s*(\/\/[^\n]*\n\s*)*if\(typeof ctrAlPintar==='function'\) setTimeout\(ctrAlPintar, 0\);/.test(app) && app.indexOf("setTimeout(ctrAlPintar, 0)") < app.indexOf("if(!hasModuleAccess(p)){"));
ok('...y se quitan cuando la sesión termina, por la vía que sea (salir, suspensión, otra pestaña)', /try \{ if\(typeof ctrAlFuera === 'function'\) ctrAlFuera\(\); \} catch\(e\)\{\}/.test(app) && /if\(typeof stopRealtime === 'function'\) stopRealtime\(\);\s*\n\s*\/\/[^\n]*\n\s*try \{ if\(typeof ctrAlFuera === 'function'\) ctrAlFuera\(\); \} catch\(e\)\{\}/.test(src('logic/usuarios.js')));
ok('no se guarda nada en la base: lo cerrado vive en el navegador de cada quien', !/db\.collection|\.set\(|\.update\(|\.add\(/.test(src('modules/contratos.js').split('ALERTA DE CONTRATO NUEVO')[1]));
auto = true;

// ════════ 3. Flechas en «Ver contrato» ════════
const N = ctx.ctrNavVecino, LISTA = ['CRED-9', 'CRED-8', 'CRED-7'];            // como el listado: el más nuevo arriba
ok('«anterior» es el contrato más viejo que sigue en el listado y «siguiente» el más nuevo', N(LISTA, 'CRED-8', -1) === 'CRED-7' && N(LISTA, 'CRED-8', 1) === 'CRED-9');
ok('en el último (el más nuevo) no hay siguiente, y en el primero (el más viejo) no hay anterior', N(LISTA, 'CRED-9', 1) === null && N(LISTA, 'CRED-9', -1) === 'CRED-8' && N(LISTA, 'CRED-7', -1) === null && N(LISTA, 'CRED-7', 1) === 'CRED-8');
ok('un contrato que no está en el listado (lo escondió el buscador) no tiene a dónde ir', N(LISTA, 'CRED-1', 1) === null && N(LISTA, 'CRED-1', -1) === null && N([], 'CRED-9', 1) === null && N(null, 'x', -1) === null);
const fila = (id, oculta) => { const f = elemento(); if (id) f.attrs['data-id'] = id; f.style.display = oculta ? 'none' : ''; return f; };
filas = [fila('CRED-9'), fila('CRED-8', true), fila('CRED-7'), fila(''), fila('CRED-6')];
ok('el orden sale del listado tal como se ve: sin las filas que esconde el buscador', ctx.ctrNavIdsDelListado().join() === 'CRED-9,CRED-7,CRED-6');
S.creds = [{ id: 'CRED-9', cli: 'NUEVE', modelo: 'M', fecha: '2026-11-30', total: 100, estado: 'activo' }, { id: 'CRED-7', cli: 'SIETE "x"', modelo: 'M', fecha: '2026-11-29', total: 100, estado: 'activo' }, { id: 'CRED-6', cli: 'SEIS', modelo: 'M', fecha: '2026-11-28', total: 100, estado: 'cancelado' }];
S.motos = []; S.clientes = []; S.page = 'contratos';
const pagina = String(ctx.PG.contratos());
ok('si el contrato abierto no está en el listado de la pantalla, las flechas usan el orden de todos los contratos (el mismo del listado)', ctx.ctrIdsOrdenados(S.creds.concat([{ id: 'CRED-8', fecha: '2026-11-29', eliminado: true }, { id: 'CRED-10', fecha: '2026-11-30' }, null])).join() === 'CRED-10,CRED-9,CRED-7,CRED-6' && ctx.ctrIdsOrdenados(null).length === 0);
ok('cada fila del listado lleva su número de contrato, en el orden de siempre (el más nuevo arriba)', /<tr data-s="[^"]*" data-id="CRED-9"/.test(pagina) && pagina.indexOf('data-id="CRED-9"') < pagina.indexOf('data-id="CRED-7"') && pagina.indexOf('data-id="CRED-7"') < pagina.indexOf('data-id="CRED-6"'));
// La ventana
const abiertos = []; const verReal = ctx.verContratoById; ctx.verContratoById = id => { abiertos.push(id); };
dentro("_ctrNav.ids = ['CRED-9','CRED-7','CRED-6']; _ctrNav.actual = 'CRED-7';");
auto = false; ctx._mostrarContratoOverlay('CRED-7', '<p>contrato</p>'); auto = true;       // la primera vez la ventana se crea (y con ella, el teclado)
const ov = pag['contrato-overlay'];
ok('en «Ver contrato» hay dos flechas abajo a la izquierda: anterior y siguiente', /<div id="ctr-nav" style="position:fixed;left:18px;bottom:18px;/.test(ov.innerHTML) && /id="ctr-nav-ant" onclick="ctrNavIr\(-1\)" title="Contrato anterior \(flecha izquierda\)" aria-label="Contrato anterior"[^>]*>←<\/button>/.test(ov.innerHTML)
  && /id="ctr-nav-sig" onclick="ctrNavIr\(1\)" title="Contrato siguiente \(flecha derecha\)" aria-label="Contrato siguiente"[^>]*>→<\/button>/.test(ov.innerHTML) && ov.innerHTML.indexOf('ctr-nav-ant') < ov.innerHTML.indexOf('ctr-nav-sig') && ov.style.display === 'block' && !/ disabled/.test(ov.innerHTML));
ctx.ctrNavIr(-1); ctx.ctrNavIr(1);
ok('la de la izquierda abre el contrato anterior y la de la derecha el siguiente', abiertos.join() === 'CRED-6,CRED-9');
dentro("_ctrNav.actual = 'CRED-9';"); ctx._mostrarContratoOverlay('CRED-9', 'x');
ok('en el último contrato la flecha derecha queda deshabilitada (y no hace nada)', /id="ctr-nav-sig" onclick="ctrNavIr\(1\)" disabled/.test(ov.innerHTML) && !/id="ctr-nav-ant" onclick="ctrNavIr\(-1\)" disabled/.test(ov.innerHTML) && (abiertos.length = 0, ctx.ctrNavIr(1), abiertos.length === 0) && ov.scrollTop === 0);
dentro("_ctrNav.actual = 'CRED-6';"); ctx._mostrarContratoOverlay('CRED-6', 'x');
ok('en el primer contrato la flecha izquierda queda deshabilitada', /id="ctr-nav-ant" onclick="ctrNavIr\(-1\)" disabled/.test(ov.innerHTML) && !/id="ctr-nav-sig" onclick="ctrNavIr\(1\)" disabled/.test(ov.innerHTML) && (ctx.ctrNavIr(-1), abiertos.length === 0));
// El teclado
const tecla = (key, extra) => { const e = Object.assign({ key, target: { tagName: 'BODY' }, evitado: false, preventDefault(){ e.evitado = true; } }, extra || {}); teclas.forEach(f => f(e)); return e; };
dentro("_ctrNav.actual = 'CRED-7';"); abiertos.length = 0;
const eI = tecla('ArrowLeft'), eD = tecla('ArrowRight');
ok('con el teclado: flecha izquierda = anterior, flecha derecha = siguiente', teclas.length >= 1 && abiertos.join() === 'CRED-6,CRED-9' && eI.evitado && eD.evitado);
abiertos.length = 0; const eA = tecla('ArrowUp'), eB = tecla('ArrowDown');
ok('las flechas de arriba y abajo NO cambian de contrato: siguen subiendo y bajando el contrato (decisión de Adam)', abiertos.length === 0 && !eA.evitado && !eB.evitado);
tecla('ArrowLeft', { target: { tagName: 'INPUT' } }); tecla('ArrowRight', { ctrlKey: true });
ok('...ni se cambia de contrato mientras se escribe en una casilla o con Ctrl apretado', abiertos.length === 0);
tecla('Escape');
ok('Esc cierra la ventana, como antes', ov.style.display === 'none');
tecla('ArrowLeft'); ok('con la ventana cerrada las flechas no hacen nada', abiertos.length === 0);
// Abrir de verdad: el orden se toma al abrir y se conserva al pasar con las flechas
ctx.verContratoById = verReal; ctx.renderContrato = () => {}; pag.cz = elemento('cz'); pag.cz.innerHTML = '<p>c</p>'; pag['sel-cred'] = elemento('sel-cred'); pag['sel-tipo-doc'] = elemento('sel-tipo-doc');
filas = [fila('CRED-9'), fila('CRED-7'), fila('CRED-6')]; ctx.verContratoById('CRED-7');
filas = [fila('CRED-7')];                                     // el listado de abajo se redibuja (o se filtra) mientras la ventana está abierta
ctx.ctrNavIr(1);
ok('al abrir un contrato se toma el orden del listado, y al pasar con las flechas se conserva aunque el listado cambie debajo', dentro('_ctrNav.actual') === 'CRED-9' && dentro('_ctrNav.ids.join()') === 'CRED-9,CRED-7,CRED-6' && /Contrato · CRED-9/.test(ov.innerHTML) && ov.style.display === 'block');
ctx.cerrarContratoOverlay(); ctx.verContratoById('CRED-7');
ok('...y al abrir de nuevo se vuelve a tomar del listado como esté', dentro('_ctrNav.ids.join()') === 'CRED-7' && / disabled/.test(ov.innerHTML));
// Revisión independiente: al pulsar «Ver» en el aviso de un contrato recién llegado (todavía sin fila en el listado), o con
// el buscador escondiendo esa fila, las dos flechas quedaban apagadas
ctx.cerrarContratoOverlay(); filas = [fila('CRED-7')]; ctx.verContratoById('CRED-9');
ok('un contrato que no está en el listado de la pantalla se puede abrir igual con sus flechas (orden de todos los contratos)', dentro('_ctrNav.ids.join()') === 'CRED-9,CRED-7,CRED-6' && dentro('_ctrNav.actual') === 'CRED-9' && /id="ctr-nav-sig" onclick="ctrNavIr\(1\)" disabled/.test(ov.innerHTML) && !/id="ctr-nav-ant" onclick="ctrNavIr\(-1\)" disabled/.test(ov.innerHTML));
ok('el número del contrato va ESCAPADO en la fila (no recortado): las flechas lo encuentran aunque tenga un espacio o una barra', /var E = _ctrAlEsc;/.test(src('modules/contratos.js')) && /var idE = E\(c\.id\);\s*\n\s*return '<tr data-s="'\+E\(s\)\+'" data-id="'\+idE\+'"/.test(src('modules/contratos.js')) && /data-id="CRED 12\/A&quot;x"/.test((S.creds = [{ id: 'CRED 12/A"x', cli: 'X', modelo: 'M', fecha: '2026-11-30', total: 1, estado: 'activo' }], String(ctx.PG.contratos()))));
ctx.cerrarContratoOverlay();

console.log('\n' + pass + ' OK · ' + fail + ' fallas');
process.exit(fail ? 1 : 0);
