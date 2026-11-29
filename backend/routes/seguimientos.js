// SEGUIMIENTOS: "volver en 15 días", "llamar para revisar la presión"…  ->  /api/seguimientos
const router = require('express').Router();
const pool = require('../db');
const { requirePermiso } = require('../permisos');
const { esFecha, hoyISO, texto, pacienteActivo } = require('../utiles');

const ESTADOS = ['Pendiente', 'Completado', 'Cancelado'];

// Lista. Filtros: ?estado ?paciente_id ?medico_id ?vencidos=1 (pendientes de hoy o antes)
router.get('/', async (req, res, next) => {
  try {
    const where = [], params = [];
    if (req.query.estado)      { where.push('s.estado = ?');      params.push(req.query.estado); }
    if (req.query.paciente_id) { where.push('s.paciente_id = ?'); params.push(req.query.paciente_id); }
    if (req.query.medico_id)   { where.push('s.medico_id = ?');   params.push(req.query.medico_id); }
    if (req.query.vencidos)    { where.push("s.estado = 'Pendiente' AND s.fecha_programada <= ?"); params.push(hoyISO()); }
    const [rows] = await pool.query(
      `SELECT s.id, s.paciente_id, s.medico_id, s.consulta_id, s.descripcion, s.fecha_programada, s.estado, s.creado_en,
              CONCAT(p.nombres,' ',p.apellidos) AS paciente, p.expediente_no, p.telefono,
              CONCAT(u.nombres,' ',u.apellidos) AS medico,
              (SELECT MIN(c.fecha) FROM citas c WHERE c.paciente_id = s.paciente_id AND c.fecha >= CURDATE()
                  AND c.estado IN ('Pendiente','Confirmada','En espera')) AS proxima_cita
         FROM seguimientos s
         JOIN pacientes p ON p.id = s.paciente_id AND p.activo = 1
         LEFT JOIN usuarios u ON u.id = s.medico_id
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY FIELD(s.estado,'Pendiente','Completado','Cancelado'), s.fecha_programada, s.id LIMIT 300`, params);
    res.json(rows);
  } catch (e) { next(e); }
});

function validar(b) {
  if (!texto(b.descripcion)) return 'Escribe qué hay que revisar';
  if (!esFecha(b.fecha_programada)) return 'Elige una fecha válida';
  return null;
}

// Crear. Body: { paciente_id, descripcion, fecha_programada, consulta_id? }
router.post('/', requirePermiso('segCrear'), async (req, res, next) => {
  try {
    const b = req.body;
    const error = validar(b) || (b.fecha_programada < hoyISO() ? 'La fecha no puede ser anterior a hoy' : null);
    if (error) return res.status(400).json({ error });
    if (!(await pacienteActivo(pool, b.paciente_id))) return res.status(404).json({ error: 'Paciente no encontrado' });
    let medicoId = req.usuario.rol === 'medico' ? req.usuario.id : null;
    if (b.consulta_id) {
      const [[k]] = await pool.query('SELECT paciente_id, medico_id FROM consultas WHERE id = ?', [b.consulta_id]);
      if (!k || k.paciente_id !== Number(b.paciente_id)) return res.status(400).json({ error: 'La consulta no existe o es de otro paciente' });
      medicoId = medicoId || k.medico_id;
    }
    const [r] = await pool.query(
      'INSERT INTO seguimientos (paciente_id, medico_id, consulta_id, descripcion, fecha_programada) VALUES (?,?,?,?,?)',
      [b.paciente_id, medicoId, b.consulta_id || null, texto(b.descripcion), b.fecha_programada]);
    res.status(201).json({ id: r.insertId, mensaje: 'Seguimiento creado' });
  } catch (e) { next(e); }
});

// Editar la descripción o la fecha de uno pendiente
router.put('/:id', requirePermiso('segCrear'), async (req, res, next) => {
  try {
    const error = validar(req.body);
    if (error) return res.status(400).json({ error });
    const [r] = await pool.query(
      "UPDATE seguimientos SET descripcion = ?, fecha_programada = ? WHERE id = ? AND estado = 'Pendiente'",
      [texto(req.body.descripcion), req.body.fecha_programada, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'No hay un seguimiento pendiente con ese número' });
    res.json({ mensaje: 'Seguimiento actualizado' });
  } catch (e) { next(e); }
});

// Marcar como hecho, cancelar o volver a pendiente
router.patch('/:id/estado', async (req, res, next) => {
  try {
    if (!ESTADOS.includes(req.body.estado)) return res.status(400).json({ error: 'estado inválido', permitidos: ESTADOS });
    const [r] = await pool.query('UPDATE seguimientos SET estado = ? WHERE id = ?', [req.body.estado, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Seguimiento no encontrado' });
    res.json({ mensaje: 'Estado actualizado', estado: req.body.estado });
  } catch (e) { next(e); }
});

module.exports = router;
