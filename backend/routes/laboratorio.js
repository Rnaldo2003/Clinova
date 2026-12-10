// LABORATORIO: órdenes y resultados  ->  /api/laboratorio
//   Solicitada -> En proceso -> Lista -> Entregada (el médico la revisó; desde ahí la ve el paciente)
const router = require('express').Router();
const pool = require('../db');
const { deshacer } = require('../utiles');
const { requirePermiso, puede } = require('../permisos');
const { notificar, notificarRoles } = require('../services/notificar');

router.use(requirePermiso('labVer'));

const CONSULTA = `SELECT o.id, o.consulta_id, o.paciente_id, o.medico_id, o.estudio, o.estado, o.fecha_solicitud, o.fecha_resultado,
         CONCAT(p.nombres,' ',p.apellidos) AS paciente, p.expediente_no, p.sexo,
         TIMESTAMPDIFF(YEAR, p.fecha_nacimiento, CURDATE()) AS edad,
         CONCAT(u.nombres,' ',u.apellidos) AS medico
    FROM ordenes_laboratorio o
    JOIN pacientes p ON p.id = o.paciente_id
    JOIN usuarios u ON u.id = o.medico_id`;

async function buscarOrden(id) {
  const [[o]] = await pool.query(`${CONSULTA} WHERE o.id = ?`, [id]);
  return o || null;
}

// Lista. Filtros: ?paciente_id ?estado ?q (paciente o estudio)
router.get('/', async (req, res, next) => {
  try {
    const where = [], params = [];
    if (req.query.paciente_id) { where.push('o.paciente_id = ?'); params.push(req.query.paciente_id); }
    if (req.query.estado)      { where.push('o.estado = ?');      params.push(req.query.estado); }
    if (req.query.q) {
      const q = `%${req.query.q}%`;
      where.push("(CONCAT(p.nombres,' ',p.apellidos) LIKE ? OR o.estudio LIKE ?)");
      params.push(q, q);
    }
    const [rows] = await pool.query(
      `${CONSULTA} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.fecha_solicitud DESC, o.id DESC LIMIT 300`, params);
    res.json(rows);
  } catch (e) { next(e); }
});

// Una orden con sus resultados
router.get('/:id', async (req, res, next) => {
  try {
    const o = await buscarOrden(req.params.id);
    if (!o) return res.status(404).json({ error: 'Orden no encontrada' });
    res.locals.expedienteId = o.paciente_id;
    const [resultados] = await pool.query(
      'SELECT id, parametro, valor, unidad, rango_referencia FROM resultados_laboratorio WHERE orden_id = ? ORDER BY id', [o.id]);
    res.json({ ...o, resultados });
  } catch (e) { next(e); }
});

// Pedir estudios (se crea una orden por estudio). Body: { paciente_id, consulta_id?, estudios: ['Hemograma', ...], medico_id? }
router.post('/', requirePermiso('labOrdenar'), async (req, res, next) => {
  const b = req.body;
  const estudios = [...new Set((Array.isArray(b.estudios) ? b.estudios : []).map((e) => String(e || '').trim()).filter(Boolean))];
  if (!b.paciente_id) return res.status(400).json({ error: 'paciente_id es obligatorio' });
  if (!estudios.length) return res.status(400).json({ error: 'Agrega al menos un estudio' });
  if (estudios.length > 15) return res.status(400).json({ error: 'Máximo 15 estudios por orden' });
  let conn;
  try {
    const [[p]] = await pool.query('SELECT nombres, apellidos FROM pacientes WHERE id = ? AND activo = 1', [b.paciente_id]);
    if (!p) return res.status(404).json({ error: 'Paciente no encontrado' });
    if (b.consulta_id) {
      const [[k]] = await pool.query('SELECT paciente_id FROM consultas WHERE id = ?', [b.consulta_id]);
      if (!k || k.paciente_id !== Number(b.paciente_id)) return res.status(400).json({ error: 'La consulta no existe o es de otro paciente' });
    }
    const medicoId = req.usuario.rol === 'medico' ? req.usuario.id : (b.medico_id || req.usuario.id);
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const ids = [];
    for (const estudio of estudios) {
      const [r] = await conn.query(
        'INSERT INTO ordenes_laboratorio (consulta_id, paciente_id, medico_id, estudio) VALUES (?,?,?,?)',
        [b.consulta_id || null, b.paciente_id, medicoId, estudio]);
      ids.push(r.insertId);
    }
    await conn.commit();
    await notificarRoles(['laboratorio'], {
      tipo: 'Tarea', titulo: 'Nueva orden de laboratorio',
      descripcion: `${p.nombres} ${p.apellidos} · ${estudios.join(', ')}`.slice(0, 255), datos: { orden_id: ids[0] },
    });
    res.status(201).json({ ids, mensaje: 'Orden creada' });
  } catch (e) {
    await deshacer(conn);
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'El paciente, médico o consulta no existe' });
    next(e);
  } finally { if (conn) conn.release(); }
});

// Cambiar estado. Cada paso solo se permite desde el anterior.
const PASOS = {
  'En proceso': { desde: ['Solicitada'], permiso: 'labResultados' },
  Entregada:    { desde: ['Lista'], permiso: 'labOrdenar' },
  Cancelada:    { desde: ['Solicitada', 'En proceso'], permiso: 'labOrdenar' },
};
router.patch('/:id/estado', async (req, res, next) => {
  try {
    const paso = PASOS[req.body.estado];
    if (!paso) return res.status(400).json({ error: 'estado inválido', permitidos: Object.keys(PASOS) });
    if (!puede(req.usuario, paso.permiso)) return res.status(403).json({ error: 'Tu rol no tiene permiso para esta acción' });
    // La condición va en el UPDATE para que dos personas a la vez no se pisen
    const [r] = await pool.query(
      'UPDATE ordenes_laboratorio SET estado = ? WHERE id = ? AND estado IN (?)', [req.body.estado, req.params.id, paso.desde]);
    if (!r.affectedRows) {
      const o = await buscarOrden(req.params.id);
      if (!o) return res.status(404).json({ error: 'Orden no encontrada' });
      return res.status(409).json({ error: `La orden está "${o.estado}" y no puede pasar a "${req.body.estado}"` });
    }
    if (req.body.estado === 'Entregada') await require('../services/automatizaciones').avisoResultado(req.params.id);
    res.json({ mensaje: 'Estado actualizado', estado: req.body.estado });
  } catch (e) { next(e); }
});

// Guardar resultados. Body: { resultados: [{ parametro, valor, unidad?, rango_referencia? }], finalizar? }
// Con finalizar = true la orden queda "Lista" y se avisa al médico.
router.put('/:id/resultados', requirePermiso('labResultados'), async (req, res, next) => {
  const filas = (Array.isArray(req.body.resultados) ? req.body.resultados : [])
    .filter((f) => f && String(f.parametro || '').trim() && String(f.valor ?? '').trim());
  if (!filas.length) return res.status(400).json({ error: 'Escribe al menos un parámetro con su valor' });
  if (filas.length > 60) return res.status(400).json({ error: 'Máximo 60 parámetros por orden' });
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [[o]] = await conn.query('SELECT * FROM ordenes_laboratorio WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!o || ['Entregada', 'Cancelada'].includes(o.estado)) {
      await conn.rollback();
      return o ? res.status(409).json({ error: `La orden está "${o.estado}" y ya no admite cambios` })
        : res.status(404).json({ error: 'Orden no encontrada' });
    }
    await conn.query('DELETE FROM resultados_laboratorio WHERE orden_id = ?', [o.id]);
    for (const f of filas) {
      await conn.query(
        'INSERT INTO resultados_laboratorio (orden_id, parametro, valor, unidad, rango_referencia) VALUES (?,?,?,?,?)',
        [o.id, String(f.parametro).trim(), String(f.valor).trim(), f.unidad || null, f.rango_referencia || null]);
    }
    // Una orden que ya estaba "Lista" sigue así al corregirla
    const finalizar = Boolean(req.body.finalizar) || o.estado === 'Lista';
    await conn.query(
      `UPDATE ordenes_laboratorio SET estado = ?, fecha_resultado = ${finalizar ? 'NOW()' : 'NULL'} WHERE id = ?`,
      [finalizar ? 'Lista' : 'En proceso', o.id]);
    await conn.commit();
    if (finalizar && o.estado !== 'Lista') {
      const info = await buscarOrden(o.id);
      await notificar([o.medico_id], {
        tipo: 'Resultado', titulo: 'Resultado de laboratorio listo',
        descripcion: `${info.paciente} · ${o.estudio}`.slice(0, 255), datos: { orden_id: o.id, paciente_id: o.paciente_id },
      });
    }
    res.json({ mensaje: finalizar ? 'Resultados listos' : 'Avance guardado', estado: finalizar ? 'Lista' : 'En proceso' });
  } catch (e) {
    await deshacer(conn);
    next(e);
  } finally { if (conn) conn.release(); }
});

module.exports = router;
