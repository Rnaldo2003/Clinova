// Registra en la bitácora (MongoDB) cada operación que cambia datos (POST, PUT, PATCH y DELETE),
// los intentos de inicio de sesión y las veces que el personal abre información clínica de un paciente.
const Bitacora = require('../models/Bitacora');
const { mongoListo } = require('../mongo');

const METODOS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Lecturas que sí quedan registradas: abrir un expediente, consulta, receta, resultado o documento
const APERTURAS = /^\/api\/(pacientes\/[^/]+\/historial|consultas\/[^/]+|recetas\/[^/]+|laboratorio\/[^/]+|documentos\/[^/]+\/archivo)$/;

function bitacora(req, res, next) {
  // Igual que Express: no distingue mayúsculas ni la barra final. Si no, /API/consultas/5/ no se registraría
  const ruta = req.path.toLowerCase().replace(/\/+$/, '');
  const apertura = req.method === 'GET' && APERTURAS.test(ruta);
  if ((!METODOS.has(req.method) && !apertura) || !ruta.startsWith('/api/')) return next();
  const inicio = Date.now();
  res.on('finish', () => {
    if (!mongoListo()) return;
    if (apertura && res.statusCode >= 400 && res.statusCode !== 403) return;
    // De qué paciente se trata: lo indica la ruta, o viene en la dirección o en el cuerpo
    const enRuta = ruta.match(/^\/api\/pacientes\/(\d+)/);
    const expediente = Number(res.locals.expedienteId || (enRuta && enRuta[1]) || (req.body && req.body.paciente_id)) || null;
    Bitacora.create({
      usuario_id: req.usuario ? req.usuario.id : null,
      rol: req.usuario ? req.usuario.rol : req.paciente ? 'paciente' : null,
      paciente_id: req.paciente ? req.paciente.id : null,
      metodo: req.method,
      ruta,
      expediente_id: expediente,
      status: res.statusCode,
      ip: req.ip,
      duracion_ms: Date.now() - inicio,
    }).catch((e) => console.error('Bitácora:', e.message));
  });
  next();
}

module.exports = bitacora;
