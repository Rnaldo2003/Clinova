// Validaciones que comparten varias rutas

// "AAAA-MM-DD" de un día que existe (rechaza 2026-02-30)
function esFecha(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) return false;
  const d = new Date(v + 'T12:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// Hoy en la hora local de la clínica
function hoyISO(sumarDias = 0) {
  const d = new Date();
  d.setDate(d.getDate() + sumarDias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Texto recortado; null si viene vacío
const texto = (v, max = 255) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

// Número de identificación válido (entero positivo)
const esId = (v) => Number.isInteger(Number(v)) && Number(v) > 0;

// Devuelve el paciente activo, o null
async function pacienteActivo(db, id) {
  if (!esId(id)) return null;
  const [[p]] = await db.query('SELECT id, nombres, apellidos FROM pacientes WHERE id = ? AND activo = 1', [id]);
  return p || null;
}

// Deshace una transacción dentro de un catch. Nunca lanza: si la conexión se perdió, la descarta
// para que no vuelva al pool a medias (un error aquí detendría toda la API).
async function deshacer(conn) {
  if (!conn) return;
  try { await conn.rollback(); } catch { conn.destroy(); }
}

module.exports = { esFecha, hoyISO, texto, esId, pacienteActivo, deshacer };
