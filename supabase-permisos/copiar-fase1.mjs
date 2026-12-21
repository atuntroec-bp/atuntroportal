/* Copia fase 1: Firebase → Supabase (viajes, Dashboard Contable y Conciliación).
 * Solo LEE Firebase. Sin --escribir no guarda nada en Supabase.
 * El repositorio y sus registros son públicos: imprime conteos y OK/NO, nunca montos ni nombres.
 * Se puede repetir: no duplica viajes, ni cortes, ni una carga contable idéntica a la última.
 */
import admin from 'firebase-admin';

const URL_SB = 'https://flhncbdzjnskqpowhqes.supabase.co/rest/v1/';
const ESCRIBIR = process.argv.includes('--escribir');
const KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const cred = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!KEY) { console.error('Falta el secreto SUPABASE_SERVICE_KEY'); process.exit(1); }
if (!cred.client_email) { console.error('Falta el secreto FIREBASE_SERVICE_ACCOUNT'); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(cred), databaseURL: 'https://atuntro-portal-default-rtdb.firebaseio.com' });

async function sb(ruta, op = {}) {
  const h = { apikey: KEY, 'Content-Type': 'application/json', ...(op.headers || {}) };
  if (KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + KEY;
  const r = await fetch(URL_SB + ruta, { ...op, headers: h });
  // Solo el código: el detalle del error puede traer datos de la fila.
  if (!r.ok) { let c = ''; try { c = (await r.json()).code || ''; } catch {} throw new Error(`Supabase respondió ${r.status} ${c} en ${ruta.split('?')[0]}`); }
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function todas(ruta) {
  const out = [];
  for (let d = 0; ; d += 1000) { const p = await sb(`${ruta}&limit=1000&offset=${d}`); out.push(...p); if (p.length < 1000) return out; }
}
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => (o[k] = canon(v[k]), o), {}) : v;
const igual = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const filas = v => !v ? [] : (Array.isArray(v) ? v : Object.values(v)).filter(x => x && typeof x === 'object');
// Firebase devuelve como arreglo los grupos con claves 0,1,2…; en Supabase los guardamos siempre como {clave: fila}
const mapa = v => Array.isArray(v) ? v.reduce((o, x, i) => (x == null || (o[i] = x), o), {}) : (v || {});
const fecha = f => /^\d{4}-\d{2}-\d{2}/.test(String(f || '')) ? String(f).slice(0, 10) : null;
const NUM = /^[0-9]{1,6}$/, VAL = /^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$/;

async function main() {
  const leer = async p => (await admin.database().ref(p).once('value')).val();
  const [vj, cont, conc] = await Promise.all(['viajes_v1', 'atuntro_contable', 'conciliacion_v1'].map(leer));
  if (!vj || !cont || !conc) throw new Error(`Lectura vacía en Firebase (viajes ${!!vj}, contable ${!!cont}, conciliación ${!!conc}): no se copia nada`);

  // Movimientos contables por viaje: mismo criterio que contable_desglosar() en la base
  const mov = [];
  const suma = (tipo, l) => l.forEach(f => { if (['MF', 'MG'].includes(f.barco) && NUM.test(String(f.viaje)) && VAL.test(String(f.valor))) mov.push({ tipo, barco: f.barco, numero: +f.viaje, valor: +f.valor }); });
  suma('costo', filas(cont.costos_viaje)); suma('facturacion', filas(cont.facturacion)); suma('rol', filas(cont.roles).filter(f => f.tipo === 'tripulacion'));
  const brutas = filas(cont.costos_viaje).length + filas(cont.facturacion).length + filas(cont.roles).filter(f => f.tipo === 'tripulacion').length;

  // Viajes: el actual y su historial en el portal, más los que solo aparecen en Tucán
  const V = new Map();
  for (const [k, b] of [['fatima', 'MF'], ['gracia', 'MG']]) {
    const x = vj[k] || {}, act = NUM.test(String(x.actual)) ? +x.actual : null, hist = x.hist || {};
    const pon = (n, d) => { const prev = V.get(b + n) || {}; V.set(b + n, { barco: b, numero: n, arribo: fecha(d.arribo) || prev.arribo || null, descarga: fecha(d.descarga) || prev.descarga || null,
      zarpe_previsto: fecha(d.zarpe) || prev.zarpe_previsto || null, zarpe: null, estado: act != null && n < act ? 'cerrado' : 'preparacion', prueba: n === 999 }); };
    mov.filter(m => m.barco === b).forEach(m => pon(m.numero, {}));
    Object.keys(hist).forEach(n => { if (NUM.test(n) && hist[n]) pon(+n, hist[n]); });
    if (act != null) {
      pon(act, x);
      if (x.zarpo && String(x.zarpo.n) === String(act) && fecha(x.zarpo.f)) Object.assign(V.get(b + act), { zarpe: fecha(x.zarpo.f), estado: 'en_faena' });
    }
  }
  const viajes = [...V.values()];

  const secs = (conc.actual && conc.actual.secs) || {};
  const doc = { actual: { ...(conc.actual || {}), secs: Object.keys(secs).reduce((o, k) => (o[k] = { ...secs[k], ...(secs[k].rows ? { rows: mapa(secs[k].rows) } : {}) }, o), {}) }, prestamos: mapa(conc.prestamos), combustible: mapa(conc.combustible) };
  const cortes = Object.entries(mapa(conc.cortes)).map(([id, datos]) => ({ id, datos }));
  const lineas = Object.values(doc.actual.secs).reduce((n, s) => n + Object.keys(s.rows || {}).length, 0);

  const [yaV, yaC, yaD, yaK] = await Promise.all([todas('viajes?select=barco,numero'), sb('contable_cortes?select=id,datos&order=cargado_en.desc,id.desc&limit=1'), sb('conc_doc?select=datos'), todas('conc_cortes?select=id')]);
  const tiene = new Set(yaV.map(v => v.barco + v.numero)), nuevos = viajes.filter(v => !tiene.has(v.barco + v.numero));
  const mismaCarga = yaC.length && igual(yaC[0].datos, cont);
  console.log(`EN FIREBASE  viajes: ${viajes.length} (MF ${viajes.filter(v => v.barco === 'MF').length}, MG ${viajes.filter(v => v.barco === 'MG').length}) · movimientos de Tucán: ${brutas}, con viaje: ${mov.length}, sin viaje: ${brutas - mov.length}`);
  console.log(`             conciliación: ${lineas} líneas, ${Object.keys(doc.prestamos).length} préstamos, ${Object.keys(doc.combustible).length} de combustible, ${cortes.length} cortes guardados`);
  console.log(`EN SUPABASE  viajes: ${yaV.length} · carga contable: ${yaC.length ? (mismaCarga ? 'igual a la actual' : 'distinta') : 'ninguna'} · conciliación: ${yaD.length ? 'existe' : 'vacía'} · cortes: ${yaK.length}`);
  console.log(`POR COPIAR   viajes nuevos: ${nuevos.length} · carga contable: ${mismaCarga ? 'no hace falta' : 'sí'} · conciliación: sí · cortes: ${cortes.length}`);
  if (!ESCRIBIR) { console.log('[prueba] No se escribió nada.'); return true; }

  const post = (t, b, pref) => sb(t, { method: 'POST', headers: { Prefer: pref }, body: JSON.stringify(b) });
  if (nuevos.length) await post('viajes', nuevos, 'return=minimal');
  if (!mismaCarga) await post('contable_cortes', { corte: fecha(cont.meta && cont.meta.corte), datos: cont }, 'return=minimal');
  await post('conc_doc?on_conflict=id', { id: 1, datos: doc, actualizado: new Date().toISOString() }, 'resolution=merge-duplicates,return=minimal');
  if (cortes.length) await post('conc_cortes?on_conflict=id', cortes, 'resolution=merge-duplicates,return=minimal');

  // Comprobación leyendo de vuelta
  const [c2] = await sb('contable_cortes?select=id,datos&order=cargado_en.desc,id.desc&limit=1');
  const [d2] = await sb('conc_doc?select=datos'), k2 = await todas('conc_cortes?select=id,datos&order=id'), v2 = await todas('viajes?select=barco,numero&order=barco,numero');
  const m2 = await todas(`contable_viaje?select=tipo,barco,numero,valor,viaje_id&corte_id=eq.${c2.id}&order=id`);
  const tot = l => { const o = {}; l.forEach(m => { const k = [m.tipo, m.barco, m.numero].join('|'); o[k] = (o[k] || 0) + Number(m.valor); }); return o; };
  const A = tot(mov), B = tot(m2), claves = new Set([...Object.keys(A), ...Object.keys(B)]);
  const mapK = Object.fromEntries(k2.map(x => [x.id, x.datos])), setV = new Set(v2.map(v => v.barco + v.numero));
  const R = {
    'viajes completos': viajes.every(v => setV.has(v.barco + v.numero)),
    'contable idéntico a Firebase': igual(c2.datos, cont),
    'mismo número de movimientos': m2.length === mov.length,
    'totales por barco, viaje y tipo': [...claves].every(k => Math.abs((A[k] || 0) - (B[k] || 0)) < 0.005),
    'todos los movimientos con su viaje': m2.every(m => m.viaje_id),
    'conciliación idéntica': igual(d2.datos, doc),
    'cortes idénticos': cortes.every(c => igual(mapK[c.id], c.datos)),
  };
  Object.entries(R).forEach(([k, ok]) => console.log(`${ok ? 'OK' : 'NO'}  ${k}`));
  return Object.values(R).every(Boolean);
}
let ok = false;
try { ok = await main(); } catch (e) { console.error('ERROR:', e.message); }
await admin.app().delete();
process.exit(ok ? 0 : 1);
