// Qué puede hacer cada rol. El panel tiene la misma tabla en panel/app.js (para ocultar botones),
// pero la que manda es esta: la API rechaza lo que el rol no permite.
const ADMIN = ['superadmin', 'admin'];

const PERMISOS = {
  clinicoVer:       [...ADMIN, 'medico', 'enfermeria'],                // consultas, recetas, signos y antecedentes
  pacientesEditar:  [...ADMIN, 'medico', 'enfermeria', 'recepcion'],   // registrar y editar pacientes
  pacientesBaja:    [...ADMIN],                                        // desactivar pacientes
  citas:            [...ADMIN, 'medico', 'enfermeria', 'recepcion'],   // agendar, reprogramar y cambiar estado
  mensajes:         [...ADMIN, 'medico', 'enfermeria', 'recepcion'],
  inventario:       [...ADMIN, 'enfermeria'],                          // crear, editar y mover existencias
  labVer:           [...ADMIN, 'medico', 'enfermeria', 'laboratorio'],
  labOrdenar:       [...ADMIN, 'medico'],                              // pedir estudios y marcar resultados como revisados
  labResultados:    [...ADMIN, 'laboratorio'],                         // cargar resultados
  segVer:           [...ADMIN, 'medico', 'enfermeria', 'recepcion'],   // ver seguimientos y marcarlos hechos
  segCrear:         [...ADMIN, 'medico', 'enfermeria'],
  cobros:           [...ADMIN, 'recepcion'],                           // cobrar y registrar pagos
  cobrosAnular:     [...ADMIN],
  reportes:         [...ADMIN, 'medico'],
  ingresos:         [...ADMIN],                                        // ver el dinero en los reportes
  docs:             [...ADMIN, 'medico', 'enfermeria', 'laboratorio'], // laboratorio solo los de tipo Resultado
  docsCompartir:    [...ADMIN, 'medico'],                              // mostrar un documento al paciente
  certEmitir:       [...ADMIN, 'medico'],                              // constancias, incapacidades y referencias
  recordatorios:    [...ADMIN, 'recepcion'],
  ajustes:          [...ADMIN],                                        // datos de la clínica, servicios y especialidades
  plantillas:       [...ADMIN, 'medico'],                              // crear plantillas de consulta
};

const puede = (usuario, permiso) => Boolean(usuario) && PERMISOS[permiso].includes(usuario.rol);

// Middleware. Úsalo DESPUÉS de requireAuth.
const requirePermiso = (permiso) => (req, res, next) => (
  puede(req.usuario, permiso) ? next() : res.status(403).json({ error: 'Tu rol no tiene permiso para esta acción' })
);

// Igual, pero solo para lo que modifica datos (leer queda permitido)
const requireParaCambiar = (permiso) => {
  const exigir = requirePermiso(permiso);
  return (req, res, next) => (req.method === 'GET' ? next() : exigir(req, res, next));
};

module.exports = { PERMISOS, puede, requirePermiso, requireParaCambiar };
