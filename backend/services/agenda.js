// Reservar un horario sin que dos personas ocupen el mismo a la vez
const pool = require('../db');
const { deshacer } = require('../utiles');

// Motivo por el que no se puede guardar la cita: se responde tal cual a quien la pidió
class Rechazo extends Error {
  constructor(status, error, extra = {}) {
    super(error);
    this.status = status;
    this.cuerpo = { error, ...extra };
  }
}

// Ejecuta tarea(conn, medicoId) en una transacción con la agenda del médico bloqueada:
// las demás reservas con ese médico esperan, así que entre comprobar y guardar nadie se cuela.
// Todo lo que lea o cambie la tarea debe usar conn. Si lanza un error, no queda nada guardado.
async function conAgenda(medicoId, tarea) {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [[m]] = await conn.query('SELECT id FROM usuarios WHERE id = ? FOR UPDATE', [medicoId]);
    if (!m) throw new Rechazo(400, 'El paciente, médico o servicio no existe');
    const r = await tarea(conn, m.id);
    await conn.commit();
    return r;
  } catch (e) {
    await deshacer(conn);
    throw e;
  } finally { if (conn) conn.release(); }
}

// Devuelve el id de otra cita activa del médico cuyo horario se cruce (sin hora de fin se asumen 30 min)
async function buscarChoque(conn, { medico_id, fecha, hora_inicio, hora_fin }, excluirId = 0) {
  const [rows] = await conn.query(
    `SELECT id FROM citas
      WHERE medico_id = ? AND fecha = ? AND id <> ? AND estado NOT IN ('Cancelada','No asistio')
        AND hora_inicio < COALESCE(CAST(? AS TIME), ADDTIME(CAST(? AS TIME), '00:30:00'))
        AND COALESCE(hora_fin, ADDTIME(hora_inicio, '00:30:00')) > CAST(? AS TIME)
      LIMIT 1`,
    [medico_id, fecha, excluirId, hora_fin || null, hora_inicio, hora_inicio]);
  return rows.length ? rows[0].id : null;
}

module.exports = { Rechazo, conAgenda, buscarChoque };
