// Vista compartida de las operaciones de ventas de PAGASI 18.
var CV18UI = (function(){
  var borradores = Object.create(null), ocupado = false;
  function esc(s){ return _lbEsc(s); }
  function monto(x){ return 'Bs ' + Number(x || 0).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2}); }
  function puede(){ return isAdminUser() || hasModuleAccess('conta'); }
  function periodoActual(){
    if(S.reportesTab === 'imprentaensayo') return CV18.activo(S.lbPeriodo) ? S.lbPeriodo : '2026-10';
    return S.reportesTab === 'quickbooks' ? _qbEstado().periodo : _lbEstado('ventas').periodo;
  }
  function repintar(){
    if(typeof document === 'undefined') return;
    var el = document.getElementById('cv18-panel');
    if(el) el.outerHTML = panel(el.getAttribute('data-periodo'));
  }
  function datos(periodo){
    var c = CV18.leer(periodo);
    return c.registro ? c.registro.datos : borradores[periodo];
  }
  function tabla(d, imprimir){
    var imprenta = !imprimir && S.reportesTab === 'imprentaensayo';
    var q = imprimir ? '' : String(S.cv18Buscar || '').toLowerCase().trim();
    var ds = d.documentos.filter(function(x){ return !q || [x.id,x.numero,x.control,x.cred,x.cliente,x.rif].join(' ').toLowerCase().includes(q); });
    var filas = ds.map(function(x){ return '<tr>' + [x.numero || 'Pendiente',x.control || 'Pendiente',x.id,x.cliente,x.cred,
      _lbFechaVE(x.fechaCobro),_lbFechaVE(x.fechaEmision),(x.tasa == null ? 'Varias, según Excel' : Number(x.tasa).toLocaleString('es-VE',{maximumFractionDigits:8}) + ' (' + x.tasaMoneda.toUpperCase() + ')'),
      monto(x.exento),monto(x.base),monto(x.iva),monto(x.igtf),monto(x.total)].map(function(v,i){
        var accion = imprenta && i === 2 ? ' <button class="btn btn-g btn-sm" data-operacion="' + esc(x.id) + '" onclick="EnsayoImprenta18.estado(this.dataset.operacion)">Estado</button>' : '';
        return '<td style="padding:6px;border:1px solid var(--rim);white-space:nowrap">' + esc(v) + accion + '</td>';
      }).join('') + '</tr>'; }).join('');
    return '<p>' + ds.length + ' de ' + d.documentos.length + ' documentos. Los totales corresponden al período completo.</p>'
      + '<div style="overflow:auto;max-height:' + (imprimir ? 'none' : '520px') + '"><table style="border-collapse:collapse;font-size:11px;width:100%"><thead><tr>'
      + ['Factura','Control','Operación','Cliente','Crédito','Último cobro','Emisión prevista','Tasa Bs','Exento Bs','Base Bs','IVA Bs','IGTF Bs','Total Bs'].map(function(v){ return '<th style="padding:7px;border:1px solid var(--rim);text-align:left">' + v + '</th>'; }).join('') + '</tr></thead><tbody>' + filas + '</tbody></table></div>';
  }
  function panel(periodo){
    var c = CV18.leer(periodo), d = datos(periodo), reg = c.registro;
    var h = '<section id="cv18-panel" data-periodo="' + esc(periodo) + '" class="card" style="margin-bottom:14px" data-noi18n>'
      + '<div class="ch"><div><div class="ct">Libro de ventas · PAGASI 18</div><div class="cs">Mismas operaciones para el libro y QuickBooks · bolívares</div></div>'
      + '<span class="bdg ' + (reg ? 'b-a' : 'b-b') + '">' + (reg ? (reg.cabecera.estado === 'cerrado' ? 'Cerrado' : 'Precierre guardado') : 'Vista previa') + '</span></div>'
      + '<label>Mes de los cobros <input class="fi" type="month"' + (S.reportesTab === 'imprentaensayo' ? ' min="2026-10"' : '') + ' value="' + esc(periodo) + '" onchange="CV18UI.periodo(this.value)"></label>';
    if(c.cargando) return h + '<p>Consultando el precierre en el servidor…</p></section>';
    if(c.error) return h + '<p role="alert">No se pudieron verificar las cifras guardadas: ' + esc(c.error) + '</p><button class="btn btn-g" onclick="CV18UI.actualizar()">Reintentar</button></section>';
    if(!d) return h + '<p>' + (periodo === '2026-10' ? 'Octubre conserva los importes y las tasas del Excel declarado aprobado por Jesús. No se recalcula con tasas de emisión ni se extrae nuevamente el IVA.' : 'Prepara el listado del período para revisar todas las operaciones pendientes de emisión. No se toman los recibos de caja como facturas fiscales.') + '</p>'
      + (puede() ? '<button class="btn btn-p" onclick="CV18UI.preparar()">Preparar vista previa en Bs</button>' : '<p>El contador o un administrador prepara y guarda el precierre.</p>') + '</section>';
    var historico = d.criterio === 'excel-declarado', faltaConciliar = periodo === '2026-10' && !historico;
    var t = d.totales, vencidas = CV18.vencidas(d), sinNumero = d.documentos.filter(function(x){ return !x.numero || !x.control; }).length;
    var meses = Array.from(new Set(d.documentos.map(function(x){ return x.fechaEmision.slice(0,7); }))).sort();
    h += '<p><b>' + t.documentos + ' documentos</b> · ' + d.documentos.reduce(function(n,x){ return n+x.pagoIds.length; },0) + ' cobros incluidos · '
      + d.pendientes.length + (historico ? ' cobros excluidos en la conciliación aprobada.</p>' : ' cobros sin incluir (pendientes de cuota o sin ingreso facturable).</p>')
      + '<p>Exento: <b>' + monto(t.exento) + '</b> · Base gravada: <b>' + monto(t.base) + '</b> · IVA: <b>' + monto(t.iva)
      + '</b> · IGTF: <b>' + (historico ? 'no informado en este Excel' : monto(t.igtf)) + '</b> · Total: <b>' + monto(t.total) + '</b></p>'
      + (historico ? '<p><span class="bdg b-g">Octubre declarado · Excel conservado</span> Importes y tasas originales de ' + esc(d.fuenteDeclarada.archivo) + ', hoja ' + esc(d.fuenteDeclarada.hoja) + '. Aprobado por Jesús el 10/12/2026. Las fechas previstas de emisión se muestran aparte y no cambian los importes históricos.</p>'
        : '<p>Fechas de emisión previstas en ' + esc(meses.join(', ')) + '. Tasas de esas fechas, conservadas con el detalle. El mes de los cobros y el mes fiscal pueden diferir.</p>')
      + (sinNumero ? '<p><span class="bdg b-a">' + sinNumero + ' pendientes de emisión fiscal</span> La vista previa no reserva números ni acredita una emisión ante la imprenta.</p>'
        : '<p><span class="bdg b-g">Numeración vinculada</span> Administración registró los números y controles de las facturas emitidas.</p>');
    if(reg) h += '<p>Revisión ' + reg.cabecera.revision + ' · guardada por ' + esc(reg.cabecera.por) + '. ' + esc(reg.cabecera.motivo) + '</p>';
    if(faltaConciliar) h += '<p role="alert"><span class="bdg b-r">Pendiente de conciliar</span> Esta revisión usa el cálculo anterior. Administración debe conciliarla con el Excel declarado antes de exportar.</p>';
    if(historico && d.fuenteDeclarada.diferenciaRedondeoIVA) h += '<p>Se conserva la precisión original del Excel: el IVA total declarado es ' + monto(t.iva) + '. Sumar el IVA ya redondeado a dos decimales por documento produce una diferencia de ' + monto(d.fuenteDeclarada.diferenciaRedondeoIVA) + ', aceptada previamente por Jesús. No se agrega un ajuste a ninguna factura.</p>';
    if(historico && d.fuenteDeclarada.diferenciaComponentes) h += '<p>El total también conserva la suma con precisión original. Al sumar los componentes ya redondeados se obtiene una diferencia de ' + monto(Math.abs(d.fuenteDeclarada.diferenciaComponentes)) + '.</p>';
    if(vencidas) h += '<p role="alert"><span class="bdg b-r">Revisar fechas</span> ' + vencidas + ' fechas quedaron fuera de los 45 días. ' + (historico ? 'Administración debe revisar las fechas de emisión; los importes y tasas declarados se conservan.' : 'Se conserva el precierre; administración debe revisar fechas y tasas antes de emitir.') + '</p>';
    var fechaMinima = EnsayoImprenta18.primeraFecha(CV18.hoy());
    if(historico && reg && reg.cabecera.estado === 'precierre' && sinNumero === t.documentos && !reg.cabecera.numeradas && vencidas &&
        isAdminUser() && S.reportesTab === 'imprentaensayo' && fechaMinima.startsWith(periodo + '-')) {
      h += '<details><summary>Actualizar fecha de emisión prevista</summary><p>Se guardará el ' + esc(_lbFechaVE(fechaMinima)) +
        ' como fecha prevista para los ' + t.documentos + ' documentos de octubre. Se conservan los cobros, tasas e importes del Excel declarado.</p>' +
        '<button class="btn btn-p btn-sm" onclick="CV18UI.guardarFechaOctubre(this)">Guardar fecha del precierre</button></details>';
    }
    if(reg && CV18.cambios(d)) h += '<p role="alert"><span class="bdg b-a">Cambios posteriores</span> Los cobros actuales difieren de la copia guardada. Los reportes siguen usando el precierre.</p>';
    if(d.pendientes.length) h += '<details><summary>Ver cobros no incluidos (' + d.pendientes.length + ')</summary><p>' + esc(d.pendientes.join(', ')) + '</p></details>';
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">'
      + '<button class="btn btn-g btn-sm" onclick="CV18UI.exportar(\'libro\')">Excel del libro en Bs</button>'
      + '<button class="btn btn-g btn-sm" onclick="CV18UI.exportar(\'pdf\')">PDF del listado</button>'
      + '<button class="btn btn-g btn-sm" onclick="CV18UI.exportar(\'quickbooks\')">Excel para QuickBooks en Bs</button>';
    if(!reg && puede()) h += '<button class="btn btn-p btn-sm" onclick="CV18UI.guardar()">Guardar precierre y bloquear el mes</button>';
    if(reg && reg.cabecera.estado === 'precierre' && isAdminUser() && !d.documentos.some(function(x){ return x.numero; })) h += '<button class="btn btn-g btn-sm" onclick="CV18UI.revisar()">Revisar configuración (administración)</button>';
    if(reg && reg.cabecera.estado === 'precierre' && isAdminUser()) h += '<button class="btn btn-g btn-sm" onclick="CV18UI.vincular()">Vincular factura ya emitida</button>';
    h += '<button class="btn btn-g btn-sm" onclick="CV18UI.actualizar()">Actualizar lectura</button></div>'
      + '<label>Buscar cliente, operación o factura <input class="fi" id="cv18-buscar" value="' + esc(S.cv18Buscar || '') + '" oninput="CV18UI.buscar(this.value)"></label>'
      + '<div id="cv18-tabla">' + tabla(d,false) + '</div></section>';
    return h;
  }
  function periodo(v){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return;
    if(S.reportesTab === 'imprentaensayo' && !CV18.activo(v)){ toast('Imprenta muestra períodos desde octubre de 2026.','info'); repintar(); return; }
    S.lbPeriodo = v; S.qbPeriodo = v; S.cv18Buscar = ''; nav('reportes');
  }
  async function preparar(){
    if(ocupado || !puede()) return;
    ocupado = true;
    try{ toast(periodoActual() === '2026-10' ? 'Leyendo el detalle del Excel declarado…' : 'Preparando las operaciones y las tasas de emisión…','info');
      var p = periodoActual(); borradores[p] = await CV18.preparar(p); repintar();
    }catch(e){ toast(e.message,'error'); }finally{ ocupado = false; }
  }
  async function guardar(revision, motivo, nuevo){
    if(ocupado || !puede()) return;
    var p = periodoActual(), c = CV18.leer(p), d = nuevo || borradores[p];
    if(!d || c.cargando || c.error) return;
    if(p === '2026-10' && d.criterio !== 'excel-declarado'){ toast('Prepara octubre desde el Excel declarado.','error'); return; }
    if(CV18.cambios(d)){ toast('Los cobros cambiaron desde que preparaste la vista. Prepara y revisa el listado de nuevo.','error'); return; }
    if(!confirm('Guardar el precierre de ' + p + ': ' + d.totales.documentos + ' documentos, IVA ' + monto(d.totales.iva) + ', total ' + monto(d.totales.total)
      + '.\n\nQuedan fuera ' + d.pendientes.length + ' cobros sin factura preparada. Se bloquearán los movimientos de los usuarios en ese mes. Las revisiones administrativas conservarán historial. No se emitirán facturas.\n\n¿Guardar?')) return;
    ocupado = true;
    try{ await DB.guardarPrecierreVentas18(d,revision || 0,motivo || 'Precierre revisado por el contador o administración');
      delete borradores[p]; await CV18.leer(p,true).promesa; toast('Precierre guardado. Ambos reportes usan la misma copia.','success');
    }catch(e){ toast(e.message,'error'); }finally{ ocupado = false; }
  }
  async function revisar(){
    if(!isAdminUser() || ocupado) return;
    var p = periodoActual(), c = CV18.leer(p), motivo = prompt('Motivo de la revisión durante la configuración de la imprenta (se conservará la revisión anterior):');
    if(!motivo || motivo.trim().length < 10){ if(motivo) toast('Describe el motivo con al menos 10 caracteres.','error'); return; }
    ocupado = true;
    try{ var d = await CV18.preparar(p); ocupado = false; await guardar(c.registro.cabecera.revision,motivo,d); }
    catch(e){ ocupado = false; toast(e.message,'error'); }
  }
  async function guardarFechaOctubre(boton){
    if(ocupado || !isAdminUser() || periodoActual() !== '2026-10') return;
    var c = CV18.leer('2026-10'), reg = c.registro;
    if(!reg || c.cargando || c.error || reg.cabecera.estado !== 'precierre' || reg.cabecera.numeradas) return;
    ocupado = true;
    boton.disabled = true;
    try{
      var d = CV18.reprogramarOctubre(reg.datos,CV18.hoy());
      await DB.guardarPrecierreVentas18(d,reg.cabecera.revision,'Fecha de emisión prevista al límite de 45 días: ' + d.documentos[0].fechaEmision + '. Se conserva el Excel declarado.');
      var lectura = CV18.leer('2026-10',true);
      await lectura.promesa;
      if(lectura.error) throw new Error('La fecha se guardó. Actualiza la lectura para verificar la revisión.');
      toast('Fecha del precierre guardada.','success');
    }catch(e){ toast(e.message,'error'); }
    finally{ ocupado = false; boton.disabled = false; }
  }
  async function vincular(){
    if(ocupado || !isAdminUser()) return;
    var p = periodoActual(), d = datos(p), id = prompt('ID de la operación del listado cuya factura YA fue emitida:');
    if(p === '2026-10' && d.criterio !== 'excel-declarado'){ toast('Concilia octubre con el Excel declarado antes de vincular facturas.','error'); return; }
    if(!id) return;
    var x = d.documentos.find(function(o){ return o.id === id.trim(); });
    if(!x){ toast('No se encontró esa operación.','error'); return; }
    var n = prompt('Número fiscal real, tal como lo confirmó la imprenta:'); if(!n) return;
    var control = prompt('Número de control real de la imprenta:'); if(!control) return;
    if(!confirm('Vincular la factura ' + n + ' y control ' + control + ' con ' + x.id + '.\n\nConfirma que la factura emitida tiene fecha ' + x.fechaEmision + ' y total ' + monto(x.total) + ', iguales al precierre. No se pueden reemplazar después.')) return;
    ocupado = true;
    try{ await DB.vincularFacturaVentas18(p,x.id,n.trim(),control.trim()); await CV18.leer(p,true).promesa; toast('Número y control vinculados sin recalcular importes.','success'); }
    catch(e){ toast(e.message,'error'); }finally{ ocupado = false; }
  }
  async function exportar(tipo, periodo){
    var p = periodo || periodoActual(), c = CV18.leer(p,true); await c.promesa;
    if(c.error){ toast(c.error,'error'); return; }
    var d = c.registro ? c.registro.datos : borradores[p];
    if(!d){ toast('Prepara primero la vista previa.','error'); return; }
    if(p === '2026-10' && d.criterio !== 'excel-declarado'){ toast('Octubre debe conciliarse con el Excel declarado antes de exportar.','error'); return; }
    var nombre = 'PAGASI18_' + p + (c.registro ? '_precierre_r' + c.registro.cabecera.revision : '_VISTA_PREVIA');
    if(tipo === 'quickbooks'){
      if(!c.registro || d.documentos.some(function(x){ return !x.numero || !x.control; })){
        toast('La importación a QuickBooks requiere las facturas numeradas y sus controles. Puedes revisar y descargar el libro completo antes de emitir.','error'); return;
      }
      var filasQB = CV18.filasQuickbooks(d), partes = [[]], grupo = [], ultimo = '';
      function agregarGrupo(){
        if(!grupo.length) return;
        var actual = partes[partes.length-1];
        if(actual.length && actual.length + grupo.length > 999){ actual = []; partes.push(actual); }
        actual.push.apply(actual,grupo); grupo = [];
      }
      filasQB.forEach(function(r){ if(ultimo && ultimo !== r[0]) agregarGrupo(); grupo.push(r); ultimo = r[0]; }); agregarGrupo();
      partes.forEach(function(filas,i){ setTimeout(function(){
        xlsxEscribir(nombre + '_QuickBooks_Bs' + (partes.length > 1 ? '_parte_' + (i+1) : '') + '.xlsx',[qbHoja('facturas',filas)]);
      },i*500); });
      var reg = {tipo:'facturas',formato:'excel',en:new Date().toISOString(),por:(S.currentUser || {}).nombre || '',
        periodo:p,corte:'',cantidad:d.documentos.length,hasta:d.documentos[d.documentos.length-1].numero,modo:'todo',busqueda:'',revisionPrecierre:c.registro.cabecera.revision};
      if(_qbDescargas) _qbPonerDescarga(_qbDescargas,'',reg);
      await DB.anotarDescargaQuickbooks('',reg);
      if(partes.length > 1) toast('Descarga en ' + partes.length + ' archivos: cada factura permanece completa.','success');
      return;
    }
    if(tipo === 'pdf') return _abrirVentanaImpresion('PAGASI 18 · Libro de ventas · Precierre ' + p,
      '<h2>PAGASI 18 · Libro de ventas · Precierre ' + esc(p) + '</h2><p>Bolívares. Pendiente de emisión fiscal para las operaciones sin número y control.</p>'
      + '<p>Exento ' + monto(d.totales.exento) + ' · Base ' + monto(d.totales.base) + ' · IVA ' + monto(d.totales.iva) + ' · Total ' + monto(d.totales.total) + '</p>' + tabla(d,true),{horizontal:true});
    var D = {empresa:getEmpresa(),st:{periodo:p,resumenDe:'MES'},filas:CV18.filasLibro(d),calc:lbVentasCalculo(CV18.filasLibro(d),p,'MES'),filtrado:false};
    D.calc.totalMes = D.filas.length;
    if(d.fuenteDeclarada){
      D.calc.controles[0] = {concepto:'Conciliación con el Excel declarado, conservando su precisión original',estado:'CUADRA'};
      D.calc.controles.push({concepto:'Redondeo de componentes: se conserva el original, sin ajuste a facturas',estado:monto(Math.abs(d.fuenteDeclarada.diferenciaComponentes || 0))});
    }
    var hoja = lbHojaExcel('ventas',D);
    hoja.rows[2][0].v = 'PRECIERRE · ' + hoja.rows[2][0].v;
    hoja.rows.forEach(function(row){ row.forEach(function(cell,i){
      if(cell === 'Dólares (USD)') row[i] = 'Bolívares (VES)';
      else if(cell && cell.v === 'Dólares (USD)') cell.v = 'Bolívares (VES)';
    }); });
    // Conservar las posiciones de los merges del libro existente.
    hoja.rows.push([{v:'PRECIERRE · Las operaciones sin número y control siguen pendientes de emisión fiscal. Mes de cobros: ' + p,s:'nota'}]);
    if(d.fuenteDeclarada) hoja.rows.push([{v:'FUENTE: ' + d.fuenteDeclarada.archivo + ' · ' + d.fuenteDeclarada.hoja + '. Tasas e importes originales, IVA aparte. Se conserva la precisión del Excel declarado; no se distribuyen ajustes de céntimos.',s:'nota'}]);
    var detalle = {name:'Detalle del precierre',cols:[24,34,18,18,16,16,16,16,16,16],rows:[
      ['Operación','Cobros incluidos','Fecha último cobro','Emisión prevista','Tasa Bs','Moneda referencia','Fecha tasa','Factura','Control','Total Bs']
    ].concat(d.documentos.map(function(x){ return [x.id,x.pagoIds.join(', '),x.fechaCobro,x.fechaEmision,x.tasa,x.tasaMoneda,x.tasaFecha,x.numero,x.control,{v:x.total,s:'montoSimple'}]; }))};
    var hojas = [hoja,detalle];
    if(d.fuenteDeclarada) hojas.push({name:'Tasas del Excel',cols:[24,24,18,20],rows:[['Operación','Cobro incluido','Fecha original','Tasa original Bs']].concat(d.documentos.flatMap(function(x){ return x.tasasOriginales.map(function(t){ return [x.id,t.pagoId,t.fecha,t.tasa]; }); }))});
    return xlsxEscribir(nombre + '_Libro_Bs.xlsx',hojas);
  }
  return {panel:panel,repintar:repintar,periodo:periodo,periodoActual:periodoActual,datos:datos,preparar:preparar,guardar:guardar,revisar:revisar,guardarFechaOctubre:guardarFechaOctubre,vincular:vincular,exportar:exportar,
    actualizar:function(){ CV18.leer(periodoActual(),true); repintar(); },
    buscar:function(v){ S.cv18Buscar = v; var el = document.getElementById('cv18-tabla'); if(el) el.innerHTML = tabla(datos(periodoActual()),false); }};
})();
