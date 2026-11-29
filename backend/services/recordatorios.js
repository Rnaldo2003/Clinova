// RECORDATORIOS de citas por correo.
// Solo se marcan como enviados cuando de verdad salen (SMTP configurado en .env).
// Sin SMTP, el correo se muestra en la terminal para poder probarlo.
const pool = require('../db');
const { enviarCorreo, correoConfigurado } = require('./correo');
const { hoyISO } = require('../utiles');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Citas vigentes de un día, con el dato de si ya se avisó
async function citasDe(fecha) {
  const [rows] = await pool.query(
    `SELECT c.id, c.paciente_id, c.fecha, TIME_FORMAT(c.hora_inicio, '%H:%i') AS hora, c.estado, c.recordatorio_enviado,
            CONCAT(p.nombres,' ',p.apellidos) AS paciente, p.email, p.telefono,
            CONCAT(u.nombres,' ',u.apellidos) AS medico, cl.nombre AS clinica
       FROM citas c JOIN pacientes p ON p.id = c.paciente_id AND p.activo = 1
       JOIN usuarios u ON u.id = c.medico_id LEFT JOIN clinicas cl ON cl.id = c.clinica_id
      WHERE c.fecha = ? AND c.estado IN ('Pendiente','Confirmada') ORDER BY c.hora_inicio`, [fecha]);
  return rows;
}

let enCurso = false; // evita mandar dos veces si coinciden el envío manual y el automático
async function enviar(fecha = hoyISO(1)) {
  if (enCurso) return { ocupado: true };
  enCurso = true;
  try {
    const real = correoConfigurado();
    const resumen = { fecha, simulado: !real, enviados: 0, ya_avisados: 0, sin_correo: 0, errores: 0 };
    for (const c of await citasDe(fecha)) {
      if (c.recordatorio_enviado) { resumen.ya_avisados++; continue; }
      if (!c.email) { resumen.sin_correo++; continue; }
      const [a, m, d] = c.fecha.split('-');
      const cuando = `${d}/${m}/${a} a las ${c.hora}`;
      const clinica = c.clinica || 'tu clínica';
      try {
        await enviarCorreo({
          para: c.email,
          asunto: `Recordatorio de tu cita · ${cuando}`,
          texto: `Hola ${c.paciente}:\n\nTe recordamos tu cita en ${clinica} el ${cuando} con ${c.medico}.\n\nSi no puedes asistir, cancélala desde el portal de pacientes o llama a la clínica.`,
          html: `<p>Hola ${esc(c.paciente)}:</p><p>Te recordamos tu cita en <b>${esc(clinica)}</b> el <b>${cuando}</b> con ${esc(c.medico)}.</p><p>Si no puedes asistir, cancélala desde el portal de pacientes o llama a la clínica.</p>`,
        });
        if (real) await pool.query('UPDATE citas SET recordatorio_enviado = NOW() WHERE id = ?', [c.id]);
        resumen.enviados++;
      } catch (e) {
        console.error(`Recordatorio de la cita ${c.id}:`, e.message);
        resumen.errores++;
      }
    }
    return resumen;
  } finally { enCurso = false; }
}

// Envío automático: revisa cada hora, entre 8:00 y 18:00, las citas de mañana
function programar() {
  if (process.env.RECORDATORIOS_AUTO !== '1' || !correoConfigurado()) return;
  const revisar = () => {
    const h = new Date().getHours();
    if (h >= 8 && h < 18) enviar().catch((e) => console.error('Recordatorios:', e.message));
  };
  setTimeout(revisar, 15000);
  setInterval(revisar, 60 * 60 * 1000);
  console.log('  Recordatorios automáticos de citas: activados');
}

module.exports = { citasDe, enviar, programar };
