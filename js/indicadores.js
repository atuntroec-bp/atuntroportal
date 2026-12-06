/* ════════════════════════════════════════════
   PANEL DE INDICADORES — scoped module
   Namespace: IND
   Indicadores del Comunicado al Equipo, por barco y por viaje:
     1a · 1b · 3       → los marca el Master (Sí / No)
     2a · 2b           → Cuadro de Salida (envío a tiempo y correcciones)
     4  Reporte        → registro de mantenimientos a tiempo (el Master puede fijarlo a mano)
     5                 → lo marca el evaluador designado (Ricardo Baida D)
     6                 → tareas del Gestor (área Operativo) cumplidas a tiempo
     7                 → Checklist Operativo: puntos marcados a tiempo por etapa
   Firebase:
     indicadores_cfg            {mantenimientos:{plazo,meta}, desc:{…}, i6:{meta,antes}, i7:{meta}, csal:{dias,max}}  (solo Master)
     indicadores_v1/<b>/<viaje>/<ind> = {v:true|false, u, k, f, ts}  (ind: i1a, i1b, i3, i4, i5)
     indicadores_ev/i5          = clave del usuario que evalúa el indicador 5
   Lee: mantenimientos_v1/trabajos, cuadro_salida_v1/viajes, checklist_ops_v3, checklist_ops_cortes, atuntro_gestor/data
════════════════════════════════════════════ */
var IND = (function () {

const CFG = 'indicadores_cfg', MAN = 'indicadores_v1', EV = 'indicadores_ev';
const DEF = {
  mantenimientos: { plazo:1, meta:85 },
  desc: { i1a:5, i1b:3, i2a:4, i2b:4, i3:8, i4:4, i5:4, i6:6, i7:4 },
  i6: { meta:85, antes:10 },
  i7: { meta:95 },
  csal: { dias:1, max:3 }
};
const TOPE = 50;
const BARCOS = { fatima:'María Fátima', gracia:'María de Gracia' };
const CSAL_COD = { fatima:'MF', gracia:'MG' };

/* Orden y textos de los indicadores (grupo A = Jefe de Operaciones / encargado; B = todo el equipo) */
const IDS = ['i1a','i1b','i2a','i2b','i3','i4','i5','i6','i7'];
const INFO = {
  i1a:{ n:'1a', t:'Pedido previo al arribo',            g:'A', modo:'manual' },
  i1b:{ n:'1b', t:'Formato del pedido',                 g:'A', modo:'manual' },
  i2a:{ n:'2a', t:'Cuadro de salida enviado a tiempo',  g:'A', modo:'auto' },
  i2b:{ n:'2b', t:'Cuadro de salida sin errores',       g:'A', modo:'auto' },
  i3: { n:'3',  t:'Estadía en puerto (máx. 7 días)',    g:'A', modo:'manual' },
  i4: { n:'4',  t:'Reporte',                            g:'A', modo:'mixto' },
  i5: { n:'5',  t:'Desempeño personal',                 g:'B', modo:'ev5' },
  i6: { n:'6',  t:'Tareas del Gestor a tiempo',         g:'B', modo:'auto' },
  i7: { n:'7',  t:'Checklist Operativo a tiempo',       g:'B', modo:'auto' }
};

let user = null, db = null, inited = false, modo = 'master';
let cfg = clon(DEF), marcas = {}, ev5 = '', mant = {}, csal = {}, ck = {}, cortes = {}, tareas = [];
let carg = {}, err = {}, subs = [];
let st = { barco:'fatima', viaje:'', abiertos:{} };

const $ = id => document.getElementById(id);
const fijo = b => (window.VIAJES && VIAJES.actual(b)) || '';
function clon(o){ return JSON.parse(JSON.stringify(o)); }
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const z = n => String(n).padStart(2,'0');
const iso = d => d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate());
const isoTs = ts => iso(new Date(ts));
const hoy = () => iso(new Date());
function sumaDias(f, n){ const d = new Date(f+'T00:00:00'); d.setDate(d.getDate()+n); return iso(d); }
function difDias(a, b){ return Math.round((new Date(b+'T00:00:00') - new Date(a+'T00:00:00'))/864e5); }
function fFecha(f){ if(!f) return '—'; const p=String(f).split('-'); return p.length===3 ? p[2]+'/'+p[1]+'/'+p[0] : f; }
function fHora(ts){ const d=new Date(ts); return z(d.getDate())+'/'+z(d.getMonth()+1)+'/'+d.getFullYear()+' '+z(d.getHours())+':'+z(d.getMinutes()); }
function ahora(){ const d=new Date(); return iso(d)+' '+z(d.getHours())+':'+z(d.getMinutes()); }
function toast(msg, e){
  document.querySelectorAll('.ind-toast').forEach(x=>x.remove());
  const t=document.createElement('div'); t.className='ind-toast'+(e?' err':''); t.textContent=msg;
  document.body.appendChild(t); setTimeout(()=>t.remove(), e?4000:2200);
}
/* Clave de viaje: el número (los textos "V45", "45" y "Viaje 45" son el mismo viaje) */
function clave(id){
  const s = String(id == null ? '' : id).trim(); if (!s) return '';
  const m = s.match(/\d+/); return m ? String(Number(m[0])) : s.replace(/[.#$\/\[\]]/g,'').slice(0,30);
}
function pc(a, n){ return n ? Math.round(a/n*1000)/10 : null; }
const fmtPc = p => p === null ? '—' : p.toLocaleString('es-EC') + ' %';

/* ── Firebase ── */
function escuchar(ruta, fn, k){
  carg[k] = false; err[k] = false;
  subs.push(ruta);
  db.ref(ruta).on('value', s => { fn(s.val()); carg[k] = true; err[k] = false; render(); },
    () => { carg[k] = true; err[k] = true; render(); });
}
function initFirebase(){
  try {
    db = firebase.database();
    escuchar(MAN, v => { marcas = v || {}; }, 'marcas');
    escuchar(EV + '/i5', v => { ev5 = v || ''; }, 'ev5');
    if (modo === 'master') {
      escuchar(CFG, v => {
        v = v || {};
        cfg = { mantenimientos:Object.assign({}, DEF.mantenimientos, v.mantenimientos||{}), desc:Object.assign({}, DEF.desc, v.desc||{}),
                i6:Object.assign({}, DEF.i6, v.i6||{}), i7:Object.assign({}, DEF.i7, v.i7||{}), csal:Object.assign({}, DEF.csal, v.csal||{}) };
      }, 'cfg');
      escuchar('mantenimientos_v1/trabajos', v => { mant = v || {}; }, 'mant');
      escuchar('atuntro_gestor/data/tasks', v => { tareas = v ? Object.keys(v).map(k => v[k]).filter(Boolean) : []; }, 'gestor');
    }
    escuchar('cuadro_salida_v1/viajes', v => { csal = v || {}; }, 'csal');
    escuchar('checklist_ops_v3', v => { ck = v || {}; }, 'ck');
    escuchar('checklist_ops_cortes', v => { cortes = v || {}; }, 'cortes');
  } catch(e){ toast('Sin conexión con la base', true); }
}
function listo(){
  const k = modo === 'master' ? ['marcas','ev5','cfg','mant','gestor','csal','ck','cortes'] : ['marcas','ev5','csal','ck','cortes'];
  return k.every(x => carg[x]);
}

/* ── viajes del barco: Checklist (actual + anteriores), Cuadro de Salida y marcas ya guardadas ── */
function viajes(b){
  const V = {};
  const add = (k, o) => { if (!k) return null; V[k] = V[k] || { key:k, trip:{}, ck:null, cuadro:null, actual:false, tsCorte:0 }; return Object.assign(V[k], o || {}); };
  const cs = ck[b] || {};
  Object.keys(cortes[b] || {}).forEach(id => {
    const c = cortes[b][id]; if (!c) return;
    const k = clave(c.trip && c.trip.id); if (!k) return;
    const v = add(k);
    if ((c.ts||0) >= v.tsCorte) { v.tsCorte = c.ts||0; v.trip = c.trip || {}; v.ck = c.data || {}; }
  });
  const kAct = clave(cs._trip && cs._trip.id) || clave(fijo(b));
  const FF = window.VIAJES && VIAJES.fechas(b);
  if (kAct) add(kAct, { trip:Object.assign({}, cs._trip || {}, FF && clave(fijo(b)) === kAct ? FF : {}), ck:cs, actual:true });
  const cv = csal[CSAL_COD[b]] || {};
  Object.keys(cv).forEach(n => { const v = add(clave(n)); if (v) v.cuadro = cv[n]; });
  Object.keys(marcas[b] || {}).forEach(k => add(k));
  return Object.keys(V).map(k => V[k]).sort((a,b2) => (Number(b2.key)||0) - (Number(a.key)||0) || String(b2.key).localeCompare(a.key));
}
function viajeActual(){ return viajes(st.barco).find(v => v.key === st.viaje) || null; }
function marca(k){ const m = (marcas[st.barco] || {})[st.viaje] || {}; return m[k] || null; }

/* ══ cálculo de cada indicador → {est:'ok'|'no'|'pend'|'nd', txt, det?} ══ */
function resManual(k){
  const m = marca(k);
  if (!m || typeof m.v !== 'boolean') return { est:'pend', txt:'Sin decidir' };
  return { est: m.v ? 'ok' : 'no', txt: (m.v ? 'Cumple' : 'No cumple') + ' · ' + esc(m.u||'') + (m.f ? ' · ' + esc(m.f) : '') };
}

/* 2a / 2b — Cuadro de Salida */
function res2(v, cual){
  const c = v.cuadro, C = cfg.csal;
  if (!c) return { est:'nd', txt:'No hay cuadro de salida de este viaje en el portal' };
  const env = c.envio && typeof c.envio.ts === 'number' ? c.envio : null;
  if (cual === 'a') {
    const desc = v.trip && v.trip.descarga;
    if (!desc) return env ? { est:'pend', txt:'Enviado el '+fHora(env.ts)+' · falta la fecha de descarga en el Checklist' } : { est:'pend', txt:'Sin enviar · falta la fecha de descarga en el Checklist' };
    const lim = sumaDias(desc, C.dias);
    if (!env) return hoy() > lim ? { est:'no', txt:'No se envió · límite '+fFecha(lim) } : { est:'pend', txt:'Sin enviar · límite '+fFecha(lim) };
    const f = isoTs(env.ts);
    return { est: f <= lim ? 'ok' : 'no', txt:'Enviado el '+fHora(env.ts)+' por '+esc(env.u||'')+' · límite '+fFecha(lim)+(f > lim ? ' ('+difDias(lim,f)+' d tarde)' : '') };
  }
  const corr = c.correcciones ? Object.keys(c.correcciones).map(k => c.correcciones[k]) : [];
  if (!env) return { est:'pend', txt:'Todavía no se envía el cuadro' };
  const n = corr.length, cerrado = c.estado === 'cerrado';
  const det = corr.length ? '<table class="ind-t"><tr><th>Línea devuelta</th><th>Motivo</th><th>Quién</th></tr>'+
    corr.sort((a,b)=>(a.ts||0)-(b.ts||0)).map(x => '<tr><td>'+esc(x.detalle||'')+'</td><td>'+esc(x.motivo||'—')+'</td><td>'+esc(x.u||'')+'<br><small>'+esc(x.f||'')+'</small></td></tr>').join('')+'</table>' : '';
  if (n > C.max) return { est:'no', txt:n+' correcciones (máximo '+C.max+')', det:det };
  return { est: cerrado ? 'ok' : 'pend', txt:n+' de '+C.max+' correcciones permitidas'+(cerrado ? '' : ' · se confirma al cerrar el cuadro'), det:det };
}

/* 4 — Reporte: mantenimientos del barco y viaje registrados dentro del plazo */
function demora(r){
  if (!r || !r.cre || typeof r.cre.ts !== 'number' || r.imp || !r.fecha) return null;
  const f = new Date(r.fecha + 'T00:00:00'), i = new Date(r.cre.ts);
  return Math.round((new Date(i.getFullYear(), i.getMonth(), i.getDate()) - f) / 864e5);
}
function calcReporte(v){
  const c = cfg.mantenimientos, o = { n:0, ok:0, pp:{}, tarde:[] };
  Object.keys(mant).forEach(id => {
    const r = mant[id]; if (!r || r.buque !== st.barco || clave(r.viaje) !== v.key) return;
    const d = demora(r); if (d === null) return;
    const ok = d <= c.plazo, k = (r.cre && r.cre.u) || '—';
    o.n++; if (ok) o.ok++;
    const p = o.pp[k] = o.pp[k] || { n:0, ok:0 }; p.n++; if (ok) p.ok++;
    if (!ok) o.tarde.push(Object.assign({ d:d }, r));
  });
  o.pc = pc(o.ok, o.n); o.tarde.sort((a,b) => b.d - a.d);
  return o;
}
function res4(v){
  const m = marca('i4'), c = cfg.mantenimientos, o = calcReporte(v);
  const det = '<div class="ind-def">Trabajos de mantenimiento de este barco y viaje registrados hasta <b>'+c.plazo+' día'+(c.plazo===1?'':'s')+'</b> después de la fecha del trabajo · meta <b>'+c.meta+' %</b>. Los importados del Excel no cuentan.</div>'+
    (o.n ? '<table class="ind-t"><tr><th>Persona</th><th class="r">Registros</th><th class="r">A tiempo</th></tr>'+
      Object.keys(o.pp).map(k => '<tr><td>'+esc(k)+'</td><td class="r">'+o.pp[k].n+'</td><td class="r">'+fmtPc(pc(o.pp[k].ok,o.pp[k].n))+'</td></tr>').join('')+'</table>'+
      (o.tarde.length ? '<div class="ind-sub">Fuera de plazo ('+o.tarde.length+')</div><table class="ind-t">'+o.tarde.map(r => '<tr><td>'+fFecha(r.fecha)+' · '+esc(r.area||'')+' · '+esc(String(r.desc||'').split('\n')[0].slice(0,70))+'</td><td>'+esc(r.cre.u||'')+'<br><small>'+fHora(r.cre.ts)+'</small></td><td class="r"><b>'+r.d+' d</b></td></tr>').join('')+'</table>' : '')
    : '<div class="ind-empty">No hay mantenimientos de este viaje registrados desde el portal.</div>');
  const auto = o.n ? { est: o.pc >= c.meta ? 'ok' : 'no', txt: fmtPc(o.pc)+' a tiempo ('+o.ok+' de '+o.n+') · meta '+c.meta+' %' } : { est:'pend', txt:'Sin mantenimientos registrados en este viaje' };
  if (m && typeof m.v === 'boolean') return { est: m.v ? 'ok' : 'no', txt:(m.v ? 'Cumple' : 'No cumple')+' (fijado a mano por '+esc(m.u||'')+') · automático: '+auto.txt, det:det, fijo:true };
  auto.det = det; return auto;
}

/* 6 — tareas del Gestor del área Operativo, de este barco (o sin barco), que vencen durante el viaje */
function res6(v){
  const t = v.trip || {}, C = cfg.i6, cod = CSAL_COD[st.barco];
  const conViaje = tareas.some(x => x && x.viaje && clave(x.viaje) === v.key && (x.buque === cod || x.buque === 'AMBOS'));
  if (!t.zarpe && !conViaje) return { est:'pend', txt:'Falta la fecha de zarpe en el Checklist para saber qué tareas son de este viaje' };
  const ini = t.zarpe ? (t.arribo ? sumaDias(t.arribo, -C.antes) : sumaDias(t.zarpe, -(C.antes + 7))) : '9999', fin = t.zarpe || '0000', h = hoy();
  const ev = [], plazo = [];
  tareas.forEach(x => {
    if (!x || x.dept !== 'Operativo' || !x.vence) return;
    if (x.buque && x.buque !== cod && x.buque !== 'AMBOS') return;
    const dentro = x.viaje ? (clave(x.viaje) === v.key && (x.buque === cod || x.buque === 'AMBOS'))
                 : x.zarpe && x.buque ? x.zarpe === t.zarpe : (x.vence >= ini && x.vence <= fin);
    if (!dentro) return;
    let r;
    if (x.estado === 'COMPLETO') r = (x.comp && x.comp.ts) ? (isoTs(x.comp.ts) <= x.vence ? 'tiempo' : 'tarde') : 'tiempo';
    else r = x.vence < h ? 'vencida' : 'plazo';
    if (r === 'plazo') plazo.push(x); else ev.push({ x:x, r:r });
  });
  const ok = ev.filter(e => e.r === 'tiempo').length, p = pc(ok, ev.length);
  const det = '<div class="ind-def">'+(t.zarpe ? 'Tareas del área Operativo con vencimiento entre el <b>'+fFecha(ini)+'</b> y el zarpe (<b>'+fFecha(fin)+'</b>), de este barco o sin barco asignado. ' : '')+'Las cargadas desde una rutina cuentan por su N.º de viaje (o por su fecha de zarpe si son anteriores).'+(t.zarpe ? '' : ' Este viaje aún no tiene fecha de zarpe: solo cuentan las tareas de rutina.')+' Meta del equipo <b>'+C.meta+' %</b>.</div>'+
    (ev.length ? '<table class="ind-t"><tr><th>Tarea</th><th>Responsable</th><th>Vence</th><th>Resultado</th></tr>'+
      ev.sort((a,b)=>(a.r==='tiempo')-(b.r==='tiempo') || String(a.x.vence).localeCompare(b.x.vence)).map(e => '<tr><td>'+esc(e.x.tarea||'')+'</td><td>'+esc(e.x.resp||'—')+'</td><td>'+fFecha(e.x.vence)+'</td><td><span class="ind-chip '+(e.r==='tiempo'?'ok':'mal')+'">'+({tiempo:'A tiempo',tarde:'Tarde',vencida:'Vencida'})[e.r]+'</span></td></tr>').join('')+'</table>' : '')+
    (plazo.length ? '<div class="ind-def" style="margin-top:8px">'+plazo.length+' tarea'+(plazo.length===1?'':'s')+' aún en plazo (no se evalúan todavía).</div>' : '');
  if (!ev.length) return { est:'pend', txt: plazo.length ? plazo.length+' tareas aún en plazo' : 'No hay tareas del área Operativo en este viaje', det:det };
  const final = !plazo.length && h > fin;
  const est = p >= C.meta ? (final ? 'ok' : 'pend') : (final ? 'no' : 'pend');
  return { est:est, txt: fmtPc(p)+' a tiempo ('+ok+' de '+ev.length+') · meta '+C.meta+' %'+(final ? '' : ' · parcial'), det:det };
}

/* 7 — Checklist Operativo: cada punto marcado hasta la fecha límite de su etapa */
function areasCk(){ try { return (typeof CKOPS !== 'undefined' && CKOPS.areas) ? CKOPS.areas() : []; } catch(e){ return []; } }
function res7(v){
  const A = areasCk(), C = cfg.i7, data = v.ck, t = v.trip || {}, thr = ck.thresholds || {}, h = hoy();
  if (!A.length) return { est:'nd', txt:'No se pudo leer la estructura del Checklist' };
  if (!data) return { est:'nd', txt:'Este viaje no está en el Checklist Operativo' };
  let ok = 0, n = 0, pend = 0;
  const filas = A.map(a => {
    const ad = (data.areas && data.areas[a.id]) || {}, steps = ad.steps || {}, del = ad.deletedSteps || {}, cus = ad.customSteps || {};
    const ids = [];
    a.sections.forEach(s => s.steps.forEach(x => { if (!del[x.id]) ids.push(x.id); }));
    Object.keys(cus).forEach(id => ids.push(id));
    const anc = t[a.dateKey], lead = (thr[a.id] && thr[a.id].leadDays) || 0, lim = anc ? sumaDias(anc, -lead) : '';
    const r = { t:a.title, lim:lim, n:0, ok:0, tarde:0, venc:0, pend:0, malos:[] };
    ids.forEach(id => {
      const ss = steps[id] || {};
      if (!lim) { r.pend++; return; }
      if (ss.done) {
        const mk = (ss.hist || []).filter(x => x && x.action === 'marcado' && x.at).pop();
        const f = mk ? isoTs(mk.at) : '';
        r.n++; if (!f || f <= lim) r.ok++; else { r.tarde++; r.malos.push({ id:id, txt:texto(a, id, ss, cus), q:'Tarde · '+fHora(mk.at)+' · '+(mk.by||'') }); }
      } else if (h > lim) { r.n++; r.venc++; r.malos.push({ id:id, txt:texto(a, id, ss, cus), q:'Sin marcar'+(ss.resp ? ' · '+ss.resp : '') }); }
      else r.pend++;
    });
    ok += r.ok; n += r.n; pend += r.pend;
    return r;
  });
  const p = pc(ok, n);
  const det = '<div class="ind-def">Un punto cuenta a tiempo si se marcó hasta la fecha límite de su etapa (fecha del Checklist menos los días de anticipación configurados). Meta <b>'+C.meta+' %</b>.</div>'+
    '<table class="ind-t"><tr><th>Etapa</th><th>Fecha límite</th><th class="r">A tiempo</th><th class="r">Tarde</th><th class="r">Sin marcar</th><th class="r">En plazo</th></tr>'+
    filas.map(r => '<tr><td>'+esc(r.t)+'</td><td>'+(r.lim ? fFecha(r.lim) : '<small>sin fecha</small>')+'</td><td class="r">'+r.ok+(r.n?' <small>('+fmtPc(pc(r.ok,r.n))+')</small>':'')+'</td><td class="r">'+r.tarde+'</td><td class="r">'+r.venc+'</td><td class="r">'+r.pend+'</td></tr>').join('')+'</table>'+
    (filas.some(r => r.malos.length) ? '<div class="ind-sub">Puntos fuera de plazo</div><table class="ind-t">'+filas.map(r => r.malos.map(m => '<tr><td>'+esc(r.t)+'</td><td>'+esc(m.txt)+'</td><td><small>'+esc(m.q)+'</small></td></tr>').join('')).join('')+'</table>' : '');
  if (!n) return { est:'pend', txt: pend ? 'Aún no vence ninguna etapa ('+pend+' puntos en plazo)' : 'Faltan las fechas del viaje en el Checklist', det:det };
  const final = !pend;
  return { est: p >= C.meta ? (final ? 'ok' : 'pend') : (final ? 'no' : 'pend'), txt: fmtPc(p)+' a tiempo ('+ok+' de '+n+') · meta '+C.meta+' %'+(final ? '' : ' · parcial, '+pend+' puntos en plazo'), det:det };
}
function texto(a, id, ss, cus){
  if (cus[id]) return cus[id].text || id;
  if (ss && ss.text !== undefined) return ss.text;
  let t = id; a.sections.forEach(s => s.steps.forEach(x => { if (x.id === id) t = x.text; })); return t;
}

function resultado(k, v){
  if (k === 'i2a') return res2(v, 'a');
  if (k === 'i2b') return res2(v, 'b');
  if (k === 'i4') return res4(v);
  if (k === 'i6') return res6(v);
  if (k === 'i7') return res7(v);
  const r = resManual(k);
  if (k === 'i3' && v.trip && v.trip.arribo && v.trip.zarpe) r.ayuda = 'Según el Checklist: '+difDias(v.trip.arribo, v.trip.zarpe)+' días entre arribo y zarpe';
  return r;
}

/* ══ pantalla ══ */
const EST = { ok:['ok','✓ Cumple'], no:['mal','✕ No cumple'], pend:['med','Pendiente'], nd:['nd','Sin datos'] };
function botones(k){
  const m = marca(k), v = m && typeof m.v === 'boolean' ? m.v : null;
  return '<div class="ind-sn">'+
    '<button class="ind-btn'+(v===true?' si':'')+'" onclick="IND.marcar(\''+k+'\',true)">Sí</button>'+
    '<button class="ind-btn'+(v===false?' no':'')+'" onclick="IND.marcar(\''+k+'\',false)">No</button>'+
    (v !== null ? '<button class="ind-btn" title="'+(k==='i4'?'Volver al cálculo automático':'Quitar la marca')+'" onclick="IND.marcar(\''+k+'\',null)">'+(k==='i4'?'Auto':'✕')+'</button>' : '')+
  '</div>';
}
function puedeMarcar(k){
  if (modo === 'master') return INFO[k].modo === 'manual' || INFO[k].modo === 'mixto' || k === 'i5';
  return k === 'i5';
}
function fila(k, v){
  const I = INFO[k], r = resultado(k, v), e = EST[r.est], d = cfg.desc[k] || 0, abierto = !!st.abiertos[k];
  return '<div class="ind-fila '+e[0]+'">'+
    '<div class="ind-fn">'+I.n+'</div>'+
    '<div class="ind-fc"><div class="ind-ft">'+esc(I.t)+(modo==='master'?' <small>· −'+d+' %'+(I.modo==='ev5'?' · evalúa '+esc(nombreEv())+'':'')+'</small>':'')+'</div>'+
      '<div class="ind-fx">'+r.txt+'</div>'+(r.ayuda ? '<div class="ind-fx"><small>'+esc(r.ayuda)+'</small></div>' : '')+
      (r.det ? '<div class="ind-tog" onclick="IND.abrir(\''+k+'\')">'+(abierto?'▾ Ocultar detalle':'▸ Ver detalle')+'</div>'+(abierto ? '<div class="ind-det">'+r.det+'</div>' : '') : '')+
    '</div>'+
    '<div class="ind-fe"><span class="ind-chip '+e[0]+'">'+e[1]+'</span>'+(puedeMarcar(k) ? botones(k) : '')+'</div>'+
  '</div>';
}
function nombreEv(){ const us = (typeof AUTH !== 'undefined' && AUTH.users) ? AUTH.users : {}; return ev5 ? ((us[ev5] && us[ev5].name) || ev5) : 'sin asignar'; }

function resumen(v){
  let A = 0, B = 0, pend = 0;
  IDS.forEach(k => { const r = resultado(k, v); if (r.est === 'no') { if (INFO[k].g === 'A') A += cfg.desc[k]||0; else B += cfg.desc[k]||0; } if (r.est === 'pend') pend++; });
  const jefe = Math.min(A + B, TOPE), eq = Math.min(B, TOPE);
  return '<div class="ind-card ind-res">'+
    '<div><span>Jefe de Operaciones / encargado (1 al 7)</span><b class="'+(jefe?'mal':'ok')+'">−'+jefe+' %</b></div>'+
    '<div><span>Resto del equipo operativo (5 al 7)</span><b class="'+(eq?'mal':'ok')+'">−'+eq+' %</b></div>'+
    '<div><span>Pendientes</span><b>'+pend+'</b></div>'+
    '<p>Descuento sobre la remuneración variable del viaje, con tope de '+TOPE+' %. Lo pendiente todavía no descuenta.</p></div>';
}

function render(){
  const root = $('screen-indicadores'); if (!root || !user) return;
  const list = $('ind-list');
  if (!listo()) { list.innerHTML = '<div class="ind-card"><div class="ind-empty">Cargando…</div></div>'; return; }
  if (modo !== 'master' && ev5 !== user.key) { list.innerHTML = '<div class="ind-card"><div class="ind-empty">No tienes indicadores asignados para evaluar.</div></div>'; return; }
  const vs = viajes(st.barco);
  if (!st.viaje || !vs.some(v => v.key === st.viaje)) { const a = vs.find(v => v.actual); st.viaje = a ? a.key : (vs[0] ? vs[0].key : ''); }
  document.querySelectorAll('#screen-indicadores .ind-vtab').forEach(b => b.classList.toggle('active', b.dataset.b === st.barco));
  $('ind-viaje').innerHTML = vs.length ? vs.map(v => '<option value="'+esc(v.key)+'"'+(v.key===st.viaje?' selected':'')+'>Viaje '+esc(v.key)+(v.actual?' · actual':'')+(v.trip && v.trip.zarpe?' · zarpe '+fFecha(v.trip.zarpe):'')+'</option>').join('') : '<option value="">—</option>';
  $('ind-cfgbtns').style.display = modo === 'master' ? '' : 'none';
  const v = viajeActual();
  const actualCard = modo === 'master' ? '<div class="ind-card ind-cab ind-vact"><span>Viaje actual de <b>'+BARCOS[st.barco]+'</b></span><b class="ind-vnum">'+(fijo(st.barco) ? esc(fijo(st.barco)) : '—')+'</b>'+
    '<span><small>'+(function(){ const F = (window.VIAJES && VIAJES.fechas(st.barco)) || {}; return fijo(st.barco) ? 'Arribo '+fFecha(F.arribo)+' · Descarga '+fFecha(F.descarga)+' · Zarpe '+fFecha(F.zarpe)+'<br>' : ''; })()+'Número y fechas se usan en los Checklists, el Cuadro de Salida, Mantenimientos y las rutinas. Solo tú los cambias.</small></span>'+
    '<span style="margin-left:auto;display:flex;gap:6px">'+(fijo(st.barco) ? '<button class="ind-btn" onclick="IND.editarViaje()">✏️ Editar viaje</button>' : '<small>Créalo con 🚢 Viaje nuevo en la pantalla inicial</small>')+'</span></div>' : '';
  if (!v) { list.innerHTML = actualCard + '<div class="ind-card"><div class="ind-empty">No hay viajes de '+BARCOS[st.barco]+'. Créalo con 🚢 Viaje nuevo en la pantalla inicial o usa “+ Otro viaje”.</div></div>'; return; }
  const t = v.trip || {};
  const cab = '<div class="ind-card ind-cab"><b>'+BARCOS[st.barco]+' · Viaje '+esc(v.key)+'</b>'+
    '<span>Arribo '+fFecha(t.arribo)+' · Descarga '+fFecha(t.descarga)+' · Zarpe '+fFecha(t.zarpe)+'</span>'+
    (v.actual ? '<span class="ind-chip ok">Viaje actual</span>' : (v.ck ? '<span class="ind-chip nd">Viaje anterior (copia del Checklist)</span>' : '<span class="ind-chip nd">No está en el Checklist</span>'))+
    (modo === 'master' ? '<button class="ind-btn" style="margin-left:auto" onclick="IND.exportar()">📄 Exportar PDF</button>' : '')+'</div>';
  if (modo !== 'master') { list.innerHTML = cab + '<div class="ind-card">'+fila('i5', v)+'</div><div class="ind-def" style="padding:0 6px">Marca Sí si el equipo operativo cumplió en este viaje, o No si no cumplió. Puedes cambiarlo cuando quieras.</div>'; return; }
  list.innerHTML = actualCard + cab + resumen(v) +
    '<div class="ind-card"><div class="ind-sub" style="margin-top:0">Jefe de Operaciones / encargado</div>'+IDS.filter(k=>INFO[k].g==='A').map(k=>fila(k,v)).join('')+'</div>'+
    '<div class="ind-card"><div class="ind-sub" style="margin-top:0">Todo el equipo operativo</div>'+IDS.filter(k=>INFO[k].g==='B').map(k=>fila(k,v)).join('')+'</div>';
}

/* ── marcas Sí / No ── */
function marcar(k, val){
  if (!puedeMarcar(k) || !st.viaje) return;
  const ruta = MAN + '/' + st.barco + '/' + st.viaje + '/' + k;
  const p = val === null ? db.ref(ruta).remove() : db.ref(ruta).set({ v:val, u:user.name, k:user.key, f:ahora(), ts:firebase.database.ServerValue.TIMESTAMP });
  p.then(() => toast(val === null ? 'Marca quitada' : 'Guardado')).catch(() => toast('No se guardó: sin permiso o sin conexión', true));
}
function otroViaje(){
  const n = prompt('N.º de viaje de ' + BARCOS[st.barco] + ':'); const k = clave(n);
  if (!k) return;
  if (!viajes(st.barco).some(v => v.key === k)) { marcas[st.barco] = marcas[st.barco] || {}; marcas[st.barco][k] = marcas[st.barco][k] || {}; }
  st.viaje = k; render();
}

/* ── viaje actual de cada barco (solo Master) ── */
function nuevoViaje(bq){
  if (modo !== 'master') return;
  if (bq) { st.barco = bq; st.viaje = ''; }
  const b = st.barco, cod = CSAL_COD[b], act = fijo(b), sug = act && /^\d+$/.test(act) ? String(+act + 1) : '';
  $('ind-modal').classList.add('wide');
  $('ind-modal').innerHTML = '<h4>🚢 Viaje nuevo</h4>'+
    '<div class="ind-vtabs" style="display:inline-flex;margin-bottom:10px">'+Object.keys(BARCOS).map(k => '<button class="ind-vtab'+(k===b?' active':'')+'" onclick="IND.nuevoViaje(\''+k+'\')">'+BARCOS[k]+'</button>').join('')+'</div>'+
    (act ? '<div class="ind-def">Viaje actual: <b>'+esc(act)+'</b>. Al crear el nuevo, el actual pasa a “Viajes anteriores”.</div>' : '')+
    '<div class="ind-grid"><div class="ind-row"><label>N.º de viaje</label><input id="nv-n" type="number" inputmode="numeric" min="1" value="'+sug+'"></div>'+
    '<div class="ind-row"><label>Arribo / llegada</label><input id="nv-a" type="date"></div>'+
    '<div class="ind-row"><label>Descarga</label><input id="nv-d" type="date"></div>'+
    '<div class="ind-row"><label>Zarpe</label><input id="nv-z" type="date" onchange="IND.nvRut()"></div></div>'+
    '<div class="ind-sub">Qué se deja listo</div>'+
    '<label class="ind-chk"><input type="checkbox" id="nv-ck" checked> <span><b>Checklist Operativo</b>: guarda copia del viaje anterior y lo reinicia con el número y las fechas</span></label>'+
    '<label class="ind-chk"><input type="checkbox" id="nv-ca" checked> <span><b>Checklist Administrativo</b>: lo reinicia con el número, la llegada y el zarpe</span></label>'+
    '<label class="ind-chk"><input type="checkbox" id="nv-cs" checked> <span><b>Cuadro de Salida</b>: crea el cuadro del viaje con fecha de salida = zarpe y los rubros habituales</span></label>'+
    '<label class="ind-chk"><input type="checkbox" id="nv-rt" checked onchange="IND.nvRut()"> <span><b>Tareas de las rutinas</b> del Gestor (vencen según el zarpe)</span></label>'+
    '<div id="nv-ruts" class="ind-ruts"><div class="ind-def">Cargando rutinas…</div></div>'+
    '<div class="ind-err" id="ic-err"></div><div id="nv-log" class="ind-log"></div>'+
    '<div class="ind-mf"><button class="ind-btn" id="nv-cancel" onclick="IND.cerrar()">Cancelar</button><button class="ind-btn pri" id="nv-ok" onclick="IND.crearViaje()">Crear viaje</button></div>';
  $('ind-ovl').classList.add('show');
  st.ruts = null;
  db.ref('atuntro_gestor/data/rutinas').once('value').then(s => {
    st.ruts = lista(s.val()).filter(r => r && (r.buque === cod || r.buque === 'AMBOS'));
    nvRut();
  }).catch(() => { st.ruts = []; $('nv-ruts').innerHTML = '<div class="ind-def">No se pudieron leer las rutinas.</div>'; });
  setTimeout(() => { const i = $('nv-n'); if (i) i.focus(); }, 50);
}
const lista = v => Array.isArray(v) ? v.filter(x => x != null) : (v && typeof v === 'object' ? Object.keys(v).map(k => v[k]).filter(x => x != null) : []);
function nvRut(){
  const box = $('nv-ruts'); if (!box || !st.ruts) return;
  const on = $('nv-rt').checked, z = $('nv-z').value;
  if (!on) { box.innerHTML = ''; return; }
  if (!st.ruts.length) { box.innerHTML = '<div class="ind-def">No hay rutinas para '+BARCOS[st.barco]+' en el Gestor.</div>'; return; }
  const prev = {}; box.querySelectorAll('input[data-r]').forEach(i => prev[i.dataset.r] = i.checked);
  box.innerHTML = st.ruts.map(r => '<label class="ind-chk ind-rut"><input type="checkbox" data-r="'+r.id+'"'+(prev[r.id] === false ? '' : ' checked')+'> <span><b>'+esc(r.nombre)+'</b> · '+lista(r.items).length+' tareas'+
    (z ? '<small> · '+lista(r.items).map(it => esc(it.tarea)+' ('+fFecha(sumaDias(z, Number(it.offset)||0))+')').join(' · ')+'</small>' : '<small> · pon la fecha de zarpe para ver los vencimientos</small>')+'</span></label>').join('');
}
function logNv(t, ok){ const l = $('nv-log'); if (l) l.innerHTML += '<div class="'+(ok === false ? 'mal' : ok === null ? '' : 'ok')+'">'+(ok === false ? '✕ ' : ok === null ? '· ' : '✓ ')+t+'</div>'; }

/* Reinicia el Checklist Operativo del barco (copia en "Viajes anteriores") con el viaje nuevo */
async function ckOpsNuevo(b, n, F, act){
  const snap = await db.ref('checklist_ops_v3/'+b).once('value'); const vs = snap.val() || {};
  let hechos = 0, total = 0;
  areasCk().forEach(a => { const ad = (vs.areas && vs.areas[a.id]) || {}, del = ad.deletedSteps || {};
    a.sections.forEach(sx => sx.steps.forEach(x => { if (!del[x.id]) { total++; if ((ad.steps||{})[x.id] && ad.steps[x.id].done) hechos++; } }));
    Object.keys(ad.customSteps || {}).forEach(id => { total++; if ((ad.steps||{})[id] && ad.steps[id].done) hechos++; }); });
  const trip = Object.assign({}, vs._trip || {}); if (!trip.id && act) trip.id = act;
  if (hechos > 0 || trip.id || trip.arribo || trip.zarpe)
    await db.ref('checklist_ops_cortes/'+b).push({ f:hoy(), ts:Date.now(), u:user.key, n:user.name, trip:trip, hechos:hechos, total:total, data:vs });
  if (vs.areas) Object.keys(vs.areas).forEach(aid => { const ad = vs.areas[aid]; ad.notes = ''; Object.keys(ad.steps || {}).forEach(sid => { delete ad.steps[sid].done; delete ad.steps[sid].hist; }); });
  vs._trip = { id:n, arribo:F.arribo, descarga:F.descarga, zarpe:F.zarpe };
  await db.ref('checklist_ops_v3/'+b).set(vs);
}
/* Reinicia el Checklist Administrativo (atuntro/<barco>/state): progreso, notas y datos del viaje */
async function ckAdmNuevo(b, n, F){
  const r = db.ref('atuntro/'+b+'/state'); const v = (await r.once('value')).val() || {};
  Object.keys(v).forEach(k => { const pd = v[k]; if (pd && typeof pd === 'object' && pd.stepList) { lista(pd.stepList).forEach(s => { s.done = false; s.log = []; }); pd.notes = ''; pd.open = false; } });
  v._trip = { vessel:BARCOS[b], id:n, eta:F.arribo, zarpe:F.zarpe, tm:'', obs:'' };
  await r.set(v);
}
async function cuadroNuevo(b, n, F){
  const cod = CSAL_COD[b], ruta = 'cuadro_salida_v1/viajes/'+cod+'/'+n;
  if ((await db.ref(ruta).once('value')).exists()) return 'ya existía';
  const hab = lista((await db.ref('cuadro_salida_v1/habituales/'+cod).once('value')).val());
  const f = { a:'Creado (viaje nuevo desde el Panel)', u:user.name, k:user.key, f:ahora() }, base = Date.now(), items = {};
  hab.forEach((h, ix) => { const id = 'i'+(base+ix).toString(36)+Math.random().toString(36).slice(2,6);
    items[id] = { id:id, ts:base+ix, bloque:'mat', area:'', detalle:h.detalle||'', prov:h.prov||'', sub:0, iva:Number(h.iva)||0, obs:'', estado:'registrado', hist:[{ a:'Registrado (habitual)', u:user.name, k:user.key, f:ahora() }] }; });
  await db.ref(ruta).set({ fecha:F.zarpe||'', estado:'abierto', creado:f, items:items });
  return hab.length+' rubros habituales';
}
async function rutinasNuevo(b, n, F, ids){
  const cod = CSAL_COD[b]; let cant = 0;
  const res = await db.ref('atuntro_gestor/data').transaction(d => {
    d = d || {}; const tasks = lista(d.tasks), ruts = lista(d.rutinas).filter(r => ids.indexOf(String(r.id)) > -1);
    let next = Math.max(Number(d.nextId) || 0, tasks.reduce((m, x) => Math.max(m, Number(x && x.id) || 0), 0) + 1, 200);
    const et = BARCOS[b]+' · viaje '+n+' · zarpe '+F.zarpe; cant = 0;
    ruts.forEach(r => lista(r.items).forEach(it => { const f = sumaDias(F.zarpe, Number(it.offset)||0); cant++;
      tasks.push({ id:next++, fecha:f, vence:f, tarea:it.tarea, dept:it.dept, resp:it.resp, estado:'PENDIENTE', obs:(it.obs ? it.obs+' — ' : '')+et, upd:hoy(), rutina:r.id, buque:cod, zarpe:F.zarpe, viaje:n }); }));
    d.tasks = tasks; d.nextId = next; return d;
  });
  if (!res.committed) throw new Error('gestor');
  return cant;
}
async function crearViaje(){
  const b = st.barco, n = String($('nv-n').value).trim(), act = fijo(b);
  const F = { arribo:$('nv-a').value, descarga:$('nv-d').value, zarpe:$('nv-z').value };
  const op = { ck:$('nv-ck').checked, ca:$('nv-ca').checked, cs:$('nv-cs').checked, rt:$('nv-rt').checked };
  const ids = op.rt ? Array.from(document.querySelectorAll('#nv-ruts input[data-r]:checked')).map(i => i.dataset.r) : [];
  const e = t => { $('ic-err').textContent = t; };
  if (!/^\d+$/.test(n) || +n < 1) return e('Escribe el número de viaje.');
  if (n === act) return e('Ese ya es el viaje actual. Para cambiar sus fechas usa “✏️ Editar viaje”.');
  if ((F.arribo && F.descarga && F.descarga < F.arribo) || (F.descarga && F.zarpe && F.zarpe < F.descarga) || (F.arribo && F.zarpe && F.zarpe < F.arribo)) return e('Revisa las fechas: deben ir en orden arribo → descarga → zarpe.');
  if (ids.length && !F.zarpe) return e('Pon la fecha de zarpe para cargar las rutinas (sus tareas vencen según el zarpe).');
  if (act && /^\d+$/.test(act) && +n < +act && !confirm('El número '+n+' es menor que el viaje actual ('+act+'). ¿Seguro?')) return;
  if (viajes(b).some(v => v.key === n && v.ck && !v.actual) && !confirm('El viaje '+n+' ya tiene una copia guardada del Checklist. ¿Seguir de todas formas?')) return;
  e(''); $('nv-ok').disabled = true; $('nv-log').innerHTML = '';
  const TS = firebase.database.ServerValue.TIMESTAMP, f = ahora();
  try {
    const upd = { actual:n, arribo:F.arribo, descarga:F.descarga, zarpe:F.zarpe, u:user.name, f:f, ts:TS };
    upd['hist/'+n] = { arribo:F.arribo, descarga:F.descarga, zarpe:F.zarpe, u:user.name, f:f, ts:TS };
    if (op.ck) { await ckOpsNuevo(b, n, F, act); logNv('Checklist Operativo: copia guardada y reiniciado'); }
    else { await db.ref('checklist_ops_v3/'+b+'/_trip').update({ id:n, arribo:F.arribo, descarga:F.descarga, zarpe:F.zarpe }); logNv('Checklist Operativo: solo número y fechas', null); }
    await db.ref('viajes_v1/'+b).update(upd); logNv('Viaje actual: '+n);
  } catch(x) { logNv('No se pudo crear el viaje (sin permiso o sin conexión). No se cambió nada más.', false); $('nv-ok').disabled = false; return; }
  const paso = async (on, txt, fn) => { if (!on) return; try { const r = await fn(); logNv(txt+(r !== undefined && r !== '' ? ': '+r : '')); } catch(x) { logNv(txt+': no se pudo (sin permiso o sin conexión)', false); } };
  await paso(op.ca, 'Checklist Administrativo reiniciado', () => ckAdmNuevo(b, n, F));
  await paso(op.cs, 'Cuadro de Salida creado', () => cuadroNuevo(b, n, F));
  await paso(ids.length > 0, 'Tareas de rutinas cargadas', async () => (await rutinasNuevo(b, n, F, ids))+' tareas');
  st.viaje = n; toast('Viaje '+n+' de '+BARCOS[b]+' creado');
  $('nv-ok').style.display = 'none'; $('nv-cancel').textContent = 'Cerrar';
}

/* Editar el viaje actual: número o fechas. Se actualiza en todos los módulos. */
function editarViaje(){
  const b = st.barco, act = fijo(b), F = (window.VIAJES && VIAJES.fechas(b)) || {};
  if (modo !== 'master' || !act) return;
  $('ind-modal').classList.remove('wide');
  $('ind-modal').innerHTML = '<h4>✏️ Editar viaje '+esc(act)+' · '+BARCOS[b]+'</h4>'+
    '<div class="ind-grid"><div class="ind-row"><label>N.º de viaje</label><input id="ev-n" type="number" inputmode="numeric" min="1" value="'+esc(act)+'"></div>'+
    '<div class="ind-row"><label>Arribo / llegada</label><input id="ev-a" type="date" value="'+esc(F.arribo||'')+'"></div>'+
    '<div class="ind-row"><label>Descarga</label><input id="ev-d" type="date" value="'+esc(F.descarga||'')+'"></div>'+
    '<div class="ind-row"><label>Zarpe</label><input id="ev-z" type="date" value="'+esc(F.zarpe||'')+'"></div></div>'+
    '<div class="ind-def">Se actualiza en los dos Checklists y en la fecha de salida del Cuadro de Salida (si no está cerrado). Si cambia el zarpe, las tareas de rutina pendientes de este viaje se mueven los mismos días. No reinicia nada.</div>'+
    '<div class="ind-err" id="ic-err"></div>'+
    '<div class="ind-mf"><button class="ind-btn" onclick="IND.cerrar()">Cancelar</button><button class="ind-btn pri" id="ev-ok" onclick="IND.guardarEdicion()">Guardar</button></div>';
  $('ind-ovl').classList.add('show');
}
async function guardarEdicion(){
  const b = st.barco, cod = CSAL_COD[b], act = fijo(b), F0 = (window.VIAJES && VIAJES.fechas(b)) || {};
  const n = String($('ev-n').value).trim(), F = { arribo:$('ev-a').value, descarga:$('ev-d').value, zarpe:$('ev-z').value };
  if (!/^\d+$/.test(n) || +n < 1) { $('ic-err').textContent = 'Escribe el número de viaje.'; return; }
  if ((F.arribo && F.descarga && F.descarga < F.arribo) || (F.descarga && F.zarpe && F.zarpe < F.descarga) || (F.arribo && F.zarpe && F.zarpe < F.arribo)) { $('ic-err').textContent = 'Revisa las fechas: deben ir en orden arribo → descarga → zarpe.'; return; }
  const csAct = 'cuadro_salida_v1/viajes/'+cod+'/'+act, csNew = 'cuadro_salida_v1/viajes/'+cod+'/'+n;
  $('ev-ok').disabled = true;
  try {
    const TS = firebase.database.ServerValue.TIMESTAMP, f = ahora();
    if (n !== act) {
      const [a, nn] = await Promise.all([db.ref(csAct).once('value'), db.ref(csNew).once('value')]);
      if (a.exists() && nn.exists()) { $('ic-err').textContent = 'Ya existe un cuadro de salida del viaje '+n+'. Revisa antes de cambiar el número.'; $('ev-ok').disabled = false; return; }
      if (a.exists()) { await db.ref(csNew).set(a.val()); await db.ref(csAct).remove(); }
    }
    await db.ref('checklist_ops_v3/'+b+'/_trip').update({ id:n, arribo:F.arribo, descarga:F.descarga, zarpe:F.zarpe });
    try { await db.ref('atuntro/'+b+'/state/_trip').update({ id:n, eta:F.arribo, zarpe:F.zarpe }); } catch(x) {}
    const c = await db.ref(csNew).once('value');
    if (c.exists() && c.val().estado !== 'cerrado' && F.zarpe && c.val().fecha !== F.zarpe) await db.ref(csNew+'/fecha').set(F.zarpe);
    const dz = (F0.zarpe && F.zarpe) ? difDias(F0.zarpe, F.zarpe) : 0;
    if (dz || n !== act) await db.ref('atuntro_gestor/data').transaction(d => {
      if (!d) return d; const tasks = lista(d.tasks);
      tasks.forEach(t => { if (t && t.viaje && String(t.viaje) === act && t.buque === cod) {
        t.viaje = n;
        if (dz && t.estado !== 'COMPLETO') { if (t.vence) t.vence = sumaDias(t.vence, dz); if (t.fecha) t.fecha = sumaDias(t.fecha, dz); t.zarpe = F.zarpe; t.obs = String(t.obs||'').replace(/zarpe \d{4}-\d{2}-\d{2}/, 'zarpe '+F.zarpe); }
        t.obs = String(t.obs||'').replace('viaje '+act, 'viaje '+n);
      } });
      d.tasks = tasks; return d;
    });
    const upd = { actual:n, arribo:F.arribo, descarga:F.descarga, zarpe:F.zarpe, u:user.name, f:f, ts:TS };
    upd['hist/'+n] = { arribo:F.arribo, descarga:F.descarga, zarpe:F.zarpe, u:user.name, f:f, ts:TS, editado:true };
    if (n !== act) upd['hist/'+act] = null;
    await db.ref('viajes_v1/'+b).update(upd);
    st.viaje = n; cerrar(); toast('Viaje '+n+' actualizado'+(dz ? ' · tareas movidas '+(dz > 0 ? '+' : '')+dz+' d' : ''));
  } catch(x) { $('ev-ok').disabled = false; $('ic-err').textContent = 'No se pudo completar (sin permiso o sin conexión).'; }
}

/* ── exportar el viaje a PDF (vista de impresión: Guardar como PDF) ── */
function exportar(){
  const v = viajeActual(); if (!v || modo !== 'master') return;
  const t = v.trip || {}, rows = IDS.map(k => ({ k:k, r:resultado(k, v) }));
  let A = 0, B = 0, pend = 0;
  rows.forEach(x => { if (x.r.est === 'no') { if (INFO[x.k].g === 'A') A += cfg.desc[x.k]||0; else B += cfg.desc[x.k]||0; } if (x.r.est === 'pend') pend++; });
  const lbl = { ok:'Cumple', no:'No cumple', pend:'Pendiente', nd:'Sin datos' };
  const fila = x => '<tr class="'+x.r.est+'"><td><b>'+INFO[x.k].n+'</b></td><td>'+esc(INFO[x.k].t)+'<div class="ip-x">'+x.r.txt+(x.r.ayuda ? '<br>'+esc(x.r.ayuda) : '')+'</div></td><td class="ip-e">'+lbl[x.r.est]+'</td><td class="r">'+(x.r.est === 'no' ? '−'+(cfg.desc[x.k]||0)+' %' : '—')+'</td></tr>';
  const det = rows.filter(x => x.r.det && (x.r.est === 'no' || x.r.est === 'pend' || x.k === 'i2b'));
  $('ind-print').innerHTML =
    '<div class="ip-h"><div><h1>Indicadores del viaje '+esc(v.key)+' · '+BARCOS[st.barco]+'</h1>'+
    '<p>Arribo '+fFecha(t.arribo)+' · Descarga '+fFecha(t.descarga)+' · Zarpe '+fFecha(t.zarpe)+'</p></div><img src="icons/logo.png" alt=""></div>'+
    '<div class="ip-res"><div><span>Jefe de Operaciones / encargado (1 al 7)</span><b>−'+Math.min(A+B,TOPE)+' %</b></div><div><span>Resto del equipo operativo (5 al 7)</span><b>−'+Math.min(B,TOPE)+' %</b></div><div><span>Pendientes</span><b>'+pend+'</b></div></div>'+
    '<table class="ip-t"><tr><th></th><th>Indicador</th><th>Resultado</th><th class="r">Descuento</th></tr>'+
      '<tr class="ip-g"><td colspan="4">Jefe de Operaciones / encargado</td></tr>'+rows.filter(x=>INFO[x.k].g==='A').map(fila).join('')+
      '<tr class="ip-g"><td colspan="4">Todo el equipo operativo</td></tr>'+rows.filter(x=>INFO[x.k].g==='B').map(fila).join('')+'</table>'+
    '<p class="ip-n">Descuento sobre la remuneración variable del viaje, con tope de '+TOPE+' %. Lo pendiente no descuenta.'+(pend ? ' Este reporte tiene indicadores pendientes: no es el resultado final del viaje.' : '')+'</p>'+
    det.map(x => '<div class="ip-d"><h3>'+INFO[x.k].n+' · '+esc(INFO[x.k].t)+'</h3>'+x.r.det+'</div>').join('')+
    '<p class="ip-f">Generado el '+fHora(Date.now())+' por '+esc(user.name)+' · Portal Operativo ATUNTRO</p>';
  const tit = document.title;
  document.title = 'Indicadores viaje '+v.key+' '+BARCOS[st.barco];
  document.body.classList.add('ind-pdf');
  const fin = () => { document.body.classList.remove('ind-pdf'); document.title = tit; window.removeEventListener('afterprint', fin); };
  window.addEventListener('afterprint', fin);
  setTimeout(() => { window.print(); setTimeout(fin, 1500); }, 100);
}

/* ── configuración (solo Master) ── */
function num(id){ return Number(String($(id).value).replace(',','.')); }
function config(){
  const c = cfg, D = c.desc;
  const inp = (id, v, txt, min, max) => '<div class="ind-row"><label>'+txt+'</label><input id="'+id+'" type="number" inputmode="decimal" min="'+min+'" max="'+max+'" value="'+v+'"></div>';
  $('ind-modal').innerHTML = '<h4>⚙️ Metas y descuentos</h4>'+
    '<div class="ind-sub" style="margin-top:0">Descuento por indicador incumplido (%)</div><div class="ind-grid">'+
      IDS.map(k => inp('ic-d-'+k, D[k], INFO[k].n+' · '+INFO[k].t, 0, 50)).join('')+'</div>'+
    '<div class="ind-sub">2 · Cuadro de Salida</div><div class="ind-grid">'+
      inp('ic-cs-d', c.csal.dias, 'Días después de la descarga para enviarlo', 0, 30)+inp('ic-cs-m', c.csal.max, 'Correcciones permitidas', 0, 50)+'</div>'+
    '<div class="ind-sub">4 · Reporte (mantenimientos)</div><div class="ind-grid">'+
      inp('ic-m-p', c.mantenimientos.plazo, 'Plazo para registrar (días)', 0, 60)+inp('ic-m-m', c.mantenimientos.meta, 'Meta (%)', 1, 100)+'</div>'+
    '<div class="ind-sub">6 · Tareas del Gestor</div><div class="ind-grid">'+
      inp('ic-6-m', c.i6.meta, 'Meta del equipo (%)', 1, 100)+inp('ic-6-a', c.i6.antes, 'Días antes del arribo que cuentan', 0, 60)+'</div>'+
    '<div class="ind-sub">7 · Checklist Operativo</div><div class="ind-grid">'+inp('ic-7-m', c.i7.meta, 'Meta (%)', 1, 100)+'</div>'+
    '<div class="ind-err" id="ic-err"></div>'+
    '<div class="ind-mf"><button class="ind-btn" onclick="IND.cerrar()">Cancelar</button><button class="ind-btn pri" onclick="IND.guardarCfg()">Guardar</button></div>';
  $('ind-modal').classList.add('wide');
  $('ind-ovl').classList.add('show');
}
function guardarCfg(){
  const desc = {}; let mal = '';
  IDS.forEach(k => { const v = num('ic-d-'+k); if (isNaN(v) || v < 0 || v > 50) mal = 'Los descuentos van de 0 a 50 %.'; desc[k] = v; });
  const o = { desc:desc, csal:{ dias:num('ic-cs-d'), max:num('ic-cs-m') }, mantenimientos:{ plazo:num('ic-m-p'), meta:num('ic-m-m') },
              i6:{ meta:num('ic-6-m'), antes:num('ic-6-a') }, i7:{ meta:num('ic-7-m') }, u:user.name, f:iso(new Date()) };
  const chk = [[o.csal.dias,0,30],[o.csal.max,0,50],[o.mantenimientos.plazo,0,60],[o.mantenimientos.meta,1,100],[o.i6.meta,1,100],[o.i6.antes,0,60],[o.i7.meta,1,100]];
  if (chk.some(x => isNaN(x[0]) || x[0] < x[1] || x[0] > x[2])) mal = mal || 'Revisa los valores: hay alguno fuera de rango.';
  if (mal) { $('ic-err').textContent = mal; return; }
  db.ref(CFG).update(o).then(() => { cerrar(); toast('Metas y descuentos guardados'); }).catch(() => toast('No se guardó: sin permiso o sin conexión', true));
}
function evaluador(){
  const us = (typeof AUTH !== 'undefined' && AUTH.users) ? AUTH.users : {};
  const op = Object.keys(us).filter(k => us[k].role !== 'contabilidad').sort((a,b) => String(us[a].name).localeCompare(us[b].name))
    .map(k => '<option value="'+esc(k)+'"'+(k===ev5?' selected':'')+'>'+esc(us[k].name)+' ('+esc(k)+')</option>').join('');
  $('ind-modal').classList.remove('wide');
  $('ind-modal').innerHTML = '<h4>👤 Quién evalúa el indicador 5</h4>'+
    '<div class="ind-row"><label>Usuario del portal</label><select id="ic-ev"><option value="">— Sin asignar —</option>'+op+'</select>'+
    '<small>Esa persona verá en su portal la tarjeta “Evaluación de desempeño” y solo podrá marcar el indicador 5 de cada barco y viaje. No ve el resto del panel.</small></div>'+
    '<div class="ind-mf"><button class="ind-btn" onclick="IND.cerrar()">Cancelar</button><button class="ind-btn pri" onclick="IND.guardarEv()">Guardar</button></div>';
  $('ind-ovl').classList.add('show');
}
function guardarEv(){
  const k = $('ic-ev').value;
  db.ref(EV + '/i5').set(k || null).then(() => { cerrar(); toast('Evaluador guardado'); }).catch(() => toast('No se guardó: sin permiso o sin conexión', true));
}
function cerrar(){ $('ind-ovl').classList.remove('show'); }

return {
  init(u, m){
    user = { name:u.name, key:u.key, role:u.role };
    const nuevo = (u.role === 'master') ? 'master' : 'ev5';
    if (!inited || nuevo !== modo) {
      modo = nuevo;
      if (!inited) { const o = $('ind-ovl'); document.body.appendChild(o); o.addEventListener('click', e => { if (e.target.id === 'ind-ovl') cerrar(); }); }   // en el body: también se abre desde la pantalla inicial
      if (db) { subs.forEach(r => { try { db.ref(r).off(); } catch(e){} }); subs = []; }
      inited = true;
      const h = $('screen-indicadores').querySelector('.ind-header p');
      if (h) h.textContent = modo === 'master' ? 'Comunicado al equipo · por barco y viaje · solo Master' : 'Evaluación de desempeño (indicador 5)';
      initFirebase();
      if (window.VIAJES && !this._vj) { this._vj = 1; VIAJES.alCambiar(render); }
    }
    render();
  },
  salir(){ cerrar(); },
  barco(b){ st.barco = b; st.viaje = ''; render(); },
  viaje(k){ st.viaje = k; render(); },
  otroViaje: otroViaje, marcar: marcar, nuevoViaje: nuevoViaje, crearViaje: crearViaje, nvRut: nvRut, editarViaje: editarViaje, guardarEdicion: guardarEdicion, exportar: exportar, abrir(k){ st.abiertos[k] = !st.abiertos[k]; render(); },
  config: config, guardarCfg: guardarCfg, evaluador: evaluador, guardarEv: guardarEv, cerrar: cerrar,
  /* Plazo vigente del Reporte (lo usa MANT para sus colores y su tabla) */
  plazoMant(){ return cfg.mantenimientos.plazo; }
};
})();
