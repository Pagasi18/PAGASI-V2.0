// 2-dic-2026, Sr. Luis Márquez (Verificación Documental), «Visualización de Contratos II»: en Contratos, al tocar un
// contrato se abre «Detalle del Crédito»; abajo a la izquierda van dos flechas para pasar al crédito anterior y al
// siguiente, apagadas en los extremos; con el teclado, flecha izquierda y flecha derecha; Esc cierra la ventana.
// Mismo orden y mismo sentido que las flechas de «Ver contrato» (30-nov): anterior = el más viejo, siguiente = el más nuevo.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (l, v) => { if (v) { pass++; console.log('OK   ' + l); } else { fail++; console.log('FALLA ' + l); } };
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ── Un navegador de mentira: los ids que «existen» viven en `pag`; el pie de la ventana guarda de verdad a sus hijos ──
function elemento(id){
  const e = { id: id || '', textContent: '', value: '', className: '', style: {}, dataset: {}, attrs: {}, checked: false, disabled: false, parentNode: null, scrollTop: 0, children: [], _html: '',
    classList: { add(){}, remove(){}, contains(){ return false; }, toggle(){} },
    get innerHTML(){ return this._html; }, set innerHTML(v){ this._html = String(v); this.children.forEach(h => { h.parentNode = null; if (h.id && pag[h.id] === h) delete pag[h.id]; }); this.children = []; },
    get firstChild(){ return this.children[0] || (this._html ? { texto: true } : null); },
    appendChild(h){ this.children.push(h); h.parentNode = this; if (h.id) pag[h.id] = h; },
    insertBefore(h, ref){ const i = this.children.indexOf(ref); this.children.splice(i < 0 ? 0 : i, 0, h); h.parentNode = this; if (h.id) pag[h.id] = h; },
    removeChild(h){ this.children = this.children.filter(x => x !== h); h.parentNode = null; if (h.id && pag[h.id] === h) delete pag[h.id]; },
    remove(){}, setAttribute(k, v){ this.attrs[k] = String(v); }, getAttribute(k){ return k in this.attrs ? this.attrs[k] : null; }, removeAttribute(k){ delete this.attrs[k]; },
    addEventListener(){}, removeEventListener(){}, click(){}, focus(){}, blur(){}, closest(){ return null; }, matches(){ return false; },
    getBoundingClientRect(){ return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }; }, querySelector(){ return null; }, querySelectorAll(){ return []; } };
  return e;
}
const pag = {}; let filas = []; const FANTASMAS = new Set(['contrato-overlay', 'ln-ventana', 'det-nav', 'det-nav-botones']);
const teclas = [];
const doc = { getElementById(id){ if (pag[id]) return pag[id]; if (FANTASMAS.has(id)) return null; return (pag[id] = elemento(id)); }, querySelector(){ return null; },
  querySelectorAll(q){ return q === '#ctr-tbody tr' ? filas : []; }, createElement(){ return elemento(); }, createTextNode(){ return elemento(); },
  head: elemento(), body: elemento('body'), documentElement: elemento(), addEventListener(t, f){ if (t === 'keydown') teclas.push(f); }, removeEventListener(){} };
const ctx = { console: { log(){}, warn(){}, error(){} }, setTimeout(){ return 0; }, clearTimeout(){}, setInterval(){ return 0; }, clearInterval(){}, requestAnimationFrame(){ return 0; },
  document: doc, navigator: { userAgent: 'node', language: 'es' }, location: { href: 'https://pagasi.io/admin.html', search: '', hash: '', pathname: '/admin.html' },
  localStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} }, sessionStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} },
  fetch(){ return Promise.resolve({ ok: true, json: () => Promise.resolve({}) }); }, alert(){}, prompt(){ return ''; }, confirm(){ return true; },
  open(){ return { document: { write(){}, close(){} } }; }, db: null, storage: null, firebase: undefined, innerWidth: 1440, innerHeight: 900, PG: {} };
ctx.MutationObserver = function(){ return { observe(){}, disconnect(){} }; }; ctx.IntersectionObserver = function(){ return { observe(){}, disconnect(){}, unobserve(){} }; };
ctx.ResizeObserver = function(){ return { observe(){}, disconnect(){} }; }; ctx.addEventListener = function(){}; ctx.removeEventListener = function(){};
ctx.matchMedia = function(){ return { matches: false, addListener(){}, addEventListener(){} }; }; ctx.getComputedStyle = function(){ return { getPropertyValue(){ return ''; } }; };
ctx.scrollTo = function(){}; ctx.history = { state: null, pushState(){}, replaceState(){}, back(){} }; ctx.window = ctx;
const admin = src('admin.html');
const archivos = [...admin.matchAll(/src="((?:assets|logic|modules)\/[^"?]+\.js)/g)].map(m => m[1]);
vm.createContext(ctx); vm.runInContext(archivos.map(f => src(f)).join('\n;\n'), ctx, { filename: 'app.js' });
ctx.toast = () => {}; ctx.setMicon = () => {}; ctx.logActividad = () => {};
const S = ctx.S;
ctx.FIREBASE_CONFIG.projectId = 'pagasi26-65ced';
S.currentUser = { uid: 'u1', nombre: 'Analista de prueba', rol: 'Vendedor', email: 'x@ejemplo.com', permisos: ['dash', 'creditos', 'contratos'] };
const HOY = ctx.hoyLocalISO();
const cred = (n, extra) => Object.assign({ id: 'M-' + n, cli: 'CLIENTE ' + n, clienteId: 'C' + n, modelo: 'MATRIX 150LITE', estado: 'activo', fecha: HOY, total: 1494, precio: 1432, ini: 645, fin: 787,
  cuotaQ: 83, totalCuotas: 18, plazo: 9, pagado: 0, mora: 0 }, extra || {});
S.creds = [cred(1), cred(2), cred(3), cred(4)]; S.clientes = []; S.pagos = []; S.motos = [];
// El listado de Contratos, del más nuevo (arriba) al más viejo: M-4, M-3, M-2, M-1
const fila = (id, oculta) => ({ style: { display: oculta ? 'none' : '' }, getAttribute(k){ return k === 'data-id' ? id : null; } });
const listado = ids => { filas = ids.map(x => Array.isArray(x) ? fila(x[0], true) : fila(x)); };
listado(['M-4', 'M-3', 'M-2', 'M-1']);
const cierres = []; const cerrarDeVerdad = ctx.closeM; ctx.closeM = function(){ cierres.push(1); return cerrarDeVerdad.apply(this, arguments); };
const pie = () => pag.mft, flechas = () => pag['det-nav'] || null, caja = () => pag['det-nav-botones'] || null, titulo = () => String((pag.msb || {}).textContent || '');
const apagada = id => new RegExp('id="' + id + '"[^>]* disabled>').test((flechas() || {}).innerHTML || '');
const tecla = (key, extra) => { const ev = Object.assign({ key, target: { tagName: 'BODY' }, preventDefault(){ this.frenado = true; } }, extra || {}); teclas.forEach(f => f(ev)); return ev; };

// ════════ 1. En Contratos: las flechas ════════
S.page = 'contratos';
ctx.openAmort('M-3');
ok('al abrir el detalle desde Contratos salen las dos flechas, las primeras del pie (abajo a la izquierda)', !!flechas() && pie().children[0] === flechas() && /flex:0 0 auto;align-self:flex-end;margin-right:auto/.test(flechas().style.cssText)
  && /id="det-nav-ant"[^>]*>←<\/button>/.test(flechas().innerHTML) && /id="det-nav-sig"[^>]*>→<\/button>/.test(flechas().innerHTML));
ok('...sin quitar los botones de siempre (Cerrar, Descargar): van a su derecha, en una caja que usa dos líneas si no caben', pie().children.length === 2 && pie().children[1] === caja()
  && /Cerrar<\/button>/.test(caja().innerHTML) && /Descargar PDF<\/button>/.test(caja().innerHTML) && /flex-wrap:wrap/.test(caja().style.cssText) && /justify-content:flex-end/.test(caja().style.cssText));
ok('...y son los mismos botones, letra por letra, que fuera de Contratos', (() => { S.page = 'creditos'; ctx.openAmort('M-3'); const suelto = pie().innerHTML; S.page = 'contratos'; ctx.openAmort('M-3'); return suelto.length > 50 && caja().innerHTML === suelto; })());
ok('...pintar dos veces no los duplica ni los pierde', (() => { const a0 = caja().innerHTML; ctx.detNavPintar('M-3'); return pie().children.length === 2 && caja().innerHTML === a0 && pie().children.filter(h => h.id === 'det-nav').length === 1; })());
ok('...en un crédito del medio las dos están encendidas (y sin el aspecto de apagadas)', !apagada('det-nav-ant') && !apagada('det-nav-sig') && !/opacity|not-allowed/.test(flechas().innerHTML));
ok('...y cada una dice para qué es', /title="Crédito anterior \(flecha izquierda\)" aria-label="Crédito anterior"/.test(flechas().innerHTML) && /title="Crédito siguiente \(flecha derecha\)" aria-label="Crédito siguiente"/.test(flechas().innerHTML));
ok('los botones no llevan el número del crédito escrito dentro del código', !/M-\d/.test(flechas().innerHTML) && /onclick="detNavIr\(-1\)"/.test(flechas().innerHTML) && /onclick="detNavIr\(1\)"/.test(flechas().innerHTML));
ctx.detNavIr(-1);
ok('la flecha izquierda pasa al crédito anterior (el más viejo: una fila más abajo)', /^M-2 /.test(titulo()));
ctx.detNavIr(-1);
ok('...y otra vez, al siguiente más viejo; ahí la izquierda queda apagada', /^M-1 /.test(titulo()) && apagada('det-nav-ant') && !apagada('det-nav-sig'));
ok('...y se VE apagada (más clara y sin la manito), como las de «Ver contrato»; la otra no', /id="det-nav-ant"[^>]* style="opacity:\.35;cursor:not-allowed" disabled>/.test(flechas().innerHTML) && !/id="det-nav-sig"[^>]*(opacity|not-allowed)/.test(flechas().innerHTML));
ok('...en el último no hay a dónde seguir: no hace nada', ctx.detNavIr(-1) === false && /^M-1 /.test(titulo()));
ctx.detNavIr(1); ctx.detNavIr(1); ctx.detNavIr(1);
ok('la flecha derecha vuelve hacia los más nuevos; en el primero queda apagada la derecha', /^M-4 /.test(titulo()) && apagada('det-nav-sig') && !apagada('det-nav-ant') && ctx.detNavIr(1) === false);
ok('al pasar de uno a otro las flechas no se duplican', pie().children.filter(h => h.id === 'det-nav').length === 1);
pag.mbd.scrollTop = 500; ctx.detNavIr(-1);
ok('...y el detalle vuelve arriba', /^M-3 /.test(titulo()) && pag.mbd.scrollTop === 0);
pag.mbd.scrollTop = 500;
ok('...si no hay a dónde ir, se queda donde estaba leyendo', (() => { ctx.detNavIr(1); const r = ctx.detNavIr(1); return r === false && /^M-4 /.test(titulo()); })());

// ════════ 2. Con el teclado ════════
ctx.openAmort('M-3');
let ev = tecla('ArrowLeft');
ok('flecha izquierda del teclado = crédito anterior', /^M-2 /.test(titulo()) && ev.frenado === true);
ev = tecla('ArrowRight'); tecla('ArrowRight');
ok('flecha derecha del teclado = crédito siguiente', /^M-4 /.test(titulo()) && ev.frenado === true);
ev = tecla('ArrowRight');
ok('...en el extremo la tecla no hace nada (ni frena la tecla)', /^M-4 /.test(titulo()) && !ev.frenado);
tecla('ArrowUp'); tecla('ArrowDown');
ok('las flechas de arriba y abajo quedan para subir y bajar el detalle', /^M-4 /.test(titulo()));
tecla('ArrowLeft', { ctrlKey: true }); tecla('ArrowLeft', { altKey: true }); tecla('ArrowLeft', { metaKey: true }); tecla('ArrowLeft', { shiftKey: true });
ok('con Ctrl, Alt, Cmd o Mayús no se cambia de crédito (son atajos del navegador)', /^M-4 /.test(titulo()));
tecla('ArrowLeft', { target: { tagName: 'INPUT' } }); tecla('ArrowLeft', { target: { tagName: 'TEXTAREA' } }); tecla('ArrowLeft', { target: { tagName: 'SELECT' } }); tecla('ArrowLeft', { target: { tagName: 'DIV', isContentEditable: true } });
ok('...ni mientras se escribe en una casilla', /^M-4 /.test(titulo()));
pag['contrato-overlay'] = Object.assign(elemento('contrato-overlay'), { style: { display: 'block' } });
tecla('ArrowLeft');
ok('...ni con el contrato abierto encima a pantalla completa (ahí las teclas son del contrato)', /^M-4 /.test(titulo()));
pag['contrato-overlay'].style.display = 'none'; tecla('ArrowLeft');
ok('...al cerrarlo, vuelven a funcionar', /^M-3 /.test(titulo()));
// con «Ver contrato» ya usado en la sesión (queda escondido) y la lista negra encima: las teclas tampoco tocan el detalle
pag['ln-ventana'] = Object.assign(elemento('ln-ventana'), { style: { display: 'flex' } });
const nLn = cierres.length; tecla('ArrowLeft'); tecla('Escape');
ok('...ni con la ventana de la lista negra encima, aunque el contrato a pantalla completa exista escondido', /^M-3 /.test(titulo()) && cierres.length === nLn && pag.ov.style.display !== 'none');
delete pag['ln-ventana']; delete pag['contrato-overlay'];
const antes = cierres.length; ev = tecla('Escape');
ok('Esc cierra la ventana «Detalle del Crédito»', cierres.length === antes + 1 && pag.ov.style.display === 'none' && ev.frenado === true);
ok('...y con la ventana cerrada las teclas ya no hacen nada', (() => { const t = titulo(), n = cierres.length; tecla('ArrowLeft'); tecla('Escape'); return titulo() === t && cierres.length === n && !flechas(); })());

// ════════ 3. El orden es el del listado que se ve ════════
listado(['M-4', ['M-3'], 'M-2', 'M-1']);       // el buscador escondió M-3
ctx.openAmort('M-4'); ctx.detNavIr(-1);
ok('se salta los contratos que el buscador esconde', /^M-2 /.test(titulo()));
listado(['M-2', 'M-1']);                        // el crédito abierto no está entre las filas visibles
ctx.openAmort('M-4');
ok('si el crédito abierto no está en el listado visible, se usa el orden de todos (las flechas no quedan muertas)', !!flechas() && (!apagada('det-nav-ant') || !apagada('det-nav-sig')));
listado(['M-1']); ctx.openAmort('M-1');
ok('con un solo contrato en la lista, las dos flechas salen apagadas', apagada('det-nav-ant') && apagada('det-nav-sig'));
listado(['M-4', 'M-3', 'M-2', 'M-1']);
// con el buscador puesto solo se ven M-4 y M-2; con la ventana abierta el listado de atrás se redibuja entero
listado(['M-4', ['M-3'], 'M-2', ['M-1']]); ctx.openAmort('M-4'); listado(['M-4', 'M-3', 'M-2', 'M-1']);
ctx.detNavIr(-1);
ok('mientras se pasa de uno a otro el orden no cambia, aunque el listado de atrás se redibuje', /^M-2 /.test(titulo()));
ok('...y las flechas se apagan según ESE orden (M-2 es el último de lo que se buscó)', apagada('det-nav-ant') && !apagada('det-nav-sig') && ctx.detNavIr(-1) === false && /^M-2 /.test(titulo()));
ctx.detNavIr(1);
ok('...de vuelta igual: al primero de lo que se buscó, sin pasar por los escondidos', /^M-4 /.test(titulo()) && apagada('det-nav-sig') && ctx.detNavIr(1) === false);
ctx.closeM(); ctx.openAmort('M-4');
ok('...al abrir otro desde el listado, el orden vuelve a ser el que se ve', (() => { ctx.detNavIr(-1); return /^M-3 /.test(titulo()); })());
// un crédito que el detalle no puede abrir (número guardado como número) no deja la flecha trancada: se salta
S.creds.push(cred(9, { id: 7 })); listado(['M-4', '7', 'M-3', 'M-2', 'M-1']);
ctx.openAmort('M-4');
ok('un crédito que el detalle no puede abrir se salta (la flecha no se queda trancada)', ctx.detNavIr(-1) === true && /^M-3 /.test(titulo()));
S.creds = S.creds.filter(c => c.id !== 7);
// borraron el crédito vecino con la ventana abierta: la flecha no hace nada (y no dice que hizo)
listado(['M-4', 'M-3', 'M-2', 'M-1']); ctx.openAmort('M-4');
const todosLosCreds = S.creds; S.creds = S.creds.filter(c => c.id !== 'M-3');
const evQ = tecla('ArrowLeft');
ok('si el crédito vecino ya no existe, la flecha no hace nada ni frena la tecla', /^M-4 /.test(titulo()) && !evQ.frenado && ctx.detNavIr(-1) === false);
S.creds = todosLosCreds;
listado(['M-4', 'M-3', 'M-2', 'M-1']); ctx.closeM();

// ════════ 4. Fuera de Contratos, nada cambia ════════
S.page = 'creditos';
ctx.openAmort('M-3');
ok('el mismo detalle abierto desde Créditos no trae flechas ni caja: el pie queda como siempre', !flechas() && !caja() && pie().children.length === 0 && /Cerrar<\/button>/.test(pie().innerHTML));
const t0 = titulo(), c0 = cierres.length; tecla('ArrowLeft'); tecla('ArrowRight'); tecla('Escape');
ok('...ni responde a las teclas (queda como estaba)', titulo() === t0 && cierres.length === c0 && ctx.detNavIr(-1) === false);
S.page = 'cobranza'; ctx.openAmort('M-2');
ok('...desde Cobranza tampoco', !flechas());
S.page = 'contratos'; ctx.openAmort('M-2');
ok('al volver a Contratos, salen otra vez', !!flechas());
ctx.closeM();
// otra ventana que use el mismo pie se lleva las flechas
ctx.openAmort('M-2'); pag.mft.innerHTML = '<button>Guardar</button>';
ok('si otra ventana ocupa el pie, las flechas desaparecen y las teclas no la tocan', !flechas() && !caja() && pie().innerHTML === '<button>Guardar</button>' && (() => { const n = cierres.length; tecla('Escape'); tecla('ArrowLeft'); return cierres.length === n; })());

// ════════ 5. El enganche ════════
const pagos = src('logic/pagos.js'), fAm = pagos.slice(pagos.indexOf('function openAmort(id){'), pagos.indexOf('\n}\n', pagos.indexOf('function openAmort(id){')));
ok('openAmort pinta las flechas después de armar el pie y antes de mostrar la ventana', fAm.indexOf("$('mft').innerHTML=") > 0 && fAm.indexOf("if(typeof detNavPintar==='function') detNavPintar(id);") > fAm.indexOf("$('mft').innerHTML=") && fAm.indexOf("$('ov').style.display='flex'") > fAm.indexOf('detNavPintar(id)'));
ok('el listado de Contratos sigue abriendo el detalle con el número en data-id', /data-id="'\+idE\+'" style="cursor:pointer" onclick="openAmort\(this\.dataset\.id\)"/.test(src('modules/contratos.js')));
ok('el pie de las ventanas pasa a otra línea cuando los botones no caben (antes los de la izquierda quedaban tapados)', /\.m-ft\{[^}]*display:flex;flex-wrap:wrap;[^}]*justify-content:flex-end/.test(src('assets/pagasi.css')));
ok('las flechas de «Ver contrato» siguen como estaban', typeof ctx.ctrNavIr === 'function' && ctx.ctrNavVecino(['M-4', 'M-3', 'M-2'], 'M-3', -1) === 'M-2' && ctx.ctrNavVecino(['M-4', 'M-3', 'M-2'], 'M-3', 1) === 'M-4');

console.log('\n' + pass + ' pruebas OK, ' + fail + ' fallas');
process.exit(fail ? 1 : 0);
