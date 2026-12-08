// Reparto de los mensajes de pacientes según su área.
const pool = require('../db');
const { notificar } = require('./notificar');

const AREAS = ['Clinica', 'Administrativa', 'Laboratorio', 'Recepcion'];

// De qué áreas se ocupa cada rol (se usa para los avisos y el contador de no leídos)
const AREAS_POR_ROL = {
  superadmin: AREAS,
  admin: AREAS,
  medico: ['Clinica', 'Laboratorio'],
  enfermeria: ['Clinica'],
  recepcion: ['Administrativa', 'Recepcion', 'Laboratorio'],
};
const areasDe = (rol) => AREAS_POR_ROL[rol] || [];

// Filtro de MongoDB para los mensajes de esas áreas (los antiguos, sin área, cuentan como clínicos)
const filtroAreas = (areas) => ({ area: { $in: areas.includes('Clinica') ? [...areas, null] : areas } });

async function usuariosCon(roles) {
  const [rows] = await pool.query(
    'SELECT u.id FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.activo = 1 AND r.nombre IN (?)', [roles]);
  return rows.map((r) => r.id);
}

// El médico que atiende al paciente: el de su última consulta o, si no tiene, el de su última cita
async function medicoDe(pacienteId) {
  const [rows] = await pool.query(
    `SELECT x.medico_id FROM (
       SELECT medico_id, fecha AS cuando, 1 AS orden FROM consultas WHERE paciente_id = ?
       UNION ALL SELECT medico_id, fecha, 2 FROM citas WHERE paciente_id = ? AND estado <> 'Cancelada'
     ) x JOIN usuarios u ON u.id = x.medico_id AND u.activo = 1 JOIN roles r ON r.id = u.rol_id AND r.nombre = 'medico'
     ORDER BY x.orden, x.cuando DESC LIMIT 1`, [pacienteId, pacienteId]);
  return rows.length ? rows[0].medico_id : null;
}

// Avisa a quien le toca responder
async function avisarMensaje(pacienteId, area, aviso) {
  try {
    let ids = [];
    if (area === 'Administrativa') ids = await usuariosCon(['recepcion', 'admin']);
    else if (area === 'Recepcion') ids = await usuariosCon(['recepcion']);
    else {
      const tratante = await medicoDe(pacienteId);
      ids = tratante ? [tratante] : await usuariosCon(['medico']);
      ids.push(...await usuariosCon(area === 'Laboratorio' ? ['recepcion'] : ['enfermeria']));
    }
    if (!ids.length) ids = await usuariosCon(['admin', 'superadmin']); // que nunca se quede sin avisar
    await notificar(ids, aviso);
  } catch (e) {
    console.error('No se pudo avisar del mensaje:', e.message);
  }
}

module.exports = { AREAS, areasDe, filtroAreas, avisarMensaje };
