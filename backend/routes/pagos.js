// COBROS y PAGOS  ->  /api/pagos
//   Un cobro tiene un total y uno o varios abonos. El estado sale de lo abonado:
//   Pendiente (nada) -> Parcial -> Pagado. "Anulado" lo deja fuera de las cuentas sin borrarlo.
//   Solo se anota el método de pago: nunca números de tarjeta ni de cuenta.
const router = require('express').Router();
const pool = require('../db');
const { requirePermiso } = require('../permisos');
const { esFecha, hoyISO, texto, esId, pacienteActivo } = require('../utiles');

const METODOS = ['Efectivo', 'Tarjeta', 'Transferencia', 'Otro'];
const MAXIMO = 1000000;

// Monto en centavos (evita errores de decimales). null si no es válido.
function centavos(v) {
  const n = Number(v);
  if (v === '' || v === null || v === undefined || !Number.isFinite(n) || n < 0 || n > MAXIMO) return null;
  const c = Math.round(n * 100);
  return Math.abs(n * 100 - c) > 1e-6 ? null : c;
}
const estadoDe = (total, pagado) => (pagado >= total ? 'Pagado' : pagado > 0 ? 'Parcial' : 'Pendiente');

const CONSULTA = `SELECT g.id, g.paciente_id, g.cita_id, g.concepto, g.monto_total, g.monto_pagado,
         g.monto_total - g.monto_pagado AS saldo, g.metodo, g.estado, g.fecha,
         CONCAT(p.nombres,' ',p.apellidos) AS paciente, p.expediente_no
    FROM pagos g JOIN pacientes p ON p.id = g.paciente_id`;

// Lista. Filtros: ?estado (o "porcobrar") ?paciente_id ?desde ?hasta ?q
router.get('/', async (req, res, next) => {
  try {
    const where = [], params = [];
    if (req.query.estado === 'porcobrar') where.push("g.estado IN ('Pendiente','Parcial')");
    else if (req.query.estado) { where.push('g.estado = ?'); params.push(req.query.estado); }
    if (req.query.paciente_id) { where.push('g.paciente_id = ?'); params.push(req.query.paciente_id); }
    if (esFecha(req.query.desde)) { where.push('DATE(g.fecha) >= ?'); params.push(req.query.desde); }
    if (esFecha(req.query.hasta)) { where.push('DATE(g.fecha) <= ?'); params.push(req.query.hasta); }
    if (req.query.q) {
      const q = `%${req.query.q}%`;
      where.push("(CONCAT(p.nombres,' ',p.apellidos) LIKE ? OR g.concepto LIKE ?)");
      params.push(q, q);
    }
    const [rows] = await pool.query(
      `${CONSULTA} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY g.fecha DESC, g.id DESC LIMIT 300`, params);
    res.json(rows);
  } catch (e) { next(e); }
});

// Caja de un día (?fecha=AAAA-MM-DD, por defecto hoy) y lo que falta por cobrar en total
router.get('/resumen', async (req, res, next) => {
  try {
    const fecha = esFecha(req.query.fecha) ? req.query.fecha : hoyISO();
    const [metodos] = await pool.query(
      `SELECT a.metodo, SUM(a.monto) AS total, COUNT(*) AS pagos FROM pago_abonos a JOIN pagos g ON g.id = a.pago_id
        WHERE DATE(a.fecha) = ? AND g.estado <> 'Anulado' GROUP BY a.metodo ORDER BY total DESC`, [fecha]);
    const [[deuda]] = await pool.query(
      "SELECT COALESCE(SUM(monto_total - monto_pagado),0) AS total, COUNT(*) AS cobros FROM pagos WHERE estado IN ('Pendiente','Parcial')");
    const cobrado = metodos.reduce((a, m) => a + Math.round(Number(m.total) * 100), 0) / 100;
    res.json({ fecha, cobrado, metodos, por_cobrar: Number(deuda.total), cobros_pendientes: deuda.cobros });
  } catch (e) { next(e); }
});

async function detalle(id) {
  const [[g]] = await pool.query(`${CONSULTA} WHERE g.id = ?`, [id]);
  if (!g) return null;
  const [abonos] = await pool.query(
    `SELECT a.id, a.monto, a.metodo, a.fecha, CONCAT(u.nombres,' ',u.apellidos) AS recibido_por
       FROM pago_abonos a LEFT JOIN usuarios u ON u.id = a.recibido_por WHERE a.pago_id = ? ORDER BY a.id`, [id]);
  return { ...g, abonos };
}

router.get('/:id', async (req, res, next) => {
  try {
    const g = await detalle(req.params.id);
    if (!g) return res.status(404).json({ error: 'Cobro no encontrado' });
    res.json(g);
  } catch (e) { next(e); }
});

// Crear cobro. Body: { paciente_id, concepto, monto_total, cita_id?, abono?, metodo? }
router.post('/', async (req, res, next) => {
  const b = req.body;
  const total = centavos(b.monto_total);
  const abono = b.abono === null || b.abono === undefined || b.abono === '' ? 0 : centavos(b.abono);
  const metodo = b.metodo || 'Efectivo';
  if (!texto(b.concepto, 160)) return res.status(400).json({ error: 'Escribe el concepto del cobro' });
  if (!total) return res.status(400).json({ error: 'El total debe ser un número mayor que cero, con máximo 2 decimales' });
  if (abono === null || abono > total) return res.status(400).json({ error: 'El abono no puede ser negativo ni mayor que el total' });
  if (!METODOS.includes(metodo)) return res.status(400).json({ error: 'Método de pago inválido' });
  let conn;
  try {
    if (!(await pacienteActivo(pool, b.paciente_id))) return res.status(404).json({ error: 'Paciente no encontrado' });
    conn = await pool.getConnection();
    await conn.beginTransaction();
    if (b.cita_id) {
      // FOR UPDATE: dos personas no pueden cobrar la misma cita a la vez
      const [[c]] = await conn.query('SELECT paciente_id FROM citas WHERE id = ? FOR UPDATE', [esId(b.cita_id) ? b.cita_id : 0]);
      if (!c || c.paciente_id !== Number(b.paciente_id)) {
        await conn.rollback();
        return res.status(400).json({ error: 'La cita no existe o es de otro paciente' });
      }
      const [[ya]] = await conn.query("SELECT id FROM pagos WHERE cita_id = ? AND estado <> 'Anulado' LIMIT 1", [b.cita_id]);
      if (ya) {
        await conn.rollback();
        return res.status(409).json({ error: `Esa cita ya tiene el cobro #${ya.id}`, id: ya.id });
      }
    }
    const [r] = await conn.query(
      'INSERT INTO pagos (paciente_id, cita_id, concepto, monto_total, monto_pagado, metodo, estado) VALUES (?,?,?,?,?,?,?)',
      [b.paciente_id, b.cita_id || null, texto(b.concepto, 160), total / 100, abono / 100, metodo, estadoDe(total, abono)]);
    if (abono > 0) {
      await conn.query('INSERT INTO pago_abonos (pago_id, monto, metodo, recibido_por) VALUES (?,?,?,?)',
        [r.insertId, abono / 100, metodo, req.usuario.id]);
    }
    await conn.commit();
    res.status(201).json({ id: r.insertId, estado: estadoDe(total, abono), mensaje: 'Cobro registrado' });
  } catch (e) {
    if (conn) await conn.rollback();
    next(e);
  } finally { if (conn) conn.release(); }
});

// Abonar a un cobro. Body: { monto, metodo }
router.post('/:id/abonos', async (req, res, next) => {
  const monto = centavos(req.body.monto);
  const metodo = req.body.metodo || 'Efectivo';
  if (!monto) return res.status(400).json({ error: 'El monto debe ser mayor que cero, con máximo 2 decimales' });
  if (!METODOS.includes(metodo)) return res.status(400).json({ error: 'Método de pago inválido' });
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [[g]] = await conn.query('SELECT * FROM pagos WHERE id = ? FOR UPDATE', [req.params.id]);
    const rechazar = async (status, error) => { await conn.rollback(); res.status(status).json({ error }); };
    if (!g) return await rechazar(404, 'Cobro no encontrado');
    if (g.estado === 'Anulado') return await rechazar(409, 'Ese cobro está anulado');
    const total = Math.round(Number(g.monto_total) * 100);
    const pagado = Math.round(Number(g.monto_pagado) * 100);
    if (monto > total - pagado) return await rechazar(400, `Solo falta L ${((total - pagado) / 100).toFixed(2)}`);
    await conn.query('INSERT INTO pago_abonos (pago_id, monto, metodo, recibido_por) VALUES (?,?,?,?)',
      [g.id, monto / 100, metodo, req.usuario.id]);
    const estado = estadoDe(total, pagado + monto);
    await conn.query('UPDATE pagos SET monto_pagado = ?, metodo = ?, estado = ? WHERE id = ?',
      [(pagado + monto) / 100, metodo, estado, g.id]);
    await conn.commit();
    res.status(201).json({ estado, saldo: (total - pagado - monto) / 100, mensaje: 'Pago registrado' });
  } catch (e) {
    if (conn) await conn.rollback();
    next(e);
  } finally { if (conn) conn.release(); }
});

router.patch('/:id/anular', requirePermiso('cobrosAnular'), async (req, res, next) => {
  try {
    const [r] = await pool.query("UPDATE pagos SET estado = 'Anulado' WHERE id = ? AND estado <> 'Anulado'", [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'No hay un cobro activo con ese número' });
    res.json({ mensaje: 'Cobro anulado' });
  } catch (e) { next(e); }
});

module.exports = router;
