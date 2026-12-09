// AUTOMATIZACIONES: mensajes al paciente y avisos al personal que salen solos.
//   - Al momento: cita agendada, reprogramada, confirmada o cancelada; resultado o documento disponible;
//     respuesta cuando el paciente escribe fuera del horario.
//   - Cada 10 minutos: recordatorios de citas y controles, y pendientes del día para el personal.
// Los mensajes al paciente llegan a su portal. Nada de esto envía correos ni SMS.
const pool = require('../db');
const Mensaje = require('../models/Mensaje');
const Automatico = require('../models/Automatico');
const { mongoListo } = require('../mongo');
const { notificar, notificarRoles } = require('./notificar');
const { datosClinica, aMin, diaSemana } = require('./clinica');
const { hoyISO } = require('../utiles');

// clave, texto para la pantalla de ajustes, valor inicial
const OPCIONES = [
  ['confirmacion_cita', 'Avisar al paciente cuando su cita se agenda, cambia, se confirma o se cancela', true],
  ['recordatorio_cita', 'Recordar al paciente su cita un día antes', true],
  ['recordatorio_control', 'Recordar al paciente el control que dejó su médico', true],
  ['aviso_resultados', 'Avisar al paciente cuando hay un resultado o documento disponible', true],
  ['fuera_horario', 'Responder solo cuando el paciente escribe fuera del horario', true],
  ['avisos_personal', 'Avisar al personal de pendientes: controles, citas sin confirmar, mensajes sin responder, laboratorio y vencimientos', true],
  ['marcar_no_asistio', 'Marcar como "No asistió" las citas de días anteriores que nadie cerró', false],
];
const PREDETERMINADAS = Object.fromEntries(OPCIONES.map(([k, , v]) => [k, v]));

async function ajustes() {
  const [[c]] = await pool.query('SELECT automatizaciones FROM clinicas WHERE id = 1');
  let guardadas = {};
  try { guardadas = JSON.parse((c && c.automatizaciones) || '{}') || {}; } catch { /* texto dañado: valores iniciales */ }
  return Object.fromEntries(OPCIONES.map(([k]) => [k, typeof guardadas[k] === 'boolean' ? guardadas[k] : PREDETERMINADAS[k]]));
}

async function guardarAjustes(cambios) {
  const actual = await ajustes();
  for (const [k] of OPCIONES) if (typeof cambios[k] === 'boolean') actual[k] = cambios[k];
  await pool.query('UPDATE clinicas SET automatizaciones = ? WHERE id = 1', [JSON.stringify(actual)]);
  return actual;
}

// Hace algo una sola vez para esa clave. Devuelve true si lo hizo ahora.
async function unaVez(clave, hacer) {
  // Se aparta la clave en un solo paso: si ya estaba, no se repite
  try {
    const r = await Automatico.updateOne({ clave }, { $setOnInsert: { creado_en: new Date() } }, { upsert: true });
    if (!r.upsertedCount) return false;
  } catch (e) { if (e.code === 11000) return false; throw e; }
  try {
    if ((await hacer()) === false) { await Automatico.deleteOne({ clave }); return false; }
    return true;
  } catch (e) {
    await Automatico.deleteOne({ clave });
    throw e;
  }
}

// Mensaje de la clínica en el chat del portal. Solo si el paciente tiene portal (si no, nadie lo leería).
async function mensajeAlPaciente(pacienteId, texto, area = 'Recepcion') {
  const [[p]] = await pool.query('SELECT nombres FROM pacientes WHERE id = ? AND activo = 1 AND portal_activo = 1', [pacienteId]);
  if (!p) return false;
  const c = await datosClinica();
  await Mensaje.create({
    paciente_id: Number(pacienteId),
    autor: { tipo: 'usuario', id: 0, nombre: c.nombre },
    texto: `Hola ${p.nombres}: ${texto}`.slice(0, 2000),
    area, automatico: true, leido: true, leido_paciente: false,
  });
  return true;
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const diaTexto = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${DIAS[diaSemana(iso)]} ${d} de ${MESES[m - 1]}`; };

async function datosCita(id) {
  const [[c]] = await pool.query(
    `SELECT c.id, c.paciente_id, DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha, TIME_FORMAT(c.hora_inicio, '%H:%i') AS hora, c.estado,
            CONCAT(u.nombres,' ',u.apellidos) AS medico
       FROM citas c JOIN usuarios u ON u.id = c.medico_id WHERE c.id = ?`, [id]);
  return c || null;
}

// Nunca rompe la acción principal: si el aviso falla, solo se registra
async function intentar(opcion, hacer) {
  try {
    if (!mongoListo() || !(await ajustes())[opcion]) return;
    await hacer();
  } catch (e) {
    console.error(`Automatización ${opcion}:`, e.message);
  }
}

const TEXTOS_CITA = {
  agendada: (c, cuando) => `quedó agendada su cita el ${cuando} con ${c.medico}.`,
  reprogramada: (c, cuando) => `su cita se cambió: ahora es el ${cuando} con ${c.medico}.`,
  confirmada: (c, cuando) => `su cita del ${cuando} con ${c.medico} está confirmada.`,
  cancelada: (c, cuando) => `se canceló su cita del ${cuando}. Si quiere otra, pídala desde Citas.`,
};

const avisoCita = (id, tipo) => intentar('confirmacion_cita', async () => {
  const c = await datosCita(id);
  if (!c || c.fecha < hoyISO()) return;
  await mensajeAlPaciente(c.paciente_id, TEXTOS_CITA[tipo](c, `${diaTexto(c.fecha)} a las ${c.hora}`));
});

const avisoResultado = (ordenId) => intentar('aviso_resultados', async () => {
  const [[o]] = await pool.query('SELECT id, paciente_id, estudio FROM ordenes_laboratorio WHERE id = ?', [ordenId]);
  if (o) await unaVez(`resultado:${o.id}`, () => mensajeAlPaciente(o.paciente_id, `su médico revisó el resultado de ${o.estudio}. Ya puede verlo en Resultados.`, 'Laboratorio'));
});

const avisoDocumento = (id) => intentar('aviso_resultados', async () => {
  const [[d]] = await pool.query('SELECT id, paciente_id, titulo FROM documentos WHERE id = ? AND visible_paciente = 1', [id]);
  if (d) await unaVez(`documento:${d.id}`, () => mensajeAlPaciente(d.paciente_id, `la clínica le compartió el documento "${d.titulo}". Está en Resultados.`));
});

// ¿Está abierta la clínica en este momento?
async function abierta(ahora = new Date()) {
  const c = await datosClinica();
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  return c.dias.includes(ahora.getDay()) && min >= aMin(c.apertura) && min < aMin(c.cierre);
}

const respuestaFueraDeHorario = (pacienteId, area, ahora = new Date()) => intentar('fuera_horario', async () => {
  if (await abierta(ahora)) return;
  const c = await datosClinica();
  const dias = [1, 2, 3, 4, 5, 6, 0].filter((d) => c.dias.includes(d)).map((d) => DIAS[d]).join(', ');
  await unaVez(`horario:${pacienteId}:${hoyISO()}`, () => mensajeAlPaciente(pacienteId,
    `recibimos su mensaje. Ahora estamos fuera de horario; atendemos ${dias}, de ${c.apertura} a ${c.cierre}. Le responderemos al abrir. Si es una emergencia, acuda a urgencias.`, area));
});

/* ---------- Revisión periódica ---------- */
async function recordarCitas() {
  const [citas] = await pool.query(
    `SELECT c.id, c.paciente_id, DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha, TIME_FORMAT(c.hora_inicio, '%H:%i') AS hora,
            CONCAT(u.nombres,' ',u.apellidos) AS medico
       FROM citas c JOIN usuarios u ON u.id = c.medico_id
      WHERE c.fecha = ? AND c.estado IN ('Pendiente','Confirmada')`, [hoyISO(1)]);
  let n = 0;
  for (const c of citas) {
    if (await unaVez(`cita:${c.id}:${c.fecha}:${c.hora}`, () => mensajeAlPaciente(c.paciente_id,
      `le recordamos su cita mañana ${diaTexto(c.fecha)} a las ${c.hora} con ${c.medico}. Si no puede asistir, cancélela desde Citas.`))) n++;
  }
  return n;
}

async function recordarControles() {
  const [filas] = await pool.query(
    `SELECT id, paciente_id, descripcion, DATE_FORMAT(fecha_programada, '%Y-%m-%d') AS fecha
       FROM seguimientos WHERE estado = 'Pendiente' AND fecha_programada BETWEEN ? AND ?`, [hoyISO(), hoyISO(1)]);
  let n = 0;
  for (const s of filas) {
    if (await unaVez(`control:${s.id}:${s.fecha}`, () => mensajeAlPaciente(s.paciente_id,
      `su médico le pidió un control (${s.descripcion || 'seguimiento'}) para el ${diaTexto(s.fecha)}. Puede pedir la cita desde Citas.`, 'Clinica'))) n++;
  }
  return n;
}

async function avisarPersonal() {
  const hoy = hoyISO();
  let n = 0;
  const contar = async (clave, hacer) => { if (await unaVez(clave, hacer)) n++; };

  // Controles de hoy o atrasados, a cada médico (sin médico: a enfermería)
  const [seg] = await pool.query(
    "SELECT medico_id, COUNT(*) AS n FROM seguimientos WHERE estado = 'Pendiente' AND fecha_programada <= ? GROUP BY medico_id", [hoy]);
  for (const s of seg) {
    const aviso = { tipo: 'Seguimiento', titulo: `${s.n} control${s.n === 1 ? '' : 'es'} por atender`, descripcion: 'Pacientes con control para hoy o atrasado', datos: {} };
    await contar(`per-control:${s.medico_id}:${hoy}`, () => (s.medico_id ? notificar([s.medico_id], aviso) : notificarRoles(['enfermeria'], aviso)));
  }

  // Citas de mañana sin confirmar, a recepción
  const [[pend]] = await pool.query("SELECT COUNT(*) AS n FROM citas WHERE fecha = ? AND estado = 'Pendiente'", [hoyISO(1)]);
  if (pend.n) {
    await contar(`per-confirmar:${hoy}`, () => notificarRoles(['recepcion'], {
      tipo: 'Cita', titulo: `${pend.n} cita${pend.n === 1 ? '' : 's'} de mañana sin confirmar`, descripcion: 'Llame o escriba para confirmarlas', datos: {},
    }));
  }

  // Existencias que vencen en 30 días o ya vencieron, a administración y enfermería
  const [inv] = await pool.query(
    `SELECT id, nombre, DATE_FORMAT(vencimiento, '%Y-%m-%d') AS vence FROM inventario
      WHERE existencia > 0 AND vencimiento IS NOT NULL AND vencimiento <= ?`, [hoyISO(30)]);
  for (const i of inv) {
    await contar(`per-vence:${i.id}:${i.vence}`, () => notificarRoles(['admin', 'superadmin', 'enfermeria'], {
      tipo: 'Inventario', titulo: `${i.vence < hoy ? 'Vencido' : 'Por vencer'}: ${i.nombre}`.slice(0, 160),
      descripcion: `Vence el ${diaTexto(i.vence)}`, datos: { inventario_id: i.id },
    }));
  }

  // Órdenes de laboratorio con más de dos días sin resultado
  const [[lab]] = await pool.query(
    "SELECT COUNT(*) AS n FROM ordenes_laboratorio WHERE estado IN ('Solicitada','En proceso') AND fecha_solicitud < NOW() - INTERVAL 2 DAY");
  if (lab.n) {
    await contar(`per-lab:${hoy}`, () => notificarRoles(['laboratorio'], {
      tipo: 'Tarea', titulo: `${lab.n} orden${lab.n === 1 ? '' : 'es'} sin resultado`, descripcion: 'Llevan más de dos días pendientes', datos: {},
    }));
  }

  // Mensajes de pacientes sin responder desde hace más de 4 horas
  const limite = new Date(Date.now() - 4 * 60 * 60 * 1000);
  const ultimos = await Mensaje.aggregate([
    { $match: { automatico: { $ne: true } } },
    { $sort: { creado_en: -1 } },
    { $group: { _id: '$paciente_id', id: { $first: '$_id' }, tipo: { $first: '$autor.tipo' }, nombre: { $first: '$autor.nombre' }, area: { $first: '$area' }, cuando: { $first: '$creado_en' } } },
    { $match: { tipo: 'paciente', cuando: { $lt: limite } } },
  ]);
  for (const m of ultimos) {
    const { avisarMensaje } = require('./mensajeria');
    await contar(`per-sinresp:${m.id}`, () => avisarMensaje(m._id, m.area || 'Clinica', {
      tipo: 'Mensaje', titulo: `${m.nombre} sigue esperando respuesta`.slice(0, 160),
      descripcion: 'Escribió hace más de 4 horas', datos: { paciente_id: m._id },
    }));
  }
  return n;
}

let enCurso = false;
// Corre las revisiones activadas y dice cuántos avisos nuevos salieron
async function ejecutar() {
  if (enCurso) return { ocupado: true };
  if (!mongoListo()) return { sin_mongo: true };
  enCurso = true;
  try {
    const a = await ajustes();
    const r = { recordatorios_cita: 0, recordatorios_control: 0, avisos_personal: 0, no_asistio: 0 };
    if (a.marcar_no_asistio) {
      const [u] = await pool.query("UPDATE citas SET estado = 'No asistio' WHERE fecha < ? AND estado IN ('Pendiente','Confirmada')", [hoyISO()]);
      r.no_asistio = u.affectedRows;
    }
    if (a.recordatorio_cita) r.recordatorios_cita = await recordarCitas();
    if (a.recordatorio_control) r.recordatorios_control = await recordarControles();
    if (a.avisos_personal) r.avisos_personal = await avisarPersonal();
    return r;
  } finally { enCurso = false; }
}

// Cada 10 minutos entre las 7:00 y las 19:00. AUTOMATIZACIONES=0 apaga la revisión periódica.
function programar() {
  if (process.env.AUTOMATIZACIONES === '0') return;
  const revisar = () => {
    const h = new Date().getHours();
    if (h >= 7 && h < 19) ejecutar().catch((e) => console.error('Automatizaciones:', e.message));
  };
  setTimeout(revisar, 20000).unref();
  setInterval(revisar, 10 * 60 * 1000).unref();
}

module.exports = {
  OPCIONES, ajustes, guardarAjustes, ejecutar, programar,
  avisoCita, avisoResultado, avisoDocumento, respuestaFueraDeHorario,
};
