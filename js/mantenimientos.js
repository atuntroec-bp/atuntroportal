/* ════════════════════════════════════════════
   MANTENIMIENTOS — scoped module
   Namespace: MANT | Firebase: mantenimientos_v1/trabajos/<id>
   Registro de trabajos de mantenimiento por buque, viaje y área
   (reemplaza el Excel REGISTROS_MANTENIMIENTOS de cada barco).
   Acceso: solo Administración y Master (ver reglas de Firebase).
   Importa el Excel de reportes (una hoja por área) sin duplicar.
════════════════════════════════════════════ */
var MANT = (function () {

const FB = 'mantenimientos_v1';
const ROLES_EDIT = ['operaciones','operaciones_master','admin','master'];
const P = { ver: r => ROLES_EDIT.includes(r), editar: r => ROLES_EDIT.includes(r), importar: r => ['admin','master'].includes(r), ingreso: r => r === 'master' };
const AREAS = ['Motor principal','Generador 1','Generador 2','Motor hidráulico','Hidráulica','Eléctrico','Electrónica','Refrigeración','Gambuzas','Aire acondicionado','Bombas','Panga','Speed boats','Cubierta','Red de pesca','Soldadura','Tornería','Carpintería','Pintura','Gasfitería','Aislamientos','Baterías','Seguridad','Buceo','Alineación','Control de plagas','Trabajos extra'];
/* Hojas del Excel de reportes → área */
const HOJAS = { 'mot. pral':'Motor principal','gener. -1':'Generador 1','gener-2':'Generador 2','motor. hidr.':'Motor hidráulico','panga':'Panga','trabaj. hidr':'Hidráulica','cubierta':'Cubierta','trabaj. elec':'Eléctrico','red pesca':'Red de pesca','soldadura':'Soldadura','torneria':'Tornería','electronica':'Electrónica','trab. frio':'Refrigeración','bombas':'Bombas','trabajos extra':'Trabajos extra',
  /* libro acumulado de María Fátima */
  'mot. ppal.':'Motor principal','gen-1 eb':'Generador 1 (estribor)','gen-2 bb':'Generador 2 (babor)','mot. hidraulico':'Motor hidráulico','trab. hidraulicos':'Hidráulica',
  'trab. de aislamientos':'Aislamientos','trab. soldadura':'Soldadura','sistema de ac':'Aire acondicionado','control de plagas':'Control de plagas',
  'sistema de seguridad':'Seguridad','buceo':'Buceo','trab. torneria':'Tornería','trab. sistema de frio':'Refrigeración','trab. electronicos':'Electrónica',
  'trab. gambuza':'Gambuzas','trab. electricos':'Eléctrico','baterias':'Baterías','speed boats':'Speed boats','trab. pintura':'Pintura','red pesca':'Red de pesca',
  'carpinteria':'Carpintería','gasfiteria':'Gasfitería' };
const NOMBRE = { fatima:'María Fátima', gracia:'María de Gracia' };
const GEN_MF = { 'Generador 1':'Generador 1 (estribor)', 'Generador 2':'Generador 2 (babor)' };
function areasDe(buque){ return buque === 'fatima' ? AREAS.map(a => GEN_MF[a] || a) : AREAS; }
function ordenArea(a){ const i = AREAS.indexOf(a); if (i >= 0) return i; for (const k in GEN_MF) if (GEN_MF[k] === a) return AREAS.indexOf(k); return 99; }

let user = null, db = null, fbReady = false, inited = false, cargado = false, pendingRender = false;
let PLAZO = 1;   // días para registrar a tiempo; lo fija el Master en el Panel de Indicadores (indicadores_cfg/mantenimientos/plazo)
let DATA = {};           // id → trabajo
let st = { buque:'gracia', vista:'viaje', abiertos:{}, edit:null, imp:null };

/* ── helpers ── */
const role = () => user ? user.role : '';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/\s/g,'').replace(',', '.')); return isNaN(n) ? 0 : n; };
const usd = n => n ? '$' + n.toLocaleString('es-EC',{minimumFractionDigits:2,maximumFractionDigits:2}) : '—';
const nid = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
function hoyISO(){ const d=new Date(), z=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()); }
function ahora(){ const d=new Date(), z=n=>String(n).padStart(2,'0'); return hoyISO()+' '+z(d.getHours())+':'+z(d.getMinutes()); }
function fFecha(f){ if(!f) return 'Sin fecha'; const p=String(f).split('-'); return p.length===3 ? p[2]+'/'+p[1]+'/'+p[0] : f; }
function firma(){ return { u:user.name, k:user.key, f:ahora() }; }
function firmaIngreso(){ return { u:user.name, k:user.key, f:ahora(), ts:firebase.database.ServerValue.TIMESTAMP }; }
/* Días entre la fecha del trabajo y su ingreso al portal (hora del servidor). */
/* Borrar: dentro de 24 h desde el ingreso, quien puede editar; después, solo Admin y Master (igual que la regla de Firebase). */
const VENTANA_BORRAR = 24 * 3600 * 1000;
function puedeBorrar(r){
  if (P.importar(role())) return true;
  if (!P.editar(role()) || !r.cre || typeof r.cre.ts !== 'number') return false;
  return Date.now() - r.cre.ts < VENTANA_BORRAR;
}
function demora(r){
  if (!r.cre || typeof r.cre.ts !== 'number' || r.imp || !r.fecha) return null;
  const f = new Date(r.fecha + 'T00:00:00'), i = new Date(r.cre.ts);
  const di = new Date(i.getFullYear(), i.getMonth(), i.getDate());
  return Math.round((di - f) / 864e5);
}
function fHora(ts){ const d=new Date(ts), z=n=>String(n).padStart(2,'0'); return z(d.getDate())+'/'+z(d.getMonth()+1)+'/'+d.getFullYear()+' '+z(d.getHours())+':'+z(d.getMinutes()); }
function lista(){ return Object.keys(DATA).map(id => Object.assign({ id:id }, DATA[id])); }
function delBuque(){ return lista().filter(r => r.buque === st.buque); }
function vv(r){ return (r.viaje === '' || r.viaje == null) ? '' : String(r.viaje); }
function huella(r){ return [r.buque, r.area, r.fecha||'', String(r.desc||'').replace(/\s+/g,' ').trim().toLowerCase()].join('|'); }

function setSync(cls, label){
  const d=$('mant-syncDot'); if(d) d.className='sync-dot '+cls;
  const l=$('mant-syncLbl'); if(l) l.textContent=label;
}
function toast(msg, err){
  document.querySelectorAll('.mant-toast').forEach(x=>x.remove());
  const t=document.createElement('div'); t.className='mant-toast'+(err?' err':''); t.textContent=msg;
  document.body.appendChild(t); setTimeout(()=>t.remove(), err?4000:2200);
}
function modalAbierto(){ const o=$('mant-ovl'); return !!o && o.classList.contains('show'); }
function hasFocusInside(){
  const a=document.activeElement; if(!a || ['INPUT','TEXTAREA','SELECT'].indexOf(a.tagName)<0) return false;
  const box=$('screen-mantenimientos'); return !!(box && box.contains(a));
}
function fallo(e){
  const permiso = e && /permission/i.test(String(e.code||e.message||''));
  toast(permiso ? 'No se guardó: no tienes permiso para este cambio' : 'No se guardó: sin conexión', true);
  setSync('local', permiso ? 'Sin permiso' : 'Sin conexión');
}
function escribir(upd){
  if (!fbReady) { toast('Sin conexión con la base', true); return Promise.resolve(false); }
  setSync('saving','Guardando…');
  return db.ref(FB).update(upd).then(()=>{ setSync('ok','Sincronizado'); return true; }).catch(e=>{ fallo(e); return false; });
}

/* ── Firebase ── */
function initFirebase(){
  try {
    db = firebase.database(); fbReady = true;
    setSync('saving','Conectando…');
    if (P.ingreso(role())) db.ref('indicadores_cfg/mantenimientos/plazo').on('value', s => { const v = s.val(); PLAZO = typeof v === 'number' ? v : 1; if (cargado && !modalAbierto() && !hasFocusInside()) render(); }, () => {});
    db.ref(FB + '/trabajos').on('value', function(snap){
      DATA = snap.val() || {}; cargado = true;
      if (P.importar(role())) {
        const upd = {};
        Object.keys(DATA).forEach(id => { const r = DATA[id]; if (r && r.buque === 'fatima' && GEN_MF[r.area]) upd['trabajos/'+id+'/area'] = GEN_MF[r.area]; });
        if (Object.keys(upd).length) db.ref(FB).update(upd).catch(()=>{});
      }
      setSync('ok','Sincronizado');
      if (modalAbierto() || hasFocusInside()) pendingRender = true; else render();
    }, function(){ cargado = true; setSync('local','Sin acceso'); render(); });
  } catch(e){ fbReady = false; setSync('local','Sin conexión'); render(); }
}

/* ── filtros ── */
function filtrados(){
  const q = ($('mant-fq').value||'').trim().toLowerCase(), v = $('mant-fv').value, a = $('mant-fa').value, y = $('mant-fy').value, p = $('mant-fp').checked;
  return delBuque().filter(r => {
    if (v === 'sin' ? vv(r) !== '' : (v && vv(r) !== v)) return false;
    if (a && r.area !== a) return false;
    if (y && String(r.fecha||'').slice(0,4) !== y) return false;
    if (p && !r.pend) return false;
    if (q && ((r.desc||'') + ' ' + (r.tec||'') + ' ' + r.area).toLowerCase().indexOf(q) === -1) return false;
    return true;
  }).sort((x, z) => String(z.fecha||'').localeCompare(String(x.fecha||'')));
}
function llenarFiltros(){
  const rs = delBuque(), keep = { v:$('mant-fv').value, a:$('mant-fa').value, y:$('mant-fy').value };
  const vs = {}, as = {}, ys = {}; let sinV = 0;
  rs.forEach(r => { if (vv(r) !== '') vs[vv(r)] = 1; else sinV++; as[r.area] = 1; if (r.fecha) ys[String(r.fecha).slice(0,4)] = 1; });
  $('mant-fv').innerHTML = '<option value="">Todos</option>' + Object.keys(vs).sort((a,b)=>b-a).map(v=>'<option value="'+esc(v)+'">Viaje '+esc(v)+'</option>').join('') + (sinV ? '<option value="sin">Sin viaje ('+sinV+')</option>' : '');
  $('mant-fa').innerHTML = '<option value="">Todas</option>' + areasDe(st.buque).filter(a=>as[a]).concat(Object.keys(as).filter(a=>areasDe(st.buque).indexOf(a)<0)).map(a=>'<option value="'+esc(a)+'">'+esc(a)+'</option>').join('');
  $('mant-fy').innerHTML = '<option value="">Todos</option>' + Object.keys(ys).sort().reverse().map(y=>'<option value="'+y+'">'+y+'</option>').join('');
  ['fv','fa','fy'].forEach((k,i) => { const el=$('mant-'+k); el.value = [keep.v,keep.a,keep.y][i]; if (el.selectedIndex < 0) el.value = ''; });
}
function resaltar(t){
  const q = ($('mant-fq').value||'').trim(); const h = esc(t);
  if (!q) return h;
  return h.replace(new RegExp('(' + esc(q).replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + ')','ig'), '<mark>$1</mark>');
}

/* ── render ── */
function ingresoHTML(r){
  if (!P.ingreso(role()) || !r.cre) return '';
  if (r.imp) return '<div class="mant-ing">📥 Importado del Excel'+(r.cre.u ? ' por '+esc(r.cre.u) : '')+'</div>';
  const d = demora(r), cls = d === null ? '' : d <= PLAZO ? 'ok' : d <= PLAZO + 2 ? 'med' : 'mal';
  return '<div class="mant-ing '+cls+'">📝 Ingresado '+(typeof r.cre.ts === 'number' ? fHora(r.cre.ts) : esc(r.cre.f||''))+' por '+esc(r.cre.u||'—')+
    (d === null ? '' : ' · <b>'+(d <= 0 ? 'el mismo día' : d === 1 ? '1 día después' : d+' días después')+'</b>')+
    (r.mod ? ' · editado '+esc(r.mod.f)+' por '+esc(r.mod.u) : '')+'</div>';
}
const fijo = b => (window.VIAJES && VIAJES.actual(b)) || '';   // viaje actual del barco: lo define el Master en el Panel de Indicadores
function casillaViaje(r){
  if (vv(r) !== '' || role() !== 'master') return '';
  return '<label class="mant-vin">Viaje <input type="number" inputmode="numeric" min="1" placeholder="N.°" onkeydown="if(event.key===\'Enter\')this.blur()" onchange="MANT.setViaje(\''+r.id+'\',this.value)"></label>';
}
function item(r, conArea){
  return '<div class="mant-item"><div class="mant-fecha">'+fFecha(r.fecha)+casillaViaje(r)+'</div><div class="mant-body">'+
    '<div class="mant-tags">'+(conArea ? '<span class="mant-area">'+esc(r.area)+'</span>' : '<span class="mant-area">'+(vv(r)!=='' ? 'Viaje '+esc(vv(r)) : 'Sin viaje')+'</span>')+(r.pend?'<span class="mant-pend">Pendiente</span>':'')+'</div>'+
    '<div class="mant-desc">'+resaltar(r.desc)+'</div>'+
    ((r.tec||num(r.costo)) ? '<div class="mant-meta">'+(r.tec?'<span>👷 '+esc(r.tec)+'</span>':'')+(num(r.costo)?'<span>💲 '+usd(num(r.costo))+'</span>':'')+'</div>' : '')+
    ingresoHTML(r)+
    '</div>'+(P.editar(role()) ? '<div class="mant-acts"><button class="mant-btn" onclick="MANT.editar(\''+r.id+'\')">Editar</button>'+(puedeBorrar(r) ? '<button class="mant-btn del" onclick="MANT.borrar(\''+r.id+'\')">Borrar</button>' : '')+'</div>' : '')+'</div>';
}
function porFecha(rs){
  const g = {}, orden = [];
  rs.forEach(r => { const f = r.fecha || ''; if (!g[f]) { g[f] = []; orden.push(f); } g[f].push(r); });
  orden.sort((a,b)=> !a ? 1 : !b ? -1 : b.localeCompare(a));
  return orden.map(f => {
    const L = g[f], ed = P.editar(role());
    return '<div class="mant-fh"><span class="t">📅 '+fFecha(f)+' · '+L.length+' trabajo'+(L.length===1?'':'s')+'</span>'+
      (ed && role() === 'master' && L.length > 1 ? '<span class="mant-fha"><input type="number" inputmode="numeric" min="1" placeholder="Viaje" id="mant-vf-'+esc(f||'x')+'" onkeydown="if(event.key===\'Enter\')MANT.setViajeFecha(\''+esc(f)+'\')"><button class="mant-btn" onclick="MANT.setViajeFecha(\''+esc(f)+'\')">Asignar a los '+L.length+'</button></span>' : '')+
      '</div>'+L.map(r=>item(r, true)).join('');
  }).join('');
}
function grupo(key, titulo, rs, conArea){
  const costo = rs.reduce((s,r)=>s+num(r.costo),0), abierto = st.abiertos[key] === true;   // cerrados por defecto: se abren tocando el encabezado
  return '<div class="mant-card"><div class="mant-card-h" onclick="MANT.toggle(\''+esc(key)+'\')"><h3>'+(abierto?'▾ ':'▸ ')+esc(titulo)+'</h3><span class="meta">'+rs.length+' trabajo'+(rs.length===1?'':'s')+(costo?' · '+usd(costo):'')+'</span></div>'+
    (abierto ? (key === 'v-' ? porFecha(rs) : rs.map(r=>item(r, conArea)).join('')) : '')+'</div>';
}
function guardarViajes(ids, val){
  const n = parseInt(String(val||'').trim(), 10);
  if (!ids.length || !P.editar(role())) return;
  if (isNaN(n) || n < 1) { toast('Escribe un número de viaje válido', true); return; }
  const upd = {}, f = firma();
  ids.forEach(id => { if (DATA[id]) { upd['trabajos/'+id+'/viaje'] = n; upd['trabajos/'+id+'/mod'] = f; } });
  escribir(upd).then(ok => { if (ok) toast(ids.length === 1 ? 'Trabajo asignado al viaje '+n : ids.length+' trabajos asignados al viaje '+n); });
}
function barras(titulo, m){
  const ks = Object.keys(m).sort((a,b)=>m[b].n-m[a].n), mx = Math.max.apply(null, ks.map(k=>m[k].n).concat([1]));
  return '<div class="mant-card"><div class="mant-card-h" style="cursor:default"><h3>'+titulo+'</h3></div><div style="padding:8px 0">'+
    ks.map(k=>'<div class="mant-barrow"><span class="nm" title="'+esc(k)+'">'+esc(k)+'</span><span class="tr"><i style="width:'+(m[k].n/mx*100)+'%"></i></span><b>'+m[k].n+(m[k].c?' · '+usd(m[k].c):'')+'</b></div>').join('')+'</div></div>';
}
/* Puntualidad del registro por persona (solo Master). A tiempo = hasta PLAZO días después del trabajo. */
function puntualidad(rs){
  if (!P.ingreso(role())) return '';
  const pp = {};
  rs.forEach(r => { const d = demora(r); if (d === null) return; const k = (r.cre && r.cre.u) || '—';
    const o = pp[k] = pp[k] || { n:0, ok:0, sum:0, max:0 }; o.n++; if (d <= PLAZO) o.ok++; o.sum += Math.max(d,0); o.max = Math.max(o.max, d); });
  const ks = Object.keys(pp).sort((a,b)=>pp[b].n-pp[a].n);
  const body = ks.length
    ? '<table class="mant-pt"><tr><th>Persona</th><th class="r">Registros</th><th class="r">A tiempo</th><th class="r">Promedio</th><th class="r">Máximo</th></tr>'+
      ks.map(k => { const o=pp[k], pc=Math.round(o.ok/o.n*100); return '<tr><td>'+esc(k)+'</td><td class="r">'+o.n+'</td><td class="r"><span class="mant-pc '+(pc>=85?'ok':pc>=60?'med':'mal')+'">'+pc+' %</span></td><td class="r">'+(Math.round(o.sum/o.n*10)/10).toLocaleString('es-EC')+' d</td><td class="r">'+o.max+' d</td></tr>'; }).join('')+'</table>'
    : '<div class="mant-empty">Todavía no hay trabajos registrados desde el portal en lo filtrado. Los importados del Excel no cuentan.</div>';
  return '<div class="mant-card"><div class="mant-card-h" style="cursor:default"><h3>🔒 Puntualidad del registro</h3><span class="meta">Solo Master · a tiempo = hasta '+PLAZO+' día'+(PLAZO===1?'':'s')+' después del trabajo (se cambia en el Panel de Indicadores)</span></div>'+body+'</div>';
}
function resumen(rs){
  const pa={}, pv={}, pt={};
  const sum = (m,k,r) => { (m[k]=m[k]||{n:0,c:0}).n++; m[k].c += num(r.costo); };
  rs.forEach(r => { sum(pa, r.area, r); sum(pv, vv(r)!=='' ? 'Viaje '+vv(r) : 'Sin viaje', r); if (r.tec) sum(pt, r.tec, r); });
  return puntualidad(rs)+'<div class="mant-res">'+barras('Trabajos por área', pa)+barras('Trabajos por viaje', pv)+'</div>'+
    (Object.keys(pt).length ? barras('Por técnico o proveedor', pt) : '<div class="mant-card"><div class="mant-empty">Cuando registren técnico o proveedor, aquí verás cuántos trabajos y cuánto costo lleva cada uno.</div></div>');
}
function render(){
  const root = $('screen-mantenimientos'); if (!root || !user) return;
  document.querySelectorAll('.mant-vtab').forEach(b => b.classList.toggle('active', b.dataset.b === st.buque));
  { const b=$('mant-nuevo'); if (b) b.hidden = !P.editar(role()); }
  { const b=$('mant-imp'); if (b) b.hidden = !P.importar(role()); }
  $('mant-sub').textContent = NOMBRE[st.buque];
  ['viaje','area','res'].forEach(v => $('mant-v-'+v).classList.toggle('active', st.vista === v));
  const L = $('mant-list');
  if (!cargado) { $('mant-kpis').innerHTML=''; L.innerHTML = '<div class="mant-card"><div class="mant-empty">Cargando…</div></div>'; return; }
  llenarFiltros();
  const rs = filtrados(), todos = delBuque();
  const costo = rs.reduce((s,r)=>s+num(r.costo),0);
  const vs = todos.filter(r=>vv(r)!=='').map(r=>+r.viaje), ult = vs.length ? Math.max.apply(null, vs) : null;
  const pend = todos.filter(r=>r.pend).length;
  $('mant-kpis').innerHTML =
    '<div class="mant-kpi"><div class="l">Trabajos</div><div class="v">'+rs.length+'</div><div class="s">de '+todos.length+' registrados</div></div>'+
    '<div class="mant-kpi"><div class="l">Último viaje</div><div class="v">'+(ult||'—')+'</div><div class="s">'+(ult ? todos.filter(r=>+r.viaje===ult).length+' trabajos' : 'sin registros')+'</div></div>'+
    '<div class="mant-kpi" style="border-left-color:#E65100;cursor:pointer" onclick="MANT.soloPend()"><div class="l">Pendientes</div><div class="v">'+pend+'</div><div class="s">para próximos viajes</div></div>'+
    '<div class="mant-kpi" style="border-left-color:#2E7D32"><div class="l">Costo</div><div class="v">'+usd(costo)+'</div><div class="s">de lo filtrado</div></div>';
  if (!todos.length) { L.innerHTML = '<div class="mant-card"><div class="mant-empty">Aún no hay trabajos registrados para '+NOMBRE[st.buque]+'. Usa “+ Nuevo trabajo” o “Importar Excel”.</div></div>'; return; }
  if (!rs.length) { L.innerHTML = '<div class="mant-card"><div class="mant-empty">Ningún trabajo coincide con los filtros.</div></div>'; return; }
  if (st.vista === 'res') { L.innerHTML = resumen(rs); return; }
  const g = {}, orden = [];
  rs.forEach(r => { const k = st.vista === 'viaje' ? (vv(r)!=='' ? 'v'+vv(r) : 'v-') : 'a'+r.area; if (!g[k]) { g[k]=[]; orden.push(k); } g[k].push(r); });
  if (st.vista === 'viaje') orden.sort((a,b)=> a==='v-' ? 1 : b==='v-' ? -1 : b.slice(1)-a.slice(1));
  else orden.sort((a,b)=> ordenArea(a.slice(1)) - ordenArea(b.slice(1)));
  L.innerHTML = orden.map(k => grupo(k, st.vista==='viaje' ? (k==='v-' ? 'Sin viaje asignado' : 'Viaje '+k.slice(1)) : k.slice(1), g[k], st.vista==='viaje')).join('');
}

/* ── modal ── */
function openM(html){ $('mant-modal').innerHTML = html; $('mant-ovl').classList.add('show'); }
function closeM(){ $('mant-ovl').classList.remove('show'); st.imp = null; if (pendingRender) { pendingRender = false; render(); } }
function formTrabajo(r){
  st.edit = r ? r.id : null;
  const tecs = {}; lista().forEach(x => { if (x.tec) tecs[x.tec] = 1; });
  const vs = delBuque().filter(x=>vv(x)!=='').map(x=>+x.viaje);
  const area = r ? r.area : ($('mant-fa').value || areasDe(st.buque)[0]);
  openM('<h4>'+(r?'Editar trabajo':'Nuevo trabajo')+'</h4>'+
    '<div class="mant-2"><div class="mant-row"><label>Buque</label><select id="mm-buque"><option value="fatima">María Fátima</option><option value="gracia">María de Gracia</option></select></div>'+
    '<div class="mant-row"><label>Área</label><select id="mm-area"></select></div></div>'+
    '<div class="mant-2"><div class="mant-row"><label>Fecha</label><input id="mm-fecha" type="date"></div>'+
    '<div class="mant-row"><label>Viaje</label><input id="mm-viaje" type="number" inputmode="numeric" placeholder="Ej.: 53"></div></div>'+
    '<div class="mant-row"><label>Trabajo realizado</label><textarea id="mm-desc" placeholder="Qué se hizo, en qué equipo y con qué repuestos"></textarea></div>'+
    '<div class="mant-2"><div class="mant-row"><label>Técnico o proveedor</label><input id="mm-tec" list="mm-tecs" placeholder="Ej.: Ecuaturbo"><datalist id="mm-tecs">'+Object.keys(tecs).sort().map(t=>'<option value="'+esc(t)+'">').join('')+'</datalist></div>'+
    '<div class="mant-row"><label>Costo (US$)</label><input id="mm-costo" type="text" inputmode="decimal" placeholder="0,00"></div></div>'+
    '<label class="mant-chk" style="margin-bottom:10px"><input type="checkbox" id="mm-pend"> Quedó pendiente para el próximo viaje</label>'+
    '<div class="mant-err" id="mm-err"></div>'+
    '<div class="mant-mf"><button class="mant-btn" onclick="MANT.cerrar()">Cancelar</button><button class="mant-btn pri" onclick="MANT.guardar()">Guardar</button></div>');
  $('mm-buque').value = r ? r.buque : st.buque;
  const llenarAreas = sel => {
    const L = areasDe($('mm-buque').value), a = GEN_MF[sel] && $('mm-buque').value === 'fatima' ? GEN_MF[sel] : sel;
    $('mm-area').innerHTML = L.concat(L.indexOf(a) < 0 && a ? [a] : []).map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
    $('mm-area').value = a;
  };
  llenarAreas(area);
  $('mm-buque').onchange = () => { const cur = $('mm-area').value; let base = cur; for (const k in GEN_MF) if (GEN_MF[k] === cur) base = k; llenarAreas($('mm-buque').value === 'fatima' ? base : base); };
  $('mm-fecha').value = r ? (r.fecha||'') : hoyISO();
  const esM = role() === 'master';
  const ponViaje = () => { if (!r) $('mm-viaje').value = fijo($('mm-buque').value) || (esM && vs.length ? Math.max.apply(null, vs) : ''); };
  $('mm-viaje').value = r ? vv(r) : ''; ponViaje();
  if (!esM) { $('mm-viaje').readOnly = true; $('mm-viaje').title = 'Lo define el Master en el Panel de Indicadores'; $('mm-viaje').placeholder = 'Sin definir'; }
  const bo = $('mm-buque').onchange; $('mm-buque').onchange = () => { bo(); ponViaje(); };
  $('mm-desc').value = r ? (r.desc||'') : ''; $('mm-tec').value = r ? (r.tec||'') : ''; $('mm-costo').value = r ? (r.costo||'') : '';
  $('mm-pend').checked = r ? !!r.pend : false;
  setTimeout(()=>{ const d=$('mm-desc'); if (d) d.focus(); }, 50);
}
function guardar(){
  const d = $('mm-desc').value.trim(), c = $('mm-costo').value.trim();
  if (!d) { $('mm-err').textContent = 'Escribe qué trabajo se hizo.'; return; }
  if (!$('mm-fecha').value) { $('mm-err').textContent = 'Pon la fecha del trabajo.'; return; }
  if (c && !/^\s*\d+([.,]\d+)?\s*$/.test(c)) { $('mm-err').textContent = 'El costo debe ser un número (ej.: 150,50).'; return; }
  const rec = { buque:$('mm-buque').value, area:$('mm-area').value, fecha:$('mm-fecha').value, viaje:$('mm-viaje').value ? +$('mm-viaje').value : '',
    desc:(typeof MANT_TERM !== 'undefined' ? MANT_TERM.normalizar(d) : d), tec:$('mm-tec').value.trim(), costo:c, pend:$('mm-pend').checked };
  const id = st.edit || nid(), prev = DATA[id] || {};
  if (role() !== 'master') rec.viaje = st.edit ? (prev.viaje == null ? '' : prev.viaje) : (fijo(rec.buque) ? +fijo(rec.buque) : '');
  rec.cre = prev.cre || firmaIngreso(); if (st.edit) rec.mod = firma(); if (prev.imp) rec.imp = true;
  const upd = {}; upd['trabajos/'+id] = rec;
  st.buque = rec.buque;
  escribir(upd).then(ok => { if (ok) { closeM(); toast(st.edit ? 'Trabajo actualizado' : 'Trabajo guardado'); } });
}

/* ── exportar ── */
function exportar(){
  if (typeof XLSX === 'undefined') { toast('No se pudo cargar la librería de Excel', true); return; }
  const rs = filtrados();
  const A = [['Buque','Fecha','Viaje','Área','Trabajo realizado','Técnico o proveedor','Costo','Pendiente']].concat(
    rs.map(r => [NOMBRE[r.buque], r.fecha||'', vv(r), r.area, r.desc||'', r.tec||'', num(r.costo)||'', r.pend?'Sí':'']));
  const ws = XLSX.utils.aoa_to_sheet(A); ws['!cols'] = [{wch:16},{wch:11},{wch:7},{wch:16},{wch:80},{wch:22},{wch:10},{wch:10}];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Mantenimientos');
  XLSX.writeFile(wb, 'Mantenimientos_'+NOMBRE[st.buque].replace(/ /g,'_')+'_'+hoyISO()+'.xlsx');
}

/* ── importar Excel de reportes (una hoja por área) ── */
const RV = /^\s*VI?A?JE\s*#?\s*(\d+)\s*$/i;
function limpiar(s){ return String(s).replace(/ /g,' ').replace(/^\s*[·•\-]\s*/,'').replace(/\s+/g,' ').trim(); }
function isoDe(d){ const z=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()); }
/* Formato tabla (el mismo que exporta este módulo): Buque, Fecha, Viaje, Área, Trabajo realizado, … */
function leerTabla(rows, buque){
  const h = (rows[0] || []).map(x => String(x||'').trim().toLowerCase());
  const col = n => h.indexOf(n);
  const cB = col('buque'), cF = col('fecha'), cV = col('viaje'), cA = col('área') >= 0 ? col('área') : col('area'),
        cD = col('trabajo realizado'), cT = col('técnico o proveedor'), cC = col('costo'), cP = col('pendiente');
  const out = [];
  rows.slice(1).forEach(r => {
    r = r || []; const d = r[cD] == null ? '' : String(r[cD]).replace(/\r/g,'').trim();
    if (!d) return;
    const nb = cB >= 0 ? String(r[cB]||'').toLowerCase() : '';
    const f = r[cF] instanceof Date ? isoDe(r[cF]) : String(r[cF]||'').trim().slice(0,10);
    const v = cV >= 0 && r[cV] !== null && String(r[cV]).trim() !== '' ? parseInt(r[cV], 10) : '';
    out.push({ buque: /f[aá]tima/.test(nb) ? 'fatima' : /gracia/.test(nb) ? 'gracia' : buque,
      area: String(r[cA]||'Trabajos extra').trim(), fecha: /^\d{4}-\d{2}-\d{2}$/.test(f) ? f : '', viaje: isNaN(v) ? '' : v,
      desc: (typeof MANT_TERM !== 'undefined' ? MANT_TERM.normalizar(d) : d), tec: cT >= 0 ? String(r[cT]||'').trim() : '', costo: cC >= 0 && r[cC] != null ? String(r[cC]).trim() : '',
      pend: cP >= 0 && /^s[ií]/i.test(String(r[cP]||'')) });
  });
  return out;
}
function leerLibro(wb, buque){
  const out = [];
  const primera = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header:1, raw:true, defval:null });
  if ((primera[0] || []).some(x => String(x||'').trim().toLowerCase() === 'trabajo realizado')) return leerTabla(primera, buque);
  wb.SheetNames.forEach(nombre => {
    const ws = wb.Sheets[nombre];
    const rows = XLSX.utils.sheet_to_json(ws, { header:1, raw:true, defval:null });
    let start = -1, colV = 2, horas = false;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || [];
      if (String(r[0]||'').trim().toUpperCase() === 'FECHA') {
        start = i + 1;
        r.forEach((x, j) => { if (j >= 1 && typeof x === 'string' && /VIAJE|MAREA|HORAS/i.test(x)) { colV = j; horas = /HORAS/i.test(x); } });
        break;
      }
    }
    const area = HOJAS[nombre.trim().toLowerCase()] || (start >= 0 ? nombre.trim() : null);
    const blocks = []; let cur = null;
    const nuevo = f => { cur = { area:area, fecha:f||'', viaje:'', lineas:[] }; blocks.push(cur); return cur; };
    // hojas sin encabezado FECHA (p. ej. "Trabajos extra"): desde la primera fila
    for (let i = (start >= 0 ? start : 0); i < rows.length; i++) {
      const r = rows[i] || []; const a = r[0], b = r[1], v = r[colV];
      if (a instanceof Date) nuevo(isoDe(a));
      else if (typeof a === 'string' && a.trim()) { const m = a.match(RV); if (m) { nuevo(); cur.viaje = +m[1]; } else if (!cur) nuevo(); }
      if (b != null && String(b).trim()) {
        if (!cur) nuevo();
        const t = limpiar(b), m = t.match(RV);
        if (m) cur.viaje = +m[1];
        else if (t) {
          const L = cur.lineas, prev = L[L.length-1];
          if (prev && !/[.:;)]$/.test(prev) && (/^[a-záéíóúñ]/.test(t) || /^[\d(]/.test(t))) L[L.length-1] = prev + ' ' + t; else L.push(t);
        }
      }
      if (cur && v != null && String(v).trim() !== '' && !horas) { const n = parseInt(String(v).trim(), 10); if (!isNaN(n)) cur.viaje = n; }
    }
    if (!area) return;
    blocks.forEach(x => { if (x.lineas.length) out.push({ buque:buque, area:x.area, fecha:x.fecha, viaje:x.viaje, desc:(typeof MANT_TERM !== 'undefined' ? MANT_TERM.normalizar(x.lineas.join('\n')) : x.lineas.join('\n')), tec:'', costo:'', pend:false }); });
  });
  // misma fecha = mismo viaje: completa los que no lo traen
  const mp = {};
  out.forEach(r => { if (r.fecha && r.viaje !== '') (mp[r.fecha] = mp[r.fecha] || {})[r.viaje] = 1; });
  out.forEach(r => { if (r.fecha && r.viaje === '' && mp[r.fecha] && Object.keys(mp[r.fecha]).length === 1) r.viaje = +Object.keys(mp[r.fecha])[0]; });
  return out;
}
function importar(){
  if (!P.importar(role())) return;
  if (typeof XLSX === 'undefined') { toast('No se pudo cargar la librería de Excel', true); return; }
  openM('<h4>Importar Excel de mantenimientos</h4>'+
    '<p class="mant-note">Usa el formato del reporte del barco: una hoja por área, con columnas FECHA, descripción y VIAJE. Los trabajos que ya estén registrados no se duplican.</p>'+
    '<div class="mant-row"><label>Buque del archivo</label><select id="mi-buque"><option value="gracia">María de Gracia</option><option value="fatima">María Fátima</option></select></div>'+
    '<div class="mant-row"><label>Archivo Excel</label><input id="mi-file" type="file" accept=".xlsx,.xls" onchange="MANT.leerArchivo()"></div>'+
    '<div id="mi-res" class="mant-note"></div><div class="mant-err" id="mi-err"></div>'+
    '<div class="mant-mf"><button class="mant-btn" onclick="MANT.cerrar()">Cancelar</button><button class="mant-btn pri" id="mi-ok" disabled onclick="MANT.confirmarImport()">Importar</button></div>');
  $('mi-buque').value = st.buque;
  $('mi-buque').onchange = () => { if ($('mi-file').files[0]) leerArchivo(); };
}
function leerArchivo(){
  const f = $('mi-file').files[0]; if (!f) return;
  $('mi-err').textContent = ''; $('mi-res').textContent = 'Leyendo…'; $('mi-ok').disabled = true;
  const rd = new FileReader();
  rd.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type:'array', cellDates:true });
      const buque = $('mi-buque').value, recs = leerLibro(wb, buque);
      const ya = {}; lista().forEach(r => { ya[huella(r)] = 1; });
      const nuevos = recs.filter(r => !ya[huella(r)]);
      st.imp = nuevos;
      const areas = {}; nuevos.forEach(r => { areas[r.area] = (areas[r.area]||0) + 1; });
      $('mi-res').innerHTML = recs.length
        ? '<b>'+nuevos.length+'</b> trabajos nuevos para '+Object.keys(recs.reduce((m,r)=>(m[NOMBRE[r.buque]]=1,m),{})).join(' y ')+(recs.length-nuevos.length ? ' · '+(recs.length-nuevos.length)+' ya estaban registrados' : '')+
          (nuevos.length ? '<br>'+Object.keys(areas).map(a=>esc(a)+': '+areas[a]).join(' · ') : '')
        : 'No se encontraron trabajos en este archivo.';
      $('mi-ok').disabled = !nuevos.length;
    } catch(err) { console.error(err); $('mi-res').textContent = ''; $('mi-err').textContent = 'No se pudo leer el archivo. Revisa que sea el Excel de mantenimientos.'; }
  };
  rd.readAsArrayBuffer(f);
}
function confirmarImport(){
  const L = st.imp || []; if (!L.length) return;
  const upd = {}, f = firma();
  L.forEach((r, i) => { upd['trabajos/'+nid()+i] = Object.assign({}, r, { cre:Object.assign({}, f, { ts:firebase.database.ServerValue.TIMESTAMP }), imp:true }); });
  const buque = L[0].buque;
  $('mi-ok').disabled = true;
  escribir(upd).then(ok => { if (ok) { st.buque = buque; closeM(); toast(L.length+' trabajos importados'); render(); } else $('mi-ok').disabled = false; });
}

const api = {
  init(u){
    user = { name:u.name, key:u.key, role:u.role };
    if (!inited) {
      inited = true;
      $('mant-ovl').addEventListener('click', e => { if (e.target.id === 'mant-ovl') closeM(); });
      $('screen-mantenimientos').addEventListener('focusout', () => setTimeout(() => {
        if (pendingRender && !modalAbierto() && !hasFocusInside()) { pendingRender = false; render(); }
      }, 0));
      initFirebase();
    }
    render();
  },
  salir(){ closeM(); },
  render: render,
  buque(b){ st.buque = b; st.abiertos = {}; render(); },
  vista(v){ st.vista = v; st.abiertos = {}; render(); },
  toggle(k){ st.abiertos[k] = !st.abiertos[k]; render(); },
  limpiar(){ $('mant-fq').value=''; $('mant-fv').value=''; $('mant-fa').value=''; $('mant-fy').value=''; $('mant-fp').checked=false; render(); },
  soloPend(){ $('mant-fp').checked = true; render(); },
  setViaje(id, v){ if (role() === 'master') guardarViajes([id], v); },
  setViajeFecha(f){
    if (role() !== 'master') return;
    const el = document.getElementById('mant-vf-'+(f||'x'));
    const ids = delBuque().filter(r => vv(r) === '' && (r.fecha||'') === f).map(r => r.id);
    guardarViajes(ids, el ? el.value : '');
  },
  nuevo(){ if (P.editar(role())) formTrabajo(null); },
  editar(id){ if (P.editar(role()) && DATA[id]) formTrabajo(Object.assign({ id:id }, DATA[id])); },
  borrar(id){
    const r = DATA[id]; if (!r || !P.editar(role())) return;
    if (!puedeBorrar(r)) { toast('Pasadas 24 horas del registro, solo Admin o Master pueden borrarlo', true); return; }
    if (!confirm('¿Borrar este trabajo de '+r.area+' ('+fFecha(r.fecha)+')? No se puede deshacer.')) return;
    const upd = {}; upd['trabajos/'+id] = null; escribir(upd).then(ok => { if (ok) toast('Trabajo borrado'); });
  },
  guardar: guardar, cerrar: closeM, exportar: exportar,
  importar: importar, leerArchivo: leerArchivo, confirmarImport: confirmarImport,
  _leerLibro: leerLibro
};
return api;
})();
