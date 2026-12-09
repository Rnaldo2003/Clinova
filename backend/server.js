// ============================================================
//  CLINNOVA API — servidor principal (Node.js + Express)
// ============================================================
const express = require('express');
require('dotenv').config();

// La clave de los tokens es obligatoria: sin ella cualquiera podría fabricar un token válido
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error('ERROR: Falta JWT_SECRET en .env (pon un texto largo, de al menos 16 caracteres).');
  process.exit(1);
}

// El texto de ejemplo es público (está en .env.example): con él cualquiera podría fabricar sesiones
if (process.env.JWT_SECRET.startsWith('pon_aqui')) {
  const aviso = 'JWT_SECRET sigue siendo el de ejemplo. Cámbialo en .env por un texto propio.';
  if (process.env.NODE_ENV === 'production') { console.error('ERROR: ' + aviso); process.exit(1); }
  console.warn('AVISO: ' + aviso);
}

const pool = require('./db');
const { controlOrigen, cabeceras, leerConsulta } = require('./middleware/seguridad');
const { conectarMongo, mongoListo, requireMongo } = require('./mongo');
const { requireAuth, requireRol } = require('./middleware/auth');
const bitacora = require('./middleware/bitacora');
const { requirePermiso, requireParaCambiar } = require('./permisos');

const app = express();
app.disable('x-powered-by');
app.set('query parser', leerConsulta);
// Detrás de un proxy (hosting con HTTPS) pon TRUST_PROXY=1 para ver la dirección real de cada visita
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.use(cabeceras);           // cabeceras de seguridad
app.use(controlOrigen);       // solo las páginas permitidas pueden llamar a la API desde otra dirección
app.use(express.json());      // entiende cuerpos JSON

// Bitácora de auditoría en MongoDB (POST, PUT, PATCH, DELETE)
app.use(bitacora);

// Log sencillo de cada petición
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()}  ${req.method} ${req.url}`);
  next();
});

// --- Salud / prueba de conexión ---
app.get('/api/health', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT 1 AS ok');
    res.json({
      api: 'ok',
      db: rows[0].ok === 1 ? 'conectada' : 'sin respuesta',
      mongo: mongoListo() ? 'conectada' : 'desconectada',
    });
  } catch (err) {
    res.status(500).json({ api: 'ok', db: 'error', mongo: mongoListo() ? 'conectada' : 'desconectada', detalle: pool.errorConocido(err) });
  }
});

// --- Panel web: se sirve desde la misma API (http://localhost:4000) ---
// Solo se publican los archivos del panel; nunca el backend, el .env ni el .sql.
const path = require('path');
const RAIZ = path.join(__dirname, '..');
app.get('/', (_req, res) => res.redirect('/login.html'));
app.get(['/login.html', '/Clinnova.html', '/portal.html'], (req, res) => res.sendFile(path.join(RAIZ, req.path)));
app.use('/img', express.static(path.join(RAIZ, 'img')));
app.use('/panel', express.static(path.join(RAIZ, 'panel')));
app.use('/portal', express.static(path.join(RAIZ, 'portal')));
app.use('/app-movil', express.static(path.join(RAIZ, 'app-movil')));

// --- Rutas de la API ---
// /api/auth es pública (login). Todas las demás exigen haber iniciado sesión.
app.use('/api/auth',       require('./routes/auth'));
app.use('/api/portal',     require('./routes/portal')); // portal de pacientes: usa su propio token
app.use('/api/pacientes',  requireAuth, require('./routes/pacientes'));
app.use('/api/citas',      requireAuth, requireParaCambiar('citas'), require('./routes/citas'));
app.use('/api/dashboard',  requireAuth, require('./routes/dashboard'));
app.use('/api/inventario', requireAuth, requireParaCambiar('inventario'), require('./routes/inventario'));
app.use('/api/consultas',  requireAuth, requirePermiso('clinicoVer'), require('./routes/consultas'));
app.use('/api/recetas',    requireAuth, requirePermiso('clinicoVer'), require('./routes/recetas'));
app.use('/api/laboratorio', requireAuth, require('./routes/laboratorio'));
app.use('/api/seguimientos', requireAuth, requirePermiso('segVer'), require('./routes/seguimientos'));
app.use('/api/pagos',      requireAuth, requirePermiso('cobros'), require('./routes/pagos'));
app.use('/api/reportes',   requireAuth, requirePermiso('reportes'), require('./routes/reportes'));
app.use('/api/documentos', requireAuth, requirePermiso('docs'), require('./routes/documentos'));
app.use('/api/certificados', requireAuth, requirePermiso('clinicoVer'), require('./routes/certificados'));
app.use('/api/recordatorios', requireAuth, requirePermiso('recordatorios'), require('./routes/recordatorios'));
app.use('/api/catalogos',  requireAuth, require('./routes/catalogos'));
app.use('/api/ajustes',    requireAuth, require('./routes/ajustes'));
app.use('/api/plantillas', requireAuth, requirePermiso('clinicoVer'), require('./routes/plantillas'));
app.use('/api/automatizaciones', requireAuth, requirePermiso('ajustes'), require('./routes/automatizaciones'));
app.use('/api/usuarios',   requireAuth, requireRol('admin', 'superadmin'), require('./routes/usuarios'));
// Rutas que usan MongoDB
app.use('/api/mensajes',       requireAuth, requirePermiso('mensajes'), requireMongo, require('./routes/mensajes'));
app.use('/api/notificaciones', requireAuth, requireMongo, require('./routes/notificaciones'));
app.use('/api/bitacora',       requireAuth, requireRol('admin', 'superadmin'), requireMongo, require('./routes/bitacora'));

// --- 404 para rutas no encontradas ---
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada: ' + req.url }));

// --- Manejo de errores ---
// Errores causados por datos mal escritos: se responden con 400 y un mensaje claro
const DATOS_INVALIDOS = {
  'entity.parse.failed': 'La petición no es un JSON válido',
  ER_DATA_TOO_LONG: 'Uno de los textos es demasiado largo',
  ER_TRUNCATED_WRONG_VALUE: 'Una fecha u hora no es válida',
  ER_TRUNCATED_WRONG_VALUE_FOR_FIELD: 'Uno de los valores no es válido',
  ER_WARN_DATA_OUT_OF_RANGE: 'Uno de los números está fuera de rango',
  WARN_DATA_TRUNCATED: 'Uno de los valores no es válido',
  ER_OPERAND_COLUMNS: 'Uno de los valores no es válido',
  ER_WRONG_VALUE_COUNT_ON_ROW: 'Uno de los valores no es válido',
};
app.use((err, _req, res, _next) => {
  const invalido = DATOS_INVALIDOS[err.code || err.type];
  if (invalido) return res.status(400).json({ error: invalido });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'La petición es demasiado grande' });
  console.error(err);
  // Al navegador no se le cuentan detalles internos; quedan en la terminal
  res.status(500).json({ error: 'Error interno', detalle: pool.errorConocido(err) });
});

const PORT = process.env.PORT || 4000;
conectarMongo(); // no bloquea: si MongoDB no está, la API arranca igual con MySQL
// Primero se actualiza la base y después se atiende, para no responder con columnas faltantes
require('./migraciones').migrar()
  .catch((e) => console.error('  ERROR: Migraciones:', pool.explicarErrorMySQL(e)))
  .finally(() => {
    require('./services/recordatorios').programar();
    require('./services/automatizaciones').programar();
    app.listen(PORT, () => {
      console.log('==============================================');
      console.log(`  Clinnova API corriendo en http://localhost:${PORT}`);
      console.log(`  Prueba:  http://localhost:${PORT}/api/health`);
      console.log('==============================================');
    });
  });
