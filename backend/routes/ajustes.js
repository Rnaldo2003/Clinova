// AJUSTES de la clínica  ->  /api/ajustes
// Todo el personal puede leer los datos de la clínica; solo un administrador cambia algo.
const router = require('express').Router();
const pool = require('../db');
const { requirePermiso } = require('../permisos');
const { datosClinica, aMin } = require('../services/clinica');
const { texto, esId } = require('../utiles');

const soloAdmin = requirePermiso('ajustes');
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

router.get('/clinica', async (_req, res, next) => {
  try { res.json(await datosClinica()); } catch (e) { next(e); }
});

// Body: { nombre, ciudad?, direccion?, telefono?, apertura 'HH:MM', cierre 'HH:MM', intervalo, dias: [0..6] }
router.put('/clinica', soloAdmin, async (req, res, next) => {
  try {
    const b = req.body;
    const nombre = texto(b.nombre, 120);
    const intervalo = Number(b.intervalo);
    const dias = Array.isArray(b.dias) ? [...new Set(b.dias.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort() : [];
    if (!nombre) return res.status(400).json({ error: 'Escribe el nombre de la clínica' });
    if (!HORA.test(b.apertura) || !HORA.test(b.cierre)) return res.status(400).json({ error: 'Las horas deben tener el formato HH:MM' });
    if (![10, 15, 20, 30, 45, 60].includes(intervalo)) return res.status(400).json({ error: 'El intervalo debe ser de 10, 15, 20, 30, 45 o 60 minutos' });
    if (aMin(b.cierre) - aMin(b.apertura) < intervalo) return res.status(400).json({ error: 'La hora de cierre debe ser después de la de apertura' });
    if (!dias.length) return res.status(400).json({ error: 'Marca al menos un día de atención' });
    await pool.query(
      `UPDATE clinicas SET nombre=?, ciudad=?, direccion=?, telefono=?, hora_apertura=?, hora_cierre=?, intervalo_min=?, dias_atencion=? WHERE id = 1`,
      [nombre, texto(b.ciudad, 80), texto(b.direccion, 200), texto(b.telefono, 30), b.apertura, b.cierre, intervalo, dias.join(',')]);
    res.json({ mensaje: 'Datos de la clínica guardados' });
  } catch (e) { next(e); }
});

/* ---------- Servicios y precios ---------- */
router.get('/servicios', soloAdmin, async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, nombre, duracion_min, precio, activo FROM servicios ORDER BY activo DESC, nombre');
    res.json(rows);
  } catch (e) { next(e); }
});

// Devuelve los datos limpios, o responde con el error y devuelve null
function leerServicio(req, res) {
  const nombre = texto(req.body.nombre, 100);
  const duracion = Number(req.body.duracion_min);
  const precio = Number(req.body.precio);
  const error = !nombre ? 'Escribe el nombre del servicio'
    : !Number.isInteger(duracion) || duracion < 5 || duracion > 480 ? 'La duración debe estar entre 5 y 480 minutos'
    : req.body.precio === '' || req.body.precio === null || !Number.isFinite(precio) || precio < 0 || precio > 1000000 ? 'El precio debe ser un número entre 0 y 1,000,000'
    : null;
  if (error) { res.status(400).json({ error }); return null; }
  return { nombre, duracion, precio: Math.round(precio * 100) / 100 };
}
const repetido = async (tabla, nombre, id = 0) => {
  const [[f]] = await pool.query(`SELECT id FROM ${tabla} WHERE nombre = ? AND id <> ?`, [nombre, id]);
  return Boolean(f);
};

router.post('/servicios', soloAdmin, async (req, res, next) => {
  try {
    const s = leerServicio(req, res);
    if (!s) return;
    if (await repetido('servicios', s.nombre)) return res.status(409).json({ error: 'Ya hay un servicio con ese nombre' });
    const [r] = await pool.query('INSERT INTO servicios (clinica_id, nombre, duracion_min, precio) VALUES (1,?,?,?)', [s.nombre, s.duracion, s.precio]);
    res.status(201).json({ id: r.insertId, mensaje: 'Servicio creado' });
  } catch (e) { next(e); }
});

// Un servicio no se borra (hay citas que lo usan): se desactiva con activo: false
router.put('/servicios/:id', soloAdmin, async (req, res, next) => {
  try {
    if (!esId(req.params.id)) return res.status(404).json({ error: 'Servicio no encontrado' });
    const s = leerServicio(req, res);
    if (!s) return;
    if (await repetido('servicios', s.nombre, req.params.id)) return res.status(409).json({ error: 'Ya hay un servicio con ese nombre' });
    const activo = req.body.activo === false || req.body.activo === 0 || req.body.activo === '0' ? 0 : 1;
    const [r] = await pool.query('UPDATE servicios SET nombre=?, duracion_min=?, precio=?, activo=? WHERE id=?',
      [s.nombre, s.duracion, s.precio, activo, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Servicio no encontrado' });
    res.json({ mensaje: 'Servicio actualizado' });
  } catch (e) { next(e); }
});

/* ---------- Especialidades ---------- */
router.get('/especialidades', soloAdmin, async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT e.id, e.nombre, COUNT(u.id) AS usuarios FROM especialidades e LEFT JOIN usuarios u ON u.especialidad_id = e.id
        GROUP BY e.id, e.nombre ORDER BY e.nombre`);
    res.json(rows);
  } catch (e) { next(e); }
});

router.post('/especialidades', soloAdmin, async (req, res, next) => {
  try {
    const nombre = texto(req.body.nombre, 80);
    if (!nombre) return res.status(400).json({ error: 'Escribe el nombre de la especialidad' });
    if (await repetido('especialidades', nombre)) return res.status(409).json({ error: 'Esa especialidad ya existe' });
    const [r] = await pool.query('INSERT INTO especialidades (nombre) VALUES (?)', [nombre]);
    res.status(201).json({ id: r.insertId, mensaje: 'Especialidad creada' });
  } catch (e) { next(e); }
});

router.put('/especialidades/:id', soloAdmin, async (req, res, next) => {
  try {
    const nombre = texto(req.body.nombre, 80);
    if (!nombre) return res.status(400).json({ error: 'Escribe el nombre de la especialidad' });
    if (await repetido('especialidades', nombre, Number(req.params.id) || 0)) return res.status(409).json({ error: 'Esa especialidad ya existe' });
    const [r] = await pool.query('UPDATE especialidades SET nombre = ? WHERE id = ?', [nombre, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Especialidad no encontrada' });
    res.json({ mensaje: 'Especialidad actualizada' });
  } catch (e) { next(e); }
});

router.delete('/especialidades/:id', soloAdmin, async (req, res, next) => {
  try {
    const [r] = await pool.query('DELETE FROM especialidades WHERE id = ?', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Especialidad no encontrada' });
    res.json({ mensaje: 'Especialidad eliminada' });
  } catch (e) {
    if (e.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'Hay personal con esa especialidad; cámbialo antes de eliminarla' });
    next(e);
  }
});

module.exports = router;
