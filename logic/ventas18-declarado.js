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
  // El libro conserva la precisión del Excel. HKA suma las líneas ya redondeadas.
  function fiscal(d){
    var base = r2(d.base), exento = r2(d.exento), iva = r2(base * 0.16);
    if(!d.precisionFuente || d.igtf !== 0 || !Number.isFinite(iva + exento) ||
       Math.abs(iva - r2(d.iva)) > 0.010001 || Math.abs(r2(base + exento + iva) - r2(d.total)) > 0.020001)
      throw new Error('La diferencia excede el redondeo de las líneas declaradas.');
    var lineas = d.lineas.map(function(l){
      if(!['intereses','protect'].includes(l.k)) throw new Error('Concepto ajeno al Excel de octubre.');
      return Object.assign({},l,{monto:r2(l.monto),iva:l.k === 'protect' ? iva : 0});
    });
    return Object.assign({},d,{lineas:lineas,base:base,exento:exento,iva:iva,total:r2(base+exento+iva)});
  }
  function indiceAbonos(f){
    return new Map(f.filas.map(function(arr){
      var p = {};
      f.columnas.forEach(function(k,i){ p[k] = arr[i]; });
      return [String(p.id),p];
    }));
  }
  function abonos(d,indice){
    var partes = d.tasasOriginales.map(function(t){
      var p = indice.get(String(t.pagoId));
      if(!p || p.fecha !== t.fecha || Number(p.tasa) !== t.tasa || !(t.tasa > 1) || p.cred !== d.cred)
        throw new Error('Revisa el abono y la tasa original en el Excel declarado.');
      var monto = Number(p.interesBs)+Number(p.otrosBs)+Number(p.protectBs)+Number(p.ivaBs);
      if(!Number.isFinite(monto) || monto < 0) throw new Error('Importe de abono inválido.');
      return {id:String(p.id),fecha:p.fecha,tasa:t.tasa,monto:monto,cuenta:p.cuenta};
    });
    if(!partes.length || Math.abs(partes.reduce(function(s,p){ return s+p.monto; },0)-d.total)>0.00001)
      throw new Error('Los abonos del Excel difieren del precierre.');
    return partes.filter(function(p){ return p.monto > 0; });
  }
  return {preparar:preparar,fiscal:fiscal,indiceAbonos:indiceAbonos,abonos:abonos};
})();
if(typeof module !== 'undefined' && module.exports) module.exports = Ventas18Declarado;
