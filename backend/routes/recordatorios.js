// Recordatorios de citas  ->  /api/recordatorios
const router = require('express').Router();
const { citasDe, enviar } = require('../services/recordatorios');
const { correoConfigurado } = require('../services/correo');
const { esFecha, hoyISO } = require('../utiles');

// A quién habría que avisar (por defecto, las citas de mañana)
router.get('/', async (req, res, next) => {
  try {
    const fecha = req.query.fecha || hoyISO(1);
    if (!esFecha(fecha)) return res.status(400).json({ error: 'La fecha no es válida' });
    res.json({ fecha, correo_configurado: correoConfigurado(), citas: await citasDe(fecha) });
  } catch (e) { next(e); }
});

// Enviar los que falten. Body: { fecha? }
router.post('/', async (req, res, next) => {
  try {
    const fecha = req.body.fecha || hoyISO(1);
    if (!esFecha(fecha)) return res.status(400).json({ error: 'La fecha no es válida' });
    if (fecha < hoyISO()) return res.status(400).json({ error: 'Esas citas ya pasaron' });
    const r = await enviar(fecha);
    if (r.ocupado) return res.status(409).json({ error: 'Ya se están enviando recordatorios. Espera un momento.' });
    res.json(r);
  } catch (e) { next(e); }
});

module.exports = router;
