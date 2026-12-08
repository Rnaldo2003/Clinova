// PLANTILLAS de consulta  ->  /api/plantillas
// Cada quien ve las suyas y las compartidas. Las cambia quien las creó o un administrador.
const router = require('express').Router();
const pool = require('../db');
const { puede, requirePermiso } = require('../permisos');
const { texto } = require('../utiles');

const CAMPOS = ['motivo', 'historia', 'exploracion', 'diagnostico', 'cie10', 'tratamiento', 'indicaciones'];
const LARGOS = { motivo: 255, historia: 4000, exploracion: 4000, diagnostico: 255, cie10: 10, tratamiento: 4000, indicaciones: 4000 };
const MEDICAMENTO = { medicamento: 160, dosis: 80, frecuencia: 80, duracion: 80, indicaciones: 255 };
const esAdmin = (req) => puede(req.usuario, 'ajustes');
const editable = requirePermiso('plantillas');

function leerItems(v) {
  try { const l = JSON.parse(v || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.*, CONCAT(u.nombres,' ',u.apellidos) AS autor FROM plantillas_consulta t LEFT JOIN usuarios u ON u.id = t.creado_por
        WHERE t.compartida = 1 OR t.creado_por = ? OR ? = 1 ORDER BY t.nombre`, [req.usuario.id, esAdmin(req) ? 1 : 0]);
    res.json(rows.map(({ medicamentos, ...t }) => ({
      ...t, items: leerItems(medicamentos), puede_editar: esAdmin(req) || (puede(req.usuario, 'plantillas') && t.creado_por === req.usuario.id),
    })));
  } catch (e) { next(e); }
});

// Body: { nombre, compartida?, motivo?, historia?, ..., seg_dias?, items?: [{ medicamento, dosis?, ... }] }
function leerPlantilla(req, res) {
  const b = req.body;
  const nombre = texto(b.nombre, 100);
  if (!nombre) { res.status(400).json({ error: 'Ponle un nombre a la plantilla' }); return null; }
  const valores = CAMPOS.map((c) => texto(b[c], LARGOS[c]));
  if (valores[4]) valores[4] = valores[4].toUpperCase();
  const items = (Array.isArray(b.items) ? b.items : []).filter((i) => i && texto(i.medicamento, 160))
    .map((i) => Object.fromEntries(Object.entries(MEDICAMENTO).map(([k, max]) => [k, texto(i[k], max)])));
  if (items.length > 20) { res.status(400).json({ error: 'Máximo 20 medicamentos por plantilla' }); return null; }
  if (!valores.some(Boolean) && !items.length) { res.status(400).json({ error: 'La plantilla está vacía' }); return null; }
  const dias = b.seg_dias ? Number(b.seg_dias) : null;
  if (dias !== null && (!Number.isInteger(dias) || dias < 1 || dias > 730)) { res.status(400).json({ error: 'Los días para el control no son válidos' }); return null; }
  return { nombre, compartida: b.compartida && b.compartida !== '0' ? 1 : 0, valores, dias, items: items.length ? JSON.stringify(items) : null };
}

router.post('/', editable, async (req, res, next) => {
  try {
    const t = leerPlantilla(req, res);
    if (!t) return;
    const [r] = await pool.query(
      `INSERT INTO plantillas_consulta (creado_por, nombre, compartida, ${CAMPOS.join(', ')}, seg_dias, medicamentos)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, [req.usuario.id, t.nombre, t.compartida, ...t.valores, t.dias, t.items]);
    res.status(201).json({ id: r.insertId, mensaje: 'Plantilla guardada' });
  } catch (e) { next(e); }
});

async function propia(req, res) {
  const [[t]] = await pool.query('SELECT id, creado_por FROM plantillas_consulta WHERE id = ?', [req.params.id]);
  if (!t) { res.status(404).json({ error: 'Plantilla no encontrada' }); return null; }
  if (!esAdmin(req) && t.creado_por !== req.usuario.id) {
    res.status(403).json({ error: 'Solo quien la creó o un administrador puede cambiarla' }); return null;
  }
  return t;
}

router.put('/:id', editable, async (req, res, next) => {
  try {
    if (!(await propia(req, res))) return;
    const t = leerPlantilla(req, res);
    if (!t) return;
    await pool.query(
      `UPDATE plantillas_consulta SET nombre=?, compartida=?, ${CAMPOS.map((c) => c + '=?').join(', ')}, seg_dias=?, medicamentos=? WHERE id=?`,
      [t.nombre, t.compartida, ...t.valores, t.dias, t.items, req.params.id]);
    res.json({ mensaje: 'Plantilla actualizada' });
  } catch (e) { next(e); }
});

router.delete('/:id', editable, async (req, res, next) => {
  try {
    if (!(await propia(req, res))) return;
    await pool.query('DELETE FROM plantillas_consulta WHERE id = ?', [req.params.id]);
    res.json({ mensaje: 'Plantilla eliminada' });
  } catch (e) { next(e); }
});

module.exports = router;
