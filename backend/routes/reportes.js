// REPORTES de un periodo  ->  /api/reportes?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
const router = require('express').Router();
const pool = require('../db');
const { puede } = require('../permisos');
const { esFecha, hoyISO } = require('../utiles');

router.get('/', async (req, res, next) => {
  try {
    const hasta = req.query.hasta || hoyISO();
    const desde = req.query.desde || hoyISO(-29);
    if (!esFecha(desde) || !esFecha(hasta)) return res.status(400).json({ error: 'Las fechas no son válidas' });
    if (desde > hasta) return res.status(400).json({ error: 'La fecha inicial no puede ser posterior a la final' });
    if ((new Date(hasta) - new Date(desde)) / 86400000 > 366) return res.status(400).json({ error: 'El periodo máximo es de un año' });
    const rango = [desde, hasta];

    const q = async (sql, p = rango) => (await pool.query(sql, p))[0];
    const [estados, porDia, porMedico, diagnosticos, nuevos, [consultas], [laboratorio]] = await Promise.all([
      q('SELECT estado, COUNT(*) AS total FROM citas WHERE fecha BETWEEN ? AND ? GROUP BY estado ORDER BY total DESC'),
      q(`SELECT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, COUNT(*) AS total FROM citas
          WHERE fecha BETWEEN ? AND ? AND estado NOT IN ('Cancelada','No asistio') GROUP BY fecha ORDER BY fecha`),
      q(`SELECT CONCAT(u.nombres,' ',u.apellidos) AS medico, COUNT(*) AS citas,
                CAST(SUM(c.estado = 'Atendida') AS UNSIGNED) AS atendidas,
                CAST(SUM(c.estado = 'No asistio') AS UNSIGNED) AS ausencias
           FROM citas c JOIN usuarios u ON u.id = c.medico_id
          WHERE c.fecha BETWEEN ? AND ? GROUP BY u.id, medico ORDER BY citas DESC`),
      q(`SELECT diagnostico, MAX(cie10) AS cie10, COUNT(*) AS total FROM consultas
          WHERE DATE(fecha) BETWEEN ? AND ? AND diagnostico IS NOT NULL AND diagnostico <> ''
          GROUP BY diagnostico ORDER BY total DESC, diagnostico LIMIT 10`),
      q('SELECT COUNT(*) AS n FROM pacientes WHERE DATE(creado_en) BETWEEN ? AND ?'),
      q('SELECT COUNT(*) AS n FROM consultas WHERE DATE(fecha) BETWEEN ? AND ?'),
      q("SELECT COUNT(*) AS n FROM ordenes_laboratorio WHERE DATE(fecha_solicitud) BETWEEN ? AND ? AND estado <> 'Cancelada'"),
    ]);

    const cuenta = (e) => (estados.find((x) => x.estado === e) || { total: 0 }).total;
    const atendidas = cuenta('Atendida'), ausencias = cuenta('No asistio');
    const resultado = {
      desde, hasta,
      totales: {
        citas: estados.reduce((a, e) => a + e.total, 0),
        atendidas, ausencias, canceladas: cuenta('Cancelada'),
        // De las citas que ya tuvieron desenlace, cuántas terminaron en ausencia
        ausentismo: atendidas + ausencias ? Math.round((ausencias / (atendidas + ausencias)) * 100) : 0,
        consultas: consultas.n, pacientes_nuevos: nuevos[0].n, ordenes_laboratorio: laboratorio.n,
      },
      estados, por_dia: porDia, por_medico: porMedico, diagnosticos,
    };

    // El dinero solo lo ve administración
    if (puede(req.usuario, 'ingresos')) {
      const [dias, metodos, [deuda]] = await Promise.all([
        q(`SELECT DATE_FORMAT(a.fecha, '%Y-%m-%d') AS fecha, SUM(a.monto) AS total FROM pago_abonos a JOIN pagos g ON g.id = a.pago_id
            WHERE DATE(a.fecha) BETWEEN ? AND ? AND g.estado <> 'Anulado' GROUP BY 1 ORDER BY 1`),
        q(`SELECT a.metodo, SUM(a.monto) AS total FROM pago_abonos a JOIN pagos g ON g.id = a.pago_id
            WHERE DATE(a.fecha) BETWEEN ? AND ? AND g.estado <> 'Anulado' GROUP BY a.metodo ORDER BY total DESC`),
        q("SELECT COALESCE(SUM(monto_total - monto_pagado),0) AS total FROM pagos WHERE estado IN ('Pendiente','Parcial')", []),
      ]);
      resultado.ingresos = {
        total: dias.reduce((a, d) => a + Math.round(Number(d.total) * 100), 0) / 100,
        por_dia: dias.map((d) => ({ fecha: d.fecha, total: Number(d.total) })),
        por_metodo: metodos.map((m) => ({ metodo: m.metodo, total: Number(m.total) })),
        por_cobrar: Number(deuda.total),
      };
    }
    res.json(resultado);
  } catch (e) { next(e); }
});

module.exports = router;
