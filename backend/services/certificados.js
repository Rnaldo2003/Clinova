// Consultas de constancias y referencias (las usan el panel y el portal de pacientes)
const pool = require('../db');

const COMUN = `CONCAT(p.nombres,' ',p.apellidos) AS paciente, p.expediente_no, p.identidad,
       TIMESTAMPDIFF(YEAR, p.fecha_nacimiento, CURDATE()) AS edad,
       CONCAT(u.nombres,' ',u.apellidos) AS medico, u.colegiatura, e.nombre AS especialidad, cl.nombre AS clinica, cl.ciudad`;
const UNIONES = `JOIN pacientes p ON p.id = x.paciente_id
  JOIN usuarios u ON u.id = x.medico_id
  LEFT JOIN especialidades e ON e.id = u.especialidad_id
  LEFT JOIN clinicas cl ON cl.id = u.clinica_id`;

async function consultar(tabla, columnas, { paciente_id } = {}) {
  const [rows] = await pool.query(
    `SELECT ${columnas}, ${COMUN} FROM ${tabla} x ${UNIONES}
      ${paciente_id ? 'WHERE x.paciente_id = ?' : ''} ORDER BY x.fecha DESC, x.id DESC LIMIT 200`,
    paciente_id ? [paciente_id] : []);
  return rows;
}

const datosConstancia = (f) => consultar('constancias',
  'x.id, x.paciente_id, x.tipo, x.desde, x.hasta, x.motivo, x.fecha, DATEDIFF(x.hasta, x.desde) + 1 AS dias', f);
const datosReferencia = (f) => consultar('referencias',
  'x.id, x.paciente_id, x.especialidad_destino, x.motivo, x.estado, x.fecha', f);

module.exports = { datosConstancia, datosReferencia };
