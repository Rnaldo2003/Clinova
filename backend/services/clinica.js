// Datos de la clínica y su horario de atención. Los usan el panel, el portal y la app.
const pool = require('../db');
const { hoyISO } = require('../utiles');

const aMin = (h) => Number(String(h).slice(0, 2)) * 60 + Number(String(h).slice(3, 5));
const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const diaSemana = (fecha) => new Date(fecha + 'T12:00:00').getDay(); // 0 = domingo

async function datosClinica(id = 1) {
  const [[c]] = await pool.query(
    `SELECT nombre, ciudad, direccion, telefono, TIME_FORMAT(hora_apertura, '%H:%i') AS apertura,
            TIME_FORMAT(hora_cierre, '%H:%i') AS cierre, intervalo_min AS intervalo, dias_atencion
       FROM clinicas WHERE id = ?`, [id]);
  if (!c) throw new Error('No hay datos de la clínica. Ejecuta clinnova.sql');
  const { dias_atencion, ...resto } = c;
  return { ...resto, dias: String(dias_atencion).split(',').filter((d) => d !== '').map(Number) };
}

// Horas en que un médico puede empezar una cita ese día, según el horario y sus citas
//   duracion      minutos que ocupa la cita (por defecto, el intervalo de la clínica)
//   anticipacion  si es hoy, minutos mínimos desde ahora
//   excluir       id de una cita que no cuenta (al reprogramarla)
async function horariosLibres(medicoId, fecha, { duracion, anticipacion = 0, excluir = 0 } = {}) {
  const c = await datosClinica();
  const dura = Number(duracion) > 0 ? Math.min(Number(duracion), 480) : c.intervalo;
  const abierto = c.dias.includes(diaSemana(fecha));
  if (!abierto || fecha < hoyISO()) return { fecha, abierto, horarios: [] };
  const [ocupadas] = await pool.query(
    `SELECT TIME_TO_SEC(hora_inicio) DIV 60 AS ini,
            TIME_TO_SEC(COALESCE(hora_fin, ADDTIME(hora_inicio, '00:30:00'))) DIV 60 AS fin
       FROM citas WHERE medico_id = ? AND fecha = ? AND id <> ? AND estado NOT IN ('Cancelada','No asistio')`,
    [medicoId, fecha, Number(excluir) || 0]);
  const ahora = new Date();
  const desde = fecha === hoyISO() ? ahora.getHours() * 60 + ahora.getMinutes() + anticipacion : -1;
  const horarios = [];
  for (let m = aMin(c.apertura); m + dura <= aMin(c.cierre); m += c.intervalo) {
    if (m <= desde) continue;
    if (ocupadas.some((o) => Number(o.ini) < m + dura && Number(o.fin) > m)) continue;
    horarios.push(aHora(m));
  }
  return { fecha, abierto, horarios };
}

module.exports = { datosClinica, horariosLibres, aMin, aHora, diaSemana };
