// Logica de creditos y wizard de solicitudes. Extraido mecanicamente de assets/pagasi-app.js.
var WZ = {
  step: 1,
  totalSteps: 4,
// score: 0,
  f1:0, f2:0, f3:0, f4:0, f5:0,
  cuota:0, ratio:0, monto:0, precio:0, plazo:0, ini:0, ing:0
};


// ══════════════════════════════════════════════════════════════════════
// CASHEA: LO QUE LA APP LE MUESTRA AL CLIENTE
// 24-sep-2026, los empleados le pidieron a Adam "más data de Cashea". Cashea es la
// mejor referencia crediticia que tiene un cliente en Venezuela: la app le enseña
// su nivel, su línea, su cupo y cuántas cuotas ha pagado a tiempo. Todo eso se
// puede ver en el teléfono del cliente en la misma visita.
// Una sola lista: el formulario de la solicitud, el de la ficha del cliente, la
// ficha, el guardado y la edición la recorren. Antes cada dato de Cashea se copiaba
// a mano en diez sitios y era fácil que uno se quedara sin guardar.
// Los niveles son los del Club Cashea Más (6, con nombre propio). Antes el sistema
// ofrecía 4 con nombres inventados (Bronce, Plata, Oro).
// 27-sep-2026, Adam: Cashea se recorta en la web Y en el sistema. Fuera de esta lista el
// cupo, las cuotas a tiempo, el total pagado, los atrasos, si bajo de nivel, el tiempo
// usando Cashea y la fecha de la proxima cuota (y del bloque fijo del formulario la fecha
// del ultimo pago y el historial de compras). Quedan la linea, las compras en curso, el
// monto de la proxima cuota y, solo para el empleado, como se confirmo. Los datos viejos
// NO se borran de la base: simplemente ya no se piden, no se muestran ni puntuan.
// ══════════════════════════════════════════════════════════════════════
var CASHEA_NIVELES = [[1,'Semilla'],[2,'Raíz'],[3,'Hoja'],[4,'Tronco'],[5,'Árbol'],[6,'Araguaney']];
var CASHEA_EXTRA = [
  { k:'cashea_linea',           et:'Línea de crédito (USD)',           tipo:'number', ph:'Ej: 600' },
  { k:'cashea_compras_activas', et:'Compras en curso',                 tipo:'number', ph:'Ej: 2' },
  { k:'cashea_prox_monto',      et:'Próxima cuota: monto (USD)',       tipo:'number', ph:'Ej: 45' },
  { k:'cashea_verificado',      et:'¿Cómo confirmaste estos datos?',   tipo:'sel', solo:true, ops:[['','Seleccionar...'],['app','Lo vi en la app del cliente'],['captura','Me mandó una captura'],['dicho','Solo me lo dijo el cliente']] }
];
function _casheaIds(){ return CASHEA_EXTRA.map(function(f){ return 'wz_'+f.k; }); }
function _casheaKeys(){ return CASHEA_EXTRA.map(function(f){ return f.k; }); }
function _casheaNivelNombre(n){ var x = CASHEA_NIVELES.filter(function(p){ return String(p[0])===String(n); })[0]; return x ? 'Nivel '+x[0]+' — '+x[1] : (n ? 'Nivel '+n : ''); }
function _casheaNivelOpts(){
  return '<option value="">Seleccionar...</option>' + CASHEA_NIVELES.map(function(p){ return '<option value="'+p[0]+'">Nivel '+p[0]+' — '+p[1]+'</option>'; }).join('');
}
function _casheaEtiqueta(k, v){
  var f = CASHEA_EXTRA.filter(function(x){ return x.k===k; })[0];
  if(!f || v==null || v==='') return '';
  if(f.ops){ var o = f.ops.filter(function(p){ return String(p[0])===String(v); })[0]; return o ? o[1] : String(v); }
  return String(v);
}
// El trozo del formulario. h = las ayudas locales de cada formulario (_row2, _fg, _sel, _inp, _s2)
function _casheaExtraHtml(h){
  var campo = function(f){
    var extra = f.score ? (f.tipo==='sel' ? '_wzScore()' : 'oninput="_wzScore()"') : '';
    if(f.tipo==='sel') return h.fg(f.et, h.sel('wz_'+f.k, f.ops.map(function(p){ return '<option value="'+p[0]+'">'+p[1]+'</option>'; }).join(''), extra));
    return h.fg(f.et, h.inp('wz_'+f.k, f.tipo, f.ph||'', extra));
  };
  var pares = CASHEA_EXTRA.filter(function(f){ return !f.solo; }), out = h.s2('Lo que muestra la app de Cashea');
  for(var i=0;i<pares.length;i+=2) out += h.row2(campo(pares[i]), pares[i+1] ? campo(pares[i+1]) : '');
  CASHEA_EXTRA.filter(function(f){ return f.solo; }).forEach(function(f){ out += '<div style="margin-bottom:10px">'+campo(f)+'</div>'; });
  return out;
}
// Lo que se guarda (en el cliente y en el crédito). Con base, lo vacío conserva lo que ya había.
function _casheaExtraDatos(base){
  var o = {};
  CASHEA_EXTRA.forEach(function(f){
    var v = (typeof WZ!=='undefined' && WZ) ? WZ[f.k] : undefined;
    if((v==null || v==='') && base) v = base[f.k];
    if(f.tipo==='number') o[f.k] = parseFloat(v)||0; else o[f.k] = (v==null ? '' : String(v));
  });
  return o;
}
// Lo que suma o resta al factor "intención de pago" del score.
// 27-sep-2026: las cuotas a tiempo, los atrasos y "bajo de nivel" ya no se preguntan, asi
// que ya no pesan. El nivel pesa igual que antes (y el estado, la deuda y el monto siguen
// en calcularScoreConCfg, sin cambios).
function _casheaExtraScore(v){
  var n = parseInt(v.cashea_nivel,10)||0;
  return n>=5 ? 15 : n>=3 ? 12 : n>=2 ? 7 : n>=1 ? 3 : 0;
}

// ══════════════════════════════════════════════════════════════════════
// MÁS DEL PERFIL: LO QUE FALTABA PREGUNTAR
// 24-sep-2026. Del analisis de la cartera de la 18 salieron datos que no se
// preguntaban y que si separan a quien paga de quien no: la edad, como se comprobo
// el ingreso (el declarado de palabra no separa nada), el dia que cobra (para cuadrar
// las cuotas con su plata), cuanto paga al mes en deudas y si ya tuvo moto.
// Todos opcionales (Adam: "con los obligatorios hay que tener cuidado"), pero se
// guardan en el cliente y en el credito para el analisis de diciembre.
// Misma receta que CASHEA_EXTRA: una sola lista que recorre todo.
// ══════════════════════════════════════════════════════════════════════
var PERFIL_EXTRA = [
  { k:'fecha_nacimiento',   sec:'cliente',   et:'Fecha de nacimiento',            tipo:'date' },
  // Persona Expuesta Politicamente (LOCDOFT art. 18 y manual LC/FT, 9-oct-2026). Si es 'si',
  // el Oficial de Cumplimiento la aprueba en Cumplimiento antes de firmar el contrato.
  // Redaccion de Adam (13-oct-2026): la de antes ("¿Es persona expuesta politicamente?") era muy directa
  { k:'pep',                sec:'cliente',   et:'¿Ocupas o has ocupado un cargo público importante, o eres familiar cercano de alguien que lo ocupe?', tipo:'sel', ops:[['','Seleccionar...'],['no','No'],['si','Sí']] },
  { k:'pep_detalle',        sec:'cliente',   et:'Si contestó que sí: ¿qué cargo o qué relación?', tipo:'text', ph:'Ej: alcalde de …, hermano de …' },
  // 27-sep-2026: se suma "Certificacion de ingreso" (la que firma un contador), que es como
  // comprueban el ingreso muchos independientes y comerciantes.
  { k:'ingreso_comprobante',sec:'empleo',    et:'¿Cómo se comprobó el ingreso?',   tipo:'sel', ops:[['','Seleccionar...'],['recibo','Recibo de pago / nómina'],['estado_cuenta','Estado de cuenta'],['movimientos','Movimientos de Binance, Zelle o pago móvil'],['constancia','Constancia de trabajo'],['certificacion','Certificación de ingreso'],['negocio','Lo vi en su negocio'],['palabra','Solo de palabra']] },
  { k:'dia_cobro',          sec:'empleo',    et:'¿Cuándo cobra?',                  tipo:'sel', ops:[['','Seleccionar...'],['quincenal','Quincenal (15 y 30)'],['semanal','Semanal'],['diario','Diario'],['mensual','Mensual'],['variable','Variable, cuando hay trabajo']] },
  { k:'deuda_mensual',      sec:'historial', et:'Cuánto paga al mes en otras deudas (USD)', tipo:'number', ph:'Ej: 80' },
  { k:'moto_previa',        sec:'historial', et:'¿Ya tuvo moto antes?',            tipo:'sel', ops:[['','Seleccionar...'],['no','No, es su primera'],['pagada','Sí, la pagó completa'],['tiene','Sí, y todavía la tiene'],['perdida','Sí, pero la perdió, se la robaron o la devolvió']] }
];
function _perfilExtraIds(){ return PERFIL_EXTRA.map(function(f){ return 'wz_'+f.k; }); }
function _perfilExtraKeys(){ return PERFIL_EXTRA.map(function(f){ return f.k; }); }
function _perfilEtiqueta(k, v){
  var f = PERFIL_EXTRA.filter(function(x){ return x.k===k; })[0];
  if(!f || v==null || v==='') return '';
  if(f.ops){ var o = f.ops.filter(function(p){ return String(p[0])===String(v); })[0]; return o ? o[1] : String(v); }
  return String(v);
}
// La edad a partir de la fecha de nacimiento (o '' si no hay)
function _edadDe(fecha){
  if(!fecha) return '';
  var d = new Date(fecha + (String(fecha).length===10 ? 'T12:00:00' : '')); if(isNaN(d)) return '';
  var h = new Date(), e = h.getFullYear() - d.getFullYear(); if(h.getMonth() < d.getMonth() || (h.getMonth()===d.getMonth() && h.getDate() < d.getDate())) e--;
  return (e >= 0 && e < 120) ? e : '';
}
// El trozo del formulario para una seccion (cliente / empleo / historial), con los mismos
// estilos de campo que el resto del asistente. Se vale por si solo: no depende de las
// ayudas locales de cada formulario.
function _perfilExtraHtml(sec){
  var lab = function(t){ return '<label class="fsec" style="display:block;margin-bottom:5px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:var(--ink3)">'+t+'</label>'; };
  var campo = function(f){
    var id = 'wz_'+f.k, val = (typeof WZ!=='undefined' && WZ && WZ[id]!=null) ? String(WZ[id]).replace(/"/g,'&quot;') : '';
    var inner = f.tipo==='sel'
      ? '<select class="fs" id="'+id+'" onchange="_wzScore()">'+f.ops.map(function(p){ return '<option value="'+p[0]+'"'+(val && String(p[0])===val ? ' selected' : '')+'>'+p[1]+'</option>'; }).join('')+'</select>'
      : '<input class="fi" id="'+id+'" type="'+f.tipo+'" placeholder="'+(f.ph||'')+'" value="'+val+'" style="width:100%"'+(f.tipo==='date' ? ' onchange="_wzEdadPista(this)"' : '')+'>';
    var pista = f.k==='fecha_nacimiento' ? '<div id="wz_edad_pista" style="font-size:11px;color:var(--ink3);margin-top:4px">'+(_edadDe(val) !== '' ? _edadDe(val)+' años' : '')+'</div>' : '';
    return '<div class="fg">'+lab(f.et)+inner+pista+'</div>';
  };
  var lista = PERFIL_EXTRA.filter(function(f){ return f.sec===sec; }), out = '';
  for(var i=0;i<lista.length;i+=2){
    out += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">'+campo(lista[i])+(lista[i+1] ? campo(lista[i+1]) : '<div></div>')+'</div>';
  }
  return out;
}
function _wzEdadPista(el){ var p = document.getElementById('wz_edad_pista'); if(p){ var e = _edadDe(el.value); p.textContent = e !== '' ? e+' años' : ''; } }
// Lo que se guarda. Con base, lo vacio conserva lo que ya habia.
function _perfilExtraDatos(base){
  var o = {};
  PERFIL_EXTRA.forEach(function(f){
    var v = (typeof WZ!=='undefined' && WZ) ? (WZ[f.k] != null && WZ[f.k] !== '' ? WZ[f.k] : WZ['wz_'+f.k]) : undefined;
    if((v==null || v==='') && base) v = base[f.k];
    if(f.tipo==='number') o[f.k] = parseFloat(v)||0; else o[f.k] = (v==null ? '' : String(v));
  });
  return o;
}

// ══════════════════════════════════════════════════════════════════════
// LOS 24 ESTADOS Y LO QUE EL CLIENTE CONTO EN LA WEB
// 27-sep-2026. La lista tenia 15 estados y la web ofrece los 24: al cliente de La Guaira o
// de Portuguesa no habia donde ponerlo, y al guardar la ficha su estado se perdia. Una sola
// lista para la solicitud y el formulario del cliente, con el mismo texto que escribe la web.
// Si la ficha trae un estado que no esta (un texto viejo), se agrega como opcion: asi no se
// borra al guardar.
// ══════════════════════════════════════════════════════════════════════
var ESTADOS_VE = ['Caracas (D.C.)','Miranda','Carabobo','Aragua','Zulia','Lara','Bolívar','Anzoátegui','Mérida','Táchira','Monagas','Sucre','Falcón','Barinas','Apure',
  'La Guaira','Portuguesa','Yaracuy','Trujillo','Cojedes','Guárico','Nueva Esparta','Delta Amacuro','Amazonas'];
function _wzEsc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];}); }
function _estadosOpts(actual){
  if(actual == null) actual = (typeof WZ!=='undefined' && WZ) ? (WZ.wz_estado || WZ.estado_ubi || '') : '';
  actual = String(actual||'');
  var lista = ESTADOS_VE.slice();
  if(actual && actual !== 'Otro' && lista.indexOf(actual) === -1) lista.push(actual);
  lista.push('Otro');
  return '<option value="">Seleccionar...</option>' + lista.map(function(e){ return '<option>'+_wzEsc(e)+'</option>'; }).join('');
}

// Lo que el cliente dijo en la web y el empleado confirma. Son PISTAS: se ven, no llenan
// nada. La moto de interes no se elige sola en el paso 3 a proposito: si el asistente
// propone una moto del catalogo que ya esta en el inventario, se crea otra y se paga dos
// veces (la moto doble del 22-sep-2026). Todo viene de un formulario publico: se limpia.
var INICIAL_RANGOS = { 'nada':'nada por ahora', '<200':'menos de $200', '200-400':'entre $200 y $400', '400-700':'entre $400 y $700', '700+':'más de $700' };
function _wzPista(id, txt){
  return '<div id="'+id+'" style="margin-top:6px;padding:7px 10px;background:rgba(37,99,235,.07);border:1px solid rgba(37,99,235,.18);border-radius:8px;font-size:11.5px;color:var(--p1);font-weight:600">'+txt+'</div>';
}
function _wzPistaMoto(){
  var partes = [WZ.moto_interes_modelo, WZ.moto_interes_sede].filter(function(x){ return x!=null && String(x).trim()!==''; });
  return partes.length ? _wzPista('wz_pista_moto', 'El cliente quiere: '+_wzEsc(partes.join(' · '))) : '';
}
function _wzPistaInicial(){
  var r = WZ.inicial_rango;
  if(r==null || r==='') return '';
  return _wzPista('wz_pista_inicial', 'El cliente dice que tiene: '+_wzEsc(INICIAL_RANGOS[r] || r));
}
function _wzPistaIngreso(){
  // El punto medio del rango aparecia en "Ingreso mensual" como si fuera la cifra exacta.
  // Si el cliente dio la cifra (ingreso_exacto), no hace falta el aviso.
  var r = String(WZ.ingreso_rango||'');
  if(!r || WZ.ingreso_exacto===true) return '';
  return _wzPista('wz_pista_ingreso', 'Marcó '+_wzEsc(r.charAt(0).toLowerCase()+r.slice(1))+': confirma la cifra');
}
// Revision del 27-sep-2026: el empleado confirmaba la cifra (300 en vez del 225 del rango
// "$150 a $300"), pero la ficha no la marcaba como exacta: la bandeja seguia mostrando solo el
// rango y, al editar el credito, la pista "confirma la cifra" volvia a salir al lado del 300.
// La cifra esta confirmada si el empleado la escribio o si ya no es el punto medio del rango
// que puso la web (los mismos de assets/public/request.js en la 26).
var INGRESO_RANGO_MEDIO = { 'Menos de $150':100, '$150 a $300':225, '$300 a $500':400, '$500 a $800':650, 'Más de $800':1000 };
function _wzIngTocado(){
  WZ._ingTocado = true;
  var p = document.getElementById('wz_pista_ingreso'); if(p && p.style) p.style.display = 'none';
}
function _wzIngresoConfirmado(){
  if(!WZ.ingreso_rango) return false;          // no vino de la web: no hay rango que confirmar
  if(WZ.ingreso_exacto === true) return true;
  var ing = parseFloat(WZ.ing)||0; if(ing <= 0) return false;
  if(WZ._ingTocado) return true;
  var medio = INGRESO_RANGO_MEDIO[String(WZ.ingreso_rango)];
  return medio != null && ing !== medio;
}

// 27-sep-2026: si el empleado escribia a mano la cedula de alguien que ya tiene ficha (casi
// siempre un lead de la web), no pasaba nada: el asistente la encontraba recien al guardar,
// cuando ya se habia vuelto a escribir todo. Ahora, al salir del campo, se ofrece cargarla.
// Se compara solo por los digitos (V-12.345.678 = 12345678).
// Revision del 27-sep-2026: la misma cedula puede tener DOS fichas (en la 26 se copiaron los
// clientes de la 18, y el cliente de antes que vuelve llena la web: queda la ficha vieja
// numerica y el lead WEB-...). Se tomaba la primera que aparecia (la vieja) y bastaba con
// entrar y salir del campo, con el lead web ya cargado desde "Crear solicitud", para que
// ofreciera cambiarse a la vieja: se perdia lo que escribio el cliente, el credito quedaba en
// la ficha vieja y el lead seguia abierto en la bandeja. Ahora se miran TODAS: si una ya esta
// elegida no se pregunta nada, y si hay que elegir se prefiere el lead web abierto y la
// pregunta dice cual se carga.
// ══════════════════════════════════════════════════════════════════════
// AVISOS DE RIESGO AL CREAR: FIADOR REPETIDO Y CLIENTE CON CREDITO
// 7-oct-2026, Adam: "una persona se volvio fiador de 14 motos y nada lo advirtio".
// Solo AVISA, no bloquea: "nosotros decidimos si si o no". El panel ya tiene la
// cartera entera en memoria (S.creds, S.clientes), asi que es una pasada sin consultas.
// Las llaves son los digitos de la cedula sin ceros adelante (la web los quita y el
// panel los conserva) y los ultimos 10 digitos del telefono (con o sin 58 / 0).
// ══════════════════════════════════════════════════════════════════════
var _RIESGO_CUENTA = ['activo','mora','pendiente_revision','recuperado','recuperada'];
function _riesgoCiKey(v){ return String(v==null?'':v).replace(/[^0-9]/g,'').replace(/^0+/,''); }
function _riesgoTelKey(v){ var d=String(v==null?'':v).replace(/[^0-9]/g,''); return d.length>10 ? d.slice(-10) : d; }
function _riesgoNomKey(v){ return String(v==null?'':v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ').trim(); }
// El vendedor externo de un concesionario no ve nombres ni mora de clientes de otras sedes:
// a el le basta saber que hay otro credito y cual es.
function _riesgoVeDetalle(){ return (S.currentUser&&S.currentUser.rol)!=='Vendedor Concesionario'; }
function _riesgoEsc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(m){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]; }); }
function _riesgoEstadoTxt(c){
  var e=String((c&&c.estado)||''), m=parseFloat(c&&c.mora)||0;
  if(e==='recuperado' || e==='recuperada') return 'moto recuperada';
  if(e==='pendiente_revision') return 'pendiente de aprobación';
  if(e==='mora' || m>0) return 'en mora'+(m>0 ? ' '+Math.round(m)+' días' : '');
  if(e==='activo') return 'al día';
  return e || '—';
}
// Creditos donde esta cedula o este telefono ya figura como fiador (sin contar el que se edita)
function _riesgoFiadorEn(ci, tel, excluirId){
  var ck=_riesgoCiKey(ci), tk=_riesgoTelKey(tel);
  if(ck.length<5) ck=''; if(tk.length<7) tk='';
  if(!ck && !tk) return [];
  return (S.creds||[]).filter(function(c){
    if(!c || c.eliminado) return false;
    if(excluirId && String(c.id)===String(excluirId)) return false;
    if(_RIESGO_CUENTA.indexOf(String(c.estado||''))<0) return false;
    if(String(c.fiador_tiene||'')==='no') return false;   // se guardo "sin fiador": la cedula que quedo pegada no cuenta
    var fc=_riesgoCiKey(c.fiador_ci), ft=_riesgoTelKey(c.fiador_tel);
    return (ck && fc===ck) || (tk && ft.length>=7 && ft===tk);
  });
}
// Creditos que ya tiene una persona: por id de ficha (clienteId, o cliId en los viejos),
// juntando todas las fichas con la misma cedula, y por nombre solo si el credito no trae id.
function _riesgoCreditosDeCliente(cli, excluirId){
  if(!cli) return [];
  var ck=_riesgoCiKey(cli.cedula); if(ck.length<5) ck='';
  // Una ficha borrada sigue identificando a la persona: lo que se filtra es el credito, no la ficha
  var fichas=(S.clientes||[]).filter(function(x){
    if(!x) return false;
    if(cli.id!=null && String(x.id)===String(cli.id)) return true;
    return !!ck && _riesgoCiKey(x.cedula)===ck;
  });
  var ids=fichas.map(function(x){ return String(x.id); });
  if(cli.id!=null && String(cli.id)!=='' && ids.indexOf(String(cli.id))<0) ids.push(String(cli.id));
  var nombres=fichas.map(function(x){ return _riesgoNomKey(x.nombre); }).filter(Boolean);
  var nk=_riesgoNomKey(cli.nombre); if(nk && nombres.indexOf(nk)<0) nombres.push(nk);
  if(!ids.length && !nombres.length) return [];
  var conocidos={}; (S.clientes||[]).forEach(function(x){ if(x && x.id!=null) conocidos[String(x.id)]=1; });
  return (S.creds||[]).filter(function(c){
    if(!c || c.eliminado) return false;
    if(excluirId && String(c.id)===String(excluirId)) return false;
    if(_RIESGO_CUENTA.indexOf(String(c.estado||''))<0) return false;
    var cid=(c.clienteId!=null && String(c.clienteId)!=='') ? c.clienteId : c.cliId;
    if(cid!=null && String(cid)!==''){
      if(ids.indexOf(String(cid))>-1) return true;
      if(conocidos[String(cid)]) return false;   // es de otra ficha que si existe
    }
    return !!c.cli && nombres.indexOf(_riesgoNomKey(c.cli))>-1;   // sin id, o con un id que ya no existe
  });
}
function _riesgoLista(creds, campo){
  var det=_riesgoVeDetalle();
  return creds.map(function(c){ return c.id+' ('+(det ? String(c[campo]||'—')+' · ' : '')+_riesgoEstadoTxt(c)+')'; }).join(', ');
}
// Para el confirm(): con 14 creditos la lista entera no cabe en el dialogo
function _riesgoListaCorta(creds, campo){
  if(creds.length<=5) return _riesgoLista(creds, campo);
  return _riesgoLista(creds.slice(0,5), campo)+' y '+(creds.length-5)+' más';
}
function _riesgoClave(creds){ return creds.map(function(c){ return c.id; }).sort().join('|'); }
function _riesgoPintar(id, html){
  var el=document.getElementById(id); if(!el) return;
  if(!html){ el.style.display='none'; el.innerHTML=''; return; }
  el.style.display='block'; el.innerHTML=html;
}
var _RIESGO_CAJA='background:rgba(255,165,0,.12);border:1.5px solid var(--amber);border-radius:10px;padding:10px 12px;font-size:12.5px;line-height:1.5;color:var(--ink)';
// Paso 2: el fiador que se esta escribiendo, contra la cartera
function _wzFiadorLista(){
  var g=function(id, respaldo){ var el=document.getElementById(id); return el ? el.value : (respaldo||''); };
  var ci=g('wz_fiador_ci', WZ.fiador_ci), tel=g('wz_fiador_tel', WZ.fiador_tel);
  return _riesgoFiadorEn(ci, tel, window._wzEditando||null);
}
function _wzFiadorAviso(){
  if(!document.getElementById('wz_fiador_aviso')) return;
  var l=_wzFiadorLista();
  _riesgoPintar('wz_fiador_aviso', l.length
    ? '⚠️ Esta persona ya es fiador de '+l.length+' crédito'+(l.length>1?'s':'')+': <b>'+_riesgoEsc(_riesgoLista(l,'cli'))+'</b>. Puedes seguir; queda anotado en el crédito.'
    : '');
}
// Paso 1: el cliente elegido (o la cedula escrita a mano), contra la cartera
function _wzClienteLista(){
  var cli=null, sel=String(WZ.clienteSel||'');
  if(sel) cli=(S.clientes||[]).find(function(x){ return String(x.id)===sel; })||null;
  if(!cli){
    var el=document.getElementById('wz_ci'); var ci=el ? el.value : (WZ.ci||'');
    if(_riesgoCiKey(ci).length>=5) cli={ id:null, cedula:ci, nombre:'' };
  }
  return cli ? _riesgoCreditosDeCliente(cli, window._wzEditando||null) : [];
}
function _wzClienteAviso(){
  if(!document.getElementById('wz_cli_aviso')) return;
  var l=_wzClienteLista();
  _riesgoPintar('wz_cli_aviso', l.length
    ? '⚠️ Este cliente ya tiene '+l.length+' crédito'+(l.length>1?'s':'')+': <b>'+_riesgoEsc(_riesgoLista(l,'modelo'))+'</b>. Puedes seguir; queda anotado en el crédito.'
    : '');
}
// Bandeja de Aprobaciones: lo mismo, calculado sobre el credito ya guardado
function _riesgoResumenHtml(c){
  if(!c) return '';
  var cli=null, cid=(c.clienteId!=null && String(c.clienteId)!=='') ? c.clienteId : c.cliId;
  if(cid!=null && String(cid)!=='') cli=(S.clientes||[]).find(function(x){ return String(x.id)===String(cid); })||null;
  if(!cli && c.cli) cli={ id:null, cedula:'', nombre:String(c.cli) };
  var otros=cli ? _riesgoCreditosDeCliente(cli, c.id) : [];
  var fia=(String(c.fiador_tiene||'')!=='no' && (c.fiador_ci||c.fiador_tel)) ? _riesgoFiadorEn(c.fiador_ci, c.fiador_tel, c.id) : [];
  if(!otros.length && !fia.length) return '';
  var h='<div style="'+_RIESGO_CAJA+';margin-top:8px">';
  if(otros.length) h+='<div>⚠️ El cliente ya tiene '+otros.length+' crédito'+(otros.length>1?'s':'')+': <b>'+_riesgoEsc(_riesgoLista(otros,'modelo'))+'</b></div>';
  if(fia.length) h+='<div>⚠️ El fiador ya respalda '+fia.length+' crédito'+(fia.length>1?'s':'')+': <b>'+_riesgoEsc(_riesgoLista(fia,'cli'))+'</b></div>';
  return h+'</div>';
}
// Lo que el operario acepto, escrito en el credito: quien aprueba despues lo lee
function _wzRiesgoAvisosGuardar(){
  var out=[];
  try{
    var rc=_wzClienteLista(); if(rc.length) out.push('El cliente ya tenía '+rc.length+' crédito'+(rc.length>1?'s':'')+': '+_riesgoLista(rc,'modelo'));
    var rf=(WZ.fiador_tiene==='si') ? _wzFiadorLista() : []; if(rf.length) out.push('El fiador ya respaldaba '+rf.length+' crédito'+(rf.length>1?'s':'')+': '+_riesgoLista(rf,'cli'));
  }catch(e){}
  return out;
}

function _wzCedulaFicha(el){
  if(typeof _wzClienteAviso==='function') _wzClienteAviso();   // ¿ya tiene credito? (7-oct-2026)
  if(window._wzEditando) return;   // editando un credito: su cliente ya esta amarrado
  var dig = String((el && el.value) || '').replace(/[^0-9]/g,'');
  if(dig.length < 5) return;
  var todas = (S.clientes||[]).filter(function(x){ return x && !x.eliminado && String(x.cedula||'').replace(/[^0-9]/g,'') === dig; });
  if(!todas.length) return;
  var sel = String(WZ.clienteSel||'');
  if(sel && todas.some(function(x){ return String(x.id) === sel; })) return;
  var webAbierto = function(x){ return x.origen === 'web' && x.web_cerrado !== true; };
  var c = todas.filter(webAbierto)[0] || todas[0];
  if(WZ._ciOfrecida === dig) return;   // ya dijo que no: no se le vuelve a preguntar
  WZ._ciOfrecida = dig;
  var quien = (c.nombre ? c.nombre+', ' : '') + c.id + (webAbierto(c) ? ', solicitud web' : '');
  var otras = todas.length > 1 ? ' (tiene '+todas.length+' fichas con esta cédula: se carga esta)' : '';
  if(confirm('Esta cédula ya tiene ficha ('+quien+')'+otras+'. ¿Cargar sus datos?')) _wzCliPick(c.id);
}

function openAddCred(motoId=null){
  // La compania que ya no vende no abre solicitudes nuevas (23-sep-2026). El boton
  // se esconde, pero la puerta se cierra AQUI: al asistente se llega tambien desde
  // el inventario, desde la ficha del cliente y desde el catalogo, y basta con que
  // una de esas rutas quede abierta para que un credito nuevo aterrice en la
  // compania equivocada. Deshacerlo despues no es borrar una fila: es la moto, los
  // gastos, el contrato y la numeracion.
  // EDITAR un credito que ya existe no es vender: esa puerta sigue abierta
  // (25-sep-2026: un cliente de PAGASI 18 vino a cambiar de moto y no se podia).
  var _editandoExistente = !!window._wzEditando;
  if(!_editandoExistente && typeof _puedeVender==='function' && !_puedeVender()){
    if(typeof _avisarNoVende==='function') _avisarNoVende();
    return;
  }
  // Overlay fullscreen — reemplaza el modal estándar
  var overlay = document.getElementById('wz-overlay');
  if(!overlay){
    overlay = document.createElement('div');
    overlay.id = 'wz-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2000;background:var(--bg);overflow-y:auto;display:none';
    document.body.appendChild(overlay);
  }
  // El recuadro de «dos placas distintas» (logic/motos.js) es de cada apertura: no se hereda del crédito anterior
  if(typeof placaDosFijar==='function') placaDosFijar('wz_placa', null);
  WZ = { step:1, totalSteps:4, score:0, f1:0,f2:0,f3:0,f4:0,f5:0, cuota:0,ratio:0,monto:0,precio:0,plazo:0,ini:0,ing:0 };
  // La comisión es de quien hace la venta. Se apunta desde el primer paso, no al pintar
  // el tercero: si alguien guardaba sin pasar por ahí, el crédito quedaba sin dueño.
  if(S.currentUser && S.currentUser.uid){
    WZ.vendedorUid = S.currentUser.uid;
    WZ.vendedorNombre = S.currentUser.nombre || S.currentUser.email || '';
    WZ['wz_vendedor'] = WZ.vendedorUid;
  }
  // La moto que se eligio en Inventario ("Solicitud") se guarda en WZ: antes solo
  // viajaba como parametro del primer dibujo y al llegar al paso 3 se perdia, asi que
  // el wizard creaba OTRA moto del catalogo y descontaba la compra de nuevo
  // (punto 11, 21-sep-2026).
  // Solo un id de moto REAL del inventario: el boton "+ Solicitud" de Plan y Precios
  // manda ids del CATALOGO, que son otra numeracion y enganchaban una moto ajena.
  if(motoId != null && String(motoId) !== ''){
    var _mReal = (S.motos||[]).find(function(m){ return !m.eliminado && String(m.id)===String(motoId); });
    if(_mReal) WZ.motoInvId = String(motoId);
  }
  // Si hay datos precargados desde editarCredSinFirma, restaurarlos después del reset
  if(window._wzPreload){
    Object.assign(WZ, window._wzPreload);
    window._wzPreload = null;
  }
  // Los documentos subidos se quedaban en memoria y se pegaban al siguiente cliente,
  // tambien entrando por "+ Solicitud" de Plan y Precios o al editar (22-sep-2026):
  // se parte de cero y solo se conservan los que vinieron en la precarga.
  _wzDocsUp = {};
  if(Array.isArray(WZ.documentos) && WZ.documentos.length){
    WZ.documentos.forEach(function(d){ if(d && d.id) _wzDocsUp[d.id] = d; });
    WZ.docsCount = WZ.documentos.length;
  } else {
    WZ.documentos = []; WZ.docsCount = 0;
  }
  overlay.style.display = 'block';
  document.body.style.overflow = 'hidden';
  _wzRender(motoId);
}

function _wzClose(){
  var ov = document.getElementById('wz-overlay');
  if(ov) ov.style.display = 'none';
  document.body.style.overflow = '';
  window._wzEditando = null; // limpiar modo edición al cerrar
  if(typeof placaDosFijar==='function') placaDosFijar('wz_placa', null);
  if(typeof pgMobileWizardClosed==='function')pgMobileWizardClosed();
}

function _wzRender(motoId){
  sincronizarInventarioConCreditos({save:true});
  var ov = document.getElementById('wz-overlay');
  var motosDisp = S.motos.filter(function(m){ return !m.eliminado && m.estado==='disponible'; });
  // Al editar, la moto del credito ya esta "financiada" y se caia de la lista: el selector
  // quedaba en "Ninguna" y al guardar se creaba otra moto (revisado el 22-sep-2026).
  var _yaElegida = motoId || WZ.motoInvId;
  if(_yaElegida && !motosDisp.some(function(m){ return String(m.id)===String(_yaElegida); })){
    var _mSel = S.motos.find(function(m){ return !m.eliminado && String(m.id)===String(_yaElegida); });
    if(_mSel) motosDisp = motosDisp.concat([_mSel]);
  }

  // ── Colores del score ──
  function scoreCol(s){ return s>=625?'var(--green)':s>=450?'var(--amber)':'var(--red)'; }
  function scoreLbl(s){ return s>=750?'Excelente':s>=625?'Bueno':s>=450?'Regular':'Bajo'; }

  // ── HTML de pasos ──
  var stepsTpl = ['Cliente','Perfil','Moto','Resultado'].map(function(l,i){
    var on = WZ.step === i+1, done = WZ.step > i+1;
    return '<div class="wz-step'+(on?' is-on':done?' is-done':'')+'"><div class="wz-step-n">'+(done?'✓':(i+1))+'</div><span>'+l+'</span></div>'
      + (i<3 ? '<div class="wz-step-line'+(done?' is-done':'')+'"></div>' : '');
  }).join('');

  // ── Score pill ──
  var scorePill = WZ.score>0
    ? '<div class="wz-pill">'
        +'<div style="font-size:22px;font-weight:900;letter-spacing:-1px;color:'+scoreCol(WZ.score)+'">'+WZ.score+'</div>'
        +'<div><div style="font-size:10px;font-weight:700;color:'+scoreCol(WZ.score)+'">'+scoreLbl(WZ.score)+'</div>'
        +'<div style="font-size:9px;color:var(--ink3)">Score Indexa /850</div></div>'
        +(WZ.cuota>0?'<div style="width:1px;height:28px;background:var(--rim);margin:0 4px"></div><div><div style="font-size:13px;font-weight:800;color:var(--p1)">$'+WZ.cuota.toFixed(2)+'</div><div style="font-size:9px;color:var(--ink3)">cuota quincenal</div></div>':'')
        +'</div>'
    : '<div class="wz-score-empty" style="font-size:12px;color:var(--ink3);padding:7px 16px;background:var(--surf2);border-radius:50px;border:1px solid var(--rim)">Score aparece al completar datos</div>';

  // ── PASO 1: Datos del cliente ──
  var step1 = '<div class="fg" style="margin-bottom:10px"><label class="fsec" style="display:block;margin-bottom:5px">Cliente registrado</label>'
    + '<div id="wz_cli_search_wrap" style="position:relative">'
    + '<div id="wz_cli_chip" style="display:none;align-items:center;gap:8px;padding:9px 11px;background:rgba(74,107,255,.1);border:1.5px solid var(--p1);border-radius:9px">'
    + '<span style="width:8px;height:8px;border-radius:50%;background:var(--p1);flex-shrink:0"></span>'
    + '<div style="flex:1;min-width:0"><div id="wz_cli_chip_nom" style="font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></div><div id="wz_cli_chip_ci" style="font-size:11px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></div></div>'
    + '<button type="button" onclick="_wzCliClear()" style="border:none;background:rgba(255,71,87,.12);color:var(--red);width:26px;height:26px;border-radius:6px;cursor:pointer;font-size:14px;font-weight:700">x</button>'
    + '</div>'
    + '<input type="text" class="fi" id="wz_cli_search" autocomplete="off" placeholder="Buscar cliente por nombre o cédula..." oninput="_wzCliSearch()" onfocus="_wzCliSearch()" onblur="setTimeout(_wzCliBlur,200)">'
    + '<input type="hidden" id="wz_cliente_sel" value="">'
    + '<div id="wz_cli_dd" style="display:none;position:absolute;top:100%;left:0;right:0;margin-top:4px;background:var(--surf);border:1px solid var(--rim);border-radius:9px;max-height:280px;overflow-y:auto;box-shadow:0 10px 30px rgba(0,0,0,.12);z-index:100"></div>'
    + '</div>'
    + '<div id="wz_cli_aviso" style="display:none;margin-top:8px;background:rgba(255,165,0,.12);border:1.5px solid var(--amber);border-radius:10px;padding:10px 12px;font-size:12.5px;line-height:1.5;color:var(--ink)"></div>'
    + '<div style="font-size:11px;color:var(--ink3);margin-top:6px">Busca un cliente existente o deja vacío para crear uno nuevo con los datos de abajo.</div></div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'
    + _wzFg('Nombre completo *','wz_nom','text','Ej: Carlos Pérez','',true)
    + _wzFg('N° Cédula *','wz_ci','text','V-12345678','oninput="_wzCedulaInput(event)" onblur="_wzCedulaFicha(this)" autocapitalize="characters"',true)
    + _wzFg('Teléfono *','wz_tel','tel','0412-0000000','',true)
    + _wzFg('WhatsApp','wz_wa','tel','0412-0000000')
    + _wzFg('Correo','wz_email','email','correo@ejemplo.com')
    + _wzFg('Ciudad','wz_ciudad','text','Ej: Caracas')
    + '</div>'
    // El empleo, la antiguedad y el ingreso se preguntaban aqui Y en el paso 2 (24-sep-2026):
    // quedan solo en el paso 2, con todo lo del trabajo. Aqui entra la fecha de nacimiento.
    + '<div style="margin-top:10px">' + _perfilExtraHtml('cliente') + '</div>'
    + '<div style="margin-top:10px"><label class="fsec" style="display:block;margin-bottom:5px">¿Cómo nos conoció?</label>'
    + '<select class="fs" id="wz_conocio" onchange="_wzScore()">'
    + '<option value="">Seleccionar...</option>'
    + '<option value="referido">Referido por cliente</option>'
    + '<option value="redes">Redes sociales</option>'
    + '<option value="vitrina">Vitrina / local</option>'
    + '<option value="google">Google / internet</option>'
    + '<option value="anterior">Cliente anterior</option>'
    + '<option value="otro">Otro</option>'
    + '</select></div>';

  // ── PASO 2: Moto ──
  var motoOptions = motosDisp.length
    ? motosDisp.map(function(m){ return '<option value="'+m.id+'" data-precio="'+m.precio+'"'+(motoId===m.id?' selected':'')+'>'+motoNum(m)+' · '+m.modelo+' — $'+m.precio.toFixed(2)+'</option>'; }).join('')
    : '<option value="">— No hay motos disponibles —</option>';

  // Catálogo COMPLETO del módulo Plan y Precios — TODAS las motos sin excepción (misma fuente: CATALOGO).
  // No se descarta ningún item; se muestra fallback si faltara modelo/precio. Orden A→Z por modelo (numérico).
  var catOptions = _wzCatOptions();

  // Moto del INVENTARIO: el selector se habia quedado sin dibujar (motoOptions se
  // calculaba y no se insertaba), asi que el boton "Solicitud" de Inventario no tenia
  // donde mostrarse y el wizard terminaba creando otra moto del catalogo y descontando
  // la compra de nuevo (punto 11, 22-sep-2026).
  // La sede va PRIMERO: de ella depende de donde sale el dinero de la moto (su
  // anticipo). Antes se elegia al final, venia puesta la primera de la lista y nadie la
  // cambiaba: las motos quedaban en una sede y los creditos en otra (23-sep-2026).
  var step2 = _wzSedeHtml() + '<div class="wz-card"><div class="wz-card-h"><span>La moto y su plan</span></div>' + _wzPistaMoto() + (motosDisp.length
    ? '<div class="fg"><label class="fsec" style="display:block;margin-bottom:5px">Moto del inventario (ya comprada)</label>'
      + '<select class="fs" id="wz_moto_inv" onchange="_wzPickMotoInv(this)">'
      + '<option value="">— Ninguna: es una moto nueva del catálogo —</option>'
      + motoOptions
      + '</select>'
      + '<div style="font-size:11px;color:var(--ink3);margin-top:4px">Si eliges una del inventario no se vuelve a descontar la compra: ya se pagó al ingresarla.</div></div>'
    : '')
    + '<div class="fg"><label class="fsec" style="display:block;margin-bottom:5px">Modelo del catálogo</label>'
    + '<select class="fs" id="wz_moto_cat" onchange="_wzPickMotoCat(this)">'
    + '<option value="">Seleccionar modelo...</option>'
    + catOptions
    + '</select></div>'
    + '<div id="wz_new_cat_div" style="display:none;background:var(--surf2);border:1px solid var(--rim);border-radius:10px;padding:12px;margin-top:8px">'
    + '<div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:var(--p1);margin-bottom:8px">Nueva moto al catálogo</div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">'
    + '<div class="fg"><label class="fsec" style="display:block;margin-bottom:4px">Marca</label><input class="fi" id="wz_cat_marca" placeholder="Ej: Empire, Bera..."></div>'
    + '<div class="fg"><label class="fsec" style="display:block;margin-bottom:4px">Modelo *</label><input class="fi" id="wz_cat_modelo" placeholder="Ej: NEW HORSE 150" oninput="_wzCatPrecioSync()"></div>'
    + '<div class="fg"><label class="fsec" style="display:block;margin-bottom:4px">Precio USD *</label><input class="fi" id="wz_cat_precio" type="number" placeholder="0.00" oninput="_wzCatPrecioSync()"></div>'
    + '</div>'
    + '<div style="font-size:11px;color:var(--ink3);margin-top:6px">Se guardará en el catálogo y se usará en este crédito.</div>'
    + '</div>'
    // El campo visible "Precio (USD)" se retiró: el precio del crédito se toma del
    // "Precio base real" del plan. Se mantiene un input oculto porque score,
    // validación, preview y guardado leen wz_precio.
    + '<input type="hidden" id="wz_precio" value="">'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">'
    + '<div class="fg"><label class="fsec" style="display:block;margin-bottom:5px">Uso de la moto *</label>'
    // Revision del 27-sep-2026: sin opcion vacia salia "Personal" aunque nadie lo hubiera
    // contestado, y el credito se guardaba con uso 'personal' como si el cliente lo dijo.
    + '<select class="fs" id="wz_uso" onchange="_wzScore()">'
    + '<option value="">—</option>'
    + '<option value="personal">Personal</option>'
    + '<option value="delivery">Delivery / Trabajo</option>'
    + '<option value="negocio">Negocio</option>'
    + '</select></div>'
    + '<div class="fg"><label class="fsec" style="display:block;margin-bottom:5px">Vendedor (para comisión) *</label>'
    + '<select class="fs" id="wz_vendedor" onchange="_wzSetVendedor(this)">'
    + _wzVendedorOpts()
    + '</select><div id="wz_vendedor_aviso">'+_wzAvisoComision()+'</div></div>'
    + '</div>'
    + '<div style="background:var(--surf);border:1px solid var(--rim);border-radius:12px;padding:14px;margin-top:12px">'
    + '<div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:var(--p1);margin-bottom:10px">Plan del crédito</div>'
    + '<div class="fgr">'
    + '<div class="fg"><label>Tipo de plan</label><select class="fs" id="wz_plan_mode" onchange="_wzTogglePlanMode(this.value)"><option value="custom" selected>Plan personalizado</option></select></div>'
    + '<div class="fg"><label>Precio base real (USD)</label><input class="fi" id="wz_precio_base_real" type="number" placeholder="0.00" oninput="_wzSyncPrecioBase(this.value);_wzActualizarFinPreview(WZ.precio||0);_wzMpagoSync();_wzCuotaSug();_wzScore()"></div>'
    + '</div>'
    + '<div id="wz_plan_custom_box" style="display:block;margin-top:10px">'
    + '<div class="fgr">'
    + '<div class="fg"><label>Inicial real (USD)</label><input class="fi" id="wz_ini_real" type="number" placeholder="0.00" oninput="WZ._calcPct=\'manual\';_wzActualizarFinPreview(WZ.precio||0);_wzMpagoSync();_wzCuotaSug();_wzScore()">'+_wzPistaInicial()+'</div>'
    + '<div class="fg"><label>Cuota quincenal (USD)</label><input class="fi" id="wz_cuota_q_custom" type="number" placeholder="0.00" oninput="_wzCuotaTocada(this.value);_wzActualizarFinPreview(WZ.precio||0);_wzScore()"></div>'
    + '<div class="fg"><label>Plazo (meses)</label><input class="fi" id="wz_plazo_custom" type="number" min="1" step="1" placeholder="12" oninput="WZ._calcPlazo=null;_wzActualizarFinPreview(WZ.precio||0);_wzCuotaSug();_wzScore()"></div>'
    + '</div>'
    + '<div id="wz_cuota_sug" style="display:none;margin-top:10px"></div>'
    + '<div style="font-size:11px;color:var(--ink3);margin-top:6px">Escribe el precio y el plan del catálogo llena la inicial, la cuota y el plazo.</div>'
    + '</div>'
    + '<div id="wz_plan_apy_box" style="display:none;margin-top:10px">'
    + '<div class="fgr">'
    + '<div class="fg"><label>FDC objetivo (%)</label><input class="fi" id="wz_apy_objetivo" type="number" step="0.01" placeholder="413.34" oninput="_wzApyCompare()"></div>'
    + '<div class="fg"><label>Plazo (meses)</label><input class="fi" id="wz_apy_plazo" type="number" min="1" step="1" placeholder="12" oninput="_wzApyCompare()"></div>'
    + '</div>'
    + '<div id="wz_apy_compare" style="display:none;margin-top:12px;background:var(--surf2);border:1px solid var(--rim);border-radius:10px;padding:12px">'
    + '<div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:var(--p1);margin-bottom:8px">Comparativo de iniciales</div>'
    + '<div id="wz_apy_compare_grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px"></div>'
    + '<div style="font-size:11px;color:var(--ink3);margin-top:8px">Selecciona la opción que deseas aplicar:</div>'
    + '<div class="fg" style="margin-top:6px"><select class="fs" id="wz_apy_inicial_sel" onchange="_wzActualizarFinPreview(WZ.precio||0);_wzMpagoSync();_wzScore()">'
    + '<option value="0.45">Inicial 45%</option>'
    + '<option value="0.50" selected>Inicial 50%</option>'
    + '<option value="0.55">Inicial 55%</option>'
    + '<option value="custom">Inicial personalizada</option>'
    + '</select></div>'
    + '<button type="button" class="btn btn-g btn-sm" style="margin-top:8px" onclick="_wzGuardarPlanApy()">Guardar como plan nuevo</button>'
    + '</div>'
    + '<div style="font-size:11px;color:var(--ink3);margin-top:6px">Indicas FDC objetivo y plazo. El sistema calcula la cuota quincenal para iniciales de 45%, 50% y 55%.</div>'
    + '</div>'
    + '</div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:10px">'
    + _wzFg('Marca','wz_marca','text','Ej: Empire, Bera...')
    + _wzFg('VIN / Serial','wz_vin','text','Ej: 8LBCF...')
    + _wzFg('Color','wz_color','text','Ej: Negro')
    + '</div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:10px">'
    + _wzFg('Año','wz_anio','number',new Date().getFullYear())
    // Placa con su lista «Territorio Nacional / Isla de Margarita» (30-nov-2026, lo pidió Luis; logic/motos.js)
    + '<div class="fg"><label class="fsec" style="display:block;margin-bottom:5px">Placa (si aplica)</label>' + placaCampoHtml('wz_placa', (WZ && WZ.wz_placa) || '') + '</div>'
    + _wzFg('N° de GPS','wz_gps_num','text','Ej: GPS-12345')
    + '</div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">'
    + _wzFg('Serial de Motor','wz_serial_motor','text','Ej: 162FMJ-...')
    + _wzFg('Serial de Chasis','wz_serial_chasis','text','Ej: 8LBCF...')
    + '</div>'
    + '<div id="wz-fin-preview" style="margin-top:14px;display:none;background:var(--gs);border:1px solid var(--rim2);border-radius:12px;padding:14px">'
    + '<div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:var(--p1);margin-bottom:10px">Plan de crédito automático</div>'
    + '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px" id="wz-fin-cells"></div>'
    + '</div>'
    // ── El dinero de esta venta: donde pago el cliente la inicial y como se paga la moto ──
    // Al EDITAR no se dibuja: la compra de esta moto ya se registro hace tiempo, y lo
    // que el operario llenaba aqui se tiraba a la basura sin decir nada (el guardado de
    // la edicion pone WZ._pagosMoto = null y nunca crea el gasto). Punto 13, 22-sep-2026.
    + '</div>' + (window._wzEditando ? '' : _wzDineroHtml());

  // ── PASO 3: Perfil crediticio ──
  // helper para secciones
  // Cada seccion es una tarjeta (cierra la anterior y abre la suya) con su ancla para el indice
  var _secs = [];
  function _s(title){ _secs.push(title); return '</div><div class="wz-card" id="wz-sec-'+_secs.length+'"><div class="wz-card-h"><span>'+title+'</span></div>'; }
  function _s2(title){ return '<div style="font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:var(--ink3);margin:12px 0 6px">'+title+'</div>'; }
  function _row2(a,b){ return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">'+a+b+'</div>'; }
  function _fg(label,inner){ return '<div class="fg"><label class="fsec" style="display:block;margin-bottom:5px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:var(--ink3)">'+label+'</label>'+inner+'</div>'; }
  function _sel(id,opts,onch){ return '<select class="fs" id="'+id+'" onchange="'+(onch||'')+'">'+opts+'</select>'; }
  function _inp(id,type,ph,extra){ return '<input class="fi" id="'+id+'" type="'+(type||'text')+'" placeholder="'+(ph||'')+'" '+(extra||'')+' style="width:100%">'; }
  function _chip(label,group,val,onch){ return '<label style="flex:1;min-width:72px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;background:var(--surf2);border:1.5px solid var(--rim);border-radius:10px;padding:9px 6px;cursor:pointer;text-align:center;font-size:12px;font-weight:700;transition:.15s" onclick="_wzChip(this,\''+group+'\',\''+val+'\')">'+label+'</label>'; }

  var step3 =

  // ── RESIDENCIA ──
  _s('Residencia')
  +'<div class="fg" style="margin-bottom:10px"><label class="fsec" style="display:block;margin-bottom:5px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:var(--ink3)">Dirección</label>'
  +'<div style="position:relative">'
  +'<input class="fi" id="wz_dir_q" type="text" placeholder=" Busca tu dirección en Venezuela..." autocomplete="off" oninput="_wzAddrBuscar(this.value)" onblur="setTimeout(function(){var d=document.getElementById(\'wz_addr_drop\');if(d)d.style.display=\'none\';},220)" style="width:100%">'
  +'<div id="wz_addr_drop" style="display:none;position:absolute;left:0;right:0;top:calc(100% + 3px);background:var(--surf);border:1.5px solid var(--p1);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);z-index:500;max-height:180px;overflow-y:auto"></div>'
  +'</div></div>'
  +_row2(
    _fg('Estado',_sel('wz_estado',_estadosOpts())),
    _fg('Ciudad / Municipio',_inp('wz_ciudad_res','text','Se completa al buscar'))
  )
  +'<div style="margin-bottom:10px">'+_fg('Detalle (apto, piso, referencia)','<textarea class="fta" id="wz_dir_det" placeholder="Piso 3, apto 3-A, frente al Banco..." style="min-height:50px;width:100%"></textarea>')+'</div>'
  // 27-sep-2026: las listas que no tenian opcion vacia mostraban (y guardaban) "Propia", "No",
  // "Activa" o "Familiar directo" aunque nadie lo hubiera contestado. Con el cliente llenando
  // la web, lo que no contesto tiene que verse vacio: "—" es "sin dato".
  // "Seleccionar..." valia "0" y se guardaba tiempo_dir '0' sin que nadie contestara (la web
  // solo manda '1' a '4'). Vacio es "sin dato" (revision del 27-sep-2026).
  +_row2(
    _fg('Tiempo en esta dirección',_sel('wz_tdir','<option value="">Seleccionar...</option><option value="1">Menos de 1 año</option><option value="2">1–3 años</option><option value="3">3–5 años</option><option value="4">Más de 5 años</option>','_wzScore()')),
    _fg('Tipo de vivienda',_sel('wz_viv','<option value="">—</option><option value="propia">Propia</option><option value="alquilada">Alquilada</option><option value="familiar">Familiar / prestada</option><option value="otro">Otro</option>','_wzScore()'))
  )
  +_row2(
    _fg('¿Fue afectado por el terremoto?',_sel('wz_terremoto','<option value="no">No</option><option value="si">Sí</option>','_wzTerremotoToggle()')),
    '<div id="wz_terremoto_danos_wrap" style="'+((typeof WZ!=='undefined'&&WZ&&WZ.terremoto)==='si'?'':'display:none')+'">'+_fg('Nivel de daños',_sel('wz_terremoto_danos','<option value="leves">Daños leves</option><option value="moderados">Daños moderados</option><option value="graves">Daños graves</option>'))+'</div>'
  )

  // ── EMPLEO E INGRESOS ──
  +_s('Empleo e Ingresos')
  +'<div style="margin-bottom:10px">'+_fg('Tipo de empleo *',
    '<div style="display:flex;flex-wrap:wrap;gap:7px" id="wz_emp_g">'
    +[['Formal','formal'],['Público','publico'],['Delivery','delivery'],['Independ.','independiente'],['Comercio','comerciante'],['Remesas','remesas'],['Informal','informal']]
    .map(function(x){ return _chip(x[0],'wz_emp_g',x[1],'_wzScore()'); }).join('')
    +'</div>'
  )+'</div>'
  +_row2(
    _fg('Empresa / Negocio',_inp('wz_empresa','text','Nombre del empleador')),
    _fg('Cargo / Actividad',_inp('wz_cargo','text','Ej: Motorizado, Vendedor'))
  )
  +_row2(
    _fg('Ingreso mensual propio (USD) *',_inp('wz_ing','number','0','oninput="_wzIngTocado();_wzScore()" min="0" step="10"')+_wzPistaIngreso()),
    _fg('Antigüedad laboral',_sel('wz_ant','<option value="">Seleccionar...</option><option value="1">Menos de 6 meses</option><option value="2">6m – 1 año</option><option value="3">1 a 3 años</option><option value="5">Más de 3 años</option>','_wzScore()'))
  )
  +_row2(
    _fg('¿Recibe remesas / otros ingresos?',_sel('wz_rem','<option value="">—</option><option value="no">No</option><option value="si">Sí (USD, criptos, etc.)</option>','_wzScore()')),
    _fg('Ingreso familiar total (USD)',_inp('wz_ifam','number','0','oninput="_wzScore()" min="0" step="10"'))
  )
  +'<div style="margin-bottom:10px">'+_fg('Dependientes económicos',
    '<div style="display:flex;gap:7px" id="wz_dep_g">'
    +[['Ninguno','0'],['1','1'],['2','2'],['3+','3']]
    .map(function(x){ return _chip(x[0],'wz_dep_g',x[1],'_wzScore()'); }).join('')
    +'</div>'
  )+'</div>'

  // ── HISTORIAL CREDITICIO ──
  +_perfilExtraHtml('empleo')
  +_s('Historial Crediticio')
  +'<div style="margin-bottom:10px">'+_fg('Créditos anteriores *',
    '<div style="display:flex;flex-wrap:wrap;gap:7px" id="wz_hist_g">'
    +[['Sin historial','ninguno'],['Puntual ','bueno'],['Mora leve ️','mora_leve'],['Mora grave ','malo']]
    .map(function(x){ return _chip(x[0],'wz_hist_g',x[1],'_wzScore()'); }).join('')
    +'</div>'
  )+'</div>'
  +'<div style="margin-bottom:10px">'+_fg('Deudas activas actualmente',
    '<div style="display:flex;gap:7px" id="wz_deuda_g">'
    +[['Sin deudas','no'],['Menores','menores'],['Importantes','graves']]
    .map(function(x){ return _chip(x[0],'wz_deuda_g',x[1],'_wzScore()'); }).join('')
    +'</div>'
  )+'</div>'
  +_perfilExtraHtml('historial')
  +_row2(
    _fg('Cuenta bancaria',_sel('wz_banco','<option value="">—</option><option value="activa">Activa con movimientos</option><option value="poca">Poco movimiento</option><option value="no">Sin cuenta bancaria</option>','_wzScore()')),
    _fg('Banco(s)',_inp('wz_banco_nm','text','Ej: Banesco, Mercantil'))
  )
  +'<div style="margin-bottom:10px">'+_fg('Banco para cobro de cuotas',_sel('wz_banco_cobro','<option value="">Seleccionar...</option><option value="bdv">Banco de Venezuela</option><option value="banesco">Banesco</option><option value="mercantil">Mercantil</option><option value="provincial">BBVA Provincial</option><option value="bicentenario">Bicentenario</option><option value="venezolano">Venezolano de Crédito</option><option value="exterior">Banco Exterior</option><option value="otro">Otro</option>'))+'</div>'
  +_row2(
    _fg('Número de cuenta (últimos 4 dígitos)',_inp('wz_cuenta','text','XXXX','maxlength="4"')),
    _fg('¿Tiene ahorros?',_sel('wz_ahorro','<option value="">—</option><option value="no">No</option><option value="usd">Sí, en USD</option><option value="bs">Sí, en Bs</option>'))
  )

  // ── CASHEA ──
  +_s('Cashea')
  +'<div style="margin-bottom:10px">'+_fg('¿Tiene cuenta Cashea?',
    '<div style="display:flex;gap:8px">'
    +'<label style="flex:1;display:flex;align-items:center;gap:8px;background:var(--surf2);border:1.5px solid var(--rim);border-radius:10px;padding:10px 12px;cursor:pointer">'
    // Sin marcar de entrada (revision del 27-sep-2026): "Sin Cashea" marcado por defecto se
    // guardaba como respuesta del cliente aunque nadie se lo hubiera preguntado.
    +'<input type="radio" name="wz_cashea" value="no" onchange="_wzToggleCashea(\'no\')" style="accent-color:var(--p1)"> Sin Cashea</label>'
    +'<label style="flex:1;display:flex;align-items:center;gap:8px;background:var(--surf2);border:1.5px solid var(--rim);border-radius:10px;padding:10px 12px;cursor:pointer">'
    +'<input type="radio" name="wz_cashea" value="si" onchange="_wzToggleCashea(\'si\')" style="accent-color:var(--p1)"> Tiene Cashea</label>'
    +'</div>'
  )+'</div>'
  +'<div id="wz_cashea_det" style="display:none;background:var(--surf2);border:1px solid var(--rim);border-radius:12px;padding:12px">'
  +_row2(
    _fg('Nivel Cashea',_sel('wz_cashea_nivel',_casheaNivelOpts(),'_wzScore()')),
    _fg('Estado con Cashea',_sel('wz_cashea_estado','<option value="">Seleccionar...</option><option value="al_dia">Al día</option><option value="mora_leve">Mora < 30 días</option><option value="mora_grave">Mora > 30 días</option><option value="completado">Ya canceló todo</option>','_wzScore()'))
  )
  // 27-sep-2026: sin la fecha del ultimo pago ni el historial de compras (ver CASHEA_EXTRA)
  +_row2(
    _fg('¿Tiene deuda activa con Cashea?',_sel('wz_cashea_deuda','<option value="">—</option><option value="no">No</option><option value="si">Sí</option>','_wzToggleCasheaDeuda(this.value)')),
    '<div></div>'
  )
  +'<div id="wz_cashea_deuda_det" style="display:none">'
  +_row2(
    _fg('Monto deuda actual (USD)',_inp('wz_cashea_monto','number','Ej: 350','oninput="_wzScore()"')),
    _fg('Cuotas pendientes',_inp('wz_cashea_cuotas_pend','number','Ej: 4'))
  )+'</div>'
  +_casheaExtraHtml({row2:_row2, fg:_fg, sel:_sel, inp:_inp, s2:_s2})
  +_fg('Observaciones sobre Cashea',_inp('wz_cashea_obs','text','Ej: Cliente con buen historial, pagó iPhone sin atrasos...'))
  +'</div>'

  // ── REFERENCIAS PERSONALES ──
  +_s('Referencias Personales')
  +'<div style="background:var(--surf2);border:1px solid var(--rim);border-radius:12px;padding:12px;margin-bottom:10px">'
  +'<div style="font-size:11px;font-weight:700;color:var(--ink3);margin-bottom:10px">Referencia 1</div>'
  +_row2(
    _fg('Nombre',_inp('wz_r1n','text','Nombre y apellido')),
    _fg('Cédula',_inp('wz_r1ci','text','V-12345678','oninput="_wzCedulaInput(event)" autocapitalize="characters"'))
  )
  +_row2(
    _fg('Teléfono',_inp('wz_r1t','tel','0412-0000000')),
    _fg('Relación',_sel('wz_r1r','<option value="">—</option><option>Familiar directo</option><option>Amigo/a</option><option>Colega</option><option>Vecino/a</option>'))
  )
  +'<div style="margin-bottom:10px">'+_fg('Observación',_inp('wz_r1obs','text','Notas...'))+'</div>'+'</div>'
  +'<div style="background:var(--surf2);border:1px solid var(--rim);border-radius:12px;padding:12px;margin-bottom:10px">'
  +'<div style="font-size:11px;font-weight:700;color:var(--ink3);margin-bottom:10px">Referencia 2</div>'
  +_row2(
    _fg('Nombre',_inp('wz_r2n','text','Nombre y apellido')),
    _fg('Cédula',_inp('wz_r2ci','text','V-12345678','oninput="_wzCedulaInput(event)" autocapitalize="characters"'))
  )
  +_row2(
    _fg('Teléfono',_inp('wz_r2t','tel','0412-0000000')),
    _fg('Relación',_sel('wz_r2r','<option value="">—</option><option>Familiar directo</option><option>Amigo/a</option><option>Colega</option><option>Vecino/a</option>'))
  )
  +'<div style="margin-bottom:10px">'+_fg('Observación',_inp('wz_r2obs','text','Notas...'))+'</div>'+'</div>'

  // ── FIADOR ──
  +_s('Fiador / Garante')
  +'<div style="margin-bottom:10px">'+_fg('¿Presenta fiador?',
    '<div style="display:flex;gap:8px">'
    +'<label style="flex:1;display:flex;align-items:center;gap:8px;background:var(--surf2);border:1.5px solid var(--rim);border-radius:10px;padding:10px 12px;cursor:pointer">'
    +'<input type="radio" name="wz_fiador" value="no" onchange="_wzToggleFiador(\'no\');_wzScore()" style="accent-color:var(--p1)"> Sin fiador</label>'
    +'<label style="flex:1;display:flex;align-items:center;gap:8px;background:var(--surf2);border:1.5px solid var(--rim);border-radius:10px;padding:10px 12px;cursor:pointer">'
    +'<input type="radio" name="wz_fiador" value="si" onchange="_wzToggleFiador(\'si\');_wzScore()" style="accent-color:var(--p1)"> Tiene fiador</label>'
    +'</div>'
  )+'</div>'
  // El fiador que el cliente tiene anotado en su ficha: se ofrece, no se marca solo (21-nov-2026)
  +'<div id="wz_fiador_sug" style="display:'+((WZ.fiador_tiene!=='si' && _wzFiadorSugHtml())?'block':'none')+'">'+_wzFiadorSugHtml()+'</div>'
  +'<div id="wz_fiador_det" style="display:none">'
  +_row2(
    _fg('Nombre del fiador',_inp('wz_fiador_nom','text','Nombre y apellido')),
    _fg('Teléfono',_inp('wz_fiador_tel','tel','0412-0000000','onblur="_wzFiadorAviso()"'))
  )
  +_row2(
    _fg('Cédula del fiador',_inp('wz_fiador_ci','text','V-12345678','oninput="_wzCedulaInput(event)" onblur="_wzFiadorAviso()" autocapitalize="characters"')),
    _fg('Relación',_sel('wz_fiador_rel','<option value="">—</option><option value="familiar">Familiar directo</option><option value="conyuge">Cónyuge / pareja</option><option value="amigo">Amigo/a</option><option value="colega">Colega / socio</option>'))
  )
  // Sin direccion ni ingreso, un fiador no garantiza nada (24-sep-2026)
  +_row2(
    _fg('Dirección del fiador',_inp('wz_fiador_dir','text','Dirección completa...')),
    _fg('Ingreso mensual del fiador (USD)',_inp('wz_fiador_ing','number','Ej: 600'))
  )
  // Si esta persona ya respalda otro credito, se dice aqui (7-oct-2026)
  +'<div id="wz_fiador_aviso" style="display:none;margin-bottom:10px;'+_RIESGO_CAJA+'"></div>'
  +'</div>'

  // ── DOCUMENTOS ──
  +_s('Documentos del Expediente')
  +_docLibreWizardHtml()

  // ── NOTAS DEL VENDEDOR ──
  +_s('Notas del Vendedor')
  +'<div style="margin-bottom:10px">'+_fg('Impresión general',
    '<div style="display:flex;gap:7px" id="wz_impresion_g">'
    +[['Positiva ','positiva'],['Neutral ','neutral'],['Dudosa ','dudosa']]
    .map(function(x){ return _chip(x[0],'wz_impresion_g',x[1],''); }).join('')
    +'</div>'
  )+'</div>'
  +'<div style="margin-bottom:6px">'+_fg('Observaciones adicionales','<textarea class="fta" id="wz_obs" rows="3" placeholder="Detalles de la visita, condiciones especiales, actitud del cliente..." style="min-height:80px;width:100%"></textarea>')+'</div>';

  // ── PASO 4: Resultado ──
  var step4 = '<div id="wz-resultado-contenido">Calculando...</div>';

  // Vestido de tarjetas (24-sep-2026): el paso 2 lleva un indice fijo para saltar de seccion
  var navPerfil = '<div class="wz-nav">' + _secs.map(function(t,i){ return '<a onclick="_wzIrSeccion('+(i+1)+',this)">'+t+'</a>'; }).join('') + '</div>';
  step1 = '<div class="wz-card">' + step1 + '</div>';
  step3 = navPerfil + '<div class="wz-card">' + step3 + '</div>';
  var steps = [step1, step3, step2, step4];
  var current = steps[WZ.step-1];

  var btnBack = WZ.step > 1
    ? '<button class="wz-btn wz-btn-g" onclick="_wzPrev()">← Atrás</button>'
    : '<button class="wz-btn wz-btn-g" onclick="_wzClose()">Cancelar</button>';

  var btnNext = WZ.step < 4
    ? '<button class="wz-btn wz-btn-p" onclick="_wzNext()">'+(['Continuar a Perfil →','Elegir moto →','Revisar solicitud →'][WZ.step-1])+'</button>'
    : '<button class="wz-btn wz-btn-ok" onclick="_wzGuardar()">'+(window._wzEditando ? 'Guardar cambios' : (_wzVaAAprobaciones() ? 'Enviar a aprobación' : 'Guardar solicitud'))+'</button>';

  ov.innerHTML =
    '<div class="wz-head"><div class="wz-head-in">'
    + '<button class="wz-x" onclick="_wzClose()" title="Cerrar" aria-label="Cerrar solicitud">✕</button>'
    + '<div style="flex:1;min-width:0"><div class="wz-title">'+(window._wzEditando ? 'Editar solicitud' : 'Nueva solicitud')+'</div><div class="wz-sub">Paso '+WZ.step+' de 4 · '+['Datos del cliente','Perfil crediticio','Motocicleta','Resultado'][WZ.step-1]+'</div></div>'
    + '<div data-wz-header>'+scorePill+'</div>'
    + '</div><div class="wz-steps">'+stepsTpl+'</div></div>'
    + '<div class="wz-body">'
    + '<div class="wz-h1">'+['Datos del cliente','Perfil crediticio','Motocicleta','Resultado'][WZ.step-1]+'</div>'
    + '<div class="wz-h2">'+['Identidad, contacto y datos personales','Historial y capacidad de pago','¿Qué moto quiere financiar?','Score Indexa y resumen'][WZ.step-1]+'</div>'
    + current
    + '</div>'
    + '<div class="wz-foot"><div class="wz-foot-in">'
    + btnBack
    + '<div class="wz-foot-mid">'+WZ.step+' / 4</div>'
    + btnNext
    + '</div></div>';

  if(typeof pgMobileWizardOpened==='function')pgMobileWizardOpened('solicitud');
  setTimeout(function(){ _wzHydrate(); _wzHydrateDocsUI(); }, 0);
  // Inicializar preview financiero si hay precio (ahora en paso 3 = moto)
  if(WZ.step===3 && WZ.precio>0){
    setTimeout(function(){ _wzActualizarFinPreview(WZ.precio); }, 50);
  }
  // El pago de la moto se rearma solo con lo que ya hay en WZ (sede, inicial, cuenta).
  // Los setTimeout de arriba (moto elegida, plan) corren antes y tambien lo piden.
  if(WZ.step===3){
    setTimeout(function(){ _wzMpagoSync(); }, 80);
  }
  // Renderizar resultado si es paso 4
  if(WZ.step===4){
    setTimeout(function(){ _wzRenderResultado(); }, 50);
  }
  // Si hay moto preseleccionada en paso 3 (moto): la del parametro o la que quedo en WZ
  var _motoPre = (motoId != null && String(motoId) !== '') ? motoId : WZ.motoInvId;
  if(WZ.step===3 && _motoPre){
    setTimeout(function(){
      var sel = document.getElementById('wz_moto_inv');
      if(sel) { sel.value = _motoPre; _wzPickMotoInv(sel); }
    }, 60);
  }
  // Si la moto viene del catálogo (sin inventario), restaurar modelo
  if(WZ.step===3 && !motoId && !WZ.motoInvId && WZ.motoModelo){
    setTimeout(function(){
      // Intentar encontrar en el selector de catálogo por modelo
      var catSel = document.getElementById('wz_moto_cat');
      if(catSel){
        var opts = Array.from(catSel.options);
        var match = opts.find(function(o){ return (o.getAttribute('data-modelo')||o.text.split(' —')[0].trim())===WZ.motoModelo; });
        if(match){ catSel.selectedIndex = opts.indexOf(match); _wzPickMotoCat(catSel); }
        else {
          // Moto no está en catálogo — mostrar como entrada manual
          WZ.motoInvId = null;
          var pInp = document.getElementById('wz_precio');
          if(pInp && WZ.precio>0) pInp.value = WZ.precio;
          if(WZ.precio>0 && typeof _wzActualizarFinPreview==='function') _wzActualizarFinPreview(WZ.precio);
        }
      }
    }, 65);
  }
}

// ── Helper: campo de formulario ──
function _wzFg(label, id, type, placeholder, extra, required){
  var val = (WZ && WZ[id] != null) ? String(WZ[id]).replace(/"/g,'&quot;') : '';
  return '<div class="fg"><label class="fsec" style="display:block;margin-bottom:5px">'+label+'</label>'
    +'<input class="fi" id="'+id+'" type="'+type+'" placeholder="'+placeholder+'" value="'+val+'" '+(extra||'')+' '+(required?'required':'')+' style="width:100%"></div>';
}

// ── Buscador de cliente (reemplaza el viejo select) ──
// Filtra en vivo S.clientes por nombre o cédula y muestra dropdown
function _wzCliSearch(){
  var inp = document.getElementById('wz_cli_search');
  var dd = document.getElementById('wz_cli_dd');
  if(!inp || !dd) return;
  var q = (inp.value||'').toLowerCase().trim();
  // Normalizar: quitar puntos, guiones, espacios, V/E (para que cédulas se busquen libremente)
  var qNorm = q.replace(/[.\-\s]/g,'').replace(/^[ve]/,'');
  // Ordenar TODA la lista por fecha de creación DESC (más recientes primero)
  var list = (S.clientes||[]).filter(function(c){ return c && !c.eliminado; })
    .slice().sort(function(a,b){
      var fa = a.creado || a.editadoEn || '';
      var fb = b.creado || b.editadoEn || '';
      if(!fa && !fb) return 0;
      if(!fa) return 1;
      if(!fb) return -1;
      return fb < fa ? -1 : fb > fa ? 1 : 0;
    });
  // Si no hay texto, mostrar primeros 8 (más recientes)
  var resultados;
  if(!q){
    resultados = list.slice(0, 8);
  } else {
    resultados = list.filter(function(c){
      var nombre = (c.nombre||'').toLowerCase();
      var ced = (c.cedula||'').toLowerCase().replace(/[.\-\s]/g,'').replace(/^[ve]/,'');
      var tel = (c.tel||'').replace(/[.\-\s]/g,'');
      return nombre.indexOf(q) !== -1
        || (qNorm && ced.indexOf(qNorm) !== -1)
        || (qNorm && tel.indexOf(qNorm) !== -1);
    }).slice(0, 30);
  }
  if(resultados.length === 0){
    dd.innerHTML = '<div style="padding:14px;color:var(--ink3);font-size:12px;text-align:center">'
      + (q ? 'Sin resultados — el cliente se creará como nuevo' : 'Sin clientes registrados')
      + '</div>';
  } else {
    // Helper para fecha relativa
    function fechaRel(s){
      if(!s) return '';
      try {
        var d = new Date(s);
        if(isNaN(d.getTime())) return '';
        var diff = Math.floor((Date.now() - d.getTime()) / 86400000);
        if(diff <= 0) return 'hoy';
        if(diff === 1) return 'ayer';
        if(diff < 7) return diff+'d';
        if(diff < 30) return Math.floor(diff/7)+'sem';
        if(diff < 365) return Math.floor(diff/30)+'mes';
        return Math.floor(diff/365)+'a';
      } catch(e){ return ''; }
    }
    // Detectar si un cliente es lead (sin créditos activos ni historial)
    function esCliLead(c){
      var creds = (S.creds||[]).filter(function(x){
        if(x.eliminado) return false;
        if(x.cliId!=null && String(x.cliId)!==''){ return String(x.cliId)===String(c.id); }
        var xnom=(x.cli||'').trim(), cnom=(c.nombre||'').trim();
        return xnom && cnom && xnom===cnom;
      });
      return creds.length === 0;
    }
    dd.innerHTML = resultados.map(function(c){
      // Todo lo que viene del cliente (y un lead lo escribe cualquiera en la web) se limpia (punto 1, 19-sep)
      var _e = function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];}); };
      var nombreEsc = _e(c.nombre||'(sin nombre)');
      var esLead = esCliLead(c);
      var esLeadWeb = c.origen === 'web';
      var bg = esLead ? 'background:rgba(37,99,235,.06);border-left:3px solid var(--p1)' : 'background:none';
      var leadBadge = esLeadWeb
        ? '<span style="background:rgba(37,99,235,.14);color:var(--p1);font-size:9px;font-weight:800;padding:2px 7px;border-radius:50px;margin-left:6px;letter-spacing:.04em;text-transform:uppercase;border:1px solid rgba(37,99,235,.25)">Lead web</span>'
        : (esLead ? '<span style="background:rgba(37,99,235,.10);color:var(--p1);font-size:9px;font-weight:800;padding:2px 7px;border-radius:50px;margin-left:6px;letter-spacing:.04em;text-transform:uppercase;border:1px solid rgba(37,99,235,.20)">Lead</span>' : '');
      var rel = fechaRel(c.creado);
      var fechaTag = rel ? '<span style="font-size:10px;color:var(--ink3);font-weight:600;margin-left:auto;font-family:var(--fd)">'+rel+'</span>' : '';
      var bgHoverOut = esLead ? 'rgba(37,99,235,.06)' : 'none';
      var bgHoverIn = esLead ? 'rgba(37,99,235,.12)' : 'var(--gs)';
      return '<button type="button" onmousedown="event.preventDefault();_wzCliPick(\''+String(c.id).replace(/'/g,'')+'\')" '
        + 'style="display:block;width:100%;text-align:left;padding:9px 12px;'+bg+';border:none;border-bottom:1px solid var(--rim2);cursor:pointer;font-family:var(--f);transition:background .15s" '
        + 'onmouseover="this.style.background=\''+bgHoverIn+'\'" onmouseout="this.style.background=\''+bgHoverOut+'\'">'
        + '<div style="display:flex;align-items:center;gap:6px"><span style="font-size:13px;font-weight:700;color:var(--ink)">'+nombreEsc+'</span>'+leadBadge+fechaTag+'</div>'
        + '<div style="font-size:11px;color:var(--ink3);margin-top:2px">C.I.: '+_e(c.cedula||'—')+(c.tel?' · '+_e(c.tel):'')+(c.ciudad?' · '+_e(c.ciudad):'')+'</div>'
        + '</button>';
    }).join('');
  }
  dd.style.display = 'block';
}

// Cuando el input pierde foco, ocultar el dropdown (con un delay para permitir click en opción)
function _wzCliBlur(){
  var dd = document.getElementById('wz_cli_dd');
  if(dd) dd.style.display = 'none';
}

// Cuando el usuario elige un cliente del dropdown
function _wzCliPick(id){
  // Cerrar dropdown
  var dd = document.getElementById('wz_cli_dd');
  if(dd) dd.style.display = 'none';
  // Buscar cliente
  var c = (S.clientes||[]).find(function(x){ return String(x.id) === String(id); });
  if(!c){ if(typeof toast === 'function') toast('Cliente no encontrado','error'); return; }
  // Mostrar el chip con el cliente seleccionado, ocultar input
  var inp = document.getElementById('wz_cli_search');
  var chip = document.getElementById('wz_cli_chip');
  var chipNom = document.getElementById('wz_cli_chip_nom');
  var chipCi = document.getElementById('wz_cli_chip_ci');
  var hidden = document.getElementById('wz_cliente_sel');
  if(inp){ inp.style.display='none'; inp.value=''; }
  if(chip){ chip.style.display='flex'; }
  if(chipNom){ chipNom.textContent = c.nombre || '(sin nombre)'; }
  if(chipCi){ chipCi.textContent = 'C.I.: '+(c.cedula||'—')+(c.tel?' · '+c.tel:''); }
  if(hidden){ hidden.value = String(id); }
  // Invocar la lógica existente que hidrata los demás campos
  if(typeof _wzPickCliente === 'function'){
    _wzPickCliente({ value: String(id) });
  }
  _wzClienteAviso();
}

// Limpiar la selección de cliente (volver al modo búsqueda)
function _wzCliClear(){
  var inp = document.getElementById('wz_cli_search');
  var chip = document.getElementById('wz_cli_chip');
  var hidden = document.getElementById('wz_cliente_sel');
  if(inp){ inp.style.display=''; inp.value=''; setTimeout(function(){ try{ inp.focus(); }catch(e){} }, 50); }
  if(chip){ chip.style.display='none'; }
  if(hidden){ hidden.value=''; }
  // Limpiar campos como hace _wzPickCliente con valor vacío
  if(typeof _wzPickCliente === 'function'){
    _wzPickCliente({ value: '' });
  }
  _wzClienteAviso();
}

// Hidratar el chip si ya había un cliente seleccionado (al volver al paso 1)
function _wzCliHidratar(){
  var hidden = document.getElementById('wz_cliente_sel');
  if(!hidden) return;
  var id = WZ.clienteSel || '';
  if(!id){
    // Asegurar input visible, chip oculto
    var inp = document.getElementById('wz_cli_search');
    var chip = document.getElementById('wz_cli_chip');
    if(inp) inp.style.display='';
    if(chip) chip.style.display='none';
    hidden.value = '';
    return;
  }
  var c = (S.clientes||[]).find(function(x){ return String(x.id) === String(id); });
  if(!c){
    hidden.value = '';
    return;
  }
  hidden.value = String(id);
  var inp = document.getElementById('wz_cli_search');
  var chip = document.getElementById('wz_cli_chip');
  var chipNom = document.getElementById('wz_cli_chip_nom');
  var chipCi = document.getElementById('wz_cli_chip_ci');
  if(inp){ inp.style.display='none'; }
  if(chip){ chip.style.display='flex'; }
  if(chipNom){ chipNom.textContent = c.nombre || '(sin nombre)'; }
  if(chipCi){ chipCi.textContent = 'C.I.: '+(c.cedula||'—')+(c.tel?' · '+c.tel:''); }
}

function _wzHydrate(){
  var ids=['wz_cliente_sel','wz_nom','wz_ci','wz_tel','wz_wa','wz_email','wz_ciudad','wz_emp','wz_ant','wz_ing','wz_ifam','wz_conocio','wz_estado','wz_ciudad_res','wz_dir_det','wz_dir_q','wz_tdir','wz_viv','wz_terremoto','wz_terremoto_danos','wz_empresa','wz_cargo','wz_rem','wz_banco','wz_banco_nm','wz_banco_cobro','wz_cuenta','wz_ahorro','wz_cashea_nivel','wz_cashea_estado','wz_cashea_deuda','wz_cashea_monto','wz_cashea_cuotas_pend','wz_cashea_obs','wz_r1n','wz_r1t','wz_r1r','wz_r1obs','wz_r2n','wz_r2t','wz_r2r','wz_r2obs','wz_fiador_nom','wz_fiador_tel','wz_fiador_ci','wz_fiador_rel','wz_obs',
    // Paso 3: moto
    'wz_vin','wz_color','wz_marca','wz_anio','wz_placa','wz_serial_motor','wz_serial_chasis','wz_gps_num','wz_uso','wz_vendedor',
    // Paso 3: plan financiero
    'wz_precio','wz_precio_base_real','wz_ini_real','wz_cuota_q_custom','wz_plazo_custom',
    'wz_apy_objetivo','wz_apy_plazo','wz_apy_inicial_sel',
    // Selector moto inventario
    'wz_moto_inv',
    // Referencia de la inicial (la cuenta se marca sola al pintar el desplegable)
    'wz_ini_ref'].concat(_casheaIds(), _perfilExtraIds(), ['wz_r1ci','wz_r2ci','wz_fiador_dir','wz_fiador_ing']);
  ids.forEach(function(id){
    var el=document.getElementById(id);
    if(!el) return;
    if(id==='wz_cliente_sel' && WZ.clienteSel!=null && WZ.clienteSel!==''){ el.value=String(WZ.clienteSel); return; }
    if(WZ[id]!=null && WZ[id]!=='') el.value=WZ[id];
  });
  ['wz_emp','wz_ant','wz_conocio','wz_estado','wz_tdir','wz_viv','wz_terremoto','wz_terremoto_danos','wz_rem','wz_banco','wz_banco_cobro','wz_ahorro','wz_cashea_nivel','wz_cashea_estado','wz_cashea_deuda','wz_r1r','wz_r2r','wz_fiador_rel'].forEach(function(id){ var el=document.getElementById(id); if(el && WZ[id]!=null && WZ[id]!=='') el.value=WZ[id]; });
  if(typeof _wzTerremotoToggle==='function') _wzTerremotoToggle();
  // Sin respuesta, ningun radio marcado (revision del 27-sep-2026)
  var cashea = WZ.cashea||'';
  var casheaRadio=cashea && document.querySelector('input[name="wz_cashea"][value="'+cashea+'"]'); if(casheaRadio) casheaRadio.checked=true; if(document.getElementById('wz_cashea_det')) _wzToggleCashea(cashea); if(WZ.cashea_deuda==='si') _wzToggleCasheaDeuda('si');
  var fiador = WZ.fiador_tiene||'';
  var fiadorRadio=fiador && document.querySelector('input[name="wz_fiador"][value="'+fiador+'"]'); if(fiadorRadio) fiadorRadio.checked=true; if(document.getElementById('wz_fiador_det')) _wzToggleFiador(fiador);
  function pick(group,val){ if(val==null || val==='') return; var container=document.getElementById(group); if(container){ Array.from(container.children).forEach(function(el){ if((el.getAttribute('onclick')||'').indexOf("'"+String(val)+"'")>=0) _wzChip(el,group,String(val)); }); } }
  pick('wz_emp_g', WZ.emp||WZ['_chip_wz_emp_g']);
  pick('wz_hist_g', WZ.hist||WZ['_chip_wz_hist_g']);
  pick('wz_deuda_g', WZ.deuda||WZ['_chip_wz_deuda_g']);
  pick('wz_impresion_g', WZ.impresion||WZ['_chip_wz_impresion_g']);
  pick('wz_dep_g', String(WZ.dep||WZ['_chip_wz_dep_g']||''));
  if(WZ.step===3 && WZ.precio){ var pInp=document.getElementById('wz_precio'); if(pInp) pInp.value=WZ.precio; }
  // Restaurar campos del plan financiero (paso 3)
  if(WZ.step===3){
    // Activar panel del modo correcto
    var _planModeVal = WZ['wz_plan_mode']||WZ.planMode||'custom';
    var _pm = document.getElementById('wz_plan_mode');
    if(_pm){ _pm.value=_planModeVal; }
    if(typeof _wzTogglePlanMode==='function') _wzTogglePlanMode(_planModeVal);
    if(WZ.precio>0 && typeof _wzActualizarFinPreview==='function') setTimeout(function(){ _wzActualizarFinPreview(WZ.precio); },80);
    if(typeof _wzCuotaSug==='function') setTimeout(_wzCuotaSug, 90);
    // Vendedor: default al usuario actual si no hay uno elegido; sincronizar WZ
    var _vs = document.getElementById('wz_vendedor');
    if(_vs){
      if(!WZ.vendedorUid && !window._wzEditando && S.currentUser && S.currentUser.uid){ _vs.value = S.currentUser.uid; }
      if(_vs.value){ _wzSetVendedor(_vs); }
    }
    // Poblar el resto de vendedores en segundo plano si el cache está vacío
    if(typeof _wzEnsureVendedores==='function') _wzEnsureVendedores();
  }
  // Restaurar radios de cashea y fiador desde WZ al editar
  (function(){
    var casheaVal = WZ.cashea||'';
    var casheaRadio = casheaVal && document.querySelector('input[name="wz_cashea"][value="'+casheaVal+'"]');
    if(casheaRadio){ casheaRadio.checked=true; if(typeof _wzToggleCashea==='function') _wzToggleCashea(casheaVal); }
    var fiadorVal = WZ.fiador_tiene||'';
    var fiadorRadio = fiadorVal && document.querySelector('input[name="wz_fiador"][value="'+fiadorVal+'"]');
    if(fiadorRadio){ fiadorRadio.checked=true; if(typeof _wzToggleFiador==='function') _wzToggleFiador(fiadorVal); }
    // Restaurar documentos en lista visual
    if(Array.isArray(WZ.documentos) && WZ.documentos.length){
      WZ.documentos.forEach(function(d){ if(d&&d.id) _wzDocsUp[d.id]=d; });
      if(typeof _docLibreWizardRefreshList==='function') setTimeout(_docLibreWizardRefreshList,50);
    }
  })();
  _wzScore();
  // Sincronizar el buscador de cliente (mostrar chip si ya había selección)
  if(typeof _wzCliHidratar === 'function') _wzCliHidratar();
  if(typeof _wzClienteAviso==='function') _wzClienteAviso();
  if(typeof _wzFiadorAviso==='function') _wzFiadorAviso();
}

function _wzCollectVisibleValues(){
  var ov = document.getElementById('wz-overlay');
  if(!ov || !WZ) return;
  var alias = {
    wz_cliente_sel:'clienteSel',
    wz_nom:'nom', wz_ci:'ci', wz_tel:'tel', wz_wa:'wa', wz_email:'email', wz_ciudad:'ciudad',
    wz_emp:'emp', wz_ant:'ant', wz_ing:'ing', wz_ifam:'ifam', wz_conocio:'conocio',
    wz_estado:'estado_ubi', wz_ciudad_res:'ciudad_res', wz_dir_det:'dir_det', wz_dir_q:'dir_q',
    wz_tdir:'tdir', wz_viv:'viv', wz_terremoto:'terremoto', wz_terremoto_danos:'terremotoDanos', wz_empresa:'empresa', wz_cargo:'cargo', wz_rem:'rem',
    wz_banco:'banco', wz_banco_nm:'banco_nm', wz_banco_cobro:'banco_cobro', wz_cuenta:'cuenta',
    wz_ahorro:'ahorro', wz_cashea_nivel:'cashea_nivel',
    wz_cashea_estado:'cashea_estado', wz_cashea_deuda:'cashea_deuda', wz_cashea_monto:'cashea_monto',
    wz_cashea_cuotas_pend:'cashea_cuotas_pend', wz_cashea_obs:'cashea_obs',
    wz_r1n:'r1n', wz_r1t:'r1t', wz_r1r:'r1r', wz_r1obs:'r1obs',
    wz_r2n:'r2n', wz_r2t:'r2t', wz_r2r:'r2r', wz_r2obs:'r2obs',
    wz_fiador_nom:'fiador_nom', wz_fiador_tel:'fiador_tel', wz_fiador_ci:'fiador_ci',
    wz_fiador_rel:'fiador_rel', wz_obs:'obs',
    wz_vin:'vin', wz_color:'color', wz_marca:'marca', wz_anio:'anio', wz_placa:'placa',
    wz_serial_motor:'serialMotor', wz_serial_chasis:'serialChasis', wz_gps_num:'gpsNum',
    wz_uso:'uso', wz_precio:'precio', wz_precio_base_real:'precioBaseReal',
    wz_ini_real:'ini', wz_cuota_q_custom:'cuota', wz_plazo_custom:'plazo',
    wz_plan_mode:'planMode', wz_apy_objetivo:'apyObjetivo', wz_apy_plazo:'apyPlazo',
    wz_apy_inicial_sel:'apyInicialSel', wz_moto_inv:'motoInvId', wz_concesionario_id:'concesionarioId',
    wz_ini_metodo:'iniMetodo', wz_ini_ref:'iniRef', wz_mpago_resto:'_mpagoCuentaResto',
    wz_cat_marca:'catMarca', wz_cat_modelo:'catModelo', wz_cat_precio:'catPrecio'
  };
  CASHEA_EXTRA.forEach(function(f){ alias['wz_'+f.k] = f.k; });
  PERFIL_EXTRA.forEach(function(f){ alias['wz_'+f.k] = f.k; });
  alias.wz_r1ci='r1ci'; alias.wz_r2ci='r2ci'; alias.wz_fiador_dir='fiador_dir'; alias.wz_fiador_ing='fiador_ing';
  Array.from(ov.querySelectorAll('input[id^="wz_"],select[id^="wz_"],textarea[id^="wz_"]')).forEach(function(el){
    var id = el.id;
    if(!id || el.type==='radio' || el.type==='checkbox') return;
    var val = (el.value!=null) ? el.value : '';
    WZ[id] = val;
    if(alias[id]) WZ[alias[id]] = (el.type==='number') ? (parseFloat(val)||0) : val;
  });
  var cashea = ov.querySelector('input[name="wz_cashea"]:checked');
  if(cashea){ WZ.cashea = cashea.value; WZ.wz_cashea = cashea.value; }
  var fiador = ov.querySelector('input[name="wz_fiador"]:checked');
  if(fiador){ WZ.fiador_tiene = fiador.value; WZ.wz_fiador_tiene = fiador.value; }
  [['wz_emp_g','emp'],['wz_hist_g','hist'],['wz_deuda_g','deuda'],['wz_impresion_g','impresion'],['wz_dep_g','dep']].forEach(function(pair){
    var v = _wzChipVal(pair[0]);
    if(v!==undefined && v!==null && v!==''){
      WZ['_chip_'+pair[0]] = v;
      WZ[pair[1]] = pair[1]==='dep' ? (parseInt(v,10)||0) : v;
    }
  });
}

function _wzDraftSnapshot(){
  _wzCollectVisibleValues();
  var out = {};
  Object.keys(WZ||{}).forEach(function(k){
    var v = WZ[k];
    if(typeof v === 'function' || v === undefined) return;
    if(k === 'fiador_sug') return;   // el fiador que se ofrecio y no se tomo no se guarda con el credito
    try { JSON.stringify(v); out[k] = v; } catch(e){}
  });
  if(window._wzCustomPct!==undefined && window._wzCustomPct!==null) out._wzCustomPct = window._wzCustomPct;
  return out;
}

function _wzPickCliente(sel){
  var id = String((sel&&sel.value)!=null ? sel.value : '').trim();
  WZ.clienteSel = id || '';
  if(!id){
    // Limpiar TODOS los campos al deseleccionar
    // 27-sep-2026: se sumaron las cedulas de las referencias, la direccion y el ingreso del
    // fiador, el uso de la moto y lo que el cliente conto en la web. Si no, al quitar un
    // lead equivocado y escribir otro cliente, eso se quedaba pegado y se guardaba con el.
    var keys = ['nom','ci','tel','wa','email','ciudad','emp','ant','ing','ifam','conocio','viv','tdir','estado_ubi','ciudad_res','dir_det','dir_q','empresa','cargo','rem','dep','hist','deuda','banco','banco_nm','banco_cobro','cuenta','ahorro','cashea','cashea_nivel','cashea_estado','cashea_deuda','cashea_monto','cashea_cuotas_pend','cashea_obs','fiador_tiene','fiador_nom','fiador_tel','fiador_ci','fiador_rel','fiador_dir','fiador_ing','r1n','r1ci','r1t','r1r','r1obs','r2n','r2ci','r2t','r2r','r2obs','impresion','obs',
      'uso','moto_interes_modelo','moto_interes_sede','inicial_rango','ingreso_rango','ingreso_exacto'].concat(_casheaKeys(), _perfilExtraKeys());
    keys.forEach(function(k){ WZ[k]=''; });
    // Limpiar también todos los aliases wz_*
    var wzKeys = ['wz_nom','wz_ci','wz_tel','wz_wa','wz_email','wz_ciudad','wz_emp','wz_ant','wz_ing','wz_ifam','wz_conocio','wz_viv','wz_tdir','wz_terremoto','wz_terremoto_danos','wz_estado','wz_ciudad_res','wz_dir_det','wz_dir_q','wz_empresa','wz_cargo','wz_rem','wz_banco','wz_banco_nm','wz_banco_cobro','wz_cuenta','wz_ahorro','wz_cashea_nivel','wz_cashea_estado','wz_cashea_deuda','wz_cashea_monto','wz_cashea_cuotas_pend','wz_cashea_obs','wz_fiador_nom','wz_fiador_tel','wz_fiador_ci','wz_fiador_rel','wz_fiador_dir','wz_fiador_ing','wz_r1n','wz_r1ci','wz_r1t','wz_r1r','wz_r1obs','wz_r2n','wz_r2ci','wz_r2t','wz_r2r','wz_r2obs','wz_impresion','wz_obs','wz_uso'].concat(_casheaIds(), _perfilExtraIds());
    wzKeys.forEach(function(k){ WZ[k]=''; });
    // Limpiar chips
    WZ['_chip_wz_emp_g']=WZ['_chip_wz_dep_g']=WZ['_chip_wz_hist_g']=WZ['_chip_wz_deuda_g']=WZ['_chip_wz_impresion_g']='';
    WZ.fiador_sug = null;
    _wzDocsUp={}; WZ.documentos=[]; WZ.docsCount=0;
    return _wzRender();
  }
  var c = (S.clientes||[]).find(function(x){ return String((x&&x.id)!=null ? x.id : '').trim()===id; });
  if(!c) return;
  // Datos personales
  WZ.nom = WZ.wz_nom = c.nombre || '';
  WZ.ci = WZ.wz_ci = _wzFmtCedula(c.cedula || '');
  WZ.tel = WZ.wz_tel = c.tel || '';
  WZ.wa = WZ.wz_wa = c.wa || c.tel || '';
  WZ.email = WZ.wz_email = c.email || '';
  WZ.ciudad = WZ.wz_ciudad = c.ciudad || '';
  WZ.conocio = WZ.wz_conocio = c.conocio || '';
  // Residencia
  WZ.viv = WZ.wz_viv = c.vivienda || '';
  WZ.tdir = WZ.wz_tdir = c.tiempo_dir || '';
  WZ.terremoto = WZ.wz_terremoto = c.terremoto_afectado || 'no';
  WZ.terremotoDanos = WZ.wz_terremoto_danos = c.terremoto_danos || '';
  WZ.estado_ubi = WZ.wz_estado = c.estado_ubi || '';
  WZ.ciudad_res = WZ.wz_ciudad_res = c.ciudad || '';
  WZ.dir_det = WZ.wz_dir_det = c.dir || '';
  WZ.dir_q = WZ.wz_dir_q = c.dir || '';
  // Empleo / Ingresos
  WZ.emp = WZ.wz_emp = c.trabajo || '';
  WZ.empresa = WZ.wz_empresa = c.empresa || '';
  WZ.cargo = WZ.wz_cargo = c.cargo || '';
  WZ.ing = WZ.wz_ing = c.ingreso || '';
  WZ.ifam = WZ.wz_ifam = c.ingreso_familiar || '';
  WZ.ant = WZ.wz_ant = c.antiguedad || '';
  WZ.rem = WZ.wz_rem = c.remesas || '';
  // Sin dato queda sin marcar (27-sep-2026): antes "dependientes" vacio salia como
  // "Ninguno" y no se distinguia de un cliente que contesto que no tiene. 0 si es respuesta.
  WZ.dep = (c.dependientes==null || c.dependientes==='') ? '' : (parseInt(c.dependientes,10)||0);
  WZ.hist = c.historial || '';
  WZ.deuda = c.deudas || '';
  // Banco / Ahorro
  WZ.banco = WZ.wz_banco = c.banco_estado || '';
  WZ.banco_nm = WZ.wz_banco_nm = c.banco_nombre || '';
  WZ.banco_cobro = WZ.wz_banco_cobro = c.banco_cobro || '';
  WZ.cuenta = WZ.wz_cuenta = c.cuenta_digitos || '';
  WZ.ahorro = WZ.wz_ahorro = c.ahorro || '';
  // Cashea
  WZ.cashea = c.cashea || '';   // sin dato, sin marcar (revision del 27-sep-2026)
  WZ.cashea_nivel = WZ.wz_cashea_nivel = c.cashea_nivel || '';
  WZ.cashea_estado = WZ.wz_cashea_estado = c.cashea_estado || '';
  WZ.cashea_deuda = WZ.wz_cashea_deuda = c.cashea_deuda || '';
  WZ.cashea_monto = WZ.wz_cashea_monto = c.cashea_monto || '';
  WZ.cashea_cuotas_pend = WZ.wz_cashea_cuotas_pend = c.cashea_cuotas_pend || '';
  WZ.cashea_obs = WZ.wz_cashea_obs = c.cashea_obs || '';
  CASHEA_EXTRA.forEach(function(f){ WZ[f.k] = WZ['wz_'+f.k] = (c[f.k]==null ? '' : c[f.k]); });
  PERFIL_EXTRA.forEach(function(f){ WZ[f.k] = WZ['wz_'+f.k] = (c[f.k]==null ? '' : c[f.k]); });
  // Lo que el cliente conto en la web (27-sep-2026). El uso de la moto se precarga; la moto,
  // la sede, la inicial y el rango del ingreso solo se muestran como pistas (_wzPista*).
  WZ.uso = WZ.wz_uso = c.uso_moto || '';
  WZ.moto_interes_modelo = c.moto_interes_modelo || '';
  WZ.moto_interes_sede = c.moto_interes_sede || '';
  WZ.inicial_rango = c.inicial_rango || '';
  WZ.ingreso_rango = c.ingreso_rango || '';
  WZ.ingreso_exacto = c.ingreso_exacto === true;
  WZ._ingTocado = false;
  // Fiador
  // 27-sep-2026: la web guarda el nombre del fiador aunque el cliente no haya puesto su
  // telefono ("No se esto, siguiente"), pero sin fiador:'si' (las Reglas piden nombre y
  // telefono para eso). Con 'no' el bloque quedaba cerrado y el empleado no veia el nombre
  // que ya escribio el cliente. Se abre igual que en la ficha (verCliente): el empleado le
  // pide el telefono o lo pasa a "No".
  // Sin nada del fiador queda sin marcar: "no contesto" no es "no tiene" (revision del 27-sep).
  // 21-nov-2026, Adam: "segun me dicen, cuando estan armando una solicitud nueva viene por
  // default un fiador" → "sin marcar". El fiador que el cliente anoto en la web (o le dijo a
  // Paola) ya NO sale marcado ni con las casillas llenas: se muestra como aviso (_wzFiadorSugHtml)
  // y entra solo si el vendedor marca «Tiene fiador». Hoy la mayoria de las ventas va sin fiador.
  // Si la ficha dice «no», sigue saliendo «Sin fiador».
  WZ.fiador_tiene = (c.fiador === 'no') ? 'no' : '';
  WZ.fiador_sug = _wzFiadorEsNombre(c.fiador_nom)
    ? { nom: String(c.fiador_nom).trim(), tel: c.fiador_tel || '', ci: _wzFmtCedula(c.fiador_ci || ''), dir: c.fiador_dir || '', ing: c.fiador_ing || '', rel: c.fiador_rel || '' }
    : null;
  WZ.fiador_nom = WZ.wz_fiador_nom = '';
  WZ.fiador_tel = WZ.wz_fiador_tel = '';
  WZ.fiador_ci = WZ.wz_fiador_ci = '';
  WZ.fiador_dir = WZ.wz_fiador_dir = '';
  WZ.fiador_ing = WZ.wz_fiador_ing = '';
  WZ.fiador_rel = WZ.wz_fiador_rel = '';
  // Referencias personales (con aliases wz_* que es lo que _wzHydrate lee)
  WZ.r1n = WZ.wz_r1n = (c.ref1&&c.ref1.nom) || '';
  WZ.r1ci = WZ.wz_r1ci = (c.ref1&&c.ref1.ci) || '';
  WZ.r1t = WZ.wz_r1t = (c.ref1&&c.ref1.tel) || '';
  WZ.r1r = WZ.wz_r1r = (c.ref1&&c.ref1.rel) || '';
  WZ.r1obs = WZ.wz_r1obs = (c.ref1&&c.ref1.obs) || '';
  WZ.r2n = WZ.wz_r2n = (c.ref2&&c.ref2.nom) || '';
  WZ.r2ci = WZ.wz_r2ci = (c.ref2&&c.ref2.ci) || '';
  WZ.r2t = WZ.wz_r2t = (c.ref2&&c.ref2.tel) || '';
  WZ.r2r = WZ.wz_r2r = (c.ref2&&c.ref2.rel) || '';
  WZ.r2obs = WZ.wz_r2obs = (c.ref2&&c.ref2.obs) || '';
  // Documentos / impresión / observaciones
  _wzLoadDocsUpFromCliente(c);
  WZ.docsCount = (c.documentos&&c.documentos.length) || c.docs_count || 0;
  WZ.impresion = WZ.wz_impresion = c.impresion || '';
  WZ.obs = WZ.wz_obs = c.notas || c.obs || '';
  // Score / factores (si el cliente ya tenía un score guardado)
  WZ.score = c.score_indexa || WZ.score || 0;
  WZ.f1 = c.f1 || WZ.f1 || 0;
  WZ.f2 = c.f2 || WZ.f2 || 0;
  WZ.f3 = c.f3 || WZ.f3 || 0;
  WZ.f4 = c.f4 || WZ.f4 || 0;
  WZ.f5 = c.f5 || WZ.f5 || 0;
  // Chips (la hidratación los lee de estos para pintarlos)
  WZ['_chip_wz_emp_g'] = WZ.emp || '';
  WZ['_chip_wz_dep_g'] = WZ.dep === '' ? '' : String(WZ.dep);
  WZ['_chip_wz_hist_g'] = WZ.hist || '';
  WZ['_chip_wz_deuda_g'] = WZ.deuda || '';
  WZ['_chip_wz_impresion_g'] = WZ.impresion || '';
  _wzRender();
}

// El precio del crédito ahora se escribe en "Precio base real"; este helper lo
// copia al input oculto wz_precio (score, validación, preview y guardado lo leen).
function _wzSyncPrecioBase(v){
  var p=document.getElementById('wz_precio');
  if(p) p.value=v;
  WZ.precio=parseFloat(v)||0;
}

function _wzActualizarPrecioBaseDesdePrecio(){
  var pInp=document.getElementById('wz_precio');
  var baseInp=document.getElementById('wz_precio_base_real');
  if(!baseInp) return;
  if((!baseInp.value || parseFloat(baseInp.value||0)<=0) && pInp && parseFloat(pInp.value||0)>0){ baseInp.value=parseFloat(pInp.value).toFixed(2); }
}

// ══════════════════════════════════════════════════════════════════════
// EL DINERO DE LA SOLICITUD, SIN PREGUNTAS DE MAS
// Adam, 23-sep-2026: "se pagaron con anticipo.. como es el flow en la solicitud..
// no quiero que se equivoquen los vendedores.. deberia salir automatico sin preguntar".
// Antes el vendedor repartia el costo de la moto fila por fila y elegia cada cuenta,
// y en el paso 4 le volvian a preguntar donde entro la inicial: podia sacar del banco
// lo que ya estaba esperando en la sede como anticipo (el dinero salia dos veces) y
// podia contestar distinto las dos veces. Ahora:
//  · la sede se elige primero, sin venir puesta (salvo que solo tenga una);
//  · la inicial se pregunta UNA vez y sirve para el cobro y para la compra;
//  · lo que financia Pagasi sale SIEMPRE del anticipo de la sede, aunque quede en
//    negativo: eso es lo que Pagasi le debe a la sede (ver _mpagoPlanAuto).
// ══════════════════════════════════════════════════════════════════════

// Las sedes que puede usar quien hace la solicitud
function _wzSedesDisponibles(){
  var u = S.currentUser || {};
  var asignados = u.concesionarios || [];
  var todas = (S.concesionarios||[]).filter(function(c){ return c && !c.eliminado && c.activo!==false; });
  var disp = asignados.length
    ? todas.filter(function(c){ return asignados.indexOf(c.id) !== -1; })
    : todas; // admin total
  // Al EDITAR la sede del credito se ve aunque no sea de las suyas: si no, desaparecia
  // de la pantalla y se guardaba otra (punto 14, 22-sep-2026)
  if(window._wzEditando && WZ.concesionarioId
     && !disp.some(function(c){ return String(c.id)===String(WZ.concesionarioId); })){
    var laDelCred = (typeof _concGetById==='function') ? _concGetById(WZ.concesionarioId) : null;
    disp = disp.concat([{ id:WZ.concesionarioId, nombre:(laDelCred&&laDelCred.nombre)||('Sede '+WZ.concesionarioId), ciudad:(laDelCred&&laDelCred.ciudad)||'' }]);
  }
  return disp;
}
function _wzEsc(v){ return (typeof esc==='function') ? esc(v) : String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function _wzMoney(v){ return (typeof fmt==='function') ? fmt(v) : ('$'+(parseFloat(v)||0).toFixed(2)); }

// ¿De que concesionario sale la moto? — arriba del paso de la moto
function _wzSedeHtml(){
  var disp = _wzSedesDisponibles();
  if(!disp.length) return ''; // sin concesionarios creados, no se muestra
  if(disp.length === 1){
    // Al EDITAR no se pisa la sede que traia el credito (punto 14, 22-sep-2026)
    if(!(window._wzEditando && WZ.concesionarioId)) WZ.concesionarioId = disp[0].id;
    return '<div class="wz-card">'
      + '<div style="display:flex;justify-content:space-between;align-items:center">'
      + '<div><div class="wz-card-h" style="margin:0 0 4px"><span>Concesionario</span></div>'
      + '<div style="font-size:13.5px;font-weight:700;margin-top:3px">'+_wzEsc(disp[0].nombre)+(disp[0].ciudad?' · '+_wzEsc(disp[0].ciudad):'')+'</div></div>'
      + '<span style="background:rgba(0,184,118,.15);color:var(--green);padding:3px 10px;border-radius:10px;font-size:10px;font-weight:700">SEDE ÚNICA</span>'
      + '</div>'
      + '<input type="hidden" id="wz_concesionario_id" value="'+_wzEsc(WZ.concesionarioId)+'">'
      + '</div>';
  }
  // Varias: NO viene ninguna elegida. Antes venia la primera de la lista (o la del
  // selector de arriba) y la solicitud se guardaba en una sede que nadie eligio.
  var elegida = WZ.concesionarioId ? String(WZ.concesionarioId) : '';
  if(elegida && !disp.some(function(c){ return String(c.id)===elegida; })) elegida = '';
  WZ.concesionarioId = elegida;
  return '<div class="wz-card wz-card-accent">'
    + '<div class="wz-card-h"><span>¿De qué concesionario sale la moto? *</span></div>'
    + '<select class="fs" id="wz_concesionario_id" onchange="_wzSetSede(this.value)" style="font-size:13px;font-weight:700">'
    + '<option value=""'+(elegida?'':' selected')+'>— Elegir concesionario —</option>'
    + disp.map(function(c){
        return '<option value="'+_wzEsc(c.id)+'"'+(String(c.id)===elegida?' selected':'')+'>'+_wzEsc(c.nombre)+(c.ciudad?' · '+_wzEsc(c.ciudad):'')+'</option>';
      }).join('')
    + '</select>'
    + '<div style="font-size:11px;color:var(--ink3);margin-top:6px;line-height:1.5">De aquí sale la moto y aquí queda el crédito. Lo que financia Pagasi se descuenta del anticipo de esta sede.</div>'
    + '</div>';
}
function _wzSetSede(v){
  WZ.concesionarioId = v || '';
  WZ['wz_concesionario_id'] = WZ.concesionarioId;
  _wzMpagoSync();
}

// La tarjeta "El dinero de esta venta" (solo al crear)
function _wzDineroHtml(){
  var esVendConc = (S.currentUser&&S.currentUser.rol)==='Vendedor Concesionario';
  return '<div id="wz-dinero" class="wz-card wz-card-accent">'
    + '<div class="wz-card-h"><span>El dinero de esta venta</span></div>'
    + '<div class="fgr">'
    +   '<div class="fg"><label id="wz_ini_lbl">¿Dónde pagó el cliente la inicial? *</label>'
    +   '<select class="fs" id="wz_ini_metodo" onchange="WZ.iniMetodo=this.value;var _r=document.getElementById(\'wz-ini-extras-resumen\');if(_r)_r.innerHTML=_wzIniExtrasResumen();_wzMpagoSync()">'+_wzIniMetodoOpts()+'</select></div>'
    +   '<div class="fg"><label>Referencia / comprobante</label>'
    +   '<input class="fi" id="wz_ini_ref" placeholder="N° de referencia (opcional)" value="'+_wzEsc(WZ.iniRef||'')+'" oninput="WZ.iniRef=this.value"></div>'
    + '</div>'
    + (esVendConc ? '' : '<div id="wz-ini-extras">'+_wzIniExtrasHtml()+'</div>')
    + '<div style="font-size:11px;color:var(--ink3);margin-top:4px">'
    +   (esVendConc ? 'La inicial queda registrada cuando se apruebe la solicitud.' : 'Si la recibió el concesionario, no entra ni sale de ninguna cuenta de Pagasi. Si eliges una cuenta de Pagasi, la inicial entra a esa cuenta al guardar el crédito.')
    + '</div>'
    + '<div id="wz-mpago-wrap" style="display:none;margin-top:12px"></div>'
    + '</div>';
}

// ── La inicial pagada en varias formas (Adam, 21-oct-2026: "no puedo pagar con 2 formas de pago") ──
// La cuenta de arriba (wz_ini_metodo) se queda con lo que falta; cada forma extra lleva su cuenta y su monto.
function _wzIniExtras(){
  return (Array.isArray(WZ.iniExtras) ? WZ.iniExtras : []).map(function(x){
    return { cuenta: String((x && x.cuenta) || ''), monto: Math.round((parseFloat(x && x.monto) || 0) * 100) / 100, ref: String((x && x.ref) || '') };
  });
}
// Las partes de la inicial (la principal + las extras), o null si se pagó en una sola forma
function _wzIniPartes(ini){
  var extras = _wzIniExtras();
  if(!extras.length) return null;
  ini = Math.round((parseFloat(ini) || 0) * 100) / 100;
  var sumaExtras = Math.round(extras.reduce(function(a, x){ return a + x.monto; }, 0) * 100) / 100;
  return [{ cuenta: WZ.iniMetodo || '', monto: Math.round((ini - sumaExtras) * 100) / 100, ref: WZ.iniRef || '' }].concat(extras);
}
// Qué falta para que el reparto de la inicial cierre ('' si está bien)
function _wzIniPartesError(ini){
  var partes = _wzIniPartes(ini);
  if(!partes) return '';
  if(partes.slice(1).some(function(p){ return !p.cuenta; })) return 'Elige la cuenta de cada forma de pago de la inicial';
  if(partes.slice(1).some(function(p){ return !(p.monto > 0.005); })) return 'Pon el monto de cada forma de pago de la inicial';
  if(!(partes[0].monto > 0.005)) return 'Las otras formas de pago suman la inicial completa o más: la primera cuenta tiene que quedar con algo';
  return '';
}
function _wzIniExtrasHtml(){
  var extras = _wzIniExtras();
  var opts = function(sel){
    var cuentas = (_cuentasBanc && _cuentasBanc.length) ? _cuentasBanc : [];
    if(!cuentas.length) return '<option value="" selected>— No hay cuentas cargadas —</option>';
    return '<option value=""'+(sel ? '' : ' selected')+'>— Elegir cuenta —</option>'
      + cuentas.map(function(c){ return '<option value="'+_wzEsc(c.nombre)+'"'+(sel === c.nombre ? ' selected' : '')+'>'+_wzEsc(c.nombre)+'</option>'; }).join('');
  };
  var filas = extras.map(function(x, i){
    return '<div style="display:grid;grid-template-columns:1.2fr .8fr 1fr auto;gap:8px;align-items:end;margin-top:8px">'
      + '<div class="fg" style="margin:0"><label style="font-size:11px">Otra forma de pago</label><select class="fs" onchange="_wzIniExtraSet('+i+',\'cuenta\',this.value)">'+opts(x.cuenta)+'</select></div>'
      + '<div class="fg" style="margin:0"><label style="font-size:11px">Monto ($)</label><input class="fi" type="number" step="0.01" min="0" value="'+(x.monto > 0 ? x.monto : '')+'" placeholder="0.00" oninput="_wzIniExtraSet('+i+',\'monto\',this.value)"></div>'
      + '<div class="fg" style="margin:0"><label style="font-size:11px">Referencia</label><input class="fi" value="'+_wzEsc(x.ref)+'" placeholder="N° de referencia (opcional)" oninput="_wzIniExtraSet('+i+',\'ref\',this.value)"></div>'
      + '<button type="button" class="btn btn-g btn-sm" style="height:38px;padding:0 10px" onclick="_wzIniExtraQuitar('+i+')" title="Quitar">x</button>'
      + '</div>';
  }).join('');
  return filas
    + '<div id="wz-ini-extras-resumen" style="font-size:11.5px;margin-top:6px">'+_wzIniExtrasResumen()+'</div>'
    + '<div style="margin-top:6px"><a href="javascript:void(0)" onclick="_wzIniExtraAgregar()" style="font-size:12px;font-weight:700;color:var(--p1)">+ El cliente pagó con otra forma de pago</a></div>';
}
function _wzIniExtrasResumen(){
  var ini = _wzInicialPlan();
  var partes = _wzIniPartes(ini);
  if(!partes) return '';
  var err = _wzIniPartesError(ini);
  var txt = partes.map(function(p){ return '<b>'+_wzMoney(p.monto)+'</b> en '+(p.cuenta ? _wzEsc(p.cuenta) : '<i>(sin cuenta)</i>'); }).join(' + ');
  return '<span style="color:var(--ink3)">La inicial de '+_wzMoney(ini)+' queda así: </span>'+txt
    + (err ? '<div style="color:var(--red);font-weight:700;margin-top:3px">'+_wzEsc(err)+'</div>' : '');
}
function _wzIniExtrasPintar(){
  var box = document.getElementById('wz-ini-extras');
  if(box) box.innerHTML = _wzIniExtrasHtml();
  if(typeof _wzMpagoSync === 'function') _wzMpagoSync();
}
function _wzIniExtraAgregar(){
  WZ.iniExtras = _wzIniExtras().concat([{ cuenta:'', monto:0, ref:'' }]);
  _wzIniExtrasPintar();
}
function _wzIniExtraQuitar(i){
  var x = _wzIniExtras(); x.splice(i, 1); WZ.iniExtras = x;
  _wzIniExtrasPintar();
}
// Al escribir no se vuelve a pintar la fila (se perdería el cursor): solo el resumen y el pago de la moto
function _wzIniExtraSet(i, campo, valor){
  var x = _wzIniExtras(); if(!x[i]) return;
  x[i][campo] = campo === 'monto' ? (parseFloat(valor) || 0) : String(valor || '');
  WZ.iniExtras = x;
  var r = document.getElementById('wz-ini-extras-resumen'); if(r) r.innerHTML = _wzIniExtrasResumen();
  if(typeof _wzMpagoSync === 'function') _wzMpagoSync();
}

// Lo que cuesta la moto (precio base real) y la inicial del plan, como estan en pantalla
function _wzCostoMoto(){
  var pBaseInp = document.getElementById('wz_precio_base_real');
  var pInp = document.getElementById('wz_precio');
  if(pBaseInp && parseFloat(pBaseInp.value) > 0) return parseFloat(pBaseInp.value);
  if(pInp && parseFloat(pInp.value) > 0) return parseFloat(pInp.value);
  return parseFloat(WZ.precioBaseReal) || parseFloat(WZ.precio) || 0;
}
function _wzInicialPlan(){
  var ini = 0;
  try { var pc = getWzPlanConfig(); ini = parseFloat(pc && pc.ini) || 0; } catch(e){}
  return ini;
}
function _wzPlanPagoMoto(costo, ini){
  var cid = WZ.concesionarioId || '';
  return _mpagoPlanAuto({
    costo: costo, inicial: ini,
    cuentaInicial: WZ.iniMetodo || '',
    partesInicial: _wzIniPartes(ini),
    concesionarioId: cid,
    saldoAnticipo: (cid && typeof saldoAnticipoDe==='function') ? saldoAnticipoDe(cid) : 0,
    cuentaResto: WZ._mpagoCuentaResto || ''
  });
}
// Repartir a mano queda solo para el administrador, para los casos raros
function _wzPuedePagoManual(){ return (typeof isAdminUser==='function') && isAdminUser(); }

// Como se paga la moto, ya resuelto
function _wzPagoMotoHtml(costo, ini){
  var titulo = '<div style="display:flex;justify-content:space-between;align-items:baseline;font-size:12.5px;font-weight:800;margin-bottom:4px">'
    + '<span>Cómo se paga la moto</span><span>'+_wzMoney(costo)+'</span></div>';
  // Sin sede no se sabe si hay anticipo: no se pide ninguna cuenta todavia
  if(_wzSedesDisponibles().length && !WZ.concesionarioId){
    return titulo + '<div style="font-size:12px;color:var(--amber);font-weight:700;padding:6px 0">Elige arriba de qué concesionario sale la moto y el pago se arma solo.</div>';
  }
  var plan = _wzPlanPagoMoto(costo, ini);
  var sede = (WZ.concesionarioId && typeof _concGetById==='function') ? (_concGetById(WZ.concesionarioId)||{}) : {};
  var sedeNom = _wzEsc(sede.nombre || 'la sede');
  var html = titulo + plan.filas.map(function(f){
    var de;
    if(f.que === 'inicial'){
      de = f.cuenta
        ? (_wzIniEsConc(f.cuenta) ? 'La recibió el concesionario directamente del cliente: no sale de ninguna cuenta de Pagasi.' : 'Sale de <b>'+_wzEsc(f.cuenta)+'</b>, donde la pagó el cliente.')
        : '<span style="color:var(--amber);font-weight:700">Falta decir arriba dónde la pagó el cliente.</span>';
    } else if(f.que === 'anticipo'){
      // 11-nov-2026: si la sede comparte el saldo con otras del mismo dueño, la cuenta es la del grupo
      var grupoSaldo = (WZ.concesionarioId && typeof _concSedesDeSaldo==='function' && _concSedesDeSaldo(WZ.concesionarioId).length > 1 && typeof _concGrupoNombreDe==='function')
        ? _wzEsc(_concGrupoNombreDe(WZ.concesionarioId)) : '';
      de = 'Sale del <b>anticipo de '+sedeNom+'</b>'+(grupoSaldo ? ' (saldo compartido del grupo <b>'+grupoSaldo+'</b>)' : '')+'. '
        + (plan.quedaDebiendo
            ? 'Después de esta moto Pagasi le debe <b>'+_wzMoney(-plan.quedaAnticipo)+'</b> '+(grupoSaldo?'al grupo':'a la sede')+': se cubre con el próximo anticipo.'
            : 'Le quedan '+_wzMoney(plan.quedaAnticipo)+(grupoSaldo?' al grupo':'')+' después de esta moto.');
    } else {
      de = '<label style="font-size:11px;display:block;margin:4px 0 3px">¿De qué cuenta sale? *</label>'
        + '<select class="fs" id="wz_mpago_resto" onchange="WZ._mpagoCuentaResto=this.value;_wzMpagoSync()">'
        + _mpagoCuentasOpts(WZ._mpagoCuentaResto||'') + '</select>';
    }
    return '<div style="padding:8px 0;border-bottom:1px solid var(--rim2)">'
      + '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span style="font-weight:700">'+f.etiqueta+'</span><span style="font-weight:800">'+_wzMoney(f.monto)+'</span></div>'
      + '<div style="font-size:11.5px;color:var(--ink3);margin-top:2px;line-height:1.45">'+de+'</div>'
      + '</div>';
  }).join('');
  if(_wzPuedePagoManual()){
    html += '<div style="margin-top:8px;text-align:right"><a href="javascript:void(0)" onclick="_wzMpagoManual(true)" style="font-size:11px;color:var(--ink3)">Repartir a mano (solo administrador)</a></div>';
  }
  return html;
}

// Reparto a mano: las mismas filas de siempre, arrancando con lo que el sistema propone
function _wzMpagoManual(on){
  if(on && !_wzPuedePagoManual()) return;
  WZ._mpagoManual = !!on;
  WZ._pagosMoto = null;
  var wrap = document.getElementById('wz-mpago-wrap');
  if(wrap) wrap.innerHTML = '';
  _wzMpagoSync();
}
function _wzMpagoManualLlenar(costo, ini){
  var cont = document.getElementById('wzmpago-rows');
  if(!cont) return;
  var fuente = (Array.isArray(WZ._pagosMoto) && WZ._pagosMoto.length)
    ? WZ._pagosMoto
    : _wzPlanPagoMoto(costo, ini).filas.map(function(f){ return { cuenta:f.cuenta, monto:f.monto }; });
  if(fuente.length){
    cont.innerHTML = '';
    fuente.forEach(function(p, idx){
      cont.insertAdjacentHTML('beforeend', _mpagoFilaHtml('wzmpago', idx));
      var rows = cont.querySelectorAll('.mpago-row');
      var row = rows[rows.length-1];
      if(!row) return;
      row.setAttribute('data-touched','1');
      var c = row.querySelector('.wzmpago-cuenta'), mt = row.querySelector('.wzmpago-monto');
      if(c){
        c.value = p.cuenta || '';
        // El anticipo de una sede en cero o en negativo no esta en la lista: se agrega
        if(p.cuenta && c.value !== p.cuenta){
          var _op = document.createElement('option');
          _op.value = p.cuenta; _op.textContent = _mpagoNombreCuenta(p.cuenta);
          c.appendChild(_op); c.value = p.cuenta;
        }
      }
      if(mt) mt.value = p.monto;
    });
  }
  _mpagoSetCosto('wzmpago', costo);
}

// Pinta de nuevo el pago de la moto con lo que hay en pantalla. Lo llaman el precio,
// la inicial, el plan, la sede, la moto elegida y la cuenta de la inicial.
function _wzMpagoSync(){
  var costo = _wzCostoMoto();
  var ini = _wzInicialPlan();
  var lbl = document.getElementById('wz_ini_lbl');
  if(lbl) lbl.textContent = ini > 0.005
    ? '¿Dónde pagó el cliente la inicial de '+_wzMoney(ini)+'? *'
    : '¿Dónde pagó el cliente la inicial?';
  var wrap = document.getElementById('wz-mpago-wrap');
  if(!wrap) return;
  // La moto del inventario ya se pago al ingresarla: no se vuelve a pagar
  if(WZ.motoInvId || !(costo > 0)){ wrap.style.display = 'none'; return; }
  wrap.style.display = 'block';
  if(WZ._mpagoManual && _wzPuedePagoManual()){
    if(!document.getElementById('wzmpago-rows')){
      wrap.innerHTML = _mpagoBloqueHtml('wzmpago','Pago de la moto, repartido a mano','Estás repartiendo el pago a mano. Revisa que cada parte salga de donde salió de verdad el dinero.')
        + '<div style="margin-top:8px;text-align:right"><a href="javascript:void(0)" onclick="_wzMpagoManual(false)" style="font-size:11px;color:var(--p1);font-weight:700">Volver a automático</a></div>';
      _wzMpagoManualLlenar(costo, ini);
    } else {
      _mpagoSetCosto('wzmpago', costo);
    }
    return;
  }
  wrap.innerHTML = _wzPagoMotoHtml(costo, ini);
}

// Paso 4: lo que ya quedo decidido, para leerlo antes de guardar. No se pregunta nada.
function _wzResumenDineroHTML(r){
  var filas = [];
  var sede = (WZ.concesionarioId && typeof _concGetById==='function') ? _concGetById(WZ.concesionarioId) : null;
  if(_wzSedesDisponibles().length || WZ.concesionarioId){
    filas.push(['Concesionario', sede ? _wzEsc(sede.nombre)
      : (WZ.concesionarioId ? _wzEsc(WZ.concesionarioId) : '<span style="color:var(--red)">sin elegir — vuelve al paso 3</span>')]);
  }
  if(!window._wzEditando){
    var esVendConc = (S.currentUser&&S.currentUser.rol)==='Vendedor Concesionario';
    var ini = parseFloat(r && r.ini) || 0;
    if(ini > 0.005){
      filas.push(['Inicial '+_wzMoney(ini), esVendConc ? 'se registra al aprobar la solicitud'
        : (_wzIniPartes(ini) ? _wzIniPartes(ini).map(function(p){ return _wzMoney(p.monto)+' en <b>'+_wzEsc(p.cuenta)+'</b>'+(p.ref ? ' · ref. '+_wzEsc(p.ref) : ''); }).join(' + ')
        : _wzIniEsConc(WZ.iniMetodo) ? 'la recibió <b>el concesionario</b>, directo del cliente'+(WZ.iniRef ? ' · ref. '+_wzEsc(WZ.iniRef) : '')
        : WZ.iniMetodo ? 'entra a <b>'+_wzEsc(WZ.iniMetodo)+'</b>'+(WZ.iniRef ? ' · ref. '+_wzEsc(WZ.iniRef) : '')
                        : '<span style="color:var(--red)">falta la cuenta — vuelve al paso 3</span>')]);
    }
    if(Array.isArray(WZ._pagosMoto) && WZ._pagosMoto.length){
      filas.push(['Pago de la moto', WZ._pagosMoto.map(function(p){
        return _wzMoney(p.monto)+' de '+_wzEsc((typeof _mpagoNombreCuenta==='function') ? _mpagoNombreCuenta(p.cuenta) : p.cuenta);
      }).join(' + ')]);
    } else if(WZ.motoInvId){
      filas.push(['Pago de la moto', 'ya estaba pagada: es del inventario']);
    }
  }
  if(!filas.length) return '';
  return '<div class="wz-card">'
    + '<div class="wz-card-h"><span>'+(window._wzEditando ? 'Sede' : 'El dinero de esta venta')+'</span></div>'
    + filas.map(function(f){ return '<div class="wz-row"><span style="flex-shrink:0">'+f[0]+'</span><span>'+f[1]+'</span></div>'; }).join('')
    + '<div style="font-size:11px;color:var(--ink3);margin-top:8px">Para cambiar algo, vuelve al paso 3 con “← Atrás”.</div>'
    + '</div>';
}

// ── Selección de moto del inventario ──
function _wzPickMotoInv(sel){
  var wrap = document.getElementById('wz-mpago-wrap');
  var _veniaDeInv = WZ.motoInvId;
  if(!sel.value){
    // "— Ninguna —": se suelta la moto y TAMBIEN su modelo y sus datos, si no el wizard
    // creaba una moto nueva con el modelo y el VIN de la que se acaba de soltar
    // (revisado el 22-sep-2026).
    WZ.precio=0; WZ.motoInvId=null;
    if(_veniaDeInv){ WZ.motoModelo=''; _wzLimpiarDatosMoto(); }
    if(wrap) wrap.style.display='none';
    if(typeof _wzMpagoSync==='function') _wzMpagoSync();
    _wzPlacaDos();
    _wzScore(); return;
  }
  // Cambiar de una moto a otra tampoco puede arrastrar VIN, placa ni seriales
  if(_veniaDeInv && String(_veniaDeInv) !== String(sel.value)) _wzLimpiarDatosMoto();
  // (30-nov-2026) La placa que ya está en la casilla no se pisa con la de la ficha de la moto cuando la moto es
  // la MISMA que ya estaba elegida. Esta función corre sola cada vez que se pinta el paso 3 (al abrir «Editar
  // solicitud» y al volver del paso 4), y antes dejaba la placa de la ficha de la moto encima de la que la
  // persona acababa de corregir: el crédito regresaba a la placa vieja sin que nadie lo decidiera. Con la casilla
  // vacía, u otra moto, se sigue trayendo la de la ficha.
  var _mismaMoto = !!_veniaDeInv && String(_veniaDeInv) === String(sel.value);
  var _elPlacaWz = document.getElementById('wz_placa');
  var _placaPuesta = _mismaMoto ? String((_elPlacaWz ? _elPlacaWz.value : (WZ.wz_placa || WZ.placa)) || '').trim() : '';
  if(!placaClave(_placaPuesta)) _placaPuesta = '';   // «—», «N/A»… cuentan como casilla vacía
  // Con la casilla vacía se trae la placa de la ficha de la moto... salvo que se esté editando un crédito y esta
  // sea la moto que ese crédito ya tenía: ahí va primero la placa del CRÉDITO. Si no, bastaba vaciar la casilla y
  // volver del paso 4, o escoger otra moto (o «Ninguna») y regresar a la suya, para que entrara la de la ficha de
  // la moto y, al guardar, el crédito cambiara de placa sin que nadie escogiera (revisión del 30-nov-2026).
  var _credEdPlaca = window._wzEditando ? (S.creds||[]).find(function(x){ return x && x.id===window._wzEditando; }) : null;
  var _placaDelCred = (_credEdPlaca && _credEdPlaca.motoId != null && String(_credEdPlaca.motoId) === String(sel.value) && placaClave(_credEdPlaca.placa)) ? String(_credEdPlaca.placa).trim() : '';
  var opt = sel.options[sel.selectedIndex];
  var precio = parseFloat(opt.getAttribute('data-precio')||0);
  var moto = S.motos.find(function(m){ return String(m.id)===String(sel.value); });
  var catSel = document.getElementById('wz_moto_cat');
  if(catSel) catSel.value = '';
  var pInp = document.getElementById('wz_precio');
  if(pInp){ pInp.value = precio; }
  WZ.precio = precio;
  _wzActualizarPrecioBaseDesdePrecio();
  WZ.motoInvId = sel.value;
  WZ.motoModelo = moto ? moto.modelo : opt.text.split(' —')[0].trim();
  // La moto del inventario ya esta en una sede: si no se eligio ninguna, se propone esa
  if(moto && moto.concesionarioId && !WZ.concesionarioId && !window._wzEditando
     && _wzSedesDisponibles().some(function(c){ return String(c.id)===String(moto.concesionarioId); })){
    WZ.concesionarioId = moto.concesionarioId; WZ['wz_concesionario_id'] = moto.concesionarioId;
    var _scInv = document.getElementById('wz_concesionario_id'); if(_scInv) _scInv.value = moto.concesionarioId;
  }
  // Precargar campos de la moto en WZ para que _wzFg los muestre
  // La placa: lo que ya está en la casilla; si está vacía, la del crédito que se edita (si esta es su moto); si no, la de la ficha
  var _placaTrae = _placaPuesta || _placaDelCred || (moto ? (moto.placa || '') : '');
  if(moto){
    WZ.wz_marca        = moto.marca        || '';
    WZ.wz_color        = moto.color        || '';
    WZ.wz_vin          = moto.vin          || '';
    WZ.wz_placa        = _placaTrae;
    WZ.wz_anio         = moto.anio         || '';
    WZ.wz_serial_motor = moto.serialMotor  || '';
    WZ.wz_serial_chasis= moto.serialChasis || '';
    WZ.wz_gps_num      = moto.gpsNum       || '';
    // También en las claves cortas que usa _wzValidar paso 3
    WZ.marca        = moto.marca        || '';
    WZ.color        = moto.color        || '';
    WZ.vin          = moto.vin          || '';
    WZ.placa        = _placaTrae;
    WZ.anio         = moto.anio         || '';
    WZ.serialMotor  = moto.serialMotor  || '';
    WZ.serialChasis = moto.serialChasis || '';
    WZ.gpsNum       = moto.gpsNum       || '';
  }
  // Rellenar los inputs visibles si ya están en el DOM
  function _setInp(id, val){ var el=document.getElementById(id); if(el && val) el.value=val; }
  if(moto){
    _setInp('wz_marca',         moto.marca);
    _setInp('wz_color',         moto.color);
    _setInp('wz_vin',           moto.vin);
    _wzPlacaDos();   // si el crédito y la ficha de esta moto ya tenían dos placas distintas, se muestran las dos
    if(!_placaPuesta) _setInp('wz_placa', _placaTrae);
    if(typeof placaSync==='function') placaSync('wz_placa', true);   // la lista sigue a la placa que quedó en la casilla (o vuelve a Nacional si no hay)
    _setInp('wz_anio',          moto.anio);
    _setInp('wz_serial_motor',  moto.serialMotor);
    _setInp('wz_serial_chasis', moto.serialChasis);
    _setInp('wz_gps_num',       moto.gpsNum);
  }
  // Inventario existente: NO mostrar bloque de pago (la moto ya fue pagada al ingresarla)
  if(wrap) wrap.style.display='none';
  _wzMpagoSync();
  _wzActualizarFinPreview(precio);
  _wzScore();
}

// Al EDITAR un crédito cuya placa y la de la ficha de su moto ya estaban distintas, debajo de la casilla salen
// las dos para escoger (logic/motos.js, «una sola placa»). Solo con la moto que el crédito ya tenía guardada.
function _wzPlacaDos(){
  if(typeof placaDosFijar!=='function') return;
  var d = null, ed = window._wzEditando;
  if(ed && WZ && WZ.motoInvId != null && String(WZ.motoInvId) !== ''){
    var c = (S.creds||[]).find(function(x){ return x && x.id===ed; });
    var m = (S.motos||[]).find(function(x){ return x && !x.eliminado && String(x.id)===String(WZ.motoInvId); });
    if(c && m && String(c.motoId)===String(m.id)) d = placaDosDe(c, m);
  }
  placaDosFijar('wz_placa', d);
  placaDosPintar('wz_placa');
}

// ── Vendedor de la solicitud (para atribuir la comisión de venta) ──
// Lista los usuarios no suspendidos; por defecto marca al usuario actual.
function _wzVendedorOpts(){
  var lista = (typeof _usersCache!=='undefined' && Array.isArray(_usersCache)) ? _usersCache.slice() : [];
  // Garantizar que el usuario CONECTADO siempre aparezca como vendedor, aunque
  // _usersCache no haya cargado (un empleado que va directo a Nueva Solicitud sin
  // pasar por el módulo Usuarios tenía el cache vacío y no veía su propio nombre).
  var cu = S.currentUser;
  if(cu && cu.uid && !lista.some(function(u){ return u && String(u.uid)===String(cu.uid); })){
    lista.push({ uid:cu.uid, nombre:cu.nombre, email:cu.email, rol:cu.rol });
  }
  // Al EDITAR un crédito que no trae identificador de vendedor (los viejos) no se marca a quien
  // edita: antes, con solo abrir y guardar, la venta —y su comisión— pasaba a nombre del que la
  // estaba corrigiendo (17-nov-2026).
  var sel = WZ.vendedorUid || (window._wzEditando ? '' : (cu && cu.uid)) || '';
  var esc = function(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'); };
  var opts = '<option value="">— Seleccionar vendedor —</option>';
  lista.filter(function(u){ return u && !u.suspendido; })
    .sort(function(a,b){ return String(a.nombre||a.email||'').localeCompare(String(b.nombre||b.email||'')); })
    .forEach(function(u){
      var nm = u.nombre || u.email || 'Usuario';
      opts += '<option value="'+esc(u.uid)+'" data-nombre="'+esc(nm)+'"'+(String(u.uid)===String(sel)?' selected':'')+'>'+esc(nm)+((u.cargo||u.rol)?' · '+esc(u.cargo||u.rol):'')+'</option>';
    });
  return opts;
}
// Deja la moto del crédito en la misma sede que el crédito. Solo la moto de ESE
// crédito: una moto sin crédito (inventario) no se toca, y si la moto ya está donde
// debe, no se escribe nada.
function _wzMoverMotoConElCredito(cred){
  try{
    if(!cred || !cred.concesionarioId || cred.motoId==null) return false;
    var m = (S.motos||[]).find(function(x){ return x && String(x.id)===String(cred.motoId); });
    if(!m || m.eliminado) return false;
    if(String(m.concesionarioId||'') === String(cred.concesionarioId)) return false;
    var antes = m.concesionarioId || '';
    m.concesionarioId = cred.concesionarioId;
    if(DB && DB.updateMoto) DB.updateMoto(m.id, { concesionarioId: cred.concesionarioId });
    else if(DB && DB.saveMoto) DB.saveMoto(m);
    if(typeof logActividad==='function')
      logActividad('moto_sigue_al_credito','motos',String(m.id),{credito:cred.id, antes:antes, ahora:cred.concesionarioId});
    return true;
  }catch(e){ console.warn('mover moto con su crédito:', e); return false; }
}

function _wzSetVendedor(selEl){
  var opt = selEl.options[selEl.selectedIndex];
  WZ.vendedorUid = selEl.value || '';
  var nm = (opt && opt.getAttribute('data-nombre')) || '';
  // "Usuario" es el relleno del desplegable cuando la ficha todavia no trajo el nombre.
  // Guardarlo como vendedor dejaba la venta a nombre de nadie (23-sep-2026).
  if(nm === 'Usuario') nm = '';
  if(!nm && S.currentUser && String(S.currentUser.uid)===String(WZ.vendedorUid))
    nm = S.currentUser.nombre || S.currentUser.email || '';
  WZ.vendedorNombre = nm;
  WZ['wz_vendedor'] = WZ.vendedorUid;
  var av = document.getElementById('wz_vendedor_aviso');
  if(av) av.innerHTML = _wzAvisoComision();
}

// Un crédito puede quedar perfectamente atribuido y no generar ni un dólar de comisión:
// basta con que esa persona no la tenga activada en su ficha. Eso no se veía por ningún
// lado — se descubría al final de la quincena, cuando el vendedor preguntaba. Ahora se
// dice aquí, con el crédito todavía abierto (23-sep-2026).
function _wzAvisoComision(){
  try{
    var uid = WZ.vendedorUid || (S.currentUser && S.currentUser.uid) || '';
    if(!uid) return '';
    var u = null;
    if(typeof _usersCache!=='undefined' && Array.isArray(_usersCache))
      u = _usersCache.find(function(x){ return x && String(x.uid)===String(uid); });
    if(!u && S.currentUser && String(S.currentUser.uid)===String(uid)) u = S.currentUser;
    if(!u) return '';
    if(u.comisiones && u.comisiones.activo) return '';
    var quien = u.nombre || u.email || 'Esta persona';
    return '<div style="font-size:11px;color:var(--amber);margin-top:5px;line-height:1.45">'
      + quien + ' no tiene comisión configurada: el crédito queda a su nombre, pero no va a generar comisión. '
      + 'Se activa en Usuarios → Comisiones.</div>';
  }catch(e){ return ''; }
}

// Carga bajo demanda la lista completa de vendedores si el cache está vacío
// (empleados que no abren el módulo Usuarios). Con las reglas nuevas, cualquier
// staff puede leer /usuarios, así que también funciona para no-admins. Al terminar
// re-dibuja el selector conservando la selección actual.
function _wzEnsureVendedores(){
  if(typeof _usersCache!=='undefined' && Array.isArray(_usersCache) && _usersCache.length>0) return;
  if(typeof DB==='undefined' || !DB.getUsuarios) return;
  DB.getUsuarios().then(function(lista){
    if(Array.isArray(lista) && lista.length){ _usersCache = lista; }
    var _vs = document.getElementById('wz_vendedor');
    if(!_vs) return;
    var keep = WZ.vendedorUid || _vs.value || (window._wzEditando ? '' : (S.currentUser && S.currentUser.uid)) || '';
    _vs.innerHTML = _wzVendedorOpts();
    if(keep){ _vs.value = keep; _wzSetVendedor(_vs); }
  }).catch(function(){});
}

// ── Selección de moto del catálogo ──
// Borra los datos propios de una moto concreta (los que no se pueden heredar)
function _wzLimpiarDatosMoto(){
  ['vin','placa','color','anio','marca','serialMotor','serialChasis','gpsNum'].forEach(function(k){ WZ[k]=''; });
  [['wz_vin','vin'],['wz_placa','placa'],['wz_color','color'],['wz_anio','anio'],['wz_marca','marca'],
   ['wz_serial_motor','serialMotor'],['wz_serial_chasis','serialChasis'],['wz_gps_num','gpsNum']].forEach(function(par){
    WZ[par[0]] = '';
    var el = document.getElementById(par[0]);
    if(el) el.value = '';
  });
  if(typeof placaSync==='function') placaSync('wz_placa', true);   // sin placa: la lista vuelve a Territorio Nacional y la ayuda se pone al día
}

// 15-oct-2026, Adam: "por concesionario, no por marca". El selector muestra el catalogo de
// la web (el que mantiene Liz en Catalogo web) agrupado por concesionario, con el precio de
// CADA concesionario; debajo, lo de Plan & Precios que no este en la web. Al elegir, el
// precio y el concesionario se llenan solos (el precio solo si la casilla esta vacia).
function _wzCatOptions(){
  // El vendedor de concesionario no escribe en el catalogo (Reglas, 15-oct-2026)
  var E = _wzEsc, html = isVendedorConcesionarioRole() ? '' : '<option value="__wz_new_cat__">＋ Agregar nueva moto al catálogo...</option>';
  var D = (typeof PagasiCatalog !== 'undefined') ? PagasiCatalog : null;
  var web = D ? (D.motos || []).concat(D.proximos || []) : [], vistos = {};
  if(D && D.origen === 'base' && !window._wzCatPedido && typeof D.cargar === 'function'){
    window._wzCatPedido = true;
    try{ D.cargar().then(function(){ var sel = document.getElementById('wz_moto_cat'); if(sel && D.origen !== 'base'){ var v = sel.value; sel.innerHTML = _wzCatOptions(); sel.value = v; } }); }catch(e){}
  }
  if(web.length){
    var grupos = {}, orden = [];
    web.slice().sort(function(a, b){ return String(a.sedeName||'').localeCompare(String(b.sedeName||''), 'es') || String(a.name||a.modelo||'').localeCompare(String(b.name||b.modelo||''), 'es', { numeric:true }); })
      .forEach(function(m){ var g = m.sedeName || 'Sin concesionario'; if(!grupos[g]){ grupos[g] = []; orden.push(g); } grupos[g].push(m); vistos[String(m.modelo||'').toUpperCase()] = 1; });
    orden.forEach(function(g){
      html += '<optgroup label="' + E(g) + '">' + grupos[g].map(function(m){
        var precio = (+m.precio > 0) ? +m.precio : 0;
        return '<option value="web-' + m.id + '" data-modelo="' + E(m.modelo) + '" data-precio="' + (precio || '') + '" data-conc="' + E(m.concesionarioId || '') + '">' + E(m.name || m.modelo) + (precio ? ' — $' + precio.toLocaleString('en-US') : ' — precio por confirmar') + '</option>';
      }).join('') + '</optgroup>';
    });
  }
  var otros = (CATALOGO||[]).filter(function(c){ return c && c.modelo && !vistos[String(c.modelo).toUpperCase()]; }).sort(function(a, b){ return String(a.modelo||'').localeCompare(String(b.modelo||''), 'es', { numeric:true, sensitivity:'base' }); });
  if(otros.length){
    // Valor unico por opcion (punto 4, 18-sep): nunca el precio.
    html += '<optgroup label="' + (web.length ? 'Otros modelos (Plan & Precios, sin concesionario)' : 'Modelos') + '">' + otros.map(function(c, i){
      var modelo = c.modelo || ('Modelo ' + (c.id || '?'));
      return '<option value="cat-' + i + '" data-modelo="' + E(modelo) + '">' + E(modelo) + (c.sede ? ' · ' + E(c.sede) : '') + '</option>';
    }).join('') + '</optgroup>';
  }
  return html;
}
function _wzPickMotoCat(sel){
  var wrap = document.getElementById('wz-mpago-wrap');
  var newCatDiv = document.getElementById('wz_new_cat_div');
  if(!sel.value){
    if(wrap) wrap.style.display='none';
    if(newCatDiv) newCatDiv.style.display='none';
    return;
  }
  if(sel.value === '__wz_new_cat__'){
    if(newCatDiv) newCatDiv.style.display='block';
    if(wrap) wrap.style.display='none';
    // soltar tambien la moto del inventario que estuviera elegida (revisado el 22-sep)
    var _invSelN = document.getElementById('wz_moto_inv');
    if(_invSelN) _invSelN.value = '';
    var _teniaInv = WZ.motoInvId;
    WZ.motoInvId = null;
    WZ.motoModelo = '';
    // solo se borran los datos si venian de la moto del inventario: lo que el empleado
    // escribio a mano (VIN, seriales) se respeta (revisado el 22-sep-2026)
    if(_teniaInv) _wzLimpiarDatosMoto();
    if(typeof _wzMpagoSync==='function') _wzMpagoSync();
    return;
  }
  if(newCatDiv) newCatDiv.style.display='none';
  var opt = sel.options[sel.selectedIndex];
  var invSel = document.getElementById('wz_moto_inv');
  if(invSel) invSel.value = '';
  // VIN, seriales, placa, color y GPS son de CADA moto: si venian de una del inventario
  // no pueden quedarse pegados al modelo nuevo del catalogo (revisado el 22-sep-2026).
  if(WZ.motoInvId) _wzLimpiarDatosMoto();
  WZ.motoInvId = null;
  WZ.motoModelo = opt.getAttribute('data-modelo')||opt.text.split(' —')[0].trim();
  // El concesionario y el precio de ESA fila del catalogo (15-oct-2026, "por concesionario")
  var _cw = opt.getAttribute('data-conc') || '', _pw = parseFloat(opt.getAttribute('data-precio') || '') || 0;
  if(_cw && !window._wzEditando && _wzSedesDisponibles().some(function(c){ return String(c.id) === _cw; }) && String(WZ.concesionarioId || '') !== _cw){
    var _sc = document.getElementById('wz_concesionario_id'); if(_sc) _sc.value = _cw;
    if(typeof _wzSetSede === 'function') _wzSetSede(_cw); else { WZ.concesionarioId = _cw; WZ['wz_concesionario_id'] = _cw; }
  }
  var _pb = document.getElementById('wz_precio_base_real');
  if(_pw > 0 && _pb && !(parseFloat(_pb.value) > 0)){
    _pb.value = _pw; _wzSyncPrecioBase(_pw);
    _wzActualizarFinPreview(_pw);
    if(typeof _wzCuotaSug === 'function') _wzCuotaSug();
  }
  // ── Autocompletar los datos de la moto que SÍ vienen del catálogo ──
  // El catálogo trae 'modelo', 'sede' y opcionalmente 'marca'. VIN, color, placa
  // y seriales son únicos de cada moto física y no se pueden autollenar.
  try{
    var _catIt = (typeof CATALOGO!=='undefined'?CATALOGO:[]).find(function(x){ return x && String(x.modelo)===String(WZ.motoModelo); });
    // Marca: solo si el empleado no la escribió ya (no pisamos ediciones manuales)
    var _mk = document.getElementById('wz_marca');
    if(_mk && !(_mk.value||'').trim()){
      var _marca = (_catIt && _catIt.marca) ? _catIt.marca : WZ.motoModelo;
      _mk.value = _marca; WZ['wz_marca'] = _marca;
    }
    // Concesionario: si la moto del catálogo tiene sede y aún no se eligió una, la sugiere
    if(_catIt && _catIt.sede && (WZ.concesionarioId===undefined || WZ.concesionarioId===null || WZ.concesionarioId==='')){
      var _cc = (S.concesionarios||[]).find(function(c){ return c && !c.eliminado && String(c.nombre)===String(_catIt.sede); });
      // ...y solo si es una de las que puede usar: si no, el desplegable quedaba en
      // blanco y el credito se iba a una sede ajena sin que se viera (23-sep-2026)
      if(_cc && _wzSedesDisponibles().some(function(c){ return String(c.id)===String(_cc.id); })){ WZ.concesionarioId = _cc.id; WZ['wz_concesionario_id']=_cc.id; var _sc=document.getElementById('wz_concesionario_id'); if(_sc) _sc.value=_cc.id; }
    }
  }catch(e){}
  // El precio NO se toma del catálogo (los precios cambian a cada rato):
  // el empleado escribe el precio manualmente y la calculadora en línea sugiere las cuotas.
  if(typeof _wzMpagoSync==='function') _wzMpagoSync();
  if(typeof _wzCuotaSug==='function') _wzCuotaSug();
  _wzScore();
}

// Sincroniza el precio del campo nueva-cat-wizard con los campos del wizard
function _wzCatPrecioSync(){
  var catPrecio = parseFloat((document.getElementById('wz_cat_precio')||{}).value)||0;
  var catModelo = ((document.getElementById('wz_cat_modelo')||{}).value||'').trim();
  var pInp = document.getElementById('wz_precio');
  if(pInp && catPrecio){ pInp.value = catPrecio; }
  WZ.precio = catPrecio;
  WZ.motoModelo = catModelo;
  WZ.motoInvId = null;
  // El pago de la moto se arma igual que al elegir del catálogo
  if(catPrecio > 0) _wzActualizarPrecioBaseDesdePrecio();
  _wzMpagoSync();
  if(catPrecio){ _wzActualizarFinPreview(catPrecio); _wzScore(); }
}

// ── Preview financiero ──
function _wzActualizarFinPreview(precio){
  precio = parseFloat(precio)||0;
  var prev = document.getElementById('wz-fin-preview');
  var cells = document.getElementById('wz-fin-cells');
  if(!cells||!prev) return;
  if(!precio){ prev.style.display='none'; return; }
  _wzActualizarPrecioBaseDesdePrecio();
  var planCfg=getWzPlanConfig();
  prev.style.display = 'block';
  var titleEl=prev.querySelector('div');
  if(titleEl) titleEl.textContent=planCfg.mode==='custom' ? 'Plan de crédito personalizado' : 'Plan de crédito automático';
  var inicialLabel=planCfg.mode==='custom' ? 'Inicial real' : ('Inicial ('+((planCfg.inicialPct||0)*100).toFixed(0)+'%)');
  cells.innerHTML = [
    ['Modo',planCfg.mode==='custom'?'Personalizado':'Principal'],
    ['Precio catálogo','$'+precio.toFixed(2)],
    ['Precio base real','$'+(parseFloat(planCfg.precioBaseReal)||0).toFixed(2)],
    [inicialLabel,'$'+(parseFloat(planCfg.ini)||0).toFixed(2)],
    ['Monto a financiar','$'+(parseFloat(planCfg.fin)||0).toFixed(2)],
    ['Cuota quincenal','$'+(parseFloat(planCfg.cuotaQ)||0).toFixed(2)],
    ['Plazo',(planCfg.plazo||0)+' meses'],
    ['Total a pagar','$'+(parseFloat(planCfg.totalPagado)||0).toFixed(2)],
  ].map(function(pair){
    return '<div style="background:var(--surf);border-radius:10px;padding:10px 12px;border:1px solid var(--rim)">'
      +'<div style="font-size:9.5px;text-transform:uppercase;letter-spacing:.5px;color:var(--ink3);font-weight:700;margin-bottom:3px">'+pair[0]+'</div>'
      +'<div style="font-size:16px;font-weight:900;letter-spacing:-.5px;color:var(--p1)">'+pair[1]+'</div></div>';
  }).join('');
  WZ.planMode=planCfg.mode;
  WZ.precioBaseReal=planCfg.precioBaseReal;
  WZ.cuota = planCfg.cuotaQ;
  WZ.ini = planCfg.ini;
  WZ.monto = planCfg.fin;
  WZ.plazo = planCfg.plazo;
}

// ── Calculadora integrada del paso 3 ──
// 14-oct-2026, Adam: la cuota sale FIJA de la formula del catalogo (la misma de pagasi.io y
// de la calculadora de los vendedores: tasa del catalogo, plazos 6/9/12, inicial desde 40%,
// redondeo hacia arriba) "y que se pueda editar en tal caso". En un credito nuevo la
// calculadora llena sola la inicial, la cuota y el plazo; si alguien escribe otra cuota, se
// respeta, queda marcada y se ve en Aprobaciones y en el detalle. Al EDITAR un credito viejo
// no se llena nada solo: su cuota es la que firmo el cliente.
function _wzCondCatalogo(){
  if(!window._wzCondPedida && typeof PagasiCatalog !== 'undefined' && PagasiCatalog.cargar){
    window._wzCondPedida = true;
    try{ PagasiCatalog.cargar().then(function(){ if(document.getElementById('wz_cuota_sug')) _wzCuotaSug(); }); }catch(e){}
  }
  return planCatCond();
}
function _wzCuotaSug(){
  var box=document.getElementById('wz_cuota_sug'); if(!box) return;
  var base=parseFloat(((document.getElementById('wz_precio_base_real')||{}).value))||0;
  if(!(base>0)) base=parseFloat(((document.getElementById('wz_precio')||{}).value))||0;
  if(!(base>0)){ box.style.display='none'; box.innerHTML=''; return; }
  var cond=_wzCondCatalogo();
  var editando=!!window._wzEditando;
  var iniEl=document.getElementById('wz_ini_real'), cuotaEl=document.getElementById('wz_cuota_q_custom'), plazoEl=document.getElementById('wz_plazo_custom');
  var iniTyped=parseFloat((iniEl||{}).value)||0;
  // % de inicial elegido con los chips ('manual' = la que se escribio en "Inicial real")
  var minPct=cond.inicialMin/100;
  var pctSel=(WZ._calcPct!=null) ? WZ._calcPct : minPct;
  var esManual=(pctSel==='manual');
  if(esManual && !(iniTyped>0)){ esManual=false; pctSel=minPct; }
  // Plazo: el chip, si no el campo, si no el mas largo del catalogo
  var plazoField=parseInt((plazoEl||{}).value,10)||0;
  var plazo=(WZ._calcPlazo!=null) ? WZ._calcPlazo : (plazoField>0 ? plazoField : cond.plazos[cond.plazos.length-1]);
  var f=planCatalogo(base, esManual ? iniTyped : base*pctSel, plazo, cond);
  if(!f){ box.style.display='none'; return; }
  var iniUsada=esManual ? iniTyped : f.ini;
  // Credito nuevo: se llena solo. Si la cuota que habia (de un borrador) no es la de la
  // formula, se toma como escrita a mano y no se pisa.
  if(!editando){
    var cuotaHay=parseFloat((cuotaEl||{}).value)||0;
    if(WZ._cuotaAuto==null && cuotaHay>0 && Math.abs(cuotaHay-f.cuotaQ)>=1) WZ._cuotaManual=true;
    if(iniEl && !esManual) iniEl.value=f.ini;
    if(plazoEl) plazoEl.value=f.plazo;
    if(cuotaEl && !WZ._cuotaManual){ cuotaEl.value=f.cuotaQ; }
    WZ._cuotaAuto=f.cuotaQ;
    _wzActualizarFinPreview(((document.getElementById('wz_precio')||{}).value)||WZ.precio||0);
    if(typeof _wzMpagoSync==='function') _wzMpagoSync();
  }
  var cuotaFinal=parseFloat((cuotaEl||{}).value)||0;
  var editada=!editando && WZ._cuotaManual && cuotaFinal>0 && Math.abs(cuotaFinal-f.cuotaQ)>=1;
  var bajoMin=iniUsada < Math.ceil(base*minPct) - 0.005;
  var M=function(n){ return '$'+Math.round(n).toLocaleString('en-US'); };
  var cell=function(l,v,sub){ return '<div style="background:var(--surf);border:1px solid var(--rim);border-radius:10px;padding:9px 11px">'
    +'<div style="font-size:9px;text-transform:uppercase;letter-spacing:.5px;color:var(--ink3);font-weight:700;margin-bottom:2px">'+l+'</div>'
    +'<div style="font-size:15px;font-weight:900;letter-spacing:-.4px;color:var(--p1)">'+v+'</div>'
    +(sub?'<div style="font-size:9.5px;color:var(--ink3);margin-top:1px">'+sub+'</div>':'')+'</div>'; };
  var pcts=[minPct]; [0.35,0.40,0.45,0.50,0.55,0.60,0.70].forEach(function(p){ if(p>minPct+0.001) pcts.push(p); });   // 6-nov-2026: con la mínima en 30% salen 35 y 40 también
  var pctChip=function(p){ var on=!esManual && Math.abs(pctSel-p)<0.001;
    return '<button type="button" class="btn btn-xs '+(on?'btn-p':'btn-g')+'" onclick="_wzCalcPct('+p+')" style="font-size:10px;padding:3px 9px">'+Math.round(p*100)+'%</button>'; };
  var plazoChip=function(m){ var on=(f.plazo===m);
    return '<button type="button" class="btn btn-xs '+(on?'btn-p':'btn-g')+'" onclick="_wzCalcPlazo('+m+')" style="font-size:10px;padding:3px 9px">'+m+' m</button>'; };
  box.style.display='block';
  box.innerHTML='<div style="background:var(--gs);border:1px solid var(--rim2);border-radius:10px;padding:12px">'
    +'<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px"><div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:var(--p1)">🧮 Plan del catálogo</div>'
    +'<div style="font-size:10px;color:var(--ink3)">Tasa '+cond.apy+'% · inicial desde '+cond.inicialMin+'%</div></div>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:6px">'
      +'<span style="font-size:10px;font-weight:800;color:var(--ink3);text-transform:uppercase;letter-spacing:.5px">Inicial:</span>'
      +pcts.map(pctChip).join('')
      +(esManual?'<button type="button" class="btn btn-xs btn-p" onclick="_wzCalcPct(\'manual\')" style="font-size:10px;padding:3px 9px">Escrita $'+Math.round(iniTyped)+'</button>':'')
    +'</div>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">'
      +'<span style="font-size:10px;font-weight:800;color:var(--ink3);text-transform:uppercase;letter-spacing:.5px">Plazo:</span>'
      +cond.plazos.map(plazoChip).join('')
    +'</div>'
    +'<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">'
    +cell('Inicial'+(esManual?' (escrita)':' ('+Math.round(f.pct*100)+'%)'), M(iniUsada), 'paga al firmar')
    +cell('A financiar', M(Math.max(0,base-iniUsada)))
    +cell('Cuota quincenal', M(f.cuotaQ), f.totalCuotas+' cuotas')
    +cell('Total en cuotas', M(f.totalEnCuotas))
    +'</div>'
    +(bajoMin?'<div style="margin-top:8px;font-size:11.5px;color:var(--amber);font-weight:700">La inicial está por debajo del '+cond.inicialMin+'% ('+M(Math.ceil(base*minPct))+').</div>':'')
    +(editada
      ? '<div style="margin-top:10px;padding:9px 11px;border-radius:9px;background:var(--ambers);border:1px solid rgba(245,166,35,.35);font-size:12px;color:var(--ink)">'
        +'<b>Cuota escrita a mano: $'+cuotaFinal+'.</b> La fórmula da '+M(f.cuotaQ)+'. Así se guarda y queda marcada en el crédito. '
        +'<a href="javascript:void(0)" onclick="_wzCuotaVolver()" style="font-weight:800;color:var(--p1)">Volver a la fórmula</a></div>'
      : (editando
          ? '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center">'
            +'<button type="button" class="btn btn-p btn-sm" onclick="_wzAplicarCalc('+iniUsada+','+f.cuotaQ+','+f.plazo+')">✓ Aplicar este plan</button>'
            +'<span style="font-size:10.5px;color:var(--ink3)">Al editar no se cambia nada solo: la cuota guardada es la que firmó el cliente.</span></div>'
          : '<div style="margin-top:8px;font-size:10.5px;color:var(--ink3)">La inicial, la cuota y el plazo de arriba se llenan solos con este plan. Si hace falta otra cuota, escríbela: queda marcada.</div>'))
    +'</div>';
}
function _wzCalcPct(p){ WZ._calcPct=p; _wzCuotaSug(); _wzScore(); }
function _wzCalcPlazo(m){ WZ._calcPlazo=m; _wzCuotaSug(); _wzScore(); }
// Alguien escribio en "Cuota quincenal": desde ahi la calculadora no la pisa
function _wzCuotaTocada(v){
  if(window._wzEditando) return;
  var n=parseFloat(v)||0;
  WZ._cuotaManual = n>0 && (WZ._cuotaAuto==null || Math.abs(n-WZ._cuotaAuto)>=0.005);
  _wzCuotaSug();
}
function _wzCuotaVolver(){ WZ._cuotaManual=false; _wzCuotaSug(); _wzScore(); }
function _wzAplicarCalc(ini,cuota,plazo){
  var a=document.getElementById('wz_ini_real'); if(a) a.value=Math.round(parseFloat(ini)||0);
  var b=document.getElementById('wz_cuota_q_custom'); if(b) b.value=Math.round(parseFloat(cuota)||0);
  var c=document.getElementById('wz_plazo_custom'); if(c) c.value=parseInt(plazo,10)||12;
  _wzActualizarFinPreview(((document.getElementById('wz_precio')||{}).value)||WZ.precio||0);
  if(typeof _wzMpagoSync==='function') _wzMpagoSync();
  _wzScore();
  _wzCuotaSug();
}

// ── Chip selector (pill buttons) ──
function _wzChip(el, group, val){
  var container = el.parentElement;
  Array.from(container.children).forEach(function(c){
    c.style.background='var(--surf2)'; c.style.borderColor='var(--rim)'; c.style.color='var(--ink)';
  });
  el.style.background='rgba(37,99,235,.12)'; el.style.borderColor='var(--p1)'; el.style.color='var(--p1)';
  WZ['_chip_'+group] = val;
  _wzScore();
}
function _wzChipVal(group){ return WZ['_chip_'+group]||''; }

// ── Toggle Cashea ──
function _wzToggleCashea(v){
  var el=document.getElementById('wz_cashea_det');
  if(el) el.style.display=v==='si'?'block':'none';
  _wzScore();
}

function _wzToggleCasheaDeuda(v){
  var el=document.getElementById('wz_cashea_deuda_det');
  if(el) el.style.display=v==='si'?'block':'none';
  _wzScore();
}

// ── Toggle Fiador ──
function _wzToggleFiador(v){
  var el=document.getElementById('wz_fiador_det');
  if(el) el.style.display=v==='si'?'block':'none';
  // Al marcar «Tiene fiador» entran los datos del fiador que el cliente tiene anotado (si las
  // casillas estan vacias), y el aviso se quita (21-nov-2026)
  if(v==='si') _wzFiadorPonerSugerido();
  var sug=document.getElementById('wz_fiador_sug');
  if(sug) sug.style.display=(v!=='si' && _wzFiadorSugHtml())?'block':'none';
}
// ── El fiador que el cliente ya tiene anotado (21-nov-2026, Adam: "sin marcar") ──
// Viene de la ficha (lo que lleno en pagasi.io) o del chat con Paola. No se marca solo: se le
// muestra al vendedor y entra con un toque. Un texto que no es un nombre ("NO TIENE") no se ofrece.
function _wzFiadorEsNombre(t){
  var s = String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  if(s.length < 3) return false;
  return !/^(no|na|n\/a|ningun[oa]?|pendiente|sin fiador|por definir|por confirmar)\b|no tiene|no tengo|no posee|no aplica|aun no|todavia no/.test(s);
}
function _wzFiadorSugHtml(){
  var g = (typeof WZ !== 'undefined' && WZ) ? WZ.fiador_sug : null;
  if(!g || !g.nom) return '';
  var e = (typeof _riesgoEsc === 'function') ? _riesgoEsc : function(x){ return String(x == null ? '' : x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
  var datos = [g.ci, g.tel].filter(function(x){ return String(x || '').trim(); }).map(e).join(' · ');
  return '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;padding:10px 12px;border-radius:10px;background:var(--surf2);border:1px dashed var(--rim2);font-size:12.5px;line-height:1.45">'
    + '<span>El cliente tiene anotado un fiador: <b>' + e(g.nom) + '</b>' + (datos ? ' · ' + datos : '') + '. No está marcado: solo cuenta si viene con él.</span>'
    + '<button type="button" class="btn btn-g btn-xs" onclick="_wzFiadorUsarSugerido()">Usar este fiador</button></div>';
}
function _wzFiadorPonerSugerido(){
  var g = WZ.fiador_sug; if(!g) return false;
  var nom = document.getElementById('wz_fiador_nom');
  if(!nom || String(nom.value || '').trim()) return false;   // ya hay uno escrito: no se pisa
  [['wz_fiador_nom','nom'],['wz_fiador_tel','tel'],['wz_fiador_ci','ci'],['wz_fiador_rel','rel'],['wz_fiador_dir','dir'],['wz_fiador_ing','ing']].forEach(function(p){
    var el = document.getElementById(p[0]); if(el && g[p[1]] != null && g[p[1]] !== '') el.value = g[p[1]];
  });
  if(typeof _wzFiadorAviso === 'function') _wzFiadorAviso();
  return true;
}
function _wzFiadorUsarSugerido(){
  var r = document.querySelector('input[name="wz_fiador"][value="si"]'); if(r) r.checked = true;
  WZ.fiador_tiene = WZ.wz_fiador_tiene = 'si';
  _wzToggleFiador('si');
  if(typeof _wzScore === 'function') _wzScore();
}
// Lo que se guarda como "tiene fiador" en la ficha y en el credito (revision del 27-sep-2026).
// La misma regla de la web y de las Reglas: 'si' solo con nombre Y telefono. Con el nombre
// solo (el cliente lo dejo a medias en la web) queda vacio, que es "sin confirmar": al volver
// a abrir la ficha el bloque sale abierto con el nombre, como hoy. 'no' si dijo que no.
function _wzFiadorValor(){
  var t = WZ.fiador_tiene;
  if(t === 'si') return (String(WZ.fiador_nom||'').trim() && String(WZ.fiador_tel||'').trim()) ? 'si' : '';
  return t === 'no' ? 'no' : '';
}
// 21-nov-2026: el dato del fiador que se guarda con el credito. Con «Sin fiador» va vacio: el
// nombre que vino precargado de la ficha (lo que el cliente anoto en la web o le dijo a Paola)
// se quedaba pegado en el credito aunque el vendedor dijera que no hay fiador.
function _wzFiadorDato(k){
  return WZ.fiador_tiene === 'no' ? '' : (WZ[k] || '');
}

// ── Address autocomplete (Nominatim) ──
var _wzAddrTimer=null;
function _wzAddrBuscar(q){
  clearTimeout(_wzAddrTimer);
  var drop=document.getElementById('wz_addr_drop');
  if(!q||q.length<4){ if(drop)drop.style.display='none'; return; }
  drop.innerHTML='<div style="padding:10px 14px;font-size:12px;color:var(--ink3);font-style:italic">Buscando...</div>';
  drop.style.display='block';
  _wzAddrTimer=setTimeout(function(){
    var url='https://nominatim.openstreetmap.org/search?q='+encodeURIComponent(q+', Venezuela')+'&countrycodes=ve&format=json&addressdetails=1&limit=5&accept-language=es';
    var xhr=new XMLHttpRequest();
    xhr.open('GET',url,true);
    xhr.onreadystatechange=function(){
      if(xhr.readyState!==4)return;
      if(xhr.status!==200){drop.innerHTML='<div style="padding:10px 14px;font-size:12px;color:var(--ink3)">Sin conexión</div>';return;}
      var res=JSON.parse(xhr.responseText);
      drop._results=res;
      if(!res.length){drop.innerHTML='<div style="padding:10px 14px;font-size:12px;color:var(--ink3)">Sin resultados en Venezuela</div>';return;}
      drop.innerHTML=res.map(function(r,i){
        var txt=r.display_name.replace(', República Bolivariana de Venezuela','').replace(', Venezuela','');
        var pts=txt.split(',');
        return '<div onmousedown="_wzAddrSelect('+i+')" style="padding:10px 14px;font-size:13px;cursor:pointer;border-bottom:1px solid var(--rim2)">'
          +'<strong style="color:var(--p1)">'+pts[0].trim()+'</strong>'
          +(pts[1]?'<br><span style="font-size:11px;color:var(--ink3)">'+pts.slice(1,3).join(',').trim()+'</span>':'')
          +'</div>';
      }).join('');
    };
    xhr.send();
  },480);
}
function _wzAddrSelect(i){
  var drop=document.getElementById('wz_addr_drop');
  if(!drop||!drop._results)return;
  var r=drop._results[i];
  drop.style.display='none';
  var full=r.display_name.replace(', República Bolivariana de Venezuela','').replace(', Venezuela','');
  var q=document.getElementById('wz_dir_q'); if(q)q.value=full.split(',')[0].trim();
  var det=document.getElementById('wz_dir_det'); if(det)det.value=full;
  var a=r.address||{};
  var city=a.city||a.town||a.municipality||a.county||'';
  var state=a.state||'';
  var cityEl=document.getElementById('wz_ciudad_res'); if(cityEl&&city)cityEl.value=city;
  if(state){
    var sel=document.getElementById('wz_estado');
    if(sel)for(var j=0;j<sel.options.length;j++){
      if(sel.options[j].text.toLowerCase().indexOf(state.toLowerCase().slice(0,5))>=0){sel.selectedIndex=j;break;}
    }
  }
}

// ── Documento handler ──

function _wzScore(){
  // 24-sep-2026: antes leia solo la pantalla, y cada paso borra la anterior. Al llegar al
  // paso 4 ya no existian el ingreso, la antiguedad, el banco, la vivienda ni el fiador
  // del paso 1 y 2: la formula recibia ingreso 0 y "sin fiador" para TODOS, y por eso
  // capacidad de pago daba 10 y garantias 50 en toda la cartera. Ahora cada dato se
  // toma de la pantalla si esta, y si no, de lo que ya se recogio en WZ.
  var v = function(id, alias){
    var el = document.getElementById(id);
    if(el) return el.value;
    if(WZ[id] != null && WZ[id] !== '') return WZ[id];
    return (alias && WZ[alias] != null) ? WZ[alias] : '';
  };
  var radio = function(name, alias, def){
    var el = document.querySelector('input[name="'+name+'"]:checked');
    if(el) return el.value;
    return (WZ[alias] != null && WZ[alias] !== '') ? WZ[alias] : def;
  };
  var precio = WZ.precio||parseFloat(v('wz_precio','precio'))||0;
  var planCfg = precio>0 ? getWzPlanConfig() : null;
  // 27-sep-2026: lo que no se contesto va VACIO a la formula, que lo trata como "sin dato"
  // (ver calcularScoreConCfg). Antes aqui se rellenaba con la mejor respuesta: vivienda
  // "propia", banco "activa", "sin deudas". Saltarse una pregunta subia el score.
  // Y el fiador cuenta solo si tiene nombre Y telefono (la misma regla de la web y de las
  // Reglas): marcar "Tiene fiador" sin datos sumaba +45 en garantias, y el que el cliente
  // dejo a medias en la web (nombre sin telefono) tambien (revision del 27-sep-2026).
  var input = {
    ing: parseFloat(v('wz_ing','ing'))||0,
    ifam: parseFloat(v('wz_ifam','ifam'))||0,
    cuotaQ: planCfg ? (parseFloat(planCfg.cuotaQ)||0) : 0,
    emp: _wzChipVal('wz_emp_g')||v('wz_emp','emp')||'',
    ant: String(v('wz_ant','ant')||''),
    hist: _wzChipVal('wz_hist_g')||'',
    deuda: _wzChipVal('wz_deuda_g')||'',
    dep: parseInt(_wzChipVal('wz_dep_g')||0, 10)||0,
    banco: v('wz_banco','banco')||'',
    viv: v('wz_viv','viv')||'',
    rem: (v('wz_rem','rem')||'no')==='si',
    fiador: radio('wz_fiador','fiador_tiene','no')==='si' && String(v('wz_fiador_nom','fiador_nom')||'').trim()!=='' && String(v('wz_fiador_tel','fiador_tel')||'').trim()!=='',
    tieneTel: !!(v('wz_tel','tel')),
    tieneRef: !!(v('wz_r1n','r1n') || v('wz_r2n','r2n')),
    uso: v('wz_uso','uso')||'personal',
    conocio: v('wz_conocio','conocio')||'',
    cashea: radio('wz_cashea','cashea','no'),
    cashea_nivel: parseInt(v('wz_cashea_nivel','cashea_nivel'),10)||0,
    cashea_estado: v('wz_cashea_estado','cashea_estado')||'',
    cashea_deuda: v('wz_cashea_deuda','cashea_deuda')||'no',
    cashea_monto: parseFloat(v('wz_cashea_monto','cashea_monto'))||0
  };
  // La misma formula que la ficha del cliente y el simulador (logic/scores.js)
  var r = calcularScoreConCfg(input);
  WZ.score=r.score; WZ.f1=r.f1; WZ.f2=r.f2; WZ.f3=r.f3; WZ.f4=r.f4; WZ.f5=r.f5;
  WZ.ratio=r.ratio; WZ.ingEf=r.ingEf; WZ.precio=precio;
  // Los datos exactos con que salio este score: se guardan con el credito para poder
  // revisar la formula en diciembre sin adivinar que se sabia ese dia
  WZ.scoreInput = input; WZ.scoreMotivos = r.motivosRechazo||[];
  if(input.cuotaQ>0){ WZ.cuota=input.cuotaQ; WZ.monto=planCfg ? (parseFloat(planCfg.fin)||0) : calcMoto(precio).fin; }
  _wzActualizarPill();
}

function _wzActualizarPill(){
  var s = WZ.score;
  if(!s) return;
  function scoreCol(s){ return s>=625?'var(--green)':s>=450?'var(--amber)':'var(--red)'; }
  function scoreLbl(s){ return s>=750?'Excelente':s>=625?'Bueno':s>=450?'Regular':'Bajo'; }
  var pills = document.querySelectorAll('#wz-overlay [data-wz-pill]');
  // rebuild pill inline
  var header = document.querySelector('#wz-overlay [data-wz-header]');
  if(header){
    header.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;background:var(--surf);border:1.5px solid var(--rim2);border-radius:50px;padding:7px 16px">'
      +'<div style="font-size:22px;font-weight:900;letter-spacing:-1px;color:'+scoreCol(s)+'">'+s+'</div>'
      +'<div><div style="font-size:10px;font-weight:700;color:'+scoreCol(s)+'">'+scoreLbl(s)+'</div>'
      +'<div style="font-size:9px;color:var(--ink3)">Score Indexa /850</div></div>'
      +(WZ.cuota>0?'<div style="width:1px;height:28px;background:var(--rim);margin:0 4px"></div><div><div style="font-size:13px;font-weight:800;color:var(--p1)">$'+WZ.cuota.toFixed(2)+'</div><div style="font-size:9px;color:var(--ink3)">cuota quincenal</div></div>':'')
      +'</div>';
  }
}

function _wzFieldError(id,message){
  if(typeof pgMobileFieldError==='function')return pgMobileFieldError(id,message);
  toast(message,'error');return false;
}
// ── Validaciones por paso ──
function _wzValidar(){
  _wzCollectVisibleValues();
  var s = WZ.step;
  var g = function(id){ var el=document.getElementById(id); return el?el.value.trim():''; };
  // En modo edición sin firma, las validaciones de paso 1 y precio son opcionales
  var _modoEdicion = !!window._wzEditando;
  if(s===1 && !_modoEdicion){
    if(!g('wz_nom')){ return _wzFieldError('wz_nom','El nombre es obligatorio'); }
    if(!g('wz_ci')){ return _wzFieldError('wz_ci','La cédula es obligatoria'); }
    if(!g('wz_tel')){ return _wzFieldError('wz_tel','El teléfono es obligatorio'); }
    // Cliente que ya tiene credito: se avisa UNA vez y se sigue si el operario acepta (7-oct-2026)
    var _rc=_wzClienteLista();
    if(_rc.length && WZ._cliCredOk!==_riesgoClave(_rc)){
      if(!confirm('Este cliente ya tiene '+_rc.length+' crédito'+(_rc.length>1?'s':'')+': '+_riesgoListaCorta(_rc,'modelo')+'.\n\n¿Seguir con la solicitud?')) return false;
      WZ._cliCredOk=_riesgoClave(_rc);
    }
  }
  // Empleo e ingreso eran obligatorios en el paso 1; ahora viven solo en el paso 2 y se
  // exigen ahi, igual que antes (24-sep-2026). No se agrego ningun obligatorio nuevo.
  if(s===2 && !_modoEdicion){
    if(!_wzChipVal('wz_emp_g')){ return _wzFieldError('wz_emp_g','Selecciona el tipo de empleo'); }
    var ing2 = parseFloat((document.getElementById('wz_ing')||{}).value)||0;
    if(ing2<=0){ return _wzFieldError('wz_ing','El ingreso mensual es obligatorio'); }
  }
  if(s===2){
    // La cifra que confirmo el empleado ya es la exacta (ver _wzIngresoConfirmado)
    if(_wzIngresoConfirmado()) WZ.ingreso_exacto = true;
    // Revision del 27-sep-2026: el fiador que el cliente dejo a medias en la web (nombre sin
    // telefono) se abria en "Tiene fiador", sumaba en el score y nada avisaba que faltaba el
    // telefono. No se vuelve obligatorio: se pregunta una vez por fiador, y si sigue sin el,
    // no suma ni se guarda como fiador.
    var _fnom = String(WZ.fiador_nom||'').trim();
    if(WZ.fiador_tiene==='si' && _fnom && !String(WZ.fiador_tel||'').trim() && WZ._fiadorSinTelOk !== _fnom){
      if(!confirm('Falta el teléfono del fiador ('+_fnom+'). Sin él no cuenta en el score ni queda como fiador. ¿Seguir sin su teléfono?')){
        var _ft = document.getElementById('wz_fiador_tel'); if(_ft && _ft.focus) _ft.focus();
        return false;
      }
      WZ._fiadorSinTelOk = _fnom;
    }
    // Fiador que ya respalda otro credito: se avisa UNA vez y se sigue si el operario acepta (7-oct-2026)
    // Al editar, solo si el fiador cambio: el que ya estaba se acepto cuando se creo el credito
    var _fiadorIgual=false;
    if(_modoEdicion){
      var _cEd=(S.creds||[]).find(function(x){ return x && String(x.id)===String(window._wzEditando); });
      _fiadorIgual=!!_cEd && _riesgoCiKey(_cEd.fiador_ci)===_riesgoCiKey(WZ.fiador_ci) && _riesgoTelKey(_cEd.fiador_tel)===_riesgoTelKey(WZ.fiador_tel);
    }
    if(WZ.fiador_tiene==='si' && !_fiadorIgual){
      var _rf=_wzFiadorLista();
      if(_rf.length && WZ._fiadorRepOk!==_riesgoClave(_rf)){
        if(!confirm('Esta persona ya es fiador de '+_rf.length+' crédito'+(_rf.length>1?'s':'')+': '+_riesgoListaCorta(_rf,'cli')+'.\n\n¿Seguir con este fiador?')){
          var _fc=document.getElementById('wz_fiador_ci'); if(_fc && _fc.focus) _fc.focus();
          return false;
        }
        WZ._fiadorRepOk=_riesgoClave(_rf);
      }
    }
  }
  if(s===3){
    // Vendedor obligatorio (para atribuir la comisión de venta)
    var _vsel = document.getElementById('wz_vendedor');
    if(_vsel){ if(_vsel.value){ _wzSetVendedor(_vsel); } }
    if(!WZ.vendedorNombre && !_modoEdicion){ toast('Selecciona el vendedor de la moto','error'); return false; }
    // "Uso de la moto *" ya era obligatorio, pero siempre salia "Personal" puesto. Ahora que
    // empieza en "—" si el cliente no lo dijo, se pide (revision del 27-sep-2026).
    var _usoEl = document.getElementById('wz_uso');
    if(_usoEl && !_usoEl.value && !_modoEdicion){ return _wzFieldError('wz_uso','Elige el uso de la moto'); }
    // Sin moto no hay solicitud: ni del inventario, ni del catalogo, ni una nueva que se
    // este agregando. Antes se guardaba el credito con el modelo vacio y sin moto, y la
    // forma de pago declarada se tiraba (revisado el 22-sep-2026).
    var _catSelV = document.getElementById('wz_moto_cat');
    var _catNueva = _catSelV && _catSelV.value === '__wz_new_cat__'
      && ((document.getElementById('wz_cat_modelo')||{}).value||'').trim();
    if(!_modoEdicion && !WZ.motoInvId && !WZ.motoModelo && !_catNueva){
      toast('Elige la moto: una del inventario o un modelo del catálogo','error');
      return false;
    }
    var precio = parseFloat((document.getElementById('wz_precio')||{}).value)||0;
    if(precio<=0 && !_modoEdicion){ toast('Ingresa el precio base real de la moto','error'); return false; }
    if(precio<=0) precio = WZ.precio||0; // en edición usar precio guardado
    WZ.precio = precio;
    var planMode=((document.getElementById('wz_plan_mode')||{}).value)||'custom';
    if(planMode==='custom'){
      var iniReal=parseFloat((document.getElementById('wz_ini_real')||{}).value)||0;
      var cuotaReal=parseFloat((document.getElementById('wz_cuota_q_custom')||{}).value)||0;
      var plazoReal=parseInt((document.getElementById('wz_plazo_custom')||{}).value,10)||0;
      if(iniReal<0){ toast('La inicial real no puede ser negativa','error'); return false; }
      if(cuotaReal<=0){ toast('La cuota quincenal es obligatoria en plan personalizado','error'); return false; }
      if(plazoReal<=0){ toast('El plazo es obligatorio en plan personalizado','error'); return false; }
      var precioBase=parseFloat((document.getElementById('wz_precio_base_real')||{}).value)||precio;
      if(precioBase<=0){ toast('El precio base real es obligatorio','error'); return false; }
      if(iniReal>precioBase){ toast('La inicial real no puede ser mayor al precio base real','error'); return false; }
      // Guardar en WZ para que getWzPlanConfig() los encuentre aunque el DOM ya no esté
      WZ.plazo = plazoReal;
      WZ.cuota = cuotaReal;
      WZ.ini = iniReal;
      WZ.precioBaseReal = precioBase;
      WZ.planMode = 'custom';
    }
    if(planMode==='apy'){
      var apyObj=parseFloat((document.getElementById('wz_apy_objetivo')||{}).value)||0;
      var plazoApy=parseInt((document.getElementById('wz_apy_plazo')||{}).value,10)||0;
      if(apyObj<=0){ toast('El FDC objetivo es obligatorio','error'); return false; }
      if(plazoApy<=0){ toast('El plazo es obligatorio en plan FDC','error'); return false; }
      var iniSelEl=document.getElementById('wz_apy_inicial_sel');
      var iniSelRaw=iniSelEl?iniSelEl.value:'0.50';
      var iniSel=iniSelRaw==='custom'?(parseFloat(window._wzCustomPct)||0.50):parseFloat(iniSelRaw);
      if(!(iniSel>0)) iniSel=0.50;
      var precioBaseApy=parseFloat((document.getElementById('wz_precio_base_real')||{}).value)||precio;
      // Guardar en WZ para que getWzPlanConfig() los encuentre aunque el DOM ya no esté
      WZ.plazo = plazoApy;
      WZ.precioBaseReal = precioBaseApy;
      WZ.planMode = 'apy';
      window._wzCustomPct = iniSel; // asegurar que el pct quede guardado
    }
    // La sede no se adivina: de ella sale la moto y su anticipo (23-sep-2026)
    var _selSede = document.getElementById('wz_concesionario_id');
    if(_selSede) WZ.concesionarioId = _selSede.value || '';
    if(!_modoEdicion && _wzSedesDisponibles().length && !WZ.concesionarioId){
      toast('Elige de qué concesionario sale la moto','error');
      if(_selSede && _selSede.focus) _selSede.focus();
      return false;
    }
    // La inicial se pregunta una sola vez, aqui (23-sep-2026)
    var _selIniM = document.getElementById('wz_ini_metodo');
    if(_selIniM) WZ.iniMetodo = _selIniM.value || '';
    var _refIniM = document.getElementById('wz_ini_ref');
    if(_refIniM) WZ.iniRef = _refIniM.value || '';
    var _iniPlan = _wzInicialPlan();
    // Validar pago de la moto SOLO si el bloque está visible (moto del catálogo)
    // y NO estamos en modo edición de solicitud sin firma
    var _mpagoWrap = document.getElementById('wz-mpago-wrap');
    var _mpagoVisible = _mpagoWrap && _mpagoWrap.style.display !== 'none';
    var _esVendConcM = (S.currentUser&&S.currentUser.rol)==='Vendedor Concesionario';
    // El vendedor de concesionario deja la inicial para la aprobacion, salvo que haga
    // falta para pagar la moto nueva
    if(!_modoEdicion && _iniPlan > 0.005 && !WZ.iniMetodo && (!_esVendConcM || _mpagoVisible)){
      toast('Elige dónde pagó el cliente la inicial','error');
      if(_selIniM && _selIniM.focus) _selIniM.focus();
      return false;
    }
    if(!_modoEdicion && !_esVendConcM && _iniPlan > 0.005){
      var _errPartes = _wzIniPartesError(_iniPlan);
      if(_errPartes){ toast(_errPartes,'error'); return false; }
    }
    if(_mpagoVisible && !_modoEdicion){
      var _precioBase = parseFloat((document.getElementById('wz_precio_base_real')||{}).value)||precio;
      if(WZ._mpagoManual && _wzPuedePagoManual()){
        var _val = _mpagoValidarContraCosto('wzmpago', _precioBase);
        if(!_val.ok){ toast(_val.error,'error'); return false; }
        WZ._pagosMoto = _val.pagos;
      } else {
        var _plan = _wzPlanPagoMoto(_precioBase, _iniPlan);
        if(_plan.faltan.indexOf('resto') > -1){
          toast('Elige de qué cuenta sale lo que financia Pagasi','error');
          var _selResto = document.getElementById('wz_mpago_resto'); if(_selResto && _selResto.focus) _selResto.focus();
          return false;
        }
        if(_plan.faltan.length){ toast('Elige dónde pagó el cliente la inicial','error'); return false; }
        WZ._pagosMoto = _plan.pagos;
      }
    } else {
      WZ._pagosMoto = null; // inventario, precio manual o edición: no se cobra de nuevo
    }
    _wzActualizarFinPreview(precio);
  }
  // Guardar valores antes de avanzar
  if(s===1){
    WZ.clienteSel = g('wz_cliente_sel');
    WZ.nom = g('wz_nom'); WZ.ci = _wzFmtCedula(g('wz_ci')); WZ.tel = g('wz_tel');
    WZ.wa = g('wz_wa'); WZ.email = g('wz_email'); WZ.ciudad = g('wz_ciudad');
    WZ.conocio = g('wz_conocio');
    WZ.wz_nom = WZ.nom; WZ.wz_ci = WZ.ci; WZ.wz_tel = WZ.tel; WZ.wz_wa = WZ.wa; WZ.wz_email = WZ.email; WZ.wz_ciudad = WZ.ciudad;
    WZ.wz_conocio = WZ.conocio;
  }
  if(s===3){
    WZ.uso = g('wz_uso');
    // Formato de la placa (30-nov-2026, lo pidió Luis): se exige solo a una placa nueva o cambiada; vacía se puede
    // (el porqué queda en rojo debajo de la casilla; aquí solo el aviso y el cursor en la casilla)
    if(typeof placaRevisarCampo==='function'){ var _ePlaca = placaRevisarCampo('wz_placa'); if(_ePlaca){ toast(_ePlaca,'error'); var _elPlaca = document.getElementById('wz_placa'); if(_elPlaca && _elPlaca.focus){ try{ _elPlaca.focus(); }catch(e){} } return false; } }
    WZ.vin = g('wz_vin'); WZ.color = g('wz_color'); WZ.placa = g('wz_placa');
    WZ.marca = g('wz_marca'); WZ.anio = g('wz_anio');
    WZ.serialMotor = g('wz_serial_motor'); WZ.serialChasis = g('wz_serial_chasis');
    WZ.gpsNum = g('wz_gps_num');
    // El VIN no se revisaba nunca: se AVISA (no se bloquea, que a veces la moto trae de
    // verdad un VIN raro y el empleado tiene el papel delante). Punto 29, 22-sep-2026.
    if(WZ.vin && typeof vinAvisos==='function'){
      var _motoSel = WZ.motoInvId ? (S.motos||[]).find(function(m){ return String(m.id)===String(WZ.motoInvId); }) : null;
      var _avisosVin = vinAvisos(WZ.vin, _motoSel && _motoSel.vin);
      if(_avisosVin.length && typeof toast==='function') toast('Revisa el VIN: ' + _avisosVin.join(' · '), 'info');
    }
  }
  if(s===2){
    WZ.obs = g('wz_obs'); WZ.wz_obs = WZ.obs;
    WZ.viv = g('wz_viv'); WZ.wz_viv = WZ.viv;
    WZ.terremoto = g('wz_terremoto'); WZ.wz_terremoto = WZ.terremoto;
    WZ.terremotoDanos = g('wz_terremoto_danos'); WZ.wz_terremoto_danos = WZ.terremotoDanos;
    WZ.tdir = g('wz_tdir'); WZ.wz_tdir = WZ.tdir;
    WZ.estado_ubi = g('wz_estado'); WZ.wz_estado = WZ.estado_ubi;
    WZ.ciudad_res = g('wz_ciudad_res'); WZ.wz_ciudad_res = WZ.ciudad_res;
    WZ.dir_det = g('wz_dir_det'); WZ.wz_dir_det = WZ.dir_det;
    WZ.dir_q = g('wz_dir_q'); WZ.wz_dir_q = WZ.dir_q;
    WZ.emp = _wzChipVal('wz_emp_g')||g('wz_emp')||'';
    WZ.empresa = g('wz_empresa'); WZ.wz_empresa = WZ.empresa;
    WZ.cargo = g('wz_cargo'); WZ.wz_cargo = WZ.cargo;
    WZ.ing = parseFloat(g('wz_ing'))||0;
    WZ.ifam = parseFloat(g('wz_ifam'))||0;
    WZ.ant = g('wz_ant');
    WZ.rem = g('wz_rem');
    // Lo que no se marco queda vacio (27-sep-2026): antes se guardaba "sin historial",
    // "sin deudas" y 0 dependientes aunque nadie lo hubiera contestado.
    var _depChip = _wzChipVal('wz_dep_g');
    WZ.dep = _depChip==='' ? '' : (parseInt(_depChip,10)||0);
    WZ.hist = _wzChipVal('wz_hist_g')||'';
    WZ.deuda = _wzChipVal('wz_deuda_g')||'';
    WZ.banco = g('wz_banco');
    WZ.banco_nm = g('wz_banco_nm');
    WZ.banco_cobro = g('wz_banco_cobro');
    WZ.cuenta = g('wz_cuenta');
    WZ.ahorro = g('wz_ahorro');
    WZ.cashea = (document.querySelector('input[name="wz_cashea"]:checked')||{value:WZ.cashea||''}).value;
    WZ.cashea_nivel = g('wz_cashea_nivel');
    WZ.cashea_estado = g('wz_cashea_estado');
    WZ.cashea_deuda = g('wz_cashea_deuda');
    WZ.cashea_monto = g('wz_cashea_monto');
    WZ.cashea_cuotas_pend = g('wz_cashea_cuotas_pend');
    WZ.cashea_obs = g('wz_cashea_obs');
    CASHEA_EXTRA.forEach(function(f){ WZ[f.k] = WZ['wz_'+f.k] = g('wz_'+f.k); });
    WZ.fiador_tiene = (document.querySelector('input[name="wz_fiador"]:checked')||{value:WZ.fiador_tiene||''}).value;
    WZ.fiador_nom = g('wz_fiador_nom');
    WZ.fiador_tel = g('wz_fiador_tel');
    WZ.fiador_ci = g('wz_fiador_ci');
    WZ.fiador_rel = g('wz_fiador_rel');
    WZ.fiador_dir = g('wz_fiador_dir'); WZ.fiador_ing = g('wz_fiador_ing');
    WZ.r1n = g('wz_r1n'); WZ.r1t = g('wz_r1t'); WZ.r1r = g('wz_r1r'); WZ.r1obs = g('wz_r1obs'); WZ.r1ci = _wzFmtCedula(g('wz_r1ci'));
    WZ.r2n = g('wz_r2n'); WZ.r2t = g('wz_r2t'); WZ.r2r = g('wz_r2r'); WZ.r2obs = g('wz_r2obs'); WZ.r2ci = _wzFmtCedula(g('wz_r2ci'));
    WZ.documentos = _wzGetClientDocsArray();
    WZ.docsCount = WZ.documentos.length;
    WZ.impresion = _wzChipVal('wz_impresion_g')||'';
  }
  return true;
}

// ── Siguiente / Anterior ──
function _wzNext(){
  if(!_wzValidar()) return;
  _wzScore();
  WZ.step = Math.min(WZ.totalSteps, WZ.step+1);
  _wzRender();
}
// El indice del paso 2: lleva a la tarjeta y la marca (24-sep-2026)
function _wzIrSeccion(n, chip){
  var el = document.getElementById('wz-sec-'+n);
  if(el && el.tagName==='DETAILS')el.open=true;
  if(el && el.scrollIntoView) el.scrollIntoView({ behavior:'smooth', block:'start' });
  var nav = chip && chip.parentNode; if(nav) Array.prototype.forEach.call(nav.children, function(a){ a.classList.toggle('is-on', a===chip); });
}
function _wzPrev(){
  _wzCollectVisibleValues();
  WZ.step = Math.max(1, WZ.step-1);
  _wzRender();
}

// ── Renderizar resultado (paso 4) ──
// Solo el vendedor de concesionario (externo) manda la solicitud a la bandeja de Aprobaciones;
// las demas ya vienen aprobadas por WhatsApp y nacen activas (Adam, 24-sep-2026).
function _wzVaAAprobaciones(){ return (S.currentUser&&S.currentUser.rol)==='Vendedor Concesionario'; }
// Que le dice el paso 4 al vendedor. El score es una guia: no aprueba ni rechaza.
function _wzDecisionPaso4(score){
  var motivos = (WZ.scoreMotivos||[]).slice(), faltan = [];
  if(!(WZ.dir_q||WZ.dir_det||WZ.estado_ubi)) faltan.push('dirección');
  if(!(WZ.hist||WZ['_chip_wz_hist_g'])) faltan.push('créditos anteriores');
  if(!(WZ.r1n||WZ.r2n)) faltan.push('una referencia');
  if(typeof _expedienteEstado==='function'){ var _e = _expedienteEstado(WZ.documentos).filter(function(x){ return !x.ok; }).map(function(x){ return x.et.toLowerCase(); }); if(_e.length) faltan.push(_e.length===4 ? 'los documentos' : _e.join(', ')); }
  var dudosa = (WZ.impresion||WZ['_chip_wz_impresion_g'])==='dudosa';
  var revisar = motivos.length>0 || dudosa || (score>0 && score<450);
  var porque = [];
  if(motivos.length) porque = porque.concat(motivos);
  if(dudosa) porque.push('el vendedor la marcó como dudosa');
  if(score>0 && score<450 && !motivos.length) porque.push('score bajo ('+score+')');
  var aBandeja = _wzVaAAprobaciones();
  var detalle = revisar
    ? 'Conviene revisarla con un gerente antes de guardar: '+porque.join(' · ')+'.'
    : (aBandeja ? 'Se envía a Aprobaciones y ahí la aprueba un gerente o administrador.' : 'Al guardar, el crédito queda activo con su inicial registrada.')
      + ' El score ('+score+') es una guía, no decide.';
  if(faltan.length) detalle += ' Falta: '+faltan.join(', ')+' (se puede completar después).';
  return { titulo: revisar ? 'Revisar con gerente' : (aBandeja ? 'Lista para enviar a aprobación' : 'Lista para guardar'), color: revisar ? 'amber' : 'green', detalle: detalle, faltan: faltan, revisar: revisar };
}
function _wzRenderResultado(){
  var s = WZ.score;
  var el = document.getElementById('wz-resultado-contenido');
  if(!el) return;

  function col(s){ return s>=625?'var(--green)':s>=450?'var(--amber)':'var(--red)'; }
  function lbl(s){ return s>=750?'Excelente ':s>=625?'Bueno ':s>=450?'Regular ':'Bajo '; }

  // 24-sep-2026: el paso 4 decia "Credito Aprobado / Rechazado" por un score que recien
  // arreglamos, y daba una falsa seguridad. Ahora la solicitud siempre va a Aprobaciones;
  // aqui se dice si esta lista o si conviene que un gerente la mire con lupa, y que falta.
  var _dec = _wzDecisionPaso4(s);
  var decClass = _dec.color==='green'?'var(--greens)':'var(--ambers)';
  var decBorder = _dec.color==='green'?'rgba(6,176,106,.3)':'rgba(232,152,10,.3)';
  var decTxt = _dec.titulo, decSub = _dec.detalle;
  var colDec = _dec.color==='green' ? 'var(--green)' : 'var(--amber)';

  var r = WZ.precio>0 ? getWzPlanConfig() : {mode:'global',precioBaseReal:0,ini:0,fin:0,total:0,cuotaQ:0,totalPagado:0,plazo:PLAN.plazo,inicialPct:PLAN.inicial};
  var ratioColor = WZ.ratio<=0.30?'var(--green)':WZ.ratio<=0.40?'var(--amber)':'var(--red)';

  el.innerHTML =
    // Decisión
    '<div class="wz-dec" style="background:'+decClass+';border-color:'+decBorder+'">'
    +'<div class="wz-dec-t" style="color:'+colDec+'">'+decTxt+'</div>'
    +'<div class="wz-dec-s">'+decSub+'</div>'
    +'</div>'
    // Score y sus factores
    +'<div class="wz-card wz-score">'
    +'<div style="text-align:center;flex-shrink:0;min-width:110px">'
    +'<div class="wz-score-n" style="color:'+col(s)+'">'+s+'</div>'
    +'<div class="wz-score-l">/850 · '+lbl(s)+'</div>'
    +'</div>'
    +'<div style="flex:1">'
    // Barras de factores
    +[['Intención de pago',WZ.f1],['Capacidad de pago',WZ.f2],['Estabilidad',WZ.f3],['Garantías',WZ.f4],['Perfil',WZ.f5]].map(function(f){
      var c=f[1]>=70?'var(--green)':f[1]>=45?'var(--amber)':'var(--red)';
      return '<div style="margin-bottom:6px">'
        +'<div style="display:flex;justify-content:space-between;font-size:10px;font-weight:600;color:var(--ink3);margin-bottom:2px"><span>'+f[0]+'</span><span style="color:'+c+'">'+f[1]+'/100</span></div>'
        +'<div style="height:5px;background:var(--rim);border-radius:3px;overflow:hidden"><div style="height:100%;width:'+f[1]+'%;background:'+c+';border-radius:3px;transition:width .8s"></div></div>'
        +'</div>';
    }).join('')
    +'</div></div>'
    // Resumen del cliente
    +'<div class="wz-card wz-client-summary">'
    +'<div class="wz-card-h"><span>Resumen del solicitante</span></div>'
    +[
      ['Cliente', WZ.nom||'—'],
      ['Cédula', WZ.ci||'—'],
      ['Teléfono', WZ.tel||'—'],
      ['Ciudad', WZ.ciudad||'—'],
      ['Empleo', WZ.emp||'—'],
      ['Ingreso', '$'+(WZ.ing||0)+'/mes'],
    ].map(function(row){
      return '<div class="wz-row"><span>'+row[0]+'</span><span>'+row[1]+'</span></div>';
    }).join('')
    +'</div>'
    // Plan de financiamiento
    +(WZ.precio>0?
      '<div class="wz-card wz-plan-summary">'
      +'<div class="wz-card-h"><span>Plan de crédito · Pagasi</span></div>'
      // Lo que el cliente va a pagar, grande, como en la pagina
      +'<div style="display:grid;grid-template-columns:1.15fr 1fr;gap:14px;padding:14px 16px;border-radius:14px;background:var(--gs);border:1px solid var(--rim2);margin-bottom:12px">'
      +'<div><div class="wz-score-l" style="margin:0 0 4px">Cuota quincenal</div><div style="font-size:30px;font-weight:900;letter-spacing:-1px;color:var(--p1)">$'+r.cuotaQ.toFixed(2)+'</div><div style="font-size:11px;color:var(--ink3)">'+(r.totalCuotas||((r.plazo||0)*2))+' pagos · '+(r.plazo||0)+' meses</div></div>'
      +'<div style="border-left:1px solid var(--rim2);padding-left:14px"><div class="wz-score-l" style="margin:0 0 4px">Inicial</div><div style="font-size:26px;font-weight:900;letter-spacing:-1px;color:var(--ink)">$'+r.ini.toFixed(0)+'</div><div style="font-size:11px;color:var(--ink3)">financia $'+r.fin.toFixed(0)+'</div></div>'
      +'</div>'
      +[
        ['Modelo', WZ.motoModelo||'—'],
        ['Precio catálogo', '$'+WZ.precio.toFixed(0)],
        ['Precio base real', '$'+(parseFloat(r.precioBaseReal)||0).toFixed(0)],
        [r.mode==='custom'?'Inicial real':'Inicial ('+((r.inicialPct||0)*100).toFixed(0)+'%)', '$'+r.ini.toFixed(0)],
        ['Monto a financiar', '$'+r.fin.toFixed(0)],
        ['Cuota quincenal', '$'+r.cuotaQ.toFixed(2)],
      ].concat(_wzFilasCatalogo(r)).concat([
        ['Cuota mensual / ingreso', WZ.ratio>0?(WZ.ratio*100).toFixed(0)+'%':'—'],
        ['Plazo', (r.plazo||0)+' meses'],
        ['Total a pagar', '$'+r.totalPagado.toFixed(0)],
      ]).map(function(row){
        var col2color = (row[0]==='Cuota mensual / ingreso') ? ratioColor : (row[2] || 'var(--ink)');
        return '<div class="wz-row"><span>'+row[0]+'</span><span style="color:'+col2color+'">'+row[1]+'</span></div>';
      }).join('')
      +'</div>'
      // Editando: la inicial ya se cobro (o no) hace tiempo. Pedir cuenta y referencia
      // aqui hacia creer que se corregia donde entro el dinero, y no se guardaba nada
      // (punto 13, 22-sep-2026). Se muestra lo que hay, de solo lectura.
      + (window._wzEditando ? _wzInicialRealHTML(window._wzEditando) : '')
    :'')
    // La sede, la cuenta de la inicial y el pago de la moto se deciden en el paso 3.
    // Aqui ya no se pregunta nada: antes la inicial se pedia otra vez y la sede venia
    // puesta en la primera de la lista (23-sep-2026).
    + _wzResumenDineroHTML(r);
  if(typeof pgMobileReviewPrepare==='function')pgMobileReviewPrepare();
}

// Fila del plan del catalogo en el resumen (credito nuevo): si la cuota se escribio a mano. Al editar no salen: el credito viejo ya tiene lo suyo.
function _wzFilasCatalogo(r){
  if(window._wzEditando || typeof planCatalogoCampos!=='function') return [];
  var k = planCatalogoCampos(r.precioBaseReal, r.ini, r.plazo, r.cuotaQ);
  var filas = [];
  if(k.cuotaEditada) filas.push(['Cuota escrita a mano', 'la fórmula da $'+k.cuotaFormula, 'var(--amber)']);
  return filas;
}

// ══════════════════════════════════════════════════════════════════════
// AVISO DE CAMBIOS SENSIBLES AL EDITAR UN CREDITO
// El guardado de edicion recalcula el plan financiero (getWzPlanConfig +
// _wzCredPlanFields) y deriva el modelo de la moto vinculada. Eso puede
// mover montos que el operario nunca toco.
// Estas funciones NO alteran ese comportamiento: solo comparan lo que ya
// se iba a escribir contra lo guardado y lo muestran antes de aplicarlo.
// Si no hay diferencias, no interrumpen nada.
// ══════════════════════════════════════════════════════════════════════
var _WZ_CAMPOS_SENSIBLES = [
  {k:'modelo',      et:'Modelo de la moto',  num:false},
  {k:'precio',      et:'Precio',             num:true},
  {k:'ini',         et:'Inicial',            num:true},
  {k:'fin',         et:'Monto financiado',   num:true},
  {k:'total',       et:'Total a pagar',      num:true},
  {k:'cuotaQ',      et:'Cuota quincenal',    num:true},
  {k:'cuotaM',      et:'Cuota mensual',      num:true},
  {k:'plazo',       et:'Plazo (meses)',      num:true},
  {k:'totalCuotas', et:'Total de cuotas',    num:true},
  {k:'planModo',    et:'Tipo de plan',       num:false},
  // La sede cambiaba sola a la de quien editaba y el aviso no la mencionaba: mueve
  // comisiones y los cuadres por concesionario (punto 14, 22-sep-2026)
  {k:'concesionarioId', et:'Concesionario (sede)', num:false, nombre:true}
];

// La sede que el guardado va a escribir, para poder avisarla antes de tocar nada.
function _wzSedeEnEdicion(){
  return (WZ && WZ.concesionarioId !== undefined) ? WZ.concesionarioId : undefined;
}

function _wzDiffSensible(actual, upd){
  var out = [];
  if(!actual || !upd) return out;
  _WZ_CAMPOS_SENSIBLES.forEach(function(c){
    if(!Object.prototype.hasOwnProperty.call(upd, c.k)) return;
    var a = actual[c.k], b = upd[c.k], iguales;
    if(c.num){
      var na = parseFloat(a), nb = parseFloat(b);
      na = isFinite(na) ? na : 0;
      nb = isFinite(nb) ? nb : 0;
      iguales = Math.abs(na - nb) < 0.01;
      a = na; b = nb;
    } else {
      a = (a==null?'':String(a)).trim();
      b = (b==null?'':String(b)).trim();
      iguales = (a === b);
    }
    if(!iguales){
      // Un id de sede no le dice nada a nadie: se muestra su nombre
      if(c.nombre && typeof _concGetById==='function'){
        var _na = _concGetById(a), _nb = _concGetById(b);
        if(_na && _na.nombre) a = _na.nombre;
        if(_nb && _nb.nombre) b = _nb.nombre;
      }
      out.push({etiqueta:c.et, antes:a, ahora:b, num:c.num});
    }
  });
  return out;
}

// La inicial que de verdad se cobro en este credito (misma condicion que usan Pagos,
// la auditoria de iniciales y el arranque del app).
function _wzInicialCobrada(credId){
  var esIni = function(p){ return p.esInicial || p.tipoOperacion==='inicial_credito' || (p.concepto && String(p.concepto).indexOf('Inicial · ')===0); };
  return (S.pagos||[]).filter(function(p){
    return p && !p.eliminado && p.cred===credId && p.estado==='confirmado' && esIni(p);
  }).reduce(function(a,p){ return a + (parseFloat(p.monto)||0); }, 0);
}

// Lo que de verdad se cobro de inicial en este credito, para mostrarlo al editar.
// Misma condicion que Cobranza, la auditoria de iniciales y el arranque del app:
// sin !eliminado un pago borrado saldria como bueno, y sin la clausula del concepto
// los pagos viejos importados saldrian como "no hay inicial".
function _wzInicialRealHTML(credId){
  var cred = (S.creds||[]).find(function(x){ return x.id===credId; }) || {};
  var esIni = function(p){ return p.esInicial || p.tipoOperacion==='inicial_credito' || (p.concepto && String(p.concepto).indexOf('Inicial · ')===0); };
  var pagos = (S.pagos||[]).filter(function(p){
    return p && !p.eliminado && p.cred===credId && p.estado==='confirmado' && esIni(p);
  });
  var E = function(v){ return (typeof esc==='function') ? esc(v) : String(v==null?'':v); };
  var M = function(v){ return (typeof fmt==='function') ? fmt(v) : ('$'+(parseFloat(v)||0).toFixed(2)); };
  var cuerpo;
  if(pagos.length){
    cuerpo = pagos.map(function(p){
      return '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--rim2);font-size:12.5px">'
        + '<span style="color:var(--ink3)">' + E(p.fecha||'—') + ' · ' + E(p.metodo||p.cuenta||'sin cuenta') + '</span>'
        + '<span style="font-weight:700">' + M(p.monto) + '</span></div>';
    }).join('');
  } else if(String(cred.estado||'')==='pendiente_revision'){
    cuerpo = '<div style="font-size:12.5px;color:var(--ink3)">Se registrará al aprobar la solicitud.</div>';
  } else {
    cuerpo = '<div style="font-size:12.5px;color:var(--red);font-weight:700">No hay ninguna inicial registrada en este crédito.</div>';
  }
  return '<div class="wz-card">'
    + '<div class="wz-card-h"><span>Inicial ya cobrada</span></div>'
    + cuerpo
    + '<div style="font-size:11px;color:var(--ink3);margin-top:8px;line-height:1.5">Esto es lo que entró de verdad. Si cambias la inicial del plan, al guardar se te ofrece corregir este pago; la fecha o la cuenta se corrigen en <b>Cobranza</b>, sobre ese pago.</div>'
    + '</div>';
}

// Al editar un credito y cambiar la inicial del plan, el pago de la inicial ya
// registrado (y su movimiento en la cuenta) se quedaban con la cifra vieja: el credito
// decia $420 y el pago seguia en $497 (M-041, 28-sep-2026). El aviso mandaba a
// Cobranza, pero lo natural es arreglarlo aqui. Si hay UN solo pago inicial confirmado y
// no coincide con la cifra nueva, se pregunta y se corrigen el pago y su movimiento;
// con varios pagos iniciales se sigue mandando a Cobranza, que ahi se ven uno por uno.
function _wzOfrecerCorregirInicial(credId, iniAntes, iniNueva){
  try{
    iniAntes = parseFloat(iniAntes)||0; iniNueva = parseFloat(iniNueva)||0;
    if(Math.abs(iniAntes - iniNueva) < 0.01) return false;
    var esIni = function(p){ return p.esInicial || p.tipoOperacion==='inicial_credito' || (p.concepto && String(p.concepto).indexOf('Inicial · ')===0); };
    var pagos = (S.pagos||[]).filter(function(p){ return p && !p.eliminado && p.cred===credId && p.estado==='confirmado' && esIni(p); });
    if(pagos.length > 1){ if(typeof toast==='function') toast('Este crédito tiene '+pagos.length+' pagos de inicial: revísalos en Cobranza','info'); return false; }
    if(!pagos.length) return false;
    var p = pagos[0], montoPago = parseFloat(p.monto)||0;
    if(Math.abs(montoPago - iniNueva) < 0.01) return false;
    var M = function(v){ return (typeof fmt==='function') ? fmt(v) : ('$'+(parseFloat(v)||0).toFixed(2)); };
    if(typeof isAdminUser==='function' && !isAdminUser()){
      if(typeof toast==='function') toast('El plan quedó en '+M(iniNueva)+' pero el pago de la inicial registrado dice '+M(montoPago)+': solo un administrador puede corregir ese pago','info');
      return false;
    }
    var ok = confirm('INICIAL DE '+credId+'\n\n'
      + 'El plan ahora dice '+M(iniNueva)+', pero el pago de la inicial registrado el '+(p.fecha||'—')+' en '+(p.metodo||p.cuenta||'la cuenta')+' dice '+M(montoPago)+'.\n\n'
      + '¿El cliente pagó de verdad '+M(iniNueva)+'?\n\n'
      + 'Aceptar  = corregir el pago y su movimiento en la cuenta a '+M(iniNueva)+'\n'
      + 'Cancelar = dejar el pago en '+M(montoPago)+' (se puede corregir en Cobranza)');
    if(!ok) return false;
    var quien = (S.currentUser&&S.currentUser.nombre)||'Admin', cuando = new Date().toISOString();
    p.montoAnterior = montoPago; p.monto = iniNueva; p.editadoPor = quien; p.editadoEn = cuando; p.editadoDesde = 'credito';
    if(typeof DB!=='undefined' && DB && DB.savePago) DB.savePago(p);
    var movs = 0;
    (S.movimientos||[]).forEach(function(m){
      if(!m || m.eliminado || m.conceptoPago !== p.id) return;
      m.montoAnterior = parseFloat(m.monto)||0; m.monto = iniNueva; m.editadoPor = quien; m.editadoEn = cuando;
      if(typeof DB!=='undefined' && DB && DB.saveMovimiento) DB.saveMovimiento(m);
      movs++;
    });
    if(typeof recalcularCreditoDesdePagos==='function') recalcularCreditoDesdePagos(credId);
    if(typeof logActividad==='function') logActividad('inicial_corregida','creditos',String(credId),{antes:montoPago, ahora:iniNueva, pago:p.id, movimientos:movs});
    if(typeof toast==='function') toast('Inicial corregida a '+M(iniNueva)+': el pago'+(movs?' y el movimiento en '+(p.metodo||p.cuenta||'la cuenta'):'')+' ya coinciden con el plan','success');
    return true;
  }catch(e){ console.warn('corregir inicial al editar:', e && e.message); return false; }
}

function _wzConfirmarCambios(difs, credId){
  var v = function(x){ return (x===''||x===null||x===undefined) ? '(vacio)' : String(x); };
  var L = ['CREDITO ' + credId, '', 'Al guardar se van a modificar estos datos:', ''];
  difs.forEach(function(d){
    L.push('  ' + d.etiqueta);
    L.push('      antes:  ' + v(d.antes));
    L.push('      ahora:  ' + v(d.ahora));
    L.push('');
  });
  // Si cambia la inicial del plan y ya hay una cobrada, hay que decirlo: ese dinero
  // entro de verdad a una cuenta y NO se toca desde aqui (punto 15, 22-sep-2026).
  var _cambiaIni = difs.some(function(d){ return d.etiqueta==='Inicial'; });
  if(_cambiaIni){
    var _cob = _wzInicialCobrada(credId);
    if(_cob > 0){
      L.push('OJO CON LA INICIAL:');
      L.push('  ya hay ' + (typeof fmt==='function' ? fmt(_cob) : _cob) + ' cobrados y registrados en una cuenta.');
      L.push('  Al guardar te voy a preguntar si ese pago tambien se corrige a la cifra nueva.');
      L.push('  (Si prefieres, el pago se corrige aparte en Cobranza → el pago inicial.)');
      L.push('');
    }
  }
  L.push('Si no cambiaste estos campos a proposito, cancela y avisa.');
  L.push('');
  L.push('Aceptar  = guardar con estos cambios');
  L.push('Cancelar = no guardar nada y volver al formulario');
  return window.confirm(L.join('\n'));
}

// ── Guardar solicitud ──
// Cuentas para el cobro de la inicial: arranca en "— Elegir cuenta —" (antes venia
// elegida la primera de la lista y la inicial quedaba anotada ahi; punto 8, 19-sep)
// La inicial la recibe el concesionario, directo del cliente (Adam, 12-nov-2026): viene elegido así. Las cuentas de
// Pagasi quedan en la lista para el caso raro en que el cliente le pague la inicial a Pagasi.
function _wzIniMetodoOpts(){
  if(typeof _cuentasRecargarSiVacio==='function') setTimeout(_cuentasRecargarSiVacio, 0);
  var cuentas = (_cuentasBanc&&_cuentasBanc.length) ? _cuentasBanc : [];
  var conc = _wzCuentaIniConc();
  var elegida = cuentas.some(function(c){ return WZ.iniMetodo && WZ.iniMetodo===c.nombre; });
  if(!elegida) WZ.iniMetodo = conc;   // predeterminado: en el concesionario
  return '<option value="'+conc+'"'+(elegida?'':' selected')+'>En el concesionario (el cliente le pagó a la sede)</option>'
    + cuentas.map(function(c){ return '<option value="'+c.nombre+'"'+(WZ.iniMetodo&&WZ.iniMetodo===c.nombre?' selected':'')+'>'+c.nombre+' (el cliente le pagó a Pagasi)</option>'; }).join('');
}
function _wzCuentaIniConc(){ return (typeof CUENTA_INICIAL_CONC!=='undefined') ? CUENTA_INICIAL_CONC : 'Inicial en concesionario'; }
function _wzIniEsConc(cuenta){ return !!cuenta && cuenta === _wzCuentaIniConc(); }
// true si hay que registrar la inicial y nadie eligio la cuenta. Solo aplica al crear un
// credito directo: las solicitudes de concesionario la registran al aprobarse y al editar
// no se vuelve a cobrar.
// Desde el 23-sep-2026 la cuenta se elige en el paso 3 y al guardar ya no esta en
// pantalla: se lee de WZ. Antes, sin el desplegable delante, no se revisaba nada.
function _wzFaltaCuentaInicial(ini){
  var sel = document.getElementById('wz_ini_metodo');
  var cuenta = sel ? sel.value : (WZ.iniMetodo || '');
  var esVendConc = (S.currentUser&&S.currentUser.rol)==='Vendedor Concesionario';
  return !!(!window._wzEditando && !esVendConc && (parseFloat(ini)||0)>0 && !cuenta);
}
function _wzGuardar(){
  _wzCollectVisibleValues();
  // Lista negra (26-nov-2026): lo PRIMERO, antes de guardar nada (ni la moto nueva del catálogo). Se
  // revisan las cédulas del cliente, el fiador y las referencias, y el teléfono del fiador y de las referencias. Una
  // solicitud NUEVA revisa todo, también a un cliente que ya existe: es justo el caso de quien quedó
  // debiendo y vuelve por otra moto. Al EDITAR un crédito solo cuenta lo que cambió en la ficha.
  if(typeof lnPuerta==='function'){
    // Al editar, «lo que ya tenía» es lo que tenía ESE crédito (su cliente, su fiador, sus referencias),
    // no la ficha del cliente que esté elegido ahora: cambiarle el cliente o ponerle un fiador que no
    // tenía sí se revisa. Con «Sin fiador» la solicitud no guarda nada del fiador, así que no se revisa.
    var _lnEd = window._wzEditando || null;
    var _lnCredEd = _lnEd ? ((S.creds||[]).find(function(x){ return x.id===_lnEd; }) || null) : null;
    var _lnCliEd = !_lnCredEd ? null : ((S.clientes||[]).find(function(c){ return !c.eliminado && _lnCredEd.clienteId!=null && String(c.id)===String(_lnCredEd.clienteId); })
      || (S.clientes||[]).find(function(c){ return !c.eliminado && c.nombre && c.nombre===_lnCredEd.cli; }) || null);
    var _lnBtn = document.querySelector('#wz-overlay button[onclick="_wzGuardar()"]');
    if(!lnPuerta({ origen:'solicitud', nom:WZ.nom, ci:WZ.ci, fiador_ci:_wzFiadorDato('fiador_ci'), fiador_tel:_wzFiadorDato('fiador_tel'), r1ci:WZ.r1ci, r1t:WZ.r1t, r2ci:WZ.r2ci, r2t:WZ.r2t, concesionarioId:WZ.concesionarioId,
                   yaGuardadas: _lnCredEd ? lnClavesDeCredito(_lnCredEd, _lnCliEd) : null,
                   // si cierran la ventana mientras se consulta, o ya es otro crédito, no se guarda nada
                   vigente: function(){ var o = document.getElementById('wz-overlay'); return !!(o && o.style.display !== 'none') && (window._wzEditando || null) === _lnEd; } },
                 _wzGuardar, function(){ if(_lnBtn) _lnBtn.disabled = false; })){
      if(_lnBtn) _lnBtn.disabled = true;   // mientras consulta, el botón no se puede volver a pulsar
      return;
    }
  }
  var btn = document.querySelector('#wz-overlay button[onclick="_wzGuardar()"]');
  if(btn){ btn.textContent='Guardando...'; btn.disabled=true; }

  // ── Si se eligió "Agregar nueva moto al catálogo" en el wizard, guardarla primero ──
  // Al guardar (paso 4) el paso 3 ya NO esta en pantalla: el selector y los campos de la
  // moto nueva no existen, asi que se leen de WZ, donde quedaron guardados al avanzar.
  // Por eso la moto nueva del catalogo nunca se creaba (revisado el 22-sep-2026).
  var _wzCatSel = document.getElementById('wz_moto_cat');
  var _wzCatElegida = _wzCatSel ? _wzCatSel.value : (WZ.wz_moto_cat||'');
  if(_wzCatElegida === '__wz_new_cat__'){
    var _wzCatModelo = (((document.getElementById('wz_cat_modelo')||{}).value) || WZ.catModelo || '').toString().trim();
    var _wzCatPrecio = parseFloat(((document.getElementById('wz_cat_precio')||{}).value) || WZ.catPrecio || 0)||0;
    var _wzCatMarca  = (((document.getElementById('wz_cat_marca')||{}).value) || WZ.catMarca || '').toString().trim();
    if(!_wzCatModelo || !_wzCatPrecio){
      toast('Ingresa el modelo y precio de la nueva moto','error');
      if(btn){ btn.textContent='Guardar Solicitud'; btn.disabled=false; }
      return;
    }
    var _wzNewCatId = CATALOGO.length ? Math.max.apply(null,CATALOGO.map(function(c){return c.id||0;}))+1 : 1;
    var _wzCatEntry = {id:_wzNewCatId, modelo:_wzCatModelo, precio:_wzCatPrecio};
    if(_wzCatMarca) _wzCatEntry.marca = _wzCatMarca;
    CATALOGO.push(_wzCatEntry);
    if(db){ db.collection('config').doc('catalogo').set({items:CATALOGO, version:3}).then(function(){ try{localStorage.setItem('pagasi_catalogo_config',JSON.stringify(CATALOGO));localStorage.setItem('pagasi_catalogo_ver','2');}catch(e){} }).catch(function(){}); }
    WZ.motoModelo = _wzCatModelo;
    WZ.precio = _wzCatPrecio;
    if(_wzCatMarca) WZ.marca = _wzCatMarca;
    var _pInp = document.getElementById('wz_precio');
    if(_pInp) _pInp.value = _wzCatPrecio;
    toast('Moto agregada al catálogo: '+_wzCatModelo,'success');
  }

  // Leer concesionario seleccionado en el último paso (si existe)
  var _selConc = document.getElementById('wz_concesionario_id');
  if(_selConc && _selConc.value){
    WZ.concesionarioId = _selConc.value;
  }

  var _wizardDraft = _wzDraftSnapshot();
  var r = WZ.precio>0 ? getWzPlanConfig() : {mode:'global',precioBaseReal:0,ini:0,fin:0,total:0,cuotaQ:0,totalPagado:0,cuotaM:0,plazo:PLAN.plazo,totalCuotas:PLAN.plazo*2,factor:PLAN.factor,inicialPct:PLAN.inicial,tasaMensual:PLAN.tasaMensual,apy:PLAN.apy,sourcePlan:{plazo:PLAN.plazo, factor:PLAN.factor, inicial:PLAN.inicial, tasaMensual:PLAN.tasaMensual, apy:PLAN.apy}};
  if(_wzFaltaCuentaInicial(r.ini)){
    toast('Falta decir dónde pagó el cliente la inicial: vuelve al paso 3','error');
    if(btn){ btn.textContent='Guardar Solicitud'; btn.disabled=false; }
    return;
  }
  // Ni una solicitud nueva sin sede: se guardaba en la primera de la lista (23-sep-2026)
  if(!window._wzEditando && _wzSedesDisponibles().length && !WZ.concesionarioId){
    toast('Falta elegir de qué concesionario sale la moto: vuelve al paso 3','error');
    if(btn){ btn.textContent='Guardar Solicitud'; btn.disabled=false; }
    return;
  }

  // ── Aviso ANTES de escribir nada (punto 16, 22-sep-2026) ──────────────────
  // Estaba al final, cuando el cliente y la moto YA se habian guardado: el operario
  // le daba a Cancelar, creia que no habia guardado nada, y quedaban un cliente
  // repetido y una moto renombrada. Ahora se pregunta primero: si cancela, no se
  // escribio ni un campo.
  if(window._wzEditando){
    var _ediId = window._wzEditando;
    var _ediCred = (S.creds||[]).find(function(x){ return x.id===_ediId; });
    if(_ediCred){
      var _ediUpd = _wzCredPlanFields(r, _ediCred);
      _ediUpd.precio = WZ.precio || _ediCred.precio || 0;
      // El modelo no entra aqui: tiene su propia pregunta, mas clara, mas abajo.
      delete _ediUpd.modelo;
      var _ediSede = _wzSedeEnEdicion();
      if(_ediSede !== undefined) _ediUpd.concesionarioId = _ediSede;
      var _ediDifs = _wzDiffSensible(_ediCred, _ediUpd);
      if(_ediDifs.length && !_wzConfirmarCambios(_ediDifs, _ediId, _ediCred)){
        if(btn){ btn.textContent=' Guardar Solicitud'; btn.disabled=false; }
        return;
      }
    }
  }

  // Crear cliente
  nextClienteIdAsync().then(function(_nextCliId){
  var cliId = _nextCliId;
  // Verificar si ya existe por selector o por cédula
  var existing = null;
  if(WZ.clienteSel){
    existing = S.clientes.find(function(c){ return !c.eliminado && String(c.id)===String(WZ.clienteSel); }) || null;
  }
  if(!existing){
    existing = S.clientes.find(function(c){ return !c.eliminado && c.cedula && c.cedula.replace(/\s/g,'').toLowerCase()===(WZ.ci||'').replace(/\s/g,'').toLowerCase(); }) || null;
  }
  if(existing){
    cliId = existing.id;
    // Actualizar el cliente existente con los datos del wizard (incluyendo nombre corregido)
    if(WZ.nom) existing.nombre = WZ.nom;
    if(WZ.ci) existing.cedula = WZ.ci;
    if(WZ.rif) existing.rif = WZ.rif;
    if(WZ.nacionalidad) existing.nacionalidad = WZ.nacionalidad;
    if(WZ.tel) existing.tel = WZ.tel;
    if(WZ.wa) existing.wa = WZ.wa;
    if(WZ.email) existing.email = WZ.email;
    if(WZ.ciudad_res||WZ.ciudad) existing.ciudad = WZ.ciudad_res||WZ.ciudad||existing.ciudad;
    if(WZ.estado_ubi) existing.estado_ubi = WZ.estado_ubi;
    if(WZ.dir_det) existing.dir = WZ.dir_det;
    if(WZ.emp) existing.trabajo = WZ.emp;
    if(WZ.empresa) existing.empresa = WZ.empresa;
    if(WZ.cargo) existing.cargo = WZ.cargo;
    if(WZ.dir_trabajo) existing.dir_trabajo = WZ.dir_trabajo;
    if(WZ.tel_trabajo) existing.tel_trabajo = WZ.tel_trabajo;
    if(WZ.ing){
      existing.ingreso = WZ.ing;
      if(existing.ingreso_rango && _wzIngresoConfirmado()) existing.ingreso_exacto = true;
    }
    if(WZ.ifam) existing.ingreso_familiar = WZ.ifam;
    if(WZ.ant) existing.antiguedad = WZ.ant;
    if(WZ.score) existing.score_indexa = WZ.score;
    if(WZ.r1n){ existing.ref1 = {nom:WZ.r1n||'',ci:WZ.r1ci||'',tel:WZ.r1t||'',rel:WZ.r1r||'',obs:WZ.r1obs||''}; }
    if(WZ.r2n){ existing.ref2 = {nom:WZ.r2n||'',ci:WZ.r2ci||'',tel:WZ.r2t||'',rel:WZ.r2r||'',obs:WZ.r2obs||''}; }
    // «Sin fiador»: se anota el «no» en la ficha y lo que escribio el cliente se deja como esta
    // (antes, si el vendedor borraba el nombre, la ficha seguia diciendo «si»; 21-nov-2026).
    // Y una venta NUEVA que se guarda sin marcar «Tiene fiador» tambien deja la ficha en «no»: el
    // fiador anotado se ofrecio y no se tomo, asi que esta venta va sin fiador (si no, el contrato
    // lo sacaba de la ficha). Al EDITAR un credito no se toca. Lo que escribio el cliente no se borra.
    if(WZ.fiador_tiene === 'no' || (!window._wzEditando && WZ.fiador_tiene !== 'si' && !String(WZ.fiador_nom||'').trim() && String(existing.fiador_nom||'').trim())){ existing.fiador = 'no'; }
    else if(WZ.fiador_nom){ existing.fiador = WZ.fiador_tiene ? _wzFiadorValor() : existing.fiador; existing.fiador_nom = WZ.fiador_nom; existing.fiador_ci = WZ.fiador_ci; existing.fiador_tel = WZ.fiador_tel; existing.fiador_dir = WZ.fiador_dir;
      // El asistente no pide el RIF ni el correo del fiador: si no los trae, no se pisan con
      // undefined los que puso el cliente (el contrato de justo despues salia con N/A).
      if(WZ.fiador_rif) existing.fiador_rif = WZ.fiador_rif;
      if(WZ.fiador_email) existing.fiador_email = WZ.fiador_email; }
    // 27-sep-2026: con el credito hecho, el formulario web de ese cliente se cierra. Si no,
    // la sesion anonima que lo lleno podia seguir cambiando telefono o direccion de una
    // ficha que ya tiene contrato (las Reglas la dejan escribir hasta que diga web_cerrado).
    // PEP (manual LC/FT): lo que se contesto en el asistente queda en la ficha
    if(WZ.pep||WZ.wz_pep){ existing.pep = WZ.pep||WZ.wz_pep; existing.pep_detalle = WZ.pep_detalle||WZ.wz_pep_detalle||existing.pep_detalle||''; }
    if(existing.origen==='web' && existing.web_cerrado!==true){
      existing.web_cerrado = true;
      existing.web_cerrado_por = (S.currentUser&&(S.currentUser.nombre||S.currentUser.email))||'Admin';
      existing.web_cerrado_en = new Date().toISOString();
    }
    DB.saveCliente(existing);
  }

  var cliente = existing || {
    id: cliId,
    nombre: WZ.nom||'',
    cedula: WZ.ci||'',
    rif: WZ.rif||'',
    nacionalidad: WZ.nacionalidad||'',
    tel: WZ.tel||'',
    wa: WZ.wa||'',
    email: WZ.email||'',
    ciudad: WZ.ciudad_res||WZ.ciudad||'',
    estado_ubi: WZ.estado_ubi||'',
    dir: WZ.dir_det||'',
    trabajo: WZ.emp||'',
    empresa: WZ.empresa||'',
    cargo: WZ.cargo||'',
    dir_trabajo: WZ.dir_trabajo||'',
    tel_trabajo: WZ.tel_trabajo||'',
    ingreso: WZ.ing||0,
    ingreso_familiar: WZ.ifam||0,
    antiguedad: WZ.ant||'',
    // Lo que no se contesto se guarda vacio, no con la respuesta por defecto (27-sep-2026)
    remesas: WZ.rem||'',
    dependientes: (WZ.dep===''||WZ.dep==null) ? '' : WZ.dep,
    vivienda: WZ.viv||'',
    tiempo_dir: WZ.tdir||'',
    terremoto_afectado: WZ.terremoto||'no',
    terremoto_danos: (WZ.terremoto==='si') ? (WZ.terremotoDanos||'leves') : '',
    historial: WZ.hist||'',
    deudas: WZ.deuda||'',
    banco_estado: WZ.banco||'',
    banco_nombre: WZ.banco_nm||'',
    banco_cobro: WZ.banco_cobro||'',
    cuenta_digitos: WZ.cuenta||'',
    ahorro: WZ.ahorro||'',
    cashea: WZ.cashea||'',   // sin dato, vacio (revision del 27-sep-2026)
    cashea_nivel: WZ.cashea_nivel||'',
    cashea_estado: WZ.cashea_estado||'',
    cashea_deuda: WZ.cashea_deuda||'',
    cashea_monto: parseFloat(WZ.cashea_monto)||0,
    cashea_cuotas_pend: parseInt(WZ.cashea_cuotas_pend)||0,
    cashea_obs: WZ.cashea_obs||'',
    ..._casheaExtraDatos(),
    ..._perfilExtraDatos(),
    fiador: _wzFiadorValor(),   // 'si' solo con nombre y telefono (revision del 27-sep-2026)
    fiador_nom: _wzFiadorDato('fiador_nom'),   // con «Sin fiador» no se guarda nada del fiador (21-nov-2026)
    fiador_tel: _wzFiadorDato('fiador_tel'),
    fiador_ci: _wzFiadorDato('fiador_ci'),
    fiador_rel: _wzFiadorDato('fiador_rel'),
    fiador_dir: _wzFiadorDato('fiador_dir'), fiador_ing: parseFloat(_wzFiadorDato('fiador_ing'))||0,
    ref1: {nom:WZ.r1n||'',ci:WZ.r1ci||'',tel:WZ.r1t||'',rel:WZ.r1r||'',obs:WZ.r1obs||''},
    ref2: {nom:WZ.r2n||'',ci:WZ.r2ci||'',tel:WZ.r2t||'',rel:WZ.r2r||'',obs:WZ.r2obs||''},
    docs_count: WZ.docsCount||0,
    documentos: _wzGetClientDocsArray(),
    impresion: WZ.impresion||'',
    conocio: WZ.conocio||'',
    score_indexa: WZ.score||0,
    estado: 'activo',
    creado: new Date().toISOString()
  };
  if(!existing){
    cliente.concesionarioId = (WZ.concesionarioId !== undefined ? WZ.concesionarioId : _concDefaultId());
    S.clientes.push(cliente);
    DB.saveCliente(cliente);
  }
  // Programa LC/FT (9-oct-2026): cada cliente que entra a un credito se revisa contra OFAC y
  // ONU, y si es PEP se avisa que falta la aprobacion del Oficial de Cumplimiento. No bloquea.
  if(typeof amlTrasGuardarCliente==='function') amlTrasGuardarCliente(cliente);
  if(cliente.pep==='si' && !cliente.pep_aprobadoEn && typeof toast==='function') toast('Cliente PEP: el Oficial de Cumplimiento tiene que aprobarlo (debida diligencia reforzada) antes de firmar','warn');

  // ── Si estamos editando un crédito sin firma, actualizar en lugar de crear ──
  if(window._wzEditando){
    var _editId = window._wzEditando;
    window._wzEditando = null;
    var _ei = S.creds.findIndex(function(x){ return x.id===_editId; });
    if(_ei>=0){
      var _r = getWzPlanConfig();
      var _finUpd = _wzCredPlanFields(_r, S.creds[_ei]);
      // ── Resolver la moto de forma consistente (evita renombrar la moto y motos huérfanas) ──
      var _oldMotoId = S.creds[_ei].motoId||null;
      var _newMotoId = (WZ.motoInvId!=null && String(WZ.motoInvId)!=='') ? WZ.motoInvId : _oldMotoId;
      // (30-nov-2026) Una sola placa. Si en esta edición el crédito pasa a OTRA moto, su placa es la que quedó
      // en la casilla (la de la moto nueva, o vacía): antes, si la moto nueva no tenía placa, el crédito se
      // quedaba con la de la moto anterior. Con la misma moto sigue igual: casilla vacía = no se toca.
      var _placaAntesCred = S.creds[_ei].placa||'';
      var _motoCambio = String(_newMotoId||'') !== String(_oldMotoId||'');
      var _placaNueva = _motoCambio ? (WZ.placa||'') : (WZ.placa||_placaAntesCred||'');
      var _placaCambio = placaClave(_placaNueva) !== placaClave(_placaAntesCred);
      // ¿La persona decidió algo sobre la placa? La cambió, o escogió una de las dos que ya estaban distintas
      var _placaQuiso = _placaCambio || placaEligio('wz_placa', _placaNueva);
      var _motoRec = _newMotoId ? S.motos.find(function(m){return String(m.id)===String(_newMotoId);}) : null;
      // El modelo del crédito SIEMPRE se deriva de la moto vinculada (no de WZ, que puede
      // arrastrar un valor viejo). Así el "nombre de la moto" del crédito nunca se despega
      // de la moto real de inventario.
      var _modeloFinal = _motoRec ? (_motoRec.modelo||S.creds[_ei].modelo||'') : (S.creds[_ei].modelo||WZ.motoModelo||'');
      // ...pero si en el paso 3 eligieron OTRO modelo, no se puede tirar el cambio a la
      // basura en silencio: la pantalla lo aceptaba, el aviso decia "actualizado
      // correctamente" y el credito se quedaba con el nombre viejo (le paso a una
      // vendedora el 22-sep-2026). O la unidad se cargo mal al inventario y hay que
      // corregirla, o no es esa moto: se pregunta y se dice en que quedo.
      var _modeloPedido = String(WZ.motoModelo||'').trim();
      if(_motoRec && _modeloPedido && _modeloPedido !== String(_modeloFinal||'').trim()){
        var _puedeMotos = (typeof hasModuleAccess==='function') ? hasModuleAccess('motos') : true;
        var _ok = _puedeMotos && confirm(
          'MOTO '+motoNum(_motoRec)+' DE ESTE CRÉDITO\n\n'
          + 'En el inventario está registrada como:\n   '+(_modeloFinal||'(sin modelo)')+'\n\n'
          + 'En la pantalla elegiste:\n   '+_modeloPedido+'\n\n'
          + '¿Esa misma unidad física es en realidad una "'+_modeloPedido+'"?\n\n'
          + 'Aceptar  = corregir el modelo de la moto '+motoNum(_motoRec)+' y del crédito\n'
          + 'Cancelar = dejarlo como está (si el cliente se llevó otra moto, elige la\n'
          + '                  unidad correcta en "Moto del inventario")');
        if(_ok){
          var _modeloAntes = _motoRec.modelo||'';
          _motoRec.modelo = _modeloPedido;
          _motoRec.modeloAnterior = _modeloAntes;
          _motoRec.modeloCorregidoPor = (S.currentUser&&S.currentUser.nombre)||'Admin';
          _motoRec.modeloCorregidoEn = new Date().toISOString();
          _motoRec.modeloCorregidoDesde = _editId;
          if(DB && DB.saveMoto) DB.saveMoto(_motoRec);
          if(typeof logActividad==='function') logActividad('moto_modelo_corregido','motos',String(_motoRec.id),{antes:_modeloAntes, ahora:_modeloPedido, credito:_editId});
          _modeloFinal = _modeloPedido;
          toast('Moto '+motoNum(_motoRec)+': '+(_modeloAntes||'(sin modelo)')+' → '+_modeloPedido,'success');
        } else {
          toast(!_puedeMotos
            ? 'No tienes permiso para corregir el modelo de una moto: el crédito sigue con "'+_modeloFinal+'"'
            : 'El crédito sigue con "'+_modeloFinal+'", que es el modelo de la moto '+motoNum(_motoRec), 'info');
        }
      }
      var _upd = {
        cli: WZ.nom||(existing&&existing.nombre)||S.creds[_ei].cli||'',
        // Sin esto, el cliente que se acababa de crear al editar quedaba suelto: el
        // credito seguia apuntando al viejo (punto 16, 22-sep-2026).
        clienteId: (existing && existing.id) || cliId || S.creds[_ei].clienteId || '',
        modelo: _modeloFinal,
        motoId: _newMotoId,
        // al enlazar la moto se quita la marca de "sin moto" (revisado el 22-sep-2026)
        motoPendiente: _newMotoId ? false : (S.creds[_ei].motoPendiente||false),
        // si la edicion cambia de moto, esta solicitud ya no creo la que queda apuntada
        motoCreadaEnSolicitud: (String(_newMotoId||'') === String(_oldMotoId||''))
          ? (S.creds[_ei].motoCreadaEnSolicitud || false) : false,
        marca: WZ.marca||S.creds[_ei].marca||'',
        vin: WZ.vin||S.creds[_ei].vin||'',
        color: WZ.color||S.creds[_ei].color||'',
        anio: WZ.anio||S.creds[_ei].anio||'',
        placa: _placaNueva,
        // si se reemplaza una placa que ya tenía, queda anotada la anterior
        ...((_placaCambio && placaClave(_placaAntesCred)) ? placaRastro(_placaAntesCred, 'Editar solicitud') : {}),
        serialMotor: WZ.serialMotor||S.creds[_ei].serialMotor||'',
        serialChasis: WZ.serialChasis||S.creds[_ei].serialChasis||'',
        gpsNum: WZ.gpsNum||S.creds[_ei].gpsNum||'',
        precio: WZ.precio||S.creds[_ei].precio||0,
        precioBaseReal: _finUpd.precioBaseReal,
        ini: _finUpd.ini,
        fin: _finUpd.fin,
        total: _finUpd.total,
        cuota: _finUpd.cuota,
        cuotaQ: _finUpd.cuotaQ,
        cuotaM: _finUpd.cuotaM,
        plazo: _finUpd.plazo,
        totalCuotas: _finUpd.totalCuotas,
        factor: _finUpd.factor,
        inicialPct: _finUpd.inicialPct,
        tasaMensual: _finUpd.tasaMensual,
        planModo: _finUpd.planModo,
        plan: _finUpd.plan,
        uso_moto: WZ.uso||S.creds[_ei].uso_moto||'',
        vendedorUid: WZ.vendedorUid||S.creds[_ei].vendedorUid||'',
        vendedorNombre: WZ.vendedorNombre||S.creds[_ei].vendedorNombre||'',
        notas: WZ.obs||S.creds[_ei].notas||'',
        conocio: WZ.conocio||S.creds[_ei].conocio||'',
        emp_tipo: WZ.emp||S.creds[_ei].emp_tipo||'',
        viv: WZ.viv||S.creds[_ei].viv||'', tdir: WZ.tdir||S.creds[_ei].tdir||'',
        estado_ubi: WZ.estado_ubi||S.creds[_ei].estado_ubi||'',
        ciudad_res: WZ.ciudad_res||S.creds[_ei].ciudad_res||'',
        dir_det: WZ.dir_det||S.creds[_ei].dir_det||'',
        dir_q: WZ.dir_q||S.creds[_ei].dir_q||'',
        empresa: WZ.empresa||S.creds[_ei].empresa||'',
        cargo: WZ.cargo||S.creds[_ei].cargo||'',
        ing: WZ.ing||S.creds[_ei].ing||0,
        ifam: WZ.ifam||S.creds[_ei].ifam||0,
        ant: WZ.ant||S.creds[_ei].ant||'',
        // sin dato queda vacio, no con la mejor respuesta (27-sep-2026)
        rem: WZ.rem||S.creds[_ei].rem||'',
        dep: WZ.dep||S.creds[_ei].dep||0,
        hist: WZ.hist||S.creds[_ei].hist||'',
        deuda: WZ.deuda||S.creds[_ei].deuda||'',
        banco: WZ.banco||S.creds[_ei].banco||'',
        banco_nm: WZ.banco_nm||S.creds[_ei].banco_nm||'',
        banco_cobro: WZ.banco_cobro||S.creds[_ei].banco_cobro||'',
        cuenta: WZ.cuenta||S.creds[_ei].cuenta||'',
        ahorro: WZ.ahorro||S.creds[_ei].ahorro||'',
        cashea: WZ.cashea||S.creds[_ei].cashea||'no',
        cashea_nivel: WZ.cashea_nivel||S.creds[_ei].cashea_nivel||'',
        fiador_tiene: WZ.fiador_tiene ? _wzFiadorValor() : (S.creds[_ei].fiador_tiene||''),
        // Al pasarlo a «Sin fiador» el fiador se quita del credito (21-nov-2026)
        ...(WZ.fiador_tiene === 'no'
          ? { fiador_nom:'', fiador_tel:'', fiador_ci:'', fiador_rel:'', fiador_rif:'', fiador_dir:'', fiador_ing:0, fiador_email:'' }
          : {
        fiador_nom: WZ.fiador_nom||S.creds[_ei].fiador_nom||'',
        fiador_tel: WZ.fiador_tel||S.creds[_ei].fiador_tel||'',
        fiador_ci: WZ.fiador_ci||S.creds[_ei].fiador_ci||'',
        fiador_rel: WZ.fiador_rel||S.creds[_ei].fiador_rel||'',
        fiador_rif: WZ.fiador_rif||S.creds[_ei].fiador_rif||'',
        fiador_dir: WZ.fiador_dir||S.creds[_ei].fiador_dir||'',
        fiador_ing: parseFloat(WZ.fiador_ing)||S.creds[_ei].fiador_ing||0,
        fiador_email: WZ.fiador_email||S.creds[_ei].fiador_email||'' }),
        r1n: WZ.r1n||S.creds[_ei].r1n||'', r1ci: WZ.r1ci||S.creds[_ei].r1ci||'',
        r1t: WZ.r1t||S.creds[_ei].r1t||'',
        r1r: WZ.r1r||S.creds[_ei].r1r||'', r1obs: WZ.r1obs||S.creds[_ei].r1obs||'',
        r2n: WZ.r2n||S.creds[_ei].r2n||'', r2ci: WZ.r2ci||S.creds[_ei].r2ci||'',
        r2t: WZ.r2t||S.creds[_ei].r2t||'',
        r2r: WZ.r2r||S.creds[_ei].r2r||'', r2obs: WZ.r2obs||S.creds[_ei].r2obs||'',
        documentos: (Array.isArray(WZ.documentos)&&WZ.documentos.length)?WZ.documentos:(S.creds[_ei].documentos||[]),
        docsCount: (Array.isArray(WZ.documentos)?WZ.documentos.length:(S.creds[_ei].docsCount||0)),
        impresion: WZ.impresion||S.creds[_ei].impresion||'',
        cashea_estado: WZ.cashea_estado||S.creds[_ei].cashea_estado||'',
        cashea_deuda: WZ.cashea_deuda||S.creds[_ei].cashea_deuda||'',
        cashea_monto: WZ.cashea_monto||S.creds[_ei].cashea_monto||0,
        cashea_cuotas_pend: WZ.cashea_cuotas_pend||S.creds[_ei].cashea_cuotas_pend||0,
        cashea_obs: WZ.cashea_obs||S.creds[_ei].cashea_obs||'',
        ..._casheaExtraDatos(S.creds[_ei]),
        ..._perfilExtraDatos(S.creds[_ei]),
        score: WZ.score||S.creds[_ei].score||0,
        concesionarioId: WZ.concesionarioId||S.creds[_ei].concesionarioId||'',
        f1: WZ.f1||S.creds[_ei].f1||'',
        f2: WZ.f2||S.creds[_ei].f2||'',
        f3: WZ.f3||S.creds[_ei].f3||'',
        f4: WZ.f4||S.creds[_ei].f4||'',
        f5: WZ.f5||S.creds[_ei].f5||'',
        // Solo wizardDraft: guardarlo ademas en wizardData duplicaba el peso
        // del credito en Firestore (el lector acepta cualquiera de los dos)
        wizardDraft: _wizardDraft
      };
      // El aviso de cambios ya se pregunto al principio de _wzGuardar, ANTES de tocar
      // el cliente y la moto (punto 16). Aqui ya no se pregunta: seria la segunda vez.
      // Actualizar cliente si hay datos nuevos
      if(existing && WZ.nom){
        var _cliUpd = {};
        if(WZ.nom) _cliUpd.nombre = WZ.nom;
        if(WZ.ci) _cliUpd.cedula = WZ.ci;
        if(WZ.tel) _cliUpd.tel = WZ.tel;
        if(WZ.wa) _cliUpd.wa = WZ.wa;
        if(WZ.email) _cliUpd.email = WZ.email;
        if(WZ.emp) _cliUpd.emp = WZ.emp;
        if(WZ.ing) _cliUpd.ing = WZ.ing;
        if(Object.keys(_cliUpd).length && DB.updateCliente) DB.updateCliente(existing.id, _cliUpd);
        else if(Object.keys(_cliUpd).length){ Object.assign(existing, _cliUpd); DB.saveCliente(existing); }
      }
      var _iniAntes = parseFloat(S.creds[_ei].ini)||0;
      Object.assign(S.creds[_ei], _upd);
      DB.updateCred(_editId, _upd);
      // La moto va donde va su crédito. 23-sep-2026, Adam viendo Concesionarios:
      // "EMPIRE Bello Monte 2 motos y 1 solo crédito... imposible, cada moto está
      // ligada a un crédito". M-004 se creó en una sede y después se le cambió a
      // BERA TRINIDAD: el crédito se mudó y su moto se quedó en la sede de antes. Una
      // sede quedaba con una moto que no es suya y la otra con un crédito sin moto.
      _wzMoverMotoConElCredito(S.creds[_ei]);
      // ── Re-vincular la moto para no dejarla huérfana ni con el cliente viejo ──
      // (el guardado de edición hacía return sin tocar la moto: si cambiaba el motoId,
      // la moto vieja quedaba con creditoId colgando = huérfana / "disponible").
      try{
        var _credEstado = S.creds[_ei].estado;
        var _credActivo = (_credEstado==='activo' || _credEstado==='mora');
        var _cliNombre = S.creds[_ei].cli || '';
        if(_oldMotoId && String(_oldMotoId)!==String(_newMotoId)){
          var _omi = S.motos.findIndex(function(x){return String(x.id)===String(_oldMotoId);});
          if(_omi>=0 && String(S.motos[_omi].creditoId||'')===String(_editId)){
            S.motos[_omi].estado='disponible'; S.motos[_omi].cliente=null; S.motos[_omi].creditoId=null;
            DB.saveMoto(S.motos[_omi]);
          }
        }
        if(_newMotoId){
          var _nmi = S.motos.findIndex(function(x){return String(x.id)===String(_newMotoId);});
          if(_nmi>=0){
            // No robarle la moto a OTRO credito activo: si ya esta asignada a
            // otro cliente vigente, avisamos y no la reasignamos.
            var _motoDeOtro = S.creds.some(function(x){
              return x.id!==_editId && !x.eliminado
                && x.estado!=='cancelado' && x.estado!=='recuperado' && x.estado!=='recuperada'
                && String(x.motoId)===String(_newMotoId);
            });
            if(_motoDeOtro){
              alert('⚠️ Esa moto ya está asignada a otro crédito activo.\n\n'
                  + 'No se cambió la moto de este crédito para no quitársela al otro cliente. '
                  + 'Verifica el número de moto.');
            } else {
              S.motos[_nmi].creditoId=_editId;
              S.motos[_nmi].cliente=_cliNombre;
              if(_credActivo && S.motos[_nmi].estado!=='financiada') S.motos[_nmi].estado='financiada';
              DB.saveMoto(S.motos[_nmi]);
            }
          }
        }
      }catch(_e){ console.warn('re-vinculo moto (edit):', _e && _e.message); }
      // (30-nov-2026) Una sola placa: la que quedó en el crédito va también a la ficha de su moto, con la
      // anterior anotada. Solo si la persona la cambió o escogió; dos placas que ya estaban distintas y que
      // nadie tocó se quedan como están.
      try{
        if(_placaCambio && typeof logActividad==='function') logActividad('placa_corregida','creditos',String(_editId),{antes:_placaAntesCred, ahora:_placaNueva, desde:'Editar solicitud'});
        var _placaRes = placaLlevarAMoto(S.creds[_ei], _placaQuiso);
        if(_placaRes.hecho) toast('Placa '+_placaNueva+': quedó también en la ficha de la moto '+motoNum(_placaRes.moto)+(_placaRes.antes ? ' (antes '+_placaRes.antes+')' : ''),'success');
        else if(_placaRes.porque==='otros') toast('La placa no se copió a la ficha de la moto '+motoNum(_placaRes.moto)+': esa moto también está en el crédito '+_placaRes.otros.map(function(x){ return x.id; }).join(', ')+'. Revísalo en «Reparar motos».','warn');
      }catch(_e){ console.warn('placa a la moto (edit):', _e && _e.message); }
      syncEstadoClientePorCredito && syncEstadoClientePorCredito(_editId);
      // Si cambio la inicial del plan, el pago registrado se ofrece corregir aqui mismo
      _wzOfrecerCorregirInicial(_editId, _iniAntes, parseFloat(_upd.ini)||0);
    }
    _wzClose();
    toast('Solicitud actualizada correctamente','success');
    if(typeof nav==='function') nav('creditos');
    return;
  }

  // Crear crédito — ID monotónico (no se recicla aunque haya eliminaciones)
  nextCredIdAsync().then(function(credId){
  var _finNew = _wzCredPlanFields(r, null);
  var _catNew = (typeof planCatalogoCampos==='function') ? planCatalogoCampos(_finNew.precioBaseReal, _finNew.ini, _finNew.plazo, _finNew.cuotaQ) : {};
  var newCred = {
    id: credId,
    cli: WZ.nom||(existing&&existing.nombre)||'',
    clienteId: cliId,
    modelo: WZ.motoModelo||'',
    motoId: WZ.motoInvId||null,
    marca: WZ.marca||'',
    vin: WZ.vin||'',
    color: WZ.color||'',
    anio: WZ.anio||'',
    placa: WZ.placa||'',
    serialMotor: WZ.serialMotor||'',
    serialChasis: WZ.serialChasis||'',
    gpsNum: WZ.gpsNum||'',
    precio: WZ.precio||0,
    precioBaseReal: _finNew.precioBaseReal,
    ini: _finNew.ini,
    fin: _finNew.fin,
    total: _finNew.total,
    cuota: _finNew.cuota,
    cuotaQ: _finNew.cuotaQ,
    cuotaM: _finNew.cuotaM || _finNew.cuotaQ*2,
    plazo: _finNew.plazo,
    totalCuotas: _finNew.totalCuotas,
    factor: _finNew.factor,
    inicialPct: _finNew.inicialPct,
    tasaMensual: _finNew.tasaMensual,
    planModo: _finNew.planModo,
    plan: _finNew.plan,
    // 14-oct-2026: si la cuota se aparto de la formula del catalogo (planCatalogoCampos)
    apyCatalogo: _catNew.apyCatalogo || null,
    cuotaFormula: _catNew.cuotaFormula || null,
    cuotaEditada: !!_catNew.cuotaEditada,
    frecuencia: 'quincenal',
    fecha: hoyLocalISO(),
    // 24-sep-2026, Adam: la aprobacion se hace por WhatsApp ANTES de crear la solicitud,
    // asi que el credito nace activo. Solo las del vendedor de concesionario (externo)
    // pasan por la bandeja de Aprobaciones.
    estado: ((S.currentUser&&S.currentUser.rol)==='Vendedor Concesionario') ? 'pendiente_revision' : 'activo',
    // Lo que el vendedor contesto en el paso 3: la cuenta donde entro la inicial. Si la
    // solicitud pasa por Aprobaciones, ahi sale precargada y quien aprueba solo confirma.
    inicialCuenta: WZ.iniMetodo||'', inicialRef: WZ.iniRef||'',
    ...(_wzIniPartes(_finNew.ini) ? { inicialPartes: _wzIniPartes(_finNew.ini).map(function(p){ return { cuenta:p.cuenta, monto:p.monto, ref:p.ref }; }) } : {}),
    impresionVendedor: WZ.impresion||'',
    pagado: 0,
    mora: 0,
    cobrador: (function(){ var l = getCobradoresList(); return (l && l[0]) || 'Admin'; })(),
    score_indexa: WZ.score||0,
    f1:WZ.f1, f2:WZ.f2, f3:WZ.f3, f4:WZ.f4, f5:WZ.f5,
    // El score del dia de la aprobacion, con los datos con que salio. No se recalcula
    // nunca: el del cliente si cambia con el tiempo, este es la foto de ese dia.
    score_aprobacion: WZ.score||0,
    score_aprobacion_fecha: new Date().toISOString(),
    score_input: WZ.scoreInput||null,
    emp_tipo: WZ.emp||'',
    uso_moto: WZ.uso||'',
    notas: WZ.obs||'',
    concesionarioId: (WZ.concesionarioId !== undefined ? WZ.concesionarioId : _concDefaultId()),
    // 23-sep-2026, Adam: "en el tema de las comisiones no se estan guardando... tiene
    // que agarrar predeterminado al usuario que esta creando el credito".
    // El nombre ya caia en quien lo creo, pero el UID no: si el vendedor no tocaba el
    // desplegable —y nadie lo toca cuando ya sale su nombre— el credito se guardaba
    // sin vendedor identificado. Ahora los dos caen en quien lo esta creando.
    vendedorUid: WZ.vendedorUid || (S.currentUser&&S.currentUser.uid) || '',
    vendedorNombre: WZ.vendedorNombre || (S.currentUser&&S.currentUser.nombre) || '',
    creadoPor: (S.currentUser&&S.currentUser.nombre)||'Admin',
    creado: new Date().toISOString(),
    contratoFirmado: false,
    // Solo wizardDraft: duplicarlo en wizardData doblaba el peso del credito
    wizardDraft: _wizardDraft,
    // ── Paso 2: Residencia ──
    viv: WZ.viv||'', tdir: WZ.tdir||'',
    estado_ubi: WZ.estado_ubi||'', ciudad_res: WZ.ciudad_res||'',
    dir_det: WZ.dir_det||'', dir_q: WZ.dir_q||'',
    // ── Paso 2: Empleo e ingresos ──
    empresa: WZ.empresa||'', cargo: WZ.cargo||'',
    ing: WZ.ing||0, ifam: WZ.ifam||0,
    ant: WZ.ant||'', rem: WZ.rem||'',
    dep: WZ.dep||0,
    // ── Paso 2: Historial ── (sin dato queda vacio, 27-sep-2026)
    hist: WZ.hist||'', deuda: WZ.deuda||'',
    banco: WZ.banco||'', banco_nm: WZ.banco_nm||'',
    banco_cobro: WZ.banco_cobro||'', cuenta: WZ.cuenta||'',
    ahorro: WZ.ahorro||'',
    // ── Paso 2: Cashea ── (sin los 12 datos que se quitaron el 27-sep-2026)
    cashea: WZ.cashea||'', cashea_nivel: WZ.cashea_nivel||'',
    cashea_estado: WZ.cashea_estado||'', cashea_deuda: WZ.cashea_deuda||'',
    cashea_monto: WZ.cashea_monto||0, cashea_cuotas_pend: WZ.cashea_cuotas_pend||0,
    cashea_obs: WZ.cashea_obs||'',
    ..._casheaExtraDatos(),
    ..._perfilExtraDatos(),
    // ── Paso 2: Fiador ──
    fiador_tiene: _wzFiadorValor(), fiador_nom: _wzFiadorDato('fiador_nom'),   // 'si' solo con telefono (revision del 27-sep); con «Sin fiador», vacio (21-nov)
    fiador_tel: _wzFiadorDato('fiador_tel'), fiador_ci: _wzFiadorDato('fiador_ci'), fiador_rel: _wzFiadorDato('fiador_rel'),
    fiador_rif: _wzFiadorDato('fiador_rif'), fiador_dir: _wzFiadorDato('fiador_dir'), fiador_email: _wzFiadorDato('fiador_email'), fiador_ing: parseFloat(_wzFiadorDato('fiador_ing'))||0,
    riesgo_avisos: _wzRiesgoAvisosGuardar(),   // avisos de fiador repetido / cliente con credito que se aceptaron (7-oct-2026)
    // ── Paso 2: Referencias ──
    r1n: WZ.r1n||'', r1ci: WZ.r1ci||'', r1t: WZ.r1t||'', r1r: WZ.r1r||'', r1obs: WZ.r1obs||'',
    r2n: WZ.r2n||'', r2ci: WZ.r2ci||'', r2t: WZ.r2t||'', r2r: WZ.r2r||'', r2obs: WZ.r2obs||'',
    // ── Paso 2: Documentos y notas ──
    documentos: WZ.documentos||[], docsCount: WZ.docsCount||0,
    impresion: WZ.impresion||'',
    conocio: WZ.conocio||''
  };
  // (2-dic-2026) El crédito nace con el SELLO de su contrato (logic/contratos-ga.js): así, cuando llegue
  // otro contrato o le cambien la fecha, este sigue imprimiendo el suyo. Las solicitudes que van a
  // Aprobaciones todavía no se firman: reciben el sello el día que se aprueban.
  if(newCred.estado !== 'pendiente_revision' && typeof _gaSelloNuevo === 'function'){
    var _selloCtr = _gaSelloNuevo(newCred.fecha);
    if(_selloCtr) Object.assign(newCred, _selloCtr);
  }
  S.creds.push(newCred);
  // Alta con candado: si el numero ya esta ocupado NO lo pisamos. Antes, un
  // set() sobre un ID existente borraba la venta de otro cliente sin avisar
  // (paso con CRED-271 y CRED-313). Ahora se rechaza y se avisa.
  //
  // IMPORTANTE: TODO el post-proceso (moto, inicial, movimiento) va DENTRO del
  // .then — solo corre si el credito se guardo de verdad. Si corriera pase lo
  // que pase (como antes), una colision dejaria moto/pago/movimiento huerfanos
  // y ademas un saveCred() suelto pisaria al credito ganador. Eso reabria justo
  // el bug de CRED-271/313 por la ruta de moto de catalogo.
  DB.crearCred(newCred).then(function(){
    _altaCreditoContinuar();
  }).catch(function(e){
    var i = S.creds.findIndex(function(x){ return x === newCred; });
    if(i >= 0) S.creds.splice(i, 1);   // fuera de la lista: nunca se guardo
    if(!e || e.code !== 'ID_OCUPADO'){
      console.error('crear credito:', e && e.message);
      alert('No se pudo guardar el crédito (problema de conexión).\n\n👉 Dale a GUARDAR otra vez.');
      if(btn){ btn.textContent='Guardar Solicitud'; btn.disabled=false; }
      if(typeof window!=='undefined') window._saveMEnCurso = false;
      return;
    }
    if(typeof logActividad==='function') logActividad('credito_colision','creditos',newCred.id,{cliente:newCred.cli});
    alert('✅ Tranquilo, no se dañó nada.\n\n'
        + 'Otra persona guardó una venta al mismo tiempo y se cruzaron los números, '
        + 'así que esta todavía no se guardó.\n\n'
        + '👉 Dale a GUARDAR otra vez y listo — el sistema le pone un número nuevo solo.');
    if(btn){ btn.textContent='Guardar Solicitud'; btn.disabled=false; }
    if(typeof window!=='undefined') window._saveMEnCurso = false;
  });

  // Todo lo que sigue solo se ejecuta si el credito se guardo (crearCred OK).
  function _altaCreditoContinuar(){
  if(typeof logActividad==='function') logActividad('credito_creado','creditos',newCred.id,{cliente:newCred.cli, modelo:newCred.modelo||'', total:newCred.total||newCred.fin||0, avisos:(newCred.riesgo_avisos||[]).join(' | ')});

  // Marcar moto como financiada o crearla desde catálogo
  if(WZ.motoInvId){
    var mi = S.motos.findIndex(function(m){ return String(m.id)===String(WZ.motoInvId); });
    if(mi>=0){
      S.motos[mi].estado='financiada';
      S.motos[mi].cliente=((existing&&existing.nombre)||WZ.nom);
      // El VIN de la moto del inventario NO se pisa con lo que se escribio en el
      // asistente: un caracter mal tecleado borraba el VIN bueno sin dejar rastro.
      // Solo se rellena si la moto no tiene uno de verdad (punto 29, 22-sep-2026).
      if(WZ.vin && (typeof _datoReal==='function' ? !_datoReal(S.motos[mi].vin) : !S.motos[mi].vin)) S.motos[mi].vin=WZ.vin;
      if(WZ.color) S.motos[mi].color=WZ.color;
      if(placaClave(WZ.placa)){   // un «N/A» o un «—» escritos en la casilla no pisan la placa de la moto
        // (30-nov-2026) si reemplaza una placa que la moto ya tenía, queda anotada la anterior
        var _plAntesMoto = S.motos[mi].placa||'';
        if(placaClave(_plAntesMoto) && placaClave(_plAntesMoto) !== placaClave(WZ.placa)){
          Object.assign(S.motos[mi], placaRastro(_plAntesMoto, 'crédito '+newCred.id));
          if(typeof logActividad==='function') logActividad('placa_corregida','motos',String(S.motos[mi].id),{antes:_plAntesMoto, ahora:WZ.placa, credito:newCred.id, desde:'solicitud nueva'});
        }
        S.motos[mi].placa=WZ.placa;
      }
      if(WZ.marca) S.motos[mi].marca=WZ.marca;
      if(WZ.anio) S.motos[mi].anio=WZ.anio;
      if(WZ.serialMotor) S.motos[mi].serialMotor=WZ.serialMotor;
      if(WZ.serialChasis) S.motos[mi].serialChasis=WZ.serialChasis;
      if(WZ.gpsNum) S.motos[mi].gpsNum=WZ.gpsNum;
      // Si la moto del inventario tenía concesionarioId, el crédito lo hereda
      if(S.motos[mi].concesionarioId && !newCred.concesionarioId){
        newCred.concesionarioId = S.motos[mi].concesionarioId;
        DB.updateCred(newCred.id, { concesionarioId: newCred.concesionarioId });
      }
      DB.saveMoto(S.motos[mi]);
    }
  } else if(WZ.motoModelo){
    // Numero de moto ATOMICO (igual que el credito). Antes se calculaba con
    // Math.max local: dos ventas simultaneas tomaban el mismo numero y una
    // pisaba a la otra (asi desaparecio la moto de Bastidas). Con
    // nextMotoIdAsync + crearMoto (candado) eso ya no pasa.
    // Los datos de la moto se copian AHORA, no dentro del .then: el numero de moto
    // tarda, y si mientras tanto se abria otra solicitud, WZ ya era de la otra y la
    // moto salia con datos mezclados (punto 23, 21-sep-2026).
    var _mDatos = {
        modelo:WZ.motoModelo||'',
        precio:parseFloat(WZ.precio)||0,
        precioBaseReal:r.precioBaseReal||parseFloat(WZ.precio)||0,
        planModo:r.mode||'global',
        marca:WZ.marca||'',
        color:WZ.color||'',
        anio:WZ.anio||'',
        vin:WZ.vin||'',
        placa:WZ.placa||'',
        serialMotor:WZ.serialMotor||'',
        serialChasis:WZ.serialChasis||'',
        gpsNum:WZ.gpsNum||'',
        estado:'financiada',
        cliente:((existing&&existing.nombre)||WZ.nom)||null,
        gps:false,
        notas:'Creada automáticamente desde catálogo al registrar financiamiento '+credId,
        // Marca de quien la creo: solo si la creo ESTA solicitud se puede devolver su
        // compra al rechazarla (una moto que ya estaba en inventario se pago de verdad)
        creadaEnCredito: credId,
        creditoId: credId,
        ini:r.ini,
        fin:r.fin,
        total:r.total,
        cuotaQ:r.cuotaQ,
        cuotaM:r.cuotaM||r.cuotaQ*2,
        totalPagado:r.totalPagado||0,
        concesionarioId: newCred.concesionarioId || _concDefaultId()
    };
    var _mPagos = (WZ._pagosMoto && WZ._pagosMoto.length) ? WZ._pagosMoto.slice() : null;
    var _mFecha = newCred.fecha;
    var _mCredId = newCred.id;
    nextMotoIdAsync().then(function(newMotoId){
      var motoInvNueva = Object.assign({ id:newMotoId }, _mDatos);
      // marca interna (no se guarda en la base): sirve para sacarla de memoria si falla
      Object.defineProperty(motoInvNueva, '_enCreacion', { value:_mCredId, enumerable:false, configurable:true });
      S.motos.push(motoInvNueva);
      return DB.crearMoto(motoInvNueva).then(function(){
        newCred.motoId = motoInvNueva.id;
        newCred.motoCreadaEnSolicitud = true;
        newCred.motoPendiente = false;
        delete motoInvNueva._enCreacion;
        DB.updateCred(_mCredId, { motoId: motoInvNueva.id, motoPendiente: false, motoCreadaEnSolicitud: true });
        // ── Crear egresos + movimientos por la compra de la moto (catálogo) ──
        if(_mPagos){
          // Numeros de gasto reservados en el contador, no calculados en memoria (punto 30)
          nextEgresoIdsAsync(_mPagos.length).then(function(_ids){
            _mpagoCrearGastos(motoInvNueva, _mPagos, {fecha: _mFecha, ids: _ids});
          }).catch(function(){ _mpagoCrearGastos(motoInvNueva, _mPagos, {fecha: _mFecha}); });
        }
      });
    }).catch(function(e){
      // El credito ya quedo guardado. Antes esto solo salia en la consola y nadie se
      // enteraba: el credito quedaba sin moto y sin su gasto (punto 22, 21-sep-2026).
      // Ahora se avisa, se deja marcado en el credito y se anota en la bitacora.
      console.error('crear moto catálogo:', e && (e.code||e.message));
      // La moto se habia metido en memoria antes de guardarla: si no se guardo, fuera
      // (si no, se ve en Inventario y su numero puede pisar a una real)
      var _mIdx = (S.motos||[]).findIndex(function(m){ return m && m._enCreacion === _mCredId; });
      if(_mIdx>=0) S.motos.splice(_mIdx,1);
      try{ DB.updateCred(_mCredId, { motoPendiente: true }); }catch(_e){}
      var _c = (S.creds||[]).find(function(x){ return x.id===_mCredId; });
      if(_c) _c.motoPendiente = true;
      if(typeof logActividad==='function') logActividad('credito_sin_moto','creditos',_mCredId,{error:String((e&&(e.code||e.message))||e)});
      toast('El crédito '+_mCredId+' se guardó, pero la moto NO se pudo crear: enlázala desde Inventario y registra su compra','error');
    });
  }

  // Si el crédito quedó como pendiente_revision (Vendedor Concesionario),
  // NO crear pago de inicial ni movimientos — eso se hará al aprobar
  if(newCred.estado === 'pendiente_revision'){
    if(typeof pgMobileSalesComplete==='function')pgMobileSalesComplete(newCred);
    _wzClose();
    toast('Solicitud '+credId+' enviada a aprobación','success');
    if(typeof _sidebarSyncAprobaciones==='function') try{ _sidebarSyncAprobaciones(); }catch(_e){}
    if(typeof nav==='function') nav((typeof hasModuleAccess==='function' && hasModuleAccess('aprobaciones')) ? 'aprobaciones' : 'creditos');
    return;
  }

  // Registrar la inicial también en Pagos
  // Se eligio en el paso 3: al guardar ya no esta en pantalla (23-sep-2026)
  var iniMetodo = ($('wz_ini_metodo')&&$('wz_ini_metodo').value) || WZ.iniMetodo || '';
  var iniRef = ($('wz_ini_ref')&&$('wz_ini_ref').value) || WZ.iniRef || '';
  // Una parte por cada forma de pago (21-oct-2026); sin partes, toda la inicial en la cuenta de arriba
  var _partesIni = _wzIniPartes(r.ini) || [{ cuenta: iniMetodo, monto: r.ini, ref: iniRef }];
  _partesIni[0].cuenta = _partesIni[0].cuenta || iniMetodo; _partesIni[0].ref = _partesIni[0].ref || iniRef;
  _partesIni.forEach(function(parte, _ip){
  var pagoIniId = 'PAG-'+Date.now()+'-'+Math.floor(Math.random()*10000)+(_ip ? '-'+_ip : '');
  var pagoIni = {
    id:pagoIniId,
    cli:newCred.cli,
    cred:credId,
    fecha:newCred.fecha,
    monto:parte.monto,
    metodo:parte.cuenta,
    cuenta:parte.cuenta,
    cobrador:(S.currentUser&&S.currentUser.nombre)||'Admin',
    referencia:parte.ref||'',
    estado:'confirmado',
    tipoOperacion:'inicial_credito',
    esInicial:true,
    ...(_partesIni.length > 1 ? { parteInicial: (_ip+1)+' de '+_partesIni.length } : {}),
    realizadoPor:(S.currentUser&&S.currentUser.nombre)||'Admin',
    tasaBs:window._tasaBsGlobal||1,
    concesionarioId: newCred.concesionarioId || _concDefaultId()
  };
  S.pagos.push(pagoIni);
  DB.savePago(pagoIni);

  // Movimiento de inicial
  var movIni = {
    id:'MOV-'+Date.now()+'-'+Math.floor(Math.random()*10000)+(_ip ? '-'+_ip : ''),
    tipo:'deposito',
    tipoOperacion:'inicial_credito',
    conceptoPago:pagoIniId,
    creditoId:credId,
    conceptoCredito:credId,
    concepto:'Inicial · '+newCred.cli+' · '+credId+' ('+newCred.modelo+')'+(_partesIni.length > 1 ? ' · parte '+(_ip+1)+' de '+_partesIni.length : ''),
    monto:parte.monto,
    cuentaDestino:parte.cuenta,
    fecha:newCred.fecha,
    referencia:parte.ref||'',
    realizadoPor:(S.currentUser&&S.currentUser.nombre)||'Admin',
    hora:new Date().toLocaleTimeString('es-VE',{hour:'2-digit',minute:'2-digit',hour12:false})
  };
  S.movimientos.push(movIni);
  DB.saveMovimiento(movIni);
  });

  if(typeof pgMobileSalesComplete==='function')pgMobileSalesComplete(newCred);
  _wzClose();
  nav('creditos');
  toast(' Solicitud creada · '+credId+' · Inicial '+fmt(r.ini)+' → '+_partesIni.map(function(p){ return _partesIni.length > 1 ? fmt(p.monto)+' '+p.cuenta : p.cuenta; }).join(' + '),'success');
  }   // ← fin de _altaCreditoContinuar (solo corre si crearCred tuvo exito)
  }).catch(function(e){   // no se pudo reservar el numero: NO creamos nada
    console.error('reservar numero de credito:', e);
    alert('No se pudo reservar el número del crédito.\n\n'
        + 'NO se guardó nada y NO se sobrescribió ninguna venta. '
        + 'Revisa tu conexión y presiona Guardar otra vez.');
    if(btn){ btn.textContent='Guardar Solicitud'; btn.disabled=false; }
    if(typeof window!=='undefined') window._saveMEnCurso = false;
  });
  }); // end nextClienteIdAsync
}

// ══════════════════════════════════════════
// CRÉDITO MODAL (original — se mantiene para edición)
// ══════════════════════════════════════════
function cancelarCred(credId){
  if(!requireDeletePermission()) return;
  var c = S.creds.find(function(x){return x.id===credId;}); if(!c) return;
  window._cancelCredId = credId;
  window._cancelCredModo = 'mantener';
  setMicon('eliminar'); $('mtt').textContent='Eliminar Crédito'; $('msb').textContent='El registro quedará auditado';
  $('modal-box').className='modal';
  $('mbd').innerHTML = '<div style="text-align:left;padding:10px 0">'
    +'<div style="text-align:center;font-size:42px;margin-bottom:10px">FIN</div>'
    +'<div style="text-align:center;font-size:15px;font-weight:800">¿Cómo quieres eliminar el crédito '+c.id+'?</div>'
    +'<div style="text-align:center;color:var(--ink3);font-size:13px;margin-top:6px">'+c.cli+' · '+c.modelo+' · '+fmt(getCreditoPagosConfirmados(c))+' cobrados</div>'
    +'<div style="margin-top:14px;display:grid;gap:10px">'
    +'<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line);border-radius:10px;cursor:pointer">'
    +'<input type="radio" name="del_cred_modo" value="mantener" checked onchange="window._cancelCredModo=this.value">'
    +'<div><div style="font-weight:800">Eliminar pero seguir contando pagos y cuentas</div>'
    +'<div style="font-size:12px;color:var(--ink3);margin-top:4px">El crédito pasa a cancelado y la moto vuelve al inventario, pero los pagos y movimientos en Cuentas permanecen para trazabilidad operativa.</div></div></label>'
    +'<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line);border-radius:10px;cursor:pointer">'
    +'<input type="radio" name="del_cred_modo" value="completo" onchange="window._cancelCredModo=this.value">'
    +'<div><div style="font-weight:800">Eliminar por completo</div>'
    +'<div style="font-size:12px;color:var(--ink3);margin-top:4px">Además de cancelar el crédito, los pagos ligados a este crédito y sus movimientos en Cuentas también se marcan como eliminados. El registro queda auditado.</div></div></label>'
    +'</div>'
    +'<div style="margin-top:10px;padding:9px;background:var(--ambers);border-radius:8px;font-size:12px;color:var(--ink)">'
    +' En ambos casos el crédito no se borra de la base: queda con trazabilidad de quién lo eliminó, cuándo y por qué.</div></div>';
  $('mft').innerHTML='<button class="btn btn-g" onclick="closeM()">Cancelar</button>'
    +'<button class="btn btn-d" onclick="auditarYEliminarCred()">Confirmar eliminación</button>';
  $('ov').style.display='flex';
}

function auditarYEliminarCred(){
  if(!requireDeletePermission()) return;
  var credId = window._cancelCredId;
  var c = S.creds.find(function(x){return x.id===credId;}); if(!c) return;
  closeM();
  confirmarEliminacion({
    titulo:'Eliminar Crédito',
    descripcion:'Crédito '+c.id+' · '+c.cli+' · '+c.modelo,
    onConfirm:function(audit){
      ejecutarDelCred(audit);
    }
  });
}

function marcarPagosYCuentasCreditoEliminados(credId, motivo){
  var ahora = new Date().toISOString();
  var actor = (S.currentUser&&S.currentUser.nombre)||'Admin';
  (S.pagos||[]).forEach(function(p){
    if(!p || p.eliminado || p.cred!==credId) return;
    p.eliminado = true;
    p.eliminadoModo = 'completo';
    p.mantenerEnAmortizacion = false;
    p.eliminadoPor = actor;
    p.eliminadoPorUid = (S.currentUser&&S.currentUser.uid)||'';
    p.eliminadoEn = ahora;
    if(motivo) p.eliminadoRazon = motivo;
    DB.savePago(p);
  });
  (S.movimientos||[]).forEach(function(m){
    if(!m || m.eliminado) return;
    var mismoCredito = _movEsDelCredito(m, credId);   // por numero completo (punto 19)
    if(!mismoCredito) return;
    m.eliminado = true;
    m.eliminadoPor = actor;
    m.eliminadoEn = ahora;
    if(motivo) m.eliminadoRazon = motivo;
    DB.saveMovimiento(m);
  });
}

// ═══════════════════════════════════════════════════════════════════════
// RESTAURAR CRÉDITO ARCHIVADO
// Revierte cancelación: el crédito vuelve a 'activo' o 'completado' según
// corresponda, la moto regresa a 'financiada', y si se eliminaron en modo
// completo los pagos/movimientos ligados se restauran también.
// ═══════════════════════════════════════════════════════════════════════
function restaurarCred(credId){
  if(!requireDeletePermission()) return;
  var c = S.creds.find(function(x){return x.id===credId;});
  if(!c){ toast('Crédito no encontrado','error'); return; }
  if(c.estado!=='cancelado' && c.estado!=='recuperado' && c.estado!=='recuperada'){
    toast('Este crédito no está archivado','info'); return;
  }
  var modoOriginal = c.eliminadoModo || 'mantener';
  var pagosEliminadosLigados = (S.pagos||[]).filter(function(p){
    return p && p.eliminado && p.cred===credId && p.eliminadoModo==='completo';
  });

  setMicon('restaurar'); $('mtt').textContent='Restaurar Crédito'; $('msb').textContent=c.id+' · '+c.cli;
  $('modal-box').className='modal';
  $('mbd').innerHTML = '<div style="text-align:center;padding:12px 0">'
    +'<div style="font-size:42px;margin-bottom:10px;color:var(--p1)"></div>'
    +'<div style="font-size:15px;font-weight:800;margin-bottom:6px">¿Restaurar el crédito '+c.id+'?</div>'
    +'<div style="color:var(--ink3);font-size:13px;margin-bottom:14px">'+c.cli+' · '+c.modelo+'</div>'
    +'<div style="background:var(--gs);border:1px solid var(--rim2);border-radius:10px;padding:12px;text-align:left;font-size:12.5px;color:var(--ink2);line-height:1.55">'
    +'Al restaurar:<br>'
    +'• El crédito vuelve a estado <strong>activo</strong> (o <strong>completado</strong> si ya tenía todas las cuotas pagadas).<br>'
    +'• La moto asociada regresa a <strong>financiada</strong>.<br>'
    + (pagosEliminadosLigados.length>0
       ? '• Se restaurarán <strong>'+pagosEliminadosLigados.length+' pago(s)</strong> y sus movimientos en Cuentas que se habían eliminado con el crédito.<br>'
       : '')
    +'• Se guarda auditoría de quién lo restauró y cuándo.'
    +'</div></div>';
  $('mft').innerHTML = '<button class="btn btn-g" onclick="closeM()">Cancelar</button>'
    +'<button class="btn btn-p" onclick="ejecutarRestaurarCred(\''+credId+'\')">Confirmar restauración</button>';
  $('ov').style.display='flex';
}

function ejecutarRestaurarCred(credId){
  var c = S.creds.find(function(x){return x.id===credId;});
  if(!c){ closeM(); toast('Crédito no encontrado','error'); return; }
  var ahora = new Date().toISOString();
  var actor = (S.currentUser&&S.currentUser.nombre)||'Admin';

  // 1) Determinar estado nuevo: si todas las cuotas estaban pagadas → completado, sino → activo
  var totalCuotas = getCreditoTotalCuotas(c);
  var pagadas = parseInt(c.pagado,10)||0;
  // Una SOLICITUD rechazada vuelve a la cola de aprobaciones, no a credito activo: si no,
  // empezaba a cobrar cuotas sin haber pasado por Aprobaciones ni registrado la inicial
  // (revisado el 22-sep-2026).
  // Solo vuelve a la cola de aprobaciones la solicitud que se cancelo POR un rechazo y
  // que nunca se aprobo. Un credito que vivio activo no puede volver a "pendiente".
  var _vieneDeRechazo = !!c.rechazadoEn && !c.aprobadoEn && c.estado === 'cancelado';
  var nuevoEstado = _vieneDeRechazo ? 'pendiente_revision'
    : ((pagadas>=totalCuotas && totalCuotas>0) ? 'completado' : 'activo');

  // 2) Restaurar el crédito
  c.estado = nuevoEstado;
  c.eliminado = false;
  c.restauradoPor = actor;
  c.restauradoPorUid = (S.currentUser&&S.currentUser.uid)||'';
  c.restauradoEn = ahora;
  // Conservamos el historial de cancelación como auditoría, no lo borramos
  DB.updateCred(credId, {
    estado: nuevoEstado,
    eliminado: false,
    restauradoPor: c.restauradoPor,
    restauradoPorUid: c.restauradoPorUid,
    restauradoEn: c.restauradoEn
  });

  // 3) Restaurar la moto → financiada (si existe y estaba recuperada)
  var _gastosMotoRest = 0;
  if(c.motoId){
    var mi = S.motos.findIndex(function(x){return String(x.id)===String(c.motoId);});
    if(mi>=0){
      // ¿La moto ya es de otro credito vivo? Entonces no se le quita (revisado 22-sep-2026)
      var _otroDueno = (S.creds||[]).find(function(x){
        return x && !x.eliminado && String(x.id)!==String(c.id) && String(x.motoId)===String(c.motoId)
          && (x.estado==='activo' || x.estado==='mora' || x.estado==='pendiente_revision');
      });
      if(_otroDueno){
        toast('La moto '+motoNum(c.motoId)+' ya es del crédito '+_otroDueno.id+': el crédito se restauró sin moto','info');
        c.motoId = null; c.motoPendiente = true;
        DB.updateCred(credId, { motoId: null, motoPendiente: true });
      } else {
        // Solo se vuelve a registrar la compra si la moto salio POR el rechazo de ESTE
        // credito: si la borraron por otra razon, ese dinero no le corresponde.
        var _salioPorEsteRechazo = S.motos[mi].eliminado
          && String(S.motos[mi].eliminadoRazon||'').indexOf('Solicitud rechazada') === 0
          && (String(S.motos[mi].creadaEnCredito||'') === String(c.id)
              || (!!c.rechazadoEn && String(S.motos[mi].eliminadoEn||'') === String(c.rechazadoEn)));
        if(_salioPorEsteRechazo && typeof _motoRestaurarConGastos==='function'){
          var _rm = _motoRestaurarConGastos(S.motos[mi]) || {};
          _gastosMotoRest = _rm.egRest || 0;
        }
        if(!S.motos[mi].eliminado){
          S.motos[mi].estado = 'financiada';
          S.motos[mi].cliente = c.cli;
          S.motos[mi].creditoId = c.id;
          DB.saveMoto(S.motos[mi]);
        } else {
          toast('La moto '+motoNum(c.motoId)+' está eliminada por otra razón: revísala en Inventario','info');
        }
      }
    }
  }

  // 4) Si se eliminaron en modo completo, restaurar pagos y movimientos ligados
  var pagosRest = 0, movsRest = 0;
  (S.pagos||[]).forEach(function(p){
    if(!p || !p.eliminado || p.cred!==credId) return;
    if(p.eliminadoModo!=='completo') return;
    p.eliminado = false;
    p.restauradoPor = actor;
    p.restauradoEn = ahora;
    delete p.eliminadoModo;
    DB.savePago(p);
    pagosRest++;
  });
  (S.movimientos||[]).forEach(function(m){
    if(!m || !m.eliminado) return;
    var mismoCredito = _movEsDelCredito(m, credId);   // por numero completo (punto 19)
    if(!mismoCredito) return;
    m.eliminado = false;
    m.restauradoPor = actor;
    m.restauradoEn = ahora;
    DB.saveMovimiento(m);
    movsRest++;
  });

  syncTodosEstadosClientes();
  closeM();
  nav('creditos');
  var detalle = pagosRest>0 ? ' ('+pagosRest+' pago(s) y '+movsRest+' movimiento(s) restaurados)' : '';
  if(_gastosMotoRest>0) detalle += ' · se volvió a registrar la compra de la moto y se anuló su reverso';
  toast('✓ Crédito '+credId+' restaurado a '+nuevoEstado+detalle,'success');
}

function ejecutarDelCred(audit){
  var credId = window._cancelCredId; if(!credId) return;
  var modo = (window._cancelCredModo==='completo') ? 'completo' : 'mantener';
  var ci = S.creds.findIndex(function(x){return x.id===credId;});
  if(ci>=0){
    if(typeof logActividad==='function') logActividad('credito_eliminado','creditos',credId,{cliente:S.creds[ci].cli, modo:modo, razon:(audit&&audit.eliminadoRazon)||''});
    S.creds[ci].estado='cancelado';
    S.creds[ci].canceladoPor = (S.currentUser&&S.currentUser.nombre)||'Admin';
    S.creds[ci].canceladoEn = new Date().toISOString();
    S.creds[ci].canceladoRazon= (audit&&audit.eliminadoRazon)||'Sin especificar';
    S.creds[ci].canceladoNotas= '';
    S.creds[ci].eliminadoModo = modo;
    if(audit) Object.assign(S.creds[ci], audit);
    // El financiamiento debe seguir visible como cancelado en la tabla.
    // Aunque se audite la eliminación y se borren pagos/cuentas en modo completo,
    // el crédito NO debe marcarse como eliminado lógico para no desaparecer del listado.
    S.creds[ci].eliminado = false;
    DB.updateCred(credId,{
      estado:'cancelado',
      canceladoPor:S.creds[ci].canceladoPor,
      canceladoEn:S.creds[ci].canceladoEn,
      canceladoRazon:S.creds[ci].canceladoRazon,
      canceladoNotas:S.creds[ci].canceladoNotas,
      eliminado: false,
      eliminadoPor: audit&&audit.eliminadoPor,
      eliminadoPorUid: audit&&audit.eliminadoPorUid,
      eliminadoEn: audit&&audit.eliminadoEn,
      eliminadoRazon: audit&&audit.eliminadoRazon,
      eliminadoModo: modo
    });

    if(modo==='completo'){
      marcarPagosYCuentasCreditoEliminados(credId, 'Financiamiento eliminado por completo: '+S.creds[ci].canceladoRazon);
    }

    var mi = S.motos.findIndex(function(x){return String(x.id)===String(S.creds[ci].motoId);});
    if(mi>=0 && (S.motos[mi].estado==='financiada' || S.motos[mi].estado==='recuperada')){
      // Si OTRA venta activa usa esta misma moto, no la tocamos: es de ese credito.
      var motoDeOtro = S.creds.some(function(x){
        return x.id!==credId && !x.eliminado
          && x.estado!=='cancelado' && x.estado!=='recuperado' && x.estado!=='recuperada'
          && String(x.motoId)===String(S.creds[ci].motoId);
      });
      if(!motoDeOtro){
        // Cancelar un credito NO es recuperar la moto. Vuelve al inventario como
        // DISPONIBLE, que es justo lo que promete el dialogo. Antes se marcaba
        // 'recuperada' y eso creaba motos "recuperadas" fantasma al limpiar
        // duplicados. Una recuperacion real (el cliente no pago y se quito la moto)
        // se marca a mano en el modulo de Motos.
        S.motos[mi].estado='disponible';
        S.motos[mi].cliente=null;
        S.motos[mi].creditoId=null;
        DB.saveMoto(S.motos[mi]);
      }
    }
  }
  syncTodosEstadosClientes();
  window._cancelCredId = null;
  window._cancelCredModo = null;
  closeM(); nav('creditos');
  toast(modo==='completo' ? 'Crédito eliminado por completo: pagos y cuentas también fueron eliminados' : 'Crédito cancelado: pagos y cuentas se conservaron','info');
}

// ── Cambiar el vendedor de una venta ya guardada (17-nov-2026) ──
// Adam: "que salga predeterminado el nombre del usuario que hizo la solicitud, pero que se puedan
// cambiar luego si se necesita". La mitad de las ventas las carga una sola persona a nombre de los
// demás, y cuando se le pasa cambiar la casilla la venta queda a su nombre. Mientras el contrato no
// estaba firmado se podía corregir desde el asistente; firmado, no había dónde. Ahora el vendedor
// se cambia en esta ventana. Como de eso depende la comisión, solo lo cambia un administrador o un
// gerente, y queda anotado quién lo cambió, cuándo y quién estaba antes.
function _credPuedeCambiarVendedor(){
  var r = (S.currentUser && S.currentUser.rol) || '';
  return r === 'Administrador' || r === 'Gerente';
}
// A quién le cuenta hoy la venta, con la misma regla de Comisiones: por identificador y, en los
// créditos viejos que no lo traen, por el nombre.
function _credVendedorActual(c){
  var lista = (typeof _usersCache!=='undefined' && Array.isArray(_usersCache)) ? _usersCache : [];
  var escrito = String((c && c.vendedorNombre) || '').trim(), u = null;
  if(c && c.vendedorUid){
    u = lista.find(function(x){ return x && String(x.uid)===String(c.vendedorUid); }) || null;
  } else if(c){
    var n = (escrito && escrito.toLowerCase()!=='usuario') ? escrito : String(c.creadoPor||'').trim();
    if(n) u = lista.find(function(x){ return x && String(x.nombre||x.email||'').trim().toLowerCase()===n.toLowerCase(); }) || null;
    if(!escrito || escrito.toLowerCase()==='usuario') escrito = n;
  }
  return { uid: u ? String(u.uid) : '', nombre: u ? (u.nombre||u.email||'') : escrito, usuario: u };
}
// El nombre del vendedor para mostrar (listado de créditos, detalle, CSV): '' si el crédito no tiene.
// 21-nov-2026, Adam, sobre el listado y el detalle: "necesito que me pongas qué vendedor vendió la moto".
function _credVendedorNombre(c){
  var n = String(_credVendedorActual(c).nombre || '').replace(/\s+/g, ' ').trim();
  return n.toLowerCase() === 'usuario' ? '' : n;
}
function _credVendedorOpts(c){
  var esc = function(x){ return String(x==null?'':x).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'); };
  var lista = (typeof _usersCache!=='undefined' && Array.isArray(_usersCache)) ? _usersCache.slice() : [];
  var act = _credVendedorActual(c);
  // El vendedor de hoy sale siempre, aunque su usuario esté suspendido: si no, al abrir la ventana
  // parecería que la venta es de otro.
  lista = lista.filter(function(u){ return u && (!u.suspendido || String(u.uid)===act.uid); })
    .sort(function(a,b){ return String(a.nombre||a.email||'').localeCompare(String(b.nombre||b.email||'')); });
  var opts = act.uid ? '' : '<option value="" selected>'+(act.nombre ? esc(act.nombre)+' (sin usuario en el sistema)' : '— Sin vendedor —')+'</option>';
  lista.forEach(function(u){
    var nm = u.nombre || u.email || 'Usuario';
    opts += '<option value="'+esc(u.uid)+'"'+(String(u.uid)===act.uid?' selected':'')+'>'+esc(nm)+((u.cargo||u.rol)?' · '+esc(u.cargo||u.rol):'')+(u.suspendido?' · suspendido':'')+'</option>';
  });
  return opts;
}
// Debajo de la lista: si la persona elegida no gana comisión, se dice ahí mismo.
function _credVendedorNota(){
  var el = $('ec_vendedor_nota'), vs = $('ec_vendedor'); if(!el || !vs) return;
  var lista = (typeof _usersCache!=='undefined' && Array.isArray(_usersCache)) ? _usersCache : [];
  var u = vs.value ? lista.find(function(x){ return x && String(x.uid)===String(vs.value); }) : null;
  var base = 'La comisión de esta venta es de quien salga aquí.' + (_credPuedeCambiarVendedor() ? '' : ' Solo lo cambia un administrador o un gerente.');
  el.innerHTML = base + ((u && !(u.comisiones && u.comisiones.activo))
    ? ' <span style="color:var(--amber);font-weight:700">'+String(u.nombre||u.email||'Esta persona').replace(/</g,'&lt;')+' tiene la comisión apagada: la venta no le va a generar nada.</span>' : '');
}

function openEditCred(credId){
  var c = S.creds.find(function(x){return x.id===credId;}); if(!c) return;
  setMicon('editar'); $('mtt').textContent='Editar Crédito'; $('msb').textContent=c.id+' · '+c.cli;
  $('modal-box').className='modal';
  $('mbd').innerHTML = '<div class="fgr c1" style="gap:9px">'
    // Info only (read-only)
    +'<div style="background:var(--surf2);border:1px solid var(--rim);border-radius:9px;padding:11px;display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px">'
    +'<div><span style="color:var(--ink3)">Cliente</span><div style="font-weight:700">'+c.cli+'</div></div>'
    +'<div><span style="color:var(--ink3)">Moto</span><div style="font-weight:700">'+c.modelo+'</div></div>'
    +'<div><span style="color:var(--ink3)">Cuota quincenal</span><div style="font-weight:800;color:var(--p1)">'+fmt(c.cuotaQ||c.cuota)+'</div></div>'
    +'<div><span style="color:var(--ink3)">Avance</span><div style="font-weight:700">'+(c.pagado||0)+'/'+(c.totalCuotas||c.plazo*2)+' cuotas</div></div>'
    +'</div>'
    // Editable fields
    +'<div class="fgr" style="gap:8px">'
    +'<div class="fg"><label>Estado</label><select class="fs" id="ec_estado">'
    +['activo','mora','completado','recuperado','cancelado'].map(function(s){return '<option value="'+s+'" '+(c.estado===s?'selected':'')+'>'+s.charAt(0).toUpperCase()+s.slice(1)+'</option>';}).join('')
    +'</select></div>'
    +'<div class="fg"><label>Cobrador asignado</label><select class="fs" id="ec_cobrador">'
    +getCobradoresList().map(function(u){return '<option '+(c.cobrador===u?'selected':'')+'>'+u+'</option>';}).join('')
    +'</select></div>'
    +'</div>'
    +'<div class="fg"><label>Vendedor (para comisión)</label>'
    +'<select class="fs" id="ec_vendedor" onchange="_credVendedorNota()"'+(_credPuedeCambiarVendedor()?'':' disabled')+'>'+_credVendedorOpts(c)+'</select>'
    +'<div id="ec_vendedor_nota" style="font-size:10.5px;color:var(--ink3);margin-top:4px;line-height:1.45"></div></div>'
    +'<div class="fgr" style="gap:8px">'
    +'<div class="fg"><label>Fecha de inicio</label><input class="fi" id="ec_fecha" type="date" value="'+(c.fecha||'')+'"></div>'
    +'<div class="fg"><label>GPS instalado</label><select class="fs" id="ec_gps"><option value="si" '+(c.gps?'selected':'')+'>Sí</option><option value="no" '+(!c.gps?'selected':'')+'>No</option></select></div>'
    +'</div>'
    +'<div class="fg"><label>Notas del crédito</label><textarea class="fta" id="ec_notas" rows="3">'+(c.notas||'')+'</textarea></div>'
    +'</div>';
  S.saveFn = function(){
    var upd = {
      estado: ($('ec_estado')&&$('ec_estado').value)||c.estado,
      cobrador: ($('ec_cobrador')&&$('ec_cobrador').value)||c.cobrador,
      fecha: ($('ec_fecha')&&$('ec_fecha').value)||c.fecha,
      gps: ($('ec_gps')&&$('ec_gps').value)==='si',
      notas: ($('ec_notas')&&$('ec_notas').value)||''
    };
    // El vendedor: solo si quien guarda puede cambiarlo y de verdad eligió a otra persona
    var _vs = $('ec_vendedor'), _cambioVend = null;
    if(_vs && _credPuedeCambiarVendedor() && _vs.value){
      var _antes = _credVendedorActual(c);
      var _uNuevo = ((typeof _usersCache!=='undefined' && Array.isArray(_usersCache)) ? _usersCache : []).find(function(x){ return x && String(x.uid)===String(_vs.value); });
      if(_uNuevo && String(_uNuevo.uid) !== _antes.uid){
        upd.vendedorUid = String(_uNuevo.uid);
        upd.vendedorNombre = _uNuevo.nombre || _uNuevo.email || '';
        upd.vendedorNombreAntes = _antes.nombre || '';
        upd.vendedorCambiadoPor = (S.currentUser && (S.currentUser.nombre || S.currentUser.email)) || '';
        upd.vendedorCambiadoEn = new Date().toISOString();
        _cambioVend = { antes: _antes.nombre || '(sin vendedor)', ahora: upd.vendedorNombre };
      }
    }
    var ci = S.creds.findIndex(function(x){return x.id===credId;});
    if(ci>=0){ Object.assign(S.creds[ci], upd); DB.updateCred(credId, upd); }
    if(_cambioVend && typeof logActividad==='function') logActividad('vendedor_cambiado','creditos',String(credId),_cambioVend);
    closeM(); nav('creditos');
    toast(_cambioVend ? 'Vendedor cambiado: '+_cambioVend.antes+' → '+_cambioVend.ahora : 'Crédito actualizado','success'); return true;
  };
  $('mft').innerHTML='<button class="btn btn-g" onclick="closeM()">Cancelar</button>'
    +'<button class="btn btn-p" onclick="saveM()">Guardar cambios</button>';
  $('ov').style.display='flex';
  _credVendedorNota();
  // Quien entra directo a Créditos puede no tener cargada la lista de usuarios: se trae y se
  // vuelve a pintar la casilla, sin tocar lo que ya esté elegido.
  if((typeof _usersCache==='undefined' || !Array.isArray(_usersCache) || !_usersCache.length) && typeof DB!=='undefined' && DB.getUsuarios){
    DB.getUsuarios().then(function(lista){
      if(!Array.isArray(lista) || !lista.length) return;
      _usersCache = lista;
      var vs = $('ec_vendedor'); if(!vs) return;
      vs.innerHTML = _credVendedorOpts(c); _credVendedorNota();
    }).catch(function(){});
  }
}

function openAddCredConMoto(motoId){openAddCred(motoId);}
// "+ Solicitud" desde Plan y Precios: eso es un MODELO del catalogo, no una moto del
// inventario. Se precarga el modelo y su precio; la moto se creara al guardar.
function openAddCredConCatalogo(catId){
  var it = (typeof CATALOGO!=='undefined' ? CATALOGO : []).find(function(x){ return x && String(x.id)===String(catId); });
  window._wzPreload = it ? { motoModelo: it.modelo||'', precio: parseFloat(it.precio)||0, marca: it.marca||'' } : null;
  openAddCred();
}
// ══════════════════════════════════════════════════════════════════
// CONFIRMAR CONTRATO FIRMADO
// ══════════════════════════════════════════════════════════════════
function confirmarContratoFirmado(credId){
  var c = (S.creds||[]).find(function(x){ return x.id===credId; });
  if(!c){ toast('Crédito no encontrado','error'); return; }

  // Validar campos obligatorios antes de confirmar
  var errores = [];
  if(!(c.cli||'').trim()) errores.push('Nombre del cliente');
  if(!(c.vin||'').trim()) errores.push('VIN / Serial de chasis');
  if(!c.precio || parseFloat(c.precio)<=0) errores.push('Precio de la moto');
  if(!c.cuotaQ || parseFloat(c.cuotaQ)<=0) errores.push('Cuota quincenal');
  if(!c.plazo || parseInt(c.plazo)<=0) errores.push('Plazo');
  if(!c.ini && c.ini!==0) errores.push('Inicial');

  if(errores.length>0){
    // Buscar cliente para cédula y teléfono
    var cli = (S.clientes||[]).find(function(x){ return String(x.id)===String(c.clienteId||c.cliId); });
    if(cli){
      if(!(cli.cedula||cli.ci||'').trim()) errores.push('Cédula del cliente');
      if(!(cli.tel||'').trim()) errores.push('Teléfono del cliente');
    }
  }

  if(errores.length>0){
    var msg = 'Faltan los siguientes campos obligatorios para confirmar el contrato:\n\n\u2022 ' + errores.join('\n\u2022 ');
    alert(msg);
    return;
  }

  // El aviso decia que el credito empieza a contar desde la firma, y no es verdad: las
  // cuotas, la mora, la cartera y el libro arrancan en la fecha de creacion del credito
  // (credito-ledger.js, pagos.js y coromoto.js leen c.fecha; ningun calculo mira
  // contratoFirmado). Se cambian las palabras, no los numeros (punto 38, 22-sep-2026).
  var _fCreado = (typeof fmtFecha==='function' && c.fecha) ? fmtFecha(c.fecha) : '';
  if(!confirm('¿Confirmar que el contrato de ' + (c.cli||credId) + ' fue firmado?\n\n'
    + 'Queda registrada la fecha de firma.\n'
    + 'El crédito ya venía contando' + (_fCreado ? ' desde su fecha: ' + _fCreado : ' desde que se creó') + '.')) return;

  var ci = S.creds.findIndex(function(x){ return x.id===credId; });
  if(ci<0) return;
  S.creds[ci].contratoFirmado = true;
  S.creds[ci].fechaContratoFirmado = hoyLocalISO();
  DB.updateCred(credId, { contratoFirmado: true, fechaContratoFirmado: S.creds[ci].fechaContratoFirmado });
  toast('Firma registrada en ' + (c.cli||credId),'success');
  nav('creditos');
}

// ══════════════════════════════════════════════════════════════════
// EDITAR CRÉDITO SIN FIRMA — abre el wizard con datos precargados
// ══════════════════════════════════════════════════════════════════
// Estados en los que un credito YA NO se toca: pagado, cancelado o con la moto
// recuperada. Abrirlos en el asistente entero significaba recalcularles el plan
// (inicial, financiado, total, cuota, plazo) al guardar, y hasta volver a reclamar
// la moto para un credito cancelado (punto 14, 22-sep-2026).
var _CRED_CERRADO = ['completado','cancelado','recuperado','recuperada'];

function editarCredSinFirma(credId){
  var c = (S.creds||[]).find(function(x){ return x.id===credId; });
  if(!c){ toast('Crédito no encontrado','error'); return; }
  if(_CRED_CERRADO.indexOf(String(c.estado||'')) > -1){
    var _comoEsta = { completado:'ya está pagado', cancelado:'está cancelado',
      recuperado:'tiene la moto recuperada', recuperada:'tiene la moto recuperada' }[String(c.estado)];
    toast('Este crédito '+_comoEsta+': no se le cambia el plan. Puedes corregir estado, cobrador, fecha, GPS y notas.','info');
    if(typeof openEditCred==='function') openEditCred(credId);
    return;
  }

  // Buscar cliente asociado
  var cli = (S.clientes||[]).find(function(x){ return String(x.id)===String(c.clienteId||c.cliId); });

  // Construir preload con los nombres que _wzFg espera (WZ['wz_nom'] etc.)
  // Los creditos sin firma guardan una foto completa del wizard para restaurar campos no mapeados.
  var _draftPreload = (c && (c.wizardDraft || c.wizardData)) || {};
  var preload = Object.assign({}, _draftPreload, { step:1 });
  if(_draftPreload._wzCustomPct!==undefined && _draftPreload._wzCustomPct!==null){
    window._wzCustomPct = _draftPreload._wzCustomPct;
  }

  // Datos del cliente — usar claves wz_XXX que son las que lee _wzFg
  var nomVal  = (cli&&cli.nombre) || c.cli || '';
  var ciVal   = (cli&&(cli.cedula||cli.ci)) || '';
  var telVal  = (cli&&cli.tel) || '';
  var waVal   = (cli&&cli.wa)  || '';
  var emailVal= (cli&&cli.email)|| '';
  var ciudadVal=(cli&&cli.ciudad)||'';
  var empVal  = (cli&&cli.emp) || c.emp_tipo || '';
  var ingVal  = parseFloat((cli&&cli.ing)||0);
  var antVal  = (cli&&cli.ant) || '';

  // _wzFg lee WZ['wz_nom'], WZ['wz_ci'], etc.
  preload['wz_nom']    = nomVal;
  preload['wz_ci']     = ciVal;
  preload['wz_tel']    = telVal;
  preload['wz_wa']     = waVal;
  preload['wz_email']  = emailVal;
  preload['wz_ciudad'] = ciudadVal;
  preload['wz_emp']    = empVal;
  preload['wz_ing']    = ingVal;
  preload['wz_ant']    = antVal;
  // También los alias sin prefijo (usados por _wzValidar y _wzGuardar)
  preload.nom  = nomVal;  preload.ci  = ciVal;   preload.tel = telVal;
  preload.wa   = waVal;   preload.email= emailVal;preload.ciudad=ciudadVal;
  preload.emp  = empVal;  preload.ing = ingVal;   preload.ant = antVal;
  if(cli) preload.clienteSel = cli.id;

  // Datos de la moto — _wzFg lee WZ['wz_vin'] etc.
  preload['wz_vin']          = c.vin||'';
  preload['wz_color']        = c.color||'';
  preload['wz_marca']        = c.marca||'';
  preload['wz_anio']         = c.anio||'';
  preload['wz_placa']        = c.placa||'';
  preload['wz_serial_motor'] = c.serialMotor||'';
  preload['wz_serial_chasis']= c.serialChasis||'';
  preload['wz_gps_num']      = c.gpsNum||'';
  preload['wz_obs']          = c.notas||'';
  preload['wz_uso']          = c.uso_moto||'';
  // alias sin prefijo
  preload.vin         = c.vin||'';
  preload.color       = c.color||'';
  preload.marca       = c.marca||'';
  preload.anio        = c.anio||'';
  preload.placa       = c.placa||'';
  preload.serialMotor = c.serialMotor||'';
  preload.serialChasis= c.serialChasis||'';
  preload.gpsNum      = c.gpsNum||'';
  preload.obs         = c.notas||'';
  preload.uso         = c.uso_moto||'';
  preload.conocio     = c.conocio||'';
  preload['wz_conocio']= c.conocio||'';

  // Plan / precio
  preload.motoModelo    = c.modelo||'';
  preload.motoInvId     = c.motoId||null;
  preload.precio        = parseFloat(c.precio||0);
  preload['wz_precio']  = preload.precio;
  preload.plazo         = c.plazo||0;
  preload.cuota         = c.cuotaQ||0;
  preload.ini           = parseFloat(c.ini||0);
  preload.precioBaseReal= parseFloat(c.precioBaseReal||c.precio||0);
  preload.planMode       = 'custom'; // siempre plan personalizado (los demás modos se retiraron)
  preload['wz_plan_mode']= 'custom';
  preload.apy            = c.plan ? (c.plan.apy||0) : 0;
  preload.factor         = c.factor||0;
  preload.tasaMensual    = c.tasaMensual||0;
  preload.inicialPct     = c.inicialPct||0;
  // Precio base real
  preload['wz_precio_base_real'] = parseFloat(c.precioBaseReal||c.precio||0)||0;
  // Plan personalizado
  preload['wz_ini_real']        = parseFloat(c.ini||0)||0;
  preload['wz_cuota_q_custom']  = parseFloat(c.cuotaQ||c.cuota||0)||0;
  preload['wz_plazo_custom']    = parseInt(c.plazo||0)||0;
  // Plan FDC
  preload['wz_apy_objetivo']    = c.plan ? (c.plan.apy||0) : 0;
  preload['wz_apy_plazo']       = parseInt(c.plazo||0)||0;
  preload['wz_apy_inicial_sel'] = c.plan ? String(c.plan.inicial||'0.50') : '0.50';
  // Selector moto inventario
  preload['wz_moto_inv']        = c.motoId ? String(c.motoId) : '';
  // Cliente sel
  preload['wz_cliente_sel']     = c.clienteId ? String(c.clienteId) : '';

  // ── Paso 2: con fallback al objeto cliente para créditos anteriores ──
  // Helper: busca primero en el crédito, luego en el cliente
  var _f = function(credKey, cliKey, def){
    var v = c[credKey];
    if(v!==undefined && v!==null && v!=='') return v;
    v = cli && cli[cliKey];
    if(v!==undefined && v!==null && v!=='') return v;
    return (def!==undefined ? def : '');
  };

  // Residencia
  preload['wz_viv'] = _f('viv','vivienda',''); preload.viv = preload['wz_viv'];
  preload['wz_tdir'] = _f('tdir','tiempo_dir',''); preload.tdir = preload['wz_tdir'];
  preload['wz_estado'] = _f('estado_ubi','estado_ubi',''); preload.estado_ubi = preload['wz_estado'];
  preload['wz_ciudad_res'] = _f('ciudad_res','ciudad',''); preload.ciudad_res = preload['wz_ciudad_res'];
  preload['wz_dir_det'] = _f('dir_det','dir',''); preload.dir_det = preload['wz_dir_det'];
  preload['wz_dir_q'] = _f('dir_q','dir_q',''); preload.dir_q = preload['wz_dir_q'];
  // Empleo
  preload['wz_empresa'] = _f('empresa','empresa',''); preload.empresa = preload['wz_empresa'];
  preload['wz_cargo'] = _f('cargo','cargo',''); preload.cargo = preload['wz_cargo'];
  preload['wz_ing'] = parseFloat(_f('ing','ingreso',0))||0; preload.ing = preload['wz_ing'];
  preload['wz_ifam'] = parseFloat(_f('ifam','ingreso_familiar',0))||0; preload.ifam = preload['wz_ifam'];
  preload['wz_ant'] = _f('ant','antiguedad',''); preload.ant = preload['wz_ant'];
  preload['wz_rem'] = _f('rem','remesas',''); preload.rem = preload['wz_rem'];
  preload['wz_dep'] = parseInt(_f('dep','dependientes',0))||0; preload.dep = preload['wz_dep'];
  preload['wz_emp'] = c.emp_tipo || (cli&&(cli.trabajo||cli.emp)) || ''; preload.emp = preload['wz_emp'];
  // Historial
  preload['wz_banco'] = _f('banco','banco_estado',''); preload.banco = preload['wz_banco'];
  preload['wz_banco_nm'] = _f('banco_nm','banco_nombre',''); preload.banco_nm = preload['wz_banco_nm'];
  preload['wz_banco_cobro'] = _f('banco_cobro','banco_cobro',''); preload.banco_cobro = preload['wz_banco_cobro'];
  preload['wz_cuenta'] = _f('cuenta','cuenta_digitos',''); preload.cuenta = preload['wz_cuenta'];
  preload['wz_ahorro'] = _f('ahorro','ahorro',''); preload.ahorro = preload['wz_ahorro'];
  // Vendedor (comisión)
  preload['wz_vendedor'] = c.vendedorUid||''; preload.vendedorUid = c.vendedorUid||''; preload.vendedorNombre = c.vendedorNombre||'';
  // Sin dato, vacio: las listas ya tienen "—" (27-sep-2026)
  preload['wz_hist'] = _f('hist','historial',''); preload.hist = preload['wz_hist'];
  preload['wz_deuda'] = _f('deuda','deudas',''); preload.deuda = preload['wz_deuda'];
  // Cashea
  preload['wz_cashea'] = _f('cashea','cashea','no'); preload.cashea = preload['wz_cashea'];
  preload['wz_cashea_nivel'] = _f('cashea_nivel','cashea_nivel',''); preload.cashea_nivel = preload['wz_cashea_nivel'];
  preload['wz_cashea_estado'] = _f('cashea_estado','cashea_estado',''); preload.cashea_estado = preload['wz_cashea_estado'];
  preload['wz_cashea_deuda'] = _f('cashea_deuda','cashea_deuda',''); preload.cashea_deuda = preload['wz_cashea_deuda'];
  preload['wz_cashea_monto'] = _f('cashea_monto','cashea_monto',0); preload.cashea_monto = preload['wz_cashea_monto'];
  preload['wz_cashea_cuotas_pend'] = _f('cashea_cuotas_pend','cashea_cuotas_pend',0); preload.cashea_cuotas_pend = preload['wz_cashea_cuotas_pend'];
  preload['wz_cashea_obs'] = _f('cashea_obs','cashea_obs',''); preload.cashea_obs = preload['wz_cashea_obs'];
  CASHEA_EXTRA.forEach(function(f){ preload['wz_'+f.k] = _f(f.k, f.k, ''); preload[f.k] = preload['wz_'+f.k]; });
  PERFIL_EXTRA.forEach(function(f){ preload['wz_'+f.k] = _f(f.k, f.k, ''); preload[f.k] = preload['wz_'+f.k]; });
  // Fiador
  preload.fiador_tiene = _f('fiador_tiene','fiador','no');
  preload['wz_fiador_nom'] = _f('fiador_nom','fiador_nom',''); preload.fiador_nom = preload['wz_fiador_nom'];
  preload['wz_fiador_tel'] = _f('fiador_tel','fiador_tel',''); preload.fiador_tel = preload['wz_fiador_tel'];
  preload['wz_fiador_ci'] = _f('fiador_ci','fiador_ci',''); preload.fiador_ci = preload['wz_fiador_ci'];
  preload['wz_fiador_dir'] = _f('fiador_dir','fiador_dir',''); preload.fiador_dir = preload['wz_fiador_dir'];
  preload['wz_fiador_ing'] = _f('fiador_ing','fiador_ing',''); preload.fiador_ing = preload['wz_fiador_ing'];
  preload['wz_fiador_rel'] = _f('fiador_rel','fiador_rel',''); preload.fiador_rel = preload['wz_fiador_rel'];
  preload['wz_fiador_rif'] = _f('fiador_rif','fiador_rif',''); preload.fiador_rif = preload['wz_fiador_rif'];
  preload['wz_fiador_dir'] = _f('fiador_dir','fiador_dir',''); preload.fiador_dir = preload['wz_fiador_dir'];
  preload['wz_fiador_email'] = _f('fiador_email','fiador_email',''); preload.fiador_email = preload['wz_fiador_email'];
  // Referencias
  var _ref1 = cli&&cli.ref1 || {};
  var _ref2 = cli&&cli.ref2 || {};
  preload['wz_r1n'] = c.r1n||_ref1.nom||''; preload.r1n = preload['wz_r1n'];
  preload['wz_r1ci'] = c.r1ci||_ref1.ci||''; preload.r1ci = preload['wz_r1ci'];
  preload['wz_r1t'] = c.r1t||_ref1.tel||''; preload.r1t = preload['wz_r1t'];
  preload['wz_r1ci'] = c.r1ci||_ref1.ci||''; preload.r1ci = preload['wz_r1ci'];
  preload['wz_r1r'] = c.r1r||_ref1.rel||''; preload.r1r = preload['wz_r1r'];
  preload['wz_r1obs'] = c.r1obs||_ref1.obs||''; preload.r1obs = preload['wz_r1obs'];
  preload['wz_r2n'] = c.r2n||_ref2.nom||''; preload.r2n = preload['wz_r2n'];
  preload['wz_r2ci'] = c.r2ci||_ref2.ci||''; preload.r2ci = preload['wz_r2ci'];
  preload['wz_r2t'] = c.r2t||_ref2.tel||''; preload.r2t = preload['wz_r2t'];
  preload['wz_r2ci'] = c.r2ci||_ref2.ci||''; preload.r2ci = preload['wz_r2ci'];
  preload['wz_r2r'] = c.r2r||_ref2.rel||''; preload.r2r = preload['wz_r2r'];
  preload['wz_r2obs'] = c.r2obs||_ref2.obs||''; preload.r2obs = preload['wz_r2obs'];
  // Documentos — buscar en crédito, luego en cliente
  var _docs = (Array.isArray(c.documentos)&&c.documentos.length) ? c.documentos
              : (cli&&Array.isArray(cli.documentos)&&cli.documentos.length) ? cli.documentos : [];
  preload.documentos = _docs.slice(); preload.docsCount = _docs.length;
  // Notas e impresion
  preload.impresion = c.impresion||(cli&&cli.impresion)||''; preload['wz_impresion_g'] = preload.impresion;
  preload['wz_obs'] = c.notas||(cli&&cli.notas)||''; preload.obs = preload['wz_obs'];
  preload['wz_conocio'] = c.conocio||(cli&&cli.conocio)||''; preload.conocio = preload['wz_conocio'];
  preload['wz_score'] = c.score||0; preload.score = preload['wz_score'];
  preload['wz_concesionarioId'] = c.concesionarioId||''; preload.concesionarioId = preload['wz_concesionarioId'];
  preload['wz_f1'] = c.f1||''; preload.f1 = preload['wz_f1'];
  preload['wz_f2'] = c.f2||''; preload.f2 = preload['wz_f2'];
  preload['wz_f3'] = c.f3||''; preload.f3 = preload['wz_f3'];
  preload['wz_f4'] = c.f4||''; preload.f4 = preload['wz_f4'];
  preload['wz_f5'] = c.f5||''; preload.f5 = preload['wz_f5'];

  // (30-nov-2026) La placa NO se rellena desde el borrador cuando la moto del crédito ya tiene una. Un crédito sin
  // placa cuyo borrador viejo guardaba otra abría con la del borrador en la casilla y, al guardar sin tocar nada,
  // esa placa vieja pasaba al crédito y —desde que la placa se copia a los dos sitios— también a la ficha de la
  // moto, encima de la buena (segunda pasada de la revisión independiente). Con la casilla vacía entra la de la
  // ficha de la moto, como siempre. Si la moto no tiene placa, la del borrador se sigue ofreciendo.
  var _motoDelCred = (c.motoId != null && String(c.motoId) !== '') ? (S.motos||[]).find(function(m){ return m && !m.eliminado && String(m.id)===String(c.motoId); }) : null;
  var _placaNoDelBorrador = !!(_motoDelCred && placaClave(_motoDelCred.placa));
  Object.keys(_draftPreload||{}).forEach(function(k){
    var v = _draftPreload[k];
    if(v===undefined || v===null || v==='') return;
    if(_placaNoDelBorrador && (k==='placa' || k==='wz_placa')) return;
    if(preload[k]===undefined || preload[k]===null || preload[k]==='') preload[k] = v;
  });
  preload.step = 1;

  // Guardar flag y preload ANTES de openAddCred (que resetea WZ)
  window._wzEditando = credId;
  window._wzPreload  = preload;

  // openAddCred resetea WZ, luego restaura _wzPreload antes de _wzRender
  openAddCred(c.motoId||null);
}

// ══════════════════════════════════════════
// AUDITORÍA DE INICIALES — compara la inicial del plan (c.ini)
// contra los pagos iniciales realmente registrados en cada crédito.
// Detecta: iniciales incompletas (ej. plan $460, pagado $430),
// créditos sin pago inicial registrado (típico de créditos aprobados
// desde "pendiente de revisión") y pagos iniciales duplicados.
// ══════════════════════════════════════════
function auditarIniciales(){
  var esIni = function(p){ return p.esInicial || p.tipoOperacion==='inicial_credito' || (p.concepto && String(p.concepto).indexOf('Inicial · ')===0); };
  var rows = [];
  (S.creds||[]).forEach(function(c){
    if(!c || c.eliminado) return;
    if(c.estado==='cancelado' || c.estado==='recuperado' || c.estado==='recuperada' || c.estado==='pendiente_revision') return;
    var iniPlan = parseFloat(c.ini)||0;
    var pIniAll = (S.pagos||[]).filter(function(p){ return p && !p.eliminado && p.cred===c.id && esIni(p); });
    var pIni = pIniAll.filter(function(p){ return p.estado==='confirmado'; });
    var pIniPend = pIniAll.filter(function(p){ return p.estado!=='confirmado'; });
    var iniPag = pIni.reduce(function(s,p){ return s+(parseFloat(p.monto)||0); },0);
    var diff = Math.round((iniPlan-iniPag)*100)/100;
    var flags = [];
    if(!pIni.length) flags.push('sin_pago');
    if(pIni.length>1) flags.push('duplicado');
    if(pIniPend.length) flags.push('pendiente');
    if(Math.abs(diff)>0.01 && pIni.length) flags.push(diff>0?'falta':'sobra');
    if(!pIni.length && iniPlan>0) { /* sin_pago ya implica diferencia total */ }
    if(flags.length) rows.push({c:c, iniPlan:iniPlan, iniPag:iniPag, diff:diff, pIni:pIni, pIniPend:pIniPend, flags:flags});
  });
  rows.sort(function(a,b){ return Math.abs(b.diff)-Math.abs(a.diff); });

  var totalFaltante = rows.reduce(function(s,r){ return s + (r.diff>0?r.diff:0); },0);
  var totalSobrante = rows.reduce(function(s,r){ return s + (r.diff<0?-r.diff:0); },0);

  var body;
  if(!rows.length){
    body = '<div style="text-align:center;padding:26px 10px">'
      +'<div style="font-size:34px;margin-bottom:10px">✓</div>'
      +'<div style="font-size:14px;font-weight:800">Todo cuadra</div>'
      +'<div style="font-size:12px;color:var(--ink3);margin-top:6px">En todos los créditos activos, la inicial del plan coincide con los pagos iniciales registrados.</div>'
      +'</div>';
  } else {
    var trs = rows.map(function(r){
      var detalles = r.pIni.map(function(p){
        return (p.fecha||'—')+' · '+fmt(parseFloat(p.monto)||0)+' · '+(p.metodo||p.cuenta||'—');
      }).join('<br>') || '<span style="color:var(--red);font-weight:700">Ningún pago inicial registrado</span>';
      if(r.pIniPend.length) detalles += '<br><span style="color:var(--amber)">'+r.pIniPend.length+' pago(s) inicial(es) sin confirmar</span>';
      var dTxt, dColor;
      if(!r.pIni.length){ dTxt = '−'+fmt(r.iniPlan); dColor='var(--red)'; }
      else if(r.diff>0.01){ dTxt = '−'+fmt(r.diff); dColor='var(--red)'; }
      else if(r.diff<-0.01){ dTxt = '+'+fmt(-r.diff); dColor='var(--amber)'; }
      else { dTxt = 'OK'; dColor='var(--green)'; }
      return '<tr style="border-bottom:1px solid var(--rim)">'
        +'<td style="padding:8px 8px;white-space:nowrap"><b>'+r.c.id+'</b><br><span style="font-size:10.5px;color:var(--ink3)">'+String(r.c.cli||'').replace(/[<>]/g,'')+'</span></td>'
        +'<td style="padding:8px 8px;text-align:right;font-family:var(--fd)">'+fmt(r.iniPlan)+'</td>'
        +'<td style="padding:8px 8px;text-align:right;font-family:var(--fd)">'+fmt(r.iniPag)+'</td>'
        +'<td style="padding:8px 8px;text-align:right;font-weight:800;color:'+dColor+'">'+dTxt+'</td>'
        +'<td style="padding:8px 8px;font-size:10.5px;color:var(--ink2);line-height:1.5">'+detalles+'</td>'
        +'</tr>';
    }).join('');
    body = '<div style="display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap">'
      +'<div style="flex:1;min-width:130px;background:var(--reds);border:1px solid rgba(217,59,90,.25);border-radius:10px;padding:9px 12px"><div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--red)">Faltante total</div><div style="font-size:19px;font-weight:800;color:var(--red)">'+fmt(totalFaltante)+'</div></div>'
      +'<div style="flex:1;min-width:130px;background:var(--gs);border:1px solid var(--rim2);border-radius:10px;padding:9px 12px"><div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--ink3)">Créditos con diferencia</div><div style="font-size:19px;font-weight:800">'+rows.length+'</div></div>'
      +(totalSobrante>0.01?'<div style="flex:1;min-width:130px;background:var(--ambers);border:1px solid rgba(244,180,44,.3);border-radius:10px;padding:9px 12px"><div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--amber)">Sobrante total</div><div style="font-size:19px;font-weight:800;color:var(--amber)">'+fmt(totalSobrante)+'</div></div>':'')
      +'</div>'
      +'<div style="overflow:auto;max-height:56vh;border:1px solid var(--rim);border-radius:10px">'
      +'<table style="width:100%;border-collapse:collapse;font-size:12px">'
      +'<thead><tr style="background:var(--gs);position:sticky;top:0">'
      +'<th style="padding:7px 8px;text-align:left;font-size:10px;text-transform:uppercase;color:var(--ink3)">Crédito</th>'
      +'<th style="padding:7px 8px;text-align:right;font-size:10px;text-transform:uppercase;color:var(--ink3)">Inicial plan</th>'
      +'<th style="padding:7px 8px;text-align:right;font-size:10px;text-transform:uppercase;color:var(--ink3)">Inicial pagada</th>'
      +'<th style="padding:7px 8px;text-align:right;font-size:10px;text-transform:uppercase;color:var(--ink3)">Diferencia</th>'
      +'<th style="padding:7px 8px;text-align:left;font-size:10px;text-transform:uppercase;color:var(--ink3)">Pagos iniciales registrados</th>'
      +'</tr></thead><tbody>'+trs+'</tbody></table></div>'
      +'<div style="font-size:10.5px;color:var(--ink3);margin-top:10px;line-height:1.55">−rojo = a la inicial del plan le faltan dólares por registrar (o no hay pago inicial). +ámbar = se registró de más. Corrígelo registrando el complemento en Pagos, editando el pago inicial, o reestructurando el crédito con la inicial real.</div>';
  }

  $('mic').textContent='AUD';
  $('mtt').textContent='Auditoría de iniciales';
  $('msb').textContent='Inicial según plan vs pagos iniciales confirmados';
  $('modal-box').className='modal';
  $('mbd').innerHTML = body;
  $('mft').innerHTML = '<button class="btn btn-g" onclick="closeM()">Cerrar</button>';
  $('ov').style.display='flex';
}

// Toggle del campo "Nivel de daños" según la respuesta de terremoto (wizard)
function _wzTerremotoToggle(){
  var sel = document.getElementById('wz_terremoto');
  var wrap = document.getElementById('wz_terremoto_danos_wrap');
  if(wrap) wrap.style.display = (sel && sel.value==='si') ? '' : 'none';
}

// ══════════════════════════════════════════
// REPARAR VÍNCULOS MOTO ↔ CRÉDITO
// Detecta y arregla inconsistencias entre créditos y motos:
//  · Motos huérfanas: financiada/enlazada pero sin crédito activo que las use.
//  · Motos a re-vincular: un crédito activo las usa pero están mal enlazadas
//    (creditoId/estado/cliente incorrectos).
//  · Crédito con modelo que no coincide con su moto (se corrige al de la moto).
// Casos que NO se auto-reparan (requieren decisión): moto con 2+ créditos activos,
// y crédito activo que apunta a una moto inexistente.
// ══════════════════════════════════════════
// ¿El credito y la moto hablan de la MISMA unidad fisica? Se comparan los
// identificadores que esten llenos en los dos lados. Si alguno difiere, la diferencia
// de modelo no es un error de tipeo: es la senal de que el enlace esta mal, y pisarla
// borra la unica evidencia (punto 25, 22-sep-2026).
var _IDS_MOTO = [['serialChasis','serial de chasis'], ['serialMotor','serial de motor'], ['vin','VIN'], ['placa','placa']];
function _idsQueNoCuadran(cred, moto){
  var limpio = function(v){ return String(v==null?'':v).trim().toUpperCase().replace(/\s+/g,''); };
  var vacio = function(v){ return !limpio(v) || (typeof _datoReal==='function' && !_datoReal(v)); };
  var out = [];
  _IDS_MOTO.forEach(function(par){
    var a = cred[par[0]], b = moto[par[0]];
    if(vacio(a) || vacio(b)) return;          // si falta en un lado, no se puede comparar
    if(limpio(a) !== limpio(b)) out.push({ campo:par[1], credito:String(a).trim(), moto:String(b).trim() });
  });
  return out;
}

function _auditVinculosMoto(){
  var activos = (S.creds||[]).filter(function(c){ return c && !c.eliminado && (c.estado==='activo'||c.estado==='mora'); });
  var credByMoto = {};
  activos.forEach(function(c){ if(c.motoId!=null && String(c.motoId)!==''){ var k=String(c.motoId); (credByMoto[k]=credByMoto[k]||[]).push(c); } });

  var huerfanas=[], relink=[], conflictos=[], sinMoto=[], sospechosos=[];

  (S.motos||[]).forEach(function(m){
    if(!m || m.eliminado) return;
    var owners = credByMoto[String(m.id)] || [];
    if(owners.length>1){ conflictos.push({moto:m, creds:owners}); return; }
    if(owners.length===1){
      var c=owners[0];
      var cambios=[];
      if(String(m.creditoId||'')!==String(c.id)) cambios.push('vínculo');
      if(m.estado!=='financiada') cambios.push('estado');
      if(String(m.cliente||'')!==String(c.cli||'')) cambios.push('cliente');
      var modeloMal = (m.modelo && String(c.modelo||'')!==String(m.modelo));
      // Si los seriales no cuadran, el enlace entero es dudoso: no se repara solo.
      var _noCuadran = _idsQueNoCuadran(c, m);
      if(_noCuadran.length){ sospechosos.push({moto:m, cred:c, difs:_noCuadran, modeloMal:modeloMal}); return; }
      if(cambios.length || modeloMal){
        relink.push({moto:m, cred:c, cambios:cambios, modeloMal:modeloMal, apply:function(){
          m.creditoId=c.id; m.estado='financiada'; m.cliente=c.cli||''; if(DB.saveMoto) DB.saveMoto(m);
          if(modeloMal){ var _ci=S.creds.findIndex(function(x){return x.id===c.id;}); if(_ci>=0) S.creds[_ci].modelo=m.modelo; if(DB.updateCred) DB.updateCred(c.id,{modelo:m.modelo}); }
        }});
      }
    } else {
      // Sin crédito activo que la reclame
      if(m.estado==='financiada' || (m.creditoId!=null && String(m.creditoId)!=='')){
        huerfanas.push({moto:m, apply:function(){ m.estado='disponible'; m.creditoId=null; m.cliente=null; if(DB.saveMoto) DB.saveMoto(m); }});
      }
    }
  });

  activos.forEach(function(c){
    if(c.motoId!=null && String(c.motoId)!==''){
      var existe = (S.motos||[]).some(function(m){ return m && !m.eliminado && String(m.id)===String(c.motoId); });
      if(!existe) sinMoto.push({cred:c});
    }
  });

  return {huerfanas:huerfanas, relink:relink, conflictos:conflictos, sinMoto:sinMoto, sospechosos:sospechosos};
}

function auditarVinculosMoto(){
  var a = _auditVinculosMoto();
  window._vinculoFixes = [].concat(a.huerfanas, a.relink);
  var esc = function(s){ return String(s==null?'':s).replace(/[<>&]/g,function(x){return {'<':'&lt;','>':'&gt;','&':'&amp;'}[x];}); };
  var totalFix = a.huerfanas.length + a.relink.length;

  var body;
  if(totalFix===0 && a.conflictos.length===0 && a.sinMoto.length===0 && a.sospechosos.length===0){
    body = '<div style="text-align:center;padding:26px 10px"><div style="font-size:34px;margin-bottom:10px">✓</div>'
      + '<div style="font-size:14px;font-weight:800">Todo consistente</div>'
      + '<div style="font-size:12px;color:var(--ink3);margin-top:6px">No hay motos huérfanas ni vínculos rotos entre créditos y motos.</div></div>';
  } else {
    body = '<div style="display:flex;gap:10px;margin-bottom:12px;flex-wrap:wrap">'
      + '<div style="flex:1;min-width:120px;background:var(--ambers);border:1px solid rgba(244,180,44,.3);border-radius:10px;padding:9px 12px"><div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--amber)">Motos huérfanas</div><div style="font-size:19px;font-weight:800;color:var(--amber)">'+a.huerfanas.length+'</div></div>'
      + '<div style="flex:1;min-width:120px;background:var(--gs);border:1px solid var(--rim2);border-radius:10px;padding:9px 12px"><div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--ink3)">A re-vincular</div><div style="font-size:19px;font-weight:800">'+a.relink.length+'</div></div>'
      + (a.conflictos.length||a.sinMoto.length||a.sospechosos.length?'<div style="flex:1;min-width:120px;background:var(--reds);border:1px solid rgba(217,59,90,.25);border-radius:10px;padding:9px 12px"><div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:var(--red)">Revisar a mano</div><div style="font-size:19px;font-weight:800;color:var(--red)">'+(a.conflictos.length+a.sinMoto.length+a.sospechosos.length)+'</div></div>':'')
      + '</div>';

    var rows='';
    a.huerfanas.forEach(function(it){
      rows += '<tr style="border-bottom:1px solid var(--rim)"><td style="padding:7px 8px"><span class="bdg b-a">Huérfana</span></td>'
        + '<td style="padding:7px 8px"><b>'+esc(it.moto.modelo||'—')+'</b> <span style="color:var(--ink3);font-size:10.5px">#'+esc(it.moto.id)+'</span></td>'
        + '<td style="padding:7px 8px;font-size:11px;color:var(--ink2)">Marcada '+esc(it.moto.estado||'—')+' sin crédito activo → se libera a <b>disponible</b></td></tr>';
    });
    a.relink.forEach(function(it){
      rows += '<tr style="border-bottom:1px solid var(--rim)"><td style="padding:7px 8px"><span class="bdg b-b">Re-vincular</span></td>'
        + '<td style="padding:7px 8px"><b>'+esc(it.moto.modelo||'—')+'</b> <span style="color:var(--ink3);font-size:10.5px">#'+esc(it.moto.id)+'</span></td>'
        + '<td style="padding:7px 8px;font-size:11px;color:var(--ink2)">'+esc(it.cred.id)+' · '+esc(it.cred.cli||'')+' → corrige: '+esc(it.cambios.concat(it.modeloMal?['modelo del crédito']:[]).join(', '))+'</td></tr>';
    });
    a.sospechosos.forEach(function(it){
      rows += '<tr style="border-bottom:1px solid var(--rim);background:var(--reds)"><td style="padding:7px 8px"><span class="bdg b-r">¿Otra moto?</span></td>'
        + '<td style="padding:7px 8px"><b>'+esc(it.moto.modelo||'—')+'</b> <span style="color:var(--ink3);font-size:10.5px">#'+esc(it.moto.id)+'</span></td>'
        + '<td style="padding:7px 8px;font-size:11px;color:var(--red)">'+esc(it.cred.id)+' · '+esc(it.cred.cli||'')+' — no coinciden: '
        + it.difs.map(function(d){ return esc(d.campo)+' (crédito "'+esc(d.credito)+'" / moto "'+esc(d.moto)+'")'; }).join(' · ')
        + '. No se repara solo: verificá cuál es la moto de este cliente.</td></tr>';
    });
    a.conflictos.forEach(function(it){
      rows += '<tr style="border-bottom:1px solid var(--rim);background:var(--reds)"><td style="padding:7px 8px"><span class="bdg b-r">Conflicto</span></td>'
        + '<td style="padding:7px 8px"><b>'+esc(it.moto.modelo||'—')+'</b> <span style="color:var(--ink3);font-size:10.5px">#'+esc(it.moto.id)+'</span></td>'
        + '<td style="padding:7px 8px;font-size:11px;color:var(--red)">La usan '+it.creds.length+' créditos activos ('+esc(it.creds.map(function(c){return c.id;}).join(', '))+'). Revisá a mano cuál es el correcto.</td></tr>';
    });
    a.sinMoto.forEach(function(it){
      rows += '<tr style="border-bottom:1px solid var(--rim);background:var(--reds)"><td style="padding:7px 8px"><span class="bdg b-r">Sin moto</span></td>'
        + '<td style="padding:7px 8px"><b>'+esc(it.cred.id)+'</b> · '+esc(it.cred.cli||'')+'</td>'
        + '<td style="padding:7px 8px;font-size:11px;color:var(--red)">Apunta a una moto inexistente (id '+esc(it.cred.motoId)+'). Asigná una moto desde el crédito.</td></tr>';
    });

    body += '<div style="overflow:auto;max-height:52vh;border:1px solid var(--rim);border-radius:10px"><table style="width:100%;border-collapse:collapse;font-size:12px">'
      + '<thead><tr style="background:var(--gs);position:sticky;top:0"><th style="padding:7px 8px;text-align:left;font-size:10px;text-transform:uppercase;color:var(--ink3)">Tipo</th><th style="padding:7px 8px;text-align:left;font-size:10px;text-transform:uppercase;color:var(--ink3)">Moto / Crédito</th><th style="padding:7px 8px;text-align:left;font-size:10px;text-transform:uppercase;color:var(--ink3)">Acción</th></tr></thead>'
      + '<tbody>'+rows+'</tbody></table></div>';
    if(a.conflictos.length||a.sinMoto.length) body += '<div style="font-size:10.5px;color:var(--ink3);margin-top:9px">Los casos en rojo ("Conflicto"/"Sin moto") no se reparan automáticamente porque requieren tu decisión.</div>';
  }

  $('mic').textContent='FIX';
  $('mtt').textContent='Reparar vínculos moto ↔ crédito';
  $('msb').textContent='Consistencia entre inventario de motos y créditos';
  $('modal-box').className='modal';
  $('mbd').innerHTML = body;
  $('mft').innerHTML = (totalFix>0
    ? '<button class="btn btn-g" onclick="closeM()">Cerrar</button><button class="btn btn-p" onclick="repararVinculosMoto()">✓ Reparar todo ('+totalFix+')</button>'
    : '<button class="btn btn-g" onclick="closeM()">Cerrar</button>');
  $('ov').style.display='flex';
}

function repararVinculosMoto(){
  var fixes = window._vinculoFixes || [];
  var n=0;
  fixes.forEach(function(it){ try{ if(typeof it.apply==='function'){ it.apply(); n++; } }catch(e){ console.warn('reparar vínculo:', e&&e.message); } });
  window._vinculoFixes = [];
  closeM();
  if(typeof toast==='function') toast(n+' vínculo'+(n===1?'':'s')+' reparado'+(n===1?'':'s')+' ✓','success');
  if(typeof nav==='function') nav('creditos');
}
