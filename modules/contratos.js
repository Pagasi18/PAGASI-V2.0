// Pagasi module: contratos
PG.contratos = function(){
  var credsActivos = S.creds.filter(function(c){return !c.eliminado && c.estado!=='cancelado' && c.estado!=='recuperado' && c.estado!=='recuperada';});
  var credsArchivados = S.creds.filter(function(c){return !c.eliminado && (c.estado==='cancelado' || c.estado==='recuperado' || c.estado==='recuperada');});

  // ═══════════ MÉTRICAS DE CONTRATOS ═══════════
  var totalContratos = credsActivos.length + credsArchivados.length;
  var enMora = credsActivos.filter(function(c){return c.mora>0;}).length;
  var porVencer30d = credsActivos.filter(function(c){
    if(!c.fecha) return false;
    var dias = Math.floor((parseFechaLocal(c.fecha).getTime() + (c.plazo||12)*30*24*60*60*1000 - Date.now())/(1000*60*60*24));
    return dias>0 && dias<=30;
  }).length;

  // Valor total de contratos
  var valorActivos = credsActivos.reduce(function(a,c){return a+(parseFloat(c.total)||0);},0);
  var valorArchivados = credsArchivados.reduce(function(a,c){return a+(parseFloat(c.total)||0);},0);

  // Contratos del mes
  var hoy = new Date();
  var iniMes = fechaLocalISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
  var nuevosMes = credsActivos.filter(function(c){return c.fecha && c.fecha >= iniMes;}).length;

  // Contratos por tipo de documento (contamos los 3 tipos)
  // Promedio de plazo y cuota
  var plazoProm = credsActivos.length ? Math.round(credsActivos.reduce(function(a,c){return a+(parseFloat(c.plazo)||0);},0)/credsActivos.length) : 0;
  var cuotaProm = credsActivos.length ? credsActivos.reduce(function(a,c){return a+(parseFloat(c.cuotaM)||0);},0)/credsActivos.length : 0;

  // Clientes recientes
  // Mas nuevo arriba, como en Creditos: fecha mas reciente primero y, dentro del
  // mismo dia, el numero de credito mas alto (Adam, 17-sep-2026: el listado
  // mostraba los 15 del dia en orden ascendente y "no se sabia que orden era").
  var _ctrNum = function(c){ return parseInt(String(c.id||'').replace(/\D/g,''), 10) || 0; };
  var _ctrOrden = function(a,b){
    var f = String(b.fecha||'').localeCompare(String(a.fecha||''));
    return f !== 0 ? f : (_ctrNum(b) - _ctrNum(a));
  };
  var credsRecientes = credsActivos.slice().sort(_ctrOrden).slice(0,6);

  // Distribución por estado
  var activos = credsActivos.filter(function(c){return c.estado==='activo' && (!c.mora||c.mora===0);}).length;
  var activosMora = credsActivos.filter(function(c){return c.mora>0;}).length;
  var completados = credsActivos.filter(function(c){return c.estado==='completado';}).length;
  var recuperados = credsArchivados.filter(function(c){return c.estado==='recuperado' || c.estado==='recuperada';}).length;
  var cancelados = credsArchivados.filter(function(c){return c.estado==='cancelado';}).length;

  // Regla del proyecto: todo texto que viene de la base se escapa al pintarlo (nombre del cliente, modelo,
  // concesionario, número del contrato…) y ningún dato de la base va dentro de un onclick.
  var E = _ctrAlEsc;

  return`<div class="page">

  ${pageBanner(
    'Gestión documental · Legal',
    'Contratos y Documentos',
    '<b>'+totalContratos+'</b> contratos · Valor cartera: <b>'+fmt(valorActivos)+'</b> · +'+nuevosMes+' este mes',
    [
      {label:'↓ Exportar CSV', onclick:"exportarCSV('creditos')"},
      {label:'Vista previa', onclick:'renderContrato()'},
      {label:'↓ Descargar PDF', onclick:'descargarContratoPDF()', primary:true}
    ]
  )}


  <!-- ═══ LISTADO DE CONTRATOS (en lista, como Clientes y Créditos) ═══ -->
  ${totalContratos?`<div class="card" style="margin-bottom:14px">
    <div class="ch">
      <div>
        <div class="ct">Listado de contratos</div>
        <div class="cs">${totalContratos} contrato${totalContratos!==1?'s':''} · click en una fila para ver el detalle</div>
      </div>
      <div class="srch" style="width:260px"><span class="srch-i">◆</span><input type="text" id="ctrQ" placeholder="Buscar por ID, cliente, modelo, concesionario..." oninput="var q=this.value.toLowerCase();var rs=document.querySelectorAll('#ctr-tbody tr');for(var i=0;i&lt;rs.length;i++){rs[i].style.display=(rs[i].getAttribute('data-s')||'').indexOf(q)>=0?'':'none';}" style="width:100%"></div>
    </div>
    <div class="tw tw-compact"><table>
      <thead><tr>
        <th>ID</th><th>Cliente</th><th>Modelo</th><th>Concesionario</th><th>Fecha</th><th style="white-space:nowrap">Total</th><th>Estado</th><th style="text-align:right">Acciones</th>
      </tr></thead>
      <tbody id="ctr-tbody">${credsActivos.concat(credsArchivados).sort(_ctrOrden).map(function(c){
        var estColor = c.mora>0 ? 'var(--red)' : (c.estado==='completado' ? 'var(--green)' : ((c.estado==='cancelado'||c.estado==='recuperado'||c.estado==='recuperada') ? '#6b7280' : 'var(--p1)'));
        var estLabel = c.mora>0 ? ('En mora '+c.mora+'d') : (c.estado==='completado' ? 'Completado' : (c.estado==='cancelado' ? 'Cancelado' : ((c.estado==='recuperado'||c.estado==='recuperada') ? 'Recuperado' : 'Activo')));
        var fechaFmt = c.fecha ? parseFechaLocal(c.fecha).toLocaleDateString('es-VE',{day:'2-digit',month:'short',year:'2-digit'}) : '—';
        var concNom = (c.concesionarioId && typeof _concGetById==='function') ? ((_concGetById(c.concesionarioId)||{}).nombre||'') : '';
        var s = (c.id+' '+(c.cli||'')+' '+(c.modelo||'')+' '+concNom+' '+estLabel).toLowerCase().replace(/"/g,'');
        // Todo lo que viene de la base va ESCAPADO, y el número del contrato viaja en data-id (los botones lo
        // leen con this.dataset.id): ningún dato de la base va escrito dentro de un onclick (30-nov-2026).
        // data-id: el orden del listado es el que siguen las flechas de «Ver contrato».
        var idE = E(c.id);
        return '<tr data-s="'+E(s)+'" data-id="'+idE+'" style="cursor:pointer" onclick="openAmort(this.dataset.id)">'
          +'<td class="tdm" style="font-family:var(--fd)">'+idE+'</td>'
          +'<td style="max-width:180px"><div class="tdm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="'+E(c.cli||'')+'">'+E(c.cli||'—')+'</div></td>'
          +'<td class="tds">'+E(c.modelo||'—')+'</td>'
          +'<td class="tds" style="max-width:150px"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="'+E(concNom)+'">'+E(concNom||'—')+'</div></td>'
          +'<td class="tds" style="font-family:var(--fd);font-size:11px;color:var(--ink3);white-space:nowrap">'+E(fechaFmt)+'</td>'
          +'<td style="font-family:var(--fd);font-weight:700;white-space:nowrap">'+E(fmt(c.total||0))+'</td>'
          +'<td><span style="display:inline-block;padding:2px 9px;border-radius:20px;font-size:9.5px;font-weight:800;color:#fff;background:'+estColor+';white-space:nowrap">'+E(estLabel)+'</span></td>'
          +'<td onclick="event.stopPropagation()" style="white-space:nowrap;text-align:right"><div style="display:inline-flex;gap:4px">'
            +'<button class="btn btn-g btn-xs" data-id="'+idE+'" onclick="event.stopPropagation();verContratoById(this.dataset.id)" title="Ver contrato">Ver</button>'
            +'<button class="btn btn-p btn-xs" data-id="'+idE+'" onclick="descargarContratoPDFById(this.dataset.id)" title="Descargar PDF">↓ PDF</button>'
          +'</div></td>'
          +'</tr>';
      }).join('')}</tbody>
    </table></div>
  </div>`:''}

  <!-- ═══ GENERADOR + VISTA PREVIA ═══ -->
  <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:12px">
    <div class="card">
      <div class="ch">
        <div>
          <div class="ct">️ Generador de Contrato</div>
          <div class="cs">Selecciona crédito y tipo de documento</div>
        </div>
      </div>
      <div class="fgr c1" style="gap:9px;margin-top:12px">
        <div class="fg"><label> Cliente / Crédito</label><select class="fs" id="sel-cred" onchange="onCredContratoChange()">${credsActivos.map(c=>`<option value="${E(c.id)}">${E(c.id)} — ${E(c.cli)} · ${E(c.modelo)}</option>`).join('')||'<option value="">— Sin créditos activos —</option>'}</select></div>
        <div class="fg"><label> Tipo de documento</label><select class="fs" id="sel-tipo-doc" onchange="renderContrato()"><option value="protect">Financiamiento + Pagasi Protect — el que se firma hoy</option><option value="dra">Reserva de Dominio + Cesión — solo para reimprimir (31-ago a 6-sep-2026)</option><option value="contrato">Estructura anterior — solo para reimprimir (antes del 31-ago-2026)</option>${typeof _gaOpcionHtml==='function' ? _gaOpcionHtml(credsActivos[0]) : ''}</select></div>
      </div>
      <div style="margin-top:12px;padding:12px 14px;background:linear-gradient(135deg,rgba(37,99,235,.06),rgba(124,109,255,.03));border:1px solid rgba(37,99,235,.15);border-radius:10px;font-size:11.5px;color:var(--ink2);line-height:1.5">
        <div style="display:flex;align-items:flex-start;gap:8px">
          <span style="font-size:14px"></span>
          <div><b style="color:var(--p1)">Autocompletado inteligente:</b> se toman los datos de la empresa (Configuración), del cliente asignado y de la moto del crédito. Verifica que toda la información esté actualizada antes de descargar.</div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:11px">
        <button class="btn btn-p btn-sm" onclick="onCredContratoChange()">️ Vista Previa</button>
        <button class="btn btn-g btn-sm" onclick="descargarContratoPDF()">↓ Descargar PDF</button>
      </div>

      <!-- Impresión por lote: todos los contratos de una fecha en un solo documento -->
      <div style="margin-top:11px;padding:11px 12px;background:var(--surf2);border:1px solid var(--rim);border-radius:10px">
        <div style="font-size:11.5px;font-weight:800;color:var(--p1);margin-bottom:7px">Imprimir por lote</div>
        <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap">
          <input type="date" class="fi" id="ctr-fecha-lote" value="${hoyLocalISO()}" style="flex:1;min-width:135px">
          <button class="btn btn-p btn-sm" onclick="imprimirContratosDelDia()" style="white-space:nowrap">Contratos del día</button>
        </div>
        <div style="font-size:10.5px;color:var(--ink3);margin-top:6px">Genera el contrato único (venta + cesión) de todos los créditos de esa fecha, en un solo documento.</div>
      </div>

      <!-- Lista de contratos activos -->
      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--rim)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <div class="ct" style="margin:0"> Contratos Activos</div>
          <span style="background:var(--p1);color:#fff;padding:2px 8px;border-radius:10px;font-size:10px;font-weight:800">${credsActivos.length}</span>
        </div>
        <div class="lst" style="max-height:260px;overflow-y:auto">${credsActivos.length?credsActivos.map(function(c){
          var col = c.mora>0?'var(--red)':'var(--green)';
          return '<div class="li" style="">'
            +'<div class="li-ic" style="background:var(--gs)">CTR</div>'
            +'<div style="flex:1;min-width:0">'
            +'<div style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+E(c.id)+' — '+E(c.cli)+'</div>'
            +'<div style="font-size:10.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+E(c.modelo)+' · '+E(c.fecha)+(c.mora>0?' · <span style="color:var(--red);font-weight:700">Mora '+E(c.mora)+'d</span>':'')+'</div>'
            +'</div>'
            +'<button class="btn btn-g btn-xs" data-id="'+E(c.id)+'" onclick="descargarContratoPDFById(this.dataset.id)" title="Descargar PDF">↓</button>'
            +'</div>';
        }).join(''):'<div style="text-align:center;padding:24px 10px;color:var(--ink3);font-size:12px"><span style="font-size:28px;display:block;margin-bottom:6px;opacity:.3"></span>Sin contratos activos</div>'}</div>
      </div>

      <!-- Archivados -->
      ${credsArchivados.length?`<div style="margin-top:12px">
        <details style="cursor:pointer">
          <summary style="font-size:11.5px;font-weight:700;color:var(--ink3);padding:8px 12px;background:var(--gs);border:1px solid var(--rim2);border-radius:8px;list-style:none;display:flex;justify-content:space-between;align-items:center">
            <span> Archivados · ${credsArchivados.length}</span>
            <span style="opacity:.6">▾</span>
          </summary>
          <div class="lst" style="max-height:200px;overflow-y:auto;margin-top:6px">${credsArchivados.map(function(c){
            var col = c.estado==='recuperado'||c.estado==='recuperada' ? 'var(--red)' : '#6b7280';
            return '<div class="li" style="background:var(--gs);opacity:.85;">'
              +'<div class="li-ic" style="background:var(--rim)">ARC</div>'
              +'<div style="flex:1;min-width:0">'
              +'<div style="font-size:12px;font-weight:700;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+E(c.id)+' — '+E(c.cli)+'</div>'
              +'<div style="font-size:10.5px;color:var(--ink3)">'+E(c.modelo)+' · '+E(c.fecha)+' · <span style="color:'+col+';font-weight:700">'+E(c.estado)+'</span></div>'
              +'</div>'
              +'<button class="btn btn-g btn-xs" data-id="'+E(c.id)+'" onclick="descargarContratoPDFById(this.dataset.id)">↓</button>'
              +'</div>';
          }).join('')}</div>
        </details>
      </div>`:''}
    </div>

    <!-- Vista previa -->
    <div id="cz">
      <div class="card" style="padding:40px 24px;text-align:center">
        <div style="font-size:56px;margin-bottom:14px;opacity:.2"></div>
        <div style="font-size:17px;font-weight:800;margin-bottom:6px">Vista previa del contrato</div>
        <div style="font-size:12px;color:var(--ink3);max-width:360px;margin:0 auto 18px;line-height:1.6">
          Selecciona un crédito activo de la lista de la izquierda y haz clic en <b>"Vista Previa"</b> para ver el documento generado.
        </div>
        <div style="display:inline-flex;gap:6px;padding:8px 14px;background:var(--surf2);border-radius:100px;font-size:11px;color:var(--ink3)">
          <span></span>
          <span>Los datos se toman automáticamente de Configuración</span>
        </div>
      </div>

      <!-- Checklist legal -->
      <div class="card" style="margin-top:12px;padding:14px">
        <div style="font-size:12.5px;font-weight:800;margin-bottom:10px"> Checklist legal antes de firmar</div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${['Verificar datos del cliente y de la moto','Revisar el plazo y cuotas acordados','Confirmar datos de la empresa y representante','Validar las condiciones especiales','Obtener firma y copia de cédula'].map(function(t){
            return '<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--surf2);border-radius:6px;font-size:11.5px"><span style="color:var(--green);font-weight:900">✓</span><span>'+t+'</span></div>';
          }).join('')}
        </div>
      </div>
    </div>

  </div>

  <!-- ═══ TIPOS DE DOCUMENTOS (al fondo) ═══ -->
  <div class="card" style="margin-top:14px">
    <div class="ch">
      <div>
        <div class="ct">Tipos de documentos</div>
        <div class="cs">Plantillas disponibles</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px">
      <div style="display:flex;align-items:center;gap:10px;padding:12px;background:linear-gradient(135deg,rgba(37,99,235,.08),rgba(124,109,255,.04));border:1px solid rgba(37,99,235,.2);border-radius:10px">
        <div style="width:42px;height:42px;border-radius:10px;background:linear-gradient(135deg,var(--p1),#60A5FA);flex-shrink:0"></div>
        <div style="flex:1">
          <div style="font-size:12.5px;font-weight:800">Contrato de Arrendamiento</div>
          <div style="font-size:10.5px;color:var(--ink3);margin-top:1px">Con Opción a Compra</div>
        </div>
        <span style="background:var(--green);color:#fff;padding:2px 8px;border-radius:10px;font-size:9px;font-weight:800">ACTIVO</span>
      </div>
      <div style="display:flex;align-items:center;gap:10px;padding:12px;background:var(--surf2);border:1px solid var(--rim2);border-radius:10px">
        <div style="width:42px;height:42px;border-radius:10px;background:linear-gradient(135deg,var(--amber),#ffa94d);flex-shrink:0"></div>
        <div style="flex:1">
          <div style="font-size:12.5px;font-weight:800">Pagaré</div>
          <div style="font-size:10.5px;color:var(--ink3);margin-top:1px">Documento ejecutivo de deuda</div>
        </div>
        <span style="background:var(--green);color:#fff;padding:2px 8px;border-radius:10px;font-size:9px;font-weight:800">ACTIVO</span>
      </div>
      <div style="display:flex;align-items:center;gap:10px;padding:12px;background:var(--surf2);border:1px solid var(--rim2);border-radius:10px">
        <div style="width:42px;height:42px;border-radius:10px;background:linear-gradient(135deg,var(--blue,#3b82f6),#60a5fa);flex-shrink:0"></div>
        <div style="flex:1">
          <div style="font-size:12.5px;font-weight:800">Carta de Instrucciones</div>
          <div style="font-size:10.5px;color:var(--ink3);margin-top:1px">Instrucciones de pago y cobro</div>
        </div>
        <span style="background:var(--green);color:#fff;padding:2px 8px;border-radius:10px;font-size:9px;font-weight:800">ACTIVO</span>
      </div>
    </div>
  </div>
  </div>`;
};

// ══════════════════════════════════════════════════════════════════
// ALERTA DE CONTRATO NUEVO (30-nov-2026)
// ══════════════════════════════════════════════════════════════════
// Lo pidió el Sr. Luis Márquez (Verificación Documental): en Contratos, abajo a la derecha, un aviso cada vez
// que se crea un contrato, con su hora. No se quita hasta que la persona lo cierra con su botón, y si hay
// varios se apilan. Es solo para Verificación.
// Decisiones de Adam: los ven solo quienes tienen el permiso de Verificación (hoy, «Lista negra») y NO los
// administradores; y si la persona cierra el navegador sin cerrarlos, le vuelven a salir al entrar.
// Lo que cada quien ya cerró se recuerda en su navegador (no se guarda nada en la base). La primera vez
// arranca «desde ahora»: los contratos de antes no avisan.
var CTR_AL_MAX = 4;                        // avisos a la vista; si hay más, se cuentan abajo (en un teléfono, 3)
var CTR_AL_ARRANQUE_MS = 5 * 60 * 1000;    // la primera vez arranca 5 minutos atrás, por si el reloj de esta computadora va adelantado
var _ctrAlMem = {};                        // por si el navegador no deja guardar: vale mientras la pestaña esté abierta

// Un crédito es «un contrato» cuando ya es una venta de verdad (no una solicitud por aprobar ni una anulada)
function ctrAlMomento(c){
  if(!c || c.eliminado || c.estado === 'pendiente_revision' || c.estado === 'rechazado' || c.estado === 'cancelado') return '';
  var m = c.aprobadoEn || c.creado;        // lo aprobado en Aprobaciones nace como contrato al aprobarse
  return (typeof m === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(m)) ? m : '';
}
// Lo guardado de cada persona: { desde: ISO, cerrados: { id: momento } }. (Se acepta también una lista de ids.)
function _ctrAlCerrados(est){
  var c = est && est.cerrados, m = Object.create(null);
  if(Array.isArray(c)) c.forEach(function(id){ if(id != null && id !== '') m[String(id)] = ''; });
  else if(c && typeof c === 'object') Object.keys(c).forEach(function(id){ m[id] = typeof c[id] === 'string' ? c[id] : ''; });
  return m;
}
// Los contratos que faltan por cerrar, del más nuevo al más viejo
function ctrAlPendientes(creds, est){
  var desde = String((est && est.desde) || ''), cerr = _ctrAlCerrados(est);
  if(!desde) return [];
  return (creds || []).map(function(c){ return { id: String((c && c.id) || ''), momento: ctrAlMomento(c), cli: String((c && c.cli) || ''), modelo: String((c && c.modelo) || '') }; })
    .filter(function(x){ return x.id && x.momento && x.momento > desde && !(x.id in cerr); })
    .sort(function(a, b){ return a.momento === b.momento ? b.id.localeCompare(a.id) : (a.momento < b.momento ? 1 : -1); });
}
var CTR_AL_MARGEN_MS = 24 * 3600 * 1000;
// Cerrar avisos. Devuelve el estado nuevo.
// La hora de un contrato la pone el reloj de quien lo vende, y un contrato puede llegar tarde (mala conexión):
// por eso lo cerrado se recuerda por su NÚMERO, y «desde» solo avanza sobre lo que tiene más de 24 horas y ya
// está todo cerrado. Así un contrato que llega después con una hora anterior igual avisa, y la lista de cerrados
// no crece sin fin (revisión independiente, 30-nov-2026).
function ctrAlCerrarEn(est, creds, ids, ahora){
  var desde = String((est && est.desde) || ''), cerr = _ctrAlCerrados(est), mom = Object.create(null);
  var todos = (creds || []).map(function(c){ return { id: String((c && c.id) || ''), momento: ctrAlMomento(c) }; }).filter(function(x){ return x.id && x.momento; });
  todos.forEach(function(x){ mom[x.id] = x.momento; });
  (ids || []).forEach(function(id){ if(id == null || id === '') return; id = String(id); cerr[id] = mom[id] || cerr[id] || ''; });
  Object.keys(cerr).forEach(function(id){ if(!cerr[id] && mom[id]) cerr[id] = mom[id]; });
  var limite = new Date((ahora ? new Date(ahora).getTime() : Date.now()) - CTR_AL_MARGEN_MS).toISOString();
  var cola = todos.filter(function(x){ return x.momento > desde; }).sort(function(a, b){ return a.momento === b.momento ? a.id.localeCompare(b.id) : (a.momento < b.momento ? -1 : 1); });
  var k = 0;
  while(k < cola.length && (cola[k].id in cerr) && cola[k].momento <= limite) k++;
  // no se corta entre dos contratos creados en el mismo instante (uno cerrado y el otro no)
  while(k > 0 && k < cola.length && cola[k].momento === cola[k - 1].momento) k--;
  if(k > 0) desde = cola[k - 1].momento;
  // lo cerrado que quedó antes de «desde» ya no hace falta recordarlo (lo de un contrato anulado se conserva
  // hasta entonces: si lo restauran, no vuelve a avisar)
  var out = {};
  Object.keys(cerr).sort().forEach(function(id){ if(!cerr[id] || cerr[id] > desde) out[id] = cerr[id]; });
  return { desde: desde, cerrados: out };
}
// «hoy a las 3:45 pm», «ayer a las…», o la fecha
function ctrAlHoraTxt(iso, ahora){
  var d = new Date(iso), h = ahora || new Date();
  if(isNaN(d.getTime())) return '';
  var hh = d.getHours(), mm = d.getMinutes(), hora = (hh % 12 || 12) + ':' + (mm < 10 ? '0' : '') + mm + (hh >= 12 ? ' pm' : ' am');
  var dia = function(x){ return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate(); };
  var ayer = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1);
  if(dia(d) === dia(h)) return 'hoy a las ' + hora;
  if(dia(d) === dia(ayer)) return 'ayer a las ' + hora;
  var meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return 'el ' + d.getDate() + ' ' + meses[d.getMonth()] + (d.getFullYear() !== h.getFullYear() ? ' ' + d.getFullYear() : '') + ' a las ' + hora;
}

// Todos los contratos en el orden del listado (el más nuevo arriba): para las flechas de «Ver contrato» cuando
// el contrato abierto todavía no está en el listado de la pantalla (recién llegó, o lo esconde el buscador)
function ctrIdsOrdenados(creds){
  var num = function(c){ return parseInt(String(c.id || '').replace(/\D/g, ''), 10) || 0; };
  return (creds || []).filter(function(c){ return c && !c.eliminado && c.id != null && c.id !== ''; })
    .sort(function(a, b){ var f = String(b.fecha || '').localeCompare(String(a.fecha || '')); return f !== 0 ? f : (num(b) - num(a)); })
    .map(function(c){ return String(c.id); });
}

// ── De aquí en adelante, el panel ──
function _ctrAlEsc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(m){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
// Solo Verificación: quien tiene el permiso «Lista negra» y no es administrador (ni vendedor de concesionario)
function ctrAlPuede(){
  if(typeof S === 'undefined' || !S || !S.currentUser) return false;
  if(typeof lnAqui === 'function' && !lnAqui()) return false;                 // PAGASI 18 ya no hace contratos
  if(typeof isAdminUser === 'function' && isAdminUser()) return false;
  if(typeof isVendedorConcesionarioRole === 'function' && isVendedorConcesionarioRole()) return false;
  if(typeof hasModuleAccess === 'function' && !hasModuleAccess('contratos')) return false;   // sin Contratos no hay dónde verlos
  return (typeof getCurrentPerms === 'function' ? getCurrentPerms() : []).indexOf('listanegra') > -1;
}
function _ctrAlClave(){ return 'pagasi_ctr_alertas_' + String((S.currentUser && S.currentUser.uid) || ''); }
function ctrAlLeer(){
  var k = _ctrAlClave(), est = null;
  try { est = JSON.parse(localStorage.getItem(k) || 'null'); } catch(e){ est = null; }
  if(!est || typeof est.desde !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(est.desde)) est = _ctrAlMem[k] || null;
  if(!est){ est = { desde: new Date(Date.now() - CTR_AL_ARRANQUE_MS).toISOString(), cerrados: {} }; _ctrAlGuardar(est); }      // primera vez: desde ahora
  est.cerrados = _ctrAlCerrados(est);
  return est;
}
function _ctrAlGuardar(est){
  var k = _ctrAlClave(); _ctrAlMem[k] = est;
  try { localStorage.setItem(k, JSON.stringify(est)); } catch(e){}
}
function ctrAlFuera(){ var c = typeof document !== 'undefined' && document.getElementById('ctr-alertas'); if(c && c.parentNode) c.parentNode.removeChild(c); }
function ctrAlHtml(pend, ahora){
  var tarjeta = function(x){
    return '<div role="status" style="pointer-events:auto;background:var(--surf,#fff);color:var(--ink,#0f172a);border:1px solid var(--rim2,#cbd5e1);border-left:4px solid var(--p1,#2563EB);border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.22);padding:10px 12px;font-size:12.5px;line-height:1.45">'
      + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px"><div style="font-weight:900;font-size:13px;color:var(--p1,#2563EB)">Contrato nuevo</div>'
      + '<button type="button" data-id="' + _ctrAlEsc(x.id) + '" onclick="ctrAlCerrar(this.dataset.id)" aria-label="Cerrar el aviso del contrato ' + _ctrAlEsc(x.id) + '" style="border:1px solid var(--rim,#e2e8f0);background:var(--surf2,#f1f5f9);color:var(--ink2,#334155);border-radius:8px;padding:2px 9px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit">✕ Cerrar</button></div>'
      + '<div style="font-weight:800;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + _ctrAlEsc(x.id) + (x.cli ? ' · ' + _ctrAlEsc(x.cli) : '') + '</div>'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:2px"><span style="color:var(--ink3,#64748b)">Creado ' + _ctrAlEsc(ctrAlHoraTxt(x.momento, ahora)) + '</span>'
      + '<button type="button" data-id="' + _ctrAlEsc(x.id) + '" onclick="verContratoById(this.dataset.id)" style="border:0;background:none;color:var(--p1,#2563EB);font-weight:800;font-size:12px;cursor:pointer;padding:2px 0;font-family:inherit">Ver</button></div></div>';
  };
  var max = (typeof window !== 'undefined' && window.innerWidth <= 640) ? 3 : CTR_AL_MAX;
  var ver = pend.slice(0, max), mas = pend.length - ver.length;
  return ver.map(tarjeta).join('')
    + (mas > 0 ? '<div style="pointer-events:auto;background:var(--surf,#fff);border:1px solid var(--rim2,#cbd5e1);border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.22);padding:8px 12px;font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:10px"><span style="font-weight:800">y ' + mas + ' contrato' + (mas === 1 ? '' : 's') + ' más sin cerrar</span>'
      + '<button type="button" onclick="ctrAlCerrarTodos()" style="border:1px solid var(--rim,#e2e8f0);background:var(--surf2,#f1f5f9);color:var(--ink2,#334155);border-radius:8px;padding:3px 9px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit">Cerrar todos</button></div>' : '');
}
// Se llama cada vez que el panel cambia o redibuja una pantalla: pinta los avisos si se está en Contratos, y si no, los quita
function ctrAlPintar(){
  if(typeof document === 'undefined') return;
  if(typeof S === 'undefined' || !S || S.page !== 'contratos' || !ctrAlPuede()){ ctrAlFuera(); return; }
  var pend = ctrAlPendientes(S.creds, ctrAlLeer());
  if(!pend.length){ ctrAlFuera(); return; }
  var c = document.getElementById('ctr-alertas');
  if(!c){
    // z-index 900: por encima de la página y por DEBAJO de cualquier ventana (las fichas van en 1000, la solicitud
    // en 2000 y «Ver contrato» en 3000): un aviso no tapa los botones de una ventana abierta.
    c = document.createElement('div'); c.id = 'ctr-alertas';
    c.setAttribute('aria-label', 'Contratos nuevos');
    c.style.cssText = 'position:fixed;right:18px;bottom:' + ((typeof window !== 'undefined' && window.innerWidth <= 1024) ? '92px' : '18px') + ';z-index:900;display:flex;flex-direction:column;gap:8px;width:300px;max-width:calc(100vw - 36px);max-height:calc(100vh - 120px);overflow-y:auto;pointer-events:none';
    document.body.appendChild(c);
  }
  c.innerHTML = ctrAlHtml(pend);
}
function ctrAlCerrar(id){
  if(!ctrAlPuede()) return;
  _ctrAlGuardar(ctrAlCerrarEn(ctrAlLeer(), S.creds, [String(id || '')]));
  ctrAlPintar();
}
function ctrAlCerrarTodos(){
  if(!ctrAlPuede()) return;
  var est = ctrAlLeer();
  _ctrAlGuardar(ctrAlCerrarEn(est, S.creds, ctrAlPendientes(S.creds, est).map(function(x){ return x.id; })));
  ctrAlPintar();
}

// ══════════════════════════════════════════════════════════════════════════
// FLECHAS EN «DETALLE DEL CRÉDITO» (Luis Márquez, Verificación — «Visualización de Contratos II», 2-dic-2026)
// ══════════════════════════════════════════════════════════════════════════
// En Contratos, al tocar una fila se abre «Detalle del Crédito». Abajo a la izquierda van dos flechas: la de la
// izquierda pasa al crédito anterior y la de la derecha al siguiente, en el mismo orden y con el mismo sentido que
// las flechas de «Ver contrato» (anterior = el más viejo; siguiente = el más nuevo). En el primero o el último, la
// flecha que no lleva a ningún lado sale apagada. Con el teclado: flecha izquierda, flecha derecha y Esc para cerrar.
// Solo dentro de Contratos: el mismo detalle abierto desde Créditos, Cobranza o un cliente queda como estaba.
var _detNav = { ids: [], actual: '' };
var _detNavOrden = null;   // mientras se pasa con las flechas: el orden con el que se empezó
function detNavAqui(){ return typeof S !== 'undefined' && !!S && S.page === 'contratos'; }
function detNavPintar(id){
  var pie = (typeof document !== 'undefined') ? document.getElementById('mft') : null;
  if(!pie) return false;
  var viejo = document.getElementById('det-nav');
  if(viejo && viejo.parentNode) viejo.parentNode.removeChild(viejo);
  var cajaVieja = document.getElementById('det-nav-botones');
  if(cajaVieja && cajaVieja.parentNode === pie) pie.innerHTML = cajaVieja.innerHTML;   // el pie, como lo dejó openAmort
  if(!detNavAqui() || typeof ctrNavVecino !== 'function'){ _detNav = { ids: [], actual: '' }; return false; }
  // El orden es el de las filas que se ven en el listado; si el crédito no está entre ellas (un filtro puesto), el de todos
  var ids;
  if(_detNavOrden && _detNavOrden.indexOf(String(id)) > -1) ids = _detNavOrden;   // pasando con las flechas: el mismo orden
  else {
    ids = (typeof ctrNavIdsDelListado === 'function') ? ctrNavIdsDelListado() : [];
    if(ids.indexOf(String(id)) < 0) ids = (typeof ctrIdsOrdenados === 'function') ? ctrIdsOrdenados(S.creds) : [];
    // solo los que el detalle puede abrir (openAmort busca el número tal cual está guardado)
    var hay = Object.create(null);
    (S.creds || []).forEach(function(c){ if(c && typeof c.id === 'string') hay[c.id] = true; });
    ids = ids.filter(function(x){ return hay[x] === true; });
  }
  _detNav = { ids: ids, actual: String(id) };
  var ant = ctrNavVecino(ids, id, -1), sig = ctrNavVecino(ids, id, 1);
  var apagada = ' style="opacity:.35;cursor:not-allowed" disabled';   // que se vea apagada, como las de «Ver contrato»
  var d = document.createElement('div');
  d.id = 'det-nav';
  // margin-right:auto: en un teléfono las flechas quedan en su propia línea, y ahí también van a la izquierda
  d.style.cssText = 'display:flex;gap:6px;flex:0 0 auto;align-self:flex-end;margin-right:auto';
  d.innerHTML = '<button type="button" class="btn btn-g" id="det-nav-ant" onclick="detNavIr(-1)" title="Crédito anterior (flecha izquierda)" aria-label="Crédito anterior"' + (ant ? '' : apagada) + '>←</button>'
              + '<button type="button" class="btn btn-g" id="det-nav-sig" onclick="detNavIr(1)" title="Crédito siguiente (flecha derecha)" aria-label="Crédito siguiente"' + (sig ? '' : apagada) + '>→</button>';
  // Los botones de siempre no caben en una línea junto a las flechas: pasan a una caja a la derecha que usa dos
  // líneas si hace falta, y las flechas quedan abajo a la izquierda. (Son botones recién escritos por openAmort,
  // con su onclick en el propio botón: volver a escribirlos no les quita nada.)
  var caja = document.createElement('div');
  caja.id = 'det-nav-botones';
  caja.style.cssText = 'display:flex;flex-wrap:wrap;gap:7px;justify-content:flex-end;flex:1 1 320px;min-width:0';
  caja.innerHTML = pie.innerHTML;
  pie.innerHTML = '';
  pie.appendChild(d);
  pie.appendChild(caja);
  return true;
}
// ¿Está a la vista el detalle con sus flechas? (la ventana abierta y el pie todavía con ellas)
function detNavAbierto(){
  if(!_detNav.actual || typeof document === 'undefined') return false;
  var ov = document.getElementById('ov');
  return !!(ov && ov.style && ov.style.display !== 'none' && document.getElementById('det-nav'));
}
function detNavIr(paso){
  if(!detNavAbierto() || typeof ctrNavVecino !== 'function' || typeof openAmort !== 'function') return false;
  var v = ctrNavVecino(_detNav.ids, _detNav.actual, paso);
  if(!v) return false;
  // el orden no cambia mientras se pasa de uno a otro, aunque el listado de atrás se redibuje: se fija ANTES de
  // pintar, para que la flecha apagada salga de ese mismo orden
  _detNavOrden = _detNav.ids;
  try { openAmort(v); } finally { _detNavOrden = null; }
  if(_detNav.actual !== String(v)) return false;   // el detalle no llegó a abrir ese crédito
  var cuerpo = document.getElementById('mbd'); if(cuerpo) cuerpo.scrollTop = 0;
  return true;
}
function detNavTapado(){
  var capas = ['contrato-overlay', 'ln-ventana'];
  for(var i = 0; i < capas.length; i++){
    var e = document.getElementById(capas[i]);
    if(e && (!e.style || e.style.display !== 'none')) return true;
  }
  return false;
}
function detNavTecla(ev){
  if(!ev || !detNavAbierto()) return false;
  if(ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return false;
  // con otra ventana encima (el contrato a pantalla completa, la lista negra) las teclas son de esa ventana
  if(detNavTapado()) return false;
  var t = ev.target, tag = (t && t.tagName) ? String(t.tagName).toUpperCase() : '';
  if(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return false;
  var hecho = false;
  if(ev.key === 'ArrowLeft') hecho = detNavIr(-1);
  else if(ev.key === 'ArrowRight') hecho = detNavIr(1);
  else if(ev.key === 'Escape'){ if(typeof closeM === 'function'){ closeM(); hecho = true; } }
  if(hecho && ev.preventDefault) ev.preventDefault();
  return hecho;
}
if(typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', detNavTecla);

