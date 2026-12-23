/* ════════════════════════════════════════════
   SIMULADOR DE VIAJE (simplificado, dic 2026; conserva el formato del anterior)
   Namespace SIMULADOR · CSS siv- · pantalla #screen-simulador (Admin y Master)
   Captura por especie + costo + rol → ganancia, toneladas mínimas y 3 escenarios; aparte: caja para salir,
   regresar o seguir, y lo simulado contra lo real (Tucán y las toneladas del Centro de mando).
   Firebase: atuntro_simulador/simple/<fatima|gracia>/v/<campo> = número (se guarda campo por campo)
             y /g/<viaje> = {v, u, ts}: simulación guardada para comparar cuando el viaje cierre.
   Los datos del simulador anterior siguen en atuntro_simulador/{mariafatima,mariadegracia} y ya no se usan.
════════════════════════════════════════════ */
var SIMULADOR = (function(){

const BARCOS = { fatima:{ n:'María Fátima', cap:180 }, gracia:{ n:'María de Gracia', cap:215 } };
const RUTA = 'atuntro_simulador/simple/';
// t: 'tm' toneladas · 'd' dólares · 'n' días
const CAMPOS = {
  yt: { l:'Yellowfin', u:'TM', t:'tm' }, yp: { l:'Yellowfin: precio', u:'$/TM', t:'d' },
  st: { l:'Skipjack', u:'TM', t:'tm' },  sp: { l:'Skipjack: precio', u:'$/TM', t:'d' },
  ct: { l:'Comercio', u:'TM', t:'tm' },  cp: { l:'Comercio: precio', u:'$/TM', t:'d' },
  kt: { u:'TM', t:'tm' }, kx: { u:'$', t:'d' },   // escenario conservador: toneladas y precio
  pm: { u:'$/TM', t:'d' }, te: { u:'TM', t:'tm' },   // equilibrio: precio del mercado y toneladas a consultar
  costo:{ l:'Costo de salida', u:'$', t:'d', a:'Todo lo que se gasta para salir, sin el rol.' },
  rol:  { l:'Rol de la tripulación', u:'$ por TM', t:'d', a:'Rol total de un viaje anterior ÷ sus toneladas.' },
  caja: { l:'Dinero disponible', u:'$', t:'d' },
  cred: { l:'Costo que se paga después', u:'$', t:'d', a:'Lo que los proveedores dan a crédito.' },
  ant:  { l:'Anticipo a la tripulación', u:'$', t:'d' },
  hoy:  { l:'Toneladas a bordo hoy', u:'TM', t:'tm' },
  mas:  { l:'Toneladas más que esperan', u:'TM', t:'tm' },
  dias: { l:'Días más en el mar', u:'días', t:'n' },
  gdia: { l:'Gasto por cada día más', u:'$ por día', t:'d', a:'Combustible, víveres y hielo de un día.' }
};
const ESP = [['yt','yp','Yellow Fin','#2E75B6'],['st','sp','Skipjack','#1D9E75'],['ct','cp','Comercio','#D85A30']];
const TABS = [['eq','Equilibrio'],['proy','Proyección'],['esc','Escenarios'],['caja','Caja'],['real','vs. Real']];
let b = 'fatima', V = {}, G = {}, cont = null, viajes = null, selG = null, pisar = null, nv = '', ref = null, cb = null, tab = 'eq', limpiar = false, tLimpiar = null;

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const miles = (n, d) => { const p = Math.abs(n).toFixed(d || 0).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] ? ',' + p[1] : ''); };
const usd = n => (Math.round(n) < 0 ? '−' : '') + '$' + miles(Math.round(n));
const tmf = n => miles(n, 1).replace(/,0$/, '') + ' TM';
const tiene = k => typeof V[k] === 'number';


// Acepta 1.234,56 · 1,234.56 · 1234.56. En toneladas un punto solo es decimal (164.621 TM); en dólares, 2.180 es dos mil ciento ochenta.
function leer(txt, t){
  let s = String(txt).replace(/[^\d.,]/g, ''); if (!/\d/.test(s)) return null;
  const p = s.lastIndexOf('.'), c = s.lastIndexOf(',');
  if (p >= 0 && c >= 0) s = p > c ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (p >= 0 || c >= 0) {
    const sep = p >= 0 ? '.' : ',', x = s.split(sep);
    s = x.length > 2 || (t !== 'tm' && x[1].length === 3 && x[0] !== '0' && x[0] !== '') ? x.join('') : x.join('.');
  }
  const n = parseFloat(s); return isFinite(n) ? n : null;
}
const mostrar = (n, t) => typeof n !== 'number' ? '' : miles(n, t === 'tm' ? 3 : 2).replace(/,?0+$/, m => m[0] === ',' ? '' : m).replace(/(,\d*?)0+$/, '$1');

/* ── cálculos ── */
function captura(v){   // toneladas y precio promedio según la mezcla de especies
  let tm = 0, ing = 0; ESP.forEach(e => { tm += v[e[0]]||0; ing += (v[e[0]]||0)*(v[e[1]]||0); });
  return { tm:tm, px:tm ? ing/tm : 0 };
}
const falta = () => {
  const f = ESP.filter(e => V[e[0]] > 0 && !(V[e[1]] > 0)).map(e => 'precio de '+e[2].toLowerCase());
  if (!(captura(V).tm > 0)) f.unshift('toneladas de al menos una especie');
  ['costo','rol'].forEach(k => { if (!tiene(k)) f.push(CAMPOS[k].l.toLowerCase()); });
  return f;
};
function caso(tm, px, v){ v = v || V; return { tm:tm, px:px, ing:tm*px, rol:tm*v.rol, gan:tm*(px-v.rol)-v.costo }; }
function viaje(){
  if (falta().length) return null;
  const c = captura(V), cap = BARCOS[b].cap, m = c.px-V.rol, o = caso(c.tm, c.px);
  o.m = m; o.cap = cap; o.min = m > 0 ? V.costo/m : Infinity;
  return o;
}

// Sugerencia mientras Ricky no escriba la suya: precio = promedio de Proyección; toneladas = Proyección o barco lleno; conservador = 65% del barco al precio actual
function sugerido(k){
  const c = captura(V), cap = BARCOS[b].cap;
  if (k === 'pm') return c.px ? Math.round(c.px) : undefined;
  if (k === 'te') return c.tm || cap;
  if (k === 'kt') return Math.round(cap*.65);
  if (k === 'kx') return valor('pm');
}
const valor = k => tiene(k) ? V[k] : sugerido(k);

/* ── pantalla ── */
const inp = (k, etq, cls) => '<input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" id="siv-'+k+'" data-k="'+k+'" class="'+(cls||'')+'"'+(etq ? ' aria-label="'+esc(etq)+'"' : '')+' value="'+esc(mostrar(valor(k), CAMPOS[k].t))+'" placeholder="0">';
function campo(k){ const c = CAMPOS[k]; return '<div class="field"><label for="siv-'+k+'">'+c.l+' ('+c.u+')</label>'+inp(k)+(c.a ? '<div class="hint">'+c.a+'</div>' : '')+'</div>'; }
const mando = (k, l, u, a, z, p) => '<div><label for="siv-e-'+k+'">'+l+'</label><div class="siv-mi">'+inp(k).replace('id="siv-'+k+'"', 'id="siv-e-'+k+'"')+'<em>'+u+'</em></div><input type="range" data-r="'+k+'" min="'+a+'" max="'+z+'" step="'+p+'" aria-label="'+l+'"></div>';
const titulo = (t, x) => '<div class="card-title">'+t+(x ? ' '+x : '')+'</div>';
function render(){
  const r = $('siv-root'); if (!r) return;
  document.querySelectorAll('#screen-simulador .vtab-sim').forEach(x => x.classList.toggle('active', x.dataset.b === b));
  $('siv-tag').textContent = BARCOS[b].n+' · '+BARCOS[b].cap+' TM';
  const sec = (id, h) => '<div class="siv-sec'+(tab === id ? ' on' : '')+'" id="siv-t-'+id+'">'+h+'</div>';
  r.innerHTML = '<div class="nav">'+TABS.map(t => '<button type="button" class="ntab'+(t[0] === tab ? ' active' : '')+'" data-siv="tab" data-t="'+t[0]+'">'+t[1]+'</button>').join('')+'</div>'+
    sec('proy', '<div class="grid-2"><div>'+
      '<div class="card">'+titulo('Captura estimada por especie', '<span class="pill" id="siv-pill"></span>')+'<table class="esp-table"><thead><tr><th>Especie</th><th class="right">TM</th><th class="right">Precio $/TM</th><th class="right">Subtotal</th></tr></thead><tbody>'+
        ESP.map(e => '<tr><td class="esp-name" style="color:'+e[3]+'"><i style="background:'+e[3]+'"></i>'+e[2]+'</td><td>'+inp(e[0], 'Toneladas de '+e[2])+'</td><td>'+inp(e[1], 'Precio de '+e[2])+'</td><td class="esp-tot" id="siv-s-'+e[0]+'"></td></tr>').join('')+'</tbody></table><div class="siv-tot" id="siv-mez"></div></div>'+
      '<div class="card" id="siv-carga"></div>'+
      '<div class="card">'+titulo('Costos del viaje')+campo('costo')+campo('rol')+'<button type="button" class="siv-lim" data-siv="limpiar">'+(limpiar ? '¿Borrar los datos de '+BARCOS[b].n+'? Toca otra vez' : 'Empezar de cero')+'</button></div>'+
      '</div><div id="siv-res" aria-live="polite"></div></div>'+
      '<div class="card">'+titulo('Ganancia según las toneladas')+'<div id="siv-graf" class="siv-g"></div></div>')+
    sec('eq', '<div class="brkevn"><div class="brkevn-title">Punto de equilibrio</div><div class="siv-m3">'+mando('pm', 'Precio actual', '$/TM', 500, 4000, 10)+mando('costo', 'Costo de salida', '$', 0, 400000, 1000)+mando('rol', 'Tripulación', '$/TM', 0, 600, 1)+'</div><div class="siv-hero" id="siv-eq" aria-live="polite"></div></div>'+
      '<div class="grid-2"><div class="card">'+titulo('Cómo sale')+'<div id="siv-eqf"></div></div><div class="card">'+titulo('¿Y con las toneladas que pescó?')+'<div class="siv-te">'+mando('te', 'Toneladas pescadas', 'TM', 1, BARCOS[b].cap, 1)+'</div><div id="siv-eqm"></div></div></div>'+
      '<div class="card">'+titulo('Costo por tonelada según la captura')+'<div class="siv-ley"><span><i style="background:#2E75B6"></i>Lo que cuesta cada tonelada</span><span><i style="background:#D85A30"></i>Precio del mercado</span></div><div id="siv-eqg" class="siv-g"></div></div>'+
      '<div class="card">'+titulo('Tabla por toneladas', '<span class="pill" id="siv-eqp"></span>')+'<div class="siv-tw" id="siv-eqt"></div></div>')+
    sec('esc', '<div class="card">'+titulo('Comparación de escenarios')+'<p class="siv-tx"><b>Lo esperado</b> es que el barco venga lleno, con '+BARCOS[b].cap+' TM. En <b>Conservador</b> pones tú las toneladas y el precio. <b>Punto de equilibrio</b> es donde no gana ni pierde.</p><div class="siv-tw"><table class="siv-et"><thead><tr><th></th><th>Punto de equilibrio</th><th>Conservador</th><th>Lo esperado</th></tr></thead><tbody>'+
        '<tr><th>Toneladas</th><td id="siv-x-min"></td><td>'+inp('kt', 'Toneladas del escenario conservador')+'</td><td>'+tmf(BARCOS[b].cap)+'<small> lleno</small></td></tr><tr><th>Precio por TM</th><td class="siv-x-pm"></td><td>'+inp('kx', 'Precio del escenario conservador')+'</td><td class="siv-x-pm"></td></tr></tbody><tbody id="siv-escn"></tbody></table></div><div id="siv-escf"></div></div>')+
    sec('caja', '<div class="grid-2"><div class="card">'+titulo('¿Alcanza el dinero para salir?')+['caja','cred','ant'].map(campo).join('')+'<div id="siv-r-caja"></div></div>'+
      '<div class="card">'+titulo('¿Conviene regresar ya o seguir pescando?')+['hoy','dias','mas','gdia'].map(campo).join('')+'<div id="siv-r-seguir"></div></div></div>')+
    sec('real', '<div class="card">'+titulo('Lo simulado contra lo real')+'<div id="siv-comp"></div></div>');
  calcular(); comparar();
}
const fila = (t, v, c) => '<div class="siv-l'+(c ? ' '+c : '')+'"><span>'+t+'</span><b>'+v+'</b></div>';
const aviso = t => '<p class="siv-av">'+t+'</p>';
const vacio = t => '<p class="siv-vacio">'+t+'</p>';
const kpi = (l, v, sub, c) => '<div class="kpi"><div class="kpi-label">'+l+'</div><div class="kpi-value '+(c||'')+'">'+v+'</div><div class="kpi-sub">'+sub+'</div></div>';
const veredicto = (ok, t, v) => '<div class="siv-big '+(ok ? 'ok' : 'mal')+'"><span>'+t+'</span><b>'+v+'</b></div>';
function calcular(){
  const res = $('siv-res'); if (!res) return;
  const r = viaje(), c0 = captura(V), cap = BARCOS[b].cap, act = document.activeElement;
  // captura y barra de carga
  $('siv-pill').textContent = tmf(c0.tm);
  ESP.forEach(e => { const x = (V[e[0]]||0)*(V[e[1]]||0); $('siv-s-'+e[0]).textContent = x ? usd(x) : '—'; });
  $('siv-mez').innerHTML = c0.px ? 'Precio promedio: <b class="az">'+usd(c0.px)+'/TM</b> · Total ventas: <b class="ve">'+usd(c0.tm*c0.px)+'</b>' : '';
  const lib = Math.max(0, cap-c0.tm), base = Math.max(cap, c0.tm);
  $('siv-carga').innerHTML = '<div class="carga-header"><div class="carga-title">Distribución de la carga</div><div class="carga-nums"><span>'+miles(c0.tm, 1)+'</span> / '+cap+' TM</div></div><div class="carga-track">'+ESP.filter(e => V[e[0]] > 0).map(e => '<div style="background:'+e[3]+';width:'+V[e[0]]/base*100+'%"></div>').join('')+'</div>'+
    '<div class="carga-legend">'+ESP.filter(e => V[e[0]] > 0).map(e => '<span><i style="background:'+e[3]+'"></i>'+e[2]+': '+tmf(V[e[0]])+' ('+miles(V[e[0]]/cap*100)+'%)</span>').join('')+'<span><i style="background:#ddd8d0"></i>Libre: '+tmf(lib)+'</span></div>'+(c0.tm > cap ? '<div class="carga-warning">Solo caben '+cap+' TM en '+BARCOS[b].n+'.</div>' : '');
  // resultado
  if (!r) {
    const f = falta(); res.innerHTML = '<div class="card">'+titulo('Resultado proyectado')+vacio(f.length > 2 ? 'Escribe la captura, los precios, el costo y el rol, y aquí verás cuánto ganaría.' : 'Falta: '+f.join(', ')+'.')+'</div>';
  } else {
    const g = r.gan >= 0, cs = V.costo/r.tm;
    res.innerHTML = '<div class="siv-k">'+kpi(g ? 'El viaje ganaría' : 'El viaje perdería', usd(Math.abs(r.gan)), miles(Math.abs(r.gan/r.ing*100), 1)+'% de las ventas', g ? 've' : 'ro')+kpi('Ventas', usd(r.ing), tmf(r.tm)+' a '+usd(r.px))+kpi('Costo de salida', usd(V.costo), 'Sin el rol')+kpi('Rol tripulación', usd(r.rol), tmf(r.tm)+' × '+usd(V.rol))+'</div>'+
      '<div class="card">'+titulo('Costo por tonelada')+
        fila('Costo de salida<small>'+usd(V.costo)+' ÷ '+tmf(r.tm)+'</small>', usd(cs))+fila('Rol de la tripulación', '+ '+usd(V.rol))+fila('Costo total por TM', usd(cs+V.rol), 'tot')+
        fila('Precio promedio de venta', usd(r.px))+fila((g ? 'Ganancia' : 'Pérdida')+' por TM<small>Precio − costo total</small>', usd(r.px-cs-V.rol), 'tot '+(g ? 've' : 'ro'))+fila('Mínimo para no perder', r.min === Infinity ? 'No es posible' : tmf(Math.ceil(r.min*10)/10))+'</div>';
  }
  // un mismo dato puede estar en dos pestañas: se refresca en todas menos donde se escribe
  $('siv-root').querySelectorAll('input[data-k]').forEach(i => { if (i !== act) i.value = mostrar(valor(i.dataset.k), CAMPOS[i.dataset.k].t); });
  $('siv-root').querySelectorAll('input[data-r]').forEach(i => { if (i !== act) { const v = valor(i.dataset.r); i.value = typeof v === 'number' ? v : i.min; } });
  // escenarios
  ['kt','kx'].forEach(k => $('siv-'+k).classList.toggle('sug', !tiene(k)));
  const pm = valor('pm'), fe = []; if (!(pm > 0)) fe.push('precio actual'); if (!tiene('costo')) fe.push('costo de salida'); if (!tiene('rol')) fe.push('tripulación');
  document.querySelectorAll('#screen-simulador .siv-x-pm').forEach(x => { x.textContent = pm > 0 ? usd(pm) : '—'; });
  if (fe.length) { $('siv-x-min').textContent = '—'; $('siv-escn').innerHTML = ''; $('siv-escf').innerHTML = vacio('Falta en la pestaña Equilibrio: '+fe.join(', ')+'.'); }
  else {
    const min = pm > V.rol ? V.costo/(pm-V.rol) : null, Q = min == null ? null : caso(min, pm), K = caso(valor('kt')||0, valor('kx')||0), L = caso(cap, pm), t3 = [Q, K, L];
    const tr = (t, f, c) => '<tr'+(c ? ' class="'+c+'"' : '')+'><th>'+t+'</th>'+t3.map(x => x ? f(x) : '<td>—</td>').join('')+'</tr>', td = x => '<td>'+x+'</td>', gn = x => Math.abs(x.gan) < .5 ? 0 : x.gan, cl = v => v > 0 ? 've' : v < 0 ? 'ro' : '';
    $('siv-x-min').textContent = min == null ? '—' : tmf(Math.ceil(min*10)/10);
    $('siv-escn').innerHTML = tr('Ventas', x => td(usd(x.ing)))+tr('Costo de salida', () => td('−'+usd(V.costo)))+tr('Tripulación', x => td('−'+usd(x.rol)))+tr('Ganancia', x => '<td class="'+cl(gn(x))+'">'+usd(gn(x))+'</td>', 'tot')+
      tr('Costo por TM', x => td(x.tm ? usd((V.costo+x.rol)/x.tm) : '—'))+tr('Ganancia por TM', x => '<td class="'+cl(gn(x))+'">'+(x.tm ? usd(gn(x)/x.tm) : '—')+'</td>', 'fin');
    $('siv-escf').innerHTML = '<div class="siv-dos">'+veredicto(K.gan >= 0, K.gan >= 0 ? 'Conservador: ganaría' : 'Conservador: perdería', usd(Math.abs(K.gan)))+veredicto(L.gan >= 0, L.gan >= 0 ? 'Lleno: ganaría' : 'Lleno: perdería', usd(Math.abs(L.gan)))+'</div>'+
      (min == null ? aviso('Con este precio no hay punto de equilibrio: la tripulación cuesta igual o más que lo que se paga por tonelada.') : min > cap ? aviso('El punto de equilibrio no cabe en '+BARCOS[b].n+': ni lleno cubre los costos.') : '<p class="siv-tx">Del barco lleno al punto de equilibrio hay <b>'+tmf(cap-min)+'</b>: es lo que puede dejar de pescar sin perder.</p>')+
      (tiene('kx') && V.kx > pm ? aviso('El precio del conservador ('+usd(V.kx)+') es mayor que el actual ('+usd(pm)+'). Revísalo, o bórralo para usar el actual.') : '')+
      (K.tm > cap ? aviso('En '+BARCOS[b].n+' solo caben '+cap+' TM.') : '')+
      (!tiene('kt') || !tiene('kx') ? '<div class="hint">Lo que está en azul claro es una sugerencia: 65% del barco al precio actual. Escribe lo tuyo encima.</div>' : '');
  }
  grafico(r); equilibrio();
  const c = $('siv-r-caja');
  if (!tiene('costo') || !tiene('caja')) c.innerHTML = vacio(tiene('costo') ? 'Escribe el dinero disponible.' : 'Falta el costo de salida, en la pestaña Equilibrio.');
  else {
    const pagar = Math.max(0, V.costo-(V.cred||0)), nec = pagar+(V.ant||0), q = V.caja-nec, ok = q >= 0;
    c.innerHTML = veredicto(ok, ok ? 'Sí alcanza. Quedarían' : 'No alcanza. Faltan', usd(Math.abs(q)))+fila('Costo que se paga antes de salir', usd(pagar))+fila('Anticipo a la tripulación', usd(V.ant||0))+fila('Se necesita para salir', usd(nec), 'tot');
  }
  const s = $('siv-r-seguir'), f = ['rol','costo','hoy','dias','mas','gdia'].filter(k => !tiene(k));
  if (f.length || !c0.px) s.innerHTML = vacio('Falta: '+(c0.px ? [] : ['captura y precio']).concat(f.map(k => CAMPOS[k].l.toLowerCase())).join(', ')+'.');
  else {
    const m = c0.px-V.rol, caben = Math.max(0, cap-V.hoy), mas = Math.min(V.mas, caben), gasto = V.dias*V.gdia, ex = mas*m-gasto, ok = ex > 0, ya = V.hoy*m-V.costo;
    s.innerHTML = veredicto(ok, ok ? 'Conviene seguir. Ganaría más' : ex === 0 ? 'Da igual seguir o regresar' : 'Conviene regresar ya. Seguir costaría', usd(Math.abs(ex)))+(V.mas > caben ? aviso('Solo caben '+tmf(caben)+' más; calculo con eso.') : '')+
      (V.dias > 0 && m > 0 ? '<p class="siv-tx">Quedarse '+miles(V.dias, 1).replace(/,0$/, '')+(V.dias === 1 ? ' día' : ' días')+' más solo vale la pena si pescan más de <b>'+tmf(Math.ceil(gasto/m*10)/10)+'</b>.</p>' : '')+fila('Resultado si regresa hoy', usd(ya))+fila('Resultado si sigue', usd(ya+ex), 'tot');
  }
}

/* ── gráfico: ganancia según toneladas, con la misma mezcla de especies ── */
let gr = {};
const cursor = (g, T, B, H, L, iw, ih) => '<g class="siv-cur" style="display:none"><line y1="'+T+'" y2="'+(H-B)+'" class="cur"/><circle r="5.5" class="pun"/></g><rect x="'+L+'" y="'+T+'" width="'+iw+'" height="'+ih+'" fill="transparent" data-g="'+g+'"/></svg><div class="siv-tip" hidden></div>';
// Lo que le cuesta al barco cada tonelada, y el precio del mercado encima
function equilibrio(){
  const p = valor('pm'), t = valor('te'), cap = BARCOS[b].cap, ok = tiene('costo') && tiene('rol');
  const E = $('siv-eq'), F = $('siv-eqf'), M = $('siv-eqm'), g = $('siv-eqg'), tb = $('siv-eqt'); delete gr.eq;
  const f = []; if (!(p > 0)) f.push('precio actual'); if (!tiene('costo')) f.push('costo de salida'); if (!tiene('rol')) f.push('tripulación');
  const m = p > 0 && ok ? p-V.rol : 0, min = m > 0 ? V.costo/m : Infinity;
  if (f.length) { E.innerHTML = '<span>Falta: '+f.join(', ')+'.</span>'; F.innerHTML = vacio('Aquí verás la cuenta completa.'); }
  else if (min === Infinity) { E.innerHTML = '<span>Con este precio no hay punto de equilibrio</span><small>La tripulación cuesta igual o más que lo que se paga por tonelada.</small>'; F.innerHTML = vacio('El precio tiene que ser mayor que '+usd(V.rol)+' por TM.'); }
  else {
    E.innerHTML = '<span>Para no ganar ni perder, el barco necesita pescar</span><b>'+tmf(Math.ceil(min*10)/10)+'</b><small>'+(min > cap ? 'No caben: '+BARCOS[b].n+' lleva '+cap+' TM. Hace falta mejor precio o menos costo.' : miles(min/cap*100)+'% de la capacidad de '+BARCOS[b].n+'. Desde ahí, cada tonelada más deja '+usd(m)+'.')+'</small>';
    F.innerHTML = fila('Costo de salida', usd(V.costo))+fila('Tripulación<small>'+tmf(min)+' × '+usd(V.rol)+'</small>', '+ '+usd(min*V.rol))+fila('Costo total', usd(V.costo+min*V.rol), 'tot')+fila('Venta<small>'+tmf(min)+' × '+usd(p)+'</small>', usd(min*p))+fila('Ganancia', '$0', 'tot');
  }
  if (!ok) { M.innerHTML = ''; g.innerHTML = tb.innerHTML = vacio('Escribe el costo de salida y la tripulación.'); return; }
  const cu = x => V.costo/x+V.rol, c = t > 0 ? cu(t) : null;
  if (c == null) M.innerHTML = vacio('Escribe las toneladas.');
  else {
    const d = p > 0 ? p-c : null, si = d >= 0;
    M.innerHTML = (t > cap ? aviso('En '+BARCOS[b].n+' solo caben '+cap+' TM.') : '')+fila('Cada tonelada cuesta<small>'+usd(V.costo/t)+' de salida + '+usd(V.rol)+' de tripulación</small>', usd(c), 'tot')+
      (d == null ? '' : fila((si ? 'Gana' : 'Pierde')+' por tonelada', usd(Math.abs(d)))+veredicto(si, si ? 'El viaje ganaría' : 'El viaje perdería', usd(Math.abs(d*t))));
  }
  $('siv-eqp').textContent = p > 0 ? 'Precio '+usd(p) : 'Sin precio';
  // tabla
  const ts = []; for (let x = 20; x < cap; x += 20) ts.push(x); if (cap-ts[ts.length-1] < 10) ts.pop(); ts.push(cap); if (t > 0 && ts.indexOf(t) < 0) ts.push(t); ts.sort((x, y) => x-y);
  tb.innerHTML = '<table class="siv-eqtb"><thead><tr><th>Toneladas</th><th>Costo por TM</th><th>Gana o pierde por TM</th><th>Gana o pierde en el viaje</th></tr></thead><tbody>'+ts.map(x => { const d = p > 0 ? p-cu(x) : null, k = d == null ? '' : d >= 0 ? 've' : 'ro', z = v => d == null ? '—' : (v >= 0 ? '+' : '')+usd(v); return '<tr'+(x === t ? ' class="act"' : '')+'><th>'+tmf(x)+(x === cap ? ' <small>lleno</small>' : '')+'</th><td><b>'+usd(cu(x))+'</b></td><td class="'+k+'">'+z(d)+'</td><td class="'+k+'">'+z(d*x)+'</td></tr>'; }).join('')+'</tbody></table>';
  // gráfico
  if (!g.clientWidth) return;
  const W = Math.max(280, g.clientWidth), H = W < 500 ? 250 : 290, L = 56, R = 14, T = 14, B = 40, iw = W-L-R, ih = H-T-B;
  const tope = Math.max((p||0)*1.5, cu(cap)*2.2, c && t > cap*.12 ? c*1.15 : 0), e = Math.pow(10, Math.floor(Math.log10(tope/5))), paso = [1,2,2.5,5,10].map(k => k*e).find(k => k >= tope/5), z = Math.ceil(tope/paso)*paso;
  const X = x => L+x/cap*iw, Y = v => T+(z-v)/z*ih, x0 = Math.max(.5, V.costo/Math.max(1, z-V.rol));
  let h = '<svg viewBox="0 0 '+W+' '+H+'" width="100%" height="'+H+'" role="img" aria-label="Costo por tonelada: baja mientras más se pesca. Los valores están en la tabla de abajo">';
  for (let v = 0; v <= z+paso/2; v += paso) h += '<line x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" class="'+(v ? 'reja' : 'cero')+'"/><text x="'+(L-7)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+usd(v)+'</text>';
  const pt = W < 500 ? 60 : 30; for (let x = 0; x <= cap; x += pt) h += '<text x="'+X(x)+'" y="'+(H-B+18)+'" text-anchor="middle">'+x+'</text>';
  h += '<text x="'+(L+iw/2)+'" y="'+(H-4)+'" text-anchor="middle">Toneladas pescadas</text>';
  if (p > 0) h += '<line x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(p)+'" y2="'+Y(p)+'" class="mer"/><text class="eti" x="'+(W-R)+'" y="'+(Y(p)-8)+'" text-anchor="end">'+(W < 500 ? '' : 'Precio ')+usd(p)+'</text>';
  let d = ''; for (let i = 0; i <= 90; i++) { const x = x0+(cap-x0)*Math.pow(i/90, 1.6); d += (i ? 'L' : 'M')+X(x).toFixed(1)+' '+Y(Math.min(z, cu(x))).toFixed(1); }
  if (x0 < cap) h += '<path class="lin" d="'+d+'"/>';
  const pun = (x, v, txt, ab) => { const izq = X(x) > W-R-(ab ? 120 : 170); return '<circle cx="'+X(x)+'" cy="'+Y(v)+'" r="5.5" class="pun"/><text class="eti" x="'+(X(x)+(izq ? -9 : 9))+'" y="'+(Y(v)+(ab ? 20 : -9))+'" text-anchor="'+(izq ? 'end' : 'start')+'">'+txt+'</text>'; };
  const cerca = c != null && min <= cap && Math.abs(X(min)-X(t)) < 26;
  if (min <= cap && !cerca) h += pun(min, p, 'Mínimo '+tmf(Math.ceil(min*10)/10), false);
  if (c != null && t <= cap && c <= z) h += pun(t, c, tmf(t)+': '+usd(c), true);
  g.innerHTML = h+cursor('eq', T, B, H, L, iw, ih); gr.eq = { X:X, Y:Y, f:cu, xm:cap, x0:Math.ceil(x0), W:W, L:L, iw:iw, txt:x => '<b>'+usd(cu(x))+'</b>por TM con '+tmf(x) };
}
function grafico(r){
  const el = $('siv-graf'); if (!el) return; delete gr.graf;
  if (!r) { el.innerHTML = vacio('Aquí verás cómo cambia la ganancia con cada tonelada.'); return; }
  if (!el.clientWidth) return;
  const W = Math.max(280, el.clientWidth || 600), H = W < 500 ? 230 : 270, L = 62, R = 14, T = 26, B = 40, iw = W-L-R, ih = H-T-B;
  const f = t => t*r.m - V.costo, xm = Math.max(r.cap, Math.min(r.tm, r.cap*1.3)), y0 = Math.min(0, f(0), f(xm)), y1 = Math.max(0, f(0), f(xm));
  const paso0 = (y1-y0)/4 || 1, e = Math.pow(10, Math.floor(Math.log10(paso0))), paso = [1,2,2.5,5,10].map(k => k*e).find(k => k >= paso0), a = Math.floor(y0/paso)*paso, z = Math.ceil(y1/paso)*paso;
  const X = t => L+t/xm*iw, Y = v => T+(z-v)/((z-a)||1)*ih, kk = v => (v < 0 ? '−' : '')+'$'+(Math.abs(v) >= 1000 ? miles(Math.abs(v)/1000, paso % 1000 ? 1 : 0)+' mil' : miles(Math.abs(v)));
  let h = '<svg viewBox="0 0 '+W+' '+H+'" width="100%" height="'+H+'" role="img" aria-label="Con '+tmf(r.tm)+' el resultado es '+usd(r.gan)+(isFinite(r.min) ? '. Se cubren los costos desde '+tmf(r.min) : '')+'">';
  for (let v = a; v <= z+paso/2; v += paso) h += '<line x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" class="'+(Math.abs(v) < paso/1e6 ? 'cero' : 'reja')+'"/><text x="'+(L-7)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+kk(Math.abs(v) < paso/1e6 ? 0 : v)+'</text>';
  const pt = W < 500 ? 60 : 30; for (let t = 0; t <= xm+.01; t += pt) h += '<text x="'+X(t)+'" y="'+(H-B+18)+'" text-anchor="middle">'+t+'</text>';
  h += '<text x="'+(L+iw/2)+'" y="'+(H-4)+'" text-anchor="middle">Toneladas pescadas</text><path class="lin" d="M'+X(0)+' '+Y(f(0))+'L'+X(xm)+' '+Y(f(xm))+'"/>';
  const punto = (t, txt, arriba) => { const x = X(t), izq = x > W-R-110, der = x < L+90; return '<circle cx="'+x+'" cy="'+Y(f(t))+'" r="5.5" class="pun"/><text class="eti" x="'+(izq ? x-10 : der || !arriba ? x+10 : x-10)+'" y="'+(Y(f(t))+(arriba ? -9 : 18))+'" text-anchor="'+(izq || (arriba && !der) ? 'end' : 'start')+'">'+txt+'</text>'; };
  if (r.min <= xm) h += punto(r.min, 'Mínimo '+tmf(Math.ceil(r.min*10)/10), false);
  if (r.tm <= xm) h += punto(r.tm, 'Proyección '+usd(r.gan), true);
  el.innerHTML = h+cursor('graf', T, B, H, L, iw, ih); gr.graf = { X:X, Y:Y, f:f, xm:xm, x0:0, W:W, L:L, iw:iw, txt:t => '<b>'+usd(f(t))+'</b>'+tmf(t) };
}
function moverGraf(e){
  const z = e.target.dataset && e.target.dataset.g, a = z && gr[z];
  document.querySelectorAll('#screen-simulador .siv-g').forEach(el => { if (a && el.contains(e.target)) return; const t = el.querySelector('.siv-tip'), c = el.querySelector('.siv-cur'); if (t) t.hidden = true; if (c) c.style.display = 'none'; });
  if (!a) return;
  const sv = e.target.ownerSVGElement, tip = sv.nextElementSibling, c = sv.querySelector('.siv-cur'), q = sv.getBoundingClientRect(), t = Math.max(a.x0, Math.min(a.xm, Math.round(((e.clientX-q.left)*a.W/q.width-a.L)/a.iw*a.xm))), x = a.X(t), y = a.Y(a.f(t)), k = q.width/a.W;
  c.style.display = ''; c.children[0].setAttribute('x1', x); c.children[0].setAttribute('x2', x); c.children[1].setAttribute('cx', x); c.children[1].setAttribute('cy', y);
  tip.hidden = false; tip.innerHTML = a.txt(t); tip.style.left = Math.max(0, Math.min(q.width-130, x*k-65))+'px'; tip.style.top = Math.max(0, y*k-64)+'px';
}

/* ── simulado contra real ── */
const mismo = (x, y) => String(parseInt(x, 10)) === String(parseInt(y, 10));
const lista = o => Array.isArray(o) ? o.filter(Boolean) : o && typeof o === 'object' ? Object.keys(o).map(k => o[k]).filter(Boolean) : [];
function real(n){
  const cod = b === 'gracia' ? 'MG' : 'MF', C = cont || {}, f = k => lista(C[k]).filter(x => x.barco === cod && x.viaje != null && mismo(x.viaje, n)), sum = l => l.reduce((t, x) => t+(+x.valor||0), 0);
  const fi = (((viajes || {})[b] || {}).ficha || {})[n], v = sum(f('facturacion')), costo = sum(f('costos_viaje')), rol = sum(f('roles').filter(x => x.tipo === 'tripulacion')), est = (f('viajes')[0] || {}).estado;
  return { tm:fi ? lista(fi.s).reduce((t, x) => t+(+x.tm||0), 0) : 0, ing:v, costo:costo, rol:rol, abierto:est ? est === 'en_curso' || est === 'preparacion' : v <= 0 && costo > 0 };
}
function comparar(){
  const el = $('siv-comp'); if (!el) return;
  const act = document.activeElement && document.activeElement.id === 'siv-nv', L = Object.keys(G).sort((x, y) => y-x);
  if (selG && !G[selG]) selG = null; if (!selG && L.length) selG = L[0];
  if (!nv) nv = String(((viajes || {})[b] || {}).actual || '').replace(/\D/g, '');
  let h = '<p class="siv-tx">Guarda la simulación con el número del viaje. Cuando el viaje cierre en Tucán, la comparación sale sola.</p><div class="siv-sup"><span>Viaje</span><input type="text" inputmode="numeric" id="siv-nv" maxlength="4" aria-label="Número de viaje" value="'+esc(nv)+'"><button type="button" class="siv-btn" data-siv="guardar">'+(pisar ? '¿Reemplazar la del viaje '+esc(pisar)+'?' : 'Guardar simulación')+'</button></div>';
  if (L.length) {
    h += '<div class="siv-chips">'+L.map(n => '<button type="button" class="'+(n === selG ? 'on' : '')+'" data-siv="ver" data-n="'+esc(n)+'">Viaje '+esc(n)+'</button>').join('')+'</div>';
    const g = G[selG], v = g.v || {}, c = captura(v), s = caso(c.tm, c.px, { rol:v.rol||0, costo:v.costo||0 }), R = real(selG), gan = R.ing-R.costo-R.rol;
    // [nombre, simulado, real (null = todavía no hay), formato, +1 si más es mejor]
    const F = [['Toneladas', c.tm, R.tm || null, tmf, 1],['Precio promedio', c.px, R.tm && R.ing ? R.ing/R.tm : null, usd, 1],['Ventas', s.ing, R.ing || null, usd, 1],['Costo de salida', v.costo||0, R.costo || null, usd, -1],['Rol', s.rol, R.rol || null, usd, -1],['Ganancia', s.gan, R.ing ? gan : null, usd, 1]];
    h += '<div class="siv-tw"><table><thead><tr><th>Viaje '+esc(selG)+'</th><th>Simulado</th><th>Real</th><th>Diferencia</th></tr></thead><tbody>'+F.map(x => { const d = x[2] == null ? null : x[2]-x[1], n = d != null && Math.abs(d) < (x[3] === tmf ? .05 : .5); return '<tr><th>'+x[0]+'</th><td>'+x[3](x[1])+'</td><td>'+(x[2] == null ? '—' : x[3](x[2]))+'</td><td class="'+(d == null || n ? '' : d*x[4] > 0 ? 'ok' : 'mal')+'">'+(d == null ? '—' : n ? 'Igual' : (d > 0 ? '+' : '')+(x[3] === tmf ? (d < 0 ? '−' : '')+tmf(Math.abs(d)) : usd(d))+' <small>'+(d*x[4] > 0 ? 'mejor' : 'peor')+'</small>')+'</td></tr>'; }).join('')+'</tbody></table></div>';
    const no = []; if (!R.costo && !R.ing) no.push('Tucán todavía no tiene datos de este viaje.'); else { if (R.abierto) no.push('El viaje sigue abierto: lo real es parcial.'); if (R.ing && !R.rol) no.push('Falta el rol en Tucán, así que la ganancia real sale más alta.'); } if (!R.tm) no.push('Faltan las toneladas en el Centro de mando.');
    h += no.length ? aviso(no.join(' ')) : '';
    h += '<button type="button" class="siv-lim" data-siv="borrarg">Borrar la simulación del viaje '+esc(selG)+'</button>';
  }
  el.innerHTML = h; if (act) $('siv-nv').focus();
}
function traerReal(){
  try {
    firebase.database().ref('atuntro_contable').once('value').then(s => { cont = s.val(); comparar(); }).catch(() => {});
    firebase.database().ref('viajes_v1').once('value').then(s => { viajes = s.val(); comparar(); }).catch(() => {});
  } catch(e) {}
}
function guardarSim(){
  const n = String(parseInt(nv, 10) || ''); if (falta().length) return estado('Completa la Proyección primero', true);
  if (!n) return estado('Escribe el número de viaje', true);
  if (G[n] && pisar !== n) { pisar = n; comparar(); return; }
  pisar = null; let u = ''; try { u = JSON.parse(sessionStorage.getItem('atuntro_session')).id || ''; } catch(e) {}
  const v = {}; ESP.forEach(e => { if (tiene(e[0])) v[e[0]] = V[e[0]]; if (tiene(e[1])) v[e[1]] = V[e[1]]; }); v.costo = V.costo; v.rol = V.rol;
  selG = n; if (ref) ref.child('g/'+n).set({ v:v, u:u, ts:Date.now() }).then(() => estado('Simulación del viaje '+n+' guardada')).catch(() => estado('No se pudo guardar', true));
}

/* ── guardado ── */
function estado(t, mal){ const e = $('siv-sync'); if (e) { e.textContent = t; e.className = 'siv-sync'+(mal ? ' mal' : ''); } }
function guardar(k){
  if (!ref) return;
  estado('Guardando…');
  ref.child('v/'+k).set(tiene(k) ? V[k] : null).then(() => estado('Guardado')).catch(() => estado('No se pudo guardar', true));
}
function escuchar(){
  if (ref && cb) ref.off('value', cb);
  ref = cb = null;
  try { ref = firebase.database().ref(RUTA+b); } catch(e) { estado('Sin conexión', true); return; }
  cb = ref.on('value', s => {
    const v = (s.val() || {}).v || {}, act = document.activeElement, en = act && act.dataset && act.dataset.k;
    const nuevo = {}; Object.keys(CAMPOS).forEach(k => { if (typeof v[k] === 'number') nuevo[k] = v[k]; });
    if (en) { if (tiene(en)) nuevo[en] = V[en]; else delete nuevo[en]; }   // no tocar el campo que se está escribiendo
    V = nuevo;
    G = (s.val() || {}).g || {}; if (Array.isArray(G)) G = Object.assign({}, G); Object.keys(G).forEach(n => { if (!G[n]) delete G[n]; });
    calcular(); comparar(); estado('Guardado');
  }, () => estado('Sin permiso o sin conexión', true));
}
function cambiar(x){ if (x === b || !BARCOS[x]) return; b = x; V = {}; G = {}; selG = pisar = null; nv = ''; limpiar = false; render(); escuchar(); }

let listo = false;
function eventos(){
  if (listo) return; listo = true;
  const p = $('screen-simulador');
  p.addEventListener('input', e => { const q = e.target.dataset.r; if (q) { V[q] = +e.target.value; calcular(); return; } if (e.target.id === 'siv-nv') { nv = e.target.value.replace(/\D/g, ''); if (pisar) { pisar = null; comparar(); } return; } const k = e.target.dataset.k; if (!k) return; const n = leer(e.target.value, CAMPOS[k].t); if (n == null) delete V[k]; else V[k] = n; calcular(); });
  p.addEventListener('change', e => { if (e.target.dataset.r) { V[e.target.dataset.r] = +e.target.value; guardar(e.target.dataset.r); return; } const k = e.target.dataset.k; if (!k) return; e.target.value = mostrar(valor(k), CAMPOS[k].t); guardar(k); });
  p.addEventListener('pointermove', moverGraf); p.addEventListener('pointerdown', moverGraf);
  window.addEventListener('resize', () => { if (p.classList.contains('active')) { grafico(viaje()); equilibrio(); } });
  p.addEventListener('keydown', e => { if (e.key !== 'Enter' || !e.target.dataset.k) return; const l = Array.from(p.querySelectorAll('.siv-sec.on input[data-k]')), s = l[l.indexOf(e.target)+1]; if (s) s.focus(); else e.target.blur(); });
  p.addEventListener('click', e => {
    const t = e.target.closest('[data-siv]'); if (!t) return;
    const a = t.dataset.siv;
    if (a === 'barco') cambiar(t.dataset.b);
    else if (a === 'tab') { tab = t.dataset.t; p.querySelectorAll('.ntab').forEach(x => x.classList.toggle('active', x === t)); p.querySelectorAll('.siv-sec').forEach(x => x.classList.toggle('on', x.id === 'siv-t-'+tab)); grafico(viaje()); equilibrio(); }
    else if (a === 'guardar') guardarSim();
    else if (a === 'ver') { selG = t.dataset.n; pisar = null; comparar(); }
    else if (a === 'borrarg') { if (t.dataset.ok) { const n = selG; selG = null; if (ref) ref.child('g/'+n).remove().catch(() => estado('No se pudo borrar', true)); } else { t.dataset.ok = 1; t.textContent = '¿Borrar la del viaje '+selG+'? Toca otra vez'; } }
    else if (a === 'limpiar') {
      clearTimeout(tLimpiar);
      if (!limpiar) { limpiar = true; tLimpiar = setTimeout(() => { limpiar = false; const x = p.querySelector('.siv-lim'); if (x) x.textContent = 'Empezar de cero'; }, 4000); render(); return; }
      limpiar = false; V = {}; render();
      if (ref) ref.child('v').remove().then(() => estado('Guardado')).catch(() => estado('No se pudo borrar', true));
    }
  });
}
function init(){ eventos(); render(); escuchar(); traerReal(); }

return { init };
})();
