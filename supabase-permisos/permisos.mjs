/* Marcas de Supabase en los usuarios de Firebase (Portal ATUNTRO)
 *
 * Supabase acepta el login de Firebase solo si el token trae role:'authenticated'.
 * Además guardamos el rol del portal (portal_rol) para que las políticas de la base
 * decidan quién ve qué (p. ej. solo admin/master ven lo financiero).
 *
 * Fuente de los roles: atuntro_portal_auth_v2/uids/<uid> → <id> y users/<id>/role.
 * - Usuario del portal  → { role:'authenticated', portal_rol:<rol> }
 * - Cuenta sin usuario del portal (o borrado del portal) → se le quitan las dos marcas.
 * Conserva cualquier otra marca que la cuenta ya tenga. Solo escribe si algo cambió.
 * No cambia contraseñas, usuarios ni datos del portal.
 *
 * El repositorio es público y los registros de Actions también: aquí solo se imprimen
 * conteos, nunca correos, nombres ni roles.
 *
 * Uso: node permisos.mjs [--dry]   (--dry: solo cuenta lo que cambiaría)
 */
import admin from 'firebase-admin';

const DATABASE_URL = 'https://atuntro-portal-default-rtdb.firebaseio.com';
const DRY = process.argv.includes('--dry');

const cred = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!cred.client_email) throw new Error('Falta el secreto FIREBASE_SERVICE_ACCOUNT');
admin.initializeApp({ credential: admin.credential.cert(cred), databaseURL: DATABASE_URL });

const leer = async p => (await admin.database().ref(p).once('value')).val() || {};
const [uids, users] = await Promise.all([leer('atuntro_portal_auth_v2/uids'), leer('atuntro_portal_auth_v2/users')]);

// Si la lectura llega vacía (error, base cambiada), no tocar nada: si no, se le quitaría la marca a todos.
const conRolPortal = Object.keys(uids).filter(k => users[uids[k]] && users[uids[k]].role).length;
if (!conRolPortal) { console.error('No se encontró ningún usuario con rol en el portal: no se cambia nada.'); process.exit(1); }

const rolDe = uid => {
  const id = uids[uid];
  const u = id != null ? users[id] : null;
  return u && typeof u.role === 'string' && u.role ? u.role : null;
};
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ordenado = o => Object.keys(o).sort().reduce((r, k) => (r[k] = o[k], r), {});

let total = 0, conRol = 0, cambiados = 0, quitados = 0, sinCambio = 0, errores = 0;
let page;
do {
  const res = await admin.auth().listUsers(1000, page);
  for (const u of res.users) {
    total++;
    const antes = u.customClaims || {};
    const nuevo = { ...antes };
    const rol = rolDe(u.uid);
    if (rol) { conRol++; nuevo.role = 'authenticated'; nuevo.portal_rol = rol; }
    else { delete nuevo.role; delete nuevo.portal_rol; }
    if (igual(ordenado(antes), ordenado(nuevo))) { sinCambio++; continue; }
    if (!rol) quitados++; else cambiados++;
    if (DRY) continue;
    try { await admin.auth().setCustomUserClaims(u.uid, Object.keys(nuevo).length ? nuevo : null); }
    catch (e) { errores++; console.error('No se pudo actualizar una cuenta:', e.code || e.message); }
  }
  page = res.pageToken;
} while (page);

console.log(`${DRY ? '[prueba] ' : ''}Cuentas: ${total} · con rol del portal: ${conRol} · marcadas/actualizadas: ${cambiados} · marcas quitadas: ${quitados} · sin cambios: ${sinCambio} · errores: ${errores}`);
// Cerrar la conexión a la base: si queda abierta, la tarea no termina y GitHub la cancela a los 5 minutos.
await admin.app().delete();
process.exit(errores ? 1 : 0);
