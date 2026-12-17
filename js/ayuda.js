/* ════════════════════════════════════════════
   AYUDA DEL PORTAL  (namespace AYU, CSS ayu-)
   Botón "?" fijo que abre un buscador de las guías internas
   (js/ayuda-guias.js, generado desde guias/asistente-portal.md).
   - Sin IA ni servidor: busca por palabras en las guías.
   - Solo muestra guías del rol con que se ve el portal (en "Ver como",
     el de la persona simulada). Lo demás recibe la RESPUESTA FIJA.
   - No da cifras ni datos: las preguntas de "cuánto / saldo / deuda"
     reciben la respuesta fija.
   - Historial de consultas en atuntro_ayuda/<YYYY-MM-DD>/<push>
     = {u, n, r, q, ok, g?, ts}. Solo el Master lo lee. "Ver como" no registra.
   - Consulta de trabajos hechos ("¿cuándo se cambió el último turbo?"):
     busca en mantenimientos_v1/trabajos (solo roles que ven Mantenimientos).
     Muestra fecha, buque, área, viaje y texto; nunca el costo.
════════════════════════════════════════════ */
var AYU = (function () {

const VISIBLE_PARA = ['operaciones','operaciones_master','admin','contabilidad','master'];  // quién ve el botón "?"
const FB = 'atuntro_ayuda';
const DIAS_GUARDA = 90;
const RESPUESTA_FIJA = 'Esa consulta está fuera de lo que puedo responder. Consulta con Administración.';
const MIN_PUNTOS = 3;

const FRECUENTES = {
  operaciones:        ['Agregar líneas', 'Registrar un trabajo', 'Marcar un punto del Checklist Operativo', 'Crear una tarea'],
  operaciones_master: ['Asignar responsables y fechas límite', 'Enviar el cuadro', 'Registrar un trabajo', 'Crear una tarea'],
  admin:              ['Aprobar o anular líneas', 'Hacer un contrato con un proveedor', 'Cargar las tareas de rutina de un viaje', 'Convocar una reunión'],
  contabilidad:       ['Crear una tarea', 'Convocar una reunión', 'Activar las notificaciones', 'Cambiar la contraseña'],
  master:             ['Aprobar o anular líneas', 'Asignar responsables y fechas límite', 'Cargar las tareas de rutina de un viaje', 'Convocar una reunión']
};

/* Palabras que no ayudan a buscar */
const VACIAS = new Set(('a al algo como con cual cuales de del donde el en es esa ese eso esta este esto ha hacer hago hay la las le lo los me mi mis no o para pero por puedo puede que quiero se si sin su sus te tengo tu un una uno unos y ya yo debo necesito saber hace forma manera favor ayuda ayudame porfa').split(' '));

/* Grupos de sinónimos: cualquier palabra del grupo cuenta como la primera */
const SINONIMOS = [
  ['borrar','eliminar','quitar','suprimir','sacar'],
  ['crear','agregar','anadir','nuevo','nueva','registrar','ingresar','cargar','subir','poner','meter'],
  ['ver','consultar','buscar','revisar','mirar','encontrar','filtrar'],
  ['contrasena','clave','password','acceso'],
  ['telefono','celular','movil','app','instalar'],
  ['notificacion','aviso','alerta','recordatorio'],
  ['barco','buque','embarcacion','nave'],
  ['cuadro','presupuesto'],
  ['mantenimiento','reparacion','trabajo','arreglo'],
  ['plano','red','pano','tramo'],
  ['boya','isn'],
  ['documento','certificado','permiso','vencimiento','pdf'],
  ['equipo','motor','horas','generador','winche','cable','lance'],
  ['checklist','punto','casilla','marcar'],
  ['proveedor','ruc'],
  ['subtotal','valor','monto','costo'],
  ['enviar','mandar'],
  ['aprobar','apruebo','aprueba','aprobacion'],
  ['devolver','devuelta','corregir','correccion'],
  ['reunion','convocar','junta'],
  ['tarea','pendiente','gestor'],
  ['estado','progreso','completo','completar','terminar'],
  ['responsable','asignar','persona'],
  ['viaje','zarpe','descarga'],
  ['rutina','rutinas'],
  ['entrar','login','ingreso','sesion']
];
/* Preguntas de datos (cifras) → siempre respuesta fija, salvo que pregunten "cómo" */
const DATOS = /\b(cuant[oa]s?|saldos?|deudas?|debemos|debe|deben|adeuda|cobrar|pagad[oa]s?|totales?|cifras?|ganancias?|utilidad|rentabilidad|sueldos?|salarios?)\b/;

/* ── Consulta de trabajos hechos (Mantenimientos) ── */
const MANT_ROLES = ['operaciones','operaciones_master','admin','master'];
const MANT_INTENCION = /\b(cuando|ultim[oa]s?|historial|veces|hecho|hizo|hicieron|realizad[oa]s?|realizo|cambiad[oa]s?|cambio|cambiaron|reparad[oa]s?|reparo|instalad[oa]s?|instalo)\b/;
/* Acciones: cada grupo cuenta como una sola ("cambio" encuentra "reemplazo"). */
const MANT_ACCION = [['cambi','reemplaz','sustitu','renov'],['repar','arregl','reconstru','rectific'],['instal','mont'],['limpi','lav'],['revis','inspecc','chequ','verific'],['overhaul'],['calibr','ajust','regul'],['pint'],['sold'],['desmont','retir'],['fabric'],['engras','lubric'],['fumig'],['certific']];
const MANT_VACIAS = new Set(('cuando ultimo ultima ultimos ultimas historial veces vez hecho hizo hicieron realizado realizada realizados realizadas realizo trabajo trabajos mantenimiento mantenimientos barco buque embarcacion fecha fechas ves ver dime decir sabes cuantas cuantos han ha fue fueron sido vio').split(' '));
const BUQUES = { fatima:'María Fátima', gracia:'María de Gracia' };
let MANT_CACHE = null, MANT_TS = 0;

function mantPregunta(q){
  const n = norm(q);
  if (/\b(como|donde)\b/.test(n)) return false;            // "¿cómo registro…?" es una guía
  return MANT_INTENCION.test(n) || /\b(se|ya) (cambi|repar|hiz|instal|limpi)/.test(n);
}
function mantCargar(){
  if (MANT_CACHE && Date.now() - MANT_TS < 120000) return Promise.resolve(MANT_CACHE);
  return db().ref('mantenimientos_v1/trabajos').once('value').then(s => {
    const out = [];
    const T = typeof MANT_TERM !== 'undefined' ? MANT_TERM.normalizar : (x => x);
    s.forEach(c => { const v = c.val(); if (v && v.desc) out.push({ buque: v.buque, area: v.area || '', fecha: v.fecha || '', viaje: v.viaje, desc: String(v.desc), pend: v.pend, a: norm(v.area).split(/\s+/).filter(Boolean), l: T(String(v.desc)).split(/\n|(?<=[.;])\s+/).map(x => norm(x).split(/\s+/).filter(Boolean)) }); });
    MANT_CACHE = out; MANT_TS = Date.now(); return out;
  });
}
/* Grupos de sinónimos de piezas (js/mant-terminos.js): cada palabra buscada
   acepta cualquier palabra de su grupo. */
let GRUPOS = null;
function alternativas(x){
  if (!GRUPOS) GRUPOS = (typeof MANT_TERM !== 'undefined' ? MANT_TERM.grupos() : []).map(g => g.map(w => w.replace(/[^a-z0-9 ]/g,' ').trim().split(/\s+/).join('')));
  // Palabra de un grupo: se aceptan solo las palabras del grupo (exactas o en plural), con "$" al final.
  const g = GRUPOS.find(g => g.some(w => w === x || raiz(w) === x || w + 's' === x || w + 'es' === x));
  return g ? g.map(w => w + '$') : [x];
}
function mantTerminos(q){
  if (typeof MANT_TERM !== 'undefined') q = MANT_TERM.normalizar(q);
  const n = norm(q).replace(/\bmaria\b/g,' ').replace(/\bde gracia\b/g,' gracia ');
  let buque = '';
  if (/\b(fatima|mf)\b/.test(n)) buque = 'fatima';
  if (/\b(gracia|mg)\b/.test(n)) buque = buque ? '' : 'gracia';
  const ws = n.split(/\s+/).filter(w => w && w.length > 2 && !VACIAS.has(w) && !MANT_VACIAS.has(w) && !/^(fatima|gracia|mf|mg|de)$/.test(w));
  const accion = [], cosa = [];
  ws.forEach(w => { const a = MANT_ACCION.find(g => g.some(x => w.indexOf(x) === 0)); if (a) { if (accion.indexOf(a) < 0) accion.push(a); } else cosa.push(raiz(w)); });
  return { buque: buque, accion: accion, cosa: Array.from(new Set(cosa)).map(alternativas) };
}
/* Todas las palabras buscadas deben estar en una misma línea del trabajo (o en su área). */
function mantCoincide(r, grupos){
  for (let i = 0; i < r.l.length; i++) if (lineaCoincide(r.a.concat(r.l[i]), grupos)) { r.hit = i; return true; }
  return false;
}
function lineaCoincide(w0, grupos){
  const ws = w0.concat(w0.slice(0, -1).map((w, i) => w + w0[i+1]));   // también palabras pegadas: "seal kit" = "sealkit"
  return grupos.every(alt => alt.some(x => {
    if (x.slice(-1) === '$') { const b = x.slice(0, -1); return ws.some(w => w === b || w === b + 's' || w === b + 'es'); }
    return ws.some(w => w.indexOf(x) === 0 || (x.length >= 5 && w.indexOf(x) >= 0));
  }));
}
function mantBuscar(lista, t){
  let rs = lista.filter(r => (!t.buque || r.buque === t.buque) && mantCoincide(r, t.cosa));
  let conAccion = rs.filter(r => t.accion.some(g => r.l[r.hit].some(w => g.some(x => w.indexOf(x) === 0))));
  const exacto = !t.accion.length || conAccion.length > 0;
  if (t.accion.length && conAccion.length) rs = conAccion;
  rs.sort((a,b) => String(b.fecha).localeCompare(String(a.fecha)));
  return { rs: rs, exacto: exacto };
}
function fFecha(f){ const p = String(f||'').split('-'); return p.length === 3 ? p[2]+'/'+p[1]+'/'+p[0] : 'Sin fecha'; }
function haceCuanto(f){
  if (!f) return '';
  const d = Math.floor((Date.now() - new Date(f + 'T00:00:00').getTime()) / 86400000);
  if (d < 0) return ''; if (d < 1) return 'hoy'; if (d < 31) return 'hace ' + d + ' día' + (d === 1 ? '' : 's');
  const m = Math.round(d / 30.4); if (m < 12) return 'hace ' + m + ' mes' + (m === 1 ? '' : 'es');
  const y = Math.floor(d / 365); const mm = Math.round((d - y*365) / 30.4);
  return 'hace ' + y + ' año' + (y === 1 ? '' : 's') + (mm ? ' y ' + mm + ' mes' + (mm === 1 ? '' : 'es') : '');
}
function mantItem(r){
  const v = (r.viaje !== undefined && r.viaje !== null && r.viaje !== '') ? ' · Viaje ' + esc(r.viaje) : '';
  const ls = (typeof MANT_TERM !== 'undefined' ? MANT_TERM.normalizar(r.desc) : r.desc).split(/\n|(?<=[.;])\s+/);
  let txt = ls[r.hit || 0] || r.desc;
  if (txt.length > 260) txt = txt.slice(0, 260) + '…';
  const mas = ls.length > 1 ? ' <span class="ayu-nota">(parte de un reporte con ' + ls.length + ' líneas)</span>' : '';
  return '<div class="ayu-trab"><div class="ayu-mod">' + esc(fFecha(r.fecha)) + ' · ' + esc(BUQUES[r.buque] || r.buque) + v + '</div>' +
    '<div class="ayu-tarea">' + esc(r.area) + '</div><div>' + esc(txt) + mas + '</div>' + (r.pend ? '<div class="ayu-pend">' + (r.pend === true ? 'Quedó pendiente para el próximo viaje' : 'Pendiente: ' + esc(r.pend)) + '</div>' : '') + '</div>';
}
function mantResponder(q){
  const t = mantTerminos(q);
  if (!t.cosa.length) { agregar('ayu-a', 'Dime qué trabajo o equipo buscas, por ejemplo <i>“cuándo se cambió el último turbo”</i> o <i>“limpieza del after cooler en María Fátima”</i>.'); registrar(q, false, 'mant-sin-termino'); return; }
  const d = agregar('ayu-a', '<span class="ayu-nota">Buscando en Mantenimientos…</span>');
  mantCargar().then(lista => {
    const b = mantBuscar(lista, t);
    if (!b.rs.length) {
      d.innerHTML = 'No encontré trabajos registrados en Mantenimientos con <b>' + esc(t.cosa.map(a => a[0]).join(' ')) + '</b>' + (t.buque ? ' en ' + esc(BUQUES[t.buque]) : '') + '. Prueba con otra palabra (por ejemplo la pieza o el área) o revisa el módulo.' + botonMant();
      registrar(q, false, 'mant-sin-resultados'); return;
    }
    const porBuque = {}; b.rs.forEach(r => { if (!porBuque[r.buque]) porBuque[r.buque] = r; });
    const ult = Object.keys(porBuque).map(k => porBuque[k]).sort((a,c) => String(c.fecha).localeCompare(String(a.fecha)));
    let h = '<div class="ayu-mod">Mantenimientos</div><div class="ayu-tit">' + (b.exacto ? 'Último registro' : 'No encontré ese trabajo exacto; lo más cercano') + '</div>' +
      ult.map(r => '<div class="ayu-nota"><b>' + esc(BUQUES[r.buque] || r.buque) + ':</b> ' + esc(fFecha(r.fecha)) + (haceCuanto(r.fecha) ? ' (' + esc(haceCuanto(r.fecha)) + ')' : '') + '</div>').join('') +
      b.rs.slice(0, 5).map(mantItem).join('');
    h += '<div class="ayu-mas">' + b.rs.length + ' registro' + (b.rs.length === 1 ? '' : 's') + ' en total' + (b.rs.length > 5 ? ' · se muestran los 5 más recientes' : '') + '.</div>' + botonMant();
    d.innerHTML = h;
    registrar(q, true, 'Mantenimientos: ' + b.rs.length + ' resultado' + (b.rs.length === 1 ? '' : 's'));
  }).catch(() => { d.innerHTML = 'No pude leer Mantenimientos (sin permiso o sin conexión).'; registrar(q, false, 'mant-error'); });
  const body = $('ayu-body'); if (body) body.scrollTop = body.scrollHeight;
}
function botonMant(){ return typeof openMantenimientos === 'function' ? '<div><button type="button" class="ayu-chip" onclick="AYU.cerrar();openMantenimientos()">Abrir Mantenimientos</button></div>' : ''; }

let me = null, rolVista = '', esMasterReal = false, verComo = false, listo = false;
let idx = [];

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const db = () => firebase.database();
const z = n => String(n).padStart(2,'0');
const isoDe = d => d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate());

function norm(s){
  return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')
    .replace(/<[^>]+>/g,' ').replace(/[^a-z0-9ñ ]+/g,' ').replace(/ñ/g,'n');
}
const SUFIJOS = ['aciones','acion','amientos','amiento','ando','iendo','ados','adas','idos','idas','ado','ada','ido','ida','ar','er','ir','as','es','os','an','en','o','a','e','s'];
function raiz(w){
  for (let i = 0; i < SUFIJOS.length; i++) {
    const x = SUFIJOS[i];
    if (w.length - x.length >= 3 && w.endsWith(x)) return w.slice(0, -x.length);
  }
  return w;
}
const CANON = {};
SINONIMOS.forEach(g => { const c = raiz(g[0]); g.forEach(w => { CANON[raiz(w)] = c; }); });
function tokens(s){
  return norm(s).split(/\s+/).filter(w => w && w.length > 1 && !VACIAS.has(w)).map(w => { const r = raiz(w); return CANON[r] || r; });
}

function construirIndice(){
  idx = (window.AYUDA_GUIAS || []).map(g => ({
    g: g,
    t: new Set(tokens(g.t)),
    m: new Set(tokens(g.m)),
    p: new Set(tokens(g.p.join(' ')))
  }));
}
function puntuar(qt, e){
  let pts = 0, enTitulo = 0;
  qt.forEach(w => {
    if (e.t.has(w)) { pts += 3; enTitulo++; }
    else if (e.m.has(w)) pts += 2;
    else if (e.p.has(w)) pts += 1;
  });
  return { pts: pts, enTitulo: enTitulo };
}
function buscar(q){
  const n = norm(q);
  if (DATOS.test(n) && !/\b(como|donde)\b/.test(n)) return { fuera: true, motivo: 'datos' };
  const qt = Array.from(new Set(tokens(q)));
  if (!qt.length) return { fuera: true, motivo: 'vacia' };
  const todas = idx.map(e => Object.assign({ e: e }, puntuar(qt, e)))
    .filter(x => x.pts >= MIN_PUNTOS && x.enTitulo > 0)
    .sort((a,b) => b.pts - a.pts || b.enTitulo - a.enTitulo);
  const res = todas.filter(x => x.e.g.r.indexOf(rolVista) >= 0);
  if (!res.length) return { fuera: true, motivo: todas.length ? 'otro-rol' : 'sin-guia' };
  // Si lo que mejor responde es algo que este rol no hace, no se muestra lo suyo a medias.
  if (todas[0].pts > res[0].pts) return { fuera: true, motivo: 'otro-rol' };
  const corte = Math.max(MIN_PUNTOS, res[0].pts / 2);
  return { fuera: false, top: res[0].e.g, otras: res.slice(1, 3).filter(x => x.pts >= corte).map(x => x.e.g) };
}

/* ── UI ── */
function montar(){
  if ($('ayu-fab')) return;
  const b = document.createElement('button');
  b.id = 'ayu-fab'; b.className = 'ayu-fab'; b.type = 'button';
  b.setAttribute('aria-label', 'Ayuda del portal'); b.title = 'Ayuda: ¿cómo hago…?';
  b.textContent = '?'; b.onclick = abrir;
  document.body.appendChild(b);
  const p = document.createElement('div');
  p.id = 'ayu-panel'; p.className = 'ayu-panel'; p.setAttribute('role','dialog'); p.setAttribute('aria-label','Ayuda del portal');
  p.innerHTML =
    '<div class="ayu-head"><div class="ayu-q">?</div><div class="ayu-ht"><b>Ayuda del portal</b><span id="ayu-sub"></span></div>' +
    '<button class="ayu-hb" id="ayu-hist-btn" type="button" onclick="AYU.historial()" title="Historial de consultas (solo Master)">🕘</button>' +
    '<button class="ayu-hb" type="button" onclick="AYU.cerrar()" aria-label="Cerrar">×</button></div>' +
    '<div class="ayu-body" id="ayu-body"></div>' +
    '<form class="ayu-form" id="ayu-form" onsubmit="AYU.enviar(event)"><input id="ayu-in" type="text" autocomplete="off" maxlength="200" placeholder="Escribe qué necesitas hacer" enterkeyhint="send"><button type="submit" aria-label="Buscar">➤</button></form>';
  document.body.appendChild(p);
}
function rolNombre(r){ return ({operaciones:'Operaciones', operaciones_master:'Jefe de Operaciones', admin:'Administración', contabilidad:'Contabilidad', master:'Master'})[r] || r; }
function bienvenida(){
  const body = $('ayu-body'); if (!body) return;
  const frec = (FRECUENTES[rolVista] || []).filter(t => idx.some(e => e.g.t === t && e.g.r.indexOf(rolVista) >= 0));
  body.innerHTML = '<div class="ayu-msg ayu-a">Escribe qué necesitas hacer, por ejemplo <i>“cómo marco no aplica”</i> o <i>“crear una tarea”</i>. Te muestro los pasos.' + (MANT_ROLES.indexOf(rolVista) >= 0 ? ' También puedes preguntar por trabajos hechos en los barcos, por ejemplo <i>“cuándo se cambió el último turbo”</i>.' : '') + '</div>' +
    (frec.length ? '<div class="ayu-chips">' + frec.map(t => '<button type="button" class="ayu-chip" onclick="AYU.preguntar(this.textContent)">' + esc(t) + '</button>').join('') + '</div>' : '');
}
function abrir(){
  const p = $('ayu-panel'); if (!p) return;
  $('ayu-sub').textContent = 'Lo que puede hacer ' + rolNombre(rolVista) + (verComo ? ' · Ver como' : '');
  $('ayu-hist-btn').style.display = (esMasterReal && !verComo) ? '' : 'none';
  if (!$('ayu-body').innerHTML) bienvenida();
  p.classList.add('on'); $('ayu-fab').classList.add('off');
  setTimeout(() => { try { $('ayu-in').focus(); } catch(e){} }, 50);
}
function cerrar(){ const p = $('ayu-panel'); if (p) p.classList.remove('on'); const f = $('ayu-fab'); if (f) f.classList.remove('off'); }

function guiaHTML(g){
  const tag = g.o ? 'ol' : 'ul';
  return '<div class="ayu-mod">' + esc(g.m) + '</div><div class="ayu-tit">' + esc(g.t) + '</div>' +
    '<' + tag + ' class="ayu-pasos">' + g.p.map(x => '<li>' + x + '</li>').join('') + '</' + tag + '>';
}
function agregar(cls, html){
  const body = $('ayu-body'); if (!body) return;
  if (body.querySelector('.ayu-hist')) bienvenida();
  const d = document.createElement('div'); d.className = 'ayu-msg ' + cls; d.innerHTML = html;
  body.appendChild(d); body.scrollTop = body.scrollHeight;
  return d;
}
function preguntar(q){
  q = String(q || '').trim(); if (!q) return;
  agregar('ayu-u', esc(q));
  if (MANT_ROLES.indexOf(rolVista) >= 0 && MANT_ROLES.indexOf(me && me.role) >= 0 && mantPregunta(q)) { mantResponder(q); return; }
  const r = buscar(q);
  if (r.fuera) {
    agregar('ayu-x', esc(RESPUESTA_FIJA));
  } else {
    let h = guiaHTML(r.top);
    if (r.otras.length) h += '<div class="ayu-mas">También puede servirte:</div>' +
      r.otras.map(g => '<button type="button" class="ayu-chip" data-t="' + esc(g.t) + '" onclick="AYU.verGuia(this.dataset.t)">' + esc(g.t) + '</button>').join('');
    agregar('ayu-a', h);
  }
  registrar(q, !r.fuera, r.fuera ? r.motivo : r.top.t);
}
function verGuia(t){
  const g = (window.AYUDA_GUIAS || []).find(x => x.t === t && x.r.indexOf(rolVista) >= 0);
  if (g) agregar('ayu-a', guiaHTML(g));
}
function enviar(ev){
  if (ev) ev.preventDefault();
  const i = $('ayu-in'); const q = i.value; i.value = '';
  preguntar(q);
}

/* ── Historial ── */
function registrar(q, ok, g){
  if (!me || verComo) return;
  const reg = { u: me.id, n: me.name, r: me.role, q: String(q).slice(0, 200), ok: !!ok, ts: firebase.database.ServerValue.TIMESTAMP };
  if (g) reg.g = String(g).slice(0, 120);
  try { db().ref(FB + '/' + isoDe(new Date())).push(reg).catch(function(){}); } catch(e){}
}
function historial(){
  if (!esMasterReal || verComo) return;
  const body = $('ayu-body'); if (!body) return;
  body.innerHTML = '<div class="ayu-hist"><div class="ayu-tit">Consultas de los últimos 30 días</div><p class="ayu-nota">Cargando…</p></div>';
  const d = new Date(); d.setDate(d.getDate() - 30);
  db().ref(FB).orderByKey().startAt(isoDe(d)).once('value').then(function(s){
    const regs = [];
    s.forEach(function(dia){ dia.forEach(function(c){ const v = c.val(); if (v && v.q) regs.push(v); }); });
    regs.sort((a,b) => (b.ts||0) - (a.ts||0));
    const sin = regs.filter(r => !r.ok);
    const fila = r => '<tr class="' + (r.ok ? '' : 'ayu-no') + '"><td>' + esc(new Date(r.ts).toLocaleString('es-EC',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})) + '</td><td>' + esc(r.n) + '</td><td>' + esc(r.q) + '</td><td>' + (r.ok ? esc(r.g || '') : '<b>Sin respuesta</b>') + '</td></tr>';
    body.innerHTML = '<div class="ayu-hist"><div class="ayu-tit">Consultas de los últimos 30 días</div>' +
      '<p class="ayu-nota">' + regs.length + ' consultas · <b>' + sin.length + ' sin respuesta</b> (pistas de guías que faltan).</p>' +
      (regs.length ? '<table class="ayu-tab"><tr><th>Fecha</th><th>Persona</th><th>Pregunta</th><th>Guía mostrada</th></tr>' + regs.slice(0, 300).map(fila).join('') + '</table>' : '<p class="ayu-nota">Todavía no hay consultas.</p>') +
      '<button type="button" class="ayu-chip" onclick="AYU.volver()">← Volver a la ayuda</button></div>';
    limpiarViejos();
  }).catch(function(){
    body.innerHTML = '<div class="ayu-hist"><p class="ayu-nota">No se pudo leer el historial (sin permiso o sin conexión).</p><button type="button" class="ayu-chip" onclick="AYU.volver()">← Volver a la ayuda</button></div>';
  });
}
function limpiarViejos(){
  const d = new Date(); d.setDate(d.getDate() - DIAS_GUARDA);
  const corte = isoDe(d);
  db().ref(FB).orderByKey().endAt(corte).once('value').then(function(s){
    const upd = {}; s.forEach(function(c){ if (c.key < corte) upd[c.key] = null; });
    if (Object.keys(upd).length) db().ref(FB).update(upd).catch(function(){});
  }).catch(function(){});
}

/* Llamado desde portal.js al terminar el inicio de sesión. */
function ocultar(){
  cerrar(); me = null;
  const f = $('ayu-fab'); if (f) f.style.display = 'none';
  const b = $('ayu-body'); if (b) b.innerHTML = '';
}
function iniciar(realId){
  try {
    const real = AUTH.users[realId]; if (!real) return;
    const sess = JSON.parse(sessionStorage.getItem('atuntro_session') || 'null');
    const vista = (sess && AUTH.users[sess.id]) || real;
    verComo = !!sessionStorage.getItem('atuntro_view_as');
    esMasterReal = real.role === 'master';
    me = { id: realId, name: real.name, role: real.role };
    rolVista = vista.role;
    if (VISIBLE_PARA.indexOf(real.role) < 0) { ocultar(); return; }
    if (!listo) { construirIndice(); montar(); listo = true; }
    $('ayu-fab').style.display = '';
    const body = $('ayu-body'); if (body) body.innerHTML = '';
  } catch(e) {}
}

document.addEventListener('keydown', function(e){ if (e.key === 'Escape') cerrar(); });

return { iniciar: iniciar, ocultar: ocultar, cerrar: cerrar, enviar: enviar, preguntar: preguntar, verGuia: verGuia, historial: historial, volver: bienvenida, _buscar: q => buscar(q), _mant: (lista, q) => mantBuscar(lista, mantTerminos(q)), _mantPregunta: q => mantPregunta(q), _norm: norm, _rol: r => { rolVista = r; if(!idx.length) construirIndice(); } };
})();
