// CONSTANCIAS, INCAPACIDADES y REFERENCIAS a especialistas  ->  /api/certificados
const router = require('express').Router();
const pool = require('../db');
const { requirePermiso } = require('../permisos');
const { esFecha, texto, esId, pacienteActivo } = require('../utiles');
const { datosConstancia, datosReferencia } = require('../services/certificados');

const ESTADOS_REF = ['Enviada', 'Aceptada', 'Atendida', 'Cerrada'];

// Todo lo emitido. Filtro: ?paciente_id
router.get('/', async (req, res, next) => {
  try {
    const filtro = req.query.paciente_id ? { paciente_id: req.query.paciente_id } : {};
    const [constancias, referencias] = await Promise.all([datosConstancia(filtro), datosReferencia(filtro)]);
    res.json({ constancias, referencias });
  } catch (e) { next(e); }
});

// Quién firma: el médico que inicia sesión; si es un admin, debe elegir un médico
async function medicoQueFirma(req) {
  if (req.usuario.rol === 'medico') return req.usuario.id;
  if (!esId(req.body.medico_id)) return null;
  const [[m]] = await pool.query(
    "SELECT u.id FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ? AND r.nombre = 'medico' AND u.activo = 1",
    [req.body.medico_id]);
  return m ? m.id : null;
}

// Body: { paciente_id, tipo: 'Constancia'|'Incapacidad', desde, hasta, motivo, medico_id? }
router.post('/constancias', requirePermiso('certEmitir'), async (req, res, next) => {
  try {
    const b = req.body;
    if (!['Constancia', 'Incapacidad'].includes(b.tipo)) return res.status(400).json({ error: 'Elige constancia o incapacidad' });
    if (!esFecha(b.desde) || !esFecha(b.hasta)) return res.status(400).json({ error: 'Las fechas no son válidas' });
    if (b.hasta < b.desde) return res.status(400).json({ error: 'La fecha final no puede ser anterior a la inicial' });
    if ((new Date(b.hasta) - new Date(b.desde)) / 86400000 > 365) return res.status(400).json({ error: 'El periodo no puede pasar de un año' });
    if (!texto(b.motivo)) return res.status(400).json({ error: 'Escribe el motivo' });
    if (!(await pacienteActivo(pool, b.paciente_id))) return res.status(404).json({ error: 'Paciente no encontrado' });
    const medicoId = await medicoQueFirma(req);
    if (!medicoId) return res.status(400).json({ error: 'Elige el médico que firma' });
    const [r] = await pool.query(
      'INSERT INTO constancias (paciente_id, medico_id, tipo, desde, hasta, motivo) VALUES (?,?,?,?,?,?)',
      [b.paciente_id, medicoId, b.tipo, b.desde, b.hasta, texto(b.motivo, 500)]);
    res.status(201).json({ id: r.insertId, mensaje: `${b.tipo} emitida` });
  } catch (e) { next(e); }
});

// Body: { paciente_id, especialidad_destino, motivo, medico_id? }
router.post('/referencias', requirePermiso('certEmitir'), async (req, res, next) => {
  try {
    const b = req.body;
    if (!texto(b.especialidad_destino, 100)) return res.status(400).json({ error: 'Escribe a qué especialidad se refiere' });
    if (!texto(b.motivo)) return res.status(400).json({ error: 'Escribe el motivo' });
    if (!(await pacienteActivo(pool, b.paciente_id))) return res.status(404).json({ error: 'Paciente no encontrado' });
    const medicoId = await medicoQueFirma(req);
    if (!medicoId) return res.status(400).json({ error: 'Elige el médico que firma' });
    const [r] = await pool.query(
      'INSERT INTO referencias (paciente_id, medico_id, especialidad_destino, motivo) VALUES (?,?,?,?)',
      [b.paciente_id, medicoId, texto(b.especialidad_destino, 100), texto(b.motivo, 2000)]);
    res.status(201).json({ id: r.insertId, mensaje: 'Referencia emitida' });
  } catch (e) { next(e); }
});

router.patch('/referencias/:id/estado', requirePermiso('certEmitir'), async (req, res, next) => {
  try {
    if (!ESTADOS_REF.includes(req.body.estado)) return res.status(400).json({ error: 'estado inválido', permitidos: ESTADOS_REF });
    const [r] = await pool.query('UPDATE referencias SET estado = ? WHERE id = ?', [req.body.estado, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Referencia no encontrada' });
    res.json({ mensaje: 'Estado actualizado', estado: req.body.estado });
  } catch (e) { next(e); }
});

module.exports = router;
