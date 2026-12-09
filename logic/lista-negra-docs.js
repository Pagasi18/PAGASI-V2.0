// ══════════════════════════════════════════════════════════════════
// LISTA NEGRA → «LEER DOCUMENTOS» (28-nov-2026)
// ══════════════════════════════════════════════════════════════════
// Lo pidió el Sr. Luis Márquez (Verificación Documental): subir los papeles del cliente (cédula, RIF, carta
// de residencia, dos referencias personales con sus cédulas, constancia de trabajo o certificación de
// ingresos; PDF o fotos, a veces con letra a mano) y que el sistema saque de ahí los datos de la ficha.
// Decisiones de Adam: va dentro de Lista negra; por ahora solo Verificación (el mismo permiso «Lista
// negra») y los administradores; si el ingreso viene en bolívares, la persona escoge entre convertirlo con
// la tasa del día o escribirlo ella.
//
// Cómo trabaja:
//   1. La persona escoge los archivos. Las fotos se achican aquí mismo antes de salir.
//   2. Van al servidor (POST /equipo, accion «leerDocumentos»), que se los pasa a OpenAI con las
//      instrucciones de Luis. Lo que no se lee con claridad vuelve vacío: no se adivina nada.
//   3. Aquí se muestran los datos en casillas para revisarlos contra el papel, se revisa en la lista negra
//      al cliente y a las dos referencias, y con un botón pasan a «Nuevo cliente» (que es donde se guardan,
//      con su freno de siempre). Esta pantalla no guarda nada: ni los archivos ni los datos.
// Ningún dato leído va dentro de un onclick: va en data-… o en el estado (_lnd).

var LND_MB = 1024 * 1024;
var LND_MAX_ARCHIVOS = 12;
var LND_MAX_PDF = 10 * LND_MB;        // cada PDF
var LND_MAX_TOTAL = 11 * LND_MB;      // todo junto, ya preparado (el servidor acepta 12)
var LND_LADO = 2000;                  // las fotos salen con este lado mayor como mucho (se lee bien la letra a mano)
var LND_JPG = 0.82;
var LND_ESPERA_MS = 230 * 1000;       // subir (con internet lento, hasta 2 minutos) + leer; el servidor corta a los 100 segundos de recibirlos
var LND_REVISAR_MS = 700;             // al escribir una cédula o un teléfono, se espera esto antes de revisar en la lista negra

// Las casillas: [clave, etiqueta, grupo, tipo]. Son las que nombró Luis, con el nombre que tienen en la ficha.
var LND_CAMPOS = [
  ['nombre', 'Nombre completo', 'cliente'], ['cedula', 'N° Cédula', 'cliente'], ['rif', 'RIF', 'cliente'],
  ['fecha_nacimiento', 'Fecha de nacimiento', 'cliente', 'date'], ['ciudad', 'Ciudad (y Ciudad / Municipio)', 'cliente'],
  ['direccion', 'Detalle (apto, piso, referencia)', 'cliente', 'area'],
  ['empresa', 'Empresa', 'trabajo'], ['cargo', 'Cargo / actividad', 'trabajo'], ['dir_trabajo', 'Dirección de trabajo', 'trabajo'],
  ['tel_trabajo', 'Teléfono laboral', 'trabajo'], ['ingreso', 'Ingreso mensual propio (USD)', 'trabajo', 'number'],
  ['r1n', 'Nombre', 'ref1'], ['r1ci', 'Cédula', 'ref1'], ['r1t', 'Teléfono', 'ref1'],
  ['r2n', 'Nombre', 'ref2'], ['r2ci', 'Cédula', 'ref2'], ['r2t', 'Teléfono', 'ref2']
];
var LND_GRUPOS = [['cliente', 'Cliente'], ['trabajo', 'Trabajo e ingreso'], ['ref1', 'Referencia 1'], ['ref2', 'Referencia 2']];
// Las casillas que, al cambiar, vuelven a revisarse en la lista negra
var LND_REVISABLES = { cedula: 1, r1ci: 1, r1t: 1, r2ci: 1, r2t: 1 };
var LND_PERIODO_TXT = { mensual: 'al mes', quincenal: 'cada quincena', semanal: 'a la semana', anual: 'al año' };
var LND_ORIGEN_TXT = { constancia_trabajo: 'la constancia de trabajo', certificacion_ingresos: 'la certificación de ingresos' };

// ── Lógica sin pantalla (la usan las pruebas) ────────────────────────────────
function lndEsc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(m){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
function lndTexto(v, n){ return (typeof v === 'string' ? v : (typeof v === 'number' && isFinite(v) ? String(v) : '')).replace(/\s+/g, ' ').trim().slice(0, n || 240); }
// Los textos, como los escribe el sistema en todas sus casillas (assets/public/mayusculas.js): en mayúsculas
// y sin tildes; la Ñ se queda
function lndMayus(s, n){ return lndTexto(s, n || 120).replace(/[ñÑ]/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'Ñ').toUpperCase(); }
function lndPeso(n){ n = +n || 0; return n >= LND_MB ? (n / LND_MB).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function lndNum(n, dec){ try { return (+n || 0).toLocaleString('es-VE', { minimumFractionDigits: dec == null ? 2 : dec, maximumFractionDigits: dec == null ? 2 : dec }); } catch(e){ return String(n); } }

// Qué es un archivo: 'pdf', 'imagen', 'word' (no se lee: hay que guardarlo como PDF) o '' (otra cosa)
function lndTipoDe(f){
  var mime = String((f && f.type) || '').toLowerCase(), nombre = String((f && f.name) || '').toLowerCase();
  if(mime === 'application/pdf' || /\.pdf$/.test(nombre)) return 'pdf';
  if(/msword|wordprocessingml|opendocument\.text|rtf/.test(mime) || /\.(docx?|odt|rtf)$/.test(nombre)) return 'word';
  if(mime.indexOf('image/') === 0 || /\.(jpe?g|png|webp|gif|bmp|heic|heif|tiff?)$/.test(nombre)) return 'imagen';
  return '';
}
// Lo que pesará al salir: un PDF sale como está; una foto sale achicada (rara vez pasa de 1 MB)
function lndPesoSalida(a){ return a.tipo === 'pdf' ? (+a.bytes || 0) : Math.min(+a.bytes || 0, 0.9 * LND_MB); }
// Suma archivos a los que ya hay. Devuelve { lista, errores: [frases para la persona] }
function lndSumarArchivos(actuales, nuevos, sec){
  var lista = (actuales || []).slice(), errores = [], n = sec || 0;
  (nuevos || []).forEach(function(f){
    var nombre = String((f && f.name) || 'archivo'), tipo = lndTipoDe(f), bytes = +(f && f.size) || 0;
    if(tipo === 'word'){ errores.push('«' + nombre + '» es de Word: ábrelo, guárdalo como PDF y sube el PDF.'); return; }
    if(!tipo){ errores.push('«' + nombre + '» no es un PDF ni una foto.'); return; }
    if(!bytes){ errores.push('«' + nombre + '» está vacío.'); return; }
    if(tipo === 'pdf' && bytes > LND_MAX_PDF){ errores.push('«' + nombre + '» pesa ' + lndPeso(bytes) + ': el máximo por PDF es ' + lndPeso(LND_MAX_PDF) + '. Sube solo las páginas que hacen falta.'); return; }
    if(lista.length >= LND_MAX_ARCHIVOS){ errores.push('«' + nombre + '» no entró: el máximo es ' + LND_MAX_ARCHIVOS + ' archivos por lectura.'); return; }
    if(lista.some(function(a){ return a.nombre === nombre && a.bytes === bytes; })) return;      // el mismo, dos veces
    var a = { id: ++n, nombre: nombre, tipo: tipo, bytes: bytes, file: f };
    var total = lista.reduce(function(s, x){ return s + lndPesoSalida(x); }, 0) + lndPesoSalida(a);
    if(total > LND_MAX_TOTAL){ errores.push('«' + nombre + '» no entró: todos juntos pasarían de ' + lndPeso(LND_MAX_TOTAL) + '.'); return; }
    lista.push(a);
  });
  return { lista: lista, errores: errores, sec: n };
}

// Lo que manda el servidor, revisado otra vez aquí: solo textos y números con la forma esperada
function lndDatosValidos(d){
  d = d && typeof d === 'object' ? d : {};
  var c = d.cliente && typeof d.cliente === 'object' ? d.cliente : {}, t = d.trabajo && typeof d.trabajo === 'object' ? d.trabajo : {}, i = d.ingreso && typeof d.ingreso === 'object' ? d.ingreso : {};
  var docs = {}, dd = d.documentos && typeof d.documentos === 'object' ? d.documentos : {};
  ['cedula', 'rif', 'carta_residencia', 'referencia_personal', 'cedula_referencia', 'constancia_trabajo', 'certificacion_ingresos', 'estado_cuenta', 'otro'].forEach(function(k){ docs[k] = Math.max(0, Math.min(40, parseInt(dd[k], 10) || 0)); });
  var num = function(v){ v = +v; return isFinite(v) && v > 0 && v < 1e12 ? Math.round(v * 100) / 100 : 0; };
  var refs = (Array.isArray(d.referencias) ? d.referencias : []).slice(0, 2).map(function(r){ r = r && typeof r === 'object' ? r : {}; return { nombre: lndTexto(r.nombre, 80), cedula: lndTexto(r.cedula, 14), telefono: lndTexto(r.telefono, 20) }; });
  while(refs.length < 2) refs.push({ nombre: '', cedula: '', telefono: '' });
  return {
    documentos: docs,
    cliente: { nombre: lndTexto(c.nombre, 80), cedula: lndTexto(c.cedula, 14), rif: lndTexto(c.rif, 16), fecha_nacimiento: /^\d{4}-\d{2}-\d{2}$/.test(String(c.fecha_nacimiento || '')) ? String(c.fecha_nacimiento) : '', ciudad: lndTexto(c.ciudad, 60), direccion: lndTexto(c.direccion, 240) },
    trabajo: { empresa: lndTexto(t.empresa, 100), cargo: lndTexto(t.cargo, 80), direccion: lndTexto(t.direccion, 200), telefono: lndTexto(t.telefono, 20) },
    ingreso: { monto: num(i.monto), moneda: ['USD', 'BS', 'EUR'].indexOf(i.moneda) > -1 ? i.moneda : '', periodo: LND_PERIODO_TXT[i.periodo] ? i.periodo : '', origen: LND_ORIGEN_TXT[i.origen] ? i.origen : '', mensual: num(i.mensual) },
    referencias: refs,
    notas: (Array.isArray(d.notas) ? d.notas : []).map(function(n){ return lndTexto(n, 220); }).filter(Boolean).slice(0, 14)
  };
}
// Las casillas llenas con lo leído. El ingreso solo entra solo si el papel ya lo dice en dólares y por mes
// (o por quincena, semana o año: la cuenta a un mes es exacta). En bolívares lo decide la persona.
function lndFormDe(d){
  d = lndDatosValidos(d);
  var r1 = d.referencias[0], r2 = d.referencias[1];
  return {
    nombre: lndMayus(d.cliente.nombre), cedula: d.cliente.cedula, rif: d.cliente.rif, fecha_nacimiento: d.cliente.fecha_nacimiento, ciudad: lndMayus(d.cliente.ciudad, 60), direccion: lndMayus(d.cliente.direccion, 240),
    empresa: lndMayus(d.trabajo.empresa, 100), cargo: lndMayus(d.trabajo.cargo, 80), dir_trabajo: lndMayus(d.trabajo.direccion, 200), tel_trabajo: d.trabajo.telefono,
    ingreso: (d.ingreso.moneda === 'USD' && d.ingreso.mensual > 0) ? String(d.ingreso.mensual) : '',
    r1n: lndMayus(r1.nombre), r1ci: r1.cedula, r1t: r1.telefono, r2n: lndMayus(r2.nombre), r2ci: r2.cedula, r2t: r2.telefono
  };
}
// Bolívares al mes → dólares, con la tasa del día. 0 si no hay con qué.
function lndUsdConTasa(ingreso, tasa){
  tasa = +tasa || 0;
  if(!ingreso || ingreso.moneda !== 'BS' || !(ingreso.mensual > 0) || !(tasa > 1)) return 0;
  return Math.round(ingreso.mensual / tasa * 100) / 100;
}
// La tasa del dólar del BCV DE HOY, la que el sistema baja cada día (logic/bcv-auto.js). Si la de hoy todavía
// no está (no se pudo bajar), devuelve 0: no se convierte con una tasa de otro día.
function lndTasaHoy(){
  try {
    if(typeof _bcvAutoEstado === 'undefined' || _bcvAutoEstado !== 'ok') return 0;
    var t = parseFloat(_bcvAutoTasa) || 0, hoy = typeof hoyLocalISO === 'function' ? hoyLocalISO() : '';
    if(hoy && typeof _bcvAutoFecha !== 'undefined' && _bcvAutoFecha && String(_bcvAutoFecha).slice(0, 10) !== hoy) return 0;
    return t > 1 ? t : 0;
  } catch(e){ return 0; }
}
// Qué decir del ingreso que se leyó
function lndIngresoTxt(ingreso){
  if(!ingreso || !(ingreso.monto > 0)) return 'No se leyó el ingreso en los documentos: escríbelo tú, en dólares.';
  var mon = ingreso.moneda === 'USD' ? 'US$ ' : ingreso.moneda === 'BS' ? 'Bs ' : ingreso.moneda === 'EUR' ? '€ ' : '';
  var de = LND_ORIGEN_TXT[ingreso.origen] ? 'Según ' + LND_ORIGEN_TXT[ingreso.origen] + ': ' : 'Según los documentos: ';
  var t = de + mon + lndNum(ingreso.monto) + (ingreso.periodo ? ' ' + LND_PERIODO_TXT[ingreso.periodo] : ' (no dice cada cuánto)');
  if(ingreso.periodo && ingreso.periodo !== 'mensual' && ingreso.mensual > 0) t += ', que son ' + mon + lndNum(ingreso.mensual) + ' al mes';
  if(!ingreso.moneda) t += '. No dice en qué moneda';
  return t + '.';
}
// Lo leído, como una ficha de cliente a medio llenar (lo que abre «Nuevo cliente»)
function lndClienteDe(f){
  f = f || {};
  var t = function(k, n){ return lndTexto(f[k], n); }, ing = parseFloat(String(f.ingreso == null ? '' : f.ingreso).replace(',', '.'));
  return {
    nombre: lndMayus(f.nombre), cedula: t('cedula', 14).toUpperCase(), rif: t('rif', 16).toUpperCase(), ciudad: lndMayus(f.ciudad, 60), dir: lndMayus(f.direccion, 240),
    fecha_nacimiento: /^\d{4}-\d{2}-\d{2}$/.test(String(f.fecha_nacimiento || '')) ? String(f.fecha_nacimiento) : '',
    empresa: lndMayus(f.empresa, 100), cargo: lndMayus(f.cargo, 80), dir_trabajo: lndMayus(f.dir_trabajo, 200), tel_trabajo: t('tel_trabajo', 20),
    ingreso: isFinite(ing) && ing > 0 ? Math.round(ing * 100) / 100 : '',
    ref1: { nom: lndMayus(f.r1n), ci: t('r1ci', 14).toUpperCase(), tel: t('r1t', 20) }, ref2: { nom: lndMayus(f.r2n), ci: t('r2ci', 14).toUpperCase(), tel: t('r2t', 20) }
  };
}
// Qué papeles se encontraron: [{ txt, estado: 'ok' | 'falta' | 'gris' }]
function lndDocumentosDe(docs){
  docs = docs || {};
  var uno = function(k, txt){ return { txt: txt, estado: docs[k] > 0 ? 'ok' : 'falta' }; };
  var dos = function(k, txt){ var n = Math.min(2, docs[k] || 0); return { txt: txt + ' (' + n + ' de 2)', estado: n >= 2 ? 'ok' : 'falta' }; };
  var l = [uno('cedula', 'Cédula'), uno('rif', 'RIF'), uno('carta_residencia', 'Carta de residencia'), dos('referencia_personal', 'Referencias personales'), dos('cedula_referencia', 'Cédulas de las referencias'),
    { txt: docs.constancia_trabajo > 0 && docs.certificacion_ingresos > 0 ? 'Constancia de trabajo y certificación de ingresos' : docs.certificacion_ingresos > 0 ? 'Certificación de ingresos' : 'Constancia de trabajo o certificación de ingresos', estado: (docs.constancia_trabajo > 0 || docs.certificacion_ingresos > 0) ? 'ok' : 'falta' }];
  if(docs.estado_cuenta > 0) l.push({ txt: 'Estados de cuenta: no se leen', estado: 'gris' });
  return l;
}

// ══════════════════════════════════════════════════════════════════
// De aquí en adelante, el panel
// ══════════════════════════════════════════════════════════════════
var _lnd = { archivos: [], sec: 0, avisos: [], leyendo: false, paso: '', t0: 0, reloj: null, ctl: null, error: '', datos: null, form: null, revision: null, revisando: '', costo: null, tasaUsada: 0, uid: null };

function _lndUid(){
  try { var u = typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser; if(u && u.uid) return u.uid; } catch(e){}
  return (typeof S !== 'undefined' && S.currentUser && S.currentUser.uid) || null;
}
// A dónde van los documentos: al servidor de Pagasi. La dirección guardada en la configuración solo se usa si es
// de Google (la puerta pública o la función) o una ruta de esta misma página; si no, va la de siempre.
function lndUrlValida(u){ return typeof u === 'string' && (/^\/[^\/\\]/.test(u) || /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(gateway\.dev|run\.app|cloudfunctions\.net)\/[^\s]*$/i.test(u)); }
function _lndUrl(){
  var guardada = (typeof _waRoot !== 'undefined' && _waRoot && _waRoot._waCfg && _waRoot._waCfg.urlEquipo) || '';
  return lndUrlValida(guardada) ? guardada : (typeof WA_URL_EQUIPO !== 'undefined' ? WA_URL_EQUIPO : 'https://pagasi-webhook-5ao0p23z.ue.gateway.dev/equipo');
}
// Al cerrar sesión (y si entra otra persona en la misma pestaña): nada de lo leído queda
function lndOlvidar(){
  if(_lnd.ctl){ _lnd.ctl.cancelada = true; try { _lnd.ctl.abort(); } catch(e){} }
  if(_lnd.reloj) clearInterval(_lnd.reloj);
  if(_lnd.pausa) clearTimeout(_lnd.pausa);
  _lnd = { archivos: [], sec: _lnd.sec, avisos: [], leyendo: false, paso: '', t0: 0, reloj: null, ctl: null, error: '', datos: null, form: null, revision: null, revisando: '', costo: null, tasaUsada: 0, uid: null };
}
function lndPuedeCargar(){
  return typeof _cliInitFromCliente === 'function' && typeof _cliRender === 'function' && (typeof hasModuleAccess !== 'function' || hasModuleAccess('clientes'));
}
function lndClienteExistente(cedula){
  var k = typeof lnCedKey === 'function' ? lnCedKey(cedula) : '';
  if(!k || typeof S === 'undefined') return null;
  return (S.clientes || []).find(function(c){ return c && !c.eliminado && lnCedKey(c.cedula || c.ci) === k; }) || null;
}

// ── Escoger los archivos ─────────────────────────────────────────────────────
function lndAgregar(files){
  if(_lnd.leyendo) return;
  var r = lndSumarArchivos(_lnd.archivos, Array.prototype.slice.call(files || []), _lnd.sec);
  _lnd.archivos = r.lista; _lnd.sec = r.sec; _lnd.avisos = r.errores; _lnd.error = '';
  _lnd.uid = _lndUid();                      // de quién son: si entra otra persona en esta pestaña, no los ve
  lndPintar();
}
function lndElegir(input){ var f = input && input.files; lndAgregar(f); try { input.value = ''; } catch(e){} }
function lndSoltar(ev){ try { ev.preventDefault(); } catch(e){} lndAgregar(ev && ev.dataTransfer && ev.dataTransfer.files); }
function lndQuitar(id){ if(_lnd.leyendo) return; _lnd.archivos = _lnd.archivos.filter(function(a){ return String(a.id) !== String(id); }); _lnd.avisos = []; lndPintar(); }
function lndOtra(){ lndOlvidar(); lndPintar(); }

// ── Preparar los archivos (en el navegador) ──────────────────────────────────
function _lndBase64(file){
  return new Promise(function(ok, mal){
    var fr = new FileReader();
    fr.onload = function(){ var u = String(fr.result || ''), i = u.indexOf(','); if(i < 0) mal(new Error('no se pudo abrir')); else ok(u.slice(i + 1)); };
    fr.onerror = function(){ mal(new Error('no se pudo abrir')); };
    fr.readAsDataURL(file);
  });
}
// Una foto: se endereza, se achica a LND_LADO y sale como JPG (sin los datos ocultos de la cámara)
function _lndAchicar(file){
  return new Promise(function(ok, mal){
    var pintar = function(src, w, h, soltar){
      try {
        if(!(w > 0 && h > 0)) throw new Error('sin tamaño');
        var k = Math.min(1, LND_LADO / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(src, 0, 0, cw, ch);
        var u = cv.toDataURL('image/jpeg', LND_JPG);
        if(soltar) soltar();
        if(String(u).indexOf('data:image/jpeg') !== 0) throw new Error('no salió como JPG');
        ok(u.slice(u.indexOf(',') + 1));
      } catch(e){ if(soltar) try { soltar(); } catch(_){} mal(e); }
    };
    var conImg = function(){
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function(){ pintar(im, im.naturalWidth, im.naturalHeight, function(){ URL.revokeObjectURL(url); }); };
      im.onerror = function(){ URL.revokeObjectURL(url); mal(new Error('el navegador no pudo abrir la foto')); };
      im.src = url;
    };
    if(typeof createImageBitmap === 'function'){
      var p; try { p = createImageBitmap(file, { imageOrientation: 'from-image' }); } catch(e){ p = null; }
      if(p && p.then) p.then(function(bm){ pintar(bm, bm.width, bm.height, function(){ if(bm.close) bm.close(); }); }, conImg);
      else conImg();
    } else conImg();
  });
}
function _lndPreparar(archivos){
  var salida = [], total = 0, i = 0;
  var sigue = function(){
    if(i >= archivos.length) return Promise.resolve(salida);
    var a = archivos[i++];
    var p = a.tipo === 'pdf' ? _lndBase64(a.file) : _lndAchicar(a.file);
    return p.then(function(b64){
      total += b64.length * 0.75;
      if(total > LND_MAX_TOTAL + LND_MB) throw Object.assign(new Error('Los archivos juntos pesan más de ' + lndPeso(LND_MAX_TOTAL) + '. Quita alguno o sube solo las páginas que hacen falta.'), { paraLaPersona: true });
      salida.push({ nombre: a.nombre, b64: b64 });
      return sigue();
    }, function(e){
      if(e && e.paraLaPersona) throw e;
      throw Object.assign(new Error('No se pudo abrir «' + a.nombre + '»' + (a.tipo === 'imagen' ? '. Si es una foto de iPhone (HEIC), guárdala como JPG y súbela otra vez.' : '.')), { paraLaPersona: true });
    });
  };
  return sigue();
}

// ── Leer ─────────────────────────────────────────────────────────────────────
function lndCancelar(){ if(_lnd.ctl){ _lnd.ctl.cancelada = true; try { _lnd.ctl.abort(); } catch(e){} } }
function lndLeer(){
  if(_lnd.leyendo) return Promise.resolve();
  if(!_lnd.archivos.length){ if(typeof toast === 'function') toast('Primero escoge los documentos', 'error'); return Promise.resolve(); }
  var user = (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) || null;
  if(!user){ _lnd.error = 'Sin sesión: vuelve a entrar al sistema.'; lndPintar(); return Promise.resolve(); }
  var ctl = typeof AbortController !== 'undefined' ? new AbortController() : { abort: function(){} };
  var uid = _lndUid(), cuantos = _lnd.archivos.length;
  var tarde = setTimeout(function(){ ctl.porTiempo = true; try { ctl.abort(); } catch(e){} }, LND_ESPERA_MS);
  _lnd.ctl = ctl; _lnd.uid = uid; _lnd.leyendo = true; _lnd.paso = 'Preparando los archivos…'; _lnd.t0 = Date.now(); _lnd.error = ''; _lnd.avisos = []; _lnd.datos = null; _lnd.form = null; _lnd.revision = null; _lnd.costo = null; _lnd.tasaUsada = 0;
  lndPintar();
  if(_lnd.reloj) clearInterval(_lnd.reloj);
  _lnd.reloj = setInterval(function(){ var e = typeof document !== 'undefined' && document.getElementById('lnd-reloj'); if(e) e.textContent = _lnd.paso + ' ' + Math.round((Date.now() - _lnd.t0) / 1000) + ' s'; }, 1000);
  var llego = null, fallo = '';
  return _lndPreparar(_lnd.archivos).then(function(archivos){
    if(ctl.cancelada) throw new Error('cancelada');
    _lnd.paso = 'Leyendo los documentos (puede tardar un minuto)…';
    return user.getIdToken().then(function(tok){
      return fetch(_lndUrl(), { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ accion: 'leerDocumentos', archivos: archivos }), signal: ctl.signal });
    });
  }).then(function(r){
    return r.json().catch(function(){ return {}; }).then(function(j){
      if(!r.ok || !j || !j.ok || !j.datos || typeof j.datos !== 'object'){
        throw Object.assign(new Error((j && typeof j.error === 'string' && j.error) || (r.status === 401 ? 'Sin sesión: vuelve a entrar al sistema.' : r.status === 403 ? 'Leer documentos es solo para Verificación y los administradores.' : r.status === 413 ? 'Los archivos pesan demasiado. Sube menos, o más livianos.' : 'No se pudieron leer los documentos esta vez. Prueba otra vez en un minuto.')), { paraLaPersona: true });
      }
      llego = { datos: lndDatosValidos(j.datos), costo: typeof j.costo === 'number' ? j.costo : null };
    });
  }).catch(function(e){
    var m = String(e && e.message || e);
    if(ctl.cancelada) fallo = '';
    else if(ctl.porTiempo) fallo = 'La lectura tardó demasiado. Prueba otra vez con menos archivos o más livianos.';
    else if(/Failed to fetch|NetworkError|Load failed/i.test(m)) fallo = 'No hay conexión con el servidor. Revisa el internet y prueba otra vez.';
    else fallo = (e && e.paraLaPersona) ? m : 'No se pudieron leer los documentos esta vez. Prueba otra vez en un minuto.';
  }).then(function(){
    clearTimeout(tarde);
    // Si mientras tanto se empezó otra lectura, se salió o entró otra persona, esta respuesta ya no va
    if(_lnd.ctl !== ctl || _lndUid() !== uid) return;
    if(_lnd.reloj){ clearInterval(_lnd.reloj); _lnd.reloj = null; }
    _lnd.ctl = null; _lnd.leyendo = false; _lnd.paso = '';
    if(llego){
      _lnd.datos = llego.datos; _lnd.form = lndFormDe(llego.datos); _lnd.costo = llego.costo;
      if(typeof logActividad === 'function') try { logActividad('documentos_leidos', 'listanegra', '', { archivos: cuantos, casillas: LND_CAMPOS.filter(function(c){ return !!_lnd.form[c[0]]; }).length }); } catch(e){}
    } else _lnd.error = fallo;
    lndPintar();
    if(llego) lndRevisar();
  });
}

// ── Revisar en la lista negra al cliente y a las referencias ─────────────────
function _lndClaves(){ var f = _lnd.form || {}; return typeof lnClavesDe === 'function' ? lnClavesDe({ ci: f.cedula, r1ci: f.r1ci, r1t: f.r1t, r2ci: f.r2ci, r2t: f.r2t }) : []; }
function lndRevisar(){
  if(!_lnd.form || typeof lnConsultar !== 'function') return Promise.resolve();
  var claves = _lndClaves(), firma = lnFirma(claves);
  if(_lnd.revision && _lnd.revision.firma === firma && !_lnd.revision.error){
    // Ya está revisado así. Si había otra consulta en camino (cambió una cédula y la devolvió), esa ya no vale:
    // sin esto, al llegar pintaba la revisión de la cédula que ya no está en la casilla (revisión del 28-nov-2026)
    if(_lnd.revisando){ _lnd.revisando = ''; _lndPintarRev(); }
    return Promise.resolve();
  }
  if(!claves.length){ _lnd.revisando = ''; _lnd.revision = { firma: firma, claves: [], coincidencias: [], error: null }; _lndPintarRev(); return Promise.resolve(); }
  _lnd.revisando = firma; _lndPintarRev();
  return lnConsultar(claves).then(function(r){
    if(_lnd.revisando !== firma) return;                    // ya cambiaron las casillas: vale la revisión nueva
    _lnd.revisando = ''; _lnd.revision = { firma: firma, claves: claves, coincidencias: r.coincidencias || [], error: r.error || null };
    _lndPintarRev();
  });
}
function _lndRevHtml(){
  var caja = function(mal, cuerpo){ return '<div style="border:1px solid ' + (mal ? '#FCA5A5' : 'var(--rim)') + ';background:' + (mal ? '#FEF2F2' : 'var(--surf)') + ';border-radius:12px;padding:12px 14px;font-size:12.5px;line-height:1.6;color:' + (mal ? '#7F1D1D' : 'var(--ink2)') + '">' + cuerpo + '</div>'; };
  var titulo = '<div style="font-weight:800;font-size:13px;margin-bottom:4px">Revisión en la lista negra</div>';
  if(_lnd.revisando) return caja(false, titulo + 'Revisando al cliente y a las referencias…');
  var R = _lnd.revision;
  if(!R) return '';
  if(R.error) return caja(false, titulo + 'No se pudo revisar ahora. Búscalos a mano en «Buscar una cédula».');
  if(!R.claves.length) return caja(false, titulo + 'Todavía no hay cédulas ni teléfonos que revisar.');
  var hay = R.coincidencias || [], frenan = hay.filter(function(c){ return !c.pase; });
  var linea = function(x){
    var k = String(x.clave || ''), c = hay.find(function(h){ return h.clave === k; });
    var que = (k.charAt(0) === 'T' ? 'teléfono ' : 'cédula ') + lndEsc(k.slice(1));
    var papel = lndEsc(String(x.papel || '').charAt(0).toUpperCase() + String(x.papel || '').slice(1));
    if(!c) return '· ' + papel + ' — ' + que + ': <span style="color:var(--green);font-weight:700">no aparece</span>';
    return '· ' + papel + ' — ' + que + ': <b style="color:#B91C1C">APARECE</b> (' + (c.fuentes || []).map(function(f){ return f === 'auto' ? 'mala paga automática' : 'anotado a mano'; }).join(' y ') + ')' + (c.pase ? ' · con visto bueno vigente' : '');
  };
  var ced = (_lnd.form && _lnd.form.cedula) || '';
  return caja(frenan.length > 0, titulo
    + (frenan.length ? '<div style="font-weight:900;margin-bottom:4px">Hay ' + frenan.length + ' coincidencia' + (frenan.length === 1 ? '' : 's') + ' en la lista negra.</div>' : '')
    + R.claves.map(linea).join('<br>')
    + '<div style="margin-top:6px;color:var(--ink3)">Aquí se revisa la lista negra de Pagasi y la mala paga automática.' + (ced ? ' Para ver también sancionados y malapagas.com: ' : '') + '</div>'
    + (ced ? '<div style="margin-top:6px"><button type="button" class="btn btn-g btn-sm" onclick="lndBuscarCliente()">Buscar al cliente en todas las listas</button></div>' : ''));
}
function _lndPintarRev(){ var e = typeof document !== 'undefined' && document.getElementById('lnd-rev'); if(e) e.innerHTML = _lndRevHtml(); }
function lndBuscarCliente(){
  var ced = (_lnd.form && _lnd.form.cedula) || '';
  if(!ced || typeof _ln === 'undefined') return;
  _ln.consulta = ced; _ln.tab = 'buscar';
  if(typeof lnPintar === 'function') lnPintar(true);
  var q = typeof document !== 'undefined' && document.getElementById('ln-q'); if(q) q.value = ced;      // el buscador lee su casilla
  if(typeof lnBuscar === 'function') lnBuscar();
}

// ── Las casillas ─────────────────────────────────────────────────────────────
var _LND_VACIO = 'border-color:#F59E0B;background:rgba(245,158,11,.07)';
function lndCampo(el){
  if(!el || !_lnd.form) return;
  var k = el.dataset ? el.dataset.k : '';
  if(!LND_CAMPOS.some(function(c){ return c[0] === k; })) return;
  _lnd.form[k] = el.value;
  if(k === 'ingreso') _lnd.tasaUsada = 0;                    // lo escribió la persona
  try { el.style.borderColor = String(el.value).trim() ? '' : '#F59E0B'; el.style.background = String(el.value).trim() ? '' : 'rgba(245,158,11,.07)'; } catch(e){}
  if(k === 'ingreso'){ var n = document.getElementById('lnd-ing-nota'); if(n) n.innerHTML = _lndIngresoNotaHtml(); }
  if(k === 'cedula'){ var y = document.getElementById('lnd-ya'); if(y) y.innerHTML = _lndYaHtml(); }
  // Una cédula o un teléfono que cambia se vuelve a revisar en la lista negra mientras se escribe (con una pausa),
  // sin esperar a que la persona salga de la casilla
  if(LND_REVISABLES[k]){ if(_lnd.pausa) clearTimeout(_lnd.pausa); _lnd.pausa = setTimeout(function(){ _lnd.pausa = null; lndRevisar(); }, LND_REVISAR_MS); }
}
function lndCampoListo(el){ lndCampo(el); var k = el && el.dataset ? el.dataset.k : ''; if(LND_REVISABLES[k]){ if(_lnd.pausa){ clearTimeout(_lnd.pausa); _lnd.pausa = null; } lndRevisar(); } }
// El botón «usar la tasa de hoy»: bolívares al mes → dólares
function lndIngresoTasa(){
  if(!_lnd.datos || !_lnd.form) return;
  var tasa = lndTasaHoy(), usd = lndUsdConTasa(_lnd.datos.ingreso, tasa);
  if(!usd){ if(typeof toast === 'function') toast('No hay tasa del día cargada: escribe el monto en dólares', 'error'); return; }
  _lnd.form.ingreso = String(usd); _lnd.tasaUsada = tasa;
  var el = document.getElementById('lnd_ingreso'); if(el){ el.value = String(usd); el.style.borderColor = ''; el.style.background = ''; }
  var n = document.getElementById('lnd-ing-nota'); if(n) n.innerHTML = _lndIngresoNotaHtml();
}
function _lndIngresoNotaHtml(){
  var i = (_lnd.datos && _lnd.datos.ingreso) || {}, h = '<div>' + lndEsc(lndIngresoTxt(i)) + '</div>';
  if(i.moneda === 'BS' && i.mensual > 0){
    var tasa = lndTasaHoy(), usd = lndUsdConTasa(i, tasa);
    if(_lnd.tasaUsada) h += '<div style="color:var(--green);font-weight:700">Convertido con la tasa de hoy (Bs ' + lndEsc(lndNum(_lnd.tasaUsada)) + ' por dólar). Puedes cambiarlo a mano.</div>';
    else if(usd) h += '<div style="margin-top:5px"><button type="button" class="btn btn-g btn-xs" style="white-space:normal;text-align:left;height:auto;line-height:1.35" onclick="lndIngresoTasa()">Usar la tasa de hoy: Bs ' + lndEsc(lndNum(tasa)) + ' por dólar → US$ ' + lndEsc(lndNum(usd)) + '</button> <span>o escribe tú el monto en dólares.</span></div>';
    else h += '<div>No hay tasa del día cargada: escribe tú el monto en dólares.</div>';
  } else if(i.monto > 0 && i.moneda !== 'USD') h += '<div>Escribe tú el monto en dólares.</div>';
  else if(i.monto > 0 && i.moneda === 'USD' && !i.periodo) h += '<div>Escribe tú cuánto es al mes.</div>';
  return h;
}
function _lndYaHtml(){
  var ya = lndClienteExistente((_lnd.form && _lnd.form.cedula) || '');
  if(!ya) return '';
  return '<div style="padding:10px 14px;border:1px solid #FCD34D;background:rgba(245,158,11,.1);border-radius:10px;font-size:12.5px;font-weight:700;margin-bottom:10px">Ya hay un cliente con esta cédula: ' + lndEsc(ya.nombre) + '. No se crea otro.'
    + (typeof openAddCliente === 'function' && lndPuedeCargar() ? ' <button type="button" class="btn btn-g btn-xs" data-id="' + lndEsc(ya.id) + '" onclick="openAddCliente(this.dataset.id)">Abrir su ficha</button>' : '') + '</div>';
}
function _lndCasillaHtml(c){
  var k = c[0], v = String((_lnd.form && _lnd.form[k]) == null ? '' : _lnd.form[k]), vacio = !v.trim(), ing = k === 'ingreso';
  var comun = ' id="lnd_' + k + '" data-k="' + k + '" oninput="lndCampo(this)" onchange="lndCampoListo(this)" style="' + (ing ? 'width:220px;max-width:100%;' : 'width:100%;') + (vacio ? _LND_VACIO : '') + '"';
  var ph = c[3] === 'date' ? '' : ' placeholder="No se leyó: míralo en el papel"';
  var campo = c[3] === 'area' ? '<textarea class="fi" rows="2"' + ph + comun + '>' + lndEsc(v) + '</textarea>'
    : '<input class="fi" type="' + (c[3] === 'date' ? 'date' : c[3] === 'number' ? 'number' : 'text') + '"' + (c[3] === 'number' ? ' min="0" step="0.01" inputmode="decimal"' : '') + ph + ' value="' + lndEsc(v) + '"' + comun + '>';
  // El ingreso ocupa su propia fila: al lado va lo que dice el papel y, si está en bolívares, las dos opciones
  if(ing) return '<div class="fg" style="grid-column:1/-1"><label>' + lndEsc(c[1]) + '</label><div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' + campo
    + '<div id="lnd-ing-nota" style="flex:1;min-width:220px;font-size:12px;color:var(--ink3);line-height:1.5">' + _lndIngresoNotaHtml() + '</div></div></div>';
  return '<div class="fg" style="' + (c[3] === 'area' ? 'grid-column:1/-1' : '') + '"><label>' + lndEsc(c[1]) + '</label>' + campo + '</div>';
}

// ── Pasar a «Nuevo cliente» ──────────────────────────────────────────────────
function lndPasar(){
  if(!_lnd.form) return;
  if(!lndPuedeCargar()){ if(typeof toast === 'function') toast('No tienes acceso a cargar clientes', 'error'); return; }
  var ya = lndClienteExistente(_lnd.form.cedula);
  if(ya){ if(typeof toast === 'function') toast('Ya existe un cliente con esa cédula: ' + ya.nombre, 'error'); return; }
  var obj = lndClienteDe(_lnd.form);
  if(typeof logActividad === 'function') try { logActividad('documentos_a_cliente', 'listanegra', '', { casillas: LND_CAMPOS.filter(function(c){ return !!String(_lnd.form[c[0]] || '').trim(); }).length }); } catch(e){}
  _cliInitFromCliente(obj);
  _cliRender();
  if(typeof toast === 'function') toast('Revisa cada dato con el papel antes de guardar', 'info');
}

// ── La pestaña ───────────────────────────────────────────────────────────────
function _lndArchivosHtml(){
  if(!_lnd.archivos.length) return '';
  var total = _lnd.archivos.reduce(function(s, a){ return s + lndPesoSalida(a); }, 0);
  return '<div style="display:grid;gap:6px;margin-top:10px">' + _lnd.archivos.map(function(a){
    return '<div style="display:flex;align-items:center;gap:10px;border:1px solid var(--rim);border-radius:10px;padding:8px 12px;background:var(--surf)">'
      + '<span style="font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;background:var(--surf2);color:var(--ink2)">' + (a.tipo === 'pdf' ? 'PDF' : 'FOTO') + '</span>'
      + '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:700">' + lndEsc(a.nombre) + '</span>'
      + '<span style="font-size:11.5px;color:var(--ink3);white-space:nowrap">' + lndEsc(lndPeso(a.bytes)) + '</span>'
      + (_lnd.leyendo ? '' : '<button type="button" class="btn btn-g btn-xs" data-id="' + a.id + '" onclick="lndQuitar(this.dataset.id)" aria-label="Quitar ' + lndEsc(a.nombre) + '">Quitar</button>') + '</div>';
  }).join('') + '</div><div style="font-size:11.5px;color:var(--ink3);margin-top:6px">' + _lnd.archivos.length + ' de ' + LND_MAX_ARCHIVOS + ' archivos · unos ' + lndEsc(lndPeso(total)) + ' de ' + lndEsc(lndPeso(LND_MAX_TOTAL)) + '</div>';
}
function _lndSubirHtml(){
  var avisos = (_lnd.avisos || []).map(function(t){ return '<div>' + lndEsc(t) + '</div>'; }).join('');
  return '<div class="card" style="padding:14px">'
    + '<div style="font-size:12.5px;color:var(--ink2);line-height:1.55;margin-bottom:10px">Sube los papeles de <b>un</b> cliente: cédula, RIF, carta de residencia, las dos referencias personales con sus cédulas, y la constancia de trabajo o la certificación de ingresos. En <b>PDF o fotos</b>. Se envían a OpenAI (la inteligencia artificial que ya usa Pagasi) solo para leerlos; el sistema llena los datos y revisa a todos en la lista negra. <b>Aquí no se guarda nada</b> hasta que tú lo pases a la ficha del cliente.</div>'
    + (_lnd.leyendo ? '' : '<div ondragover="event.preventDefault()" ondrop="lndSoltar(event)" style="border:1.5px dashed var(--rim2);border-radius:12px;padding:18px 14px;text-align:center;background:var(--surf2)">'
      + '<label class="btn btn-p" style="cursor:pointer">Escoger archivos<input type="file" id="lnd-file" multiple accept="image/*,application/pdf,.pdf" onchange="lndElegir(this)" style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden"></label>'
      + '<div style="font-size:11.5px;color:var(--ink3);margin-top:8px">o arrástralos hasta aquí · hasta ' + LND_MAX_ARCHIVOS + ' archivos · los de Word hay que guardarlos primero como PDF</div></div>')
    + (avisos ? '<div style="margin-top:10px;padding:10px 14px;border:1px solid #FCD34D;background:rgba(245,158,11,.1);border-radius:10px;font-size:12.5px;line-height:1.5">' + avisos + '</div>' : '')
    + (_lnd.error ? '<div role="alert" style="margin-top:10px;padding:10px 14px;border:1px solid #FCA5A5;background:#FEF2F2;color:#991B1B;border-radius:10px;font-size:12.5px;font-weight:700">' + lndEsc(_lnd.error) + '</div>' : '')
    + _lndArchivosHtml()
    + (_lnd.leyendo
      ? '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px"><div id="lnd-reloj" role="status" style="font-size:13px;font-weight:800;color:var(--p1)">' + lndEsc(_lnd.paso) + '</div><button type="button" class="btn btn-g btn-sm" onclick="lndCancelar()">Cancelar</button></div>'
      : (_lnd.archivos.length ? '<div style="margin-top:12px"><button type="button" class="btn btn-p" onclick="lndLeer()">Leer documentos</button></div>' : ''))
    + '</div>';
}
function _lndResultadoHtml(){
  var d = _lnd.datos, llenas = LND_CAMPOS.filter(function(c){ return !!String(_lnd.form[c[0]] || '').trim(); }).length;
  var chip = function(x){ var col = x.estado === 'ok' ? 'background:var(--gs);color:var(--green)' : x.estado === 'falta' ? 'background:rgba(245,158,11,.14);color:#92400E' : 'background:var(--surf2);color:var(--ink3)';
    return '<span style="font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:999px;' + col + '">' + (x.estado === 'ok' ? '✓ ' : x.estado === 'falta' ? 'No encontré: ' : '') + lndEsc(x.txt) + '</span>'; };
  var grupos = LND_GRUPOS.map(function(g){
    return '<div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:var(--p1);margin:16px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--rim)">' + g[1] + '</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">' + LND_CAMPOS.filter(function(c){ return c[2] === g[0]; }).map(_lndCasillaHtml).join('') + '</div>';
  }).join('');
  var notas = d.notas.length ? '<div style="margin-top:14px;padding:10px 14px;border:1px solid var(--rim);border-radius:10px;background:var(--surf2);font-size:12.5px;line-height:1.55"><div style="font-weight:800;margin-bottom:3px">Avisos de la lectura</div>' + d.notas.map(function(n){ return '<div>· ' + lndEsc(n) + '</div>'; }).join('') + '</div>' : '';
  var admin = typeof isAdminUser === 'function' && isAdminUser();
  return '<div class="card" style="padding:14px">'
    + '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><div style="font-weight:900;font-size:15px">Lo que se leyó: ' + llenas + ' de ' + LND_CAMPOS.length + ' datos</div>'
    + '<button type="button" class="btn btn-g btn-sm" onclick="lndOtra()">Leer otros documentos</button></div>'
    + '<div id="lnd-ya">' + _lndYaHtml() + '</div>'
    + '<div id="lnd-rev" style="margin-bottom:12px">' + _lndRevHtml() + '</div>'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap">' + lndDocumentosDe(d.documentos).map(chip).join('') + '</div>'
    + '<div style="font-size:12px;color:var(--ink3);margin-top:12px">Compara cada dato con el papel y corrige lo que haga falta. Las casillas en amarillo no se pudieron leer.</div>'
    + grupos + notas
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:16px">'
    + (lndPuedeCargar() ? '<button type="button" class="btn btn-p" onclick="lndPasar()">Pasar a Nuevo cliente</button>' : '<span style="font-size:12px;color:var(--ink3)">No tienes acceso a cargar clientes: quien lo cargue tiene que copiar estos datos.</span>')
    + '<span style="font-size:11.5px;color:var(--ink3)">Se abre la ficha con estos datos ya puestos; ahí completas lo que falta (teléfono, tipo de empleo…) y guardas.</span></div>'
    + (admin && typeof _lnd.costo === 'number' ? '<div style="font-size:11px;color:var(--ink3);margin-top:10px">Esta lectura costó US$ ' + lndEsc(lndNum(_lnd.costo)) + ' en OpenAI.</div>' : '')
    + '</div>';
}
function lndHtml(){
  if(_lnd.uid && _lnd.uid !== _lndUid()) lndOlvidar();                 // entró otra persona en esta pestaña
  return '<div id="lnd-raiz">' + ((_lnd.datos && _lnd.form && !_lnd.leyendo) ? _lndResultadoHtml() : _lndSubirHtml()) + '</div>';
}
function lndPintar(){
  if(typeof document === 'undefined' || typeof S === 'undefined' || S.page !== 'listanegra' || typeof _ln === 'undefined' || _ln.tab !== 'docs') return;
  var r = document.getElementById('lnd-raiz');
  if(r) r.outerHTML = lndHtml();
  else if(typeof lnPintar === 'function') lnPintar(true);
}

if(typeof module !== 'undefined' && module.exports){
  module.exports = { LND_MAX_ARCHIVOS: LND_MAX_ARCHIVOS, LND_MAX_PDF: LND_MAX_PDF, LND_MAX_TOTAL: LND_MAX_TOTAL, LND_CAMPOS: LND_CAMPOS, lndEsc: lndEsc, lndTexto: lndTexto, lndMayus: lndMayus, lndPeso: lndPeso, lndTipoDe: lndTipoDe,
    lndSumarArchivos: lndSumarArchivos, lndDatosValidos: lndDatosValidos, lndFormDe: lndFormDe, lndUsdConTasa: lndUsdConTasa, lndIngresoTxt: lndIngresoTxt, lndClienteDe: lndClienteDe, lndDocumentosDe: lndDocumentosDe, lndUrlValida: lndUrlValida };
}
