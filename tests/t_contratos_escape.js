// 30-nov-2026: la pantalla de Contratos pintaba datos de la base sin escapar (lo encontró la revisión independiente
// de ese día; ya existía de antes). El nombre del cliente iba tal cual en la celda y en su `title`, y el número del
// contrato iba escrito dentro de los onclick (openAmort('…'), verContratoById('…'), descargarContratoPDFById('…')).
// Regla del proyecto: todo texto de la base se escapa al pintarlo y ningún dato de la base va dentro de un onclick
// (va en data-… y se lee con this.dataset).
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (l, v) => { if (v) { pass++; console.log('OK   ' + l); } else { fail++; console.log('FALLA ' + l); } };
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
process.on('unhandledRejection', e => { fail++; console.log('FALLA promesa rechazada: ' + (e && e.message)); });

// ── Un navegador de mentira (el mismo de t_verificacion_contratos.js) ──
function elemento(id){ const e = { id: id || '', innerHTML: '', textContent: '', value: '', placeholder: '', className: '', style: {}, dataset: {}, attrs: {}, checked: false, disabled: false, parentNode: null, scrollTop: 0, options: [], children: [],
  classList: { add(){}, remove(){}, contains(){ return false; }, toggle(){} },
  appendChild(h){ e.children.push(h); h.parentNode = e; }, removeChild(h){ e.children = e.children.filter(x => x !== h); h.parentNode = null; }, remove(){}, insertBefore(){},
  setAttribute(k, v){ e.attrs[k] = String(v); }, getAttribute(k){ return k in e.attrs ? e.attrs[k] : null; }, removeAttribute(k){ delete e.attrs[k]; },
  addEventListener(){}, removeEventListener(){}, click(){}, focus(){}, blur(){}, closest(){ return null; }, matches(){ return false; },
  getBoundingClientRect(){ return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }; }, querySelector(){ return null; }, querySelectorAll(){ return []; } }; return e; }
const pag = {}; let auto = true;
const cuerpo = elemento('body');
cuerpo.appendChild = h => { cuerpo.children.push(h); h.parentNode = cuerpo; if (h.id) pag[h.id] = h; };
const doc = { getElementById(id){ if (pag[id]) return pag[id]; if (!auto) return null; return (pag[id] = elemento(id)); }, querySelector(){ return null; }, querySelectorAll(){ return []; },
  createElement(){ return elemento(); }, createTextNode(){ return elemento(); }, head: elemento(), body: cuerpo, documentElement: elemento(), addEventListener(){}, removeEventListener(){}, activeElement: null };
const ctx = { console: { log(){}, warn(){}, error(){} }, setTimeout(){ return 0; }, clearTimeout(){}, setInterval(){ return 0; }, clearInterval(){}, requestAnimationFrame(){ return 0; },
  document: doc, navigator: { userAgent: 'node', language: 'es' }, location: { href: 'https://pagasi.io/admin.html', search: '', hash: '', pathname: '/admin.html' },
  localStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} }, sessionStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} },
  fetch(){ return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }); }, alert(){}, prompt(){ return ''; }, confirm(){ return true; },
  open(){ return { document: { write(){}, close(){} } }; }, db: null, storage: null, firebase: undefined, innerWidth: 1440, innerHeight: 900, PG: {} };
ctx.MutationObserver = function(){ return { observe(){}, disconnect(){} }; }; ctx.IntersectionObserver = function(){ return { observe(){}, disconnect(){}, unobserve(){} }; };
ctx.ResizeObserver = function(){ return { observe(){}, disconnect(){} }; }; ctx.addEventListener = function(){}; ctx.removeEventListener = function(){};
ctx.matchMedia = function(){ return { matches: false, addListener(){}, addEventListener(){} }; }; ctx.getComputedStyle = function(){ return { getPropertyValue(){ return ''; } }; };
ctx.scrollTo = function(){}; ctx.history = { state: null, pushState(){}, replaceState(){}, back(){} }; ctx.window = ctx;
const admin = src('admin.html');
const archivos = [...admin.matchAll(/src="((?:assets|logic|modules)\/[^"?]+\.js)/g)].map(m => m[1]);
vm.createContext(ctx); vm.runInContext(archivos.map(f => src(f)).join('\n;\n'), ctx, { filename: 'app.js' });
ctx.toast = () => {}; ctx.logActividad = () => {};
const S = ctx.S;
S.currentUser = { uid: 'U-1', nombre: 'Prueba', email: 'x@ejemplo.com', rol: 'Administrador', permisos: [] };

// ── Lo que hay «en la base»: un nombre con una etiqueta que ejecuta código y números de contrato con comillas ──
const MALO = '<img src=x onerror=alert(1)>';
const ID_COMILLA = "CRED-7'x", ID_DOBLE = 'CRED-8"y', ID_TODO = "CRED-9');alert(2);('<b>&";
S.concesionarios = [{ id: 'CONC-1', nombre: 'MOTOS "EL REY" <script>alert(3)</script>' }];
S.motos = []; S.clientes = []; S.page = 'contratos';
S.creds = [
  { id: ID_COMILLA, cli: 'PEDRO ' + MALO, modelo: 'OWEN <b>200S</b>', concesionarioId: 'CONC-1', fecha: '2026-11-30', total: 1500, estado: 'activo' },
  { id: ID_DOBLE, cli: 'ANA "LA NEGRA" O\'BRIEN & HIJOS', modelo: 'VELOZ', fecha: '2026-11-29', total: 900, estado: 'activo', mora: 12 },
  { id: ID_TODO, cli: MALO, modelo: MALO, fecha: '2026-11-28<i>', total: 700, estado: 'cancelado' },
  { id: 'CRED-10', cli: 'NORMAL PEREZ', modelo: 'JAGUAR 150', fecha: '2026-11-27', total: 800, estado: 'activo' }];
const html = String(ctx.PG.contratos());
const tbody = html.split('<tbody id="ctr-tbody">')[1].split('</tbody>')[0];
const filas = tbody.split('</tr>').filter(x => /<tr /.test(x));
const desescapar = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const onclicks = h => (h.match(/onclick="[^"]*"/g) || []).map(x => x.slice(9, -1));
const atributo = (h, nombre) => (h.match(new RegExp(' ' + nombre + '="([^"]*)"', 'g')) || []).map(x => x.slice(nombre.length + 3, -1));

// ════════ 1. El listado ════════
ok('un nombre de cliente con una etiqueta <img onerror=…> NO llega a la página como etiqueta', !/<img/i.test(html) && !/<script/i.test(html.replace(/<script>alert\(3\)<\/script>/g, 'X')) && !/<script>alert/.test(html));
ok('...sale escrito como texto, en la celda y en su title', /title="PEDRO &lt;img src=x onerror=alert\(1\)&gt;">PEDRO &lt;img src=x onerror=alert\(1\)&gt;<\/div>/.test(tbody));
ok('...y lo mismo el modelo y el concesionario (con sus comillas)', /<td class="tds">OWEN &lt;b&gt;200S&lt;\/b&gt;<\/td>/.test(tbody) && /title="MOTOS &quot;EL REY&quot; &lt;script&gt;alert\(3\)&lt;\/script&gt;">MOTOS &quot;EL REY&quot; &lt;script&gt;/.test(tbody));
ok('un nombre con comillas, apóstrofo y & se lee igual que como está guardado', desescapar(atributo(filas[1], 'title')[0]) === 'ANA "LA NEGRA" O\'BRIEN & HIJOS' && /">ANA &quot;LA NEGRA&quot; O&#39;BRIEN &amp; HIJOS<\/div>/.test(filas[1]));
ok('la tabla no se rompe: sigue habiendo una fila por contrato, cada una con sus 8 celdas', filas.length === 4 && filas.every(f => (f.match(/<td[ >]/g) || []).length === 8));
ok('ningún onclick del listado lleva escrito un dato de la base: son siempre los mismos, y leen el número de data-id', onclicks(tbody).length === 16
  && onclicks(tbody).every(x => ['openAmort(this.dataset.id)', 'event.stopPropagation()', 'event.stopPropagation();verContratoById(this.dataset.id)', 'descargarContratoPDFById(this.dataset.id)'].indexOf(x) > -1));
// Cada etiqueta de la fila es una de las de siempre y solo trae los atributos de siempre: nada de lo que viene de la
// base consigue cerrar un atributo, abrir una etiqueta ni colar un onerror/onfocus.
const etiquetas = f => f.match(/<[^>]*>/g) || [];
const deSiempre = /^<\/?(tr|td|div|span|button)((?: (?:class|style|title|data-s|data-id|onclick)="[^"]*")*)>$/;
ok('...ni un número de contrato con comilla consigue cerrar el atributo ni colar otro (onerror, onfocus…)', filas.every(f => etiquetas(f).length === 29 && etiquetas(f).every(t => deSiempre.test(t)))
  && filas.every(f => !/[<>"]/.test(f.replace(/<[^>]*>/g, ''))));
const ids = [ID_COMILLA, ID_DOBLE, ID_TODO, 'CRED-10'];
ok('el número del contrato le llega ENTERO a cada botón (fila, «Ver» y «↓ PDF»), aunque tenga comillas', filas.every((f, i) => { const d = atributo(f, 'data-id'); return d.length === 3 && d.every(x => desescapar(x) === ids[i]); }));
ok('...y se ve escrito como texto en su celda', tbody.indexOf('<td class="tdm" style="font-family:var(--fd)">CRED-7&#39;x</td>') > -1 && tbody.indexOf('>CRED-8&quot;y</td>') > -1 && tbody.indexOf(">CRED-9&#39;);alert(2);(&#39;&lt;b&gt;&amp;</td>") > -1);
ok('el buscador sigue encontrando por nombre, modelo y concesionario (el texto de búsqueda va escapado, no recortado)', desescapar(atributo(filas[0], 'data-s')[0]).indexOf('pedro <img src=x onerror=alert(1)>') > -1 && desescapar(atributo(filas[0], 'data-s')[0]).indexOf('owen <b>200s</b>') > -1
  && desescapar(atributo(filas[3], 'data-s')[0]) === 'cred-10 normal perez jaguar 150  activo');
ok('un contrato normal se pinta igual que antes', /<tr data-s="cred-10 normal perez jaguar 150  activo" data-id="CRED-10" style="cursor:pointer" onclick="openAmort\(this\.dataset\.id\)"><td class="tdm" style="font-family:var\(--fd\)">CRED-10<\/td>/.test(tbody)
  && />NORMAL PEREZ<\/div><\/td><td class="tds">JAGUAR 150<\/td>/.test(tbody) && /En mora 12d<\/span>/.test(tbody) && />Cancelado<\/span>/.test(tbody));

// ════════ 2. El resto de la pantalla (desplegable del generador, «Contratos Activos» y «Archivados») ════════
const resto = html.split('</tbody>')[1];
ok('el desplegable del generador lleva el número y el nombre escapados', resto.indexOf('<option value="CRED-7&#39;x">CRED-7&#39;x — PEDRO &lt;img src=x onerror=alert(1)&gt; · OWEN &lt;b&gt;200S&lt;/b&gt;</option>') > -1 && resto.indexOf('<option value="CRED-8&quot;y">') > -1);
ok('las listas «Contratos Activos» y «Archivados» también: nombre, modelo, fecha y estado como texto', resto.indexOf('>CRED-7&#39;x — PEDRO &lt;img src=x onerror=alert(1)&gt;</div>') > -1 && resto.indexOf('&lt;img src=x onerror=alert(1)&gt; · 2026-11-28&lt;i&gt; · <span style="color:#6b7280;font-weight:700">cancelado</span>') > -1);
ok('...y sus botones de descargar leen el número de data-id', (resto.match(/data-id="[^"]*" onclick="descargarContratoPDFById\(this\.dataset\.id\)"/g) || []).length === 4
  && onclicks(resto).every(x => /^[A-Za-z]+\((this\.dataset\.id)?\)$/.test(x)));
ok('en toda la pantalla, ningún onclick lleva un dato de la base', onclicks(html).every(x => !/CRED|PEDRO|ANA|alert/.test(x)));

// ════════ 3. La ventana «Ver contrato» ════════
auto = false; ctx._mostrarContratoOverlay(ID_TODO, '<p>contrato</p>'); auto = true;
const ov = pag['contrato-overlay'].innerHTML;
ok('en «Ver contrato» el número va escapado en el título (no recortado)', ov.indexOf("Contrato · CRED-9&#39;);alert(2);(&#39;&lt;b&gt;&amp;</div>") > -1);
ok('...y el botón «Descargar PDF» lo lee de data-id: no va escrito dentro del onclick', ov.indexOf('<button data-id="CRED-9&#39;);alert(2);(&#39;&lt;b&gt;&amp;" onclick="descargarContratoPDFById(this.dataset.id)"') > -1
  && onclicks(ov).every(x => ['descargarContratoPDFById(this.dataset.id)', 'cerrarContratoOverlay()', 'ctrNavIr(-1)', 'ctrNavIr(1)'].indexOf(x) > -1));
const descargados = []; ctx.descargarContratoPDFById = id => { descargados.push(id); };
vm.runInContext('(function(){ ' + onclicks(ov)[0] + ' })', ctx).call({ dataset: { id: desescapar(atributo(ov, 'data-id')[0]) } });
ok('...al pulsarlo descarga ESE contrato, con su número completo', descargados.length === 1 && descargados[0] === ID_TODO);

// ════════ 4. Que no vuelva a pasar ════════
const modulo = src('modules/contratos.js'), logica = src('logic/contratos.js');
const pantalla = modulo.split('// ALERTA DE CONTRATO NUEVO')[0];
ok('en el código de la pantalla no queda ningún onclick armado pegándole un dato', !/onclick=\\?"[^"\n]*\\'' *\+/.test(pantalla) && !/onclick="[^"\n]*\$\{/.test(pantalla)
  && !/onclick=\\?"[^"\n]*\\'' *\+/.test(logica.split('function _mostrarContratoOverlay')[1]));
ok('...ni un dato del crédito pintado sin pasar por el escapador', !/'\+\(?c\.(id|cli|modelo|fecha|estado)\b/.test(pantalla.split('return`<div class="page">')[1].replace(/var s = [^\n]*\n/, '')) && !/\$\{c\.(id|cli|modelo)\}/.test(pantalla));

console.log('\n' + pass + ' OK · ' + fail + ' fallas');
process.exit(fail ? 1 : 0);
