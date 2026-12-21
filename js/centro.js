/* ════════════════════════════════════════════
   CENTRO DE MANDO — scoped module
   Namespace: CM | CSS: cm- | solo Master
   Junta en una pantalla lo que hoy está repartido en los módulos:
     · Estado de los barcos  (viajes_v1 + Cuadro de Salida + Checklist Operativo)
     · Alertas cruzadas      (Control de Equipos, Cuadro, Checklist, Control Documental, Gestor, Contable)
     · Aprobaciones          (líneas del Cuadro de Salida en Registrado, con valor) → escribe igual que el Cuadro
     · Resumen contable      (atuntro_contable, mismos cálculos del Dashboard Contable)
   Escribe solo: líneas aprobadas/anuladas en cuadro_salida_v1/viajes y el zarpe real en viajes_v1/<barco>/zarpo.
════════════════════════════════════════════ */
var CM = (function () {

const BARCOS = { fatima:'María Fátima', gracia:'María de Gracia' };
const COD = { fatima:'MF', gracia:'MG' };
const BLOQ = { trab:'Trabajos', rep:'Repuestos', mat:'Materiales y servicios' };
const DIAS_DOCS = 30;

let user = null, db = null, subs = [], vivo = false;
let D = { csal:{}, prov:{}, ck:{}, eq:null, docs:[], tareas:[], cont:null };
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
const usd = n => '$' + (Number(n)||0).toLocaleString('es-EC',{minimumFractionDigits:0,maximumFractionDigits:0});
const usd2 = n => '$' + (Number(n)||0).toLocaleString('es-EC',{minimumFractionDigits:2,maximumFractionDigits:2});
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
  subs.push({ ref:ref, h:h });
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
    if (window.VIAJES && !iniciar._vj) { iniciar._vj = true; VIAJES.alCambiar(() => { if (vivo) render(); }); }
  } catch(e){ toast('Sin conexión con la base', true); }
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
function situacion(b){
  const f = fechas(b), h = hoy(), real = zarpo(b);
  if (!viajeActual(b)) return { cls:'mute', txt:'Sin viaje definido', sub:'Defínelo con 🚢 Viaje nuevo' };
  if (real) return { cls:'mar', txt:'En faena · día '+(difDias(real, h)+1), sub:'Zarpó el '+fFecha(real)+(f.zarpe && real > f.zarpe ? ' · '+difDias(f.zarpe, real)+' día(s) después de lo previsto' : ''), faena:true };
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
    '<div class="cm-boat-t"><div><h3>'+BARCOS[b]+'</h3><p>'+(v ? 'Viaje '+esc(v) : 'Sin viaje')+'</p></div><span class="cm-pill '+s.cls+'">'+esc(s.txt)+'</span></div>'+
    '<div class="cm-boat-s">'+esc(s.sub)+'</div>'+
    (v ? '<div class="cm-fechas"><div><span>Arribo</span><b>'+fFecha(f.arribo)+'</b></div><div><span>Descarga</span><b>'+fFecha(f.descarga)+'</b></div><div><span>Zarpe</span><b>'+fFecha(f.zarpe)+'</b></div></div>' : '')+
    cu + ckh +
    (s.porConfirmar ? '<div class="cm-zarpo"><label>¿Ya zarpó? Fecha real <input type="date" data-zf="'+b+'" max="'+hoy()+'" value="'+esc(fZarpo[b] || f.zarpe)+'"></label>'+
      '<button class="cm-btn ok" data-cm="zarpo" data-b="'+b+'">Sí, zarpó</button></div><div class="cm-boat-s">Si aún no sale, cambia la fecha en el Panel de Indicadores → ✏️ Editar viaje.</div>' : '')+
    (s.faena ? '<button class="cm-link" data-cm="nozarpo" data-b="'+b+'" id="nz-'+b+'">'+(confirmar==='nz-'+b?'¿Seguro? Toca otra vez para quitar el zarpe':'Corregir zarpe')+'</button>' : '')+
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

/* ── Render ── */
const COL = { 3:'#C0392B', 2:'#BA7517', 1:'#2E75B6' };
function render(){
  const root = $('cm-root'); if (!root || !user || !$('screen-centro').classList.contains('active')) return;
  const base = ['csal','ck','eq','docs','tareas','cont'];
  const NOM = { csal:'Cuadro de Salida', ck:'Checklist', eq:'Control de Equipos', docs:'Documentos', tareas:'Gestor de Tareas', cont:'Dashboard Contable' };
  const fallos = base.filter(k => err[k]).map(k => NOM[k]);
  const al = base.every(k => carg[k]) ? alertas() : null;
  root.innerHTML =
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
  db.ref('viajes_v1/'+b+'/zarpo').set(v).then(() => { toast(ok); render(); }).catch(() => toast('No se pudo guardar (sin permiso o sin conexión)', true));
}
function clic(e){
  const b = e.target.closest('[data-cm]'); if (!b) return;
  const acc = b.dataset.cm, cod = b.dataset.cod, vk = b.dataset.vk;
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
    if (r && !r._cm) { r._cm = true; r.addEventListener('click', clic); r.addEventListener('change', e => { const q = e.target.dataset && e.target.dataset.zf; if (q) fZarpo[q] = e.target.value; }); }
    apagar(); iniciar(); render();   // reconecta siempre: tras cerrar sesión Firebase corta las lecturas
  },
  salir: function(){ confirmar = ''; apagar(); }
};
})();
