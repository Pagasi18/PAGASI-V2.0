// Octubre declarado: el Excel aprobado es la fuente. Puro; no modifica pagos.
var Ventas18Declarado = (function(){
  function r2(n){ return Math.round(Number(n)*100)/100; }
  function total(xs,k){ return r2(xs.reduce(function(s,x){ return s+x[k]; },0)); }
  function fechaPrevista(f,hoy){
    var d = new Date(hoy+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()-45);
    var min = d.toISOString().slice(0,10); return f < min ? min : f > hoy ? hoy : f;
  }
  function preparar(f, opciones){
    opciones = opciones || {};
    if(!f || f.version !== 1 || f.proyecto !== 'pagasi-v2' || f.periodo !== '2026-10' || f.criterio !== 'excel-declarado') throw new Error('Falta el Excel de octubre aprobado por el contador.');
    var filas = new Map(), usados = new Set(), excluidos = new Set(opciones.excluidos || []), documentos = [];
    f.filas.forEach(function(arr){
      var p = {}; f.columnas.forEach(function(k,i){ p[k] = arr[i]; });
      if(!p.id || filas.has(p.id) || String(p.fecha).slice(0,7) !== f.periodo) throw new Error('ID duplicado o fecha inválida en el Excel aprobado.');
      ['monto','capitalUSD','tasa','capitalBs','interesBs','protectBs','otrosBs','ivaBs'].forEach(function(k){
        p[k] = Number(p[k]); if(!Number.isFinite(p[k]) || p[k] < 0) throw new Error('Importe original inválido: '+p.id);
      });
      filas.set(p.id,p);
    });
    f.grupos.forEach(function(gr){
      var id = gr[0], ids = gr[1], ps = ids.map(function(k){
        if(!filas.has(k) || usados.has(k) || excluidos.has(k)) throw new Error('Cobro ausente o repetido entre períodos: '+k);
        usados.add(k); return filas.get(k);
      });
      if(!ps.length || !ids.includes(id) || new Set(ps.map(function(p){ return p.cred; })).size !== 1) throw new Error('Agrupación inválida en el Excel aprobado.');
      var meta = (opciones.metadatos || {})[id] || {};
      var ultimo = ps.slice().sort(function(a,b){ return a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id); }).pop();
      var sum = function(k){ return ps.reduce(function(s,p){ return s+p[k]; },0); };
      var exento = sum('interesBs')+sum('otrosBs'), base = sum('protectBs'), iva = sum('ivaBs');
      var tasas = Array.from(new Set(ps.map(function(p){ return p.tasa; }))), lineas = [];
      if(exento) lineas.push({k:'intereses',servicio:'INTERESES DE FINANCIAMIENTO',desc:'INTERESES DE FINANCIAMIENTO',monto:exento,iva:0,codigo:'No VAT (0%)'});
      if(base || iva) lineas.push({k:'protect',servicio:'INGRESOS POR PAGASI PROTEC',desc:'INGRESOS POR PAGASI PROTEC',monto:base,iva:iva,codigo:'16.0% S (16%)'});
      documentos.push({id:id,pagoIds:ids.slice(),cred:ultimo.cred,cliente:ultimo.cliente,rif:meta.rif || '',
        fechaRegistro:ultimo.fecha,fechaCobro:ultimo.fecha,fechaEmision:fechaPrevista(ultimo.fecha,opciones.hoy),
        numero:meta.numero || '',control:meta.control || '',tasa:tasas.length === 1 ? tasas[0] : null,tasaMoneda:'excel',tasaFecha:ps.length === 1 ? ultimo.fecha : '',
        tasasOriginales:ps.map(function(p){ return {pagoId:p.id,fecha:p.fecha,tasa:p.tasa}; }),
        exento:exento,base:base,iva:iva,total:exento+base+iva,igtf:0,igtfNoInformado:true,
        capitalUSD:sum('capitalUSD'),capitalBs:sum('capitalBs'),cobradoUSD:sum('monto'),cuotas:meta.cuotas || [],lineas:lineas,precisionFuente:true});
    });
    var fuera = Array.from(filas.keys()).filter(function(k){ return !usados.has(k); }).sort();
    if(JSON.stringify(fuera) !== JSON.stringify(f.excluidos.slice().sort())) throw new Error('Las exclusiones no coinciden con la conciliación aprobada.');
    if(fuera.some(function(k){ var p = filas.get(k); return p.protectBs !== 0 || p.ivaBs !== 0; })) throw new Error('No se puede omitir base ni IVA del Excel declarado.');
    var totales = {documentos:documentos.length,total:total(documentos,'total'),exento:total(documentos,'exento'),base:total(documentos,'base'),iva:total(documentos,'iva'),igtf:0};
    ['base','iva','exento','total'].forEach(function(k){ if(totales[k] !== Number(f.totalesDeclarados[k])) throw new Error('La conciliación no cuadra con el Excel original: '+k); });
    documentos.sort(function(a,b){ return a.fechaRegistro.localeCompare(b.fechaRegistro) || a.id.localeCompare(b.id); });
    return {version:1,proyecto:f.proyecto,periodo:f.periodo,criterio:'excel-declarado',moneda:'VES',fechaPreparacion:opciones.hoy,
      documentos:documentos,totales:totales,pendientes:fuera,errores:[],sinCredito:0,fuente:opciones.huellas || [],
      fuenteDeclarada:{archivo:f.archivo,hoja:f.hoja,sha256Archivo:f.sha256Archivo,sha256Datos:f.sha256Datos || '',aprobadoPor:f.aprobadoPor,aprobadoEl:f.aprobadoEl,
        precision:'original',filas:f.filas.length,excluidos:fuera,totalesDeclarados:f.totalesDeclarados,
        diferenciaComponentes:r2(totales.total-totales.exento-totales.base-totales.iva),
        diferenciaRedondeoIVA:r2(totales.iva-documentos.reduce(function(s,d){ return s+r2(d.iva); },0))}};
  }
  return {preparar:preparar};
})();
if(typeof module !== 'undefined' && module.exports) module.exports = Ventas18Declarado;
