/* ════════════════════════════════════════════
   PANEL DE INDICADORES — scoped module (solo Master)
   Namespace: IND | Firebase: indicadores_cfg/<indicador> (plazo, meta)
   Reúne los indicadores de cumplimiento de los módulos del portal.
   1) Mantenimientos: % de trabajos registrados a tiempo (equipo completo).
════════════════════════════════════════════ */
var IND = (function () {

const CFG = 'indicadores_cfg';
const DEF = { mantenimientos: { plazo: 1, meta: 85 } };
const NOMBRE = { fatima:'María Fátima', gracia:'María de Gracia' };

let user = null, db = null, inited = false;
let cfg = JSON.parse(JSON.stringify(DEF)), mant = {}, cargMant = false, cargCfg = false, errMant = false;
let st = { buque:'', desde:'', hasta:'', verTarde:false };

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const z = n => String(n).padStart(2,'0');
const iso = d => d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate());
function fFecha(f){ if(!f) return '—'; const p=String(f).split('-'); return p.length===3 ? p[2]+'/'+p[1]+'/'+p[0] : f; }
function fHora(ts){ const d=new Date(ts); return z(d.getDate())+'/'+z(d.getMonth()+1)+'/'+d.getFullYear()+' '+z(d.getHours())+':'+z(d.getMinutes()); }
function toast(msg, err){
  document.querySelectorAll('.ind-toast').forEach(x=>x.remove());
  const t=document.createElement('div'); t.className='ind-toast'+(err?' err':''); t.textContent=msg;
  document.body.appendChild(t); setTimeout(()=>t.remove(), err?4000:2200);
}

/* Días entre la fecha del trabajo y su ingreso (hora del servidor). Igual que en MANT. */
function demora(r){
  if (!r || !r.cre || typeof r.cre.ts !== 'number' || r.imp || !r.fecha) return null;
  const f = new Date(r.fecha + 'T00:00:00'), i = new Date(r.cre.ts);
  return Math.round((new Date(i.getFullYear(), i.getMonth(), i.getDate()) - f) / 864e5);
}
function semaforo(pc, meta){ return pc === null ? '' : pc >= meta ? 'ok' : pc >= meta - 15 ? 'med' : 'mal'; }

function initFirebase(){
  try {
    db = firebase.database();
    db.ref(CFG).on('value', s => {
      const v = s.val() || {};
      cfg = { mantenimientos: Object.assign({}, DEF.mantenimientos, v.mantenimientos || {}) };
      cargCfg = true; render();
    }, () => { cargCfg = true; render(); });
    db.ref('mantenimientos_v1/trabajos').on('value', s => { mant = s.val() || {}; cargMant = true; errMant = false; render(); },
      () => { cargMant = true; errMant = true; render(); });
  } catch(e){ errMant = true; cargMant = cargCfg = true; render(); }
}

/* ── indicador: mantenimientos ── */
function calcMant(){
  const c = cfg.mantenimientos, out = { n:0, ok:0, sum:0, max:0, pp:{}, tarde:[], sinTs:0 };
  Object.keys(mant).forEach(id => {
    const r = mant[id]; if (!r) return;
    if (st.buque && r.buque !== st.buque) return;
    if (st.desde && (r.fecha||'') < st.desde) return;
    if (st.hasta && (r.fecha||'') > st.hasta) return;
    const d = demora(r); if (d === null) return;
    const aTiempo = d <= c.plazo, k = (r.cre && r.cre.u) || '—';
    out.n++; if (aTiempo) out.ok++; out.sum += Math.max(d,0); out.max = Math.max(out.max, d);
    const p = out.pp[k] = out.pp[k] || { n:0, ok:0, sum:0 }; p.n++; if (aTiempo) p.ok++; p.sum += Math.max(d,0);
    if (!aTiempo) out.tarde.push(Object.assign({ id:id, d:d }, r));
  });
  out.pc = out.n ? Math.round(out.ok / out.n * 100) : null;
  out.tarde.sort((a,b) => b.d - a.d);
  return out;
}
function tarjetaMant(){
  const c = cfg.mantenimientos;
  if (errMant) return '<div class="ind-card"><div class="ind-h"><h3>🔧 Registro de mantenimientos a tiempo</h3></div><div class="ind-empty">No se pudo leer Mantenimientos (sin permiso o sin conexión).</div></div>';
  const m = calcMant(), cls = semaforo(m.pc, c.meta);
  const personas = Object.keys(m.pp).sort((a,b)=>m.pp[b].n-m.pp[a].n);
  return '<div class="ind-card"><div class="ind-h"><h3>🔧 Registro de mantenimientos a tiempo</h3>'+
      '<button class="ind-btn" onclick="IND.config(\'mantenimientos\')">⚙️ Plazo y meta</button></div>'+
    '<div class="ind-def">Trabajos registrados en el portal hasta <b>'+c.plazo+' día'+(c.plazo===1?'':'s')+'</b> después de la fecha del trabajo · meta <b>'+c.meta+' %</b> · equipo completo. Los importados del Excel no cuentan.</div>'+
    (m.n ? '<div class="ind-big">'+
        '<div class="ind-pc '+cls+'">'+m.pc+' %</div>'+
        '<div class="ind-kv"><div><span>Registros</span><b>'+m.n+'</b></div><div><span>A tiempo</span><b>'+m.ok+'</b></div><div><span>Fuera de plazo</span><b>'+(m.n-m.ok)+'</b></div>'+
        '<div><span>Demora promedio</span><b>'+(Math.round(m.sum/m.n*10)/10).toLocaleString('es-EC')+' d</b></div><div><span>Demora máxima</span><b>'+m.max+' d</b></div></div>'+
        '<div class="ind-meta '+cls+'">'+(m.pc >= c.meta ? '✓ Cumple la meta' : '✕ No cumple la meta ('+(c.meta - m.pc)+' puntos abajo)')+'</div>'+
      '</div>'+
      '<div class="ind-sub">Detalle por persona</div>'+
      '<table class="ind-t"><tr><th>Persona</th><th class="r">Registros</th><th class="r">A tiempo</th><th class="r">Promedio</th></tr>'+
        personas.map(k => { const p=m.pp[k], pc=Math.round(p.ok/p.n*100); return '<tr><td>'+esc(k)+'</td><td class="r">'+p.n+'</td><td class="r"><span class="ind-chip '+semaforo(pc,c.meta)+'">'+pc+' %</span></td><td class="r">'+(Math.round(p.sum/p.n*10)/10).toLocaleString('es-EC')+' d</td></tr>'; }).join('')+
      '</table>'+
      (m.tarde.length ? '<div class="ind-sub ind-tog" onclick="IND.toggleTarde()">'+(st.verTarde?'▾':'▸')+' Registros fuera de plazo ('+m.tarde.length+')</div>'+
        (st.verTarde ? '<table class="ind-t"><tr><th>Trabajo</th><th>Buque · área</th><th>Registró</th><th class="r">Demora</th></tr>'+
          m.tarde.map(r => '<tr><td>'+fFecha(r.fecha)+' · '+esc(String(r.desc||'').split('\n')[0].slice(0,70))+'</td><td>'+esc(NOMBRE[r.buque]||'')+' · '+esc(r.area)+'</td><td>'+esc(r.cre.u)+'<br><small>'+fHora(r.cre.ts)+'</small></td><td class="r"><b>'+r.d+' d</b></td></tr>').join('')+'</table>' : '') : '')
    : '<div class="ind-empty">Todavía no hay trabajos registrados desde el portal en este período.</div>')+
  '</div>';
}

function render(){
  const root = $('screen-indicadores'); if (!root || !user) return;
  if (user.role !== 'master') { $('ind-list').innerHTML = '<div class="ind-card"><div class="ind-empty">Solo el Master ve este panel.</div></div>'; return; }
  if (!cargMant || !cargCfg) { $('ind-list').innerHTML = '<div class="ind-card"><div class="ind-empty">Cargando…</div></div>'; return; }
  $('ind-list').innerHTML = tarjetaMant() +
    '<div class="ind-card ind-prox"><div class="ind-h"><h3>Próximos indicadores</h3></div><div class="ind-def">Aquí se irán sumando los indicadores de los demás módulos (Gestor de Tareas, Checklist Operativo, Cuadro de Salida, Accesos), con el mismo período y filtros.</div></div>';
}

/* ── configuración (plazo y meta) ── */
function config(k){
  const c = cfg[k];
  $('ind-modal').innerHTML = '<h4>⚙️ Plazo y meta</h4>'+
    '<div class="ind-row"><label>Plazo para registrar (días después de la fecha del trabajo)</label><input id="ic-plazo" type="number" inputmode="numeric" min="0" max="60" value="'+c.plazo+'"><small>0 = el mismo día · 1 = hasta el día siguiente</small></div>'+
    '<div class="ind-row"><label>Meta del equipo (%)</label><input id="ic-meta" type="number" inputmode="numeric" min="1" max="100" value="'+c.meta+'"></div>'+
    '<div class="ind-err" id="ic-err"></div>'+
    '<div class="ind-mf"><button class="ind-btn" onclick="IND.cerrar()">Cancelar</button><button class="ind-btn pri" onclick="IND.guardarCfg(\''+k+'\')">Guardar</button></div>';
  $('ind-ovl').classList.add('show');
}
function guardarCfg(k){
  const p = parseInt($('ic-plazo').value, 10), m = parseInt($('ic-meta').value, 10);
  if (isNaN(p) || p < 0 || p > 60) { $('ic-err').textContent = 'El plazo debe estar entre 0 y 60 días.'; return; }
  if (isNaN(m) || m < 1 || m > 100) { $('ic-err').textContent = 'La meta debe estar entre 1 y 100 %.'; return; }
  db.ref(CFG + '/' + k).update({ plazo:p, meta:m, u:user.name, f:iso(new Date()) })
    .then(() => { cerrar(); toast('Plazo y meta guardados'); })
    .catch(() => toast('No se guardó: sin permiso o sin conexión', true));
}
function cerrar(){ $('ind-ovl').classList.remove('show'); }

function leerFiltros(){ st.buque = $('ind-buque').value; st.desde = $('ind-desde').value; st.hasta = $('ind-hasta').value; render(); }
function periodo(t){
  const h = new Date();
  if (t === 'mes') { $('ind-desde').value = iso(new Date(h.getFullYear(), h.getMonth(), 1)); $('ind-hasta').value = iso(h); }
  else if (t === '30') { $('ind-desde').value = iso(new Date(h.getTime() - 29*864e5)); $('ind-hasta').value = iso(h); }
  else if (t === 'anio') { $('ind-desde').value = h.getFullYear()+'-01-01'; $('ind-hasta').value = iso(h); }
  else { $('ind-desde').value = ''; $('ind-hasta').value = ''; }
  leerFiltros();
}

return {
  init(u){
    user = { name:u.name, key:u.key, role:u.role };
    if (!inited) {
      inited = true;
      $('ind-ovl').addEventListener('click', e => { if (e.target.id === 'ind-ovl') cerrar(); });
      if (!$('ind-desde').value) { const h = new Date(); $('ind-desde').value = iso(new Date(h.getFullYear(), h.getMonth(), 1)); $('ind-hasta').value = iso(h); }
      st.desde = $('ind-desde').value; st.hasta = $('ind-hasta').value;
      initFirebase();
    }
    render();
  },
  salir(){ cerrar(); },
  filtros: leerFiltros, periodo: periodo, config: config, guardarCfg: guardarCfg, cerrar: cerrar,
  toggleTarde(){ st.verTarde = !st.verTarde; render(); },
  /* Plazo vigente (lo usa MANT para sus colores y su tabla) */
  plazoMant(){ return cfg.mantenimientos.plazo; }
};
})();
