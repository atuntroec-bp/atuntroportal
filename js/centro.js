/* ════════════════════════════════════════════
   CENTRO DE MANDO — scoped module
   Namespace: CM | CSS: cm- | solo Master
   Junta en una pantalla lo que hoy está repartido en los módulos:
     · Estado de los barcos  (viajes_v1 + Cuadro de Salida + Checklist Operativo)
     · Alertas cruzadas      (Control de Equipos, Cuadro, Checklist, Control Documental, Gestor, Contable)
     · Aprobaciones          (líneas del Cuadro de Salida en Registrado, con valor) → escribe igual que el Cuadro
     · Resumen contable      (atuntro_contable, mismos cálculos del Dashboard Contable)
     · Por viaje             (barco + número): ventas, costos, rol, cuadro y retenciones, reparaciones, horas, checklist y tareas
   Escribe solo: líneas aprobadas/anuladas en cuadro_salida_v1/viajes, el zarpe real en viajes_v1/<barco>/zarpo
   (más zarpes/<n>, que conserva el de cada viaje)
   y toneladas (y fechas de la carga inicial de Excel) en viajes_v1/<barco>/ficha/<n> = {s:[{p,z,a,d,tm}], f, u, k, ts}.
   Lo normal: zarpe y arribo salen solos de 🚢 Viaje nuevo (el arribo del viaje N es el que se pone al crear el N+1).
   Las cifras nunca van en el código: el repositorio es público.
════════════════════════════════════════════ */
var CM = (function () {

const BARCOS = { fatima:'María Fátima', gracia:'María de Gracia' };
const COD = { fatima:'MF', gracia:'MG' };
const REAL_CON_IVA = false;   // Tucán carga el costo sin IVA (comprobado en facturas de viajes, dic 2026): el estimado se compara sin IVA
const BLOQ = { trab:'Trabajos', rep:'Repuestos', mat:'Materiales y servicios' };
const DIAS_DOCS = 30;
const CAP = { fatima:180, gracia:215 };   // TM de bodega, para el rendimiento

let user = null, db = null, subs = [], vivo = false;
let D = { csal:{}, prov:{}, ck:{}, eq:null, docs:[], tareas:[], cont:null, mant:{}, cortes:{} };
let PV = { on:false, b:'fatima', n:'', ab:{}, pega:false, txt:'', ed:null, todos:false };   // vista Por viaje: barco, número y secciones abiertas
let carg = {}, err = {};
let fZarpo = {};              // fecha escrita al confirmar el zarpe, por barco (sobrevive al redibujado)
let confirmar = '';          // id del botón que espera la segunda pulsación (anular / aprobar todas)

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const z = n => String(n).padStart(2,'0');
const iso = d => d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate());
const hoy = () => iso(new Date());
function sumaDias(f, n){ const d = new Date(f+'T00:00:00'); d.setDate(d.getDate()+n); return iso(d); }
function difDias(a, b){ return Math.round((new Date(b+'T00:00:00') - new Date(a+'T00:00:00'))/864e5); }
function fFecha(f){ if(!f) return '—'; const p=String(f).slice(0,10).split('-'); return p.length===3 ? p[2]+'/'+p[1]+'/'+p[0] : f; }
function ahora(){ const d=new Date(); return iso(d)+' '+z(d.getHours())+':'+z(d.getMinutes()); }
const usd = n => (Number(n) < 0 ? '−$' : '$') + Math.abs(Number(n)||0).toLocaleString('es-EC',{minimumFractionDigits:0,maximumFractionDigits:0});
const usd2 = n => (Number(n) < 0 ? '−$' : '$') + Math.abs(Number(n)||0).toLocaleString('es-EC',{minimumFractionDigits:2,maximumFractionDigits:2});
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const arr = v => !v ? [] : Array.isArray(v) ? v.filter(Boolean) : Object.keys(v).map(k => v[k]).filter(Boolean);
function clave(id){ const s = String(id == null ? '' : id).trim(); if (!s) return ''; const m = s.match(/\d+/); return m ? String(Number(m[0])) : s; }
function toast(msg, e){
  document.querySelectorAll('.cm-toast').forEach(x=>x.remove());
  const t=document.createElement('div'); t.className='cm-toast'+(e?' err':''); t.textContent=msg;
  document.body.appendChild(t); setTimeout(()=>t.remove(), e?4000:2400);
}

/* ── Firebase ── */
function escuchar(ruta, fn, k){
  carg[k] = false; err[k] = false;
  const ref = db.ref(ruta);
  const h = s => { fn(s.val()); carg[k] = true; err[k] = false; render(); };
  ref.on('value', h, () => { carg[k] = true; err[k] = true; render(); });
  subs.push({ ref:ref, h:h, k:k });
}
function iniciar(){
  if (vivo) return; vivo = true;
  try {
    db = firebase.database();
    escuchar('cuadro_salida_v1/viajes', v => { D.csal = v || {}; }, 'csal');
    escuchar('cuadro_salida_v1/proveedores', v => { D.prov = v || {}; }, 'prov');
    escuchar('checklist_ops_v3', v => { D.ck = v || {}; }, 'ck');
    escuchar('atuntro_equipos/data', v => { D.eq = v || null; }, 'eq');
    escuchar('atuntro_documentos/data', v => { D.docs = v && v.rows ? arr(v.rows) : []; }, 'docs');
    escuchar('atuntro_gestor/data/tasks', v => { D.tareas = arr(v); }, 'tareas');
    escuchar('atuntro_contable', v => { D.cont = v || null; }, 'cont');
    if (PV.on) escucharViaje();
    if (window.VIAJES && !iniciar._vj) { iniciar._vj = true; VIAJES.alCambiar(() => { if (vivo) render(); }); }
  } catch(e){ toast('Sin conexión con la base', true); }
}
// Mantenimientos y checklists guardados solo se leen al abrir la vista Por viaje
function escucharViaje(){
  if (subs.some(x => x.k === 'mant')) return;
  escuchar('mantenimientos_v1/trabajos', v => { D.mant = v || {}; }, 'mant');
  escuchar('checklist_ops_cortes', v => { D.cortes = v || {}; }, 'cortes');
}
function apagar(){ subs.forEach(s => { try { s.ref.off('value', s.h); } catch(e){} }); subs = []; vivo = false; }

/* ── Barcos: viaje, situación, cuadro y checklist ── */
function viajeActual(b){ return (window.VIAJES && VIAJES.actual(b)) || ''; }
function fechas(b){ return (window.VIAJES && VIAJES.fechas(b)) || {}; }
// Zarpe real confirmado por el Master: viajes_v1/<b>/zarpo = {n, f, u, k, ts}. Va con el número de viaje:
// al crear un viaje nuevo deja de contar solo. La fecha "zarpe" del portal es la prevista.
function zarpo(b){
  const d = (window.VIAJES && VIAJES.datos && VIAJES.datos()[b]) || {}, x = d.zarpo;
  return x && x.f && clave(x.n) === clave(viajeActual(b)) ? x.f : '';
}
// Ficha del viaje: una o más salidas (74 A, 74 B…). z = zarpe, a = arribo al regresar, tm = toneladas.
// Una fecha es real si ya había pasado el día en que se guardó (f); si no, era una previsión.
const datosV = b => (window.VIAJES && VIAJES.datos && VIAJES.datos()[b]) || {};
const real = (fecha, f) => !!fecha && fecha <= f;
// Fechas de un viaje según los viajes creados en el portal
function delPortal(b, n){
  const d = datosV(b), H = d.hist || {}, de = k => mismo(d.actual, k) ? d : H[Object.keys(H).find(x => mismo(x, k))] || {};
  const zc = (d.zarpes || {})[n] || (d.zarpo && mismo(d.zarpo.n, n) ? d.zarpo.f : ''), sg = de(Number(n)+1), a = sg.arribo || '', ar = real(a, hoy());
  return { z:zc || de(n).zarpe || '', zr:!!zc || ar, a:a, ar:ar, d:sg.descarga || '' };
}
function salidas(b){   // todas las salidas del barco en orden, con días de marea y en puerto
  const d = datosV(b), F = d.ficha || {}, K = {}, L = [];
  [d.actual].concat(Object.keys(d.hist || {}), Object.keys(F)).forEach(x => { const k = clave(x); if (/^\d+$/.test(k) && k !== '999') K[k] = 1; });
  Object.keys(K).forEach(n => {
    const p = delPortal(b, n), fi = F[n], S = fi ? arr(fi.s) : []; if (!S.length) S.push({});
    S.slice().sort((x, y) => String(x.z||'').localeCompare(String(y.z||''))).forEach((x, i, T) => {
      // lo guardado en la ficha manda si ya era un hecho; una previsión cede ante lo que diga el portal
      const o = { n:n, p:x.p||'', tm:num(x.tm), z:x.z||'', zr:real(x.z, fi && fi.f), a:x.a||'', ar:real(x.a, fi && fi.f), d:x.d||'' };
      if (i === 0 && !o.zr && p.z) { o.z = p.z; o.zr = p.zr; }
      if (i === T.length-1 && !o.ar && p.a && p.a >= o.z) { o.a = p.a; o.ar = p.ar; if (p.ar) o.zr = true; }
      if (i === T.length-1 && !o.d && p.d && p.d >= (o.a || o.z)) o.d = p.d;   // la descarga también se pone al crear el viaje siguiente
      if (o.z || o.tm) L.push(o);
    });
  });
  L.sort((x, y) => x.z.localeCompare(y.z));
  L.forEach((x, i) => { x.dias = x.z && x.a ? difDias(x.z, x.a) : null; const q = L[i-1]; x.puerto = q && q.a && x.z && q.a <= x.z ? difDias(q.a, x.z) : null; x.r = x.tm ? x.tm/CAP[b]*100 : null; });
  return L;
}
function situacion(b){
  const f = fechas(b), h = hoy(), conf = zarpo(b);
  if (!viajeActual(b)) return { cls:'mute', txt:'Sin viaje definido', sub:'Defínelo con 🚢 Viaje nuevo' };
  const ul = salidas(b).filter(x => mismo(x.n, viajeActual(b))).pop();
  if (ul && ul.ar) return { cls:'puerto', txt:'Arribó', sub:'Regresó el '+fFecha(ul.a)+(ul.tm ? ' · '+n1(ul.tm)+' TM' : '') };
  if (!conf && ul && ul.zr) return { cls:'mar', txt:'En faena · día '+(difDias(ul.z, h)+1), sub:'Zarpó el '+fFecha(ul.z)+(ul.a ? ' · arribo previsto '+fFecha(ul.a) : ''), faena:true, ficha:true };
  if (conf) return { cls:'mar', txt:'En faena · día '+(difDias(conf, h)+1), sub:'Zarpó el '+fFecha(conf)+(f.zarpe && conf > f.zarpe ? ' · '+difDias(f.zarpe, conf)+' día(s) después de lo previsto' : ''), faena:true };
  if (f.arribo && h < f.arribo) return { cls:'mar', txt:'Navegando a puerto', sub:'Arribo en '+difDias(h, f.arribo)+' día(s) · '+fFecha(f.arribo) };
  if (f.zarpe && h >= f.zarpe) return { cls:'puerto', txt:'Zarpe sin confirmar', sub:'Previsto para el '+fFecha(f.zarpe)+(h > f.zarpe ? ' · hace '+difDias(f.zarpe, h)+' día(s)' : ' · hoy'), dz:difDias(h, f.zarpe), porConfirmar:true };
  if (f.zarpe) return { cls:'puerto', txt:'En puerto', sub:'Zarpe en '+difDias(h, f.zarpe)+' día(s) · '+fFecha(f.zarpe), dz:difDias(h, f.zarpe) };
  return { cls:'puerto', txt:'En puerto', sub:'Zarpe sin fecha' };
}
function cuadroDe(b){
  const v = D.csal[COD[b]] || {}, k = clave(viajeActual(b));
  if (!k) return null;
  const id = Object.keys(v).find(x => clave(x) === k);
  return id ? { id:id, c:v[id] } : null;
}
function avance(c){ try { return (window.CSAL && CSAL.avanceDe) ? CSAL.avanceDe(c) : null; } catch(e){ return null; } }
function checklist(b){
  const A = (window.CKOPS && CKOPS.areas) ? CKOPS.areas() : [];
  const data = D.ck[b]; if (!A.length || !data) return null;
  const t = Object.assign({}, data._trip || {}, fechas(b)), thr = D.ck.thresholds || {}, h = hoy();
  let total = 0, hechos = 0, venc = 0;
  A.forEach(a => {
    const ad = (data.areas && data.areas[a.id]) || {}, steps = ad.steps || {}, del = ad.deletedSteps || {}, cus = ad.customSteps || {};
    const ids = [];
    a.sections.forEach(s => s.steps.forEach(x => { if (!del[x.id]) ids.push(x.id); }));
    Object.keys(cus).forEach(id => ids.push(id));
    const anc = t[a.dateKey], lead = (thr[a.id] && thr[a.id].leadDays) || 0, lim = anc ? sumaDias(anc, -lead) : '';
    ids.forEach(id => { total++; if ((steps[id]||{}).done) hechos++; else if (lim && h > lim) venc++; });
  });
  return { total:total, hechos:hechos, venc:venc, pct: total ? Math.round(hechos/total*100) : 0 };
}
function barra(p, cls){ return '<div class="cm-bar"><i class="'+(cls||'')+'" style="width:'+Math.max(0,Math.min(100,p))+'%"></i></div>'; }
function vBarco(b){
  const s = situacion(b), q = cuadroDe(b), av = q ? avance(q.c) : null, ck = checklist(b), v = viajeActual(b);
  const f = fechas(b);
  let cu;
  if (!v) cu = '';
  else if (!carg.csal) cu = '<div class="cm-row"><span>Cuadro de salida</span><b>Cargando…</b></div>';
  else if (err.csal) cu = '<div class="cm-row"><span>Cuadro de salida</span><b class="cm-bad">No se pudo leer</b></div>';
  else if (!q) cu = '<div class="cm-row"><span>Cuadro de salida</span><b class="cm-warn">Sin crear</b></div>';
  else {
    const env = q.c.envio, cer = q.c.estado === 'cerrado', p = cer ? 100 : av ? av.pct : 0;
    cu = '<div class="cm-row"><span>Cuadro de salida</span><b>'+(cer ? 'Cerrado' : env ? 'Enviado · '+p+'%' : p+'%')+'</b></div>'+barra(p, p>=100?'ok':'warn');
  }
  const ckh = !v ? '' : !ck ? '<div class="cm-row"><span>Checklist Operativo</span><b>—</b></div>' :
    '<div class="cm-row"><span>Checklist Operativo</span><b>'+ck.pct+'%'+(ck.venc ? ' · <span class="cm-bad">'+ck.venc+' vencido'+(ck.venc>1?'s':'')+'</span>' : '')+'</b></div>'+barra(ck.pct, ck.venc?'bad':ck.pct>=100?'ok':'');
  return '<div class="cm-boat">'+
    '<div class="cm-boat-t"><div><h3>'+BARCOS[b]+'</h3><p>'+(v ? 'Viaje '+esc(v)+' · <button class="cm-link cm-vt" data-cm="ver" data-b="'+b+'">Ver todo el viaje ›</button>' : 'Sin viaje')+'</p></div><span class="cm-pill '+s.cls+'">'+esc(s.txt)+'</span></div>'+
    '<div class="cm-boat-s">'+esc(s.sub)+'</div>'+
    (v ? '<div class="cm-fechas"><div><span>Arribo</span><b>'+fFecha(f.arribo)+'</b></div><div><span>Descarga</span><b>'+fFecha(f.descarga)+'</b></div><div><span>Zarpe</span><b>'+fFecha(f.zarpe)+'</b></div></div>' : '')+
    cu + ckh +
    (s.porConfirmar ? '<div class="cm-zarpo"><label>¿Ya zarpó? Fecha real <input type="date" data-zf="'+b+'" max="'+hoy()+'" value="'+esc(fZarpo[b] || f.zarpe)+'"></label>'+
      '<button class="cm-btn ok" data-cm="zarpo" data-b="'+b+'">Sí, zarpó</button></div><div class="cm-boat-s">Si aún no sale, cambia la fecha en el Panel de Indicadores → ✏️ Editar viaje.</div>' : '')+
    (s.faena && !s.ficha ? '<button class="cm-link" data-cm="nozarpo" data-b="'+b+'" id="nz-'+b+'">'+(confirmar==='nz-'+b?'¿Seguro? Toca otra vez para quitar el zarpe':'Corregir zarpe')+'</button>' : '')+
    '</div>';
}

/* ── Equipos: mismo criterio de estado que Control de Equipos ── */
function sumObj(o){ return Object.keys(o||{}).reduce((s,k)=>s+num(o[k]),0); }
function estadoEq(e){
  if (e.estadoManual && e.estadoManual !== 'auto') return e.estadoManual;
  const tot = num(e.hist) + sumObj(e.horas), umb = num(e.umbral);
  if (!tot || umb <= 0) return '';
  const p = tot/umb*100; return p >= 95 ? 'MANTENIMIENTO' : p >= 80 ? 'ATENCION' : 'OK';
}
function estadoCable(c){
  if (c.estadoManual && c.estadoManual !== 'auto') return c.estadoManual;
  const l = sumObj(c.lances), vu = num(c.vidaUtilRef);
  if (!l || vu <= 0) return '';
  const p = l/vu*100; return p >= 95 ? 'MANTENIMIENTO' : p >= 80 ? 'ATENCION' : 'OK';
}

/* ── Alertas cruzadas ── */
function alertas(){
  const A = [], h = hoy();
  const add = (n, t, s, go) => A.push({ n:n, t:t, s:s, go:go });
  ['fatima','gracia'].forEach(b => {
    const sit = situacion(b), v = viajeActual(b);
    // Cuadro de salida incompleto antes del zarpe
    if (sit.porConfirmar) add(3, '¿Zarpó '+BARCOS[b]+'? Falta confirmar el zarpe del viaje '+v, sit.sub, '');
    if (v && !sit.faena && !err.csal) {
      const q = cuadroDe(b), av = q ? avance(q.c) : null;
      if (!q) add(sit.dz != null && sit.dz <= 3 ? 3 : 2, 'Sin cuadro de salida · '+BARCOS[b]+' viaje '+v, sit.sub, 'openCuadro()');
      else if (!q.c.envio && q.c.estado !== 'cerrado' && av && av.pct < 100) add(sit.dz != null && sit.dz <= 3 ? 3 : 2, 'Cuadro de salida al '+av.pct+'% · '+BARCOS[b]+' viaje '+v, sit.sub+' · se envía solo al 100%', 'openCuadro()');
    }
    // Checklist con puntos vencidos
    const ck = checklist(b);
    if (ck && ck.venc) add(ck.venc >= 5 ? 3 : 2, ck.venc+' punto'+(ck.venc>1?'s':'')+' del Checklist sin marcar a tiempo · '+BARCOS[b], 'Pasó la fecha límite de su etapa', 'openChecklistOps()');
    // Equipos por horómetro
    const ve = D.eq && D.eq[b];
    if (ve) {
      arr(ve.categorias).forEach(cat => arr(cat.equipos).forEach(e => {
        const st = estadoEq(e), tot = num(e.hist) + sumObj(e.horas), umb = num(e.umbral);
        const det = umb ? Math.round(tot).toLocaleString('es-EC')+' h de '+Math.round(umb).toLocaleString('es-EC')+' h ('+Math.round(tot/umb*100)+'%)' : 'Marcado a mano';
        if (st === 'MANTENIMIENTO') add(3, 'Mantenimiento · '+(e.nombre||'Equipo')+' · '+BARCOS[b], det, 'openEquipos()');
        else if (st === 'ATENCION') add(2, 'Atención · '+(e.nombre||'Equipo')+' · '+BARCOS[b], det, 'openEquipos()');
      }));
      arr(ve.cables).forEach(c => {
        const st = estadoCable(c);
        if (st === 'MANTENIMIENTO' || st === 'ATENCION') add(st === 'MANTENIMIENTO' ? 3 : 2, 'Cable '+(c.funcion||'')+' '+(c.esp||'')+' · '+BARCOS[b], sumObj(c.lances)+' de '+num(c.vidaUtilRef)+' lances', 'openEquipos()');
      });
    }
  });
  // Último viaje que regresó y no tiene toneladas
  ['fatima','gracia'].forEach(b => { const u = salidas(b).filter(x => x.ar).pop(); if (u && !u.tm) add(1, 'Faltan las toneladas del viaje '+u.n+' · '+BARCOS[b], 'Arribó el '+fFecha(u.a), "CM.ver('"+b+"','"+u.n+"','mareas')"); });
  // Documentos por vencer (próximos 30 días)
  const fin = sumaDias(h, DIAS_DOCS);
  D.docs.forEach(r => {
    if (!r.ven || +String(r.ven).slice(0,4) >= 2090 || r.ven < h || r.ven > fin) return;
    const d = difDias(h, r.ven);
    add(d <= 7 ? 2 : 1, 'Vence: '+(r.nom||'Documento')+(r.barco ? ' · '+r.barco : ''), fFecha(r.ven)+' · en '+d+' día'+(d!==1?'s':''), 'openDocumentos()');
  });
  // Tareas vencidas del Gestor
  const venc = D.tareas.filter(t => t.vence && t.vence < h && t.estado !== 'COMPLETO');
  if (venc.length) {
    venc.sort((a,b)=>a.vence.localeCompare(b.vence));
    const quien = {}; venc.forEach(t => { const r = t.resp || 'Sin responsable'; quien[r] = (quien[r]||0)+1; });
    add(venc.length >= 5 ? 3 : 2, venc.length+' tarea'+(venc.length>1?'s':'')+' vencida'+(venc.length>1?'s':'')+' en el Gestor',
      Object.keys(quien).sort((a,b)=>quien[b]-quien[a]).slice(0,4).map(r => r+' ('+quien[r]+')').join(' · '), 'openGestor()');
  }
  // Contable
  const R = resumenCont();
  if (R) {
    if (R.cxpMas1 > 0.005) add(2, 'Por pagar con más de 1 año', usd(R.cxpMas1)+' · revisar en el Dashboard Contable', 'openContable()');
    if (R.sri && R.sri.venc > 0.005) add(3, 'Impuestos SRI vencidos', usd(R.sri.venc), 'openContable()');
    if (R.iess && R.iess.venc > 0.005) add(3, 'Obligaciones IESS vencidas', usd(R.iess.venc), 'openContable()');
    [['SRI',R.sri],['IESS',R.iess]].forEach(x => { const p = x[1]; if (p && p.vence && p.vence >= h && difDias(h, p.vence) <= 7) add(2, x[0]+' vence en '+difDias(h, p.vence)+' día(s)', usd(p.prox)+' · '+fFecha(p.vence), 'openContable()'); });
  }
  return A.sort((a,b)=>b.n-a.n);
}

/* ── Aprobaciones del Cuadro de Salida ── */
function pendientes(){
  const out = [];
  ['MF','MG'].forEach(cod => {
    const vs = D.csal[cod] || {};
    Object.keys(vs).forEach(vk => {
      if (clave(vk) === '999') return;            // viaje de prueba
      const c = vs[vk]; if (!c || c.estado === 'cerrado' || !c.items) return;
      const L = Object.keys(c.items).map(k => c.items[k]).filter(i => i && i.estado === 'registrado' && num(i.sub) > 0 && !i.na);
      if (L.length) out.push({ cod:cod, vk:vk, c:c, L:L.sort((a,b)=>(a.ts||0)-(b.ts||0)) });
    });
  });
  return out.sort((a,b)=>a.cod.localeCompare(b.cod) || Number(b.vk)-Number(a.vk));
}
const totalLinea = i => num(i.sub) * (1 + num(i.iva)/100);
const nomProv = id => (D.prov[id] && D.prov[id].nombre) || '—';
function firma(a){ return { a:a, u:user.name, k:user.key, f:ahora() }; }
function escribirLineas(cod, vk, list, accion){
  const upd = {};
  list.forEach(it => { upd['items/'+it.id] = Object.assign({}, it, { estado:accion==='ok'?'aprobado':'rechazado', hist:(it.hist||[]).concat([firma(accion==='ok'?'Aprobado (Centro de mando)':'Anulado (Centro de mando)')]) }); });
  return db.ref('cuadro_salida_v1/viajes/'+cod+'/'+vk).update(upd)
    .then(() => toast(list.length+' línea'+(list.length>1?'s':'')+(accion==='ok'?' aprobada':' anulada')+(list.length>1?'s':'')+' · queda en el historial del cuadro'))
    .catch(() => toast('No se pudo guardar (sin permiso o sin conexión)', true));
}
function vAprob(){
  const P = pendientes();
  const n = P.reduce((s,g)=>s+g.L.length,0);
  const h = '<div class="cm-card-h">Aprobaciones pendientes <small>'+(n ? n+' línea'+(n>1?'s':'')+' del Cuadro de Salida' : 'Cuadro de Salida')+'</small></div>';
  if (!carg.csal) return h+'<div class="cm-empty">Cargando…</div>';
  if (err.csal) return h+'<div class="cm-empty cm-bad">No se pudo leer el Cuadro de Salida (sin permiso o sin conexión)</div>';
  if (!n) return h+'<div class="cm-empty">✓ No hay líneas esperando aprobación.</div>';
  return h + P.map(g => {
    const tot = g.L.reduce((s,i)=>s+totalLinea(i),0), bid = 'all-'+g.cod+'-'+g.vk+'-'+g.L.length+'-'+Math.round(tot*100);  // si cambia el grupo, pide confirmar de nuevo
    return '<div class="cm-grp"><div class="cm-grp-h"><b>'+(g.cod==='MF'?'María Fátima':'María de Gracia')+' · viaje '+esc(g.vk)+'</b><span>'+g.L.length+' línea'+(g.L.length>1?'s':'')+' · '+usd2(tot)+'</span>'+
      '<button class="cm-btn ok" data-cm="todas" data-cod="'+g.cod+'" data-vk="'+esc(g.vk)+'" id="'+bid+'">'+(confirmar===bid?'¿Aprobar las '+g.L.length+'?':'Aprobar todas')+'</button></div>'+
      g.L.map(i => {
        const aid = 'an-'+i.id;
        return '<div class="cm-ap"><div><b>'+esc(i.detalle||'(sin detalle)')+'</b><span>'+esc(BLOQ[i.bloque]||'')+(i.area?' · '+esc(i.area):'')+' · '+esc(nomProv(i.prov))+'</span></div>'+
          '<div class="cm-ap-r"><b>'+usd2(totalLinea(i))+'</b><div class="cm-acts">'+
          '<button class="cm-btn ok" data-cm="ok" data-cod="'+g.cod+'" data-vk="'+esc(g.vk)+'" data-id="'+esc(i.id)+'">Aprobar</button>'+
          '<button class="cm-btn no" data-cm="no" data-cod="'+g.cod+'" data-vk="'+esc(g.vk)+'" data-id="'+esc(i.id)+'" id="'+aid+'">'+(confirmar===aid?'¿Anular?':'Anular')+'</button></div></div></div>';
      }).join('') + '</div>';
  }).join('');
}

/* ── Resumen contable ── */
function resumenCont(){ try { return (D.cont && window.CONT && CONT.resumenDe) ? CONT.resumenDe(D.cont) : null; } catch(e){ return null; } }
function kpi(l, v, s, cls){ return '<div class="cm-kpi '+(cls||'')+'" onclick="openContable()"><div class="cm-kpi-l">'+l+'</div><div class="cm-kpi-v">'+v+'</div><div class="cm-kpi-s">'+s+'</div></div>'; }
function vCont(){
  if (!carg.cont) return '<div class="cm-empty">Cargando…</div>';
  if (err.cont) return '<div class="cm-empty cm-bad">No se pudo leer el Dashboard Contable (sin permiso o sin conexión)</div>';
  const R = resumenCont();
  if (!R) return '<div class="cm-empty">Aún no hay datos de Tucán publicados.</div>';
  const neg = v => '<span class="'+(v<0?'cm-bad':'')+'">'+usd(v)+'</span>';
  const imp = p => !p ? '—' : p.valor <= 0.005 ? 'Al día' : (p.venc ? usd(p.venc)+' vencido' : usd(p.prox)+' vence '+fFecha(p.vence));
  return '<div class="cm-kpis">'+
    kpi('Resultado final '+(R.erAnio||R.anio), R.resultado == null ? '<span class="cm-mute">Pendiente</span>' : neg(R.resultado), 'Estado de Resultados de Tucán', R.resultado == null ? '' : R.resultado >= 0 ? 'k-ok' : 'k-bad')+
    kpi('Rentabilidad de viajes '+R.anio, neg(R.rent), 'Margen '+(R.margen*100).toLocaleString('es-EC',{maximumFractionDigits:1})+'% · viajes cerrados', R.rent >= 0 ? 'k-ok' : 'k-bad')+
    kpi('Por pagar', usd(R.cxp), R.cxpVenc > 0.005 ? '<span class="cm-bad">'+usd(R.cxpVenc)+' vencido o +30 días</span>' : 'Nada vencido', R.cxpVenc > 0.005 ? 'k-warn' : '')+
    kpi('Por cobrar', usd(R.cxc), R.cxcVenc > 0.005 ? '<span class="cm-bad">'+usd(R.cxcVenc)+' +30 días</span>' : 'Nada atrasado', '')+
    kpi('Impuestos', 'SRI · IESS', 'SRI: '+imp(R.sri)+'<br>IESS: '+imp(R.iess), (R.sri&&R.sri.venc)||(R.iess&&R.iess.venc) ? 'k-bad' : '')+
    '</div><div class="cm-note">Corte de Tucán: '+fFecha(R.corte)+' · se actualiza con /actualizar-tucan. Toca un indicador para abrir el Dashboard Contable.</div>';
}

/* ══ Por viaje: todo lo de un barco + número en una pantalla ══ */
const mismo = (x, n) => clave(x) === String(n);
function listaViajes(b){
  const S = {}, cod = COD[b], add = x => { const k = clave(x); if (/^\d+$/.test(k) && k !== '0' && k !== '999') S[k] = 1; };
  const vj = (window.VIAJES && VIAJES.datos && VIAJES.datos()[b]) || {};
  add(vj.actual); Object.keys(vj.hist || {}).forEach(add); Object.keys(vj.ficha || {}).forEach(add);
  Object.keys(D.csal[cod] || {}).forEach(add);
  const C = D.cont || {};
  ['costos_viaje','facturacion','roles'].forEach(k => arr(C[k]).forEach(x => { if (x.barco === cod && x.viaje != null) add(x.viaje); }));
  arr(D.mant).forEach(x => { if (x.buque === b) add(x.viaje); });
  arr(((D.eq || {})[b] || {}).viajes).forEach(x => add(x.id));
  arr(D.cortes[b]).forEach(x => add(x.trip && x.trip.id));
  return Object.keys(S).map(Number).sort((a, c) => c - a);
}
function corteCk(b, n){ return arr(D.cortes[b]).filter(x => mismo(x.trip && x.trip.id, n)).sort((a, c) => (c.ts||0) - (a.ts||0))[0] || null; }
function fechasDe(b, n){
  if (mismo(viajeActual(b), n)) return Object.assign({}, fechas(b), { real:zarpo(b), actual:true });
  const vj = (window.VIAJES && VIAJES.datos && VIAJES.datos()[b]) || {}, k = Object.keys(vj.hist || {}).find(x => mismo(x, n)), c = corteCk(b, n);
  const t = Object.assign({}, c && c.trip, k && vj.hist[k]);
  return { arribo:t.arribo, descarga:t.descarga, zarpe:t.zarpe };
}
function contDe(b, n){
  const C = D.cont || {}, cod = COD[b], f = k => arr(C[k]).filter(x => x.barco === cod && x.viaje != null && mismo(x.viaje, n)), sum = l => l.reduce((t, x) => t + num(x.valor), 0);
  const ventas = f('facturacion'), costos = f('costos_viaje'), roles = f('roles').filter(x => x.tipo === 'tripulacion'), est = (f('viajes')[0] || {}).estado, cat = {};
  costos.forEach(x => { const k = x.categoria || 'Otros'; cat[k] = (cat[k]||0) + num(x.valor); });
  const o = { ventas:ventas, roles:roles, cat:cat, tv:sum(ventas), tc:sum(costos), tr:sum(roles), cxc:f('cxc').reduce((t, x) => t + num(x.saldo), 0) };
  o.res = o.tv - o.tc - o.tr; o.hay = ventas.length + costos.length + roles.length > 0;
  o.abierto = est ? (est === 'en_curso' || est === 'preparacion') : (o.tv <= 0 && o.tc > 0);   // mismo criterio del Dashboard Contable
  return o;
}
// Mismo cálculo del Cuadro de Salida: tasas del proveedor; las líneas anuladas no suman
function calcLinea(i){
  const p = D.prov[i.prov] || {}, sub = num(i.sub), iva = sub*num(i.iva)/100, rf = sub*num(p.rf), ri = iva*num(p.ri);
  return { sub:sub, iva:iva, rf:rf, ri:ri, pagar:sub-rf+iva-ri };
}
function sumaL(L){ return L.reduce((t, i) => { const c = calcLinea(i); Object.keys(t).forEach(k => { t[k] += c[k]; }); return t; }, { sub:0, iva:0, rf:0, ri:0, pagar:0 }); }
function horasDe(b, n){
  const ve = (D.eq || {})[b] || {}, ids = arr(ve.viajes).map(x => x.id).filter(x => mismo(x, n));
  const val = o => { const v = ids.map(i => (o||{})[i]).filter(x => x !== undefined && x !== '' && x !== null); return v.length ? v.reduce((t, x) => t + num(x), 0) : null; };
  const out = [];
  arr(ve.categorias).forEach(c => arr(c.equipos).forEach(e => { const h = val(e.horas); if (h !== null) out.push({ g:c.nombre, n:e.nombre, h:h, tot:num(e.hist)+sumObj(e.horas), st:estadoEq(e) }); }));
  arr(ve.winches).forEach(w => { const h = val(w.horas), l = val(w.lances); if (h !== null || l !== null) out.push({ g:'WINCHES', n:w.nombre, h:h, l:l }); });
  arr(ve.cables).forEach(c => { const l = val(c.lances); if (l !== null) out.push({ g:'CABLES', n:(c.funcion||'')+' '+(c.esp||''), l:l, st:estadoCable(c) }); });
  return { ids:ids, l:out };
}
const n1 = v => Number(v).toLocaleString('es-EC', { maximumFractionDigits:1 });
const vacio = t => '<div class="cm-empty">'+t+'</div>';
const tabla = (h, f, pie) => '<div class="cm-tw"><table class="cm-t"><thead><tr>'+h.map(x => '<th'+(x[0]==='>'?' class="r"':'')+'>'+x.replace(/^>/,'')+'</th>').join('')+'</tr></thead><tbody>'+
  f.map(x => '<tr>'+x.map((c, i) => '<td'+(h[i][0]==='>'?' class="r"':'')+'>'+c+'</td>').join('')+'</tr>').join('')+(pie ? '<tr class="tot">'+pie.map((c, i) => '<td'+(h[i][0]==='>'?' class="r"':'')+'>'+c+'</td>').join('')+'</tr>' : '')+'</tbody></table></div>';
function seccion(id, tit, res, cuerpo, k, go){
  const ab = !!PV.ab[id], ks = [].concat(k);
  if (ks.some(x => !carg[x])) { res = 'Cargando…'; cuerpo = vacio('Cargando…'); }
  else if (ks.some(x => err[x])) { res = '<span class="cm-bad">No se pudo leer</span>'; cuerpo = vacio('No se pudo leer (sin permiso o sin conexión).'); }
  return '<div class="cm-card cm-sv"><button class="cm-sv-h" data-cm="abre" data-id="'+id+'" aria-expanded="'+ab+'"><b>'+tit+'</b><span>'+res+'</span><i>'+(ab?'▾':'▸')+'</i></button>'+
    (ab ? cuerpo+(go ? '<button class="cm-link cm-ir" onclick="'+go+'">Abrir el módulo ›</button>' : '') : '')+'</div>';
}
const MESN = { ene:1, feb:2, mar:3, abr:4, may:5, jun:6, jul:7, ago:8, sep:9, set:9, oct:10, nov:11, dic:12 };
function leeFecha(t, anio){
  t = String(t||'').trim().toLowerCase().replace(/\./g,'');
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1]+'-'+z(m[2])+'-'+z(m[3]);
  m = t.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/); if (m) return (m[3].length === 2 ? '20'+m[3] : m[3])+'-'+z(m[2])+'-'+z(m[1]);
  m = t.match(/^(\d{1,2})[\s\/-]+([a-zñ]{3,})(?:[\s\/-]+(\d{2,4}))?$/);
  if (m && MESN[m[2].slice(0,3)]) return (m[3] ? (m[3].length === 2 ? '20'+m[3] : m[3]) : anio)+'-'+z(MESN[m[2].slice(0,3)])+'-'+z(m[1]);
  return '';
}
function leeNum(t){
  t = String(t||'').replace(/[^\d.,-]/g,'');
  if (t.indexOf(',') >= 0) t = t.indexOf('.') < 0 && t.split(',').length === 2 ? t.replace(',','.') : t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g,'').replace(',','.') : t.replace(/,/g,'');
  const n = parseFloat(t); return isFinite(n) ? n : 0;
}
// Lee el cuadro copiado de Excel: un título por barco ("MARIA FATIMA 2026" + encabezados) y filas "VIAJE2 (74) A"
function leeCuadro(txt){
  const out = [], avisos = []; let b = '', anio = String(new Date().getFullYear()), cz = 1, ca = 2, ct = 6;
  const sin = t => String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ').trim();
  String(txt||'').split(/\r?\n/).forEach(l => {
    const c = l.split('\t'), t = sin(c[0]);
    if (/ZARPE/.test(sin(l)) && /ARRIBO/.test(sin(l))) {
      b = /FATIMA/.test(t) ? 'fatima' : /GRACIA/.test(t) ? 'gracia' : ''; const y = t.match(/20\d\d/); if (y) anio = y[0];
      const H = c.map(x => sin(x).replace(/ /g,'')); cz = H.findIndex(x => /ZARPE/.test(x)); ca = H.findIndex(x => /ARRIBO/.test(x)); ct = H.findIndex(x => /TONELADA/.test(x)); return;
    }
    const m = t.match(/^VIAJE.*\((\d+)\)?\s*([A-Z])?$/); if (!m || !b) return;
    const zz = leeFecha(c[cz], anio); let a = leeFecha(c[ca], anio); const tm = ct >= 0 ? leeNum(c[ct]) : 0, nom = BARCOS[b]+' '+m[1]+(m[2]?' '+m[2]:'');
    if (!zz) { if (tm) avisos.push(nom+': sin fecha de zarpe, no se carga'); return; }
    if (a && a < zz) a = (Number(a.slice(0,4))+1)+a.slice(4);
    if (a && difDias(zz, a) > 120) avisos.push(nom+': más de 120 días de marea, revisa las fechas');
    if (tm > CAP[b]*1.1) avisos.push(nom+': '+n1(tm)+' TM supera la bodega');
    out.push({ b:b, n:m[1], p:m[2]||'', z:zz, a:a, tm:tm });
  });
  return { l:out, avisos:avisos };
}
function guardarFichas(l){
  const upd = {}, g = {};
  l.forEach(x => { const k = x.b+'/ficha/'+clave(x.n); (g[k] = g[k] || []).push(Object.assign({}, x.z ? { z:x.z } : {}, x.p ? { p:x.p } : {}, x.a ? { a:x.a } : {}, x.d ? { d:x.d } : {}, x.tm ? { tm:x.tm } : {})); });
  Object.keys(g).forEach(k => { upd[k] = { s:g[k], f:hoy(), u:user.name, k:user.key, ts:firebase.database.ServerValue.TIMESTAMP }; });
  const n = Object.keys(g).length;
  return db.ref('viajes_v1').update(upd).then(() => { PV.pega = false; PV.txt = ''; PV.ed = null; toast(n+(n === 1 ? ' viaje guardado' : ' viajes guardados')); render(true); })
    .catch(() => toast('No se pudo guardar (sin permiso o sin conexión)', true));
}
function vPegar(){
  const R = PV.txt ? leeCuadro(PV.txt) : null;
  return '<div class="cm-card cm-pega"><b>Cargar el cuadro de Excel</b><p>En Excel selecciona desde el título del barco (MARIA FATIMA 2026) hasta el último viaje, cópialo y pégalo aquí. Puedes pegar los dos barcos juntos.</p>'+
    '<textarea id="cm-txt" rows="5" placeholder="Pega aquí el cuadro">'+esc(PV.txt)+'</textarea>'+
    (R ? (R.l.length ? tabla(['Barco','Viaje','Zarpe','Arribo','>Toneladas','>Rendimiento'], R.l.map(x => [BARCOS[x.b], x.n+(x.p?' '+x.p:''), fFecha(x.z), x.a ? fFecha(x.a)+(x.a > hoy() ? '<small>previsto</small>' : '') : '—', x.tm ? n3(x.tm) : '—', x.tm ? pct(x.tm/CAP[x.b]*100) : '—'])) : '<p class="cm-bad">No encontré viajes. Incluye la fila del título con los encabezados.</p>')+
      R.avisos.map(a => '<p class="cm-bad">'+esc(a)+'</p>').join('') : '')+
    '<div class="cm-acts">'+(R && R.l.length ? '<button class="cm-btn ok" data-cm="gpega">Guardar '+R.l.length+' salida'+(R.l.length>1?'s':'')+'</button>' : '')+'<button class="cm-btn cm-todo" data-cm="pegar">Cancelar</button></div></div>';
}
const n3 = v => Number(v).toLocaleString('es-EC', { minimumFractionDigits:3, maximumFractionDigits:3 });
const pct = v => Number(v).toLocaleString('es-EC', { minimumFractionDigits:2, maximumFractionDigits:2 })+'%';
function vMareas(b, n, S, C){ return '<div class="cm-mar">'+vMareas0(b, n, S, C)+'</div>'; }
function vMareas0(b, n, S, C){
  const L = salidas(b), costo = k => { const c = contDe(b, k), t = L.filter(x => x.n === k).reduce((q, x) => q + x.tm, 0), si = c.tc && t; return [si ? usd(c.tc/t) : '—', si ? (c.tr ? usd((c.tc+c.tr)/t) : '<small>falta el rol</small>') : '—']; };
  if (PV.ed) return PV.ed.map((x, i) => '<div class="cm-edf"><label>Zarpe<input type="date" data-ed="'+i+'|z" value="'+esc(x.z)+'"></label><label>Arribo<input type="date" data-ed="'+i+'|a" value="'+esc(x.a)+'"></label><label>Descarga<input type="date" data-ed="'+i+'|d" value="'+esc(x.d||'')+'"></label><label>Toneladas<input type="number" step="0.001" min="0" inputmode="decimal" data-ed="'+i+'|tm" value="'+esc(x.tm||'')+'"></label>'+(PV.ed.length > 1 ? '<button class="cm-btn no" data-cm="edq" data-i="'+i+'">Quitar</button>' : '')+'</div>').join('')+
    '<div class="cm-acts cm-edb"><button class="cm-btn ok" data-cm="edg">Guardar</button><button class="cm-btn cm-todo" data-cm="edm">+ Otra salida</button><button class="cm-btn cm-todo" data-cm="edc">Cancelar</button></div>';
  const fila = x => [esc(x.n)+(x.p ? ' '+esc(x.p) : ''), fFecha(x.z)+(x.zr ? '' : '<small>previsto</small>'), x.a ? fFecha(x.a)+(x.ar ? '' : '<small>previsto</small>') : '—', x.puerto == null ? '—' : x.puerto, x.d ? fFecha(x.d)+(x.d > hoy() ? '<small>previsto</small>' : '') : '—', x.dias == null ? '—' : x.dias, x.tm ? n3(x.tm) : '—', x.r == null ? '—' : pct(x.r)];
  const CT = ['>Costo por TM sin rol','>Costo por TM con rol'], H = ['Viaje','Zarpe','Arribo','>Días en puerto','Fecha de descarga','>Días de marea','>Toneladas','>Rendimiento'], con = L.filter(x => x.tm), T = con.reduce((t, x) => t + x.tm, 0), nv = Object.keys(con.reduce((o, x) => (o[x.n] = 1, o), {})).length;
  return (S.length ? tabla(H.concat(CT), S.map(x => fila(x).concat(costo(x.n)))) : vacio('Este viaje no tiene zarpe, arribo ni toneladas. Las fechas salen de 🚢 Viaje nuevo.'))+
    '<div class="cm-acts cm-edb"><button class="cm-btn cm-todo" data-cm="ede">✏️ '+(S.length ? 'Editar' : 'Escribir')+' este viaje</button>'+(L.filter(x => x.tm).length > 2 ? '' : '<button class="cm-btn cm-todo" data-cm="pegar">📋 Pegar cuadro de Excel (carga inicial)</button>')+(L.length > S.length ? '<button class="cm-btn cm-todo" data-cm="todos">'+(PV.todos ? 'Ocultar los demás viajes' : 'Ver todos los viajes')+'</button>' : '')+'</div>'+
    (PV.todos && L.length > S.length ? '<div class="cm-sub">Todos los viajes de '+BARCOS[b]+'</div>'+tabla(H.concat(CT), L.slice().reverse().map(x => fila(x).concat(costo(x.n))), T ? ['Total','','','','',L.reduce((t, x) => t + (x.tm && x.dias || 0), 0),n3(T),pct(T/(CAP[b]*nv)*100),'',''] : null)+
      '<div class="cm-nota">Rendimiento = toneladas entre '+CAP[b]+' TM de bodega. El total divide para el número de viajes, contando A y B como uno. Zarpe y arribo salen de los viajes creados en el portal; las toneladas se escriben aquí. Costo por TM: costo de salida según Tucán, sin y con el rol de la tripulación; con salidas A y B es el promedio del viaje.</div>' : '');
}
function vViaje(){
  const b = PV.b, L = listaViajes(b);
  if (!PV.n || !L.some(x => mismo(x, PV.n))) PV.n = L.some(x => mismo(viajeActual(b), x)) ? clave(viajeActual(b)) : String(L[0] || '');
  const n = PV.n, act = clave(viajeActual(b));
  const sel = '<div class="cm-sel"><div class="cm-seg">'+Object.keys(BARCOS).map(k => '<button data-cm="barco" data-b="'+k+'" class="'+(k===b?'on':'')+'">'+BARCOS[k]+'</button>').join('')+'</div>'+
    '<select id="cm-viaje" aria-label="Viaje">'+L.map(x => '<option value="'+x+'"'+(mismo(x, n)?' selected':'')+'>Viaje '+x+(String(x)===act?' (actual)':'')+'</option>').join('')+'</select>'+
    '<button class="cm-btn cm-todo" data-cm="abretodo">'+(Object.keys(PV.ab).some(k => PV.ab[k]) ? 'Cerrar todo' : 'Abrir todo')+'</button></div>';
  if (!n) return sel+'<div class="cm-card">'+vacio(['csal','eq','cont','mant','cortes'].every(k => carg[k]) ? 'No hay viajes registrados de este barco.' : 'Cargando…')+'</div>';

  const F = fechasDe(b, n), C = contDe(b, n), prev = L.find(x => x < Number(n)), P = prev ? contDe(b, prev) : null;
  const dif = (a, c) => P && P.hay && !P.abierto && !C.abierto && c ? '<br>'+(a >= c ? '▲ ' : '▼ ')+n1(Math.abs(a-c)/Math.abs(c)*100)+'% frente al viaje '+prev : '';
  const pend = '<span class="cm-mute">—</span>';
  // cuadro de salida
  const cs = D.csal[COD[b]] || {}, ck0 = Object.keys(cs).find(x => mismo(x, n)), Q = ck0 ? cs[ck0] : null;
  const it = Q ? arr(Q.items).filter(i => i.estado !== 'rechazado' && num(i.sub) > 0 && !i.na).sort((x, y) => (x.ts||0)-(y.ts||0)) : [], T = sumaL(it), av = Q ? avance(Q) : null;
  // reparaciones
  const M = arr(D.mant).filter(x => x.buque === b && mismo(x.viaje, n)).sort((x, y) => String(x.area).localeCompare(String(y.area)) || String(x.fecha).localeCompare(String(y.fecha))), mc = M.reduce((t, x) => t + num(x.costo), 0), mp = M.filter(x => x.pend).length;
  const H = horasDe(b, n), mp0 = H.l.find(x => /principal/i.test(x.n||''));
  const S = salidas(b).filter(x => mismo(x.n, n)), tm = S.reduce((t, x) => t + x.tm, 0), uS = S[S.length-1], dm = S.reduce((t, x) => t + (x.dias||0), 0);
  const arr2 = uS ? uS.a : delPortal(b, n).a;
  const uno = (x, s, p) => x+' '+(x === 1 ? s : p);
  const falta = { ventas:'Tucán no tiene ventas de este viaje en el último corte.', costos:'Tucán no tiene costos de este viaje en el último corte.' };

  const kp = (l, v, s, c) => '<div class="cm-kpi fijo '+(c||'')+'"><div class="cm-kpi-l">'+l+'</div><div class="cm-kpi-v">'+v+'</div><div class="cm-kpi-s">'+s+'</div></div>';
  const okC = carg.cont && !err.cont;
  let h = sel+(PV.pega ? vPegar() : '')+
    '<div class="cm-boat cm-vh"><div class="cm-boat-t"><div><h3>'+BARCOS[b]+' · viaje '+esc(n)+'</h3><p>'+(F.actual ? esc(situacion(b).txt) : C.abierto ? 'Abierto en Tucán' : 'Viaje anterior')+'</p></div></div>'+
      '<div class="cm-fechas"><div><span>Zarpe</span><b>'+fFecha(S.length ? S[0].z : F.real || F.zarpe)+'</b></div><div><span>'+(uS && uS.a && !uS.ar ? 'Arribo previsto' : 'Arribo')+'</span><b>'+fFecha(arr2)+'</b></div><div><span>Días en puerto</span><b>'+(S.map(x => x.puerto).filter(x => x != null).join(' y ') || '—')+'</b></div><div><span>Fecha de descarga</span><b>'+fFecha(uS && uS.d)+(uS && uS.d > hoy() ? ' (prevista)' : '')+'</b></div><div><span>Días de marea</span><b>'+(dm || '—')+(S.length > 1 ? ' en '+S.length+' salidas' : '')+'</b></div></div></div>'+
    '<div class="cm-kpis cm-k5">'+
      kp('Captura', tm ? n1(tm)+' TM' : pend, tm ? (S.length > 1 ? S.filter(x => x.tm).map(x => (x.p||'')+' '+pct(x.r)).join(' · ') : 'Rendimiento '+pct(tm/CAP[b]*100)) : 'Sin toneladas')+
      kp('Ventas', okC && C.ventas.length ? usd(C.tv) : pend, !okC ? 'Sin datos de Tucán' : C.ventas.length ? (C.cxc > 0.005 ? usd(C.cxc)+' por cobrar' : 'Sin saldo por cobrar')+dif(C.tv, P && P.tv) : 'Aún sin ventas')+
      kp('Costo de salida', okC && C.tc ? usd(C.tc) : pend, okC && C.tc ? (tm ? usd(C.tc/tm)+' por TM' : 'Según Tucán')+dif(C.tc, P && P.tc) : 'Aún sin costos')+
      kp('Rol tripulación', okC && C.roles.length ? usd(C.tr) : pend, okC && C.roles.length ? uno(C.roles.reduce((t, x) => t + num(x.personas), 0), 'persona', 'personas') : 'Aún sin rol')+
      kp('Costo total', okC && C.tc && C.tr ? usd(C.tc+C.tr) : pend, 'Costo de salida + rol'+(okC && C.tc && !C.tr ? ' · falta el rol' : ''))+
      kp('Resultado', okC && C.hay && !C.abierto ? '<span class="'+(C.res<0?'cm-bad':'')+'">'+usd(C.res)+'</span>' : pend, okC && C.hay && !C.abierto ? 'Margen '+(C.tv ? n1(C.res/C.tv*100)+'%' : '—')+(C.roles.length ? '' : ' · falta el rol') : 'Se calcula cuando el viaje cierre', okC && C.hay && !C.abierto ? (C.res >= 0 ? 'k-ok' : 'k-bad') : '')+
      kp('Reparaciones', carg.mant && !err.mant ? M.length : pend, mp ? uno(mp, 'pendiente', 'pendientes') : 'Motor principal: '+(mp0 && mp0.h !== null ? n1(mp0.h)+' h' : 'sin horas'))+
    '</div>';

  h += seccion('mareas', 'Zarpes, arribos y captura', tm ? n3(tm)+' TM'+(S.length === 1 ? ' · '+pct(tm/CAP[b]*100) : '') : S.length ? 'Sin toneladas' : 'Sin datos', vMareas(b, n, S, C), 'cont');
  h += seccion('ventas', 'Ventas', C.ventas.length ? usd2(C.tv) : 'Sin datos', C.ventas.length ? tabla(['Fecha','Cliente','Documento','Detalle','>Valor'],
      C.ventas.slice().sort((x, y) => String(x.fecha||'').localeCompare(String(y.fecha||''))).map(x => [x.fecha ? fFecha(x.fecha) : esc(x.periodo||'—'), esc(x.cliente||'—'), esc(x.documento||'—'), esc(x.detalle||'—'), usd2(x.valor)]), ['Total','','','',usd2(C.tv)]) : vacio(falta.ventas), 'cont', 'openContable()');
  // Estimado (cuadro) contra real (Tucán): solo si el viaje tiene los dos
  const est = T.sub+(REAL_CON_IVA ? T.iva : 0), df = C.tc-est, prov = [C.abierto ? 'el viaje sigue abierto' : '', av && av.pct < 100 && Q.estado !== 'cerrado' ? 'el cuadro está al '+av.pct+'%' : ''].filter(Boolean);
  const comp = !(okC && C.tc && est > 0) ? '' : '<div class="cm-sub">Estimado y real</div>'+tabla(['','>Valor','>%'], [
      ['Cuadro de salida (estimado, '+(REAL_CON_IVA ? 'con' : 'sin')+' IVA)', usd2(est), '100,0%'], ['Costo de salida (real)', usd2(C.tc), n1(C.tc/est*100)+'%']],
      ['Diferencia'+(Math.abs(df) < 0.005 ? '' : df > 0 ? ' · se gastó más' : ' · se gastó menos'), '<span class="'+(df > 0.005 ? 'cm-bad' : '')+'">'+(df > 0.005 ? '+' : '')+usd2(df)+'</span>', (df > 0.005 ? '+' : '')+n1(df/est*100)+'%'])+
    (prov.length ? '<div class="cm-nota">Provisional: '+prov.join(' y ')+'.</div>' : '');
  const cats = Object.keys(C.cat).sort((x, y) => C.cat[y]-C.cat[x]);
  h += seccion('costos', 'Costo de salida (real)', C.tc ? usd2(C.tc) : 'Sin datos', (cats.length ? tabla(['Categoría','>Valor','>%'].concat(P && P.hay ? ['>Viaje '+prev] : []),
      cats.map(k => [esc(k), usd2(C.cat[k]), C.tc ? n1(C.cat[k]/C.tc*100)+'%' : '—'].concat(P && P.hay ? [P.cat[k] ? usd2(P.cat[k]) : '—'] : [])), ['Total', usd2(C.tc), ''].concat(P && P.hay ? [usd2(P.tc)] : [])) : vacio(falta.costos))+comp, 'cont', 'openContable()');
  h += seccion('rol', 'Rol de pagos', C.roles.length ? usd2(C.tr) : 'Sin datos', C.roles.length ? tabla(['Concepto','>Personas','>Valor'], C.roles.map(x => [esc(x.concepto||'Rol tripulación'), num(x.personas)||'—', usd2(x.valor)]))+'<div class="cm-nota">Solo el total del viaje: el valor de cada tripulante no está en el portal.</div>' : vacio('El rol de este viaje aún no está en el corte de Tucán.'), 'cont', 'openContable()');
  h += seccion('salida', 'Cuadro de salida (estimado)', Q ? usd2(T.sub+T.iva)+' con IVA'+(av && Q.estado !== 'cerrado' ? ' · '+av.pct+'%' : '') : 'Sin cuadro', !Q ? vacio('Este viaje no tiene cuadro de salida en el portal.') : !it.length ? vacio('El cuadro todavía no tiene valores.') :
      Object.keys(BLOQ).map(k => { const l = it.filter(i => i.bloque === k), t = sumaL(l); return !l.length ? '' : '<div class="cm-sub">'+BLOQ[k]+'</div>'+tabla(['Detalle','Proveedor','Estado','>Con IVA'],
        l.map(i => [esc(i.detalle||'—')+(i.area ? '<small>'+esc(i.area)+'</small>' : ''), esc(nomProv(i.prov)), i.estado === 'aprobado' ? 'Aprobado' : 'Registrado', usd2(num(i.sub)*(1+num(i.iva)/100))]), ['Subtotal','','',usd2(t.sub+t.iva)]); }).join('')+'<div class="cm-nota">Es el presupuesto de la salida. Lo facturado está en Costo de salida (real); no se suman entre sí.</div>', ['csal','prov'], 'openCuadro()');
  const pp = {}; it.forEach(i => { (pp[i.prov||''] = pp[i.prov||''] || []).push(i); });
  const rt = Object.keys(pp).map(k => ({ k:k, t:sumaL(pp[k]) })).filter(x => x.t.rf + x.t.ri > 0.005).sort((x, y) => (y.t.rf+y.t.ri)-(x.t.rf+x.t.ri));
  h += seccion('ret', 'Retenciones a proveedores', Q ? usd2(T.rf+T.ri) : 'Sin cuadro', rt.length ? tabla(['Proveedor','>Base','>Fuente','>IVA','>Neto a pagar'], rt.map(x => [esc(nomProv(x.k)), usd2(x.t.sub), usd2(x.t.rf), usd2(x.t.ri), usd2(x.t.pagar)]), ['Total','',usd2(T.rf),usd2(T.ri),''])+
      '<div class="cm-nota">Calculadas con las tasas de cada proveedor sobre el cuadro de salida. No son los comprobantes emitidos en Tucán, y no incluyen lo que te retienen los clientes.</div>' : vacio(Q ? 'No hay retenciones calculadas en este cuadro.' : 'Se calculan desde el cuadro de salida, y este viaje no tiene.'), ['csal','prov'], 'openCuadro()');
  h += seccion('rep', 'Reparaciones y mantenimientos', M.length ? uno(M.length, 'trabajo', 'trabajos')+(mc ? ' · '+usd2(mc) : '') : 'Sin registros', M.length ? tabla(['Fecha','Área','Trabajo','Técnico o proveedor','>Costo'],
      M.map(x => [fFecha(x.fecha), esc(x.area||'—'), esc(x.desc||'').replace(/\n/g,'<br>')+(x.pend ? ' <span class="cm-pill puerto">Pendiente</span>' : ''), esc(x.tec||'—'), num(x.costo) ? usd2(x.costo) : '—'])) : vacio('No hay trabajos registrados con este número de viaje.'), 'mant', 'openMantenimientos()');
  h += seccion('horas', 'Horas de trabajo de los equipos', H.l.length ? uno(H.l.length, 'equipo', 'equipos')+(H.ids.length > 1 ? ' · suma '+H.ids.map(esc).join(' + ') : '') : 'Sin registros', H.l.length ? tabla(['Equipo','>Horas del viaje','>Lances','>Total acumulado','Estado hoy'],
      H.l.map(x => [esc(x.n||'—')+'<small>'+esc(x.g||'')+'</small>', x.h != null ? n1(x.h) : '—', x.l != null ? n1(x.l) : '—', x.tot != null ? n1(x.tot)+' h' : '—', { OK:'OK', ATENCION:'<span class="cm-warnt">Atención</span>', MANTENIMIENTO:'<span class="cm-bad">Mantenimiento</span>', BAJA:'De baja' }[x.st] || '—'])) : vacio('No hay horas ni lances de este viaje en Control de Equipos.'), 'eq', 'openEquipos()');
  const cc = F.actual ? null : corteCk(b, n), ckv = F.actual ? checklist(b) : cc && cc.total ? { hechos:cc.hechos||0, total:cc.total, pct:Math.round((cc.hechos||0)/cc.total*100), venc:0 } : null;
  const tar = D.tareas.filter(t => t.viaje && mismo(t.viaje, n) && (t.buque === COD[b] || t.buque === 'AMBOS')), th = tar.filter(t => t.estado === 'COMPLETO').length;
  h += seccion('ck', 'Checklist y tareas', (ckv ? 'Checklist '+ckv.pct+'%' : 'Sin checklist')+(tar.length ? ' · tareas '+th+' de '+tar.length : ''), (ckv ? '<div class="cm-nota">Checklist Operativo: '+ckv.hechos+' de '+ckv.total+' puntos'+(ckv.venc ? ' · <span class="cm-bad">'+uno(ckv.venc,'vencido','vencidos')+'</span>' : '')+'</div>' : vacio('No hay Checklist guardado de este viaje.'))+
      (tar.length ? tabla(['Tarea','Responsable','Vence','Estado'], tar.sort((x, y) => String(x.vence||'').localeCompare(String(y.vence||''))).map(t => [esc(t.tarea||'—'), esc(t.resp||'—'), fFecha(t.vence), esc(t.estado||'—')])) : ''), ['ck','cortes','tareas'], 'openChecklistOps()');
  return h+'<div class="cm-note">Ventas, costos y rol: corte de Tucán del '+fFecha(D.cont && D.cont.meta && D.cont.meta.corte)+'. Lo demás está en vivo.</div>';
}

/* ── Render ── */
const COL = { 3:'#C0392B', 2:'#BA7517', 1:'#2E75B6' };
let pendR = false;
function render(forzar){
  const root = $('cm-root'); if (!root || !user || !$('screen-centro').classList.contains('active')) return;
  // si está escribiendo, un cambio de la base no le borra lo escrito: se redibuja al salir del campo
  const ac = document.activeElement; if (!forzar && ac && root.contains(ac) && /^(TEXTAREA|INPUT)$/.test(ac.tagName)) { pendR = true; return; }
  pendR = false;
  const tabs = '<div class="cm-tabs"><button data-cm="vista" data-v="" class="'+(PV.on?'':'on')+'">Hoy</button><button data-cm="vista" data-v="1" class="'+(PV.on?'on':'')+'">Por viaje</button></div>';
  if (PV.on) { root.innerHTML = tabs+vViaje(); return; }
  const base = ['csal','ck','eq','docs','tareas','cont'];
  const NOM = { csal:'Cuadro de Salida', ck:'Checklist', eq:'Control de Equipos', docs:'Documentos', tareas:'Gestor de Tareas', cont:'Dashboard Contable' };
  const fallos = base.filter(k => err[k]).map(k => NOM[k]);
  const al = base.every(k => carg[k]) ? alertas() : null;
  root.innerHTML = tabs+
    '<div class="cm-sec">Flota hoy</div>'+
    '<div class="cm-boats">'+vBarco('fatima')+vBarco('gracia')+'</div>'+
    '<div class="cm-cols">'+
      '<div class="cm-card"><div class="cm-card-h">Alertas <small>'+(al ? al.length+' · de todos los módulos' : 'cargando…')+'</small></div>'+
        (!al ? '<div class="cm-empty">Cargando…</div>' : !al.length ? (fallos.length ? '' : '<div class="cm-empty">✓ Sin alertas. Todo al día.</div>') :
          al.map(a => '<div class="cm-al" onclick="'+a.go+'"><span class="cm-dot" style="background:'+COL[a.n]+'"></span><div><b>'+esc(a.t)+'</b><span>'+esc(a.s)+'</span></div><i>›</i></div>').join(''))+
        (fallos.length ? '<div class="cm-empty cm-bad">No se pudo leer: '+fallos.join(', ')+'. Puede haber alertas que no se ven.</div>' : '')+
      '</div>'+
      '<div class="cm-card">'+vAprob()+'</div>'+
    '</div>'+
    '<div class="cm-sec">Resumen contable</div>'+ vCont();
}

/* ── eventos (delegados, sin confirm()) ── */
function guardarZarpo(b, v, ok){
  delete fZarpo[b];
  const n = clave(viajeActual(b)), u = { zarpo:v }; u['zarpes/'+n] = v ? v.f : null;
  db.ref('viajes_v1/'+b).update(u).then(() => { toast(ok); render(); }).catch(() => toast('No se pudo guardar (sin permiso o sin conexión)', true));
}
function clic(e){
  const b = e.target.closest('[data-cm]'); if (!b) return;
  const acc = b.dataset.cm, cod = b.dataset.cod, vk = b.dataset.vk;
  if (acc === 'vista' || acc === 'ver') { PV.on = acc === 'ver' || !!b.dataset.v; if (acc === 'ver') { PV.b = b.dataset.b; PV.n = clave(viajeActual(PV.b)); } confirmar = ''; if (PV.on) escucharViaje(); render(); window.scrollTo(0,0); return; }
  if (acc === 'barco') { if (PV.b !== b.dataset.b) { PV.b = b.dataset.b; PV.n = ''; PV.ed = null; } render(true); return; }
  if (acc === 'pegar') { PV.pega = !PV.pega; PV.txt = ''; render(true); if (PV.pega) window.scrollTo(0,0); return; }
  if (acc === 'gpega') { const R = leeCuadro(PV.txt); if (R.l.length) guardarFichas(R.l); return; }
  if (acc === 'todos') { PV.todos = !PV.todos; render(true); return; }
  if (acc === 'ede') { const F = salidas(PV.b).filter(x => mismo(x.n, PV.n)); PV.ed = F.length ? F.map(x => ({ p:x.p, z:x.z, a:x.a, d:x.d, tm:x.tm||'' })) : [{ p:'', z:'', a:'', tm:'' }]; render(true); return; }
  if (acc === 'edm') { PV.ed.push({ p:'', z:'', a:'', tm:'' }); render(true); return; }
  if (acc === 'edq') { PV.ed.splice(Number(b.dataset.i), 1); render(true); return; }
  if (acc === 'edc') { PV.ed = null; render(true); return; }
  if (acc === 'edg') { const l = PV.ed.filter(x => x.z || x.a || num(x.tm));
    if (!l.length || l.some(x => !x.z)) { toast('Pon la fecha de zarpe', true); return; }
    if (l.some(x => x.a && x.a < x.z)) { toast('El arribo no puede ser antes del zarpe', true); return; }
    if (l.some(x => x.d && x.d < (x.a || x.z))) { toast('La descarga no puede ser antes del arribo', true); return; }
    // si las fechas son las del portal, se guardan solo las toneladas y las fechas siguen saliendo del viaje
    const P0 = delPortal(PV.b, PV.n); l.sort((x, y) => x.z.localeCompare(y.z)); if (l[l.length-1].d === P0.d) l[l.length-1].d = '';
    if (l.length === 1 && l[0].z === P0.z && (l[0].a||'') === P0.a) { l[0].z = ''; l[0].a = ''; }
    guardarFichas(l.map((x, i) => ({ b:PV.b, n:PV.n, p:l.length > 1 ? 'ABCDEFGH'[i]||'' : '', z:x.z, a:x.a, d:x.d, tm:num(x.tm) }))); return; }
  if (acc === 'abre') { PV.ab[b.dataset.id] = !PV.ab[b.dataset.id]; render(); return; }
  if (acc === 'abretodo') { const ab = Object.keys(PV.ab).some(k => PV.ab[k]); PV.ab = {}; if (!ab) ['mareas','ventas','costos','rol','salida','ret','rep','horas','ck'].forEach(k => { PV.ab[k] = true; }); render(); return; }
  if (acc === 'zarpo') { const q = b.dataset.b, f = fZarpo[q] || fechas(q).zarpe;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f||'') || f > hoy()) { toast('Pon una fecha de zarpe válida, de hoy o anterior', true); return; }
    guardarZarpo(q, { n:viajeActual(q), f:f, u:user.name, k:user.key, ts:firebase.database.ServerValue.TIMESTAMP }, 'Zarpe confirmado: '+fFecha(f)); return; }
  if (acc === 'nozarpo') { if (confirmar !== b.id) { confirmar = b.id; render(); return; } confirmar = ''; guardarZarpo(b.dataset.b, null, 'Zarpe quitado'); return; }
  const c = (D.csal[cod] || {})[vk]; if (!c || !c.items) return;
  if (acc === 'todas') {
    if (confirmar !== b.id) { confirmar = b.id; render(); return; }
    confirmar = '';
    const L = Object.keys(c.items).map(k => c.items[k]).filter(i => i && i.estado === 'registrado' && num(i.sub) > 0 && !i.na);
    escribirLineas(cod, vk, L, 'ok'); return;
  }
  const it = c.items[b.dataset.id]; if (!it || it.estado !== 'registrado') return;
  if (acc === 'no' && confirmar !== b.id) { confirmar = b.id; render(); return; }
  confirmar = '';
  escribirLineas(cod, vk, [it], acc);
}

return {
  init: function(u){
    user = { name:u.name, key:u.key, role:u.role };
    if (user.role !== 'master') return;
    const r = $('cm-root');
    if (r && !r._cm) { r._cm = true; r.addEventListener('click', clic); r.addEventListener('change', e => { const q = e.target.dataset && e.target.dataset.zf; if (q) fZarpo[q] = e.target.value; if (e.target.id === 'cm-viaje') { PV.n = e.target.value; PV.ed = null; render(); } });
      r.addEventListener('input', e => { const t = e.target; if (t.id === 'cm-txt') { PV.txt = t.value; const q = t.selectionStart; render(true); const x = $('cm-txt'); if (x) { x.focus(); x.setSelectionRange(q, q); } } const d = t.dataset && t.dataset.ed; if (d && PV.ed) { const k = d.split('|'); PV.ed[k[0]][k[1]] = t.value; } });
      r.addEventListener('focusout', () => setTimeout(() => { if (pendR) render(); }, 150)); }
    apagar(); iniciar(); render();   // reconecta siempre: tras cerrar sesión Firebase corta las lecturas
  },
  ver: function(b, n, sec){ PV.on = true; PV.b = b; PV.n = String(n); PV.ed = null; if (sec) PV.ab[sec] = true; escucharViaje(); render(true); window.scrollTo(0,0); },
  salir: function(){ confirmar = ''; apagar(); }
};
})();
