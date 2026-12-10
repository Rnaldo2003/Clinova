// CONSULTAS médicas  ->  /api/consultas
const router = require('express').Router();
const pool = require('../db');
const { requireRol } = require('../middleware/auth');
const { esFecha, hoyISO, texto, deshacer } = require('../utiles');

const PUEDEN_EDITAR = requireRol('medico', 'admin', 'superadmin');

// Listar. Filtros: ?paciente_id ?medico_id ?desde=AAAA-MM-DD ?hasta ?q (diagnóstico, paciente o CIE-10)
router.get('/', async (req, res, next) => {
  try {
    const where = [], params = [];
    if (req.query.paciente_id) { where.push('c.paciente_id = ?'); params.push(req.query.paciente_id); }
    if (req.query.medico_id)   { where.push('c.medico_id = ?');   params.push(req.query.medico_id); }
    if (req.query.desde)       { where.push('DATE(c.fecha) >= ?'); params.push(req.query.desde); }
    if (req.query.hasta)       { where.push('DATE(c.fecha) <= ?'); params.push(req.query.hasta); }
    if (req.query.q) {
      const q = `%${req.query.q}%`;
      where.push("(c.diagnostico LIKE ? OR c.cie10 LIKE ? OR CONCAT(p.nombres,' ',p.apellidos) LIKE ? OR c.motivo LIKE ?)");
      params.push(q, q, q, q);
    }
    const [rows] = await pool.query(
      `SELECT c.id, c.fecha, c.motivo, c.diagnostico, c.cie10, c.cita_id,
              c.paciente_id, CONCAT(p.nombres,' ',p.apellidos) AS paciente, p.expediente_no,
              c.medico_id, CONCAT(u.nombres,' ',u.apellidos) AS medico,
              (SELECT COUNT(*) FROM recetas r WHERE r.consulta_id = c.id AND r.anulada_en IS NULL) AS recetas
         FROM consultas c
         JOIN pacientes p ON p.id = c.paciente_id
         JOIN usuarios u ON u.id = c.medico_id
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY c.fecha DESC LIMIT 300`, params);
    res.json(rows);
  } catch (e) { next(e); }
});

// Una consulta completa, con sus recetas (las anuladas, solo con ?anuladas=1)
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, CONCAT(p.nombres,' ',p.apellidos) AS paciente, p.expediente_no,
              CONCAT(u.nombres,' ',u.apellidos) AS medico
         FROM consultas c JOIN pacientes p ON p.id = c.paciente_id JOIN usuarios u ON u.id = c.medico_id
        WHERE c.id = ?`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Consulta no encontrada' });
    res.locals.expedienteId = rows[0].paciente_id;
    const [recetas] = await pool.query(
      `SELECT id, fecha, notas, anulada_en FROM recetas
        WHERE consulta_id = ? ${req.query.anuladas === '1' ? '' : 'AND anulada_en IS NULL'}`, [req.params.id]);
    for (const r of recetas) {
      [r.items] = await pool.query('SELECT * FROM receta_items WHERE receta_id = ?', [r.id]);
    }
    res.json({ ...rows[0], recetas });
  } catch (e) { next(e); }
});

function datosConsulta(b) {
  return [b.motivo || null, b.historia || null, b.exploracion || null, b.diagnostico || null,
          b.cie10 ? String(b.cie10).toUpperCase().slice(0, 10) : null, b.tratamiento || null, b.indicaciones || null];
}

// Registrar consulta. Si viene cita_id, la cita pasa a "Atendida".
// Si viene receta, se guarda junto con la consulta: o quedan las dos o ninguna.
// Body: { paciente_id, cita_id?, medico_id? (solo admin), motivo, historia, exploracion, diagnostico, cie10, tratamiento, indicaciones,
//         receta?: { notas?, items: [{ medicamento, dosis?, frecuencia?, duracion?, indicaciones? }] } }
router.post('/', PUEDEN_EDITAR, async (req, res, next) => {
  const b = req.body;
  if (!b.paciente_id) return res.status(400).json({ error: 'paciente_id es obligatorio' });
  if (!b.motivo && !b.diagnostico) return res.status(400).json({ error: 'Escribe al menos el motivo o el diagnóstico' });
  const items = ((b.receta && Array.isArray(b.receta.items)) ? b.receta.items : [])
    .filter((i) => i && String(i.medicamento || '').trim());
  if (items.length > 20) return res.status(400).json({ error: 'Máximo 20 medicamentos por receta' });
  let conn;
  try {
    conn = await pool.getConnection();
    let cita = null;
    if (b.cita_id) {
      [[cita]] = await conn.query('SELECT paciente_id, medico_id FROM citas WHERE id = ?', [b.cita_id]);
      if (!cita || cita.paciente_id !== Number(b.paciente_id)) {
        return res.status(400).json({ error: 'La cita no existe o es de otro paciente' });
      }
    }
    // El médico es quien inicia sesión; si registra un admin, se usa el indicado o el de la cita
    const medicoId = req.usuario.rol === 'medico' ? req.usuario.id : (b.medico_id || (cita && cita.medico_id) || req.usuario.id);
    // Control pendiente que deja el médico (se guarda junto con la consulta)
    const seg = b.seguimiento && b.seguimiento.fecha_programada ? b.seguimiento : null;
    if (seg && (!esFecha(seg.fecha_programada) || seg.fecha_programada < hoyISO())) {
      return res.status(400).json({ error: 'La fecha del seguimiento debe ser de hoy en adelante' });
    }
    await conn.beginTransaction();
    const [r] = await conn.query(
      `INSERT INTO consultas (cita_id, paciente_id, medico_id, motivo, historia, exploracion, diagnostico, cie10, tratamiento, indicaciones)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [b.cita_id || null, b.paciente_id, medicoId, ...datosConsulta(b)]);
    if (b.cita_id) await conn.query("UPDATE citas SET estado = 'Atendida' WHERE id = ?", [b.cita_id]);
    let recetaId = null;
    if (items.length) {
      const [rx] = await conn.query(
        'INSERT INTO recetas (consulta_id, paciente_id, medico_id, notas) VALUES (?,?,?,?)',
        [r.insertId, b.paciente_id, medicoId, b.receta.notas || null]);
      recetaId = rx.insertId;
      for (const i of items) {
        await conn.query(
          'INSERT INTO receta_items (receta_id, medicamento, dosis, frecuencia, duracion, indicaciones) VALUES (?,?,?,?,?,?)',
          [recetaId, String(i.medicamento).trim(), i.dosis || null, i.frecuencia || null, i.duracion || null, i.indicaciones || null]);
      }
    }
    if (seg) {
      await conn.query(
        'INSERT INTO seguimientos (paciente_id, medico_id, consulta_id, descripcion, fecha_programada) VALUES (?,?,?,?,?)',
        [b.paciente_id, medicoId, r.insertId, texto(seg.descripcion) || texto(`Control: ${b.diagnostico || b.motivo}`), seg.fecha_programada]);
    }
    await conn.commit();
    res.status(201).json({ id: r.insertId, receta_id: recetaId, mensaje: 'Consulta registrada' });
  } catch (e) {
    await deshacer(conn);
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'El paciente, médico o cita no existe' });
    next(e);
  } finally { if (conn) conn.release(); }
});

// Editar consulta (solo el médico que la hizo o un admin)
router.put('/:id', PUEDEN_EDITAR, async (req, res, next) => {
  try {
    const [[c]] = await pool.query('SELECT medico_id FROM consultas WHERE id = ?', [req.params.id]);
    if (!c) return res.status(404).json({ error: 'Consulta no encontrada' });
    if (req.usuario.rol === 'medico' && c.medico_id !== req.usuario.id) {
      return res.status(403).json({ error: 'Solo el médico que hizo la consulta puede editarla' });
    }
    await pool.query(
      `UPDATE consultas SET motivo=?, historia=?, exploracion=?, diagnostico=?, cie10=?, tratamiento=?, indicaciones=?
        WHERE id=?`, [...datosConsulta(req.body), req.params.id]);
    res.json({ mensaje: 'Consulta actualizada' });
  } catch (e) { next(e); }
});

module.exports = router;
