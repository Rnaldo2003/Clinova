// Rutas de AUTENTICACIÓN  ->  /api/auth
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const crypto = require('crypto');
const { requireAuth, requireRol, JWT_SECRET } = require('../middleware/auth');
const Recuperacion = require('../models/Recuperacion');
const { mongoListo } = require('../mongo');
const { enviarCorreo } = require('../services/correo');
const limitarIntentos = require('../middleware/limite');
const { limitarLogin, limitarCambioClave } = require('../middleware/limite');
const { problemaClave, exigirCambio, huella } = require('../services/claves');
const { esId } = require('../utiles');

// Se compara contra esto cuando el correo no existe, para tardar lo mismo y no delatar qué correos hay
const HASH_VACIO = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);
const firmar = (id, rol, hash) => jwt.sign({ id, rol, v: huella(hash) }, JWT_SECRET, { expiresIn: '8h' });

const APP_URL = () => (process.env.APP_URL || `http://localhost:${process.env.PORT || 4000}`).replace(/\/$/, '');
const MINUTOS_ENLACE = 30;
const escHTML = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Iniciar sesión (pública).  Body: { email, password }  ->  devuelve un token
router.post('/login', limitarLogin(), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'email y password son obligatorios' });
    }

    const [rows] = await pool.query(
      `SELECT u.id, u.nombres, u.apellidos, u.email, u.password_hash, u.debe_cambiar_password, r.nombre AS rol
         FROM usuarios u JOIN roles r ON r.id = u.rol_id
        WHERE u.email = ? AND u.activo = 1`,
      [email]
    );
    const user = rows[0];
    const ok = await bcrypt.compare(password, user ? user.password_hash : HASH_VACIO);
    if (!user || !ok) return res.status(401).json({ error: 'Credenciales inválidas' });

    // Una contraseña insegura (como las de prueba) queda marcada para cambiarla
    const debeCambiar = Boolean(user.debe_cambiar_password) || Boolean(problemaClave(password, user.email));
    await pool.query('UPDATE usuarios SET ultimo_acceso = NOW(), debe_cambiar_password = ? WHERE id = ?', [debeCambiar ? 1 : 0, user.id]);
    req.usuario = { id: user.id, rol: user.rol }; // para que la bitácora registre quién entró

    res.json({
      token: firmar(user.id, user.rol, user.password_hash),
      usuario: {
        id: user.id, nombre: `${user.nombres} ${user.apellidos}`, email: user.email, rol: user.rol,
        debe_cambiar_password: debeCambiar && exigirCambio(),
      },
    });
  } catch (e) { next(e); }
});

// Datos del usuario con sesión iniciada (sirve para comprobar si el token sigue vigente)
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.nombres, u.apellidos, u.email, u.debe_cambiar_password, r.nombre AS rol, e.nombre AS especialidad
         FROM usuarios u
         JOIN roles r ON r.id = u.rol_id
         LEFT JOIN especialidades e ON e.id = u.especialidad_id
        WHERE u.id = ? AND u.activo = 1`,
      [req.usuario.id]
    );
    if (!rows.length) return res.status(401).json({ error: 'Usuario no encontrado o inactivo' });
    const u = rows[0];
    res.json({
      id: u.id, nombre: `${u.nombres} ${u.apellidos}`, email: u.email, rol: u.rol, especialidad: u.especialidad,
      debe_cambiar_password: Boolean(u.debe_cambiar_password) && exigirCambio(),
    });
  } catch (e) { next(e); }
});

// Cambiar MI contraseña. Body: { actual, nueva }
// Devuelve un token nuevo: los anteriores (otros equipos) dejan de servir
router.patch('/password', requireAuth, limitarCambioClave(), async (req, res, next) => {
  try {
    const { actual, nueva } = req.body;
    if (!actual || !nueva) return res.status(400).json({ error: 'actual y nueva son obligatorias' });
    const [[u]] = await pool.query('SELECT email, password_hash FROM usuarios WHERE id = ?', [req.usuario.id]);
    if (!u || !(await bcrypt.compare(String(actual), u.password_hash))) {
      res.locals.claveIncorrecta = true;
      return res.status(400).json({ error: 'La contraseña actual no es correcta' });
    }
    const problema = problemaClave(nueva, u.email);
    if (problema) return res.status(400).json({ error: problema });
    if (String(nueva) === String(actual)) return res.status(400).json({ error: 'La nueva contraseña debe ser distinta de la actual' });
    const hash = await bcrypt.hash(nueva, 10);
    await pool.query('UPDATE usuarios SET password_hash = ?, debe_cambiar_password = 0 WHERE id = ?', [hash, req.usuario.id]);
    res.json({ mensaje: 'Contraseña actualizada', token: firmar(req.usuario.id, req.usuario.rol, hash) });
  } catch (e) { next(e); }
});

// Registrar un usuario del personal. SOLO un administrador con sesión iniciada puede hacerlo.
// (Para crear el PRIMER usuario usa:  npm run crear-usuario)
// Body: { nombres, apellidos, email, password, rol_id, especialidad_id?, sede_id?, colegiatura? }
router.post('/register', requireAuth, requireRol('admin', 'superadmin'), async (req, res, next) => {
  try {
    const b = req.body;
    if (!b.nombres || !b.apellidos || !b.email || !b.password) {
      return res.status(400).json({ error: 'nombres, apellidos, email y password son obligatorios' });
    }
    const problema = problemaClave(b.password, b.email);
    if (problema) return res.status(400).json({ error: problema });
    // Solo enteros: MySQL redondea, y un 1.2 acabaría siendo el rol 1 (superadmin)
    if (b.rol_id && !esId(b.rol_id)) return res.status(400).json({ error: 'rol_id no es válido' });
    const rolId = Number(b.rol_id) || 3;
    // Solo un superadmin puede crear otro superadmin
    if (rolId === 1 && req.usuario.rol !== 'superadmin') {
      return res.status(403).json({ error: 'Solo un superadmin puede crear otro superadmin' });
    }

    const hash = await bcrypt.hash(b.password, 10);
    const [r] = await pool.query(
      // La contraseña que pone el administrador es temporal: la persona la cambia al entrar
      `INSERT INTO usuarios (clinica_id, sede_id, rol_id, especialidad_id, nombres, apellidos, email, password_hash, colegiatura, debe_cambiar_password)
       VALUES (?,?,?,?,?,?,?,?,?,1)`,
      [b.clinica_id || 1, b.sede_id || 1, rolId, b.especialidad_id || null,
       b.nombres, b.apellidos, b.email, hash, b.colegiatura || null]
    );
    res.status(201).json({ id: r.insertId, mensaje: 'Usuario creado' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ese email ya está registrado' });
    if (e.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'rol_id, especialidad_id o sede_id no existe' });
    next(e);
  }
});

// ============================================================
//  Recuperar contraseña (personal y pacientes)
//  1) POST /recuperar   { email, tipo: 'personal' | 'paciente' }
//     Si el correo existe, envía un enlace que vence en 30 minutos.
//     Siempre responde lo mismo y sin esperar al envío, para no revelar qué correos existen.
//  2) POST /restablecer { token, nueva }
// ============================================================
async function enviarEnlace({ id, nombres }, email, esPaciente) {
  const token = crypto.randomBytes(32).toString('hex');
  await Recuperacion.create({
    tipo: esPaciente ? 'paciente' : 'usuario',
    ref_id: id,
    token_hash: crypto.createHash('sha256').update(token).digest('hex'),
    expira: new Date(Date.now() + MINUTOS_ENLACE * 60 * 1000),
  });
  const enlace = `${APP_URL()}/${esPaciente ? 'portal.html' : 'login.html'}?reset=${token}`;
  await enviarCorreo({
    para: email,
    asunto: 'Clinnova · Restablecer tu contraseña',
    texto: `Hola ${nombres}:\n\nPara crear una nueva contraseña abre este enlace (vence en ${MINUTOS_ENLACE} minutos):\n${enlace}\n\nSi no lo pediste, ignora este correo.`,
    html: `<p>Hola ${escHTML(nombres)}:</p><p>Para crear una nueva contraseña haz clic aquí (vence en ${MINUTOS_ENLACE} minutos):</p>
           <p><a href="${enlace}" style="background:#0f72b8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Crear nueva contraseña</a></p>
           <p style="color:#888">Si no lo pediste, ignora este correo.</p>`,
  });
}

router.post('/recuperar', limitarIntentos({ contarTodo: true }), async (req, res, next) => {
  try {
    if (!mongoListo()) return res.status(503).json({ error: 'El servicio no está disponible. Intenta más tarde.' });
    const email = String(req.body.email || '').trim().toLowerCase();
    const esPaciente = req.body.tipo === 'paciente';
    const respuesta = { mensaje: 'Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña.' };
    if (!email) return res.status(400).json({ error: 'Escribe tu correo' });

    const [rows] = esPaciente
      ? await pool.query('SELECT id, nombres FROM pacientes WHERE LOWER(email) = ? AND activo = 1 AND portal_activo = 1', [email])
      : await pool.query('SELECT id, nombres FROM usuarios WHERE LOWER(email) = ? AND activo = 1', [email]);
    res.json(respuesta);
    // Después de responder: si se esperara al correo, la demora (o un fallo) delataría que la cuenta existe
    if (rows.length) enviarEnlace(rows[0], email, esPaciente).catch((e) => console.error('ERROR: No se pudo enviar el enlace de recuperación:', e.message));
  } catch (e) { next(e); }
});

router.post('/restablecer', limitarIntentos({ maximo: 20, contarTodo: true, clave: (req) => req.ip }), async (req, res, next) => {
  try {
    if (!mongoListo()) return res.status(503).json({ error: 'El servicio no está disponible. Intenta más tarde.' });
    const { token, nueva } = req.body;
    if (!token || typeof token !== 'string') return res.status(400).json({ error: 'Enlace inválido' });
    const filtro = {
      token_hash: crypto.createHash('sha256').update(token).digest('hex'),
      usado: false,
      expira: { $gt: new Date() },
    };
    const vencido = { error: 'El enlace no es válido o ya venció. Pide uno nuevo.' };
    const rec = await Recuperacion.findOne(filtro);
    if (!rec) return res.status(400).json(vencido);
    const tabla = rec.tipo === 'paciente' ? 'pacientes' : 'usuarios';
    const [[cuenta]] = await pool.query(`SELECT email FROM ${tabla} WHERE id = ?`, [rec.ref_id]);
    const problema = problemaClave(nueva, cuenta && cuenta.email); // antes de gastar el enlace
    if (problema) return res.status(400).json({ error: problema });
    // Se marca usado en un solo paso: dos peticiones a la vez no pueden usar el mismo enlace
    if (!(await Recuperacion.findOneAndUpdate(filtro, { $set: { usado: true } }))) return res.status(400).json(vencido);
    const hash = await bcrypt.hash(nueva, 10);
    await pool.query(`UPDATE ${tabla} SET password_hash = ?, debe_cambiar_password = 0 WHERE id = ?`, [hash, rec.ref_id]);
    await Recuperacion.updateMany({ tipo: rec.tipo, ref_id: rec.ref_id }, { $set: { usado: true } }); // los demás enlaces tampoco sirven ya
    res.json({ mensaje: 'Contraseña actualizada. Ya puedes iniciar sesión.' });
  } catch (e) { next(e); }
});

module.exports = router;
