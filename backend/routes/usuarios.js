// USUARIOS del personal  ->  /api/usuarios   (solo admin/superadmin; se protege en server.js)
// Para crear usuarios se usa POST /api/auth/register.
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { problemaClave } = require('../services/claves');
const { esId } = require('../utiles');

const CAMPOS = `u.id, u.nombres, u.apellidos, u.email, u.telefono, u.colegiatura, u.activo, u.ultimo_acceso,
                u.rol_id, r.nombre AS rol, u.especialidad_id, e.nombre AS especialidad`;
const DESDE = `FROM usuarios u JOIN roles r ON r.id = u.rol_id LEFT JOIN especialidades e ON e.id = u.especialidad_id`;

router.get('/', async (req, res, next) => {
  try {
    const q = `%${req.query.q || ''}%`;
    const [rows] = await pool.query(
      `SELECT ${CAMPOS} ${DESDE}
        WHERE (u.nombres LIKE ? OR u.apellidos LIKE ? OR u.email LIKE ?)
        ORDER BY u.activo DESC, u.nombres`, [q, q, q]);
    res.json(rows);
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`SELECT ${CAMPOS} ${DESDE} WHERE u.id = ?`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// A una cuenta superadmin solo la puede modificar otro superadmin (editar, desactivar o cambiar su clave)
async function protegerSuperadmin(req, res, next) {
  try {
    const [[u]] = await pool.query(
      'SELECT r.nombre AS rol FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ?', [req.params.id]);
    if (u && u.rol === 'superadmin' && req.usuario.rol !== 'superadmin') {
      return res.status(403).json({ error: 'Solo un superadmin puede modificar a otro superadmin' });
    }
    next();
  } catch (e) { next(e); }
}
router.use('/:id', (req, res, next) => (req.method === 'GET' ? next() : protegerSuperadmin(req, res, next)));

// Editar datos y rol. Body: { nombres, apellidos, email, telefono?, colegiatura?, rol_id, especialidad_id? }
router.put('/:id', async (req, res, next) => {
  try {
    const b = req.body;
    if (!b.nombres || !b.apellidos || !b.email || !b.rol_id) {
      return res.status(400).json({ error: 'nombres, apellidos, email y rol_id son obligatorios' });
    }
    // Solo enteros: MySQL redondea, y un 1.2 acabaría siendo el rol 1 (superadmin)
    if (!esId(b.rol_id)) return res.status(400).json({ error: 'rol_id no es válido' });
    const rolId = Number(b.rol_id);
    if (rolId === 1 && req.usuario.rol !== 'superadmin') {
      return res.status(403).json({ error: 'Solo un superadmin puede asignar el rol superadmin' });
    }
    if (Number(req.params.id) === req.usuario.id && rolId > 2) {
      return res.status(400).json({ error: 'No puedes quitarte a ti mismo el rol de administrador' });
    }
    const [r] = await pool.query(
      `UPDATE usuarios SET nombres=?, apellidos=?, email=?, telefono=?, colegiatura=?, rol_id=?, especialidad_id=?
        WHERE id=?`,
      [b.nombres, b.apellidos, b.email, b.telefono || null, b.colegiatura || null, rolId,
       b.especialidad_id || null, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ mensaje: 'Usuario actualizado' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ese email ya está registrado' });
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'rol o especialidad no existe' });
    next(e);
  }
});

// Activar / desactivar. Body: { activo: true|false }
router.patch('/:id/activo', async (req, res, next) => {
  try {
    if (Number(req.params.id) === req.usuario.id) {
      return res.status(400).json({ error: 'No puedes desactivar tu propia cuenta' });
    }
    const activo = req.body.activo ? 1 : 0;
    const [r] = await pool.query('UPDATE usuarios SET activo = ? WHERE id = ?', [activo, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ mensaje: activo ? 'Usuario activado' : 'Usuario desactivado' });
  } catch (e) { next(e); }
});

// Restablecer contraseña de otro usuario. Body: { password }
router.patch('/:id/password', async (req, res, next) => {
  try {
    const [[u]] = await pool.query('SELECT email FROM usuarios WHERE id = ?', [req.params.id]);
    if (!u) return res.status(404).json({ error: 'Usuario no encontrado' });
    const problema = problemaClave(req.body.password, u.email);
    if (problema) return res.status(400).json({ error: problema });
    const hash = await bcrypt.hash(req.body.password, 10);
    // Es temporal: la persona la cambia al entrar, y sus sesiones abiertas se cierran
    await pool.query('UPDATE usuarios SET password_hash = ?, debe_cambiar_password = 1 WHERE id = ?', [hash, req.params.id]);
    res.json({ mensaje: 'Contraseña restablecida' });
  } catch (e) { next(e); }
});

module.exports = router;
