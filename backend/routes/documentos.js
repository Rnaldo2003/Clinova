// DOCUMENTOS del paciente (PDF, fotos de exámenes…)  ->  /api/documentos
// Laboratorio solo ve y sube los de tipo "Resultado".
const express = require('express');
const pool = require('../db');
const { puede, requirePermiso } = require('../permisos');
const { texto, pacienteActivo } = require('../utiles');
const archivos = require('../services/archivos');

const router = express.Router();
const TIPOS = ['Receta', 'Orden', 'Resultado', 'Incapacidad', 'Referencia', 'Otro'];
const soloResultados = (req) => req.usuario.rol === 'laboratorio';

const CONSULTA = `SELECT d.id, d.paciente_id, d.subido_por, d.tipo, d.titulo, d.mime, d.visible_paciente, d.creado_en,
       CONCAT(u.nombres,' ',u.apellidos) AS autor
  FROM documentos d LEFT JOIN usuarios u ON u.id = d.subido_por`;

// ?paciente_id= (obligatorio)
router.get('/', async (req, res, next) => {
  try {
    if (!req.query.paciente_id) return res.status(400).json({ error: 'paciente_id es obligatorio' });
    const [rows] = await pool.query(
      `${CONSULTA} WHERE d.paciente_id = ? AND d.mime IS NOT NULL ${soloResultados(req) ? "AND d.tipo = 'Resultado'" : ''}
        ORDER BY d.creado_en DESC, d.id DESC`, [req.query.paciente_id]);
    res.json(rows);
  } catch (e) { next(e); }
});

// Subir: el cuerpo es el archivo; los datos van en la dirección (?paciente_id=&tipo=&titulo=)
const leerArchivo = express.raw({ type: () => true, limit: `${archivos.MAX_MB}mb` });
router.post('/', (req, res, next) => leerArchivo(req, res, (err) => {
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: `El archivo no puede pasar de ${archivos.MAX_MB} MB` });
  next(err);
}), async (req, res, next) => {
  let guardado = null;
  try {
    const { paciente_id, tipo = 'Otro' } = req.query;
    const titulo = texto(req.query.titulo, 160);
    if (!TIPOS.includes(tipo)) return res.status(400).json({ error: 'Tipo de documento inválido' });
    if (soloResultados(req) && tipo !== 'Resultado') return res.status(403).json({ error: 'Laboratorio solo puede subir resultados' });
    if (!titulo) return res.status(400).json({ error: 'Escribe un título' });
    const formato = Buffer.isBuffer(req.body) ? archivos.reconocer(req.body) : null;
    if (!formato) return res.status(400).json({ error: 'Solo se aceptan archivos PDF, PNG o JPG' });
    if (!(await pacienteActivo(pool, paciente_id))) return res.status(404).json({ error: 'Paciente no encontrado' });
    res.locals.expedienteId = paciente_id;
    guardado = await archivos.guardar(req.body, formato);
    const [r] = await pool.query(
      'INSERT INTO documentos (paciente_id, subido_por, tipo, titulo, archivo_url, mime) VALUES (?,?,?,?,?,?)',
      [paciente_id, req.usuario.id, tipo, titulo, guardado, formato.mime]);
    res.status(201).json({ id: r.insertId, mensaje: 'Documento guardado' });
  } catch (e) {
    if (guardado) await archivos.borrar(guardado).catch(() => {});
    next(e);
  }
});

async function buscar(req, res) {
  const [[d]] = await pool.query('SELECT * FROM documentos WHERE id = ?', [req.params.id]);
  if (!d || (soloResultados(req) && d.tipo !== 'Resultado')) { res.status(404).json({ error: 'Documento no encontrado' }); return null; }
  res.locals.expedienteId = d.paciente_id;
  return d;
}

router.get('/:id/archivo', async (req, res, next) => {
  try {
    const d = await buscar(req, res);
    if (d) archivos.responder(res, d, next);
  } catch (e) { next(e); }
});

// Mostrar u ocultar en el portal del paciente. Body: { visible }
router.patch('/:id/visible', requirePermiso('docsCompartir'), async (req, res, next) => {
  try {
    const d = await buscar(req, res);
    if (!d) return;
    const visible = req.body.visible ? 1 : 0;
    await pool.query('UPDATE documentos SET visible_paciente = ? WHERE id = ?', [visible, d.id]);
    if (visible) await require('../services/automatizaciones').avisoDocumento(d.id);
    res.json({ mensaje: visible ? 'El paciente ya puede verlo' : 'Se ocultó del portal', visible });
  } catch (e) { next(e); }
});

// Eliminar: quien lo subió o un administrador
router.delete('/:id', async (req, res, next) => {
  try {
    const d = await buscar(req, res);
    if (!d) return;
    if (d.subido_por !== req.usuario.id && !puede(req.usuario, 'pacientesBaja')) {
      return res.status(403).json({ error: 'Solo quien lo subió o un administrador puede eliminarlo' });
    }
    await pool.query('DELETE FROM documentos WHERE id = ?', [d.id]);
    await archivos.borrar(d.archivo_url);
    res.json({ mensaje: 'Documento eliminado' });
  } catch (e) { next(e); }
});

module.exports = router;
