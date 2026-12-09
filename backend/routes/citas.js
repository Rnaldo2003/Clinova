// Rutas de CITAS (agenda)  ->  /api/citas
const router = require('express').Router();
const pool = require('../db');
const { notificar } = require('../services/notificar');
const { horariosLibres } = require('../services/clinica');
const { avisoCita } = require('../services/automatizaciones');
const { esFecha, esId } = require('../utiles');

const ESTADOS = ['Pendiente', 'Confirmada', 'En espera', 'En consulta', 'Atendida', 'Cancelada', 'No asistio'];
const TIPOS = ['Consulta general', 'Control', 'Seguimiento', 'Primera consulta', 'Resultado de laboratorio', 'Otro'];

// Devuelve el id de otra cita activa del médico cuyo horario se cruce (sin hora de fin se asumen 30 min)
async function buscarChoque(b, excluirId = 0) {
  const fin = b.hora_fin || null;
  const [rows] = await pool.query(
    `SELECT id FROM citas
      WHERE medico_id = ? AND fecha = ? AND id <> ? AND estado NOT IN ('Cancelada','No asistio')
        AND hora_inicio < COALESCE(CAST(? AS TIME), ADDTIME(CAST(? AS TIME), '00:30:00'))
        AND COALESCE(hora_fin, ADDTIME(hora_inicio, '00:30:00')) > CAST(? AS TIME)
      LIMIT 1`,
    [b.medico_id, b.fecha, excluirId, fin, b.hora_inicio, b.hora_inicio]);
  return rows.length ? rows[0].id : null;
}

// Listar citas. Filtros opcionales: ?fecha=YYYY-MM-DD  ?medico_id=1  ?estado=Confirmada
router.get('/', async (req, res, next) => {
  try {
    const where = [];
    const params = [];
    if (req.query.fecha)     { where.push('c.fecha = ?');     params.push(req.query.fecha); }
    if (req.query.desde)     { where.push('c.fecha >= ?');    params.push(req.query.desde); }
    if (req.query.hasta)     { where.push('c.fecha <= ?');    params.push(req.query.hasta); }
    if (req.query.paciente_id) { where.push('c.paciente_id = ?'); params.push(req.query.paciente_id); }
    if (req.query.medico_id) { where.push('c.medico_id = ?'); params.push(req.query.medico_id); }
    if (req.query.estado)    { where.push('c.estado = ?');    params.push(req.query.estado); }
    const filtro = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const [rows] = await pool.query(
      `SELECT c.id, DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha, c.hora_inicio, c.hora_fin, c.tipo, c.estado, c.motivo, c.servicio_id,
              c.medico_id, p.expediente_no, p.id AS paciente_id, CONCAT(p.nombres,' ',p.apellidos) AS paciente,
              TIMESTAMPDIFF(YEAR, p.fecha_nacimiento, CURDATE()) AS edad,
              CONCAT(u.nombres,' ',u.apellidos) AS medico
         FROM citas c
         JOIN pacientes p ON p.id = c.paciente_id
         JOIN usuarios  u ON u.id = c.medico_id
         ${filtro}
        ORDER BY c.fecha, c.hora_inicio`,
      params
    );
    res.json(rows);
  } catch (e) { next(e); }
});

// Horarios libres de un médico. ?medico_id=&fecha=AAAA-MM-DD&duracion=&excluir=<id de la cita que se mueve>
router.get('/disponibilidad', async (req, res, next) => {
  try {
    const { medico_id, fecha, duracion, excluir } = req.query;
    if (!esId(medico_id) || !esFecha(fecha)) return res.status(400).json({ error: 'medico_id y fecha son obligatorios' });
    res.json(await horariosLibres(medico_id, fecha, { duracion, excluir }));
  } catch (e) { next(e); }
});

// Una cita por id
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha,
              CONCAT(p.nombres,' ',p.apellidos) AS paciente, p.expediente_no,
              CONCAT(u.nombres,' ',u.apellidos) AS medico
         FROM citas c JOIN pacientes p ON p.id = c.paciente_id JOIN usuarios u ON u.id = c.medico_id
        WHERE c.id = ?`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Cita no encontrada' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// Editar o reprogramar una cita (valida choques de horario sin contarse a sí misma)
// Body: { paciente_id, medico_id, fecha, hora_inicio, hora_fin?, tipo?, motivo?, notas?, servicio_id? }
router.put('/:id', async (req, res, next) => {
  try {
    const b = req.body;
    if (!b.paciente_id || !b.medico_id || !b.fecha || !b.hora_inicio) {
      return res.status(400).json({ error: 'paciente_id, medico_id, fecha y hora_inicio son obligatorios' });
    }
    if (b.tipo && !TIPOS.includes(b.tipo)) return res.status(400).json({ error: 'tipo inválido', permitidos: TIPOS });
    if (b.hora_fin && b.hora_fin <= b.hora_inicio) return res.status(400).json({ error: 'La hora de fin debe ser después de la hora de inicio' });
    const choque = await buscarChoque(b, req.params.id);
    if (choque) return res.status(409).json({ error: 'El médico ya tiene una cita a esa hora', cita_id: choque });
    const [[antes]] = await pool.query(
      "SELECT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, TIME_FORMAT(hora_inicio, '%H:%i') AS hora, estado FROM citas WHERE id = ?", [req.params.id]);
    const [r] = await pool.query(
      // Si cambia el día, la hora o el paciente, hay que volver a avisar (va primero: aún compara con los datos viejos)
      `UPDATE citas SET recordatorio_enviado = IF(fecha = ? AND hora_inicio = CAST(? AS TIME) AND paciente_id = ?, recordatorio_enviado, NULL),
          paciente_id=?, medico_id=?, servicio_id=?, fecha=?, hora_inicio=?, hora_fin=?, tipo=?, motivo=?, notas=?
        WHERE id=?`,
      [b.fecha, b.hora_inicio, b.paciente_id,
       b.paciente_id, b.medico_id, b.servicio_id || null, b.fecha, b.hora_inicio, b.hora_fin || null,
       b.tipo || 'Consulta general', b.motivo || null, b.notas || null, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Cita no encontrada' });
    if (antes && !['Cancelada', 'Atendida', 'No asistio'].includes(antes.estado)
        && (antes.fecha !== b.fecha || antes.hora !== String(b.hora_inicio).slice(0, 5))) await avisoCita(req.params.id, 'reprogramada');
    res.json({ mensaje: 'Cita actualizada' });
  } catch (e) {
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'El paciente, médico o servicio no existe' });
    next(e);
  }
});

// Crear cita
router.post('/', async (req, res, next) => {
  try {
    const b = req.body;
    if (!b.paciente_id || !b.medico_id || !b.fecha || !b.hora_inicio) {
      return res.status(400).json({ error: 'paciente_id, medico_id, fecha y hora_inicio son obligatorios' });
    }
    if (b.tipo && !TIPOS.includes(b.tipo)) {
      return res.status(400).json({ error: 'tipo inválido', permitidos: TIPOS });
    }
    if (b.estado && !ESTADOS.includes(b.estado)) {
      return res.status(400).json({ error: 'estado inválido', permitidos: ESTADOS });
    }

    if (b.hora_fin && b.hora_fin <= b.hora_inicio) return res.status(400).json({ error: 'La hora de fin debe ser después de la hora de inicio' });
    const choque = await buscarChoque(b);
    if (choque) {
      return res.status(409).json({ error: 'El médico ya tiene una cita a esa hora', cita_id: choque });
    }

    const [r] = await pool.query(
      `INSERT INTO citas (clinica_id, paciente_id, medico_id, servicio_id, fecha, hora_inicio, hora_fin, tipo, estado, motivo)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [b.clinica_id || 1, b.paciente_id, b.medico_id, b.servicio_id || null, b.fecha, b.hora_inicio,
       b.hora_fin || null, b.tipo || 'Consulta general', b.estado || 'Pendiente', b.motivo || null]
    );
    // Aviso al médico (MongoDB)
    const [[p]] = await pool.query('SELECT nombres, apellidos FROM pacientes WHERE id = ?', [b.paciente_id]);
    await notificar([b.medico_id], {
      tipo: 'Cita',
      titulo: 'Nueva cita agendada',
      descripcion: `${p ? p.nombres + ' ' + p.apellidos : 'Paciente'} · ${b.fecha} ${String(b.hora_inicio).slice(0, 5)}`,
      datos: { cita_id: r.insertId },
    });
    if (!['Cancelada', 'Atendida', 'No asistio', 'En consulta', 'En espera'].includes(b.estado)) await avisoCita(r.insertId, 'agendada');
    res.status(201).json({ id: r.insertId, mensaje: 'Cita creada' });
  } catch (e) {
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'El paciente, médico o servicio no existe' });
    next(e);
  }
});

// Cambiar solo el estado de una cita (ej. Confirmada -> En consulta)
router.patch('/:id/estado', async (req, res, next) => {
  try {
    const { estado } = req.body;
    if (!ESTADOS.includes(estado)) {
      return res.status(400).json({ error: 'estado inválido', permitidos: ESTADOS });
    }
    const [[previa]] = await pool.query('SELECT estado FROM citas WHERE id = ?', [req.params.id]);
    const [r] = await pool.query('UPDATE citas SET estado = ? WHERE id = ?', [estado, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Cita no encontrada' });
    if (previa && previa.estado !== estado && ['Confirmada', 'Cancelada'].includes(estado)) {
      await avisoCita(req.params.id, estado === 'Confirmada' ? 'confirmada' : 'cancelada');
    }

    // Cuando el paciente llega (En espera), se avisa al médico
    if (estado === 'En espera') {
      const [[c]] = await pool.query(
        `SELECT c.medico_id, c.hora_inicio, CONCAT(p.nombres,' ',p.apellidos) AS paciente
           FROM citas c JOIN pacientes p ON p.id = c.paciente_id WHERE c.id = ?`, [req.params.id]);
      if (c) await notificar([c.medico_id], {
        tipo: 'Cita', titulo: `${c.paciente} está en sala de espera`,
        descripcion: `Cita de las ${String(c.hora_inicio).slice(0, 5)}`, datos: { cita_id: Number(req.params.id) },
      });
    }
    res.json({ mensaje: 'Estado actualizado', estado });
  } catch (e) { next(e); }
});

module.exports = router;
