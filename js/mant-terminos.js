/* ════════════════════════════════════════════
   TÉRMINOS DE MANTENIMIENTO  (namespace MANT_TERM)
   Una sola lista de nombres de piezas y equipos para todo el portal:
   - CAMBIA: al guardar un trabajo, la variante que usa la gente se
     reemplaza por el nombre real (mantenimientos.js).
   - BUSCA: grupos de palabras que la Ayuda (?) trata como lo mismo
     al consultar trabajos hechos (ayuda.js). Incluye los de CAMBIA.
   Para agregar un término: sumarlo aquí, compilar y publicar.
════════════════════════════════════════════ */
var MANT_TERM = (function () {

/* [nombre real, [variantes]]. Las variantes se buscan como palabra completa,
   sin importar mayúsculas ni tildes. Plural: se agrega "s" o "es" solo. */
const CAMBIA = [
  ['aftercooler',   ['after cooler','after-cooler','aftercoller','after cooller','cooller']],
  ['cartucho',      ['cartridge']],
  ['topline',       ['towline','townline','tow line','top line']],
  ['caperol',       ['caberol','claverol','caverol','cabirol']],
  ['o-ring',        ['oring','o ring']],
  ['kit de sellos', ['seal kit','sealkit']],
  ['rodamiento',    ['rulimán','rulimanes','rulemán','rulemanes','ruliman','ruleman']],
  ['anillo',        ['rin','rines','ring','rings']],
  ['bloque',        ['block']],
  ['carcasa',       ['carcaza','housing']],
  ['impulsor',      ['impeller']],
  ['caja reductora',['reductora']],
  ['speed boat',    ['lancha']],
  ['winche',        ['wiche','winch']],
  ['jareta',        ['gareta']],
  ['chocker',       ['choker','chocke']]
];
/* Solo para buscar (no cambian el texto). */
const BUSCA = [
  ['turbo','turbocargador','turbo cargador','turbocompresor','turboalimentador'],
  ['caperol','cabrestante'],
  ['cabezote','culata'],
  ['spool','carrete'],
  ['empaquetadura','empaque','junta'],
  ['breaker','disyuntor'],
  ['generador','auxiliar'],
  ['panga'],
  ['macaco']
];

const sinT = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const escRx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+').replace(/-/g, '[- ]?');
/* Regex que acepta la palabra con o sin tildes (a→[aá], etc.). */
const TIL = { a:'[aá]', e:'[eé]', i:'[ií]', o:'[oó]', u:'[uúü]', n:'[nñ]' };
const rxPal = v => sinT(v).split('').map(ch => TIL[ch] || escRx(ch)).join('');

function plural(w){ return /(or|al|ol|on|il)$/.test(w) && w !== 'aftercooler' ? w + 'es' : w + 's'; }
function conCaso(orig, nuevo){
  if (orig === orig.toUpperCase() && /[A-ZÁÉÍÓÚ]/.test(orig) && orig.length > 1) return nuevo.toUpperCase();
  if (/^[A-ZÁÉÍÓÚÑ]/.test(orig)) return nuevo.charAt(0).toUpperCase() + nuevo.slice(1);
  return nuevo;
}
/* Cada variante → regex con su plural. "rin/rines" y "reductora" no se cambian
   dentro de "caja reductora" ni de otras palabras. */
const REGLAS = [];
CAMBIA.forEach(([real, vars]) => {
  vars.forEach(v => {
    const base = rxPal(v);
    const pl = /(es|s)$/.test(sinT(v)) ? '' : '(es|s)?';
    const antes = real === 'caja reductora' ? '(?<!caja\\s)' : (real === 'o-ring' ? '' : '(?<![-\\w])');
    REGLAS.push({ real: real, esPl: /(es|s)$/.test(sinT(v)) && !/s$/.test(real), rx: new RegExp(antes + '\\b(' + base + ')' + pl + '\\b', 'gi') });
  });
});
/* Artículos femeninos que cambian al pasar "lancha" a "speed boat". */
function articulos(t){
  return t.replace(/\b(de|a)\s+la\s+(speed boat)/gi, (m, p, sb) => (p.toLowerCase() === 'de' ? (p[0] === 'D' ? 'Del ' : 'del ') : (p[0] === 'A' ? 'Al ' : 'al ')) + sb)
          .replace(/\b(L)a\s+(speed boat)/g, 'El $2').replace(/\bla\s+(speed boat)/g, 'el $1')
          .replace(/\b(L)as\s+(speed boats)/g, 'Los $2').replace(/\blas\s+(speed boats)/g, 'los $1')
          .replace(/\b(U)na\s+(speed boat)/g, 'Un $2').replace(/\buna\s+(speed boat)/g, 'un $1')
          .replace(/\buna de los speed boats/gi, m => (m[0] === 'U' ? 'U' : 'u') + 'no de los speed boats');
}
function normalizar(t){
  if (!t) return t;
  let s = String(t);
  REGLAS.forEach(r => {
    s = s.replace(r.rx, (m, pal, pl) => {
      let nuevo = r.real;
      if (pl || r.esPl) nuevo = r.real.indexOf(' ') > 0 && r.real !== 'speed boat' ? r.real.replace(/^(\S+)/, w => plural(w)) : plural(r.real).replace('boates', 'boats');
      return conCaso(m, nuevo);
    });
  });
  return articulos(s);
}
/* Grupos para la búsqueda: cada grupo como lista de palabras sin tildes. */
function grupos(){
  return CAMBIA.map(([r, v]) => [r].concat(v)).concat(BUSCA).map(g => g.map(sinT));
}
return { normalizar: normalizar, grupos: grupos, CAMBIA: CAMBIA, BUSCA: BUSCA };
})();
if (typeof module !== 'undefined') module.exports = MANT_TERM;
